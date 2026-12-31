import { Env, jsonResponse, resolveProviderConfig } from './_shared';

interface TtsRequestBody {
  provider?: string;
  baseUrl?: string;
  model?: string;
  voice?: string;
  input: string;
  speed?: number;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as TtsRequestBody;
    const headerKey = request.headers.get('X-Api-Key');
    const cfg = resolveProviderConfig(body.provider || 'zhipu', env, headerKey, body.baseUrl);

    if (!cfg.apiKey) {
      return jsonResponse({ error: '未配置语音合成 API Key。' }, 401);
    }
    if (!cfg.baseUrl) {
      return jsonResponse({ error: '未配置语音合成 Base URL。' }, 400);
    }
    if (!body.input?.trim()) {
      return jsonResponse({ error: '合成文本为空。' }, 400);
    }

    const model = body.model?.trim() || cfg.defaults.ttsModel;
    const isZhipu = cfg.id === 'zhipu';
    const payload: Record<string, unknown> = {
      model,
      input: body.input.trim(),
      voice: body.voice?.trim() || (isZhipu ? 'tongtong' : 'FunAudioLLM/CosyVoice2-0.5B:alex'),
      response_format: isZhipu ? 'wav' : 'mp3',
      speed: body.speed ?? 1.0,
    };

    if (isZhipu) {
      payload.volume = 1.0;
      payload.stream = false;
    }

    const upstream = await fetch(`${cfg.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return jsonResponse(
        { error: `语音合成失败 (${upstream.status})`, detail: errText.slice(0, 400) },
        upstream.status
      );
    }

    const audioBuffer = await upstream.arrayBuffer();
    const contentType =
      upstream.headers.get('content-type') || (isZhipu ? 'audio/wav' : 'audio/mpeg');

    return new Response(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: '语音合成服务异常', detail: err instanceof Error ? err.message : String(err) },
      500
    );
  }
};
