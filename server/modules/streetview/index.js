import { getDirection } from '../../services/positions.js';
import { createHttp, refuse } from '../http.js';
import { getSettings } from '../settings.js';

const API = 'https://maps.googleapis.com/maps/api/streetview';
const service = { id: 'streetview', domains: ['maps.googleapis.com'], operator: true };
const { request, download } = createHttp(service);
const getParams = (values, { key } = getSettings(service.id)) => '?' + new URLSearchParams({ ...values, key });

/** Google Street View, with the key of the operator, who pays each view. Its rules forbid to keep a picture: only its identifier is. */
export default {
  ...service,
  kind: 'picture',
  name: 'Google Street View',
  company: 'Google',
  website: 'https://www.google.com/maps',
  data: ['position'],
  settings: [{ key: 'key', secret: true }, { key: 'limit', type: 'number', value: 1000 }],
  isDefault: ({ pictures }) => pictures.sources.includes(service.id),
  fromServer: ({ pictures: { key, limit } }) => ({ key, limit }),
  /** A search is free, with any place. */
  async checkSettings(settings) {
    const response = await request(API + '/metadata' + getParams({ location: '48.8584,2.2945' }, settings), { timeout: 20000, max: 100000 });
    const { status, error_message: message } = await response.json().catch(() => ({ status: response.status }));
    if (!['OK', 'ZERO_RESULTS'].includes(status)) {
      throw refuse(message || status);
    }
  },
  /** This search is free. */
  async find({ longitude, latitude }, seen = []) {
    const response = await request(API + '/metadata' + getParams({ location: latitude + ',' + longitude, radius: 40, source: 'outdoor' }), { timeout: 20000, max: 100000 });
    const { status, pano_id: pano, copyright, location } = response.ok ? await response.json() : { status: response.status };
    if (status === 'ZERO_RESULTS' || status === 'NOT_FOUND') {
      return null;
    }
    if (status !== 'OK' || !pano) {
      throw refuse(status);
    }
    const link = 'https://www.google.com/maps/@?' + new URLSearchParams({ api: 1, map_action: 'pano', pano });
    if (seen.includes(link)) {
      return null;
    }
    // Turned towards the building
    const heading = location ? Math.round(getDirection([location.lng, location.lat], [longitude, latitude])) : 0;
    return { reference: pano + '@' + heading, credit: 'Google Maps' + (copyright ? ' - ' + copyright : ''), link };
  },
  /** Each call is charged. */
  show(reference) {
    const [pano, heading] = reference.split('@');
    return download(API + getParams({ size: '640x480', pano, heading, fov: 85, pitch: 10, return_error_code: true }), { start: '\xff\xd8\xff', timeout: 20000, max: 5000000 });
  }
};
