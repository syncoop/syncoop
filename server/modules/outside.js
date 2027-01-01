import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { RuleError } from '../services/errors.js';
import { refuse } from './http.js';

const TIMEOUT = 60000;
const MAX_ANSWER = 1024 * 1024;

const toList = (...ranges) => {
  const list = new net.BlockList();
  ranges.forEach((range) => list.addSubnet(...range));
  return list;
};
const LOCAL = toList(['10.0.0.0', 8, 'ipv4'], ['172.16.0.0', 12, 'ipv4'], ['192.168.0.0', 16, 'ipv4'], ['100.64.0.0', 10, 'ipv4'], ['127.0.0.0', 8, 'ipv4'], ['::1', 128, 'ipv6'], ['fc00::', 7, 'ipv6']);
// Never, such as the address which gives the secrets of a machine to itself
const RESERVED = toList(
  ['0.0.0.0', 8, 'ipv4'], ['169.254.0.0', 16, 'ipv4'], ['192.0.0.0', 24, 'ipv4'], ['192.0.2.0', 24, 'ipv4'], ['198.18.0.0', 15, 'ipv4'], ['198.51.100.0', 24, 'ipv4'], ['203.0.113.0', 24, 'ipv4'], ['224.0.0.0', 3, 'ipv4'],
  ['2001::', 32, 'ipv6'], ['2001:db8::', 32, 'ipv6'], ['2002::', 16, 'ipv6']
);
const GLOBAL6 = toList(['2000::', 3, 'ipv6']);

export function getZone(address) {
  const type = 'ipv' + net.isIP(address);
  if (LOCAL.check(address, type)) {
    return 'local';
  }
  return RESERVED.check(address, type) || (type === 'ipv6' && !GLOBAL6.check(address, type)) ? 'reserved' : 'public';
}

/**
 * Request to an address typed by a user. It never reaches the network of this server, unless `local` is set by the administrator: the address is
 * checked when the connection opens, as a name can change. The other modules only talk to known services, with `createHttp`. Returns { status, headers, body }.
 */
export function requestOutside(url, { method = 'GET', headers = {}, body, local = false, timeout = TIMEOUT, binary = false } = {}) {
  const { protocol, hostname } = new URL(url);
  const secure = protocol === 'https:';
  const isAllowed = (address) => {
    const zone = getZone(address);
    return zone === 'local' ? local : zone === 'public' && secure;
  };
  const forbidden = () => new RuleError('address_forbidden', 'This address is not allowed.');
  const host = hostname.replace(/^\[|\]$/g, '');
  if (!['https:', 'http:'].includes(protocol) || (net.isIP(host) && !isAllowed(host))) {
    return Promise.reject(forbidden());
  }
  const lookup = (name, options, callback) => dns.lookup(name, { ...options, all: true }, (error, list) => {
    const [first] = list || [];
    if (error || !first || !list.every(({ address }) => isAllowed(address))) {
      return callback(error || forbidden());
    }
    return options.all ? callback(null, list) : callback(null, first.address, first.family);
  });
  return new Promise((resolve, reject) => {
    const fail = (error) => reject(error instanceof RuleError ? error : Object.assign(new RuleError('drive_unreachable', 'The server does not answer.'), { cause: error }));
    const request = (secure ? https : http).request(url, { method, headers: { ...headers, ...(body && { 'Content-Length': body.length }) }, lookup, signal: AbortSignal.timeout(timeout) }, (response) => {
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > (binary ? 8 * MAX_ANSWER : MAX_ANSWER)) {
          response.destroy(refuse('the answer is too large'));
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: binary ? Buffer.concat(chunks) : Buffer.concat(chunks).toString('utf8') }));
      response.on('error', fail);
    });
    request.on('error', fail);
    request.end(body);
  });
}
