import config from '../config.js';
import { getDay } from './assemblyrules.js';
import { getAgenda, getVariableKeys } from './assemblytemplates.js';
import { addMonths, addDays } from './scirules.js';

const marker = /\[À compléter : [^\]]+\]/g;
const iso = date => date.toISOString().slice(0, 10);
const price = value => {
  const clean = String(value ?? '').replace(/\s/g, '').replace(',', '.');
  return /^\d{1,12}(\.\d{1,2})?$/.test(clean) ? Number(clean) : undefined;
};

// For assemblies predating the assistant, match the entire standard resolution.
// Never take the first number found in an arbitrary note or contract.
const legacy = new Map();
for (const template of ['fr-annual', 'fr-first']) {
  for (const { label, description } of getAgenda('fr', 'ordinary', template)) {
    const keys = getVariableKeys(description);
    if (!keys?.some(k => k.startsWith('seuil.') || k.endsWith('.ht'))) continue;
    const pieces = description.split(marker).map(s => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'));
    const pattern = pieces.reduce((text, piece, i) => {
      if (!i) return piece;
      const key = keys[i - 1];
      const field = key.endsWith('.debut') || key.endsWith('.fin') ? '([0-9./-]{8,10})'
        : key.endsWith('.nom') || key.endsWith('.candidat') ? '(.+?)' : '([\\d\\s.,]+)';
      return text + field + piece;
    }, '');
    legacy.set(label, { keys, pattern: new RegExp('^' + pattern + '$', 's') });
  }
}
export const decisionLabels = [...legacy.keys()];

function previousValues(meeting, item) {
  const saved = meeting.preparation?.rows.find(row =>
    (row.id === String(item._id) || row.id === String(item.secondof)) && row.rendered === item.description);
  const keys = saved && getVariableKeys(saved.pattern);
  if (keys) return Object.fromEntries(keys.map((key, index) => [key, saved.values[index]]));
  const rule = legacy.get(item.label);
  const match = rule?.pattern.exec(item.description);
  return match && Object.fromEntries(rule.keys.map((key, index) => [key, match[index + 1]]));
}

export function defaults(assembly, organisation, previous, resultsFor) {
  const suggestions = {};
  const replacing = assembly.agenda.some(i => i.state === 'opened' && i.label === 'Révocation du syndic');
  if (organisation?.name) {
    const { name, address } = organisation;
    const location = [address?.street, [address?.postalcode, address?.city].filter(Boolean).join(' '),
      address?.country !== 'FR' && address?.country].filter(Boolean);
    if (!replacing && location.length) suggestions['syndic.candidat'] = { value: [name, ...location].join(', '), source: 'organisation' };
    suggestions['provisoire.nom'] = suggestions['revocation.syndic'] = { value: name, source: 'organisation' };
  }
  suggestions['conseil.candidat'] = { value: 'le candidat déclaré en séance', source: 'session' };
  for (const meeting of previous) {
    const adopted = new Set(resultsFor(meeting).items.filter(r => r.adopted).map(r => String(r.agendaitem)));
    for (const item of meeting.agenda) {
      if (item.ended || item.amended || !adopted.has(String(item._id))) continue;
      const values = previousValues(meeting, item);
      if (!values) continue;
      const prior = value => ({ value, date: meeting.date, label: meeting.label });
      for (const key of ['seuil.consultation', 'seuil.concurrence']) {
        const amount = price(values[key]);
        if (amount !== undefined) suggestions[key] ??= prior(amount);
      }
      if (replacing || suggestions['syndic.ht']) continue;
      for (const prefix of ['syndic', 'provisoire', 'autreSyndic']) {
        const ht = price(values[prefix + '.ht']);
        const ttc = price(values[prefix + '.ttc']);
        if (ht === undefined || ttc === undefined || ttc < ht) continue;
        // Keep both amounts from the same accepted contract.
        for (const target of ['syndic', 'provisoire']) {
          suggestions[target + '.ht'] = prior(ht);
          suggestions[target + '.ttc'] = prior(ttc);
        }
        break;
      }
    }
  }
  for (const [key, value] of Object.entries(config.assemblyThresholds)) {
    suggestions['seuil.' + key] ??= { value, source: 'fallback' };
  }
  return suggestions;
}

// Prefer an actual upcoming exercise. Never create accounting records for a draft.
export function budgetPeriod(assembly, exercises) {
  const meeting = getDay(assembly.date);
  const periods = exercises.filter(e => ['draft', 'opened'].includes(e.state) && iso(e.todate) >= meeting)
    .sort((a, b) => a.fromdate - b.fromdate);
  const selected = periods.find(e => iso(e.fromdate) >= meeting) ||
    periods.find(e => iso(e.fromdate) <= meeting && iso(e.todate) >= meeting);
  if (selected) return { id: String(selected._id), start: iso(selected.fromdate), end: iso(selected.todate) };
  const last = exercises.filter(e => e.state !== 'canceled' && iso(e.todate) < meeting)
    .sort((a, b) => b.todate - a.todate)[0];
  if (!last) return null;
  let start = addDays(last.todate, 1);
  while (iso(start) < meeting) start = addMonths(start, 12);
  return { start: iso(start), end: iso(addDays(addMonths(start, 12), -1)) };
}

export function termDates(assembly, exercises) {
  const meeting = getDay(assembly.date);
  const available = exercises.filter(e => ['draft', 'opened'].includes(e.state) && iso(e.todate) > meeting)
    .sort((a, b) => a.fromdate - b.fromdate);
  const periods = available.map(e => ({
    id: String(e._id), start: iso(e.fromdate) > meeting ? iso(e.fromdate) : meeting,
    end: iso(e.todate), label: e.label
  }));
  const preferred = periods.find(p => p.start > meeting) || periods[0] ||
    { start: meeting, end: iso(addDays(addMonths(meeting, 12), -1)) };
  return { preferred, periods };
}
