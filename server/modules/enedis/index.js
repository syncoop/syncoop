import config from '../../config.js';
import { RuleError } from '../../services/errors.js';
import { createHttp } from '../http.js';
import { readDays, readPrm } from '../linky.js';
import { getSettings } from '../settings.js';
import { reportProblem } from '../state.js';
import { takeTurn } from '../turns.js';

/**
 * Enedis Data Connect, the Linky meters of the individuals, as it works since September 2026: https://datahub-enedis.fr/services-api/data-connect/. The operator
 * has a contract with Enedis. The holder agrees in their own account of Enedis, for one meter at a time, and can only end it there.
 */
const service = { id: 'enedis', domains: ['enedis.fr'] };
const { request } = createHttp(service);
const LIMITS = { gap: 250, hour: 950, day: 20000 }; // 5 calls a second and 1,000 an hour
const DURATION = 'P1094D'; // Less than three years. In days, as whole years were refused
const STATES = ['ACTIF', 'DEMANDE'];
const ATTEMPTS = 3; // The meter can be known a moment after the agreement
const REDIRECT = config.websiteRoot + '/meters/callback';

const getHosts = ({ sandbox }) => (sandbox ? { login: 'https://ext.hml.api.enedis.fr', data: 'https://gw.ext.prod-sandbox.api.enedis.fr' } : { login: 'https://mon-compte-particulier.enedis.fr', data: 'https://gw.ext.prod.api.enedis.fr' });
const fail = (code, reason, values = {}) => Object.assign(new RuleError(code, 'Enedis refused: ' + reason), { details: { reason: String(reason).slice(0, 300) }, ...values });

let token;

async function getToken(settings) {
  const { client, secret } = settings;
  const url = getHosts(settings).data + '/oauth2/v3/token';
  const key = [client, secret, url].join(' ');
  if (token?.key === key && token.until > Date.now()) {
    return token.value;
  }
  const response = await request(url, {
    method: 'POST', max: 100000, headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(client + ':' + secret).toString('base64') },
    body: new URLSearchParams({ grant_type: 'client_credentials' }).toString()
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) {
    throw fail('metering_refused', answer.error_description || answer.error || response.status, { whole: true, refused: response.status < 500 });
  }
  token = { key, value: answer.access_token, until: Date.now() + (Number(answer.expires_in) || 3600) * 1000 - 60000 };
  return token.value;
}

async function call(path, body = undefined, retry = true) {
  const settings = getSettings(service.id);
  const access = await getToken(settings).catch(async (error) => {
    if (error.refused) {
      await reportProblem(service.id, 'http_401');
    }
    throw error;
  });
  await takeTurn(service.id, LIMITS);
  const response = await request(getHosts(settings).data + path, {
    method: body ? 'POST' : 'GET', max: 2000000, headers: { Authorization: 'Bearer ' + access, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) })
  });
  const { status } = response;
  if (status === 401 && retry) {
    token = undefined;
    return call(path, body, false);
  }
  const text = await response.text();
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    answer = undefined;
  }
  if (!response.ok) {
    const { code, message, error, error_description: description } = [answer].flat()[0] || {};
    // Refused before it reaches the data: the application has no contract for it
    const isOperator = status === 401 || /\b9009\d\d\b/.test(text);
    if (isOperator) {
      await reportProblem(service.id, 'http_' + status);
    }
    throw fail('metering_refused', [code || error, message || description].filter(Boolean).join(' ') || status, { whole: isOperator || status === 429 || status >= 500 });
  }
  return answer;
}

/** The agreement as Enedis knows it now: { numbers, until }, without number once it is over. */
async function getAccess(reference) {
  const answer = await call('/subscribed_services/v1', { autorisationId: Number(reference), etatCode: STATES, serviceType: 'ACCES', comptage: false });
  const list = (Array.isArray(answer?.serviceSouscrit) ? answer.serviceSouscrit : []).filter(({ pointId, etatCode }) => readPrm(pointId) && STATES.includes(etatCode));
  return { numbers: [...new Set(list.map(({ pointId }) => readPrm(pointId)))], until: list.map(({ dateFin }) => dateFin).filter((date) => /^\d{4}-\d{2}-\d{2}/.test(date ?? '')).map((date) => date.slice(0, 10)).sort()[0] };
}

export default {
  ...service,
  kind: 'metering',
  name: 'Enedis Data Connect (Linky)',
  website: 'https://mon-compte-particulier.enedis.fr',
  data: ['meter'],
  types: ['electricity'],
  history: 1,
  settings: [{ key: 'client' }, { key: 'secret', secret: true, boundTo: 'client' }, { key: 'sandbox', type: 'checkbox' }],
  redirect: REDIRECT,
  isDefault: () => false,
  async checkSettings(settings) {
    token = undefined;
    await getToken(settings);
  },
  readNumber: readPrm,
  connect(state) {
    const settings = getSettings(service.id);
    return getHosts(settings).login + '/dataconnect/v2/oauth2/authorize?' + new URLSearchParams({ client_id: settings.client, state, duration: DURATION, response_type: 'code' });
  },
  async finish({ autorisation_id: id }) {
    const reference = String(id ?? '');
    if (!/^\d{1,15}$/.test(reference)) {
      throw fail('metering_state', 'no agreement');
    }
    for (let attempt = 1; ; attempt++) {
      const { numbers, until } = await getAccess(reference);
      if (numbers.length > 0) {
        return { reference, numbers, until };
      }
      if (attempt >= ATTEMPTS) {
        throw fail('metering_waiting', 'the meter is not known yet');
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  },
  getAccess,
  /** Without `to`. */
  async getUses(credentials, number, from, to) {
    const days = readDays(await call('/mesure_synchrone_auto/v2/consommation_quotidienne?' + new URLSearchParams({ pointId: number, dateDebut: from, dateFin: to })));
    if (!days) {
      throw fail('metering_refused', 'the answer cannot be read');
    }
    return days;
  }
};
