import { createHttp, refuse } from './http.js';
import { InvalidRequestError } from '../services/errors.js';
import { cityKey } from './notairesinsee/area.js';

export function publicReader(provider) {
  const { request } = createHttp(provider);
  // Several visible cards often refer to the same town. Only cache public data.
  const responses = new Map();
  return function read(url) {
    const cached = responses.get(url);
    if (cached?.expires > Date.now()) return cached.promise;
    if (responses.size >= 128) responses.delete(responses.keys().next().value);
    const promise = download(url).catch(error => {
      if (responses.get(url)?.promise === promise) responses.delete(url);
      throw error;
    });
    responses.set(url, { promise, expires: Date.now() + 3600000 });
    return promise;
  };

  async function download(url) {
    const response = await request(url, { max: 1024 * 1024, timeout: 25000 });
    if (!response.ok) throw refuse(response.status);
    return response.json();
  }
}

export function towns(read, detailed = false) {
  return async postcode => {
    if (!/^\d{5}$/.test(postcode)) throw new InvalidRequestError('Invalid postal code.');
    const fields = detailed ? 'nom,code,population,departement,region,epci,surface' : 'nom,code,population';
    const rows = await read('https://geo.api.gouv.fr/communes?codePostal=' + postcode + '&fields=' + fields);
    return rows.map(({ code, nom, population, departement, region, epci, surface }) => ({
      code, name: nom, population,
      ...(detailed && { department: departement?.nom, region: region?.nom, epci: epci?.nom, area: surface / 100 })
    }));
  };
}

export function matchTown(list, city) {
  const matches = list.length === 1 ? list : list.filter(town => cityKey(town.name) === cityKey(city));
  return matches.length === 1 ? matches[0] : null;
}
