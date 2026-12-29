import { publicReader, towns } from '../municipalities.js';

const provider = { id: 'commune', domains: ['geo.api.gouv.fr'] };
export default {
  ...provider, name: 'Commune · geo.api.gouv.fr', kind: 'locality', data: ['place'], isDefault: () => false,
  website: 'https://geo.api.gouv.fr/decoupage-administratif/communes',
  description: {
    fr: 'Population, superficie et intercommunalité de la commune du bien. Seul le code postal est transmis.',
    en: 'Population, area and municipal grouping of the property’s town. Only the postal code is sent.'
  },
  lookup: towns(publicReader(provider), true)
};
