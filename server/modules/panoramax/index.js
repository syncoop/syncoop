import { getDirection } from '../../services/positions.js';
import { createHttp, refuse } from '../http.js';
import { cropAround } from './view.js';

const API = 'https://api.panoramax.xyz/api/search';
const LICENSES = { 'CC-BY-SA-4.0': 'CC BY-SA 4.0', 'etalab-2.0': 'Licence Ouverte 2.0' };
const JPEG = '\xff\xd8\xff';
const MAX_FILE = 15000000;
const isAround = ({ properties }) => properties['pers:interior_orientation']?.field_of_view === 360;
const getLink = ({ id }) => 'https://api.panoramax.xyz/#focus=pic&pic=' + encodeURIComponent(id);
// The search is common, the pictures are on the servers of its members
const service = { id: 'panoramax', domains: ['panoramax.xyz', 'panoramax.openstreetmap.fr', 'panoramax.ign.fr', 'panoramax-storage-public-fast.s3.gra.perf.cloud.ovh.net'] };
const { request, download } = createHttp(service);

/** Free pictures of the streets, shared by the towns, the IGN and volunteers. They can be kept, with their author and their licence. */
export default {
  ...service,
  kind: 'picture',
  name: 'Panoramax',
  website: 'https://panoramax.fr',
  data: ['position'],
  isDefault: ({ pictures }) => pictures.sources.includes(service.id),
  async find({ longitude, latitude }, seen = []) {
    const response = await request(API + '?' + new URLSearchParams({ place_position: longitude + ',' + latitude, place_distance: '3-40', place_fov_tolerance: 30, limit: 20 }), { timeout: 30000, max: 5000000 });
    if (!response.ok) {
      throw refuse(response.status);
    }
    const known = ((await response.json()).features || []).filter((item) => (
      LICENSES[item.properties.license] && item.assets?.sd?.href && !seen.includes(getLink(item)) && (!isAround(item) || Number.isFinite(item.properties['view:azimuth']))
    ));
    // A flat picture was framed by somebody. Then the most recent one
    const [found] = known.sort((a, b) => isAround(a) - isAround(b) || String(b.properties.datetime).localeCompare(String(a.properties.datetime)));
    if (!found) {
      return null;
    }
    const { properties, geometry, assets, providers = [] } = found;
    const file = await download(assets.sd.href, { start: JPEG, max: MAX_FILE });
    const author = providers.find(({ roles }) => roles?.includes('producer'))?.name;
    return {
      content: isAround(found) ? await cropAround(file, getDirection(geometry.coordinates, [longitude, latitude]) - properties['view:azimuth']) : file,
      credit: [author, 'Panoramax'].filter(Boolean).join(' / '), license: LICENSES[properties.license], link: getLink(found), taken: properties.datetime
    };
  }
};
