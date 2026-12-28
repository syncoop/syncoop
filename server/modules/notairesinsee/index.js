import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { cityKey } from './area.js';
import { createHttp } from '../http.js';
import { readSeries } from '../insee/index.js';

// Raw quarterly indices of existing homes, base 2015. Always request the same
// public series, irrespective of the location, price or date of the purchase.
const areas = JSON.parse(gunzipSync(readFileSync(new URL('./areas.json.gz', import.meta.url))));
const series = {
  paris: { flat: '010567012' },
  dep77: { flat: '010567014', house: '010567018', dwelling: '010567016' },
  dep78: { flat: '010567020', house: '010567024', dwelling: '010567022' },
  dep91: { flat: '010567026', house: '010567030', dwelling: '010567028' },
  dep92: { flat: '010567032', house: '010567036', dwelling: '010567034' },
  dep93: { flat: '010567038', house: '010567042', dwelling: '010567040' },
  dep94: { flat: '010567044', house: '010567048', dwelling: '010567046' },
  dep95: { flat: '010567050', house: '010567054', dwelling: '010567052' },
  inner: { flat: '010567092', house: '010567096', dwelling: '010567094' },
  outer: { flat: '010567080', house: '010567084', dwelling: '010567082' },
  idf: { flat: '010567076', house: '010567090', dwelling: '010567078' },
  lyon: { flat: '010567010' },
  marseille: { flat: '010567006' },
  lille: { house: '010567008' },
  rhone: { flat: '010567104', house: '010567108', dwelling: '010567106' },
  nord: { flat: '010567098', house: '010567102', dwelling: '010567100' },
  paca: { flat: '010567110', house: '010567114', dwelling: '010567112' },
  aura: { flat: '010567128', house: '010567132', dwelling: '010567130' },
  hauts: { flat: '010567122', house: '010567126', dwelling: '010567124' },
  centre: { flat: '010567070' },
  suburb: { flat: '010567066' },
  urban: { flat: '010567064' },
  small: { flat: '010567068' },
  province: { flat: '010567062', house: '010567074', dwelling: '010567072' }
};

function candidates(dept, city) {
  if (dept === '75') return ['paris', 'idf'];
  if (series['dep' + dept]) return ['dep' + dept, ['92', '93', '94'].includes(dept) ? 'inner' : 'outer', 'idf'];
  const regions = [];
  if (['01', '07', '26', '38', '42', '69', '73', '74'].includes(dept)) regions.push('rhone', 'aura');
  if (['03', '15', '43', '63'].includes(dept)) regions.push('aura');
  if (['59', '62'].includes(dept)) regions.push('nord', 'hauts');
  if (['02', '60', '80'].includes(dept)) regions.push('hauts');
  if (['04', '05', '06', '13', '83', '84'].includes(dept)) regions.push('paca');
  const area = areas[dept + cityKey(city)]?.split('/') || [];
  const profile = area.pop();
  if (profile) regions.push(profile);
  if (profile === 'centre' || profile === 'suburb') regions.push('urban');
  return [...area, ...regions, 'province'];
}

const identifiers = Object.fromEntries(Object.values(series).flatMap(group => Object.values(group).map(id => [id, id])));
const provider = { id: 'notairesinsee', domains: ['bdm.insee.fr'] };
const { request } = createHttp(provider);
let cached;
let expires = 0;

async function download() {
  const url = 'https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/' + Object.keys(identifiers).join('+') + '?lastNObservations=160';
  const response = await request(url, { headers: { accept: 'application/xml' }, timeout: 10000, max: 2000000 });
  if (!response.ok) throw new Error('INSEE HTTP ' + response.status);
  const data = readSeries(await response.text(), identifiers);
  if (!data.length) throw new Error('Missing INSEE indices.');
  return data;
}

function indices() {
  if (!cached || Date.now() >= expires) {
    expires = Date.now() + 86400000;
    cached = download().catch(error => {
      cached = undefined;
      throw error;
    });
  }
  return cached;
}

export async function evaluate({ address, history, type }, load = indices) {
  if (!Object.hasOwn(series.province, type)) return { reason: 'housingOnly' };
  const postcode = address?.postalcode?.trim();
  if (address?.country !== 'FR' || !/^(?:0[1-9]|[1-8]\d|9[0-5])\d{3}$/.test(postcode)) return { reason: 'mainland' };
  const purchase = history[0];
  if (!purchase) return { reason: 'noPurchase' };
  const data = await load();
  const date = new Date(purchase.date);
  const from = date.getUTCFullYear() + '-T' + (1 + Math.floor(date.getUTCMonth() / 3));
  let missing;
  for (const region of candidates(postcode.slice(0, 2), address.city)) {
    const id = series[region][type];
    if (!id) continue;
    const values = data.find(item => item.type === id)?.values;
    const to = Object.keys(values || {}).sort().at(-1);
    if (!to) continue;
    const source = { id, region, from, to };
    if (from >= to || !values[from]) {
      missing ??= { ...source, reason: 'quarter' };
      continue;
    }
    const ratio = values[to] / values[from];
    return { ...source, percent: Math.round(1000 * (ratio - 1)) / 10, estimate: Math.round(purchase.price * ratio) };
  }
  return missing || { reason: 'unavailable' };
}

export default {
  ...provider, kind: 'market', method: 'index', name: 'Notaires-INSEE', data: [],
  website: 'https://www.insee.fr/fr/plan-du-site/famille-bdm/105071770',
  description: { fr: 'Évolution trimestrielle du prix des logements anciens en métropole.', en: 'Quarterly price trends for existing homes in metropolitan France.' },
  evaluate: context => evaluate(context)
};
