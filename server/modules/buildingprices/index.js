import * as estates from '../../db/estates.js';
import * as estatesets from '../../db/estatesets.js';
import * as condominiums from '../../db/condominiums.js';
import { properties, prices } from '../../db/sci.js';
import { addMonths, getToday } from '../../services/scirules.js';
import { lotType, squareMetres } from '../../services/market.js';

const segment = item => item.type === 'dwelling' ? item.dwellingtype || 'flat' : item.type;

// At most one observation per other unit. Never return individual prices or identifiers.
export function compare(units, area, type, today = getToday()) {
  const since = addMonths(today, -36);
  const latest = new Map();
  for (const unit of units) {
    if (unit.type !== type || !(unit.area >= area * 0.7 && unit.area <= area * 1.3)) continue;
    if (!(unit.price > 0 && unit.date >= since && unit.date <= today)) continue;
    const key = String(unit.id);
    if (!latest.has(key) || latest.get(key).date < unit.date) latest.set(key, unit);
  }
  if (latest.size < 3) return { reason: 'fewPeers' };
  const values = [...latest.values()];
  const rates = values.map(unit => unit.price / unit.area).sort((a, b) => a - b);
  const middle = Math.floor(rates.length / 2);
  const median = (rates[middle] + rates[Math.floor((rates.length - 1) / 2)]) / 2;
  const dates = values.map(unit => unit.date.toISOString().slice(0, 7)).sort();
  return { count: values.length, from: dates[0], to: dates.at(-1), median: Math.round(median), estimate: Math.round(area * median) };
}

async function otherLots({ estate, condo }) {
  const building = await estatesets.getById(condo._id, estate.estateset);
  if (!building) return [];
  const others = (await estates.getAllByEstateset(condo._id, estate.estateset)).filter(item => !item._id.equals(estate._id));
  const byId = new Map(others.map(item => [String(item._id), item]));
  const ids = others.map(item => item._id);
  const units = (await prices.getAll(condo._id, { estate: { $in: ids } })).map(sale => {
    const item = byId.get(String(sale.estate));
    return { ...sale, id: sale.estate, type: lotType(item, building), area: squareMetres(condo, item) };
  });
  if (!condo.hoa) return units;
  const companies = (await condominiums.getAllByHOA(condo.hoa)).filter(item => item.type === 'sci' && !item.archived);
  const linked = await properties.collection.find({
    condo: { $in: companies.map(item => item._id) }, 'link.condo': condo._id, 'link.estate': { $in: ids },
    purchasedate: { $exists: true }, purchaseprice: { $exists: true }
  });
  for (const item of linked) {
    const lot = byId.get(String(item.link.estate));
    units.push({ id: lot._id, area: squareMetres(condo, lot) || item.area, type: item.type === 'dwelling' ? item.dwellingtype || lotType(lot, building) : item.type, date: item.purchasedate, price: item.purchaseprice });
  }
  return units;
}

export default {
  id: 'buildingprices', kind: 'market', method: 'building', name: 'Syncoop · Comparables',
  domains: () => [], data: [],
  description: { fr: 'Prix médian au m² de biens comparables du même immeuble.', en: 'Median price per m² of comparable properties in the same building.' },
  async evaluate({ lot, property, type, area }) {
    if (!(area > 0) || !['flat', 'commercial', 'house'].includes(type)) return { reason: 'noArea' };
    if (lot?.estate.estateset) return compare(await otherLots(lot), area, type);
    if (!property?.building) return { reason: 'noBuilding' };
    const others = await properties.getAll(property.condo, { building: property.building, _id: { $ne: property._id } });
    return compare(others.map(item => ({
      id: item.link?.estate || item._id, type: segment(item), date: item.purchasedate, price: item.purchaseprice, area: item.area
    })), area, type);
  }
};
