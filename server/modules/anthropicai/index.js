import { anthropic, defaultModel } from '../anthropic.js';
import { aiProvider } from '../aiProvider.js';

const service = { id: 'anthropicai', domains: ['anthropic.com'] };
const getClient = anthropic(service);
export default aiProvider({
  ...service, name: 'Claude', company: 'Anthropic', website: 'https://platform.claude.com'
}, defaultModel, {
  async check(key, model) {
    await (await getClient(key)).models.retrieve(model);
  },
  async extract(key, { model, system, input, maxTokens, schema, mediaType, data }) {
    const [client, { betaZodOutputFormat }] = await Promise.all([getClient(key), import('@anthropic-ai/sdk/helpers/beta/zod')]);
    const document = {
      type: mediaType === 'application/pdf' ? 'document' : 'image',
      source: { type: 'base64', media_type: mediaType, data }
    };
    const response = await client.beta.messages.parse({
      model,
      max_tokens: maxTokens,
      system: system,
      messages: [{ role: 'user', content: [document, { type: 'text', text: input }] }],
      output_config: { effort: 'low', format: betaZodOutputFormat(schema) },
      // Another model answers when the first one refuses by mistake. The Haiku models do not have it
      ...(!model.includes('haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    });
    if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
      throw new Error('No answer: ' + response.stop_reason);
    }
    return response.parsed_output;
  },
  async generate(key, { model, system, input, maxTokens }) {
    const client = await getClient(key);
    const response = await client.messages.create({
      model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: input }]
    });
    if (response.stop_reason !== 'end_turn') throw new Error('Incomplete response');
    return response.content.filter(block => block.type === 'text').map(block => block.text).join('\n');
  }
});
