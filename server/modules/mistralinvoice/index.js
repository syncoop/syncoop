import { invoiceReader } from '../../services/invoice/ai.js';
import provider from '../mistral/index.js';

export default invoiceReader('mistralinvoice', provider);
