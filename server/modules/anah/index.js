import http from 'node:http';
import https from 'node:https';
import { createPrivateKey, X509Certificate } from 'node:crypto';
import config from '../../config.js';
import { RuleError } from '../../services/errors.js';
import { reportProblem, reportSuccess } from '../state.js';

/**
 * Web services of the French register of the condominiums, version 3, for the syndics:
 * https://www.registre-coproprietes.gouv.fr/aide/documentation-web-services
 * They recognise the declarant with a client certificate that they bought, or with a code in the test environment.
 */
const TIMEOUT = 60000;
const MAX_BYTES = 40 * 1024 * 1024;
const DOWNLOAD = { production: '/coproprietes/telechargement/', test: '/telechargement/' };

const refuse = (reason) => Object.assign(new RuleError('register_refused', 'The register refused: ' + reason), { details: { reason: String(reason).slice(0, 500) } });

/** The certificate, its chain and its private key are in the same text. */
export function readCertificate(pem) {
  const certificates = String(pem).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
  const [key] = String(pem).match(/-----BEGIN ([A-Z ]*)PRIVATE KEY-----[\s\S]+?-----END \1PRIVATE KEY-----/) || [];
  try {
    const privateKey = createPrivateKey(key);
    const list = certificates.map((text) => ({ text, certificate: new X509Certificate(text) }));
    const own = list.find(({ certificate }) => certificate.checkPrivateKey(privateKey));
    return { key, cert: [own, ...list.filter((item) => item !== own)].map(({ text }) => text).join('\n'), validto: new Date(own.certificate.validTo) };
  } catch {
    throw new RuleError('register_certificate', 'The certificate and its private key, without password, are required.');
  }
}

/** The usual `fetch` cannot give a client certificate. */
function send(address, { headers, ...options }, body) {
  const { request } = address.startsWith('http:') ? http : https;
  return new Promise((resolve, reject) => {
    const content = Buffer.from(JSON.stringify(body), 'utf8');
    const req = request(address, {
      method: 'PUT', signal: AbortSignal.timeout(TIMEOUT), headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json', 'Content-Length': content.length, ...headers }, ...options
    }, (res) => {
      const parts = [];
      let size = 0;
      res.on('data', (part) => {
        size += part.length;
        if (size > MAX_BYTES) {
          req.destroy(new Error('The answer is too large.'));
        }
        parts.push(part);
      });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/, '') }));
    });
    req.on('error', reject);
    req.end(content);
  });
}

async function call({ test, code, pem, declarant, email }, path, values) {
  const options = {};
  if (test) {
    options.headers = { SSL_CLIENT_S_DN: code, SSL_CLIENT_I_DN: 'RNC_FORM_CERTIF' };
  } else {
    const { key, cert, validto } = readCertificate(pem);
    if (validto < new Date()) {
      throw new RuleError('register_expired', 'The certificate is expired.');
    }
    Object.assign(options, { key, cert });
  }
  const { status, text } = await send(config.registerServices[test ? 'test' : 'production'] + path, options, { numTeledeclarant: declarant, adresseEmailUtilisateur: email, ...values }).catch(async (error) => {
    await reportProblem('anah', 'unreachable');
    // Nobody knows whether it was received
    throw Object.assign(new RuleError('register_unreachable', 'The register does not answer.'), { cause: error });
  });
  await (status >= 500 ? reportProblem('anah', 'http_' + status) : reportSuccess('anah'));
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    throw refuse('HTTP ' + status);
  }
  const { codeErreur: number, messageErreur: message } = answer || {};
  if (status >= 300 || (number && String(number) !== '0')) {
    throw refuse([message || 'HTTP ' + status, number && '(' + number + ')'].filter(Boolean).join(' '));
  }
  return answer;
}

/** Everything the register knows about a condominium. */
const download = (credentials, number) => call(credentials, DOWNLOAD[credentials.test ? 'test' : 'production'], { numImmatriculationCopropriete: number, importerDonnees: true });

/** Returns the certificate of the update and the summary sheet, as PDF files. */
async function update(credentials, values) {
  const answer = await call(credentials, '/coproprietes/', values);
  // Given as a text, or with the name of the file
  const read = (value) => {
    const text = value && typeof value === 'object' ? Object.entries(value).find(([key]) => /^pdf/i.test(key))?.[1] : value;
    const content = Buffer.from(String(text ?? ''), 'base64');
    return content.subarray(0, 5).toString('latin1') === '%PDF-' ? content : undefined;
  };
  return { attestation: read(answer.attestation), sheet: read(answer.ficheSynthetique) };
}

/* ---- What was downloaded, as it has to be sent back ---- */

// Given by the register, but not accepted by it
const READONLY = ['adresseNonStructuree', 'latitude', 'longitude', 'idCopropriete', 'id', 'chauffageCollectifUrbain', 'justifMandat'];
const BOOLEANS = ['residenceService', 'syndicatCooperatif', 'syndicatPrincipal', 'systemeChauffageEcsIdentiques', 'dpeCollectif', 'diagnosticStructure', 'rechargeVehicules', 'ppt', 'pptInscritAG'];

function clean(value, key) {
  if (Array.isArray(value)) {
    const list = value.map((item) => clean(item)).filter((item) => item !== undefined);
    return list.length > 0 ? list : undefined;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([name]) => !READONLY.includes(name)).map(([name, item]) => [name, clean(item, name)]).filter(([, item]) => item !== undefined);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  if (BOOLEANS.includes(key)) {
    return { true: true, oui: true, false: false, non: false }[String(value).toLowerCase()];
  }
  return value === null || value === '' ? undefined : value;
}

function toUpdate({ identification, procedures, donneesTechniques }) {
  const technical = clean(donneesTechniques) || {};
  // The register gives the ventilation with other names
  if (technical.ventilation) {
    const { ventilation, typeVentilation } = technical;
    delete technical.ventilation;
    Object.assign(technical, { typeVentilation: ventilation, ...(typeVentilation && { systemeVentilation: typeVentilation }) });
  }
  if (Array.isArray(technical.energieUtilisee) && technical.energieUtilisee.length === 1) {
    [technical.energieUtilisee] = technical.energieUtilisee;
  }
  delete technical[technical.ppt ? 'pptInscritAG' : 'pptDate'];
  return { identification: clean(identification) || {}, procedures: clean(procedures) || {}, donneesTechniques: technical };
}

export default {
  id: 'anah',
  kind: 'register',
  domains: ['registre-coproprietes-secure.gouv.fr', 'for-rnc.anah.fr'],
  data: ['condominium'],
  name: 'Registre national des copropriétés',
  website: 'https://www.registre-coproprietes.gouv.fr/aide/documentation-web-services',
  fields: [{ key: 'declarant' }, { key: 'email' }, { key: 'pem', secret: true, optional: true, max: 30000 }, { key: 'code', secret: true, optional: true }],
  checkFields({ test, code, pem }) {
    if (test && !code) {
      throw new RuleError('register_code', 'The code of the test environment is required.');
    }
    if (!test && readCertificate(pem).validto < new Date()) {
      throw new RuleError('register_expired', 'The certificate is expired.');
    }
  },
  /** Only possible once the number of a condominium is known. */
  async check(credentials, number) {
    if (number) {
      await download(credentials, number);
    }
  },
  readCertificate,
  download,
  toUpdate,
  update
};
