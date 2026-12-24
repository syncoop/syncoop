import { fileURLToPath } from 'node:url';
import Email from 'email-templates';
import nodemailer from 'nodemailer';
import config from '../config.js';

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
  constructor(container, settings = config.email) {
    this.condoService = container.get('condominium');
    this.estateService = container.get('estate');
    this.userService = container.get('user');
    this.logger = container.get('logger');
    this.pending = new Set();

    this.smtp = settings.smtp ? nodemailer.createTransport({ ...SMTP_OPTIONS, ...settings.smtp }) : undefined;
    const options = this.smtp ? { transport: this.smtp, send: true, preview: false } : { transport: { jsonTransport: true } };
    // One instance by language, as the current language is shared by all the emails of an instance
    this.emails = Object.fromEntries(LANGUAGES.map((language) => [language, new Email({
      ...options,
      message: {
        from: settings.from
      },
      i18n: {
        locales: [language],
        defaultLocale: language,
        updateFiles: false,
        logger: this.logger
      }
    })]));
  }

  /** Check the SMTP settings, to know about a mistake before the first email. */
  async check() {
    if (!this.smtp) {
      if (process.env.NODE_ENV !== 'development') {
        this.logger.warn('No email will be sent: SMTP_HOST is not configured.');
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

  sendPasswordChanged(user) {
    return this.sendToUser(user, 'passwordchanged', { link: config.websiteRoot + '/lostpassword' });
  }

  /** Without SMTP server, the emails are only displayed, and not in production. */
  canSend() {
    return !!this.smtp || process.env.NODE_ENV !== 'production';
  }

  /** The representatives have no account, so no language: use the one of the region of the condominium. */
  sendRepresentative(guest, { token, date, ...locals }, region) {
    const language = LANGUAGES.includes(region) ? region : DEFAULT_LANGUAGE;
    return this.send(guest.contact.email, 'representative', {
      ...locals,
      user: guest,
      date: new Date(date).toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: config.timeZone }),
      link: config.websiteRoot + '/vote/' + token
    }, language);
  }

  /** An SCI is always in France. Returns undefined when the email is not sent. */
  sendRentReminder(tenant, { calls, total, ...locals }) {
    const money = (amount) => amount.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
    return this.send(tenant.email, 'rentreminder', {
      ...locals,
      user: { contact: tenant },
      total: money(total),
      calls: calls.map(({ type, period, duedate, remaining }) => ({ type, period, date: new Date(duedate).toLocaleDateString('fr-FR', { timeZone: 'UTC' }), amount: money(remaining) }))
    }, 'fr');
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
  send(toemail, model, locals, language = DEFAULT_LANGUAGE) {
    const locale = LANGUAGES.includes(language) ? language : DEFAULT_LANGUAGE;
    const sending = this.emails[locale].send({
      template: model,
      message: {
        to: toemail,
        attachments: [LOGO]
      },
      locals: {
        ...locals,
        locale,
        website: config.websiteRoot,
        logo: LOGO.cid,
        // The routes are relative to the website
        link: locals.link || (locals.route ? config.websiteRoot + locals.route : config.websiteRoot)
      }
    }).catch((error) => {
      this.logger.error('Cannot send the email `' + model + '`: ' + error.message);
    }).finally(() => {
      this.pending.delete(sending);
    });
    this.pending.add(sending);
    return sending;
  }
}
