import { createHttp } from '../http.js';

const SOURCE = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F783';
const service = { id: 'servicepublic', domains: ['service-public.gouv.fr'] };
const { request } = createHttp(service);

/** Public page with the legal interest rates. */
export default {
  ...service,
  kind: 'legalrates',
  name: 'Service-Public',
  website: SOURCE,
  data: [],
  isDefault: ({ legalRatesSearch }) => legalRatesSearch,
  async fetchPage() {
    // Nothing is sent, and the page can move
    const response = await request(SOURCE, { headers: { accept: 'text/html' }, redirect: 'follow', timeout: 30000, max: 5000000 });
    if (!response.ok) {
      throw new Error('The page answered ' + response.status);
    }
    return response.text();
  }
};
