import db, { id } from '../db/connection.js';
import { ensure } from './agencyRules.js';
import { getToday } from './scirules.js';
import { subscribed } from './subscriptions.js';
import { commercialKinds, canAssign } from './portfolio.js';
import { tradeCommand } from './agencyTradeRules.js';
import { officePdf } from './officeReport.js';

const records = db.get('agencyrecords');
records.createIndex({ hoa: 1, saleNumber: 1 }, { unique: true, partialFilterExpression: { saleNumber: { $exists: true } } });
const today = () => getToday().toISOString().slice(0, 10);
const fraction = (amount, rate) => Math.round(amount * rate / 10000);
export function tariff(price, { threshold, rate, upperRate }) {
  return fraction(Math.min(price, threshold), rate) + fraction(Math.max(0, price - threshold), upperRate);
}
export function liveSale(row, date = today()) {
  return row.kind === 'sale' && row.contract && !row.accepted && !row.terminated && !row.archived && row.contract.date <= date && date <= row.contract.end &&
    !['agreement', 'deed', 'lost'].includes(row.stage);
}

export function saleInFeed(row) {
  return row.advert?.transaction === 'sale' && !!liveSale(row) &&
    row.advert.amount === row.amount && row.advert.commission === row.commission;
}

export function matchProspects(rows) {
  const targets = rows.filter(r => r.home && ((r.kind === 'listing' && r.stage === 'open') || r.saleAvailable));
  for (const row of rows.filter(r => r.kind === 'prospect' && ['buy', 'rent'].includes(r.criteria?.intent))) {
    const c = row.criteria;
    row.matches = targets.filter(t => t.condo.equals(row.condo) && (c.intent === 'rent' ? t.kind === 'listing' && t.rent <= c.amount : t.kind === 'sale' && t.amount <= c.amount) &&
      t.home.area >= c.area && t.home.rooms >= c.rooms && t.home.city.localeCompare(c.city, 'fr', { sensitivity: 'base' }) === 0).map(t => String(t._id));
  }
}

const openOffer = (row, index) => {
  const offer = row.offers?.[index];
  ensure(offer?.state === 'pending');
  return offer;
};
const final = row => ['deed', 'lost'].includes(row.stage);
const salesOnly = ['contract', 'terminate', 'offer', 'counter', 'decide', 'condition', 'resolve', 'agreement', 'finance', 'deed', 'tariff', 'share', 'unshare', 'invoice', 'payment', 'publish', 'withdraw', 'archive'];
const agentActions = ['submit', 'criteria', 'describe', 'valuation', 'follow', 'propose', 'visit', 'offer'];
const matchesActivity = (kind, activities) => kind === 'sale' ? activities.includes('sales') :
  ['listing', 'candidate', 'viewing'].includes(kind) ? activities.includes('letting') : activities.some(k => k !== 'syndic');

export async function trade(ctx, query, activities, body) {
  const parsed = tradeCommand.safeParse(body);
  ensure(parsed.success && ctx.write);
  const { action, record, version, ...data } = parsed.data;
  const row = await records.findOne({ ...query, _id: id(record) });
  ensure(row && commercialKinds.includes(row.kind) &&
    matchesActivity(row.kind, activities) && !row.archived && (row.version || 0) === version);
  const sale = row.kind === 'sale';
  ensure(ctx.owner || agentActions.includes(action));
  if (salesOnly.includes(action)) ensure(sale);
  if (sale && final(row)) ensure(['invoice', 'payment', 'archive', 'withdraw'].includes(action));
  const { date, amount, end, index, result, beneficiary, rate } = data;
  const now = today();
  const meta = { actor: ctx.actor, at: new Date() };
  const set = {};
  const history = { action, ...data, ...meta };
  const ref = async (value, kind) => {
    const target = await records.findOne({ ...query, condo: row.condo, _id: id(value) });
    ensure(target && (!kind || target.kind === kind) && matchesActivity(target.kind, activities));
    return target;
  };
  if (action === 'delegate') {
    ensure(canAssign(ctx, data.person, row.condo, row.kind));
    set.person = data.person;
  } else if (action === 'submit') {
    ensure(row.handoff !== 'pending');
    set.handoff = 'pending';
  } else if (action === 'respond') {
    ensure(row.handoff === 'pending');
    set.handoff = result;
  } else if (action === 'criteria') {
    ensure(row.kind === 'prospect');
    set.criteria = data;
  } else if (action === 'describe') {
    ensure((sale && !row.advert) || row.kind === 'listing');
    set.home = data;
  } else if (action === 'valuation') {
    ensure((sale || row.kind === 'prospect') && date <= now);
    set.valuation = data;
  } else if (action === 'follow') {
    ensure(['prospect', 'task', 'sale'].includes(row.kind));
    set.date = date;
  } else if (action === 'propose' || action === 'visit') {
    ensure(row.kind === 'prospect' && date <= now);
    const target = await ref(data.target);
    ensure(row.criteria?.intent === 'buy' ? liveSale(target, date) : row.criteria?.intent === 'rent' && target.kind === 'listing' && target.stage === 'open');
    history.label = target.label;
    history.amount = target.amount ?? target.rent;
  } else if (action === 'contract') {
    ensure(!row.contract && date <= end && date <= now);
    ensure(await db.get('sciproperties').findOne({ _id: id(data.property), condo: row.condo }));
    const saleNumber = data.number.toLowerCase();
    ensure(!await records.findOne({ hoa: row.hoa, saleNumber }), 'Numéro de mandat déjà utilisé.');
    const overlap = await records.findOne({ hoa: row.hoa, condo: row.condo, kind: 'sale', property: data.property,
      stage: { $nin: ['lost', 'deed'] }, terminated: { $exists: false }, 'contract.date': { $lte: end },
      'contract.end': { $gte: date }, ...(data.mandateType === 'simple' && { 'contract.mandateType': 'exclusive' }) });
    ensure(!overlap, 'Ce bien est déjà sous mandat exclusif ou incompatible.');
    Object.assign(set, { contract: data, saleNumber, property: data.property, stage: 'marketed' });
  } else if (action === 'terminate') {
    ensure(row.contract && date >= row.contract.date && date <= now && !row.agreement);
    Object.assign(set, { terminated: date, stage: 'lost', advert: null });
  } else if (['offer', 'counter', 'decide'].includes(action)) {
    ensure(liveSale(row, date) && date <= now && !row.accepted);
    const offers = row.offers || [];
    const previous = action !== 'offer' && openOffer(row, index);
    if (previous) ensure(date >= previous.date);
    if (action === 'decide') {
      if (result === 'accepted') {
        ensure(date <= previous.end && (row.tariff || previous.amount >= (row.commission || 0)));
        for (const o of offers) if (o.state === 'pending') o.state = 'superseded';
        set.accepted = { index, date, amount: previous.amount };
        set.amount = previous.amount;
        set.prices = [...(row.prices || []), { amount: row.amount, commission: row.commission, date: row.date, stage: row.stage, ...meta }];
        set.revision = (row.revision || 0) + 1;
        if (row.tariff) set.commission = tariff(set.amount, row.tariff);
        set.advert = null;
      }
      Object.assign(previous, { state: result, decided: date });
    } else {
      ensure(date <= end);
      const contact = previous ? previous.contact : data.contact;
      if (previous) {
        ensure(date <= previous.end);
        previous.state = 'countered';
      } else {
        ensure(contact !== row.contact);
        await ref(contact, 'contact');
      }
      offers.push({ contact, date, end, amount, state: 'pending', ...(previous && { parent: index }) });
    }
    set.stage = 'offer';
    set.offers = offers;
  } else if (action === 'condition') {
    ensure(row.accepted && date >= row.accepted.date);
    set.conditions = [...(row.conditions || []), { ...data, state: 'pending' }];
  } else if (action === 'resolve') {
    const condition = row.conditions?.[index];
    ensure(condition?.state === 'pending' && date >= row.accepted.date && date <= now);
    Object.assign(condition, { state: result, resolved: date });
    set.conditions = row.conditions;
  } else if (action === 'finance') {
    ensure(row.accepted && date >= row.accepted.date && date <= now);
    set.finance = data;
  } else if (action === 'agreement') {
    ensure(row.accepted && !row.agreement && date >= row.accepted.date && date <= now && end >= date);
    Object.assign(set, { agreement: data, date: end, stage: 'agreement', advert: null });
  } else if (action === 'deed') {
    ensure(row.agreement && date >= row.agreement.date && date <= now && ['approved', 'cash'].includes(row.finance?.result) &&
      row.finance.date <= date && (row.conditions || []).every(c => c.state === 'met' && c.resolved <= date) && row.commission != null,
    'Vérifiez le financement, les conditions, les dates et la commission.');
    Object.assign(set, { stage: 'deed', deed: data, date, advert: null });
  } else if (action === 'tariff') {
    ensure(!row.agreement && !row.advert);
    set.revision = (row.revision || 0) + 1;
    set.tariff = data;
    set.commission = tariff(row.amount, data);
  } else if (action === 'share' || action === 'unshare') {
    const splits = (row.splits || []).filter(s => s.beneficiary !== beneficiary);
    if (action === 'share') {
      if (data.role === 'agent') ensure(!ctx.profiles.some(p => p.user === beneficiary && p.job === 'salesperson') && canAssign(ctx, beneficiary, row.condo, 'sale') &&
        ctx.hoa.users?.some(u => String(u) === beneficiary));
      else await ref(beneficiary, 'contact');
      ensure(rate > 0);
      splits.push(data);
    }
    ensure(splits.reduce((sum, s) => sum + s.rate, 0) <= 10000);
    set.splits = splits;
  } else if (action === 'invoice' || action === 'payment') {
    const split = row.splits?.find(s => s.beneficiary === beneficiary);
    ensure(row.deed && split && date >= row.deed.date && date <= now);
    const due = Math.floor(row.commission * split.rate / 10000);
    if (action === 'invoice') {
      ensure(!split.invoice && amount === due);
      split.invoice = data;
    } else {
      ensure(split.invoice && date >= split.invoice.date && amount + (split.paid || 0) <= due);
      ensure(!row.events?.some(e => e.action === 'payment' && e.number === data.number && e.beneficiary === beneficiary));
      split.paid = (split.paid || 0) + amount;
    }
    set.splits = row.splits;
  } else if (action === 'publish') {
    ensure(liveSale(row) && !row.accepted && row.home && amount === row.amount && data.commission === row.commission);
    set.advert = { ...data, ...row.home, reference: record, expires: row.contract.end };
  } else if (action === 'withdraw') {
    ensure(row.advert);
    set.advert = null;
  } else if (action === 'archive') {
    ensure(final(row) && (row.stage === 'lost' || (row.splits || []).every(s => (s.paid || 0) === Math.floor(row.commission * s.rate / 10000))));
    set.archived = meta.at;
  } else ensure(false);
  if (row.advert && set.advert === null) await db.get('resopublic').remove({ hoa: row.hoa, listing: record });
  await records.update({ _id: row._id }, { $set: set, $inc: { version: 1 }, $push: { events: history } });
  return { saved: true, version: version + 1 };
}

export async function visitReport(ctx, query, record, index) {
  ensure(/^[a-f0-9]{24}$/.test(record) && /^\d+$/.test(index));
  const row = await records.findOne({ ...query, _id: id(record), kind: 'prospect' });
  const event = row?.events?.[Number(index)];
  ensure(event?.action === 'visit');
  const contact = await records.findOne({ ...query, condo: row.condo, _id: id(row.contact), kind: 'contact' });
  ensure(contact && await records.findOne({ ...query, condo: row.condo, _id: id(event.target) }));
  const content = await officePdf(write => {
    write(ctx.hoa.name, 16, true);
    write('Bon de visite · ' + event.date, 14, true);
    write(contact.label);
    write(event.label);
    write('Compte rendu');
    write(event.note);
    write('Signature du visiteur');
  });
  return { type: 'application/pdf', content };
}

// The agent invoices from an organisation they own. Never issue in the network's name.
export async function issueSplit(ctx, query, key, body) {
  ensure(ctx.profile?.job !== 'salesperson');
  const valid = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
  ensure(valid(key) && valid(body?.issuer) && body.issuer !== String(query.hoa));
  const issuer = await db.get('hoas').findOne({ _id: id(body.issuer), owner: id(String(ctx.actor)), profile: 'professional' });
  ensure(issuer && (!issuer.twofactor || ctx.secured) && await subscribed(issuer._id, true));
  const sale = await records.findOne({ ...query, _id: id(key), kind: 'sale', stage: 'deed' });
  const split = sale?.splits?.find(s => s.role === 'agent' && s.beneficiary === String(ctx.actor));
  ensure(split && !sale.archived && !split.invoice && body.version === sale.version);
  const gross = Math.floor(sale.commission * split.rate / 10000);
  const { number, duedate, vatRate } = body;
  ensure(gross === body.amount && Number.isInteger(vatRate) && vatRate > 0 && vatRate <= 10000);
  const net = Math.round(gross * 10000 / (10000 + vatRate));
  ensure(net + fraction(net, vatRate) === gross);
  const { name, siren, address } = ctx.hoa;
  const invoice = { name, siren, address, number, duedate, amount: net / 100, rate: vatRate / 100,
    label: 'Commission · mandat ' + sale.contract.number, from: sale.deed.date, to: sale.deed.date };
  const result = await ctx.container.get('einvoice').sendFee(issuer, invoice, async row => {
    ensure(Math.round(row.total * 100) === gross);
    split.invoice = { number, amount: gross, date: today(), issuer: body.issuer, invoice: row._id };
    const saved = await records.update({ _id: sale._id, version: sale.version }, { $inc: { version: 1 }, $set: { splits: sale.splits },
      $push: { events: { action: 'invoice', beneficiary: split.beneficiary, ...split.invoice, actor: ctx.actor, at: new Date() } } });
    ensure(saved.matched);
  });
  return { number: result.number, state: result.state, test: result.test, invoice: result._id };
}
