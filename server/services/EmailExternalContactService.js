import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import config from '../config.js';
import { getEmailSettings } from '../modules/smtp/index.js';
import { preview, render } from './email/render.js';
import { getTexts } from './texts.js';

const DEFAULT_LANGUAGE = 'en';
// Part of each email: a link to the website would often be blocked, and does not work from a local instance
const LOGO = {
  filename: 'syncoop.png',
  path: fileURLToPath(new URL('../emails/logo.png', import.meta.url)),
  cid: 'logo@syncoop',
  contentDisposition: 'inline'
};
const LANGUAGES = [DEFAULT_LANGUAGE, 'fr'];
// A server which doesn't answer must not hold the emails for long (10 minutes by default)
const SMTP_OPTIONS = { pool: true, maxConnections: 3, maxRequeues: 1, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000 };

/**
 * Send the emails with the configured SMTP server. Without it nothing is sent: the emails are only opened in the browser when
 * running in development.
 */
export default class EmailExternalContactService {
  /** The settings are the ones of the module, which can change, unless they are given. */
  constructor(container, settings = undefined) {
    this.condoService = container.get('condominium');
    this.estateService = container.get('estate');
    this.userService = container.get('user');
    this.logger = container.get('logger');
    this.pending = new Set();
    this.settings = settings;
    this.prepare();
  }

  /** Connect again when the settings changed. */
  prepare() {
    const settings = this.settings || getEmailSettings();
    const key = JSON.stringify(settings);
    if (key === this.key) {
      return;
    }
    this.key = key;
    this.smtp?.close();
    this.smtp = settings.smtp ? nodemailer.createTransport({ ...SMTP_OPTIONS, ...settings.smtp }) : undefined;
    this.from = settings.from;
  }

  /** Check the SMTP settings, to know about a mistake before the first email. */
  async check() {
    this.prepare();
    if (!this.smtp) {
      if (process.env.NODE_ENV !== 'development') {
        this.logger.warn('No email will be sent: there is no SMTP server in the settings.');
      }
      return false;
    }
    try {
      await this.smtp.verify();
      this.logger.info('The SMTP server is ready.');
      return true;
    } catch (error) {
      this.logger.error('Cannot use the SMTP server, no email will be sent: ' + error.message);
      return false;
    }
  }

  /** Wait for the emails being sent, then close the connections. */
  async close() {
    while (this.pending.size > 0) {
      await Promise.all(this.pending);
    }
    if (this.smtp) {
      this.smtp.close();
    }
  }

  sendRegisterConfirmation(user) {
    return this.sendToUser(user, 'confirmregister', {
      link: config.websiteRoot + '/confirm/' + encodeURIComponent(user.username) + '/' + encodeURIComponent(user.confirmcode)
    });
  }

  sendLostPassword(user) {
    return this.sendToUser(user, 'lostpassword', {
      link: config.websiteRoot + '/resetpassword/' + encodeURIComponent(user.contact.email) + '/' + encodeURIComponent(user.confirmcode)
    });
  }

  /** To the new address, to check that it is really the one of the user. */
  sendNewEmail(user, email, code) {
    return this.send(email, 'newemail', { user, link: config.websiteRoot + '/confirmemail/' + code }, user.language);
  }

  sendPasswordChanged(user) {
    return this.sendToUser(user, 'passwordchanged', { link: config.websiteRoot + '/lostpassword' });
  }

  /** A passkey was added, the password removed, a new email address asked or the two-step sign-in enabled. */
  sendSecurityChange(user, change) {
    return this.sendToUser(user, 'securitychange', { change, link: config.websiteRoot + '/lostpassword' });
  }

  sendLoginCode(user, code) {
    return this.sendToUser(user, 'logincode', { code });
  }

  /** Without SMTP server, the emails are only displayed, and not in production. */
  canSend() {
    this.prepare();
    return !!this.smtp || process.env.NODE_ENV !== 'production';
  }

  /** The representatives have no account, so no language: use the one of the organisation. */
  sendRepresentative(guest, { token, date, ...locals }, language) {
    return this.send(guest.contact.email, 'representative', {
      ...locals,
      user: guest,
      date: new Date(date).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: config.timeZone }),
      link: config.websiteRoot + '/vote/' + token
    }, language);
  }

  /** Before or after the date of a payment, to a co-owner or a tenant. Returns undefined when the email is not sent. */
  sendPaymentReminder(person, { kind, lines, total, isLease, ...locals }, language) {
    const french = language === 'fr';
    const money = (amount) => amount.toLocaleString(french ? 'fr-FR' : 'en-GB', { style: 'currency', currency: 'EUR' });
    const texts = getTexts({ language });
    const getLabel = ({ type, label }) => (isLease && type !== 'fee' ? texts[type === 'settlement' ? 'reminder_settlement' : 'reminder_rent'] + ' ' + label : label);
    return this.send(person.email, 'paymentreminder', {
      ...locals, isLease, before: kind === 'before', user: { contact: person }, total: money(total),
      lines: lines.map((line) => ({ label: getLabel(line), date: new Date(line.duedate).toLocaleDateString(french ? 'fr-FR' : 'en-GB', { timeZone: 'UTC' }), amount: money(line.remaining) }))
    }, language);
  }

  /** A document of a lease, attached to the email. */
  sendLeaseDocument(tenant, { kind, period, file, ...locals }) {
    return this.send(tenant.email, 'leasedocument', { ...locals, kind, period, user: { contact: tenant } }, 'fr', [file]);
  }

  /** Somebody has a letter to read: they only know from whom once they answered. */
  sendDelivery(recipient, { token, ...locals }, language) {
    return this.send(recipient.email, 'delivery', { ...locals, user: { contact: { firstname: recipient.firstname || recipient.company } }, link: config.websiteRoot + '/delivery/' + token }, language);
  }

  sendAgencyNotice(email, locals, files) {
    this.prepare();
    if (!this.smtp && process.env.NODE_ENV === 'production') return Promise.resolve(false);
    return this.send(email, 'agency', { ...locals, user: { contact: {} } }, 'fr', files);
  }

  sendVisitCode(email, code, language) {
    return this.send(email, 'deliverycode', { code, visit: true, user: { contact: {} } }, language);
  }

  sendDeliveryCode(recipient, code, language) {
    return this.send(recipient.email, 'deliverycode', { code, user: { contact: { firstname: recipient.firstname || recipient.company } } }, language);
  }

  /** Somebody has to sign a document (`invitation`, `reminder`), or can read the signed one (`done`). */
  sendSignature(signer, { token, ...locals }, language) {
    return this.send(signer.email, 'signature', { ...locals, user: { contact: { firstname: signer.firstname } }, link: config.websiteRoot + '/sign/' + token }, language);
  }

  sendSignatureCode(signer, code, language) {
    return this.send(signer.email, 'signaturecode', { code, user: { contact: { firstname: signer.firstname } } }, language);
  }

  sendToUser(user, model, locals) {
    if (user) {
      return this.send(user.contact.email, model, { ...locals, user }, user.language);
    }

    return false;
  }

  sendToEstate(condoid, estateid, model, locals) {
    return this.estateService.getById(condoid, estateid, true).then((estate) => {
      if (estate && estate.owner) {
        return this.sendToContact(estate.owner.contact, model, locals);
      }

      return false;
    });
  }

  sendToAllOwners(condoid, model, locals) {
    return this.condoService.getAllEstates(condoid).then((estates) => {
      estates.forEach(async (estate) => {
        if (estate.owner) {
          await this.sendToContact(estate.owner.contact, model, locals);
        }
      });

      return true;
    });
  }

  sendToContact(contact, model, locals) {
    return this.send(contact.email, model, locals);
  }

  /**
   * The emails are sent in the background: a failure is logged, and returns undefined.
   */
  send(toemail, model, locals, language = DEFAULT_LANGUAGE, files = []) {
    this.prepare();
    const locale = LANGUAGES.includes(language) ? language : DEFAULT_LANGUAGE;
    const sending = this.deliver(toemail, model, {
      ...locals,
      locale,
      website: config.websiteRoot,
      logo: LOGO.cid,
      // The routes are relative to the website
      link: locals.link || (locals.route ? config.websiteRoot + locals.route : config.websiteRoot)
    }, files).catch((error) => {
      this.logger.error('Cannot send the email `' + model + '`: ' + error.message);
    }).finally(() => {
      this.pending.delete(sending);
    });
    this.pending.add(sending);
    return sending;
  }

  async deliver(to, model, locals, files) {
    const email = { from: this.from, to, ...render(model, locals), attachments: [LOGO, ...files] };
    if (model === 'agency' && locals.replyTo) email.replyTo = locals.replyTo;
    if (this.smtp) {
      return this.smtp.sendMail(email);
    }
    if (process.env.NODE_ENV === 'development') {
      await preview(email);
    }
    return email;
  }
}
