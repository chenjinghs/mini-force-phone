import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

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

function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function localApiProxyPlugin(env: Record<string, string>): Plugin {
  const resolveCfg = (provider: string, headerKey?: string, customBaseUrl?: string) => {
    const id: ProviderId =
      provider === 'siliconflow' || provider === 'custom' ? provider : 'zhipu';
    const envKey =
      id === 'zhipu'
        ? env.ZHIPU_API_KEY
        : id === 'siliconflow'
          ? env.SILICONFLOW_API_KEY
          : env.CUSTOM_API_KEY;
    const apiKey = headerKey?.trim() || envKey?.trim() || '';
    const rawBase =
      id === 'custom'
        ? customBaseUrl?.trim() || env.CUSTOM_API_BASE_URL?.trim() || ''
        : customBaseUrl?.trim() || PROVIDER_DEFAULTS[id].baseUrl;
    return {
      id,
      apiKey,
      baseUrl: rawBase.replace(/\/+$/, ''),
      defaults: PROVIDER_DEFAULTS[id],
    };
  };

  return {
    name: 'mini-force-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0];
        if (!url || !url.startsWith('/api/')) {
          return next();
        }

        try {
          if (url === '/api/health' && req.method === 'GET') {
            return sendJson(res, 200, {
              ok: true,
              configured: {
                zhipu: Boolean(env.ZHIPU_API_KEY?.trim()),
                siliconflow: Boolean(env.SILICONFLOW_API_KEY?.trim()),
                custom: Boolean(env.CUSTOM_API_KEY?.trim() && env.CUSTOM_API_BASE_URL?.trim()),
              },
            });
          }

          const headerKey =
            typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : undefined;

          if (url === '/api/chat' && req.method === 'POST') {
            const raw = await readRawBody(req);
            const body = JSON.parse(raw.toString('utf8')) as {
              provider?: string;
              baseUrl?: string;
              model?: string;
              messages: Array<{ role: string; content: string }>;
              temperature?: number;
              max_tokens?: number;
            };
            const cfg = resolveCfg(body.provider || 'zhipu', headerKey, body.baseUrl);
            if (!cfg.apiKey) return sendJson(res, 401, { error: '未配置 API Key。' });
            if (!cfg.baseUrl) return sendJson(res, 400, { error: '未配置 Base URL。' });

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
              return sendJson(res, upstream.status, {
                error: `对话接口返回错误 (${upstream.status})`,
                detail: text.slice(0, 400),
              });
            }
            const data = JSON.parse(text) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            return sendJson(res, 200, { content: data.choices?.[0]?.message?.content?.trim() || '' });
          }

          if (url === '/api/tts' && req.method === 'POST') {
            const raw = await readRawBody(req);
            const body = JSON.parse(raw.toString('utf8')) as {
              provider?: string;
              baseUrl?: string;
              model?: string;
              voice?: string;
              input: string;
              speed?: number;
            };
            const cfg = resolveCfg(body.provider || 'zhipu', headerKey, body.baseUrl);
            if (!cfg.apiKey) return sendJson(res, 401, { error: '未配置语音合成 API Key。' });
            if (!cfg.baseUrl) return sendJson(res, 400, { error: '未配置 Base URL。' });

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
              return sendJson(res, upstream.status, {
                error: `语音合成失败 (${upstream.status})`,
                detail: errText.slice(0, 400),
              });
            }
            const audioBuf = Buffer.from(await upstream.arrayBuffer());
            res.statusCode = 200;
            res.setHeader(
              'Content-Type',
              upstream.headers.get('content-type') || (isZhipu ? 'audio/wav' : 'audio/mpeg')
            );
            res.setHeader('Cache-Control', 'no-store');
            res.end(audioBuf);
            return;
          }

          if (url === '/api/stt' && req.method === 'POST') {
            const raw = await readRawBody(req);
            const contentType = req.headers['content-type'] || '';
            const webReq = new Request('http://localhost/api/stt', {
              method: 'POST',
              headers: { 'content-type': contentType },
              body: new Uint8Array(raw),
            });
            const incoming = await webReq.formData();
            const file = incoming.get('file');
            const provider = String(incoming.get('provider') || 'zhipu');
            const baseUrl = incoming.get('baseUrl') ? String(incoming.get('baseUrl')) : undefined;
            const model = incoming.get('model') ? String(incoming.get('model')) : undefined;
            const cfg = resolveCfg(provider, headerKey, baseUrl);
            if (!cfg.apiKey) return sendJson(res, 401, { error: '未配置语音识别 API Key。' });
            if (!cfg.baseUrl) return sendJson(res, 400, { error: '未配置 Base URL。' });
            if (!(file instanceof Blob)) return sendJson(res, 400, { error: '缺少音频文件。' });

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
              return sendJson(res, upstream.status, {
                error: `语音识别失败 (${upstream.status})`,
                detail: text.slice(0, 400),
              });
            }
            let transcript = '';
            try {
              const parsed = JSON.parse(text) as { text?: string };
              transcript = parsed.text?.trim() || '';
            } catch {
              transcript = text.trim();
            }
            return sendJson(res, 200, { text: transcript });
          }

          return next();
        } catch (err) {
          return sendJson(res, 500, {
            error: '本地代理异常',
            detail: err instanceof Error ? err.message : String(err),
          });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), localApiProxyPlugin(env)],
    server: {
      port: 5173,
    },
  };
});
