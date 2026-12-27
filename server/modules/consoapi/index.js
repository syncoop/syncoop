import { RuleError } from '../../services/errors.js';
import { createHttp } from '../http.js';
import { getSettings } from '../settings.js';
import { takeTurn } from '../turns.js';

/**
 * Conso API, a free service for the individuals: https://conso.boris.sh. It has the contract with Enedis that only a company can sign. The holder of a
 * Linky meter agrees on the site of Enedis, then gets a personal token. It asks for one call a day by meter at most, and blocks the abusive servers.
 */
const service = { id: 'consoapi', domains: ['conso.boris.sh'] };
const { request } = createHttp(service);
const LIMITS = { gap: 1000, day: 500 };
const CHECKED_DAYS = 7;

const fail = (code, message, values = {}) => Object.assign(new RuleError(code, message), values);

/** Meters which the token allows, or an empty list. The service checks it: this only helps who fills the form. */
function readToken(token) {
  try {
    const { sub } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return [sub].flat().filter((item) => /^\d{14}$/.test(item));
  } catch {
    return [];
  }
}

/** Days from `from`, without `to`, with what was used in kWh. A day without value is not given. */
async function getUses({ token }, number, from, to) {
  await takeTurn(service.id, LIMITS);
  const response = await request('https://conso.boris.sh/api/consommation_quotidienne?' + new URLSearchParams({ pointId: number, dateDebut: from, dateFin: to }), {
    max: 2000000, headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, 'User-Agent': getSettings(service.id).agent || 'meter-readings-client' }
  });
  const { status } = response;
  const answer = await response.json().catch(() => undefined);
  if (status === 401) {
    throw fail('metering_token', 'The token does not allow this meter.');
  }
  if (status === 403) {
    throw fail('metering_blocked', 'The service blocked this server.', { whole: true });
  }
  if (status === 404) {
    throw fail('metering_nodata', 'Enedis has no data for this meter.');
  }
  const measure = answer?.grandeur?.find?.(({ grandeurMetier, grandeurPhysique }) => grandeurMetier === 'CONS' && grandeurPhysique === 'EA');
  if (!response.ok || !Array.isArray(measure?.points) || !['Wh', 'kWh'].includes(measure.unite)) {
    const reason = String(answer?.error?.error_description || answer?.message || (response.ok ? 'the answer cannot be read' : status)).slice(0, 300);
    throw fail('metering_refused', 'The service refused: ' + reason, { details: { reason }, whole: status === 429 || status >= 500 });
  }
  return measure.points.filter(({ v, d }) => v !== null && v !== '' && Number(v) >= 0 && /^\d{4}-\d{2}-\d{2}/.test(d)).map(({ v, d }) => ({ date: d.slice(0, 10), value: Number(v) / (measure.unite === 'Wh' ? 1000 : 1) }));
}

export default {
  ...service,
  kind: 'metering',
  personal: true,
  name: 'Conso API (Linky)',
  website: 'https://conso.boris.sh',
  data: ['meter'],
  types: ['electricity'],
  history: 1,
  settings: [{ key: 'agent', optional: true, max: 100, pattern: /^[\x20-\x7e]+$/ }],
  isDefault: () => false,
  /** The token is enough when it is only for one meter. */
  readNumber(value, token) {
    const allowed = readToken(token);
    const number = String(value ?? '').replace(/[\s.-]/g, '') || (allowed.length === 1 ? allowed[0] : '');
    return /^\d{14}$/.test(number) ? number : undefined;
  },
  async check(credentials, number, now = new Date()) {
    const getDay = (count) => new Date(now.getTime() - count * 86400000).toISOString().slice(0, 10);
    await getUses(credentials, number, getDay(CHECKED_DAYS), getDay(0));
  },
  getUses
};
