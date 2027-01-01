import { invoiceReader } from '../../services/invoice/ai.js';
import provider from '../openai/index.js';

export default invoiceReader('openaiinvoice', provider);
