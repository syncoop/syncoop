import { lookup as resolve } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';

const TIMEOUT = 5000;
const MAX_BYTES = 20 * 1024;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// Everything which is not on the public internet: this server must not be used to reach its own network
const privates = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]
]) {
  privates.addSubnet(address, prefix, 'ipv4');
}
const publics = new BlockList();
publics.addSubnet('2000::', 3, 'ipv6');
// Addresses which contain an IPv4 one, or are only for the documentation
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]]) {
  privates.addSubnet(address, prefix, 'ipv6');
}

export function isPublicAddress(address) {
  const version = isIP(address);
  return version === 4 ? !privates.check(address, 'ipv4') : version === 6 && publics.check(address, 'ipv6') && !privates.check(address, 'ipv6');
}

/** The address is checked when it is used: a second resolution could give another one. */
function lookupPublic(hostname, options, callback) {
  resolve(hostname, { ...options, all: true }, (error, addresses) => {
    if (error || addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
      return callback(error || new Error('The address is not public.'));
    }
    return options.all ? callback(null, addresses) : callback(null, addresses[0].address, addresses[0].family);
  });
}

export function isLocal(url) {
  return LOCAL_HOSTS.includes(new URL(url).hostname);
}

/** An application on the computer of the user, or a website with HTTPS. */
export function isRedirect(value) {
  if (typeof value !== 'string' || value.length > 2000 || !URL.canParse(value)) {
    return false;
  }
  const { protocol, hash, username, password } = new URL(value);
  return !value.includes('#') && !hash && !username && !password && (protocol === 'https:' || (protocol === 'http:' && isLocal(value)));
}

/** Exactly one of the known addresses. Only the port can change on the computer of the user (RFC 8252). */
export function isSameRedirect(known, value) {
  if (known === value) {
    return true;
  }
  if (!isRedirect(known) || !isRedirect(value) || !known.startsWith('http:') || !value.startsWith('http:')) {
    return false;
  }
  const [a, b] = [known, value].map((item) => new URL(item));
  return a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
}

/** Name and redirections of an application, from what it says. */
export function readClient(client, values) {
  const redirects = values?.redirect_uris;
  if (!Array.isArray(redirects) || redirects.length === 0 || redirects.length > 20 || !redirects.every(isRedirect)) {
    return undefined;
  }
  // Without the characters which are not visible, or change the direction of the text
  const name = typeof values.client_name === 'string' ? values.client_name.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').trim().slice(0, 100) : '';
  return { client, name: name || new URL(redirects[0]).hostname, redirects };
}

/** An identifier which is the address of the description of the application. */
export function isMetadataUrl(value) {
  if (typeof value !== 'string' || value.length > 500 || !value.startsWith('https://') || !URL.canParse(value)) {
    return false;
  }
  const { href, hostname, pathname, port, username, password } = new URL(value);
  return href === value && !value.includes('#') && pathname !== '/' && !port && !username && !password && !isIP(hostname.replace(/^\[|\]$/g, ''));
}

/** Read the description of an application (OAuth Client ID Metadata Document). Undefined when it is not valid. */
export function fetchClient(url) {
  return new Promise((done) => {
    const fail = () => done(undefined);
    // Without connection kept open, and without following a redirection
    const call = request(url, { agent: false, lookup: lookupPublic, signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: 'application/json', 'User-Agent': 'OAuth client metadata' } }, (response) => {
      if (response.statusCode !== 200 || !/\bjson\b/.test(response.headers['content-type'])) {
        response.destroy();
        return fail();
      }
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        chunks.push(chunk);
        if (size > MAX_BYTES) {
          response.destroy();
          fail();
        }
      });
      response.on('error', fail);
      response.on('end', () => {
        try {
          const values = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          done(values.client_id === url ? readClient(url, values) : undefined);
        } catch {
          fail();
        }
      });
    });
    call.on('error', fail);
    call.end();
  });
}
