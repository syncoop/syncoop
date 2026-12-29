import { getVariableKeys } from './assemblytemplates.js';
import { EstateSharesError, InvalidRequestError, RuleError } from './errors.js';
import { currentOwner } from './owners.js';

const budgets = { 'budget.montant': 'regular', 'fonds.cotisation': 'worksfund' };
const amounts = [...Object.keys(budgets), 'travaux.montant', 'devis.ttc'];

function proposals({ agenda, preparation }) {
  const rows = new Map(preparation.rows.map(row => [String(row.id), row]));
  const groups = new Map();
  const result = [];
  let group;
  for (const item of agenda) {
    if (!item.secondof && !item.level) group = [];
    if (!item.secondof) groups.set(String(item._id), group);
    const section = groups.get(String(item.secondof || item._id));
    const row = rows.get(String(item.secondof || item._id));
    const keys = row && getVariableKeys(row.pattern);
    if (!keys) continue;
    const valid = item.state === 'opened' && !item.amended && !item.ended && item.description === row.rendered;
    if (keys.includes('financement.cle') && section && !item.secondof) {
      section.push(valid && row.values[keys.indexOf('financement.cle')]);
    }
    const field = keys.find(key => amounts.includes(key));
    if (!valid || !field) continue;
    const amount = Number(String(row.values[keys.indexOf(field)]).replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0) result.push({ item, amount, type: budgets[field], section });
  }
  return result;
}

// Only enrich the authenticated owner's detail response. Never use capped voting weights.
export async function estimateShares(container, assembly, user, code) {
  if (assembly.region !== 'fr' || !assembly.preparation || !['published', 'opened'].includes(assembly.state)) return;
  const person = assembly.participants.find(p => String(p.owner) === String(user) && (!code || p.code === code));
  if (!person?.estates.length) return;
  const pending = proposals(assembly);
  if (!pending.length) return;
  const { condo } = assembly;
  const [estates, keys, lines] = await Promise.all([
    container.get('condominium').getAllEstates(condo),
    container.get('sharekey').getAll(condo),
    pending.some(p => p.type) ? container.get('budget').getAll(condo) : []
  ]);
  const owned = new Set(person.estates.map(String));
  const now = new Date();
  const current = estates.filter(e => String(currentOwner(e, now)?.user) === String(user));
  if (current.length !== owned.size || current.some(e => !owned.has(String(e._id)))) return;
  const accounting = container.get('accounting');
  const resolved = new Map();
  for (const { item, amount, type, section } of pending) {
    let key;
    if (type) {
      const divisions = lines.filter(line => line.type === type).map(line => line.division);
      if (!divisions.length || divisions.some(d => d?.estates?.length)) continue;
      if (divisions.every(d => d?.type === 'key' && String(d.key) === String(divisions[0].key))) {
        key = keys.find(k => String(k._id) === String(divisions[0].key));
        if (!key) continue;
      } else if (!divisions.every(d => !d?.type || d.type === 'fraction')) continue;
    } else {
      if (section?.length !== 1 || !section[0]) continue;
      const matches = keys.filter(k => k.label === section[0]);
      if (matches.length !== 1) continue;
      key = matches[0];
    }
    const definition = key ? { type: 'key', key: key._id } : { type: 'fraction' };
    try {
      if (!resolved.has(key)) resolved.set(key, await accounting.resolveDivision(condo, definition, estates));
      const { division, estates: lots } = resolved.get(key);
      if (key && lots.length !== key.shares.length) continue;
      const parts = accounting.divideBetweenEstates(amount, division, lots);
      let shares = 0, total = 0, cents = 0;
      lots.forEach((lot, i) => {
        const weight = Number(key ? division.shares[String(lot._id)] : lot.fraction);
        total += weight;
        if (owned.has(String(lot._id))) {
          shares += weight;
          cents += Math.round(parts[i] * 100);
        }
      });
      if (shares > 0 && total > 0) item.estimate = { owner: person.owner, amount, label: key?.label, shares, total, part: cents / 100 };
    } catch (error) {
      if (!(error instanceof EstateSharesError || error instanceof InvalidRequestError || error instanceof RuleError)) throw error;
    }
  }
}
