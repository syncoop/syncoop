import { getCountry, getName, toLines } from '../../services/mail/address.js';
import { createHttp, refuse } from '../http.js';

/** MySendingBox, registered letters on paper and electronic ones: https://docs.mysendingbox.fr */
const API = 'https://api.mysendingbox.fr';
// The files are on signed addresses of their storage
const service = { id: 'mysendingbox', domains: ['mysendingbox.fr', 'seeuletter.com', 'amazonaws.com'] };
const { request, download } = createHttp(service);
const LINE = 45;

async function call({ key }, method, path, body = undefined, headers = {}) {
  const response = await request(API + path, { method, headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'), ...headers }, ...(body && { body }) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw refuse(answer.error?.message || response.status);
  }
  return answer;
}

const getAddress = (person) => {
  const [line1, line2, line3] = toLines(person.address.street, LINE, 3);
  return {
    [person.company || !person.lastname ? 'company' : 'name']: toLines(getName(person) || person.name, LINE, 1)[0], address_line1: line1, ...(line2 && { address_line2: line2 }), ...(line3 && { address_line3: line3 }),
    address_postalcode: person.address.postalcode, address_city: person.address.city, address_country: getCountry(person.address.country)
  };
};

const EVENTS = {
  'letter.filing_proof': 'deposited', 'letter.sent': 'deposited', 'letter.waiting_to_be_withdrawn': 'presented', 'letter.distributed': 'received', 'letter.lost': 'undeliverable', 'letter.wrong_address': 'undeliverable',
  'letter.electronic.sent': 'presented', 'letter.electronic.accepted': 'received', 'letter.electronic.refused': 'refused', 'letter.electronic.negligence': 'unclaimed', 'letter.electronic.not_distributed': 'undeliverable'
};
const RETURNS = { mailRefusedByRecipient: 'refused', notClaimedAfterNotice: 'unclaimed', unknownRecipientAtAddress: 'undeliverable', accessOrAddressIssue: 'undeliverable' };
const PROOFS = { filing_proof: 'deposit', delivery_proof: 'reception', download_proof: 'reception', return_to_sender_proof: 'return', rejection_proof: 'refusal', negligence_proof: 'unclaimed', lost_proof: 'undeliverable' };

export function readLetter(letter) {
  const events = [];
  for (const { name, created_at: date } of letter.events || []) {
    const state = name === 'letter.returned_to_sender' ? RETURNS[letter.returnToSenderReason] || 'undeliverable' : EVENTS[name];
    if (state && date && !events.some((event) => event.state === state)) {
      events.push({ state, date: new Date(date) });
    }
  }
  const canceled = (letter.events || []).some(({ name }) => name === 'letter.canceled' || name === 'letter.electronic.canceled');
  return {
    events, proofs: Object.entries(PROOFS).filter(([key]) => letter[key]?.url).map(([key, type]) => ({ type, url: letter[key].url })),
    ...(letter.tracking_number && { number: String(letter.tracking_number) }), ...(Number.isFinite(letter.price?.total) && { price: letter.price.total }), ...(canceled && { canceled })
  };
}

export default {
  ...service,
  kind: 'letters',
  data: ['identity', 'email', 'address', 'letter'],
  name: 'MySendingBox',
  website: 'https://www.mysendingbox.fr',
  methods: ['registered', 'simple', 'electronic'],
  // Its electronic letters go through a qualified provider, but the documentation does not say that each one is qualified
  qualified: false,
  fields: [{ key: 'key', secret: true }],
  // The key itself is a test one or a real one
  isTest: ({ key }) => String(key).startsWith('test_'),
  async check(credentials) {
    await call(credentials, 'GET', '/letters?limit=1');
  },
  async send(credentials, { id, method, sender, recipient, subject, file, filename }) {
    const body = new FormData();
    const add = (values, prefix = '') => Object.entries(values).forEach(([key, value]) => body.append(prefix + key, String(value)));
    add({ description: subject, source_file_type: 'file', 'metadata.syncoop': id });
    body.append('source_file', new Blob([file], { type: 'application/pdf' }), filename);
    if (method === 'electronic') {
      add({ postage_type: 'lre', content: subject, content_type: 'text' });
      add({ email: recipient.email, reply_to: sender.email, ...(recipient.company ? { status: 'professional', company: recipient.company } : { status: 'individual', first_name: recipient.firstname, last_name: recipient.lastname }) }, 'to.');
    } else {
      add({ postage_type: method === 'registered' ? 'lrar' : 'prioritaire', color: 'bw', both_sides: true, address_placement: 'insert_blank_page' });
      add(getAddress(recipient), 'to.');
      add(getAddress(sender), 'from.');
    }
    // The same letter is never sent twice, even after an answer which was lost
    const letter = await call(credentials, 'POST', method === 'electronic' ? '/letters/electronic' : '/letters', body, { 'Idempotency-Key': id });
    return { reference: letter._id, ...readLetter(letter) };
  },
  getStatus: async (credentials, reference) => readLetter(await call(credentials, 'GET', '/letters/' + encodeURIComponent(reference))),
  getProof: (credentials, { url }) => download(url)
};
