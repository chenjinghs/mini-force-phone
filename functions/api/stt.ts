import { Env, jsonResponse, resolveProviderConfig } from './_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const incoming = await request.formData();
    const file = incoming.get('file');
    const provider = String(incoming.get('provider') || 'zhipu');
    const baseUrl = incoming.get('baseUrl') ? String(incoming.get('baseUrl')) : null;
    const model = incoming.get('model') ? String(incoming.get('model')) : null;
    const headerKey = request.headers.get('X-Api-Key');

    const cfg = resolveProviderConfig(provider, env, headerKey, baseUrl);
    if (!cfg.apiKey) {
      return jsonResponse({ error: '未配置语音识别 API Key。' }, 401);
    }
    if (!cfg.baseUrl) {
      return jsonResponse({ error: '未配置语音识别 Base URL。' }, 400);
    }
    if (!(file instanceof Blob)) {
      return jsonResponse({ error: '缺少音频文件。' }, 400);
    }

    const outForm = new FormData();
    outForm.append('file', file, 'speech.wav');
    outForm.append('model', model?.trim() || cfg.defaults.sttModel);
    if (cfg.id === 'zhipu') {
      outForm.append('stream', 'false');
    } else {
      outForm.append('language', 'zh');
    }

    const upstream = await fetch(`${cfg.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: outForm,
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return jsonResponse(
        { error: `语音识别失败 (${upstream.status})`, detail: text.slice(0, 400) },
        upstream.status
      );
    }

    let transcript = '';
    try {
      const parsed = JSON.parse(text) as { text?: string };
      transcript = parsed.text?.trim() || '';
    } catch {
      transcript = text.trim();
    }

    return jsonResponse({ text: transcript });
  } catch (err) {
    return jsonResponse(
      { error: '语音识别服务异常', detail: err instanceof Error ? err.message : String(err) },
      500
    );
  }
};
