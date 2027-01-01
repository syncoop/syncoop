import { z } from 'zod';
import { getSettings } from './settings.js';
import { createHttp, refuse } from './http.js';

// Features supply the instructions and select the data. A provider only handles text generation.
export function aiProvider(service, defaultModel, { check, generate, extract }) {
  const model = () => getSettings(service.id).model || defaultModel;
  return {
    ...service, kind: 'aiprovider', data: ['message'], isDefault: () => false, isTest: () => false,
    fields: [{ key: 'key', secret: true }],
    settings: [{ key: 'key', secret: true, optional: true }, { key: 'model', value: defaultModel, pattern: /^[\w][\w.-]{0,127}$/ }],
    globalAccount: ({ key }) => key ? { key } : undefined,
    async checkSettings(values) {
      if (values.key) await check(values.key, values.model);
    },
    async check({ key }) {
      await check(key, model());
      return { test: false };
    },
    ...(extract && {
      extract({ key, model: override }, request) {
        return extract(key, { ...request, model: override || model() });
      }
    }),
    async generate({ key }, { system, input, maxTokens = 1200 }) {
      const text = await generate(key, { model: model(), system, input, maxTokens });
      if (typeof text !== 'string' || !text.trim()) throw refuse('Empty response');
      return text.trim();
    }
  };
}

export function chatProvider(service, defaultModel, limits, pdfPart) {
  const { request } = createHttp(service);
  const endpoint = 'https://' + service.domains[0] + '/v1/';
  async function call(key, path, body) {
    const response = await request(endpoint + path, {
      method: body ? 'POST' : 'GET', max: 1024 * 1024,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) })
    });
    if (!response.ok) throw refuse(response.status);
    return response.json();
  }
  return aiProvider(service, defaultModel, {
    async check(key, model) {
      const result = await call(key, 'models/' + encodeURIComponent(model));
      if (!result?.id) throw refuse('Unknown model');
    },
    generate: complete,
    async extract(key, { model, system, input, maxTokens, schema, mediaType, data }) {
      const url = 'data:' + mediaType + ';base64,' + data;
      const file = mediaType === 'application/pdf' ? pdfPart(url) : { type: 'image_url', image_url: { url } };
      const text = await complete(key, {
        model, system, input: [{ type: 'text', text: input }, file], maxTokens
      }, { response_format: { type: 'json_schema', json_schema: {
        name: 'document', strict: true, schema: z.toJSONSchema(schema, { target: 'draft-7' })
      } } });
      return JSON.parse(text);
    }
  });

  async function complete(key, { model, system, input, maxTokens }, options = {}) {
    const response = await call(key, 'chat/completions', {
      model, ...options, ...limits(maxTokens), messages: [{ role: 'system', content: system }, { role: 'user', content: input }]
    });
    const choice = response.choices?.[0];
    if (choice?.finish_reason !== 'stop' || choice.message?.refusal) throw refuse('Incomplete response');
    return choice.message?.content;
  }
}
