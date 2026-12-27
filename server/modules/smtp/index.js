import nodemailer from 'nodemailer';
import { getSmtpSettings } from '../../config.js';
import { getSettings } from '../settings.js';

const TIMEOUT = 15000;

const getTransport = ({ host, port, user, pass }) => getSmtpSettings({ SMTP_HOST: host, SMTP_PORT: port, SMTP_USER: user, SMTP_PASSWORD: pass });

/** For the emails: `smtp` is undefined without a server. */
export function getEmailSettings() {
  const settings = getSettings('smtp');
  return { from: settings.from, smtp: getTransport(settings) };
}

/** Server which sends the emails of this service. It cannot be turned off: without it, nobody could confirm an account. */
export default {
  id: 'smtp',
  kind: 'email',
  name: 'SMTP',
  data: ['identity', 'email', 'message'],
  domains: ({ host }) => [host].filter(Boolean),
  // The password is never sent to another server than the one it was typed for
  settings: [
    { key: 'host', pattern: /^[\w.:-]+$/ }, { key: 'port', type: 'number', value: 587, max: 65535 }, { key: 'user', optional: true }, { key: 'pass', secret: true, optional: true, boundTo: 'host', only: 'user' },
    { key: 'from', pattern: /^[^\r\n]*@[^\r\n]+$/ }
  ],
  fromServer: ({ email: { smtp, from } }) => ({ host: smtp?.host, port: smtp?.port, user: smtp?.auth?.user, pass: smtp?.auth?.pass, from }),
  /** It signs in, and sends nothing. */
  async checkSettings(settings) {
    const transport = nodemailer.createTransport({ ...getTransport(settings), connectionTimeout: TIMEOUT, greetingTimeout: TIMEOUT, socketTimeout: TIMEOUT });
    try {
      await transport.verify();
    } finally {
      transport.close();
    }
  },
  fixed: true
};
