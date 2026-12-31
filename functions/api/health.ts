import { Env, jsonResponse } from './_shared';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  return jsonResponse({
    ok: true,
    configured: {
      zhipu: Boolean(env.ZHIPU_API_KEY?.trim()),
      siliconflow: Boolean(env.SILICONFLOW_API_KEY?.trim()),
      custom: Boolean(env.CUSTOM_API_KEY?.trim() && env.CUSTOM_API_BASE_URL?.trim()),
    },
  });
};
