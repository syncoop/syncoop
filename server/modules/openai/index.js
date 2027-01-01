import { chatProvider } from '../aiProvider.js';

export default chatProvider({
  id: 'openai', name: 'OpenAI', company: 'OpenAI', website: 'https://platform.openai.com', domains: ['api.openai.com']
}, 'gpt-4.1-mini', maxTokens => ({ max_completion_tokens: maxTokens, store: false }), url => ({ type: 'file', file: { filename: 'document.pdf', file_data: url } }));
