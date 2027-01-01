import { XMLBuilder } from 'fast-xml-parser';
import { refuse } from './http.js';

const xml = new XMLBuilder({ format: true, ignoreAttributes: false });
function check({ account }) {
  if (typeof account !== 'string' || !/^[a-z0-9_-]{1,15}$/.test(account)) throw refuse('Invalid feed account');
}

export function listingXml({ id, name, website, format, envelope, wholeUnits = true, localAccount, json, rental }) {
  return {
    id, name, kind: 'listingfeed', data: [], domains: () => [], website, isDefault: () => false, isTest: () => false,
    fields: localAccount ? [] : [{ key: 'account' }], check, propertyDetails: true,
    localAccount, formats: json ? ['xml', 'json'] : ['xml'],
    destination: ({ account }) => account,
    publish(credentials, payload) {
      check(credentials);
      if (payload.transaction !== 'rent' || !Number.isSafeInteger(payload.rent) || payload.rent <= 0) throw refuse('Rental required');
      if (wholeUnits && (payload.rent % 100 || !Number.isInteger(payload.property.area))) throw refuse('Use whole euros and square metres');
      return { account: credentials.account, item: format(credentials.account, payload) };
    },
    withdraw: check,
    exportFeed(credentials, adverts, format = 'xml') {
      check(credentials);
      if ((!localAccount && !adverts.length) || adverts.some(a => a.account !== credentials.account || !rental(a.item))) throw refuse('Check selected listings and account');
      const feed = envelope(adverts.map(a => a.item));
      if (format === 'json' && json) return JSON.stringify(json(feed));
      if (format !== 'xml') throw refuse('Unsupported feed format');
      const body = xml.build(feed);
      if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(body)) throw refuse('Invalid XML character');
      return '<?xml version="1.0" encoding="utf-8"?>\n' + body;
    }
  };
}
