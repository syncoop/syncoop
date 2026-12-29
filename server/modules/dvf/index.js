import { publicReader, towns } from '../municipalities.js';
import { InvalidRequestError } from '../../services/errors.js';

const domains = ['geo.api.gouv.fr', 'tabular-api.data.gouv.fr'];
const read = publicReader({ id: 'dvf', domains });
const resource = '03fba98d-885b-43c0-8986-d299cabc29da';

export default {
  id: 'dvf', name: 'DVF · data.gouv.fr', kind: 'market', domains, data: ['place'],
  website: 'https://www.data.gouv.fr/datasets/statistiques-dvf',
  isDefault: () => false,
  description: {
    fr: 'Recherche de communes par code postal et statistiques de ventes par code INSEE. Le prix d’achat reste dans Syncoop.',
    en: 'Find towns by postal code and sale statistics by municipality code. The purchase price stays in Syncoop.'
  },
  towns: towns(read),
  async sales(code) {
    if (!/^(?:\d{2}|2[AB])\d{3}$/.test(code)) throw new InvalidRequestError('Invalid municipality code.');
    const { data } = await read('https://tabular-api.data.gouv.fr/api/resources/' + resource + '/data/?code_geo__exact=' + code + '&page_size=100');
    return data.filter(row => row.code_geo === code && row.echelle_geo === 'commune');
  }
};
