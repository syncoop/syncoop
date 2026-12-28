import { createHttp } from '../http.js';

const SERIES = {
  '001515333': 'IRL', // France
  '010760507': 'IRL', // Corsica
  '010760509': 'IRL', // Overseas
  '001532540': 'ILC',
  '001617112': 'ILAT'
};
const URL = 'https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/' + Object.keys(SERIES).join('+') + '?lastNObservations=48';
const service = { id: 'insee', domains: ['insee.fr'] };
const { request } = createHttp(service);

const getAttribute = (tag, name) => tag.match(new RegExp('\\b' + name + '="([^"]*)"'))?.[1];

/** One entry by series, with its values by quarter as written in the leases, such as 2025-T3. */
export function readSeries(xml, identifiers = SERIES) {
  const series = [];
  for (const [tag] of xml.matchAll(/<(?:Series|Obs)\b[^>]*>/g)) {
    if (tag.startsWith('<Series')) {
      const id = getAttribute(tag, 'IDBANK');
      const region = { '010760507': 'corsica', '010760509': 'overseas' }[id];
      series.push({ type: identifiers[id], ...(region && { region }), values: {} });
    } else {
      const quarter = getAttribute(tag, 'TIME_PERIOD')?.replace(/^(\d{4})-Q([1-4])$/, '$1-T$2');
      const value = Number(getAttribute(tag, 'OBS_VALUE'));
      if (/^\d{4}-T[1-4]$/.test(quarter) && value > 0) {
        series.at(-1).values[quarter] = value;
      }
    }
  }
  return series.filter(({ type }) => type);
}

/** Public values of the indexes of the rents. It needs no account. */
export default {
  ...service,
  kind: 'rentindexes',
  name: 'Insee',
  website: 'https://www.insee.fr',
  data: [],
  isDefault: ({ rentIndexes }) => rentIndexes,
  async fetchIndexes() {
    const response = await request(URL, { headers: { accept: 'application/xml' }, timeout: 10000, max: 2000000 });
    if (!response.ok) {
      throw new Error('The indexes answered ' + response.status);
    }
    return readSeries(await response.text());
  }
};
