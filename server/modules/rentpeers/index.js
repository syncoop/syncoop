import { properties, leases } from '../../db/sci.js';
import { getLeaseTerms, getToday } from '../../services/scirules.js';
import { cityKey } from '../notairesinsee/area.js';

const key = property => String(property.link?.estate || property._id);
const segment = item => item.dwellingtype || (item.building ? 'flat' : 'dwelling');

function nearby(a, b) {
  if (a.building && String(a.building) === String(b.building)) return true;
  const x = a.address;
  const y = b.address;
  return x?.country && x.country === y?.country && x.postalcode && y.postalcode &&
    (x.country === 'FR' ? x.postalcode.slice(0, 2) === y.postalcode.slice(0, 2) : x.postalcode === y.postalcode) &&
    cityKey(x.city) && cityKey(x.city) === cityKey(y.city);
}

export default {
  id: 'rentpeers', name: 'Syncoop · Loyers comparables', kind: 'market', method: 'rent',
  domains: () => [], data: [],
  description: {
    fr: 'Loyer moyen hors charges au m² de trois autres logements comparables au minimum dans la même SCI.',
    en: 'Average monthly rent per m² excluding charges for at least three other comparable homes in the same SCI.'
  },
  async evaluate({ property, type, area, lease }, container) {
    if (!(area > 0)) return null;
    const today = getToday();
    const others = (await properties.getAll(property.condo, { type: 'dwelling' })).filter(item =>
      key(item) !== key(property) && !item.saledate && segment(item) === type &&
      item.area >= area * 0.7 && item.area <= area * 1.3 && nearby(property, item));
    if (others.length < 3) return null;
    const byId = new Map(others.map(item => [String(item._id), item]));
    const active = await leases.getAll(property.condo, { property: { $in: others.map(item => item._id) } });
    const rates = new Map();
    for (const other of active) {
      if (!container.get('rental').isActive(other, today)) continue;
      const unit = byId.get(String(other.property));
      const id = key(unit);
      // Multiple active contracts can be individual room leases. Exclude that unit.
      if (rates.has(id) || other.kind !== lease.kind || other.paymentmonths?.length) rates.set(id, null);
      else rates.set(id, getLeaseTerms(other, today).rent / unit.area);
    }
    const values = [...rates.values()].filter(rate => rate > 0);
    if (values.length < 3) return null;
    return { count: values.length, rate: values.reduce((sum, rate) => sum + rate, 0) / values.length };
  }
};
