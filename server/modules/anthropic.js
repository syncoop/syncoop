import { createHttp } from './http.js';

export const defaultModel = 'claude-opus-5-6';

export function anthropic(service) {
  const { request } = createHttp(service);
  return async key => {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    return new Anthropic({ apiKey: key, timeout: 60000, maxRetries: 1, fetch: request });
  };
}
