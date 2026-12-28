import { leases } from '../../db/sci.js';
import { getLeaseTerms, getToday } from '../../services/scirules.js';
import { roundAmount } from '../../services/AccountingService.js';

export default {
  id: 'rentalyield', kind: 'market', method: 'yield', name: 'Syncoop · Rendement locatif',
  domains: () => [], data: [],
  description: { fr: 'Simulation à partir des loyers hors charges et d’un taux de rendement brut cible.', en: 'Gross yield scenario based on rent excluding charges and a target yield.' },
  async evaluate({ property }, container) {
    const date = getToday();
    if (!property || property.saledate) return { date };
    const active = (await leases.getAll(property.condo, { property: property._id }))
      .filter(lease => container.get('rental').isActive(lease, date));
    const annual = active.reduce((sum, lease) => {
      const { rent } = getLeaseTerms(lease, date);
      // The payment schedule divides an annual rent into instalments.
      return sum + rent * (lease.paymentmonths?.length ? 1 : 12);
    }, 0);
    return { date, annual: roundAmount(annual) };
  }
};
