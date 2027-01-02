import { listingXml } from '../listingXml.js';
import { refuse } from '../http.js';

export default listingXml({
  id: 'kyero', name: 'Kyero · XML', website: 'https://help.kyero.com/estate-agents/xml-import-specification',
  rental: item => item.price_freq === 'month',
  format(account, { key, rent, property, text }) {
    const { area, type, city, province, photo } = property;
    if (!province || !photo) throw refuse('Kyero: province and public photo required');
    return {
      id: key, date: new Date().toISOString().slice(0, 19).replace('T', ' '), ref: account + '-' + key,
      price: rent / 100, currency: 'EUR', price_freq: 'month', type, town: city, province, country: 'France',
      surface_area: { built: area }, desc: { fr: text }, images: { image: (property.photos || [photo]).map((url, i) => ({ '@_id': i + 1, url })) }
    };
  },
  envelope: property => ({ root: { kyero: { feed_version: 3 }, property } })
});
