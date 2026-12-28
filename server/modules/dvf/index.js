import { createHttp, refuse } from '../http.js';
import { InvalidRequestError } from '../../services/errors.js';

const domains = ['geo.api.gouv.fr', 'tabular-api.data.gouv.fr'];
const { request } = createHttp({ id: 'dvf', domains });
const resource = '03fba98d-885b-43c0-8986-d299cabc29da';

// Several visible cards often refer to the same town. Only cache public data.
const responses = new Map();
function read(url) {
  const cached = responses.get(url);
  if (cached?.expires > Date.now()) return cached.promise;
  if (responses.size >= 128) responses.delete(responses.keys().next().value);
  const promise = download(url).catch(error => {
    if (responses.get(url)?.promise === promise) responses.delete(url);
    throw error;
  });
  responses.set(url, { promise, expires: Date.now() + 3600000 });
  return promise;
}

async function download(url) {
  const response = await request(url, { max: 1024 * 1024, timeout: 25000 });
  if (!response.ok) throw refuse(response.status);
  return response.json();
}

export default {
  id: 'dvf', name: 'DVF · data.gouv.fr', kind: 'market', domains, data: ['place'],
  website: 'https://www.data.gouv.fr/datasets/statistiques-dvf',
  isDefault: () => false,
  description: {
    fr: 'Recherche de communes par code postal et statistiques de ventes par code INSEE. Le prix d’achat reste dans Syncoop.',
    en: 'Find towns by postal code and sale statistics by municipality code. The purchase price stays in Syncoop.'
  },
  async towns(postcode) {
    if (!/^\d{5}$/.test(postcode)) throw new InvalidRequestError('Invalid postal code.');
    const towns = await read('https://geo.api.gouv.fr/communes?codePostal=' + postcode + '&fields=nom,code,population');
    return towns.map(({ code, nom, population }) => ({ code, name: nom, population }));
  },
  async sales(code) {
    if (!/^(?:\d{2}|2[AB])\d{3}$/.test(code)) throw new InvalidRequestError('Invalid municipality code.');
    const { data } = await read('https://tabular-api.data.gouv.fr/api/resources/' + resource + '/data/?code_geo__exact=' + code + '&page_size=100');
    return data.filter(row => row.code_geo === code && row.echelle_geo === 'commune');
  }
};
