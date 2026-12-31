interface AssetsFetcher {
  fetch(request: Request | string): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsFetcher;
  ZHIPU_API_KEY?: string;
  SILICONFLOW_API_KEY?: string;
  CUSTOM_API_KEY?: string;
  CUSTOM_API_BASE_URL?: string;
}

const PROVIDER_DEFAULTS = {
  zhipu: {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    chatModel: 'glm-4-flash',
    sttModel: 'glm-asr-2512',
    ttsModel: 'glm-tts',
  },
  siliconflow: {
    baseUrl: 'https://api.siliconflow.cn/v1',
    chatModel: 'Qwen/Qwen2.5-7B-Instruct',
    sttModel: 'FunAudioLLM/SenseVoiceSmall',
    ttsModel: 'FunAudioLLM/CosyVoice2-0.5B',
  },
  custom: {
    baseUrl: '',
    chatModel: 'glm-4-flash',
    sttModel: 'whisper-1',
    ttsModel: 'tts-1',
  },
} as const;

type ProviderId = keyof typeof PROVIDER_DEFAULTS;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function resolveProviderConfig(
  provider: string,
  env: Env,
  headerKey?: string | null,
  customBaseUrl?: string | null
) {
  const id: ProviderId =
    provider === 'siliconflow' || provider === 'custom' ? provider : 'zhipu';

  const trimmedHeaderKey = headerKey?.trim();
  const envKey =
    id === 'zhipu'
      ? env.ZHIPU_API_KEY
      : id === 'siliconflow'
        ? env.SILICONFLOW_API_KEY
        : env.CUSTOM_API_KEY;

  const apiKey = trimmedHeaderKey || envKey?.trim() || '';
  const rawBaseUrl =
    id === 'custom'
      ? customBaseUrl?.trim() || env.CUSTOM_API_BASE_URL?.trim() || ''
      : customBaseUrl?.trim() || PROVIDER_DEFAULTS[id].baseUrl;

  return {
    id,
    apiKey,
    baseUrl: rawBaseUrl.replace(/\/+$/, ''),
    defaults: PROVIDER_DEFAULTS[id],
  };
}

async function handleChat(request: Request, env: Env): Promise<Response> {
  const body = (await request.json()) as {
    provider?: string;
    baseUrl?: string;
    model?: string;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    temperature?: number;
    max_tokens?: number;
  };
  const cfg = resolveProviderConfig(
    body.provider || 'zhipu',
    env,
    request.headers.get('X-Api-Key'),
    body.baseUrl
  );

  if (!cfg.apiKey) {
    return jsonResponse(
      { error: '未配置 API Key，请在家长设置中填写或配置服务端环境变量。' },
      401
    );
  }
  if (!cfg.baseUrl) {
    return jsonResponse({ error: '未配置接口 Base URL。' }, 400);
  }

  const upstream = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: body.model?.trim() || cfg.defaults.chatModel,
      messages: body.messages,
      temperature: body.temperature ?? 0.75,
      max_tokens: body.max_tokens ?? 160,
      stream: false,
    }),
  });

  const text = await upstream.text();
  if (!upstream.ok) {
    return jsonResponse(
      { error: `对话接口返回错误 (${upstream.status})`, detail: text.slice(0, 400) },
      upstream.status
    );
  }

  const data = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return jsonResponse({ content: data.choices?.[0]?.message?.content?.trim() || '' });
}

async function handleStt(request: Request, env: Env): Promise<Response> {
  const incoming = await request.formData();
  const file = incoming.get('file');
  const provider = String(incoming.get('provider') || 'zhipu');
  const baseUrl = incoming.get('baseUrl') ? String(incoming.get('baseUrl')) : null;
  const model = incoming.get('model') ? String(incoming.get('model')) : null;

  const cfg = resolveProviderConfig(
    provider,
    env,
    request.headers.get('X-Api-Key'),
    baseUrl
  );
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
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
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
}

async function handleTts(request: Request, env: Env): Promise<Response> {
  const body = (await request.json()) as {
    provider?: string;
    baseUrl?: string;
    model?: string;
    voice?: string;
    input: string;
    speed?: number;
  };
  const cfg = resolveProviderConfig(
    body.provider || 'zhipu',
    env,
    request.headers.get('X-Api-Key'),
    body.baseUrl
  );

  if (!cfg.apiKey) {
    return jsonResponse({ error: '未配置语音合成 API Key。' }, 401);
  }
  if (!cfg.baseUrl) {
    return jsonResponse({ error: '未配置语音合成 Base URL。' }, 400);
  }
  if (!body.input?.trim()) {
    return jsonResponse({ error: '合成文本为空。' }, 400);
  }

  const isZhipu = cfg.id === 'zhipu';
  const payload: Record<string, unknown> = {
    model: body.model?.trim() || cfg.defaults.ttsModel,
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
  return new Response(audioBuffer, {
    status: 200,
    headers: {
      'Content-Type':
        upstream.headers.get('content-type') || (isZhipu ? 'audio/wav' : 'audio/mpeg'),
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (url.pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          configured: {
            zhipu: Boolean(env.ZHIPU_API_KEY?.trim()),
            siliconflow: Boolean(env.SILICONFLOW_API_KEY?.trim()),
            custom: Boolean(env.CUSTOM_API_KEY?.trim() && env.CUSTOM_API_BASE_URL?.trim()),
          },
        });
      }
      if (url.pathname === '/api/chat' && request.method === 'POST') {
        return await handleChat(request, env);
      }
      if (url.pathname === '/api/stt' && request.method === 'POST') {
        return await handleStt(request, env);
      }
      if (url.pathname === '/api/tts' && request.method === 'POST') {
        return await handleTts(request, env);
      }
    } catch (err) {
      return jsonResponse(
        { error: '云端代理服务异常', detail: err instanceof Error ? err.message : String(err) },
        500
      );
    }

    return env.ASSETS.fetch(request);
  },
};
