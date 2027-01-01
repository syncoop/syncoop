import { chatProvider } from '../aiProvider.js';

export default chatProvider({
  id: 'mistral', name: 'Mistral AI', company: 'Mistral AI', website: 'https://console.mistral.ai', domains: ['api.mistral.ai']
}, 'mistral-small-latest', maxTokens => ({ max_tokens: maxTokens }), url => ({ type: 'document_url', document_url: url }));
