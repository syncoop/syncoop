import { id } from '../db/connection.js';
import { Connectors } from './connectors.js';
import { RuleError } from './errors.js';
import { getTexts } from './texts.js';

const NAME = 40;
const MAX = 459; // Three messages
/** Letters of the basic alphabet of the phones. Any other one would more than double the price of the message. */
const BASIC = /^[\n A-Za-z0-9@£$¥èéùìòÇØøÅåÄÖÑÜäöñüàÆæßÉ_¡!"#¤%&'()*+,./:;<=>?§¿-]$/;
const REPLACED = { '’': '\'', '‘': '\'', '«': '"', '»': '"', '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '€': 'EUR', œ: 'oe', Œ: 'OE' };

/** The same text, only with the letters of the basic alphabet. */
export function toBasic(text) {
  return [...String(text ?? '').normalize('NFC')].map((char) => {
    if (BASIC.test(char)) {
      return char;
    }
    const other = REPLACED[char] ?? (/\s/.test(char) ? ' ' : char.normalize('NFD').replace(/\p{M}/gu, ''));
    return [...other].every((item) => BASIC.test(item)) ? other : '';
  }).join('');
}

/** Short messages to the mobile phones, with the provider that the organisation connected. Only a manager sends them. */
export default class SmsService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    // Of the organisation, shared by what it manages
    this.connectors = new Connectors('sms', container, 'sms_channel');
  }

  /** The first account which can be used, or undefined. */
  async getAccount(condo) {
    const [account] = await this.connectors.getUsable(id(condo.hoa.toString()));
    return account && { provider: account.provider, name: account.name };
  }

  /** The same phone only receives it once. Returns the number of messages which left, and fails when there is none. */
  async send(condo, mobiles, text) {
    const numbers = [...new Set(mobiles)];
    if (numbers.length === 0) {
      throw new RuleError('sms_mobile', 'This person has no mobile phone number.');
    }
    const account = await this.getAccount(condo);
    if (!account) {
      throw new RuleError('sms_channel', 'No provider of text messages is connected.');
    }
    const provider = await this.container.get('module').check('sms', account.provider);
    const credentials = await this.connectors.getCredentials(id(condo.hoa.toString()), account.provider);
    let sent = 0;
    let failure;
    for (const mobile of numbers) {
      try {
        await provider.send(credentials, { mobile, text: toBasic(text).slice(0, MAX) });
        sent++;
      } catch (error) {
        this.logger.warn('A text message was not sent: ' + error.message);
        failure = error;
      }
    }
    if (sent === 0) {
      throw failure;
    }
    return { sent, provider: account.provider };
  }

  /** Each message begins with the name: the provider often shows a number instead. The dates are days. */
  getText(condo, key, language, values) {
    const all = { ...values, name: condo.name.slice(0, NAME).trim(), ...(values.date && { date: new Date(values.date).toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'UTC' }) }) };
    return getTexts({ language })[key].replace(/\{(\w+)\}/g, (text, name) => all[name]);
  }
}
