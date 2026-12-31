import { Env, jsonResponse, resolveProviderConfig } from './_shared';

interface ChatRequestBody {
  provider?: string;
  baseUrl?: string;
  model?: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature?: number;
  max_tokens?: number;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const headerKey = request.headers.get('X-Api-Key');
    const cfg = resolveProviderConfig(body.provider || 'zhipu', env, headerKey, body.baseUrl);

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
    const content = data.choices?.[0]?.message?.content?.trim() || '';

    return jsonResponse({ content });
  } catch (err) {
    return jsonResponse(
      { error: '对话服务请求失败', detail: err instanceof Error ? err.message : String(err) },
      500
    );
  }
};
