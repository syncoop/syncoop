import { createHttp } from '../http.js';

const API = 'https://data.geopf.fr/wms-r/wms';
const LINK = 'https://geoservices.ign.fr/bdortho';
const RADIUS = 6378137;
const WIDTH = 80; // Metres on the ground
const service = { id: 'ign', domains: ['data.geopf.fr'] };
const { download } = createHttp(service);

/** Aerial photo of the French mapping agency (BD ORTHO). Free, without account, under an open licence. */
export default {
  ...service,
  kind: 'picture',
  name: 'IGN - BD ORTHO',
  website: LINK,
  data: ['position'],
  isDefault: ({ pictures }) => pictures.sources.includes(service.id),
  async find({ longitude, latitude }, seen = []) {
    if (seen.includes(LINK)) {
      return null;
    }
    const angle = latitude * Math.PI / 180;
    const [x, y] = [RADIUS * longitude * Math.PI / 180, RADIUS * Math.log(Math.tan(Math.PI / 4 + angle / 2))];
    // This projection stretches the distances away from the equator
    const [dx, dy] = [WIDTH / 2, WIDTH * 3 / 8].map((size) => size / Math.cos(angle));
    const params = new URLSearchParams({
      SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetMap', LAYERS: 'ORTHOIMAGERY.ORTHOPHOTOS', STYLES: '', CRS: 'EPSG:3857', BBOX: [x - dx, y - dy, x + dx, y + dy].join(','), WIDTH: 800, HEIGHT: 600, FORMAT: 'image/jpeg'
    });
    const content = await download(API + '?' + params, { start: '\xff\xd8\xff', timeout: 30000, max: 5000000 });
    return { content, credit: 'IGN - BD ORTHO', license: 'Licence Ouverte 2.0', link: LINK };
  }
};
