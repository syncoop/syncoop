import { createHttp, refuse } from '../http.js';

const API = 'https://data.geopf.fr/geocodage/search';
const MIN_SCORE = 0.6;
const service = { id: 'geoplateforme', domains: ['data.geopf.fr'] };
const { request } = createHttp(service);

/** Free search of the French national address base, without account. */
export default {
  ...service,
  kind: 'geocoder',
  name: 'IGN Géoplateforme',
  website: 'https://geoservices.ign.fr/documentation/services/services-geoplateforme/geocodage',
  data: ['place'],
  async find({ street, postalcode, city, country }, details = false) {
    if (country !== 'FR') {
      return null;
    }
    const response = await request(API + '?' + new URLSearchParams({ q: [street, postalcode, city].join(' ').slice(0, 200), limit: 1 }), { timeout: 20000, max: 1000000 });
    if (!response.ok) {
      throw refuse(response.status);
    }
    const [found] = (await response.json()).features || [];
    // The picture of another building is worse than none: a street or a town is not enough
    if (found?.properties.type !== 'housenumber' || found.properties.score < MIN_SCORE) {
      return null;
    }
    const [longitude, latitude] = found.geometry.coordinates;
    if (!details) return { longitude, latitude };
    const { id, postcode, score, label } = found.properties;
    return { longitude, latitude, ban: id, postcode, score, label };
  }
};
