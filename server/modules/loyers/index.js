import { readFileSync } from 'node:fs';
import { cityKey } from '../notairesinsee/area.js';

const areas = JSON.parse(readFileSync(new URL('./areas.json', import.meta.url)));
// Only match named centres. A postal prefix alone never establishes OLL coverage.
const centres = {
  'Eurométropole de Strasbourg': ['Strasbourg'],
  "Agglomérations d'Aix-Marseille et Arles": ['Aix-en-Provence', 'Marseille', 'Arles'],
  'Paris intra-muros': ['Paris'],
  'Agglomération du Grand Annecy': ['Annecy'],
  'Pays de Lorient': ['Lorient'],
  'Golfe du Morbihan - Vannes Agglomération': ['Vannes'],
  "Unité urbaine de l'agglomération de Bayonne": ['Bayonne'],
  'Unité urbaine Cluses': ['Cluses'],
  'La Roche-sur-Yon Agglomération': ['La Roche-sur-Yon'],
  "Les Sables d'Olonne Agglomération": ["Les Sables d'Olonne"],
  'Pays de Challans': ['Challans']
};

export default {
  id: 'loyers', name: 'Observatoires locaux des loyers', kind: 'market', method: 'rent',
  website: 'https://www.observatoires-des-loyers.org/', domains: () => [], data: [], isDefault: () => false,
  description: {
    fr: 'Comparaison locale des loyers hors charges avec les médianes du réseau OLL.',
    en: 'Compare rent excluding charges with local OLL medians.'
  },
  evaluate({ address, type }) {
    if (address?.country !== 'FR' || !address.city || !/^\d{5}$/.test(address.postalcode)) return null;
    const city = cityKey(address.city);
    const matches = areas.filter(row => {
      if (!address.postalcode.startsWith(row.department)) return false;
      const names = centres[row.name] || (row.name.match(/^Agglomération (?:de |d')(.+)$/)?.slice(1) || []);
      return names.some(name => cityKey(name) === city);
    });
    if (matches.length !== 1) return null;
    const zone = matches[0];
    const segment = zone[type] ? type : 'allHomes';
    const rate = zone[type] || zone.all;
    return rate > 0 ? { rate, segment, name: zone.name, year: zone.year } : null;
  }
};
