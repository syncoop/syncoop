import { XMLParser } from 'fast-xml-parser';
import { createDav } from '../modules/dav.js';
import { officeContext } from './office.js';
import { specialist } from './portfolio.js';
import { addressContacts, previewContacts } from './agency.js';
import { ensure } from './agencyRules.js';
import { subscribed } from './subscriptions.js';

const dav = createDav('carddav', 'calendar', 'address book');
const report = '<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><c:address-data/></d:prop><c:filter/></c:addressbook-query>';
const list = value => [value ?? []].flat();

export function readCards(xml) {
  ensure(!/<!DOCTYPE/i.test(xml));
  const root = new XMLParser({ removeNSPrefix: true, parseTagValue: false }).parse(xml).multistatus;
  ensure(root);
  return list(root.response).flatMap(row => list(row.propstat)).flatMap(prop => {
    const card = prop.prop?.['address-data'];
    if (typeof card !== 'string' || !/ 200\b/.test(prop.status)) return [];
    const lines = card.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const get = name => {
      const field = lines.find(line => line.split(/[:;]/, 1)[0].split('.').pop().toUpperCase() === name);
      return field?.slice(field.indexOf(':') + 1).replace(/\\([nN,;\\])/g, (_, c) => /[nN]/.test(c) ? ' ' : c) || '';
    };
    return [[get('FN'), get('EMAIL').replace(/^mailto:/i, ''), get('TEL').replace(/^tel:/i, '')]];
  });
}

export async function importBook(ctx, { condo, url, username, password }) {
  ensure(!specialist(ctx.profile) && ctx.write && ctx.entities.some(e => String(e._id) === condo) &&
    await ctx.container.get('module').getFirst('addressbook'));
  ensure([url, username, password].every(s => typeof s === 'string' && s.length && s.length <= 2048) &&
    URL.canParse(url) && new URL(url).protocol === 'https:' && !new URL(url).password);
  const credentials = { url, username, password };
  dav.checkAddress(credentials);
  const answer = await dav.call(credentials, 'REPORT', credentials.url + '/', {
    body: Buffer.from(report), headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }
  });
  if (answer.status !== 207) throw dav.fail(answer.status);
  return previewContacts(ctx, { condo }, readCards(answer.body.toString()));
}

function fold(line) {
  let result = '';
  let size = 0;
  for (const char of line) {
    const length = Buffer.byteLength(char);
    if (size + length > 75) {
      result += '\r\n ';
      size = 1;
    }
    result += char;
    size += length;
  }
  return result;
}

const escape = text => text.replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');

export async function addressBooks(container, user, requested, home, hash) {
  if (!user.book || (requested && requested !== String(user.book))) return [];
  const hoa = await container.get('hoa').getById(user.book);
  if (hoa?.profile !== 'professional' || (hoa.twofactor && !await container.get('user').isSecured(user)) ||
    !await subscribed(hoa._id, true)) return [];
  const ctx = await officeContext(container, hoa, user._id);
  if (!ctx.write || (specialist(ctx.profile) && !ctx.agent)) return [];
  const path = home + hoa._id + '/';
  const files = (await addressContacts(ctx)).map(contact => {
    const uid = hash(String(contact._id)).slice(0, 32);
    const item = { UID: uid, FN: contact.label, N: contact.label, EMAIL: contact.email, TEL: contact.phone };
    const content = ['BEGIN:VCARD', 'VERSION:3.0', 'UID:' + uid, 'FN:' + escape(item.FN), 'N:' + escape(item.N) + ';;;;',
      'EMAIL:' + escape(item.EMAIL), ...(item.TEL ? ['TEL:' + escape(item.TEL)] : []), 'END:VCARD', ''].map(fold).join('\r\n');
    return { path: path + uid + '.vcf', item, content, etag: '"' + hash(content) + '"' };
  }).sort((a, b) => a.path.localeCompare(b.path));
  return [{ path, name: hoa.name, files, tag: '"' + hash(hoa.name + files.map(f => f.etag).join('')) + '"' }];
}

export function selectCards(files, query) {
  const filter = query.children.find(c => c.name === 'filter');
  if (!filter?.children.length) return files;
  return files.filter(({ item }) => filter.children[filter.attributes.test === 'allof' ? 'every' : 'some'](prop => {
    const value = item[prop.attributes.name?.toUpperCase()]?.toLowerCase();
    if (!prop.children.length) return !!value;
    return prop.children.every(child => {
      if (child.name === 'is-not-defined') return !value;
      if (!value || child.name !== 'text-match') return false;
      const text = child.text.toLowerCase();
      const match = { equals: value === text, contains: value.includes(text), 'starts-with': value.startsWith(text), 'ends-with': value.endsWith(text) };
      return match[child.attributes['match-type'] || 'contains'] === (child.attributes['negate-condition'] !== 'yes');
    });
  }));
}
