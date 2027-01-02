import { visible, portfolios } from './portfolio.js';
import { settings as agencySettings, validate } from './agencyRules.js';
import * as estates from '../db/estates.js';
import { allocate, startTrial } from './subscriptions.js';
import { supportRead } from './audit.js';
import db, { id } from '../db/connection.js';
import * as hoas from '../db/hoas.js';
import * as condominiums from '../db/condominiums.js';
import { connectors } from '../db/connectors.js';
import config from '../config.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { isSiren } from './invoice/fields.js';
import { getType, prepareImage } from './invoice/image.js';

const LOGO_SIDE = 128;
const MAX_ESTATES = 2000;
const ROLES = { manager: 'users', accountant: 'accountants' }; // Where they are in the organisation

function prepareProfile(hoa) {
  if (hoa.profile === 'professional' && (typeof hoa.siren !== 'string' || !isSiren(hoa.siren))) {
    throw new RuleError('organisation_siren', 'Invalid SIREN.');
  }
  delete hoa.personal;
}

function getRole(role) {
  if (typeof role !== 'string' || !Object.hasOwn(ROLES, role)) {
    throw new InvalidRequestError('Unknown role.');
  }
  return ROLES[role];
}

export default class HOAService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  checkHOAPermissions(req, res, next, permission) {
    return hoas.getById(id(req.params.hoaid)).then(async (hoa) => {
      if (hoa == null) {
        this.logger.warn('Cannot found HOA #' + req.params.hoaid);
        return res.sendStatus(404);
      }

      let authorized = (hoa.owner.toString() === req.user._id.toString());
      if (!authorized && permission === 'read') {
        [...(hoa.users || []), ...(hoa.accountants || [])].forEach((u) => {
          if (u.toString() === req.user._id.toString()) {
            authorized = true;
          }
        });
      }

      req.auditScope = { hoa: String(hoa._id) };
      const support = await supportRead(req, res, req.auditScope.hoa, permission);
      if (support === null) return;
      if (support) authorized = true;
      if (authorized && hoa.twofactor && !req.user.secured) {
        throw new RuleError('twofactor_required', 'The two-step sign-in is required to manage this organisation.');
      }
      if (authorized) {
        req.hoa = hoa;
        next();
      } else {
        this.logger.warn('User #' + req.user._id + ' do not have `' + permission + '` permission access on HOA #' + req.params.hoaid);
        return res.sendStatus(401);
      }
    });
  }

  checkHOAReadPermissions(req, res, next) {
    return this.checkHOAPermissions(req, res, next, 'read');
  }

  checkHOAWritePermissions(req, res, next) {
    return this.checkHOAPermissions(req, res, next, 'write');
  }

  listOrganisations() {
    return hoas.listOrganisations();
  }

  getAllByUser(userid) {
    return hoas.getAllByUser(id(userid.toString()));
  }

  /** Agreement required by the article 28 of the GDPR: the association decides, and the operator of this server only processes the data for it. */
  getProcessing(userid, version) {
    if (version !== config.legal.processing) {
      throw new RuleError('processing_required', 'The current data processing agreement must be accepted.');
    }
    return { version, date: new Date(), user: id(userid.toString()) };
  }

  /** Ask all the managers and the accountants for the two-step sign-in. The one who asks for it needs it first. */
  async setTwoFactor(hoa, user, required) {
    if (required && !user.secured) {
      throw new RuleError('twofactor_first', 'Enable the two-step sign-in of your own account first.');
    }
    return hoas.setTwoFactor(hoa._id, required === true);
  }

  /** Without a new `file`, the logo stays unless `remove` is asked. */
  async setLook(hoa, { colour, icon, remove }, file = undefined) {
    if (file && !['jpeg', 'png'].includes(getType(file))) {
      throw new RuleError('picture_type', 'A JPEG or PNG picture is required.');
    }
    const logo = file ? 'data:image/png;base64,' + (await prepareImage(file, 0, LOGO_SIDE, 'image/png')).toString('base64') : (remove !== 'true' && hoa.look?.logo);
    const look = { ...(colour && { colour }), ...(icon && { icon }), ...(logo && { logo }) };
    await hoas.setLook(hoa._id, look);
    return look;
  }

  async acceptProcessing(hoa, userid, version) {
    return hoas.setProcessing(hoa._id, this.getProcessing(userid, version));
  }

  async ensurePersonal(userid, { address, processing, language }) {
    if (!config.personalOrganization) throw new InvalidRequestError('Personal organisations are disabled.');
    const owner = id(userid.toString());
    const agreement = this.getProcessing(owner, processing);
    const user = await this.container.get('user').getById(owner);
    const { firstname, lastname, address: home } = user.contact || {};
    const personal = await hoas.ensurePersonal(owner, {
      name: [firstname, lastname].filter(Boolean).join(' ').trim() || user.username,
      language: language ?? (user.language === 'fr' ? 'fr' : 'en'),
      address: home?.street ? home : address,
      processing: agreement
    });
    if (personal.created && config.plan?.trialDays) await startTrial(personal, config.plan.trialDays);
    return personal;
  }

  async create(userid, hoa) {
    prepareProfile(hoa);
    hoa.language ??= (await this.container.get('user').getById(id(userid.toString())))?.language === 'fr' ? 'fr' : 'en';
    hoa.processing = this.getProcessing(userid, hoa.processing);
    // The managers are added afterwards, from their email address
    delete hoa.users;
    delete hoa.accountants;
    delete hoa.twofactor;
    delete hoa.look;

    this.logger.info('Creating new HOA for user #' + userid);
    const professional = hoa.profile === 'professional';
    const days = professional && config.plan?.pro ? config.plan.pro.trialDays : config.plan?.trialDays;
    const settings = professional && hoa.activities !== undefined && validate(agencySettings, { brand: hoa.name, activities: hoa.activities });
    if (days || settings) {
      if (settings) delete hoa.activities;
      return db.transaction(async () => {
        const created = await hoas.create(id(userid.toString()), { ...hoa });
        if (settings) await db.get('agencysettings').insert({ _id: created._id, settings, version: 1 });
        if (days) await startTrial(created, days);
        return created;
      });
    }
    return hoas.create(id(userid.toString()), hoa);
  }

  /**
   * One rule for the documents, the letters, the text messages and the emails to people without account: the language of the organisation, or else
   * the one of the law of the condominium. The users have their own one for their notifications.
   */
  async getLanguage(condo) {
    const { language } = (condo.hoa && await this.getById(condo.hoa)) || {};
    return language || (condo.type === 'sci' || condo.region?.startsWith('fr') ? 'fr' : 'en');
  }

  async update(hoaid, hoa) {
    const key = id(hoaid.toString());
    const previous = await hoas.getById(key);
    if (previous?.profile === 'professional' && (hoa.profile || hoa.siren) && (hoa.profile !== previous.profile || hoa.siren !== previous.siren) &&
        (await connectors.count(key, { kind: 'einvoice' }) || await db.get('einvoices').findOne({ condo: key }))) {
      throw new RuleError('organisation_billing', 'The billing identity is already in use.');
    }
    prepareProfile(hoa);
    delete hoa._id;
    delete hoa.created;
    delete hoa.owner;
    delete hoa.users;
    delete hoa.accountants;
    delete hoa.processing;
    delete hoa.twofactor;
    delete hoa.look;

    this.logger.info('Updating HOA #' + hoaid);
    return hoas.update(id(hoaid.toString()), hoa);
  }

  getById(hoaid) {
    return hoas.getById(id(hoaid.toString()));
  }

  /** The owner of the association first, then the other managers, and the accountants. */
  async getManagers(hoaid) {
    const hoa = await this.getById(hoaid);
    const managers = await Promise.all([hoa.owner, ...(hoa.users || []), ...(hoa.accountants || [])].map((userid) => this.container.get('user').getById(userid)));
    return managers.filter((manager) => manager != null).map(({ _id, contact }) => ({
      _id,
      contact: { firstname: contact.firstname, lastname: contact.lastname, email: contact.email },
      owner: _id.toString() === hoa.owner.toString(),
      ...((hoa.accountants || []).some((userid) => userid.toString() === _id.toString()) && { accountant: true })
    }));
  }

  /** Only the users who confirmed their email address can manage an association. */
  async addManager(hoa, email, role = 'manager', restricted = false) {
    if (typeof email !== 'string' || !email.includes('@')) {
      throw new InvalidRequestError('An email address is required.');
    }
    const list = getRole(role);
    const user = await this.container.get('user').getByEmail(email);
    if (!user || user.state !== 'active') {
      throw new RuleError('manager_unknown', 'No active user has this email address.');
    }
    if ([hoa.owner, ...(hoa.users || []), ...(hoa.accountants || [])].some((userid) => userid.toString() === user._id.toString())) {
      throw new RuleError('manager_exists', 'This user is already a manager.');
    }
    this.logger.info('Adding ' + role + ' #' + user._id + ' to HOA #' + hoa._id);
    await allocate(hoa._id, 'collaborators', async () => {
      const result = await hoas.addUser(hoa._id, user._id, list);
      if (result.matched && restricted && hoa.profile === 'professional') {
        await portfolios.update({ hoa: hoa._id, user: String(user._id) }, { $set: { all: false, entities: [], job: 'standard', cover: [], from: null, until: null } }, { upsert: true });
      }
    });
    return this.getManagers(hoa._id);
  }

  findManager(hoa, userid) {
    return [...(hoa.users || []), ...(hoa.accountants || [])].find((user) => user.toString() === userid);
  }

  /** It counts from their next action, without a new sign-in. */
  async setManagerRole(hoa, userid, role) {
    const list = getRole(role);
    const manager = this.findManager(hoa, userid);
    if (!manager) {
      return null;
    }
    this.logger.info('Changing manager #' + userid + ' of HOA #' + hoa._id + ' to ' + role);
    await hoas.setUserRole(hoa._id, manager, list);
    return this.getManagers(hoa._id);
  }

  async removeManager(hoa, userid) {
    const manager = this.findManager(hoa, userid);
    if (!manager) {
      return null;
    }
    this.logger.info('Removing manager #' + userid + ' from HOA #' + hoa._id);
    await db.transaction(async () => {
      await hoas.removeUser(hoa._id, manager);
      await portfolios.remove({ hoa: hoa._id, user: String(manager) });
    });
    return this.getManagers(hoa._id);
  }

  getByIdPublic(hoaid) {
    return hoas.getById(id(hoaid.toString())).then((hoa) => {
      delete hoa.owner;
      delete hoa.users;
      delete hoa.accountants;
      delete hoa.processing;
      return hoa;
    })
  }

  /** The accounting and the documents of its condominiums depend on the association. */
  async remove(hoaid) {
    if ((await condominiums.getAllByHOA(id(hoaid.toString()))).length > 0) {
      throw new RuleError('hoa_not_empty', 'The association still has condominiums.');
    }
    if (await db.get('einvoices').findOne({ condo: id(String(hoaid)) })) {
      throw new RuleError('organisation_billing', 'The organisation has invoices.');
    }
    this.logger.info('Removing HOA #' + hoaid);
    // Its accounts with the register and the letter providers
    await this.container.get('drive').forget(id(hoaid.toString()));
    await connectors.remove(id(hoaid.toString()), {});
    for (const name of ['agencyapplications', 'agencybank', 'agencyleads', 'agencyauth']) await db.get(name).remove({ hoa: id(hoaid.toString()) });
    await db.get('agencysettings').remove({ _id: id(hoaid.toString()) });
    return hoas.removeById(id(hoaid.toString()));
  }

  async createCondominium(hoaid, values) {
    this.logger.info('Creating new Condominium for HOA #' + hoaid);
    // From a form: it can be a text
    const nbestates = Number(values.nbestates ?? 0);
    if (!Number.isInteger(nbestates) || nbestates < 0 || nbestates > MAX_ESTATES) {
      throw new InvalidRequestError('The number of estates is between 0 and ' + MAX_ESTATES + '.');
    }
    if (values.estates !== undefined) {
      try {
        estates.validateInitialEstates(values.estates, nbestates);
      } catch {
        throw new InvalidRequestError('Invalid initial estates.');
      }
    }
    return allocate(hoaid, 'entities', () => this.writeCondominium(hoaid, { ...structuredClone(values), nbestates }));
  }

  writeCondominium(hoaid, create) {
    return condominiums.create(id(hoaid), create.condo).then(async (condo) => {
      this.logger.info('Condominium #' + condo._id + ' created, initializing default accounting...')
      const accounting = this.container.get('accounting');
      await accounting.findAccountingNumber(condo.region, 'financial', '512').then((number) => {
        if (number !== undefined && number !== null) {
          return accounting.createAccountingNumber({
            label: number.label + ' ' + condo.name,
            region: condo.region,
            nclass: 'financial',
            code: '512-01',
            parent: number._id
          }, condo._id);
        } else {
          this.logger.error('Cannout found financial accounting number 512 on region `' + condo.region + '`');
        }
      });

      if (create.estatesets && create.estatesets.length > 0) {
        const { nbestates } = create;
        const step = Math.floor(nbestates / create.estatesets.length);
        const remainder = nbestates % create.estatesets.length;
        let countestates = 0;
        for (let i = 0; i < create.estatesets.length; ++i) {
          const estateset = await this.container.get('estateset').create(condo._id, create.estatesets[i]);
          if (nbestates > 0) {
            // The first estate sets take the remaining estates
            const cstep = step + (i < remainder ? 1 : 0);
            for (let j = 0; j < cstep; ++j) {
              const estateService = this.container.get('estate');
              const row = create.estates?.[countestates];
              await estateService.create(condo._id, {
                type: row?.type ?? estateService.getDefaultEstateType(estateset.type),
                num: ++countestates,
                area: row?.area ?? 0,
                fraction: row?.fraction ?? 0,
                resident: row?.resident ?? 0,
                owners: [],
                estateset: estateset._id
              }, condo.region);
            }
          }
        }
      }

      create.exercise.fromdate = new Date(create.exercise.fromdate);
      create.exercise.todate = new Date(create.exercise.fromdate.getTime());
      create.exercise.todate.setFullYear(create.exercise.todate.getFullYear() + 1);
      create.exercise.todate.setDate(create.exercise.todate.getDate() - 1);
      create.exercise.label = create.exercise.fromdate.getFullYear().toString();
      const exercise = await accounting.createExercise(condo._id, create.exercise, condo.region);
      this.logger.info('Setting new accounting exercise #' + exercise._id + ' as opened.');
      await accounting.updateExerciseState(condo._id, exercise._id, 'opened');

      return condo;
    });
  }

  /** What needs attention in each condominium and SCI of the association. */
  async getOverview(hoaid, user) {
    const accounting = this.container.get('accounting');
    const result = [];
    for (const condo of await this.getAllCondominiums(hoaid, false, user)) {
      const { _id, name, type = 'condominium' } = condo;
      const tasks = (await this.container.get('task').getSuggestions(condo, hoaid, true)).map(({ type, count, label, date, target }) => ({ type, count, label, date, target }));
      const waiting = await this.container.get('task').isWaiting(condo);
      if (type === 'sci') {
        result.push({ _id, name, type, regime: condo.company.regime, ...await this.container.get('sci').getOverview(condo), tasks, waiting });
      } else {
        const exercise = await accounting.getCurrentExercise(_id);
        const number = exercise && await accounting.findAccountingNumber(condo.region, 'financial', '512-01', _id);
        const account = number && await accounting.getAccountByAccountingNumber(_id, exercise._id, number._id);
        const worksfund = await this.container.get('funding').getWorksFund(_id);
        result.push({ _id, name, type, worksfund, balance: account?.balance.current ?? 0, exercise: exercise && { label: exercise.label, todate: exercise.todate }, tasks, waiting });
      }
    }
    return result;
  }

  async getAllCondominiums(hoaid, archived = false, user) {
    const entities = (await condominiums.getAllByHOA(id(hoaid.toString()))).filter((condo) => !!condo.archived === archived);
    return user ? visible(await this.getById(hoaid), user, entities) : entities;
  }
}
