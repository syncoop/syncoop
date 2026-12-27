import { PDFDocument } from '@cantoo/pdf-lib';
import { RuleError } from '../../services/errors.js';
import { createHttp, refuse } from '../http.js';

/** Docage, French electronic signature paid by use: https://app.docage.com/documentation/api/commencer.md */
const API = 'https://api.docage.com';
const service = { id: 'docage', domains: ['docage.com'] };
const { request, download } = createHttp(service);

const LANGUAGES = { en: 0, fr: 1 };
const PRODUCTION = 2;
const DRAFT = 0;
const DONE = 3;
const STATES = { [DONE]: 'signed', 4: 'refused', 5: 'expired', 6: 'canceled' };
const SIGNERS = { 5: 'signed', 6: 'refused' };
const EMAIL_CODE = 1;

const getHeaders = ({ username, key }) => ({ Authorization: 'Basic ' + Buffer.from(username + ':' + key).toString('base64') });
const path = (action, reference) => '/Transactions/' + action + encodeURIComponent(reference);

/** The errors are a text, or an object with the reasons of each field. */
async function call(credentials, method, address, body = undefined) {
  const response = await request(API + address, { method, headers: { ...getHeaders(credentials), Accept: 'application/json' }, ...(body && { body }) });
  const text = await response.text();
  let answer = text;
  try {
    answer = JSON.parse(text);
  } catch {
    // Not always JSON
  }
  if (!response.ok) {
    const reasons = Object.values(answer?.errors || {}).flat().join(' ');
    throw refuse((typeof answer === 'string' ? answer : reasons || answer?.title) || response.status);
  }
  return answer;
}

/** An unknown record is answered as an empty one. */
async function get(credentials, reference) {
  const transaction = await call(credentials, 'GET', path('', reference));
  if (!transaction?.Id) {
    throw refuse('unknown request');
  }
  return transaction;
}

export default {
  ...service,
  kind: 'signature',
  data: ['identity', 'email', 'document'],
  name: 'Docage',
  website: 'https://www.docage.com',
  fields: [{ key: 'username' }, { key: 'key', secret: true }],
  /** An account which is not paid yet only makes tests. */
  async check(credentials) {
    const organizations = await call(credentials, 'GET', '/Organizations');
    const states = Array.isArray(organizations) ? organizations.map(({ OrganizationStatus: state }) => state) : [];
    return states.length > 0 && states.every((state) => state !== PRODUCTION) ? { test: true } : undefined;
  },
  async send(credentials, { id, name, file, filename, deadline, language, signers }) {
    // An address is a contact of the account: the second person would replace the name of the first one
    if (new Set(signers.map(({ email }) => email.toLowerCase())).size < signers.length) {
      throw new RuleError('signature_same_email', 'Each person needs their own email address.');
    }
    const document = await PDFDocument.load(file, { updateMetadata: false });
    const lang = LANGUAGES[language] ?? LANGUAGES.en;
    const body = new FormData();
    body.append('Transaction', JSON.stringify({
      Name: name.slice(0, 255), ExternalId: id, Language: lang, EndDate: deadline + 'T21:59:59Z', IsTest: !!credentials.test,
      TransactionFiles: [{ FriendlyName: 'Document', Name: name.slice(0, 255), Type: 0 }],
      TransactionMembers: signers.map(({ firstname, lastname }, index) => ({ FriendlyName: 'Signer' + index, FirstName: firstname, LastName: lastname, MemberRole: 0, SignMode: EMAIL_CODE, Language: lang }))
    }));
    signers.forEach(({ firstname, lastname, email, place }, index) => {
      body.append('Signer' + index, JSON.stringify({ FirstName: firstname, LastName: lastname, Email: email, Language: lang }));
      // From the bottom left corner
      const bottom = document.getPage(place.page - 1).getHeight() - place.y - place.height;
      body.append('Signer' + index + ',Document', JSON.stringify({ Pages: String(place.page), Coordinates: [place.x, bottom, place.width, place.height].map(Math.round).join(',') }));
    });
    body.append('Document', new Blob([file], { type: 'application/pdf' }), filename);
    const { Id: reference, ParentOrganizationId: organization } = await call(credentials, 'POST', '/Transactions/CreateFullTransaction?launchTransaction=false', body);
    try {
      // The service would turn it into a test without a word, and the people would believe that they signed
      if (!credentials.test) {
        const account = organization && await call(credentials, 'GET', '/Organizations/' + encodeURIComponent(organization));
        if (account?.OrganizationStatus !== PRODUCTION) {
          throw new RuleError('signature_demo', 'The account only makes tests.');
        }
      }
      await call(credentials, 'POST', path('LaunchTransaction/', reference));
    } catch (error) {
      await this.cancel(credentials, reference).catch(() => undefined);
      throw error;
    }
    return { reference };
  },
  async getStatus(credentials, reference) {
    const { GlobalStatus: state, TransactionMembers: members } = await get(credentials, reference);
    return {
      state: STATES[state] || 'waiting',
      signers: (members || []).map(({ Email: email, SignatureStatus: status, RefusalReason: reason }) => ({ email, state: SIGNERS[status] || 'waiting', ...(status === 6 && reason && { reason }) }))
    };
  },
  async getFile(credentials, reference) {
    const { TransactionFiles: files } = await get(credentials, reference);
    const signed = files?.find(({ IsSignedVersion: isSigned }) => isSigned);
    if (!signed) {
      throw refuse('the signed document is not ready');
    }
    return download(API + '/TransactionFiles/Download/' + encodeURIComponent(signed.Id) + '?format=pdf', { headers: getHeaders(credentials) });
  },
  /** Made a little after the last signature, within an hour. */
  getProof: (credentials, reference) => download(API + path('DownloadProofFile/', reference) + '/PDF', { headers: getHeaders(credentials) }).catch((error) => {
    throw Object.assign(error, { later: true });
  }),
  async cancel(credentials, reference) {
    const { GlobalStatus: state } = await get(credentials, reference);
    if (state === DRAFT) {
      await call(credentials, 'DELETE', path('', reference));
    } else if (!STATES[state]) {
      // The service would also cancel a finished one
      await call(credentials, 'PUT', path('Abort/', reference));
    }
  }
};
