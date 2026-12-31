import * as z from 'zod';

/**
 * What an assistant can do, with the API of the website and the rights of the user: `run` gets the arguments and `api`, which has `get`,
 * `post` and `put`. Nothing here deletes, sends, votes, pays or signs, and a new tool must not either.
 */
const objectid = z.string().regex(/^[0-9a-f]{24}$/).describe('Identifier (_id) given by another tool');
const entity = z.string().regex(/^[0-9a-f]{24}$/).describe('Identifier (_id) of the condominium or SCI, from list_entities');
const day = z.iso.date().describe('YYYY-MM-DD');
const paging = {
  limit: z.number().int().min(1).max(200).default(50).describe('Number of items to return'),
  offset: z.number().int().min(0).default(0).describe('Number of items to skip')
};

// Not needed to answer a question: how to contact or to pay somebody, and the internal values
const HIDDEN = new Set(['email', 'mobile', 'phone', 'address', 'iban', 'bic', 'code', 'user', 'guest', 'contact', 'claimnumber', 'sync', 'lastupdate', 'condo', 'region', 'refs', 'processing']);

/** Remove these values at every level. The ones of the accounting, such as `code`, have to be kept by the tools which need them. */
export function clean(value, kept = []) {
  if (Array.isArray(value)) {
    return value.map((item) => clean(item, kept));
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => !HIDDEN.has(key) || kept.includes(key)).map(([key, item]) => [key, clean(item, kept)]));
}

const page = (list, { limit, offset }) => ({ total: list.length, offset, items: list.slice(offset, offset + limit) });
const getDay = (value) => value && String(value).slice(0, 10);
const getName = (contact) => contact && [contact.firstname, contact.lastname].filter(Boolean).join(' ');
const isBetween = (value, { from, to }) => (!from || getDay(value) >= from) && (!to || getDay(value) <= to);

async function getExercise(api, base, exercise) {
  const list = await api.get(base + '/accounting/exercises');
  const found = exercise ? list.find(({ _id }) => _id === exercise) : list.find(({ state }) => state === 'opened') || list.at(-1);
  if (!found) {
    throw new Error('There is no such accounting year.');
  }
  return found;
}

const getNumbers = async (api, base) => new Map((await api.get(base + '/accounting/numbers')).map(({ _id, code, label }) => [_id, { code, label }]));
const showExercise = ({ _id, label, fromdate, todate, state }) => ({ _id, label, from: getDay(fromdate), to: getDay(todate), state });

export const tools = [
  {
    name: 'agency_summary', title: 'Agency portfolio',
    description: 'Read professional portfolio counts, syndic mandate end dates (including early terminations) and management balances in EUR cents. Pending transfers have not been paid.',
    async run(args, api) {
      const results = [];
      for (const org of await api.get('/hoa/list')) {
        if (org.profile !== 'professional') continue;
        const summary = await api.get('/hoa/' + org._id + '/office/agency/summary');
        if (summary.activities) results.push(summary);
      }
      return results;
    }
  },
  {
    name: 'list_entities', title: 'Condominiums and companies',
    description: 'List the condominiums and the property companies (SCI) that the user can access. Start with it: the other tools need the _id of one of them.',
    async run(args, api) {
      const found = new Map((await api.get('/condominium/list')).map((item) => [item._id, item]));
      for (const { _id, name } of await api.get('/hoa/list')) {
        for (const item of await api.get('/hoa/' + _id + '/condominiums')) {
          found.set(item._id, { ...item, organisation: name });
        }
      }
      return [...found.values()].map(({ _id, name, type, organisation }) => ({ _id, name, type: type === 'sci' ? 'sci' : 'condominium', ...(organisation && { organisation }) }));
    }
  },
  {
    name: 'get_entity', title: 'Summary of an entity',
    description: 'Get the rights of the user, the accounting years, the tasks and what needs attention for a condominium or an SCI. For an SCI, also its cash, unpaid rents and next tax deadlines.',
    input: { entity },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const { name, type, refs, company } = await api.get(base + '/properties?withRefs=true');
      const isSCI = type === 'sci';
      return {
        name, type: isSCI ? 'sci' : 'condominium', rights: refs?.permissions, ...(isSCI && { company: clean(company), overview: clean(await api.get(base + '/sci/overview')), deadlines: await api.get(base + '/sci/deadlines') }),
        exercises: (await api.get(base + '/accounting/exercises')).map(showExercise), ...clean(await api.get(base + '/tasks'))
      };
    }
  },
  {
    name: 'list_estates', title: 'Estates of a condominium',
    description: 'List the estates (lots) of a condominium with their shares, current owner and what the owner owes: a positive `due` is a debt, a negative one is an advance.',
    input: { entity, ...paging },
    async run(args, api) {
      const list = await api.get('/condominium/' + args.entity + '/estates');
      return page(list.map(({ _id, num, type, area, fraction, refs }) => ({
        _id, num, type, area, fraction, owner: getName(refs?.owner?.contact), ...(refs?.account && { due: -refs.account.balance.current || 0 })
      })), args);
    }
  },
  {
    name: 'get_accounts', title: 'Balances of the accounts',
    description: 'Get the balance of each account of an accounting year, the opened one by default. A positive balance is a credit, a negative one a debit. `forecast` also has the entries which are not confirmed yet.',
    input: { entity, exercise: objectid.optional() },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const exercise = await getExercise(api, base, args.exercise);
      const numbers = await getNumbers(api, base);
      const accounts = await api.get(base + '/accounting/exercise/' + exercise._id + '/accounts');
      return {
        exercise: showExercise(exercise),
        accounts: accounts.map(({ number, balance: { initial, current, forecast } }) => ({ ...numbers.get(number), initial, current, forecast })).sort((a, b) => String(a.code).localeCompare(String(b.code)))
      };
    }
  },
  {
    name: 'list_entries', title: 'Accounting entries',
    description: 'List the accounting entries of a year, the opened one by default, the latest first. They can be limited to some dates, to an account (the start of its code, such as 450 or 512) or to a text of the label.',
    input: { entity, exercise: objectid.optional(), from: day.optional(), to: day.optional(), account: z.string().max(20).optional(), search: z.string().max(100).optional(), ...paging },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const exercise = await getExercise(api, base, args.exercise);
      const numbers = await getNumbers(api, base);
      const entries = (await api.get(base + '/accounting/exercise/' + exercise._id + '/entries')).map(({ num, label, date, type, state, splits }) => ({
        num, label, date: getDay(date), type, state, lines: splits.map(({ accountnumber, debit, credit }) => ({ account: numbers.get(accountnumber)?.code, debit, credit }))
      })).filter((entry) => isBetween(entry.date, args) && (!args.search || entry.label?.toLowerCase().includes(args.search.toLowerCase())) && (!args.account || entry.lines.some(({ account }) => account?.startsWith(args.account))));
      return { exercise: showExercise(exercise), ...page(entries.sort((a, b) => b.date.localeCompare(a.date)), args) };
    }
  },
  {
    name: 'get_statements', title: 'Yearly statements',
    description: 'Get the yearly statements of an accounting year, the opened one by default: the situation, the management accounts and the budgets of a condominium, or the balance sheet and the result of an SCI. During the current year, the forecast is what is expected at its end.',
    input: { entity, exercise: objectid.optional() },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const { _id } = await getExercise(api, base, args.exercise);
      const { numbers, ...statements } = await api.get(base + '/accounting/exercise/' + _id + '/statements');
      return clean(statements, ['code']);
    }
  },
  {
    name: 'list_expenses', title: 'Expenses of a condominium',
    description: 'List the expenses of a condominium, the latest first: label, category, amount, dates and frequency. Also gives the categories, needed to create one.',
    input: { entity, search: z.string().max(100).optional(), ...paging },
    async run(args, api) {
      const categories = await api.get('/expense/categories?region=fr');
      const list = (await api.get('/condominium/' + args.entity + '/expenses')).filter(({ label }) => !args.search || label.toLowerCase().includes(args.search.toLowerCase()));
      return {
        categories: categories.map(({ _id, label }) => ({ _id, label })),
        ...page(list.map(({ _id, label, category, amount, fromdate, todate, nextdate, frequency, division, note }) => ({
          _id, label, category: categories.find((item) => item._id === category)?.label, amount, from: getDay(fromdate), to: getDay(todate), next: getDay(nextdate), frequency, division: division?.type, note
        })).sort((a, b) => b.from.localeCompare(a.from)), args)
      };
    }
  },
  {
    name: 'get_budgets', title: 'Budgets and calls for funds',
    description: 'Get the voted budgets, the calls for funds, the loans and grants, and the works fund of a condominium.',
    input: { entity },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const [budgets, fundraisings, fundings, worksfund] = await Promise.all(['/budgets', '/fundraisings', '/fundings', '/worksfund'].map((path) => api.get(base + path)));
      return clean({ budgets, fundraisings, fundings, worksfund });
    }
  },
  {
    name: 'list_assemblies', title: 'General assemblies',
    description: 'List the general assemblies with their date, place, state and agenda, the latest first. The results of the votes are given once an assembly is closed.',
    input: { entity, ...paging, limit: z.number().int().min(1).max(20).default(5).describe('Number of assemblies to return') },
    async run(args, api) {
      const list = await api.get('/condominium/' + args.entity + '/meeting/assemblies');
      return page(list.sort((a, b) => b.date.localeCompare(a.date)).map(({ _id, label, type, date, place, state, agenda, participants, correspondencedeadline, results }) => ({
        _id, label, type, date, place, state, correspondencedeadline, participants: participants.length, agenda: agenda.map((item) => clean(item)), results: clean(results)
      })), args);
    }
  },
  {
    name: 'list_documents', title: 'Documents',
    description: 'List the documents that the user can read, the latest first: name, category and date. Their content is only in the application.',
    input: { entity, search: z.string().max(100).optional(), ...paging },
    async run(args, api) {
      const list = (await api.get('/condominium/' + args.entity + '/document')).filter(({ name }) => !args.search || name?.toLowerCase().includes(args.search.toLowerCase()));
      return page(list.map(({ _id, name, category, created }) => ({ _id, name, category, created: getDay(created) })).sort((a, b) => String(b.created).localeCompare(String(a.created))), args);
    }
  },
  {
    name: 'get_bank', title: 'Bank accounts',
    description: 'Get the bank accounts: balance in the books, last known balance at the bank, and number of transactions which are not matched yet. Only for the managers and the accountants.',
    input: { entity },
    run: async (args, api) => clean(await api.get('/condominium/' + args.entity + '/bank'))
  },
  {
    name: 'get_company', title: 'Properties, associates and leases of an SCI',
    description: 'Get the properties, the associates with their shares, the loans, the leases and the tourist rentals of the current year of an SCI (or of an owner in their own name), with the names of the tenants, the rents and what is late.',
    input: { entity },
    async run(args, api) {
      const base = '/condominium/' + args.entity + '/sci';
      const [properties, associates, loans, leases, seasonal] = await Promise.all(['/properties', '/associates', '/loans', '/leases', '/seasons/' + new Date().getFullYear()].map((path) => api.get(base + path)));
      return clean({ properties, associates, loans, leases, seasonal });
    }
  },
  {
    name: 'list_operations', title: 'Operations of an SCI',
    description: 'List the income and the expenses of an SCI, the latest first. Also gives the categories, needed to create one: `sign` is 1 for an income, and `needs` is the object which is required.',
    input: { entity, year: z.number().int().min(1900).max(2200).optional(), state: z.enum(['draft', 'confirmed']).optional(), ...paging },
    async run(args, api) {
      const base = '/condominium/' + args.entity + '/sci';
      const query = new URLSearchParams(Object.entries({ year: args.year, state: args.state }).filter(([, value]) => value !== undefined));
      const [categories, operations] = await Promise.all([api.get(base + '/categories'), api.get(base + '/operations?' + query)]);
      return { categories, ...page(operations.map((item) => ({ ...clean(item), date: getDay(item.date) })), args) };
    }
  },
  {
    name: 'list_late_payments', title: 'Late payments',
    description: 'List what the co-owners of a condominium or the tenants of an SCI still have to pay: `late` is the total which is late, `lines` the unpaid amounts, `history` the reminders, and `step` the next one to propose. The reminders are only sent from the application.',
    input: { entity, ...paging },
    async run(args, api) {
      const list = await api.get('/condominium/' + args.entity + '/late');
      return page(list.filter(({ lines, history }) => lines.length > 0 || history.length > 0).map(({ payer, ...item }) => clean(item)), args);
    }
  },
  {
    name: 'list_interventions', title: 'Incidents, works and claims',
    description: 'List the reported problems, the works and the insurance claims with their state, quotes and costs, the latest first.',
    input: { entity, ongoing: z.boolean().default(true).describe('Only what is not over'), ...paging },
    async run(args, api) {
      const list = await api.get('/condominium/' + args.entity + '/matters');
      return page(list.filter(({ state }) => !args.ongoing || !['done', 'refused'].includes(state)).map((item) => clean(item)), args);
    }
  },
  {
    name: 'get_suppliers', title: 'Suppliers and contracts',
    description: 'Get the suppliers with what they cost in the last twelve months, and the contracts with their end and the last day to stop them (`cancelbefore`).',
    input: { entity },
    run: async (args, api) => clean(await api.get('/condominium/' + args.entity + '/suppliers'))
  },
  {
    name: 'get_maintenance_log', title: 'Maintenance log',
    description: 'Get the maintenance log: maintenance, works, diagnostics with their end of validity, insurances and planned works.',
    input: { entity },
    run: async (args, api) => clean(await api.get('/condominium/' + args.entity + '/logbook'))
  },
  {
    name: 'get_works_plan', title: 'Multi-year works plan',
    description: 'Get the works of the next ten years, by year: cost, state (planned, proposed to an assembly, voted, refused, done), budget and what pays for it. For a condominium, `fund` compares the yearly payment to the works fund with the smallest one of the law.',
    input: { entity },
    run: async (args, api) => clean(await api.get('/condominium/' + args.entity + '/worksplan'))
  },
  {
    name: 'get_consumption', title: 'Water and energy used',
    description: 'Get what each estate or property used between two days, from the readings of the meters. `main` is the meter of the whole building.',
    input: { entity, type: z.enum(['water_cold', 'water_hot', 'heating', 'heating_units', 'electricity', 'gas']), from: day, to: day },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const [places, { shares, fixed, ...use }] = await Promise.all([api.get(base + '/places'), api.get(base + '/meters/consumption?' + new URLSearchParams({ type: args.type, from: args.from, to: args.to }))]);
      return { ...use, items: use.items.map(({ target, ...item }) => ({ ...places.find(({ _id }) => _id === target), ...item })) };
    }
  },
  {
    name: 'get_calendar', title: 'Calendar',
    description: 'Get the coming dates: assemblies, payments, tasks, contracts, diagnostics, tax deadlines and what the managers added.',
    input: { entity, from: day.optional(), to: day.optional() },
    async run(args, api) {
      const from = args.from || new Date().toISOString().slice(0, 10);
      return (await api.get('/condominium/' + args.entity + '/calendar')).filter(({ date }) => isBetween(date, { from, to: args.to })).map((item) => clean(item));
    }
  },
  {
    name: 'create_task', title: 'Add a task', scope: 'write',
    description: 'Add a task to the list of the managers.',
    input: { entity, label: z.string().trim().min(1).max(200), note: z.string().max(2000).optional(), duedate: day.optional() },
    run: async ({ entity: _id, ...task }, api) => clean(await api.post('/condominium/' + _id + '/task', task))
  },
  {
    name: 'complete_task', title: 'Complete a task', scope: 'write', idempotent: true,
    description: 'Mark a task as done, or as still to do. The tasks are given by get_entity.',
    input: { entity, task: objectid, done: z.boolean().default(true) },
    async run(args, api) {
      const base = '/condominium/' + args.entity;
      const task = (await api.get(base + '/tasks')).tasks.find(({ _id }) => _id === args.task);
      if (!task) {
        throw new Error('This task does not exist.');
      }
      await api.put(base + '/task/' + args.task, { label: task.label, note: task.note, duedate: task.duedate, done: args.done });
      return { _id: args.task, label: task.label, done: args.done };
    }
  },
  {
    name: 'create_expense', title: 'Add an expense', scope: 'write',
    description: 'Add an expense to a condominium, divided between all the owners by their shares. It is written in the books at once and changes what the owners owe: confirm the category, the amount and the date with the user first.',
    input: { entity, category: objectid, label: z.string().trim().min(1).max(200), amount: z.number().positive().max(10000000).describe('With the VAT, in euros'), date: day, note: z.string().max(2000).optional() },
    run: async ({ entity: _id, category, label, amount, date, note }, api) => clean(await api.post('/condominium/' + _id + '/expense', {
      category, label, amount, fromdate: date, frequency: { type: 'once', factor: 1 }, division: { type: 'fraction' }, ...(note && { note })
    }))
  },
  {
    name: 'create_operation', title: 'Prepare an operation', scope: 'write',
    description: 'Prepare an income or an expense of an SCI. It is a draft: a manager has to confirm it in the application before it is in the books.',
    input: {
      entity, category: z.string().max(50).describe('Key of a category, from list_operations'), label: z.string().trim().min(1).max(200), amount: z.number().positive().max(10000000).describe('In euros, always positive'), date: day,
      property: objectid.optional(), lease: objectid.optional(), associate: objectid.optional(), loan: objectid.optional(), note: z.string().max(2000).optional()
    },
    run: async ({ entity: _id, ...values }, api) => clean(await api.post('/condominium/' + _id + '/sci/operation', { ...values, state: 'draft' }))
  }
];
