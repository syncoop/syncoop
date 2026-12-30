import { toId } from '../../db/sci.js';
import { getTexts } from '../texts.js';
import { poster } from '../posters.js';
import { booklet } from '../booklets.js';
import { InvalidRequestError } from '../errors.js';

const standard = { preview: true, archive: true, share: false };
const shared = { ...standard, share: true };
const sci = ({ condo }) => condo.type === 'sci';
const management = { category: 'management', icon: 'mdi-file-document-outline', inputs: [], capabilities: standard };

function maintenance(id) {
  return {
    ...management, id, capabilities: shared,
    async generate({ container, condo }) {
      const { name, html } = await container.get(id).getDocument(condo);
      return { name, category: 'maintenance', content: await container.get('document').renderPDF(html) };
    }
  };
}

function accounts(id, available) {
  const income = id === 'taxsummary';
  return {
    id, available, label: ctx => id === 'statements' && sci(ctx) ? 'annual' : id, category: 'accounts', icon: 'mdi-calculator', inputs: [income ? 'year' : 'exercise'], capabilities: standard,
    async generate({ container, condo, user }, { year, exercise }) {
      const author = await container.get('user').getById(user._id);
      const texts = getTexts(author);
      const parameters = { condoid: condo._id };
      let name;
      if (income) {
        parameters.year = year;
        name = texts.taxsummary + ' ' + year;
      } else {
        const data = await container.get('statements').getParameters(condo, exercise);
        if (!data) return null;
        parameters.exerciseid = data.exercise._id;
        const labels = author.language === 'fr' ? { ledger: 'Grand livre', balance: 'Balance générale' } : { ledger: 'General ledger', balance: 'Trial balance' };
        name = (labels[id] || texts[id]) + ' ' + data.exercise.label;
        if (id === 'statements' && data.exercise.state !== 'closed') name += ' (' + texts.provisional + ')';
      }
      const content = await container.get('document').printPage(id, parameters, author, '#' + id);
      return { name, category: income ? 'taxes' : 'general_assemblies', content };
    }
  };
}

const rental = { category: 'rental', icon: 'mdi-home-outline', available: sci };
function letter(id, accepts) {
  return {
    ...rental, id, accepts,
    eligibleLease: id === 'revision' ? lease => [...lease.terms].sort((a, b) => a.date - b.date).findLastIndex(term => term.index) > 0 : undefined,
    inputs: accepts ? ['lease', 'period'] : ['lease'],
    capabilities: { ...standard, preview: false },
    async execute({ container, condo }, { lease, period }) {
      const result = await container.get('leaseletter').create(condo, toId(lease), { kind: id, call: period });
      return result && { document: result.document };
    }
  };
}

export const native = [
  { ...management, id: 'poster', editor: 'poster', capabilities: shared,
    execute: ({ container, condo }, body, archive) => poster(container, condo, body, archive) },
  ...['welcome', 'public'].map(id => ({
    ...management, id, editor: 'booklet', available: ctx => id === 'welcome' || !sci(ctx),
    execute({ container, condo }, body, archive) {
      if ((id === 'welcome') !== (body.kind === 'welcome')) throw new InvalidRequestError('Invalid booklet.');
      return booklet(container, condo, body, archive);
    }
  })),
  { ...management, id: 'letters', editor: 'letters',
    execute: ({ container, condo }, body, archive) => container.get('letter').create(condo, body, !archive) },
  maintenance('logbook'), maintenance('worksplan'),
  accounts('statements'), accounts('ledger'), accounts('balance'),
  accounts('cashbook', ctx => !sci(ctx) && ctx.condo.simplified),
  accounts('taxsummary', ctx => sci(ctx) && ctx.condo.company.regime !== 'is'),
  {
    ...rental, id: 'receipt', inputs: ['lease', 'period'], capabilities: standard,
    accepts: row => row.type === 'rent' && (row.receipt || (!row.remaining && !row.awaiting && row.paid > 0)),
    async execute({ container, condo, user }, { period }, archive) {
      const service = container.get('rental');
      const call = toId(period);
      if (archive) {
        const result = await service.generateReceipt(condo, call);
        return result && { document: result.receipt };
      }
      const row = await service.receiptCall(condo, call);
      if (!row) return null;
      const author = await container.get('user').getById(user._id);
      const content = await container.get('document').printPage('receipt', { condoid: condo._id, callid: row._id }, { ...author, language: 'fr' }, '#receipt');
      return { filetype: 'pdf', volatile: true, content };
    }
  },
  letter('notice', (row, lease) => row.type === 'rent' && !lease.vat),
  letter('insurance'), letter('revision'), letter('settlement', row => row.type === 'settlement')
];
