import { RuleError } from '../../services/errors.js';
import { createHttp } from '../http.js';
import { getSettings } from '../settings.js';
import { reportProblem } from '../state.js';
import { takeTurn } from '../turns.js';

/**
 * GRDF ADICT, the gas meters of France: https://sites.grdf.fr/web/portail-api-grdf-adict. The operator signs a free contract with GRDF, for a legal
 * entity only. With the "Tiers Direct" way used here, this server collects the consent of the holder, and GRDF tells them by email: a person confirms
 * within 3 days, a company has 2 days to refuse.
 */
const service = { id: 'grdf', domains: ['grdf.fr', 'grdf.net'] };
const { request } = createHttp(service);
const LIMITS = { gap: 1200, day: 5500 }; // The contract allows one call a second and 6,000 a day, up to 5,000 meters
const STATES = { active: 'active', 'a valider': 'waiting', 'a reverifier': 'waiting', refusee: 'refused', revoquee: 'refused', obsolete: 'ended' };
const PROOFS = { 'preuve en attente': 'asked', 'preuve verifiee ko': 'refused', 'preuve verifiee ok': 'accepted' };
const EXISTS = '1000000003';
const NO_DATA = '1000008';
const GONE = ['1000000001', '1000000013']; // Unknown, or already revoked

const simplify = (value) => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
const getDay = (value) => (/^\d{4}-\d{2}-\d{2}/.test(value ?? '') ? value.slice(0, 10) : undefined);
const fail = (code, reason, values = {}) => Object.assign(new RuleError(code, 'GRDF refused: ' + reason), { details: { reason: String(reason).slice(0, 300) }, ...values });

let token;

async function getToken({ client, secret, token: url }) {
  const key = [client, secret, url].join(' ');
  if (token?.key === key && token.until > Date.now()) {
    return token.value;
  }
  const response = await request(url, {
    method: 'POST', max: 100000, headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: client, client_secret: secret, scope: '/adict/v2' }).toString()
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) {
    throw fail('metering_refused', answer.error_description || answer.error || response.status, { whole: true });
  }
  token = { key, value: answer.access_token, until: Date.now() + (Number(answer.expires_in) || 3600) * 1000 - 60000 };
  return token.value;
}

/** One object, or one by line. */
function parse(text) {
  try {
    return [JSON.parse(text)].flat();
  } catch {
    return text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line));
  }
}

async function call(method, path, body = undefined, retry = true) {
  const settings = getSettings(service.id);
  const isForm = body instanceof FormData;
  const access = await getToken(settings).catch(async (error) => {
    if (error.whole) {
      await reportProblem(service.id, 'http_401');
    }
    throw error;
  });
  await takeTurn(service.id, LIMITS);
  const response = await request(settings.url.replace(/\/+$/, '') + path, {
    method, headers: { Authorization: 'Bearer ' + access, Accept: 'application/json, application/x-ndjson', ...(body && !isForm && { 'Content-Type': 'application/json' }) }, ...(body && { body: isForm ? body : JSON.stringify(body) })
  });
  const text = await response.text();
  let list;
  try {
    list = parse(text || '[]');
  } catch (error) {
    if (response.ok) {
      throw Object.assign(fail('metering_refused', 'the answer cannot be read'), { cause: error });
    }
    list = [];
  }
  if (response.status === 401 && retry) {
    token = undefined;
    return call(method, path, body, false);
  }
  if (!response.ok) {
    const { code_statut_traitement: code, message_retour_traitement: message } = list.find((item) => item.message_retour_traitement) || {};
    // After an error of the server, nobody knows what it did
    throw fail(method === 'PUT' && code === EXISTS ? 'metering_exists' : 'metering_refused', message || response.status, { reasoncode: code, whole: [401, 429].includes(response.status) || response.status >= 500, uncertain: response.status >= 500 });
  }
  return list;
}

const getUntil = (item) => [getDay(item.date_fin_autorisation), getDay(item.date_fin_droit_acces)].filter(Boolean).sort()[0];
const toAccess = (item) => ({
  reference: item.id_droit_acces, number: item.id_pce, state: STATES[simplify(item.etat_droit_acces)] || 'waiting', until: getUntil(item), proof: PROOFS[simplify(item.statut_controle_preuve)],
  reason: item.source_passage_a_refuse || item.source_revocation || item.source_passage_a_obsolete || undefined
});

/** The index at the start and at the end of each period become readings. A new meter starts again from its first index, `reset`. */
export function toReadings(list) {
  const readings = new Map();
  const periods = list.map(({ releve_debut: from, releve_fin: to, consommation: use }) => {
    const [start, end] = [from?.index_brut_debut, to?.index_brut_fin];
    return {
      from: getDay(start?.horodate_Index) || getDay(from?.date_releve) || getDay(use?.date_debut_consommation), to: getDay(end?.horodate_Index) || getDay(to?.date_releve) || getDay(use?.date_fin_consommation),
      first: start?.valeur_index, last: end?.valeur_index, unusable: [from, to].some((item) => ['annule', 'absence de donnees'].includes(simplify(item?.statut_releve))),
      changed: simplify(to?.libelle_raison_releve) === 'changement de compteur', estimated: simplify(to?.qualite_releve) === 'estimation'
    };
  }).filter(({ from, to, first, last, unusable }) => from && to && from < to && Number.isFinite(first) && Number.isFinite(last) && !unusable);
  let changed = false;
  for (const period of periods.sort((a, b) => a.to.localeCompare(b.to))) {
    const known = readings.get(period.from);
    if (!known) {
      readings.set(period.from, { date: period.from, value: period.first });
    } else if (period.first !== known.value) {
      // Either another meter, or the same one whose index was corrected
      Object.assign(known, changed || period.first < known.value ? { reset: period.first } : { value: period.first });
    }
    readings.set(period.to, { date: period.to, value: period.last, ...(period.estimated && { estimated: true }) });
    ({ changed } = period);
  }
  return [...readings.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export default {
  ...service,
  kind: 'metering',
  name: 'GRDF ADICT',
  company: 'GRDF',
  website: 'https://sites.grdf.fr/web/portail-api-grdf-adict',
  data: ['identity', 'email', 'meter'],
  types: ['gas'],
  history: 5, // Years
  settings: [
    { key: 'company', max: 200 }, { key: 'client' }, { key: 'secret', secret: true, boundTo: 'token' },
    { key: 'token', type: 'url', value: 'https://adict-connexion.grdf.fr/oauth2/aus5y2ta2uEHjCWIR417/v1/token' }, { key: 'url', type: 'url', value: 'https://api.grdf.fr/adict/v2' }
  ],
  isDefault: () => false,
  checkSettings: (settings) => getToken(settings),
  /** The number of the delivery point (PCE), or undefined when it is not valid. */
  readNumber(value) {
    const number = String(value ?? '').replace(/[\s.-]/g, '').toUpperCase();
    return /^(\d{14}|GI\d{6})$/.test(number) ? number : undefined;
  },
  async request({ number, holder, start, from, until }) {
    const [answer] = await call('PUT', '/pce/' + number + '/droit_acces', {
      role_tiers: 'AUTORISE_CONTRAT_FOURNITURE', raison_sociale: holder.company ? holder.name : '', nom_titulaire: holder.company ? '' : holder.name, code_postal: holder.postalcode, courriel_titulaire: holder.email,
      date_debut_droit_acces: start, date_fin_droit_acces: until, perim_donnees_conso_debut: from, perim_donnees_conso_fin: until,
      perim_donnees_contractuelles: 'Faux', perim_donnees_techniques: 'Faux', perim_donnees_informatives: 'Faux', perim_donnees_publiees: 'Vrai'
    });
    if (!answer?.id_droit_acces) {
      throw fail('metering_refused', answer?.message_retour_traitement || 'no identifier');
    }
    return toAccess(answer);
  },
  /** All of them with a single call. */
  getAccesses: async () => (await call('GET', '/droits_acces')).filter((item) => item.id_droit_acces).map(toAccess),
  async revoke(reference) {
    try {
      await call('PATCH', '/droit_acces/' + encodeURIComponent(reference), {});
    } catch (error) {
      if (!GONE.includes(error.reasoncode)) {
        throw error;
      }
    }
  },
  async getReadings(number, from, to) {
    const list = await call('GET', '/pce/' + number + '/donnees_consos_publiees?' + new URLSearchParams({ date_debut: from, date_fin: to }));
    const refusal = list.map((item) => item.statut_restitution || (item.message_retour_traitement && item)).find((item) => item && typeof item === 'object' && Object.keys(item).length > 0);
    if (refusal && !list.some((item) => item.consommation)) {
      const text = Object.values(refusal).map(String);
      if (text.includes(NO_DATA)) {
        return [];
      }
      throw fail('metering_refused', refusal.message || refusal.message_retour_traitement || text.join(' '));
    }
    return toReadings(list);
  },
  async sendProof(reference, content) {
    const body = new FormData();
    body.append('preuves', new Blob([content], { type: 'application/pdf' }), 'consentement.pdf');
    await call('PUT', '/droit_acces/' + encodeURIComponent(reference) + '/preuves', body);
  }
};
