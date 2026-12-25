import { createHash } from 'node:crypto';
import config from '../config.js';
import * as condominiums from '../db/condominiums.js';
import { id } from '../db/connection.js';
import { roundAmount } from './AccountingService.js';
import { Connectors } from './connectors.js';
import { InvalidRequestError, RuleError } from './errors.js';
import { runAlone } from './lock.js';
import { refuse, request } from './mail/http.js';
import { countDays } from './scirules.js';
import anah, { download, readCertificate, toUpdate, update } from './register/anah.js';

/** Published every day by the ANAH: https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes */
const API = 'https://tabular-api.data.gouv.fr/api/resources/3ea8e2c3-0038-464a-b17e-cd5c91f65ce2/data/';
const COLUMNS = {
  number: 'numero_immatriculation', name: 'nom_usage_copropriete', address: 'adresse_reference', postalcode: 'code_postal_adresse', city: 'commune_adresse', registered: 'date_immatriculation', updated: 'date_derniere_maj',
  syndictype: 'type_syndic', syndic: 'raison_sociale_representant_legal', mandate: 'mandat_en_cours', mandateend: 'date_fin_dernier_mandat', lots: 'nombre_total_lots', mainlots: 'nombre_lots_habitation_bureaux_commerces', dwellings: 'nombre_lots_habitation',
  parkings: 'nombre_lots_stationnement', period: 'periode_construction'
};
const PAGE = 20;
const NUMBER = /^[A-Z]{2}\d{7}$/;
const sum = (values) => roundAmount(values.reduce((total, value) => total + value, 0));

const format = (date) => new Date(date).toISOString().slice(0, 10).split('-').reverse().join('/');

/**
 * The open data of the register are read here, when the manager asks for it, and the figures of the yearly update are prepared to be copied on its
 * site. A syndic who has a certificate can connect the account of the organisation, and send this update from here.
 */
export default class RegisterService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
    this.connectors = new Connectors('register', { anah });
  }

  check(condo) {
    if (condo.type === 'sci' || (condo.region || 'fr') !== 'fr') {
      throw new RuleError('register_region', 'The register is only for the French condominiums.');
    }
  }

  getState(condo) {
    this.check(condo);
    return { number: condo.registration, siren: condo.siren, search: config.registerSearch };
  }

  save(condo, { number, siren }) {
    this.check(condo);
    const registration = String(number ?? '').toUpperCase().replace(/[\s-]/g, '');
    const company = String(siren ?? '').replace(/\s/g, '');
    if (registration && !NUMBER.test(registration)) {
      throw new RuleError('register_number', 'The number has two letters and seven digits.');
    }
    if (company && !/^\d{9}$/.test(company)) {
      throw new RuleError('siren', 'The SIREN number has nine digits.');
    }
    return condominiums.setRegistration(condo._id, { registration, siren: company });
  }

  /** By number, or by postal code with a word of the street: the addresses are often shortened in the register. */
  async search(condo, { number, postalcode, street }) {
    this.check(condo);
    if (!config.registerSearch) {
      throw new RuleError('register_search', 'The search is disabled on this server.');
    }
    const params = new URLSearchParams({ page_size: PAGE, columns: Object.values(COLUMNS).join(',') });
    const wanted = String(number ?? '').toUpperCase().replace(/[\s-]/g, '');
    if (NUMBER.test(wanted)) {
      params.set('numero_immatriculation__exact', wanted);
    } else {
      const words = String(street ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
      if (!/^\d{5}$/.test(String(postalcode ?? '').trim()) || words.length === 0) {
        throw new InvalidRequestError('A postal code and a word of the street are required.');
      }
      params.set('code_postal_adresse__exact', String(postalcode).trim());
      params.set('adresse_reference__contains', words.sort((a, b) => b.length - a.length)[0]);
    }
    const response = await request(API + '?' + params);
    if (!response.ok) {
      throw refuse(response.status);
    }
    const { data = [], meta } = await response.json();
    return { total: meta?.total ?? data.length, list: data.map((item) => Object.fromEntries(Object.entries(COLUMNS).map(([key, column]) => [key, item[column] ?? undefined]))) };
  }

  /**
   * Figures of a closed year for the update, within two months after the assembly which approves the accounts. Their definitions are in the
   * documentation of the web services: annexes 1 and 2 of the decree 2005-240, and who owes more than two quarters of the charges.
   */
  async getSheet(condo, exerciseid) {
    this.check(condo);
    const statements = await this.container.get('closing').getStatements(condo, id(exerciseid.toString()));
    if (!statements) {
      return null;
    }
    const { exercise, situation, management, called, drafts } = statements;
    const total = (list, codes) => sum(list.filter(({ code }) => codes.test(code)).map(({ amount }) => amount));
    const debtors = situation.claims.filter(({ code }) => /^45/.test(code));
    const estates = new Map((await this.container.get('condominium').getAllEstates(condo._id)).map((estate) => [String(estate._id), estate]));
    const people = new Map();
    const add = (estate, key, amount) => {
      const owner = (estates.get(String(estate))?.owners || []).findLast(({ toDate }) => !toDate || new Date(toDate) > new Date());
      const person = String(owner?.user || owner?.guest || estate);
      const known = people.get(person) || { due: 0, charges: 0 };
      people.set(person, { ...known, [key]: known[key] + amount });
    };
    debtors.forEach(({ estate, amount }) => add(estate, 'due', amount));
    Object.entries(called.charges).forEach(([estate, amount]) => add(estate, 'charges', amount));
    const { _id, label, fromdate, todate, state, approval } = exercise;
    const quarters = 183 / countDays(fromdate, todate);
    const late = [...people.values()].filter(({ due }) => due > 0);
    return {
      exercise: { _id, label, fromdate, todate, state, approval: approval?.date, refused: approval?.state === 'refused' }, drafts,
      current: management.current.expenses.total.actual, exceptional: management.works.expenses.total.actual, worksfund: called.worksfund, debts: total(situation.debts, /^(401|4[234])/),
      unpaid: sum(debtors.map(({ amount }) => amount)), debtors: late.length, late: late.filter(({ due, charges }) => due > charges * quarters).length
    };
  }

  /* ---- Web services ---- */

  /** The declarant is the organisation: the same account is used for all its condominiums. */
  async getAccounts(condo) {
    this.check(condo);
    const [account] = await this.connectors.getAll(condo.hoa);
    if (account.connected && !account.broken && !account.test) {
      account.validto = readCertificate((await this.connectors.getCredentials(condo.hoa, 'anah')).pem).validto;
    }
    return [account];
  }

  saveAccount(condo, provider, values) {
    this.check(condo);
    return this.connectors.save({ _id: condo.hoa }, provider, values, condo.registration);
  }

  removeAccount(condo, provider) {
    return this.connectors.remove(condo.hoa, provider);
  }

  /** What the register would get: its own data, except the figures of the year. */
  async prepare(condo, exerciseid, { late, employees } = {}) {
    const sheet = await this.getSheet(condo, exerciseid);
    if (!sheet) {
      throw new InvalidRequestError('Unknown year.');
    }
    const { exercise, drafts } = sheet;
    if (!condo.registration) {
      throw new RuleError('register_unknown', 'The registration number is required.');
    }
    if (exercise.state !== 'closed' || drafts > 0 || !exercise.approval) {
      throw new RuleError('register_year', 'The year must be closed, and the assembly must have decided about its accounts.');
    }
    const credentials = await this.connectors.getCredentials(condo.hoa, 'anah');
    const known = await download(credentials, condo.registration);
    if (!known.identification || !known.donneesTechniques) {
      throw new RuleError('register_empty', 'The register gives no data for this condominium.');
    }
    const before = known.donneesFinancieres || {};
    const count = late === undefined ? sheet.late : Number(late);
    if (!Number.isInteger(count) || count < 0) {
      throw new InvalidRequestError('The number of debtors is not valid.');
    }
    const employed = employees === undefined ? ['true', 'oui'].includes(String(before.presenceEmployes).toLowerCase()) : employees === true;
    // The register ignores the cents
    const amount = (value) => String(Math.max(0, Math.trunc(value)));
    const closing = format(exercise.todate);
    const figures = {
      premierExerciceComptable: false, comptesNonApprouves: exercise.refused, dateDebutExerciceComptable: format(exercise.fromdate), dateClotureComptes: closing, dateAg: format(exercise.approval),
      ...(!exercise.refused && {
        chargesOperationsCourantes: amount(sheet.current), chargesOperationsExceptionnelles: amount(sheet.exceptional), montantImpayesCoproprietaires: amount(sheet.unpaid), nbDebiteurs: String(count),
        montantDettes: amount(sheet.debts), montantFondTravaux: amount(sheet.worksfund)
      }),
      presenceEmployes: employed
    };
    const values = {
      // A year which was already declared is corrected
      typeMiseAJour: before.dateClotureComptes === closing ? 'STANDARD' : 'ANNUELLE', receptionParMail: false, ...toUpdate(known), donneesFinancieres: figures
    };
    return { credentials, before, values, version: createHash('sha256').update(JSON.stringify(values)).digest('hex') };
  }

  /** To be checked by the manager: the whole declaration is under their responsibility. */
  async getDeclaration(condo, exerciseid, options) {
    const { credentials, before, values, version } = await this.prepare(condo, exerciseid, options);
    const { identification, procedures, donneesTechniques, donneesFinancieres, typeMiseAJour } = values;
    return { version, test: credentials.test, correction: typeMiseAJour === 'STANDARD', before, figures: donneesFinancieres, others: { identification, procedures, donneesTechniques } };
  }

  /** Only what the manager saw is sent. */
  declare(condo, exerciseid, { version, ...options }) {
    return runAlone('register' + condo._id, async () => {
      const { credentials, values, version: current } = await this.prepare(condo, exerciseid, options);
      if (version !== current) {
        throw new RuleError('register_changed', 'The data changed since they were shown.');
      }
      const { attestation, sheet } = await update(credentials, values);
      const documents = this.container.get('document');
      const day = values.donneesFinancieres.dateClotureComptes.replaceAll('/', '-');
      let saved = 0;
      for (const [content, name] of [[attestation, 'Attestation de mise à jour du registre'], [sheet, 'Fiche synthétique']]) {
        if (content) {
          try {
            const file = await documents.writeFile(condo._id, content);
            await documents.create(condo._id, file, { name: (credentials.test ? 'TEST - ' : '') + name + ' ' + day, filetype: 'pdf', category: 'immatriculation', forusers: [] });
            saved++;
          } catch (error) {
            // The update is done: the documents are also on the site of the register
            this.logger.error(error);
          }
        }
      }
      return { declared: true, test: credentials.test, saved };
    });
  }
}
