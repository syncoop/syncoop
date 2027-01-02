import { listingXml } from '../listingXml.js';
import { refuse } from '../http.js';

export default listingXml({
  id: 'greenacres', name: 'Green-Acres · XML', website: 'https://www.green-acres.com/fr/GatewayInfo',
  rental: item => item.advert_type === 'rentals',
  format(account, payload) {
    const { key, title, rent, text, property } = payload;
    const { city, postalCode, type, area, rooms, charges, fees, payer, included, furnished, photo } = property;
    if (title.length > 60 || charges % 100 || fees % 100) {
      throw refuse('Green-Acres: title up to 60 characters, whole euros and square metres required');
    }
    const department = postalCode.startsWith('97') || postalCode.startsWith('98') ? postalCode.slice(0, 3)
      : postalCode.startsWith('20') ? (Number(postalCode) < 20200 ? '2A' : '2B') : postalCode.slice(0, 2);
    return {
      account_id: account, reference: account + '_' + key, advert_type: 'rentals', price: rent / 100, currency: 'EUR',
      has_included_fees: Number(included), agency_rates_type: payer, agency_rates: Number((100 * fees / rent).toFixed(4)),
      fees: fees / 100, rentals_fees: fees / 100, charges: charges / 100, furnished: Number(furnished),
      city, country_code: 'fr', postal_code: postalCode, department, property_type: type === 'apartment' ? 'appartement' : type,
      habitable_surface: area, rooms_number: rooms, title_fr: title, summary_fr: text, ...(photo && { pic: (property.photos || [photo]).map((url, i) => ({ '@_order': i + 1, '#text': url })) })
    };
  },
  envelope: advert => ({ Envelope: { Body: { add_adverts: { advert } } } })
});
