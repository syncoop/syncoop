import kyero from './kyero.js';
import greenacres from './greenacres.js';
import gateway from './listingjson.js';
import { createHash } from 'node:crypto';
import { listingXml } from '../listingXml.js';

const generic = listingXml({
  id: 'listingexport', name: 'Diffusion externe des annonces', wholeUnits: false,
  localAccount: owner => ({ account: createHash('sha256').update(String(owner)).digest('hex').slice(0, 15) }),
  json: ({ syncoopRentals }) => ({ version: 1, listings: syncoopRentals.listing }),
  rental: item => item.transaction === 'rent',
  format(account, { key, title, rent, text, property }) {
    const { city, postalCode, province, type, area, rooms, furnished, fees, charges, payer, included, photo } = property;
    return {
      transaction: 'rent', account, reference: key, title, description: text,
      location: { country: 'FR', postalCode, city, ...(province && { province }) },
      property: { type, areaM2: area, rooms, furnished, ...(photo && { photo }), ...(property.photos?.length > 1 && { photos: property.photos }) },
      price: { currency: 'EUR', monthlyRentCents: rent, chargesCents: charges, included, feesCents: fees, payer }
    };
  },
  envelope(items) {
    // Derive these at export time so previously selected listings have the same fields.
    const listing = items.map(({ price, ...item }) => ({
      ...item,
      price: {
        ...price, monthlyRentExcludingChargesCents: price.monthlyRentCents - price.chargesCents,
        feesIncluded: price.included
      }
    }));
    return { syncoopRentals: { '@_version': '1', listing } };
  }
});

export default {
  ...generic,
  data: gateway.data,
  settings: gateway.settings,
  checkSettings: gateway.checkSettings,
  adapters: { generic, kyero, greenacres, listingjson: gateway }
};
