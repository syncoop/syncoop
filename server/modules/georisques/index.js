import { publicReader, towns } from '../municipalities.js';

const provider = { id: 'georisques', domains: ['geo.api.gouv.fr', 'georisques.gouv.fr'] };
const read = publicReader(provider);
export default {
  ...provider, name: 'Géorisques', kind: 'locality', data: ['place'], isDefault: () => false,
  website: 'https://www.georisques.gouv.fr/',
  description: {
    fr: 'Risques recensés dans la commune du bien. Seuls les codes postal et INSEE sont transmis.',
    en: 'Hazards reported in the municipality. Only postal and municipality codes are sent.'
  },
  lookup: towns(read),
  async hazards(code) {
    if (!/^(?:\d{2}|2[AB])\d{3}$/.test(code)) throw new Error('Invalid municipality code.');
    const result = await read('https://georisques.gouv.fr/api/v1/gaspar/risques?code_insee=' + code);
    const rows = result.data.find(row => row.code_insee === code)?.risques_detail;
    if (!Array.isArray(rows)) return null;
    // GASPAR lists broad hazards (11) and their variants (112) in the same array.
    const parents = new Map(rows.filter(row => /^\d{2}$/.test(row.num_risque) && row.libelle_risque_long)
      .map(row => [String(row.num_risque), row.libelle_risque_long]));
    const groups = new Map();
    for (const { num_risque, libelle_risque_long: label } of rows) {
      if (!label) continue;
      const title = parents.get(String(num_risque).slice(0, 2)) || label;
      if (!groups.has(title)) groups.set(title, new Set());
      if (title !== label) groups.get(title).add(label);
    }
    return Array.from(groups, ([title, details]) => ({ title, details: [...details] }));
  }
};
