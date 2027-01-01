import { invoiceReader } from '../../services/invoice/ai.js';
import provider from '../anthropicai/index.js';
import { defaultModel } from '../anthropic.js';

// Keep existing invoice-only credentials scoped to this reader.
export default {
  ...invoiceReader('claude', provider),
  settings: [{ key: 'key', secret: true, optional: true }, { key: 'model', value: defaultModel, pattern: /^claude-[\w.-]+$/ }],
  isDefault: ({ invoiceReader }) => invoiceReader.name === 'claude',
  fromServer: ({ invoiceReader: { name, key, model } }) => name === 'claude' ? { key, model } : {},
  async checkSettings({ key, model }) {
    if (key) await provider.checkSettings({ key, model });
  }
};
