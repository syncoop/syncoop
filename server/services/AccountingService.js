const monk = require('monk');
const accountingexercises = require('../db/accountingexercises');
const accountingnumbers = require('../db/accountingnumbers');
const accountingaccounts = require('../db/accountingaccounts');
const accountingentries = require('../db/accountingentries');

export const DEFAULT_REGION = 'en';

export default class AccountingService {
  constructor(container) {
    this.container = container;
    this.logger = container.get('logger');
  }

  getAllExercises(condoid, states = undefined) {
    if (states !== undefined && !Array.isArray(states)) {
      states = [ states ];
    }
    return accountingexercises.getAll(monk.id(condoid.toString()), states);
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

  createExercise(condoid, exercise, region = undefined) {
    this.sanitizeInput(exercise);
    if (region === undefined) {
      region = DEFAULT_REGION;
    }
    exercise.condo = monk.id(condoid.toString());
    exercise.state = 'draft';
    this.logger.info('Creating new exercise for condominium #' + condoid, exercise);
    return accountingexercises.create(exercise).then((res) => {
      const accounts = [];
      this.getAllAccountingNumbers(region, undefined, undefined, condoid).then((numbers) => {
        numbers.forEach((number) => {
          accounts.push(this.initializeAccount(condoid, number._id, res._id));
        })
      }).then(() => {
        this.logger.info('Creating accounts for exercise #' + exercise._id, accounts);
        accountingaccounts.createList(accounts)
      })
      return res;
    });
  }

  initializeAccount(condoid, numberid, exerciseid) {
    return {
      condo: monk.id(condoid.toString()),
      number: monk.id(numberid.toString()),
      exercise: monk.id(exerciseid.toString()),
      balance: {
        initial: 0,
        current: 0
      }
    }
  }

  getExercise(condoid, exerciseid) {
    return accountingexercises.getById(monk.id(condoid.toString()), monk.id(exerciseid.toString()));
  }

  updateExercise(condoid, exerciseid, exercise) {
    this.sanitizeInput(exercise);
    this.logger.info('Updating exercise #' + exerciseid, exercise);
    return accountingexercises.update(monk.id(condoid.toString()), monk.id(exerciseid.toString()), exercise);
  }

  async updateExerciseState(condoid, exerciseid, newstate) {
    this.logger.info('Updating exercise #' + exerciseid + ' with state `' + newstate + '`');
    if (newstate === 'opened') {
      const currentExercise = await this.getCurrentExercise(condoid);
      if (currentExercise !== null) {
        throw new Error('Cannot open two exercises at the same time. Please close the current one first.');
      }
    }
    return accountingexercises.updateState(monk.id(condoid.toString()), monk.id(exerciseid.toString()), newstate).then(() => {
      if (newstate === 'closed') {

      }
    });
  }

  removeExercise(condoid, exerciseid) {
    condoid = monk.id(condoid.toString());
    exerciseid = monk.id(exerciseid.toString());
    this.logger.info('Removing exercise #' + exerciseid);
    return accountingexercises.removeById(condoid, exerciseid);
  }

  getAllAccounts(condoid, exerciseid, withRefs = false) {
    return accountingaccounts.getAll(monk.id(condoid.toString()), monk.id(exerciseid.toString())).then(async (accounts) => {
      if (accounts && withRefs) {
        for (let i = 0; i < accounts.length; ++i) {
          await this.getAccountExtendedInfo(accounts[i]);
        }
      }
      return accounts;
    });
  }

  getAccount(condoid, accountid, withRefs = false, withEntries = undefined) {
    return accountingaccounts.getById(monk.id(condoid.toString()), monk.id(accountid.toString())).then(async (account) => {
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
    return accountingaccounts.getByAccountingNumber(monk.id(condoid.toString()), monk.id(exerciseid.toString()), monk.id(numberid.toString())).then(async (account) => {
      if (!account) {
        account = {
          condo: condoid,
          exercise: exerciseid,
          number: numberid,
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

  async adjustAccountBalance(account, withEntries) {
    if (account.balance.sumdebit === undefined) {
      account.balance.sumdebit = 0
    }
    if (account.balance.sumcredit === undefined) {
      account.balance.sumcredit = 0
    }
    if (account.balance.forecast === undefined) {
      account.balance.forecast = 0
    }
    if (withEntries) {
      if (!account.refs) {
        account.refs = {};
      }
      account.refs.history = await this.getAllEntriesOnExercise(account.condo, account.exercise, account.number, withEntries.fromdate, withEntries.todate, withEntries.state, withEntries.type);
      account.refs.history.forEach(entry => {
        entry.splits.forEach(split => {
          console.log(account.number + ' - ' + split.accountnumber);
          if (split.accountnumber.toString() === account.number.toString()) {
          console.log('matched');
            if (split.debit) {
              account.balance.sumdebit += split.debit;
              if (entry.state === 'draft') {
                account.balance.forecast -= split.debit;
              }
            }
            if (split.credit) {
              account.balance.sumcredit += split.credit;
              if (entry.state === 'draft') {
                account.balance.forecast += split.credit;
              }
            }
          }
        })
      })
    }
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

  updateAccountBalance(condoid, accountid, amount) {
    this.logger.info('Update account #' + accountid + ' with balance `' + amount + '`');
    return accountingaccounts.updateAccountBalance(monk.id(condoid.toString()), monk.id(accountid.toString()), amount);
  }

  getAllAccountingNumbers(region, nclass, parentid, condoid, estateid = undefined) {
    return accountingnumbers.getAll((region === undefined) ? DEFAULT_REGION : region,
      nclass,
      (parentid !== undefined && parentid !== null) ? monk.id(parentid) : parentid,
      (condoid !== undefined && condoid !== null) ? monk.id(condoid) : condoid,
      (estateid !== undefined && estateid !== null) ? monk.id(estateid) : estateid
    );
  }

  createAccountingNumber(number, condoid = undefined, estateid = undefined) {
    if (number.region === undefined) {
      number.region = DEFAULT_REGION;
    }
    if (condoid) {
      number.condo = monk.id(condoid);
    }
    if (estateid) {
      number.estate = monk.id(estateid);
    }
    if (number.parent) {
      number.parent = monk.id(number.parent.toString());
    }
    this.logger.info('Creating new accounting number', number);
    return accountingnumbers.create(number);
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
    return accountingnumbers.getById(monk.id(numberid), condoid ? monk.id(condoid) : undefined);
  }

  getAccountingNumberCondoChild(number, condoid, estateid = undefined) {
    // For now always fallback to first account, this should be a condominium setting to selected default account
    return this.getAllAccountingNumbers(number.region, number.nclass, number._id, condoid, estateid).then((numbers) => {
      if (numbers.length === 0) {
        throw new Error("No child account number found for this condominium.");
      }
      return numbers[0];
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
      condoid = monk.id(condoid.toString());
    }
    if (estateid !== undefined) {
      estateid = monk.id(estateid.toString());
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
    return accountingnumbers.update(monk.id(numberid), number, condoid ? monk.id(condoid) : undefined);
  }

  removeAccountingNumber(numberid, condoid = undefined) {
    this.logger.info('Removing accounting number #' + numberid);
    return accountingnumbers.removeById(monk.id(numberid), condoid ? monk.id(condoid) : undefined);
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
      condoid = monk.id(condoid.toString());
    }
    if (exerciseid) {
      exerciseid = monk.id(exerciseid.toString());
    }
    if (numberid) {
      numberid = monk.id(numberid.toString());
    }
    if (fromdate) {
      fromdate = new Date(fromdate);
    }
    if (todate) {
      todate = new Date(todate);
    }
    return accountingentries.getAllByCondo(condoid, exerciseid, numberid, fromdate, todate, state, type);
  }

  createEntry(condoid, exerciseid, entry) {
    entry.lastupdate = new Date();
    entry.condo = monk.id(condoid.toString());
    entry.exercise = monk.id(exerciseid.toString());

    if (entry.date) {
      entry.date = new Date(entry.date);
    }
    if (!entry.state) {
      entry.state = 'confirmed';
    }
    if (entry.splits) {
      entry.splits.forEach((split, i) => {
        if (split.credit !== undefined) {
          split.credit = parseFloat(split.credit);
        }
        if (split.debit !== undefined) {
          split.debit = parseFloat(split.debit);
        }
        if (split.accountnumber) {
          split.accountnumber = monk.id(split.accountnumber.toString());
        }
      });
    }

    this.logger.info('Creating new accounting entry for exercise #' + exerciseid, entry);
    return accountingentries.create(entry).then((res) => {
      this.handleAccountingEntryStateChange(entry);
      return res;
    });
  }

  createEntries(entries) {
    this.logger.info('Creating new accounting entries', entries);
    return accountingentries.createList(entries);
  }

  handleAccountingEntryStateChange(entry, prevstate = undefined) {
    // Skip no state change
    if (prevstate === undefined || entry.state !== prevstate) {
      // TODO: this need appropriate db lock (or calculation should run db side!)
      if (entry.state === 'confirmed' && (prevstate === undefined || prevstate === 'draft')) {
        // Update associated accounts balance
        entry.splits.forEach(split => {
          this.getAccountByAccountingNumber(entry.condo, entry.exercise, split.accountnumber).then((account) => {
            if (account) {
              this.updateAccountBalance(entry.condo, account._id, account.balance.current + split.credit - split.debit);
            }
          });
        });
      }
      else if (entry.state === 'canceled' && prevstate === 'confirmed') {
        // Revert associated accounts balance
        entry.splits.forEach(split => {
          this.getAccountByAccountingNumber(entry.condo, entry.exercise, split.accountnumber).then((account) => {
            if (account) {
              this.updateAccountBalance(entry.condo, account._id, account.balance.current - split.credit + split.debit);
            }
          });
        });
      }
    }
  }

  getEntryById(condoid, entryid, withRefs = false) {
    return accountingentries.getById(monk.id(condoid.toString()), monk.id(entryid.toString())).then(async (entry) => {
      if (entry && withRefs) {
        await this.getEntryExtendedInfo(entry);
      }
      return entry;
    });
  }

  updateEntry(condoid, entryid, entry) {
    delete entry._id;
    delete entry.lastupdate;
    delete entry.exercise;
    delete entry.refs;
    delete entry.state;
    delete entry.condo;

    this.logger.info('Updating accounting entry #' + entryid, entry);
    return accountingentries.update(monk.id(condoid.toString()), monk.id(entryid.toString()), entry);
  }

  updateEntryState(condoid, entryid, newstate) {
    this.logger.info('Updating accounting entry #' + entryid + ' with state `' + newstate + '`');
    return this.getEntryById(condoid, entryid).then((entry) => {
      if (entry) {
        let oldstate = entry.state;
        return accountingentries.updateState(monk.id(condoid.toString()), monk.id(entryid.toString()), newstate).then((state) => {
          entry.state = state;
          this.handleAccountingEntryStateChange(entry, oldstate);
          return state;
        });
      } else {
        this.logger.error('Cannot found entry #' + entryid);
      }
    });
  }

  removeEntry(condoid, entryid) {
    this.logger.info('Removing accounting entry #' + entryid);
    return accountingentries.removeById(monk.id(condoid.toString()), monk.id(entryid.toString()));
  }

  removeExpenseEntries(condoid, expenseid, state = undefined, afterDate = undefined) {
    this.logger.info('Removing accounting entries by expense #' + expenseid, { state: state, afterDate: afterDate });
    return accountingentries.removeByExpense(monk.id(condoid.toString()), monk.id(expenseid.toString()), state, afterDate);
  }

  getLatestExpenseEntry(condoid, expenseid, type = undefined, state = undefined) {
    return accountingentries.getLatestForExpense(monk.id(condoid.toString()), monk.id(expenseid.toString()), type, state);
  }

  async getEntryExtendedInfo (entry, code = undefined) {
    entry.refs = {};
  }

  calculateEstateAmount(expense, estate, total) {
    let factor = 1;
    if (expense.division) {
      if (expense.division.type === 'equal') {
        factor = 1 / total.estate;
      } else if (expense.division.type === 'resident') {
        factor = estate.resident / total.resident;
      } else {
        factor = estate.fraction / total.fraction;
      }
    }
    return (expense.amount * factor);
  }
}
