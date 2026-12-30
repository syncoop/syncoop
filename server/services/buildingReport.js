import db from '../db/connection.js';
import { getToday } from './scirules.js';
import { getDay } from './assemblyrules.js';
import { getResults } from './AssemblyService.js';
import { indicators } from './indicators.js';
import { governance } from './GovernanceService.js';

const same = (a, b) => String(a) === String(b);
const total = list => list.reduce((sum, n) => sum + n, 0);

// Use the confirmed entries and the same division between regular and exceptional charges as the accounts.
async function spending(container, condo) {
  const years = (await container.get('accounting').getAllExercises(condo._id, 'closed')).sort((a, b) => b.todate - a.todate).slice(0, 3);
  if (!years.length) return [];
  const closing = container.get('closing');
  const data = await closing.movementData(condo);
  return years.map(year => {
    const expenses = closing.getMovements(data, year).filter(m => m.nclass === 'expense');
    const regular = expenses.filter(m => !closing.isWorks(data, m));
    const categories = new Map();
    for (const m of regular) {
      const number = data.number(m.number);
      // Custom labels may identify a supplier or individual. Use only the shared chart.
      const key = number.condo ? number.code : [number.code, number.label].filter(Boolean).join(' · ');
      categories.set(key || '—', (categories.get(key || '—') || 0) + m.amount);
    }
    return { end: year.todate, current: total(regular.map(m => m.amount)), works: total(expenses.filter(m => closing.isWorks(data, m)).map(m => m.amount)),
      categories: [...categories].sort((a, b) => b[1] - a[1]) };
  });
}

// The external version never includes meeting text, equipment notes, named creditors or individual balances.
export async function buildingReport(container, condo, internal, { t, date, money }) {
  const scope = { condo: condo._id };
  const today = getToday();
  const [stats, buildings, plan, history, meetings, obligations] = await Promise.all([
    indicators(container, condo), container.get('condominium').getAllEstatesets(condo._id),
    container.get('worksplan').getPlan(condo, false), spending(container, condo),
    db.get('assemblies').find({ ...scope, state: { $in: ['published', 'closed'] }, date: { $exists: true } }, { sort: { date: -1 } }),
    container.get('obligation').read(condo)
  ]);
  const previous = meetings.find(m => m.state === 'closed');
  const next = meetings.filter(m => m.state === 'published' && m.date >= today).at(-1);
  const addresses = buildings.map(b => [b.address?.street, b.address?.postalcode, b.address?.city].filter(Boolean).join(' ')).filter(Boolean);
  const overview = [{ title: t('Patrimoine', 'Property'), lines: [...new Set(addresses)].slice(0, 5), rows: [
    [t('Bâtiments', 'Buildings'), buildings.filter(b => b.type !== 'parking').length],
    [t('Lots', 'Lots'), await db.get('estates').count(scope)],
    [t('Immatriculation', 'Registration'), condo.registration],
    [t('Dernière assemblée', 'Last meeting'), previous && date(getDay(previous.date))],
    [t('Prochaine assemblée annoncée', 'Next published meeting'), next && date(getDay(next.date))]
  ] }];
  const equipment = (obligations?.buildings || []).map(({ id, values: b }, index) => {
    const dpe = obligations.rows.find(r => r.kind === 'dpe' && r.building === id);
    const latest = dpe?.history.find(e => ['done', 'exclude', 'reset'].includes(e.action));
    const grade = dpe?.date && latest?.action === 'done' && latest.grade;
    const values = [b.built?.slice(0, 4), b.heating && (b.heating === 'yes' ? t('Chauffage collectif', 'Shared heating') : t('Chauffage individuel', 'Individual heating')),
      b.lifts != null && t('Ascenseurs', 'Lifts') + ' · ' + b.lifts, grade && t('DPE', 'EPC') + ' ' + grade].filter(Boolean);
    return [t('Bâtiment ', 'Building ') + (index + 1), values.join(' · ')];
  }).filter(([, value]) => value);
  if (equipment.length) overview.push({ title: t('Équipements renseignés', 'Recorded equipment'), rows: equipment.slice(0, 6) });
  const upcoming = plan.years.flatMap(year => year.works).filter(w => ['planned', 'voted'].includes(w.state));
  const voted = upcoming.filter(w => w.state === 'voted');
  overview.push({ title: t('Plan de travaux', 'Works plan'), rows: [
    [t('Plan adopté le', 'Plan adopted on'), plan.adoption.state === 'adopted' ? date(plan.adoption.date) : undefined],
    [t('Travaux votés à réaliser', 'Approved works outstanding'), voted.length],
    [t('Autres travaux programmés', 'Other planned works'), upcoming.length - voted.length],
    [t('Coûts renseignés, hors travaux terminés', 'Recorded costs, excluding completed works'), upcoming.some(w => w.cost != null) ? money(total(upcoming.map(w => w.cost || 0))) : undefined]
  ] });
  const financial = [{ title: t('Exercice en cours', 'Current period'), rows: [
    [t('Période', 'Period'), stats.from && date(stats.from) + ' – ' + date(stats.to)],
    [t('Budget voté', 'Approved budget'), money(stats.budget)],
    [t('Charges courantes comptabilisées', 'Recorded regular charges'), money(stats.spent)],
    [t('Fonds de travaux disponible', 'Available works fund'), money(plan.fund?.balance)],
    [t('Cotisation annuelle', 'Annual contribution'), money(plan.fund?.yearly)]
  ] }];
  financial.push({ title: t('Trois derniers exercices clôturés', 'Last three closed periods'),
    text: history.length ? t('Charges courantes / dépenses de travaux', 'Regular charges / works expenditure') : t('Aucun exercice clôturé.', 'No closed period.'),
    rows: history.map(h => [date(h.end), money(h.current) + ' / ' + money(h.works)]) });
  if (history[0]?.categories.length) financial.push({ title: t('Principaux comptes de charges courantes', 'Main regular expense accounts'),
    text: t('Exercice clos le ', 'Period ending ') + date(history[0].end), rows: history[0].categories.slice(0, 5).map(([code, value]) => [code, money(value)]) });
  const pages = [{ title: t('La copropriété', 'The condominium'), sections: overview },
    { title: t('Repères financiers', 'Financial overview'), sections: financial }];
  if (!internal) return pages;

  const [log, funding, mandates, sender] = await Promise.all([
    container.get('logbook').getAll(condo), container.get('funding').getAll(condo._id), governance(condo._id), container.get('mail').getSender(condo)
  ]);
  const manager = mandates.current.find(m => m.type === 'manager');
  overview[0].rows.push([t('Syndic', 'Manager'), manager?.name || sender.name], [t('Fin de mandat', 'Term ends'), date(manager?.end)]);
  financial[0].rows.push([t('Solde bancaire', 'Bank balance'), money(stats.cash)],
    [t('Impayés cumulés', 'Total arrears'), money(stats.arrears)],
    [t('Emprunts · échéances futures, intérêts inclus', 'Loans · future payments including interest'), money(total(funding.filter(f => f.type === 'loan').map(f => f.remaining)))]);
  const list = (title, items) => ({ title: title + ' · ' + (items.length > 5 ? '5 / ' : '') + items.length, lines: items.length ? items.slice(0, 5).map(s => s.length > 100 ? s.slice(0, 99) + '…' : s)
    : [t('Aucun élément renseigné.', 'No records.')] });
  const describe = row => [date(row.date), row.title, money(row.cost)].filter(Boolean).join(' · ');
  pages.push({ title: t('Travaux et entretien', 'Works and maintenance'), sections: [
    list(t('Derniers travaux réalisés', 'Recent completed works'), log.entries.filter(e => e.type === 'works').map(describe)),
    list(t('Travaux votés', 'Approved works'), voted.map(describe)),
    list(t('Autres travaux programmés', 'Other planned works'), upcoming.filter(w => w.state === 'planned').map(describe)),
    list(t('Contrats en cours', 'Current contracts'), log.contracts.map(c => [c.label, c.company, date(c.end)].filter(Boolean).join(' · ')))
  ] });
  const decisions = previous ? getResults(previous).items.filter(i => i.adopted).map(i => previous.agenda.find(a => same(a._id, i.agendaitem))?.label).filter(Boolean) : [];
  const reminders = (obligations?.rows || []).filter(r => ['late', 'soon', 'check'].includes(r.status) && !r.muted);
  pages.push({ title: t('Décisions et suivi', 'Decisions and follow-up'), subtitle: t('Jusqu’à cinq éléments par rubrique', 'Up to five entries per section'), sections: [
    list(t('Décisions adoptées à la dernière AG', 'Resolutions passed at the last meeting'), decisions),
    list(t('Derniers diagnostics', 'Latest assessments'), log.entries.filter(e => e.type === 'diagnostic').map(e => [e.title, date(e.date), e.until && t('Échéance ', 'Due ') + date(e.until)].filter(Boolean).join(' · '))),
    list(t('Obligations à suivre', 'Obligations to review'), reminders.sort((a, b) => (a.due || Infinity) - (b.due || Infinity)).map(r => [date(r.due), r.label].filter(Boolean).join(' · ')))
  ] });
  return pages;
}
