import { matchTown } from '../modules/municipalities.js';
import * as estates from '../db/estates.js';
import * as estatesets from '../db/estatesets.js';
import * as condominiums from '../db/condominiums.js';
import { properties, prices } from '../db/sci.js';
import { InvalidRequestError } from './errors.js';

export function lotType(estate, building) {
  if (estate.type && estate.type !== 'appartment') return undefined;
  if (building?.type === 'house') return 'house';
  if (building?.type === 'building' || estate.type === 'appartment') return 'flat';
}

export const squareMetres = (condo, estate) => condo.unit_surface === 'feet' ? estate.area * 0.09290304 : estate.area;

// A sale belongs to a lot. A linked SCI purchase remains in its own books.
// Only management of both entities by the same organisation permits a combined view.
export async function propertyContext(condo, target) {
  if (condo.type === 'sci') {
    const property = await properties.getById(condo._id, target);
    if (!property) return null;
    const { purchasedate, purchaseprice, link } = property;
    let lot;
    let { address, area } = property;
    let type = property.type === 'commercial' ? 'commercial' : property.dwellingtype;
    const history = [];
    if (purchasedate && purchaseprice) history.push({ date: purchasedate, price: purchaseprice, linked: true });
    if (link && condo.hoa) {
      const other = await condominiums.getById(link.condo);
      if (other?.hoa && !other.archived && other.type !== 'sci' && String(other.hoa) === String(condo.hoa)) {
        const estate = await estates.getById(link.condo, link.estate);
        if (estate) {
          lot = { condo: other, estate };
          const earlier = await prices.getAll(link.condo, { estate: link.estate }, { date: -1 });
          for (const { date, price } of earlier) {
            if (!history.some(item => +item.date === +date)) history.push({ date, price, lot: true });
          }
          history.sort((a, b) => b.date - a.date);
          const building = estate.estateset && await estatesets.getById(link.condo, estate.estateset);
          if (!address?.postalcode) address = building?.address;
          if (!area) area = squareMetres(other, estate);
          if (property.type === 'dwelling') type ||= lotType(estate, building);
        }
      }
    }
    if (property.type === 'dwelling') type ||= property.building ? 'flat' : 'dwelling';
    return { history, address, ownAddress: property.address, area, type, lot, property };
  }
  const estate = await estates.getById(condo._id, target);
  if (!estate) return null;
  const building = estate.estateset && await estatesets.getById(condo._id, estate.estateset);
  let property;
  let type = lotType(estate, building);
  const history = await prices.getAll(condo._id, { estate: target }, { date: -1 });
  if (condo.hoa) {
    const companies = (await condominiums.getAllByHOA(condo.hoa)).filter(item => item.type === 'sci' && !item.archived);
    const linked = await properties.collection.find({
      condo: { $in: companies.map(item => item._id) }, 'link.condo': condo._id, 'link.estate': target,
      $or: [{ saledate: { $exists: false } }, { purchasedate: { $exists: true }, purchaseprice: { $exists: true } }]
    });
    const current = linked.find(item => !item.saledate);
    property = current;
    if (current?.type === 'commercial') type = 'commercial';
    else if (current?.dwellingtype) type = current.dwellingtype;
    for (const { purchasedate: date, purchaseprice: price } of linked) {
      if (!date || !price) continue;
      if (!history.some(item => +item.date === +date)) history.push({ date, price, linked: true });
    }
  }
  return { property, lot: { condo, estate }, address: building?.address || property?.address, ownAddress: building?.address, type, area: squareMetres(condo, estate) || property?.area, history: history.sort((a, b) => b.date - a.date) };
}

const types = { dwelling: 'apt_maison', flat: 'appartement', house: 'maison', commercial: 'local' };

export async function estimateRent(lease, container) {
  const property = lease?.refs.property;
  if (property?.type !== 'dwelling' || lease.paymentmonths?.length) return;
  const modules = (await container.get('module').getActive('market')).filter(item => item.method === 'rent');
  if (!modules.length) return;
  const { address, area } = property;
  const type = property.dwellingtype || (property.building ? 'flat' : 'dwelling');
  const results = await Promise.allSettled(modules.map(async service =>
    service.evaluate({ property, lease, type, area, address }, container)));
  const sources = [];
  for (const [i, result] of results.entries()) {
    if (result.status === 'rejected') container.get('logger').warn('Rent estimate unavailable: ' + modules[i].id);
    else if (Number.isFinite(result.value?.rate) && result.value.rate > 0) sources.push({ id: modules[i].id, ...result.value });
  }
  if (!sources.length) return;
  const rate = sources.reduce((sum, item) => sum + item.rate, 0) / sources.length;
  return { sources, rate, ...(area > 0 && { monthly: Math.round(rate * area) }) };
}

export async function estimateMarket(modules, { address, history, type, area }, building) {
  const index = modules.find(item => item.method === 'index');
  const dvf = modules.find(item => item.sales);
  const result = {};
  const postcode = address?.postalcode?.trim();
  async function local() {
    if (!dvf || address?.country !== 'FR' || !/^\d{5}$/.test(postcode)) return;
    result.towns = await dvf.towns(postcode);
    const town = matchTown(result.towns, address.city);
    if (!town) return;
    result.code = town.code;
    if (type) result.dvf = trend(await dvf.sales(result.code), type, history[0], area, result.code);
  }
  const [national, municipal] = await Promise.allSettled([
    index?.evaluate({ address, history, type }), local()
  ]);
  result.index = national.status === 'fulfilled' ? national.value : { reason: 'unavailable' };
  if (municipal.status === 'rejected') result.dvf = { reason: 'unavailable' };
  // One observation per method. A hypothetical yield is never a market observation.
  const values = [building?.estimate, result.dvf?.estimate ?? result.dvf?.benchmark]
    .filter(value => Number.isFinite(value) && value > 0);
  if (!values.length && Number.isFinite(result.index?.estimate) && result.index.estimate > 0) values.push(result.index.estimate);
  result.count = values.length;
  if (values.length) result.mean = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  return result;
}

const month = value => new Date(value).toISOString().slice(0, 7);

// A sales-weighted mean of monthly means, never an average of medians.
export function trend(rows, type, purchase, area, code) {
  if (!Object.hasOwn(types, type)) throw new InvalidRequestError('Unknown market segment.');
  const segment = types[type];
  const months = rows.map(row => row.annee_mois).sort();
  const start = months[0];
  const end = months.at(-1);
  if (!end) return { reason: /^(57|67|68|976)/.test(code) ? 'excluded' : 'emptySales' };

  // DVF omits months without sales. Count transactions, not monthly rows.
  function period(to, length) {
    const first = new Date(to + '-01');
    first.setUTCMonth(first.getUTCMonth() - length + 1);
    const from = month(first) < start ? start : month(first);
    let count = 0;
    let sum = 0;
    for (const row of rows) {
      if (row.annee_mois < from || row.annee_mois > to) continue;
      const n = Number(row['nb_ventes_' + segment]);
      const mean = Number(row['moy_prix_m2_' + segment]);
      if (n > 0 && mean > 0) {
        count += n;
        sum += n * mean;
      }
    }
    return { from, to, count, mean: count ? Math.round(sum / count) : null };
  }

  const bought = purchase && month(purchase.date);
  const reason = !bought ? 'noPurchase' : bought < start ? 'tooOld' : bought >= end ? 'tooRecent' : undefined;
  const minimum = 10;
  let recent;
  for (const length of [12, 24]) {
    const latest = period(end, length);
    if (!recent || recent.count < minimum) recent = latest;
    if (reason || latest.count < minimum) continue;
    const initial = period(bought, length);
    if (initial.count < minimum || initial.from === latest.from) continue;
    const ratio = latest.mean / initial.mean;
    return { recent: latest, initial, percent: Math.round(1000 * (ratio - 1)) / 10, estimate: Math.round(purchase.price * ratio) };
  }
  if (recent.count < minimum) return { reason: 'few', count: recent.count, from: recent.from, to: end };
  return {
    recent, reason: reason || 'initial', start, end,
    ...(area > 0 && { area: Math.round(area * 100) / 100, benchmark: Math.round(area * recent.mean) })
  };
}
