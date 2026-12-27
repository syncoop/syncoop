import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pug from 'pug';
import * as condominiums from '../db/condominiums.js';
import { id } from '../db/connection.js';
import { meters, readings } from '../db/management.js';
import { meterlinks, meterrequests } from '../db/meterlinks.js';
import { toId } from '../db/sci.js';
import { getSettings } from '../modules/settings.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { decrypt, encrypt } from './mail/secrets.js';
import { reserve } from './quota.js';
import { addDays, addMonths, formatDay, getToday, toDay } from './scirules.js';
import { getTexts } from './texts.js';

const YEARS = 3; // Longest consent
const ASKED = 30; // Largest number of requests of a condominium or an SCI in a month
const RETRY_DAYS = 7; // When nothing new is published
const OVERLAP = 2; // Months read again: an index can be corrected
const DAYS = 365; // Days of a single call
const LATE_DAYS = 10; // A day without value is not expected anymore
const SHOWN_DAYS = 90; // Why it ended
const KEPT_YEARS = 5; // Proof of a consent, after its end
const renderConsent = pug.compileFile(fileURLToPath(new URL('../emails/meterconsent.pug', import.meta.url)));

const toText = (date) => date.toISOString().slice(0, 10);
const getDay = () => toText(getToday());
const readDay = (value) => (/^\d{4}-\d{2}-\d{2}/.test(value ?? '') && !Number.isNaN(Date.parse(value.slice(0, 10))) ? value.slice(0, 10) : undefined);

/** Some meters publish every day: the last reading of each month is enough, with the first and the last ones and the replacements. */
export const keepMonthly = (list) => list.filter(({ date, reset }, index) => index === 0 || index === list.length - 1 || reset !== undefined || list[index + 1].date.slice(0, 7) !== date.slice(0, 7));

/**
 * What was used each day, added to the last known reading: { date, value, reset }. It stops at a day which can still come. The day of a
 * reading counts in it.
 */
export function addUses(base, uses, end) {
  const values = new Map(uses.map(({ date, value }) => [date, value]));
  const list = [];
  let total = base.reset ?? base.value;
  let estimated = false;
  for (let date = addDays(base.date, 1); date <= end; date = addDays(date, 1)) {
    const value = values.get(toText(date));
    if (value === undefined && date > addDays(end, -LATE_DAYS)) {
      break;
    }
    estimated ||= value === undefined;
    total += value || 0;
    list.push({ date: toText(date), value: Math.round(total * 1000) / 1000, ...(estimated && { estimated: true }) });
  }
  // Nothing at all: maybe a meter which stopped
  return values.size > 0 ? list : [];
}

/**
 * Meters read by the service of their network, with one account for the whole server. The holder of the contract of each meter gives their consent
 * here, for a condominium, a company or themselves. The calls are few: all the accesses are checked with one call a day, and each meter is asked
 * about once a month, only for what is missing. With a personal module, the holder gives their own token instead of a consent. With others,
 * they agree on the page of the service, which keeps the proof.
 */
export default class MeterLinkService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getProvider({ provider }) {
    return this.container.get('module').find('metering', provider);
  }

  /** Without what is only for the server. `text` is the consent, to fill with what the holder writes. */
  async getAll(condo, language) {
    const modules = await this.container.get('module').getActive('metering');
    const names = Object.fromEntries((await this.container.get('module').getStates('metering')).map(({ module }) => [module.id, module.name]));
    const all = await meterlinks.getAll(condo._id, { $or: [{ current: true }, { error: { $exists: true }, ended: { $gt: addDays(new Date(), -SHOWN_DAYS) } }] });
    // The last one of each meter
    const links = [...new Map(all.map((link) => [String(link.meter), link])).values()];
    return {
      providers: modules.map((module) => ({ id: module.id, name: module.name, types: module.types, ...(module.personal || module.connect ? { personal: !!module.personal, website: module.website } : { years: YEARS, text: this.getText(module, language) }) })),
      links: links.map(({ _id, meter, provider, number, state, holder, consent, from, until, last, read, next, error, reason, proof }) => ({ _id, meter, provider, name: names[provider] || provider, number, state, holder: holder?.name, ...(!consent && { outside: true }), from, until, last, read, next, error, reason, proof }))
    };
  }

  getText({ id: module, name }, language) {
    return getTexts({ language }).metering_consent.replaceAll('{operator}', getSettings(module).company).replaceAll('{service}', name);
  }

  readValues(module, { number, company, name, email, postalcode, from, until }) {
    const delivery = module.readNumber(number);
    if (!delivery) {
      throw new RuleError('metering_number', 'The number of the delivery point is not valid.');
    }
    const [today, start, end] = [getToday(), readDay(from), readDay(until)];
    if (!start || !end || !(toDay(start) < today && toDay(start) >= addMonths(today, -12 * module.history)) || !(toDay(end) > today && toDay(end) <= addMonths(today, 12 * YEARS))) {
      throw new RuleError('metering_dates', 'The dates of the consent are not valid.');
    }
    return { number: delivery, holder: { company: company === true, name, email, postalcode: String(postalcode ?? '').replace(/\s/g, '') }, from: start, until: end };
  }

  /** The user holds the contract of the meter, or represents its holder: they give the consent, which is kept as they read it. */
  async create(condo, meterid, user, { provider, agreed, language, ...values }, ip) {
    const module = await this.container.get('module').check('metering', String(provider));
    const meter = await meters.getById(condo._id, toId(meterid));
    if (!meter) {
      return null;
    }
    if (!module.types.includes(meter.type) || meter.removed) {
      throw new RuleError('metering_type', 'This service does not read this meter.');
    }
    if (module.personal) {
      return this.connect(module, condo, meter, values);
    }
    if (module.connect) {
      return this.send(module, condo, meter, user, values);
    }
    if (agreed !== true) {
      throw new RuleError('metering_agreed', 'The consent is required.');
    }
    const contact = (await this.container.get('user').getById(id(user._id.toString()))).contact;
    const known = this.readValues(module, values);
    const spoken = language === 'en' ? 'en' : 'fr';
    const link = meterlinks.validate({
      condo: condo._id, meter: meter._id, provider: module.id, current: true, state: 'waiting', uncertain: true, ...known,
      consent: { user: user._id, name: [contact.firstname, contact.lastname].filter(Boolean).join(' '), date: new Date(), ip, language: spoken, text: this.fill(this.getText(module, spoken), known, spoken) }
    });
    await this.count(condo);
    const created = await this.save(link);
    await runAlone('meterlink' + created._id, () => this.request(created));
    return { _id: created._id };
  }

  async count(condo) {
    if (!await reserve([['metering ' + condo._id, ASKED]])) {
      throw new RuleError('metering_quota', 'Too many requests this month.');
    }
  }

  save(link) {
    return meterlinks.create(link).catch((error) => {
      throw error?.code === 11000 ? new RuleError('metering_linked', 'This meter or this delivery point is already connected.') : error;
    });
  }

  /** With the token of the holder: it is tried at once, and the readings come right after. */
  async connect(module, condo, meter, { token: given, number, from }) {
    const token = String(given ?? '').trim().slice(0, 5000);
    const delivery = token && module.readNumber(number, token);
    if (!delivery) {
      throw new RuleError(token ? 'metering_number' : 'metering_token', 'The token and the number of the meter are required.');
    }
    const start = this.readStart(module, from);
    await this.count(condo);
    await module.check({ token }, delivery);
    return this.start(module, { condo: condo._id, meter: meter._id, number: delivery, from: start, credentials: encrypt({ token }) });
  }

  readStart(module, from) {
    const [today, start] = [getToday(), readDay(from)];
    if (!start || !(toDay(start) < today && toDay(start) >= addMonths(today, -12 * module.history))) {
      throw new RuleError('metering_dates', 'The first day is not valid.');
    }
    return start;
  }

  async start(module, values) {
    const link = await this.save({ ...values, provider: module.id, current: true, state: 'active', next: new Date() });
    await runAlone('meterlink' + link._id, () => this.readUses(module, link, new Date())).catch((error) => this.logger.warn('The meter link #' + link._id + ' will be read later: ' + error.message));
    return { _id: link._id };
  }

  /** Address where the holder agrees. The number is known before: what comes back must be for this meter. */
  async send(module, condo, meter, user, { number, from }) {
    const delivery = module.readNumber(number);
    if (!delivery) {
      throw new RuleError('metering_number', 'The number of the delivery point is not valid.');
    }
    const start = this.readStart(module, from);
    if (await meterlinks.collection.findOne({ current: true, $or: [{ meter: meter._id }, { provider: module.id, number: delivery }] })) {
      throw new RuleError('metering_linked', 'This meter or this delivery point is already connected.');
    }
    await this.count(condo);
    // Some services only accept 100 characters
    const state = String(condo._id) + randomBytes(36).toString('hex');
    await meterrequests.create({ condo: condo._id, meter: meter._id, provider: module.id, number: delivery, from: start, user: id(user._id.toString()), state });
    return { url: module.connect(state) };
  }

  /** The user comes back with an identifier which is easy to guess: only the right number shows that it is their agreement. */
  async finish(condo, user, { state, ...query }) {
    const request = await meterrequests.collection.findOne({ condo: condo._id, user: id(user._id.toString()), state: String(state ?? '') });
    if (!request) {
      throw new RuleError('metering_state', 'The request expired: start again.');
    }
    const module = await this.container.get('module').check('metering', request.provider);
    const used = { condo: condo._id, _id: request._id };
    let access;
    try {
      access = await module.finish(query);
    } catch (error) {
      // The page can be loaded again when the service is only late
      if (error.code !== 'metering_waiting' && !error.whole && !error.uncertain) {
        await meterrequests.collection.remove(used);
      }
      throw error;
    }
    if ((await meterrequests.collection.remove(used)).deleted === 0) {
      throw new RuleError('metering_state', 'The request was already used.');
    }
    if (!access.numbers.includes(request.number)) {
      throw new RuleError('metering_other', 'The agreement is for another meter.');
    }
    const { meter, number, from } = request;
    return this.start(module, { condo: condo._id, meter, number, from, reference: access.reference, ...(access.until && { until: access.until }) });
  }

  fill(text, { number, holder: { name, postalcode }, from, until }, language) {
    const values = { holder: name, postalcode, number, from: formatDay(from, language), until: formatDay(until, language) };
    return Object.entries(values).reduce((result, [key, value]) => result.replaceAll('{' + key + '}', () => value), text);
  }

  set({ _id }, values, removed = []) {
    return meterlinks.collection.update({ _id }, { $set: values, ...(removed.length > 0 && { $unset: Object.fromEntries(removed.map((key) => [key, ''])) }) });
  }

  /** Ask for the access. After an answer which was lost, the access which already exists is the one of this request. */
  async request(link) {
    const module = this.getProvider(link);
    try {
      let access;
      try {
        access = await module.request({ ...link, start: getDay() });
      } catch (error) {
        if (error.code !== 'metering_exists' || !link.lost) {
          throw error;
        }
        access = (await module.getAccesses()).find(({ number, state }) => number === link.number && ['waiting', 'active'].includes(state));
        if (!access) {
          throw error;
        }
      }
      const { reference, state, until } = access;
      await this.set(link, { reference, state: state === 'active' ? 'active' : 'waiting', next: new Date(), checked: new Date(), ...(until && { accessuntil: until }) }, ['uncertain', 'error', 'reason']);
    } catch (error) {
      if (error.uncertain || error.whole) {
        // Asked again by the next job
        this.logger.warn('No answer for the meter link #' + link._id + ': ' + error.message);
        await this.set(link, { uncertain: true, error: error.code });
        return;
      }
      await this.end(link, 'failed', { error: error.code || 'metering_refused', reason: error.details?.reason }, !!link.automatic);
      throw error;
    }
  }

  async end(link, state, { error, reason } = {}, tell = true) {
    await this.set(link, { state, ended: new Date(), ...(error && { error }), ...(reason && { reason: String(reason).slice(0, 500) }) }, ['current', 'uncertain', 'next', 'credentials']);
    if (tell) {
      await this.notifyManagers(link, 'ended');
    }
  }

  /** The consent is taken back: nothing is read anymore, even when the service does not answer. */
  async stop(condo, meterid) {
    const [link] = await meterlinks.getAll(id(condo._id.toString()), { meter: toId(meterid), current: true });
    if (!link) {
      return null;
    }
    return runAlone('meterlink' + link._id, async () => {
      if (!link.consent) {
        // There is no consent to prove here
        await meterlinks.remove(link.condo, { _id: link._id });
        return { stopped: true };
      }
      await this.set(link, { state: 'revoking' }, ['next', 'error', 'reason']);
      await this.revoke(link).catch((error) => this.logger.warn('The meter link #' + link._id + ' will be revoked later: ' + error.message));
      return { stopped: true };
    });
  }

  async revoke(link) {
    let { reference } = link;
    const module = this.getProvider(link);
    if (!reference && link.uncertain) {
      reference = (await module.getAccesses()).find(({ number, state }) => number === link.number && ['waiting', 'active'].includes(state))?.reference;
    }
    if (reference) {
      await module.revoke(reference);
    }
    await this.end(link, 'ended', {}, false);
  }

  /** Before the condominium is removed or archived. */
  async stopAll(condoid) {
    for (const { meter } of await meterlinks.getAll(id(condoid.toString()), { current: true })) {
      await this.stop({ _id: condoid }, meter);
    }
  }

  async getProof(condo, meterid) {
    const [link] = await meterlinks.getAll(condo._id, { meter: toId(meterid), current: true });
    return link?.consent ? this.render(link) : null;
  }

  render({ _id, number, holder, consent, provider, from, until, ended }) {
    const { language } = consent;
    const texts = getTexts({ language });
    const day = (value) => formatDay(value, language);
    const html = renderConsent({
      t: (key) => texts[key], language, holder, number, consent, reference: String(_id), operator: getSettings(provider).company, service: this.getProvider({ provider }).name, from: day(from), until: day(until),
      date: consent.date.toISOString(), ended: ended && day(ended.toISOString().slice(0, 10))
    });
    return this.container.get('document').renderPDF(html);
  }

  /* ---- Every day ---- */

  async runAll(now = new Date()) {
    const getNames = (list) => new Set(list.map(({ id: provider }) => provider));
    const active = getNames(await this.container.get('module').getActive('metering'));
    const ready = getNames(await this.container.get('module').getConfigured('metering'));
    const current = await meterlinks.collection.find({ current: true });
    for (const provider of new Set(current.map((link) => link.provider))) {
      const module = this.getProvider({ provider });
      const links = current.filter((link) => link.provider === provider);
      if (module && ready.has(provider)) {
        await this.runProvider(module, active.has(provider) ? links : links.filter(({ state }) => state === 'revoking'), now);
      }
    }
  }

  /** Stops with an error which the next calls would have too. */
  async runProvider(module, links, now) {
    const run = async (list, task) => {
      for (const { _id } of list) {
        try {
          await runAlone('meterlink' + _id, async () => {
            // It maybe changed since the start
            const link = await meterlinks.collection.findOne({ _id, current: true });
            if (link) {
              await task(link);
            }
          });
        } catch (error) {
          this.logger.error(error);
          if (error.whole || error.uncertain) {
            throw error;
          }
        }
      }
    };
    if (!module.getAccesses) {
      await run(links.filter(({ next }) => !(next > now)), (link) => this.readUses(module, link, now));
      return;
    }
    await run(links.filter(({ state }) => state === 'revoking'), (link) => this.revoke(link));
    await run(links.filter(({ state, uncertain }) => state !== 'revoking' && uncertain), (link) => this.request({ ...link, lost: true, automatic: true }));
    const asked = links.filter(({ state, uncertain }) => state !== 'revoking' && !uncertain);
    if (asked.length === 0) {
      return;
    }
    const accesses = new Map((await module.getAccesses()).map((access) => [access.reference, access]));
    await run(asked, async (link) => {
      if (link.state !== 'revoking') {
        await this.follow(module, link, accesses.get(link.reference), now);
      }
    });
  }

  async follow(module, link, access, now) {
    const today = toText(toDay(now));
    if (link.until < today) {
      await this.end(link, 'ended');
      return;
    }
    if (access) {
      const { state, until, proof, reason } = access;
      if (['refused', 'ended'].includes(state)) {
        // An access lasts a year at most: it is asked again as long as the consent is valid
        if (state === 'ended' && until && until <= today && link.until > today) {
          await this.request({ ...link, automatic: true });
        } else {
          await this.end(link, state, { error: 'metering_' + state, reason });
        }
        return;
      }
      await this.set(link, { state, checked: now, ...(until && { accessuntil: until }) });
      await this.followProof(module, link, proof);
      if (state === 'active' && !(link.next > now)) {
        await this.read(module, link, now);
      }
    }
  }

  /** The service checks some consents: without an answer in 20 working days, it closes the access. */
  async followProof(module, link, proof) {
    if (proof === 'asked') {
      await module.sendProof(link.reference, await this.render(link));
      await this.set(link, { proof: 'sent' });
    } else if (proof && proof !== link.proof) {
      await this.set(link, { proof });
      if (proof === 'refused') {
        await this.notifyManagers(link, 'ended');
      }
    }
  }

  async read(module, link, now) {
    const today = toText(toDay(now));
    const start = link.last ? toText(addMonths(toDay(link.last), -OVERLAP)) : link.from;
    try {
      await this.keep(link, await module.getReadings(link.number, start > link.from ? start : link.from, today), now);
    } catch (error) {
      await this.delay(link, error, now);
    }
  }

  /** What was used since the last reading. The index of the meter stays the right one when a first reading was written. */
  async readUses(module, link, now) {
    if (link.until && link.until < toText(toDay(now))) {
      await this.end(link, 'ended');
      return;
    }
    const credentials = link.credentials ? decrypt(link.credentials) : {};
    const [known] = await readings.getAll(link.condo, { meter: link.meter }, { date: -1 });
    const base = known || { date: toDay(link.from), value: 0 };
    const limit = addDays(base.date, DAYS);
    const yesterday = addDays(getToday(now), -1);
    const end = limit < yesterday ? limit : yesterday;
    try {
      if (!credentials) {
        throw new RuleError('metering_token', 'The token cannot be read anymore.');
      }
      const list = end > base.date ? addUses(base, await module.getUses(credentials, link.number, toText(addDays(base.date, 1)), toText(addDays(end, 1))), end) : [];
      await this.keep(link, list.length > 0 && !known ? [{ ...base, date: toText(base.date) }, ...list] : list, now, end < yesterday);
    } catch (error) {
      if (error.code === 'metering_token') {
        await this.end(link, 'ended', { error: error.code });
        return;
      }
      // Maybe the holder ended it on the site of the service
      if (module.getAccess && !error.whole && !error.uncertain && !(await module.getAccess(link.reference)).numbers.includes(link.number)) {
        await this.end(link, 'ended', { error: 'metering_ended' });
        return;
      }
      await this.delay(link, error, now);
    }
  }

  async keep(link, found, now, more = false) {
    const list = keepMonthly(found).map((reading) => ({ ...reading, date: toDay(reading.date) }));
    const lower = await this.container.get('meter').addAutomatic(link, list);
    const last = list.length > 0 ? toText(list.at(-1).date) : link.last;
    const isNew = last !== link.last;
    const next = more && isNew ? addDays(now, 1) : isNew ? new Date(Math.max(addDays(addMonths(toDay(last), 1), 3), addDays(now, 1))) : addDays(now, RETRY_DAYS);
    await this.set(link, { read: now, next, ...(last && { last }), ...(lower && { error: 'reading_lower_automatic' }) }, lower ? ['reason'] : ['error', 'reason']);
  }

  /** An error of the service is for all the meters, and tried again the next day. */
  async delay(link, error, now) {
    if (!error.whole && !error.uncertain) {
      await this.set(link, { next: addDays(now, RETRY_DAYS), error: error.code || 'metering_refused', ...(error.details?.reason && { reason: error.details.reason }) });
    }
    throw error;
  }

  async applyRetention(now = new Date()) {
    return meterlinks.collection.remove({ current: { $exists: false }, ended: { $lt: addMonths(now, -12 * KEPT_YEARS) } });
  }

  async notifyManagers({ condo: condoid, number }, type) {
    try {
      const condo = await condominiums.getById(condoid);
      if (condo) {
        await this.container.get('notification').pushNotificationToUsers(await this.container.get('condominium').getManagers(condo), {
          title: 'notif.meterlink_' + type, description: 'notif.meterlink_' + type + '_descr', condo: condo._id, icon: 'counter', category: 'other', label: number, route: '/condominium/' + condo._id + '/meters'
        });
      }
    } catch (error) {
      this.logger.error(error);
    }
  }

  /** What a user consented to. */
  getOfUser(user) {
    return meterlinks.collection.find({ 'consent.user': user }, { projection: { number: 1, provider: 1, state: 1, holder: 1, from: 1, until: 1, 'consent.date': 1, 'consent.text': 1, ended: 1 } });
  }

}
