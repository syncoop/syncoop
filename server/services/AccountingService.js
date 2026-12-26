import { id } from '../db/connection.js';
import * as accountingexercises from '../db/accountingexercises.js';
import * as accountingnumbers from '../db/accountingnumbers.js';
import * as accountingaccounts from '../db/accountingaccounts.js';
import * as accountingentries from '../db/accountingentries.js';
import { EstateSharesError, InvalidRequestError, RuleError } from './errors.js';
import { change } from './lock.js';
import { getToday, toDay } from './scirules.js';

export const DEFAULT_REGION = 'en';

export function roundAmount(amount) {
  // Adding zero avoids to return -0
  return Math.round(amount * 100) / 100 + 0;
}

/**
 * Divide an amount according to the weights, in whole cents and without losing any of them:
 * the remaining cents go to the parts which lost the most by rounding, the first ones when they are equal.
 */
export function divideAmount(amount, weights) {
  const cents = Math.round(Math.abs(Number(amount)) * 100);
  const sign = (Number(amount) < 0) ? -1 : 1;
  const values = weights.map(weight => Number(weight) || 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  const parts = values.map((value, index) => {
    // Ignore the imprecision of the calculation, such as 9.999999999
    const exact = (total > 0) ? Number((cents * value / total).toFixed(6)) : 0;
    return { index, cents: Math.floor(exact), loss: Number((exact - Math.floor(exact)).toFixed(6)) };
  });
  const remaining = (total > 0) ? cents - parts.reduce((sum, part) => sum + part.cents, 0) : 0;
  [...parts].sort((a, b) => b.loss - a.loss || a.index - b.index).slice(0, remaining).forEach((part) => {
    part.cents++;
  });
  return parts.map(part => roundAmount(sign * part.cents / 100));
}

export default class AccountingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAllExercises(condoid, states = undefined) {
    if (states !== undefined && !Array.isArray(states)) {
      states = [ states ];
    }
    return accountingexercises.getAll(id(condoid.toString()), states);
  }

  getCurrentExercise(condoid) {
    return this.getAllExercises(condoid).then((exercises) => {
      return exercises.find(exercise => exercise.state === 'opened');
    });
  }

  sanitizeInput (exercise) {
    delete exercise._id;
    delete exercise.condo;
    delete exercise.state;

    if (exercise.fromdate) {
      exercise.fromdate = new Date(exercise.fromdate);
    }
    if (exercise.todate) {
      exercise.todate = new Date(exercise.todate);
    }
  }

  async createExercise(condoid, exercise, region = undefined) {
    this.sanitizeInput(exercise);
    await this.checkExerciseDates(condoid, exercise);
    if (region === undefined) {
      region = DEFAULT_REGION;
    }
    exercise.condo = id(condoid.toString());
    exercise.state = 'draft';
    this.logger.info('Creating new exercise for condominium #' + condoid, exercise);
    return accountingexercises.create(exercise).then(async (res) => {
      const numbers = await this.getAllAccountingNumbers(region, undefined, undefined, condoid);
      await this.createAccounts(condoid, res._id, numbers.map(number => number._id));
      await this.container.get('expense').extend(condoid, res);
      return res;
    });
  }

  createAccounts(condoid, exerciseid, numberids) {
    this.logger.info('Creating missing accounts for exercise #' + exerciseid, numberids);
    return Promise.all(numberids.map(numberid =>
      accountingaccounts.createIfMissing(id(condoid.toString()), id(exerciseid.toString()), id(numberid.toString()))
    ));
  }

  createEntryAccounts(entry) {
    const numberids = new Set((entry.splits || []).map(split => split.accountnumber.toString()));
    return this.createAccounts(entry.condo, entry.exercise, [...numberids]);
  }

  getExercise(condoid, exerciseid) {
    return accountingexercises.getById(id(condoid.toString()), id(exerciseid.toString()));
  }

  /** Two years never share a day: the year of an entry is found with its date. */
  async checkExerciseDates(condoid, exercise, exerciseid = undefined) {
    if (!(exercise.fromdate < exercise.todate)) {
      throw new RuleError('exercise_dates', 'The dates of the accounting year are not valid.');
    }
    const others = (await this.getAllExercises(condoid)).filter(({ _id, state }) => state !== 'canceled' && String(_id) !== String(exerciseid));
    if (others.some(({ fromdate, todate }) => toDay(fromdate) <= toDay(exercise.todate) && toDay(todate) >= toDay(exercise.fromdate))) {
      throw new RuleError('exercise_overlap', 'Another accounting year has the same days.');
    }
  }

  async updateExercise(condoid, exerciseid, exercise) {
    this.sanitizeInput(exercise);
    await this.getOpenExercise(condoid, exerciseid);
    await this.checkExerciseDates(condoid, exercise, exerciseid);
    const entries = await this.getAllEntriesOnExercise(condoid, exerciseid);
    if (entries.some(({ date, state }) => state !== 'canceled' && !this.isInExercise(date, exercise))) {
      throw new RuleError('exercise_dates', 'Some entries would be outside the accounting year.');
    }
    this.logger.info('Updating exercise #' + exerciseid, exercise);
    return accountingexercises.update(id(condoid.toString()), id(exerciseid.toString()), exercise);
  }

  /**
   * What is specific to the changes made by the user: the operations of an SCI write their own entries, and its years follow each other.
   */
  async checkManualChange(condo, { entryid, isExercise }) {
    if (condo.type === 'sci' && isExercise) {
      throw new RuleError('sci_closing', 'The years of an SCI are managed from its results.');
    }
    if (entryid && (await this.getEntryById(condo._id, entryid))?.linked) {
      throw new RuleError('entry_linked', 'The entry changes with its operation.');
    }
  }

  isInExercise(date, { fromdate, todate }) {
    return toDay(date) >= toDay(fromdate) && toDay(date) <= toDay(todate);
  }

  /** The books of a closed year never change. */
  async getOpenExercise(condoid, exerciseid) {
    const exercise = await this.getExercise(condoid, exerciseid);
    if (!exercise) {
      throw new InvalidRequestError('Unknown accounting year.');
    }
    if (exercise.state === 'closed') {
      throw new RuleError('exercise_closed', 'The accounting year is closed.');
    }
    return exercise;
  }

  checkBalance({ splits = [] }) {
    const total = (side) => roundAmount(splits.reduce((sum, split) => sum + (split[side] || 0), 0));
    if (total('debit') !== total('credit')) {
      throw new RuleError('entry_unbalanced', 'The debits and the credits of an entry must be equal.');
    }
    if (splits.some(({ debit = 0, credit = 0 }) => debit < 0 || credit < 0 || !Number.isFinite(debit + credit))) {
      throw new RuleError('entry_amounts', 'The amounts of an entry must be positive.');
    }
  }

  /** From the user: the year of an SCI is only closed with its own entries. */
  async changeExerciseState(condo, exerciseid, newstate) {
    if (condo.type === 'sci' && newstate !== 'opened') {
      throw new RuleError('sci_closing', 'The year is closed from the results of the SCI.');
    }
    if (newstate === 'closed') {
      return this.container.get('closing').close(condo, exerciseid);
    }
    return this.updateExerciseState(condo._id, exerciseid, newstate);
  }

  async updateExerciseState(condoid, exerciseid, newstate) {
    this.logger.info('Updating exercise #' + exerciseid + ' with state `' + newstate + '`');
    const previous = await this.getExercise(condoid, exerciseid);
    if (previous?.state === 'closed') {
      throw new RuleError('exercise_closed', 'The accounting year is closed.');
    }
    if (newstate === 'opened') {
      const currentExercise = await this.getCurrentExercise(condoid);
      if (currentExercise) {
        throw new Error('Cannot open two exercises at the same time. Please close the current one first.');
      }
    }
    if (newstate === 'canceled' && await accountingentries.count({ exercise: id(exerciseid.toString()), state: { $ne: 'canceled' } }) > 0) {
      throw new RuleError('exercise_used', 'The accounting year has entries.');
    }
    return accountingexercises.updateState(id(condoid.toString()), id(exerciseid.toString()), newstate).then(async (res) => {
      if (newstate === 'closed' && previous && previous.state !== 'closed') {
        await this.container.get('budget').recordHistory(condoid, exerciseid);
      }
      return res;
    });
  }

  async removeExercise(condoid, exerciseid) {
    condoid = id(condoid.toString());
    exerciseid = id(exerciseid.toString());
    if (await accountingentries.count({ condo: condoid, exercise: exerciseid }) > 0) {
      throw new RuleError('exercise_used', 'The accounting year has entries.');
    }
    this.logger.info('Removing exercise #' + exerciseid);
    return accountingexercises.removeById(condoid, exerciseid);
  }

  getAllAccounts(condoid, exerciseid, withRefs = false) {
    return accountingaccounts.getAll(id(condoid.toString()), id(exerciseid.toString())).then(async (accounts) => {
      const sums = await accountingentries.getSums(id(condoid.toString()), id(exerciseid.toString()));
      accounts.forEach((account) => {
        this.setAccountBalance(account, sums.filter(sum => sum.number.toString() === account.number.toString()));
      });
      if (withRefs) {
        for (let i = 0; i < accounts.length; ++i) {
          await this.getAccountExtendedInfo(accounts[i]);
        }
      }
      return accounts;
    });
  }

  getAccount(condoid, accountid, withRefs = false, withEntries = undefined) {
    return accountingaccounts.getById(id(condoid.toString()), id(accountid.toString())).then(async (account) => {
      if (account) {
        await this.adjustAccountBalance(account, withEntries)
        if (withRefs) {
          await this.getAccountExtendedInfo(account);
        }
      }
      return account;
    });
  }

  getAccountByAccountingNumber(condoid, exerciseid, numberid, withRefs = false, withEntries = undefined) {
    return accountingaccounts.getByAccountingNumber(id(condoid.toString()), id(exerciseid.toString()), id(numberid.toString())).then(async (account) => {
      if (!account) {
        account = {
          condo: id(condoid.toString()),
          exercise: id(exerciseid.toString()),
          number: id(numberid.toString()),
          balance: {
            initial: 0
          }
        };
      }
      await this.adjustAccountBalance(account, withEntries)

      if (withRefs) {
        await this.getAccountExtendedInfo(account);
      }
      return account;
    });
  }

  /**
   * The balances are always calculated from the entries: `current` with the confirmed ones only, `forecast` with the drafts too.
   */
  setAccountBalance(account, sums) {
    let confirmed = 0;
    let draft = 0;
    sums.forEach((sum) => {
      if (sum.state === 'confirmed') {
        confirmed += sum.credit - sum.debit;
      } else {
        draft += sum.credit - sum.debit;
      }
    });
    account.balance.current = roundAmount(account.balance.initial + confirmed);
    account.balance.forecast = roundAmount(account.balance.initial + confirmed + draft);
  }

  async adjustAccountBalance(account, withEntries) {
    this.setAccountBalance(account, await accountingentries.getSums(account.condo, account.exercise, account.number));

    let sumdebit = 0;
    let sumcredit = 0;
    if (withEntries) {
      if (!account.refs) {
        account.refs = {};
      }
      const state = withEntries.state || { $in: ['confirmed', 'draft'] };
      account.refs.history = await this.getAllEntriesOnExercise(account.condo, account.exercise, account.number, withEntries.fromdate, withEntries.todate, state, withEntries.type);
      account.refs.history.forEach(entry => {
        entry.splits.forEach(split => {
          if (split.accountnumber.toString() === account.number.toString()) {
            sumdebit += split.debit || 0;
            sumcredit += split.credit || 0;
          }
        });
      });
    }
    account.balance.sumdebit = roundAmount(sumdebit);
    account.balance.sumcredit = roundAmount(sumcredit);
  }

  async getAccountExtendedInfo (account) {
    // TODO: use MongoDb aggregate/lookup instead...
    if (!account.refs) {
      account.refs = {};
    }
    if (account.number) {
      account.refs.number = await this.getAccountingNumber(account.number, account.condo);
    }
  }

  getAllAccountingNumbers(region, nclass, parentid, condoid, estateid = undefined) {
    return accountingnumbers.getAll((region === undefined) ? DEFAULT_REGION : region,
      nclass,
      (parentid !== undefined && parentid !== null) ? id(parentid) : parentid,
      (condoid !== undefined && condoid !== null) ? id(condoid) : condoid,
      (estateid !== undefined && estateid !== null) ? id(estateid) : estateid
    );
  }

  createAccountingNumber(number, condoid = undefined, estateid = undefined) {
    if (number.region === undefined) {
      number.region = DEFAULT_REGION;
    }
    if (condoid) {
      number.condo = id(condoid);
    }
    if (estateid) {
      number.estate = id(estateid);
    }
    if (number.parent) {
      number.parent = id(number.parent.toString());
    }
    this.logger.info('Creating new accounting number', number);
    return accountingnumbers.create(number).then(async (res) => {
      if (condoid) {
        const exercises = await this.getAllExercises(condoid, ['draft', 'opened']);
        await Promise.all(exercises.map(exercise => this.createAccounts(condoid, exercise._id, [res._id])));
      }
      return res;
    });
  }

  createDefaultAccountingNumbers() {
    this.logger.info('Creating default accounting numbers');
    return Promise.all([
      /* Class 1*/
      this.createAccountingNumber({ label: 'Provisions et avances', nclass: 'advance', region: 'fr', code: '10' }).then((number) => {
        this.createAccountingNumber({ label: 'Provisions pour travaux décidés', nclass: 'advance', region: 'fr', code: '102', parent: number._id })
        this.createAccountingNumber({ label: 'Avances', nclass: 'advance', region: 'fr', code: '103', parent: number._id });
        this.createAccountingNumber({ label: 'Fonds travaux', nclass: 'advance', region: 'fr', code: '105', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Solde en attente sur travaux et opérations exceptionnelles', nclass: 'advance', region: 'fr', code: '12' }),
      this.createAccountingNumber({ label: 'Subventions', nclass: 'advance', region: 'fr', code: '13' }).then((number) => {
        this.createAccountingNumber({ label: 'Subventions accordées en instance de versement', nclass: 'advance', region: 'fr', code: '131', parent: number._id });
      }),

      /* Class 4*/
      this.createAccountingNumber({ label: 'Fournisseurs', nclass: 'thirdparty', region: 'fr', code: '40' }).then((number) => {
        this.createAccountingNumber({ label: 'Factures parvenues', nclass: 'thirdparty', region: 'fr', code: '401', parent: number._id });
        this.createAccountingNumber({ label: 'Factures non parvenues', nclass: 'thirdparty', region: 'fr', code: '408', parent: number._id });
        this.createAccountingNumber({ label: 'Fournisseurs débiteurs', nclass: 'thirdparty', region: 'fr', code: '409', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Personnel', nclass: 'thirdparty', region: 'fr', code: '42' }),
      this.createAccountingNumber({ label: 'Sécurité sociale et autres organismes sociaux', nclass: 'thirdparty', region: 'fr', code: '43' }).then((number) => {
        this.createAccountingNumber({ label: 'Sécurité sociale', nclass: 'thirdparty', region: 'fr', code: '431', parent: number._id });
        this.createAccountingNumber({ label: 'Autres organismes sociaux', nclass: 'thirdparty', region: 'fr', code: '432', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Etat et collectivités territoriales', nclass: 'thirdparty', region: 'fr', code: '44' }).then((number) => {
        this.createAccountingNumber({ label: 'Etat et autres organismes - subventions à recevoir', nclass: 'thirdparty', region: 'fr', code: '441', parent: number._id });
        this.createAccountingNumber({ label: 'Etat - impôts et versements assimilés', nclass: 'thirdparty', region: 'fr', code: '442', parent: number._id });
        this.createAccountingNumber({ label: 'Collectivités territoriales - aides', nclass: 'thirdparty', region: 'fr', code: '443', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Collectivité des copropriétaires', nclass: 'thirdparty', region: 'fr', code: '45' }).then((number) => {
        this.createAccountingNumber({ label: 'Copropriétaire individualisé', nclass: 'thirdparty', region: 'fr', code: '450', parent: number._id });
        this.createAccountingNumber({ label: 'Copropriétaire - créances douteuses', nclass: 'thirdparty', region: 'fr', code: '459', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Débiteurs et créditeurs divers', nclass: 'thirdparty', region: 'fr', code: '46' }).then((number) => {
        this.createAccountingNumber({ label: 'Débiteurs divers', nclass: 'thirdparty', region: 'fr', code: '461', parent: number._id });
        this.createAccountingNumber({ label: 'Créditeurs divers', nclass: 'thirdparty', region: 'fr', code: '462', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Compte d\'attente', nclass: 'thirdparty', region: 'fr', code: '47' }).then((number) => {
        this.createAccountingNumber({ label: 'Compte en attente d\'imputation débiteur', nclass: 'thirdparty', region: 'fr', code: '471', parent: number._id });
        this.createAccountingNumber({ label: 'Compte en attente d\'imputation créditeur', nclass: 'thirdparty', region: 'fr', code: '472', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Compte de régularisation', nclass: 'thirdparty', region: 'fr', code: '48' }).then((number) => {
        this.createAccountingNumber({ label: 'Charges payées d\'avance', nclass: 'thirdparty', region: 'fr', code: '486', parent: number._id });
        this.createAccountingNumber({ label: 'Produits encaissés d\'avance', nclass: 'thirdparty', region: 'fr', code: '487', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Dépréciation des comptes de tiers', nclass: 'thirdparty', region: 'fr', code: '49' }).then((number) => {
        this.createAccountingNumber({ label: 'Copropriétaires', nclass: 'thirdparty', region: 'fr', code: '491', parent: number._id });
        this.createAccountingNumber({ label: 'Personnes autres que les copropriétaires', nclass: 'thirdparty', region: 'fr', code: '492', parent: number._id });
      }),

      /* Class 5 */
      this.createAccountingNumber({ label: 'Fonds placés', nclass: 'financial', region: 'fr', code: '50' }).then((number) => {
        this.createAccountingNumber({ label: 'Compte à terme', nclass: 'financial', region: 'fr', code: '501', parent: number._id });
        this.createAccountingNumber({ label: 'Autre compte', nclass: 'financial', region: 'fr', code: '502', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Banques, ou fonds disponibles en banque pour le syndicat', nclass: 'financial', region: 'fr', code: '51' }).then((number) => {
        this.createAccountingNumber({ label: 'Banques', nclass: 'financial', region: 'fr', code: '512', parent: number._id });
        this.createAccountingNumber({ label: 'Chèques postaux', nclass: 'financial', region: 'fr', code: '514', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Caisse', nclass: 'financial', region: 'fr', code: '53' }),

      /* Class 6 */
      this.createAccountingNumber({ label: 'Achats de matières et fournitures', nclass: 'expense', region: 'fr', code: '60' }).then((number) => {
        this.createAccountingNumber({ label: 'Eau', nclass: 'expense', region: 'fr', code: '601', parent: number._id });
        this.createAccountingNumber({ label: 'Electricité', nclass: 'expense', region: 'fr', code: '602', parent: number._id });
        this.createAccountingNumber({ label: 'Chauffage, énergie et combustibles', nclass: 'expense', region: 'fr', code: '603', parent: number._id });
        this.createAccountingNumber({ label: 'Achats produits d\'entretien et petits équipements', nclass: 'expense', region: 'fr', code: '604', parent: number._id });
        this.createAccountingNumber({ label: 'Matériel', nclass: 'expense', region: 'fr', code: '605', parent: number._id });
        this.createAccountingNumber({ label: 'Fournitures', nclass: 'expense', region: 'fr', code: '606', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Services extérieurs', nclass: 'expense', region: 'fr', code: '61' }).then((number) => {
        this.createAccountingNumber({ label: 'Nettoyage des locaux', nclass: 'expense', region: 'fr', code: '611', parent: number._id });
        this.createAccountingNumber({ label: 'Locations immobilières', nclass: 'expense', region: 'fr', code: '612', parent: number._id });
        this.createAccountingNumber({ label: 'Locations mobilières', nclass: 'expense', region: 'fr', code: '613', parent: number._id });
        this.createAccountingNumber({ label: 'Contrats de maintenance', nclass: 'expense', region: 'fr', code: '614', parent: number._id });
        this.createAccountingNumber({ label: 'Entretien et petites réparations', nclass: 'expense', region: 'fr', code: '615', parent: number._id });
        this.createAccountingNumber({ label: 'Primes d\'assurances', nclass: 'expense', region: 'fr', code: '616', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Frais d\'administration et honoraires', nclass: 'expense', region: 'fr', code: '62' }).then((number) => {
        this.createAccountingNumber({ label: 'Rémunérations du syndic sur gestion copropriété', nclass: 'expense', region: 'fr', code: '621', parent: number._id });
        this.createAccountingNumber({ label: 'Autres honoraires du syndic', nclass: 'expense', region: 'fr', code: '622', parent: number._id });
        this.createAccountingNumber({ label: 'Rémunérations de tiers intervenants', nclass: 'expense', region: 'fr', code: '623', parent: number._id });
        this.createAccountingNumber({ label: 'Frais du conseil syndical', nclass: 'expense', region: 'fr', code: '624', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Impôts - taxes et versements assimilés', nclass: 'expense', region: 'fr', code: '63' }).then((number) => {
        this.createAccountingNumber({ label: 'Taxe de balayage', nclass: 'expense', region: 'fr', code: '632', parent: number._id });
        this.createAccountingNumber({ label: 'Taxe foncière', nclass: 'expense', region: 'fr', code: '633', parent: number._id });
        this.createAccountingNumber({ label: 'Autres impôts et taxes', nclass: 'expense', region: 'fr', code: '634', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Frais de personnel', nclass: 'expense', region: 'fr', code: '64' }).then((number) => {
        this.createAccountingNumber({ label: 'Salaires', nclass: 'expense', region: 'fr', code: '641', parent: number._id });
        this.createAccountingNumber({ label: 'Charges sociales et organismes sociaux', nclass: 'expense', region: 'fr', code: '642', parent: number._id });
        this.createAccountingNumber({ label: 'Taxe sur les salaires', nclass: 'expense', region: 'fr', code: '643', parent: number._id });
        this.createAccountingNumber({ label: 'Autres (médecine du travail, mutuelles, etc...)', nclass: 'expense', region: 'fr', code: '644', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Charges financières des emprunts, agios ou autres', nclass: 'expense', region: 'fr', code: '66' }).then((number) => {
        this.createAccountingNumber({ label: 'Remboursement d\'annuités d\'emprunt', nclass: 'expense', region: 'fr', code: '661', parent: number._id });
        this.createAccountingNumber({ label: 'Autres charges financières et agios', nclass: 'expense', region: 'fr', code: '662', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Charges pour travaux et opérations exceptionnelles', nclass: 'expense', region: 'fr', code: '67' }).then((number) => {
        this.createAccountingNumber({ label: 'Travaux décidés par l\'assemblée générale', nclass: 'expense', region: 'fr', code: '671', parent: number._id });
        this.createAccountingNumber({ label: 'Travaux urgents', nclass: 'expense', region: 'fr', code: '672', parent: number._id });
        this.createAccountingNumber({ label: 'Etudes techniques, diagnostic, consultation', nclass: 'expense', region: 'fr', code: '673', parent: number._id });
        this.createAccountingNumber({ label: 'Pertes sur créances irrécouvrables', nclass: 'expense', region: 'fr', code: '677', parent: number._id });
        this.createAccountingNumber({ label: 'Charges exceptionnelles', nclass: 'expense', region: 'fr', code: '678', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Dotations aux dépréciations sur créances douteuses', nclass: 'expense', region: 'fr', code: '68' }),

      /* Class 7 */
      this.createAccountingNumber({ label: 'Appels de fonds', nclass: 'income', region: 'fr', code: '70' }).then((number) => {
        this.createAccountingNumber({ label: 'Provisions sur opérations courantes', nclass: 'income', region: 'fr', code: '701', parent: number._id });
        this.createAccountingNumber({ label: 'Provisions sur travaux de l\'article 14-2 et opérations exceptionnelles', nclass: 'income', region: 'fr', code: '702', parent: number._id });
        this.createAccountingNumber({ label: 'Avances', nclass: 'income', region: 'fr', code: '703', parent: number._id });
        this.createAccountingNumber({ label: 'Remboursements d\'annuités d\'emprunts', nclass: 'income', region: 'fr', code: '704', parent: number._id });
        this.createAccountingNumber({ label: 'Affectation du fonds de travaux', nclass: 'income', region: 'fr', code: '705', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Autres produits', nclass: 'income', region: 'fr', code: '71' }).then((number) => {
        this.createAccountingNumber({ label: 'Subventions', nclass: 'income', region: 'fr', code: '711', parent: number._id });
        this.createAccountingNumber({ label: 'Emprunts', nclass: 'income', region: 'fr', code: '712', parent: number._id });
        this.createAccountingNumber({ label: 'Indemnités d\'assurances', nclass: 'income', region: 'fr', code: '713', parent: number._id });
        this.createAccountingNumber({ label: 'Produits divers (dont intérêts légaux dus par les copropriétaires)', nclass: 'income', region: 'fr', code: '714', parent: number._id });
        this.createAccountingNumber({ label: 'Produits financiers', nclass: 'income', region: 'fr', code: '715', parent: number._id });
        this.createAccountingNumber({ label: 'Produits exceptionnels', nclass: 'income', region: 'fr', code: '718', parent: number._id });
      }),
      this.createAccountingNumber({ label: 'Reprises de dépréciations sur créances douteuses', nclass: 'income', region: 'fr', code: '78' })
    ]);
  }

  getAccountingNumber(numberid, condoid = undefined) {
    return accountingnumbers.getById(id(numberid), condoid ? id(condoid) : undefined);
  }

  getAccountingNumberCondoChild(number, condoid, estateid = undefined) {
    // For now always fallback to first account, this should be a condominium setting to selected default account
    return this.getAllAccountingNumbers(number.region, number.nclass, number._id, condoid, estateid).then((numbers) => {
      if (numbers.length === 0) {
        throw new Error("No child account number found for this condominium.");
      }
      // The first one is the current account of the condominium, even if others were added
      return numbers.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))[0];
    });
  }

  getAccountingNumberOrCondoChild(numberid, condoid) {
    return this.getAccountingNumber(numberid).then((number) => {
      if (number.nclass === 'financial') {
        return this.getAccountingNumberCondoChild(number, condoid);
      } else {
        return number;
      }
    });
  }

  findAccountingNumber(region, nclass, code, condoid = undefined, estateid = undefined) {
    if (region === undefined) {
      region = DEFAULT_REGION;
    }
    if (condoid !== undefined) {
      condoid = id(condoid.toString());
    }
    if (estateid !== undefined) {
      estateid = id(estateid.toString());
    }
    return accountingnumbers.getByClassCode(region, nclass, code, condoid, estateid);
  }

  findAccountingNumberCondoChild(region, nclass, code, condoid, estateid = undefined) {
    return this.findAccountingNumber(region, nclass, code).then((number) => {
      return this.getAccountingNumberCondoChild(number, condoid, estateid);
    })
  }

  updateAccountingNumber(numberid, number, condoid = undefined) {
    this.logger.info('Updating accounting number #' + numberid, number);
    return accountingnumbers.update(id(numberid), number, condoid ? id(condoid) : undefined);
  }

  async removeAccountingNumber(numberid, condoid = undefined) {
    if (await accountingentries.count({ 'splits.accountnumber': id(numberid) }) > 0) {
      throw new RuleError('number_used', 'The account has entries.');
    }
    this.logger.info('Removing accounting number #' + numberid);
    return accountingnumbers.removeById(id(numberid), condoid ? id(condoid) : undefined);
  }

  getAllEntries(fromdate = undefined, todate = undefined, state = undefined, type = undefined, withRefs = false) {
    if (fromdate) {
      fromdate = new Date(fromdate);
    }
    if (todate) {
      todate = new Date(todate);
    }
    return accountingentries.getAll(fromdate, todate, state, type);
  }

  getAllEntriesOnExercise(condoid, exerciseid, numberid = undefined, fromdate = undefined, todate = undefined, state = undefined, type = undefined, withRefs = false) {
    if (condoid) {
      condoid = id(condoid.toString());
    }
    if (exerciseid) {
      exerciseid = id(exerciseid.toString());
    }
    if (numberid) {
      numberid = id(numberid.toString());
    }
    if (fromdate) {
      fromdate = new Date(fromdate);
    }
    if (todate) {
      todate = new Date(todate);
    }
    return accountingentries.getAllByCondo(condoid, exerciseid, numberid, fromdate, todate, state, type);
  }

  sanitizeEntry(entry) {
    if (entry.date) {
      entry.date = new Date(entry.date);
    }
    if (entry.expense) {
      entry.expense = id(entry.expense.toString());
    }
    if (entry.splits) {
      entry.splits.forEach((split) => {
        ['credit', 'debit'].forEach((side) => {
          // A cleared field is sent as an empty value
          if (split[side] === undefined || split[side] === null || split[side] === '') {
            delete split[side];
          } else {
            split[side] = parseFloat(split[side]);
          }
        });
        if (split.accountnumber) {
          split.accountnumber = id(split.accountnumber.toString());
        }
      });
    }
  }

  prepareEntry(condoid, exerciseid, { num, validated, reversedby, ...values }) {
    const entry = { ...values, splits: (values.splits || []).map((split) => ({ ...split })) };
    entry.lastupdate = new Date();
    entry.condo = id(condoid.toString());
    entry.exercise = id(exerciseid.toString());
    if (!entry.state) {
      entry.state = 'confirmed';
    }
    this.sanitizeEntry(entry);
    this.checkBalance(entry);
    return entry;
  }

  createEntry(condoid, exerciseid, values) {
    return change(condoid, async () => {
      await this.getOpenExercise(condoid, exerciseid);
      const entry = this.prepareEntry(condoid, exerciseid, values);
      await this.validateEntries([entry]);

      this.logger.info('Creating new accounting entry for exercise #' + exerciseid, entry);
      const created = await accountingentries.create(entry);
      await this.createEntryAccounts(created);
      return created;
    });
  }

  /** From the user, who can choose the wrong year. */
  /** The accounts chosen by a user must be the ones of the condominium. */
  async checkNumbers(condoid, splits) {
    for (const { accountnumber } of splits || []) {
      if (!accountnumber || !await accountingnumbers.getById(id(accountnumber.toString()), id(condoid.toString()))) {
        throw new InvalidRequestError('Unknown account.');
      }
    }
  }

  async createManualEntry(condo, exerciseid, { label, date, splits, type, state, note }) {
    const exercise = await this.getOpenExercise(condo._id, exerciseid);
    if (!date || !this.isInExercise(date, exercise)) {
      throw new RuleError('entry_date', 'The date is outside the accounting year.');
    }
    if (!(splits || []).some(({ debit }) => Number(debit) > 0)) {
      throw new RuleError('entry_amounts', 'The entry has no amount.');
    }
    await this.checkNumbers(condo._id, splits);
    return this.createEntry(condo._id, exerciseid, {
      label, date, splits, state: state === 'draft' ? 'draft' : 'confirmed', ...(type && { type }), ...(note && { note })
    });
  }

  /** The confirmed entries are numbered without any gap, in the order of their confirmation. */
  async validateEntries(entries) {
    const confirmed = entries.filter(({ state }) => state === 'confirmed');
    for (const exerciseid of new Set(confirmed.map(({ exercise }) => exercise.toString()))) {
      const list = confirmed.filter(({ exercise }) => exercise.toString() === exerciseid);
      const last = await accountingexercises.reserveNumbers(list[0].condo, list[0].exercise, list.length);
      list.forEach((entry, index) => {
        entry.num = last - list.length + 1 + index;
        entry.validated = new Date();
      });
    }
  }

  /** Create all the entries of an expense, each one having its own exercise. */
  async createExpenseEntries(condoid, expenseid, list) {
    const entries = list.map((entry) => this.prepareEntry(condoid, entry.exercise, { ...entry, expense: expenseid }));
    for (const exerciseid of new Set(entries.map(({ exercise }) => exercise.toString()))) {
      await this.getOpenExercise(condoid, exerciseid);
    }
    await this.validateEntries(entries);
    this.logger.info('Creating ' + entries.length + ' accounting entries for expense #' + expenseid);
    await accountingentries.createList(entries);

    const numberids = {};
    entries.forEach((entry) => {
      const exerciseid = entry.exercise.toString();
      numberids[exerciseid] = numberids[exerciseid] || new Set();
      entry.splits.forEach(split => numberids[exerciseid].add(split.accountnumber.toString()));
    });
    await Promise.all(Object.keys(numberids).map(exerciseid => this.createAccounts(condoid, exerciseid, [...numberids[exerciseid]])));
  }

  getEntryById(condoid, entryid, withRefs = false) {
    return accountingentries.getById(id(condoid.toString()), id(entryid.toString())).then(async (entry) => {
      if (entry && withRefs) {
        await this.getEntryExtendedInfo(entry);
      }
      return entry;
    });
  }

  /** Only a draft can change. It moves to the year of its new date. */
  updateEntry(condoid, entryid, { label, date, splits, type, note }) {
    return change(condoid, async () => {
      const previous = await this.getEntryById(condoid, entryid);
      if (!previous) {
        return { matched: 0, modified: 0 };
      }
      if (previous.state !== 'draft') {
        throw new RuleError('entry_final', 'A confirmed entry never changes.');
      }
      await this.checkNumbers(condoid, splits);
      const entry = { label, date, splits: (splits || previous.splits).map((split) => ({ ...split })), ...((type || previous.type) && { type: type || previous.type }), ...(note !== undefined && note !== null && { note }) };
      this.sanitizeEntry(entry);
      this.checkBalance(entry);
      let exercise = await this.getOpenExercise(condoid, previous.exercise);
      if (!this.isInExercise(entry.date, exercise)) {
        exercise = (await this.getAllExercises(condoid, ['draft', 'opened'])).find((other) => this.isInExercise(entry.date, other));
        if (!exercise) {
          throw new RuleError('entry_date', 'There is no open accounting year for this date.');
        }
      }
      this.logger.info('Updating accounting entry #' + entryid, entry);
      const result = await accountingentries.update(previous.condo, previous._id, entry, exercise._id);
      await this.createEntryAccounts({ ...previous, ...entry, exercise: exercise._id });
      return result;
    });
  }

  updateEntryState(condoid, entryid, newstate) {
    return change(condoid, async () => {
      const entry = await this.getEntryById(condoid, entryid);
      if (entry?.state !== 'draft') {
        return { matched: 0, modified: 0 };
      }
      const exercise = await this.getOpenExercise(condoid, entry.exercise);
      this.checkBalance(entry);
      if (newstate === 'confirmed' && toDay(entry.date) > toDay(exercise.todate)) {
        // A call for the next year, while this one still waits to be closed
        entry.exercise = (await this.container.get('closing').getExerciseAfter(condoid, exercise, entry.date))._id;
        await accountingentries.move(entry.condo, entry._id, entry.exercise, entry.date);
        await this.createEntryAccounts(entry);
      }
      this.logger.info('Updating accounting entry #' + entryid + ' with state `' + newstate + '`');
      const confirmed = { condo: entry.condo, exercise: entry.exercise, state: newstate };
      await this.validateEntries([confirmed]);
      return accountingentries.updateState(entry.condo, entry._id, newstate, confirmed.num && { num: confirmed.num, validated: confirmed.validated });
    });
  }

  removeEntry(condoid, entryid) {
    return change(condoid, async () => {
      const entry = await this.getEntryById(condoid, entryid);
      if (entry?.linked) {
        throw new RuleError('entry_linked', 'The entry changes with its operation.');
      }
      if (entry?.reversal || entry?.reversedby || entry?.state === 'canceled') {
        throw new RuleError('entry_reversed', 'The entry is already canceled.');
      }
      if (entry) {
        await this.getOpenExercise(condoid, entry.exercise);
      }
      if (['opening', 'closing'].includes(entry?.type) && entry.state === 'confirmed') {
        throw new RuleError('entry_closing', 'The entries of the closing cannot be canceled.');
      }
      if (entry?.type === 'fundraising' && entry.state === 'draft') {
        return this.container.get('fundraising').removeCall(condoid, entry._id);
      }
      return this.removeEntries(condoid, entry ? [entry._id] : []);
    });
  }

  /** Every day: what was only expected becomes final on its date. */
  async confirmDueEntries() {
    for (const { condo, _id } of (await this.getAllEntries(undefined, new Date(), 'draft')).filter(({ auto }) => auto)) {
      try {
        if (!(await this.container.get('condominium').getById(condo))?.archived) {
          await this.updateEntryState(condo, _id, 'confirmed');
        }
      } catch (error) {
        this.logger.error(error);
      }
    }
  }

  getEntriesByIds(condoid, entryids) {
    return accountingentries.getByIds(id(condoid.toString()), entryids);
  }

  removeDraftEntries(condoid, entryids) {
    this.logger.info('Removing draft accounting entries', entryids);
    return accountingentries.removeDraftsByIds(id(condoid.toString()), entryids);
  }

  /** The drafts disappear. A confirmed entry stays with its number, and another one cancels it. */
  removeEntries(condoid, entryids) {
    return change(condoid, async () => {
      this.logger.info('Removing accounting entries', entryids);
      const entries = await this.getEntriesByIds(condoid, entryids);
      const confirmed = entries.filter(({ state, reversedby }) => state === 'confirmed' && !reversedby);
      const today = getToday();
      const reversals = [];
      for (const { _id, condo, exercise: exerciseid, label, type, expense, period, linked, funding, settled, splits } of confirmed) {
        const exercise = await this.getOpenExercise(condoid, exerciseid);
        const date = this.isInExercise(today, exercise) ? today : (today > toDay(exercise.todate) ? toDay(exercise.todate) : toDay(exercise.fromdate));
        reversals.push(this.prepareEntry(condo, exerciseid, {
          label: 'Annulation - ' + label, date, type, state: 'confirmed', reversal: _id,
          ...(expense && { expense }), ...(period && { period }), ...(linked && { linked }), ...(funding && { funding }), ...(settled && { settled }),
          splits: splits.map(({ accountnumber, debit, credit }) => ({ accountnumber, ...(debit !== undefined && { credit: debit }), ...(credit !== undefined && { debit: credit }) }))
        }));
      }
      if (reversals.length > 0) {
        await this.validateEntries(reversals);
        await accountingentries.createList(reversals);
        for (const { _id, reversal } of reversals) {
          await accountingentries.setReversed(id(condoid.toString()), reversal, _id);
        }
      }
      const { deleted } = await this.removeDraftEntries(condoid, entryids);
      return { deleted, reversed: reversals.length };
    });
  }

  getExpenseEntries(condoid, expenseid) {
    return accountingentries.getAllByExpense(id(condoid.toString()), id(expenseid.toString()));
  }

  async getEntryExtendedInfo (entry, code = undefined) {
    entry.refs = {};
  }

  /** The estates concerned by a division, with their shares when it uses a named key. */
  async resolveDivision(condoid, division, estates) {
    const selected = (division?.estates || []).filter(Boolean).map(String);
    const concerned = (selected.length > 0) ? estates.filter(({ _id }) => selected.includes(_id.toString())) : estates;
    if (division?.type !== 'key') {
      return { division, estates: concerned };
    }
    const key = await this.container.get('sharekey').getById(condoid, division.key);
    if (!key) {
      throw new RuleError('key_unknown', 'The share key does not exist anymore.');
    }
    const shares = Object.fromEntries(key.shares.map(({ item, value }) => [item.toString(), value]));
    return { division: { type: 'key', shares }, estates: concerned.filter(({ _id }) => shares[_id.toString()] > 0) };
  }

  /**
   * Every estate needs a fraction. Some of them can be without residents, but not all.
   */
  checkEstateShares(division, estates) {
    if (estates.length === 0) {
      throw new InvalidRequestError('There is no estate to charge.');
    }
    const type = division?.type || 'fraction';
    if (type === 'equal' || type === 'key') {
      return;
    }
    const field = (type === 'resident') ? 'resident' : 'fraction';
    const missing = estates.filter(estate => !(Number(estate[field]) > 0));
    if (missing.length > 0 && (field === 'fraction' || missing.length === estates.length)) {
      throw new EstateSharesError(field, missing.sort((a, b) => a.num - b.num));
    }
  }

  /** Part of each estate, in the same order. */
  divideBetweenEstates(amount, division, estates) {
    const type = division?.type || 'fraction';
    this.checkEstateShares(division, estates);
    if (type === 'key') {
      return divideAmount(amount, estates.map(({ _id }) => division.shares[_id.toString()]));
    }
    return divideAmount(amount, estates.map(estate => (type === 'equal') ? 1 : estate[(type === 'resident') ? 'resident' : 'fraction']));
  }
}
