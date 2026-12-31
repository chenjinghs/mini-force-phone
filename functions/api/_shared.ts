export interface Env {
  ZHIPU_API_KEY?: string;
  SILICONFLOW_API_KEY?: string;
  CUSTOM_API_KEY?: string;
  CUSTOM_API_BASE_URL?: string;
}

export const PROVIDER_DEFAULTS = {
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

export type ProviderId = keyof typeof PROVIDER_DEFAULTS;

export function resolveProviderConfig(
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

  const baseUrl = rawBaseUrl.replace(/\/+$/, '');

  return {
    id,
    apiKey,
    baseUrl,
    defaults: PROVIDER_DEFAULTS[id],
  };
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
