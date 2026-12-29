import { createHttp, refuse } from './http.js';

export function addressModule(id, name, website, domains, fr, en, evaluate) {
  const provider = { id, domains };
  const { request } = createHttp(provider);
  async function read(url) {
    const response = await request(url, { timeout: 12000, max: 8 * 1024 * 1024 });
    if (!response.ok) throw refuse(response.status);
    return response.json();
  }
  return {
    ...provider, name, website, description: { fr, en }, kind: 'locality', scope: 'address',
    data: ['position'], isDefault: () => false,
    evaluate: point => evaluate(point, read)
  };
}

export async function layers(read, path, { longitude, latitude }) {
  const geom = JSON.stringify({ type: 'Point', coordinates: [longitude, latitude] });
  const result = await read('https://apicarto.ign.fr/api/' + path + '?geom=' + encodeURIComponent(geom));
  return result.features.map(item => item.properties);
}
