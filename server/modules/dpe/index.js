import { addressModule } from '../localdata.js';

export default addressModule('dpe', 'DPE · ADEME', 'https://observatoire-dpe-audit.ademe.fr/', ['data.ademe.fr'],
  'Diagnostics de logements existants par identifiant BAN de l’adresse.', 'Existing housing assessments by national address identifier.',
  async ({ ban }, read) => {
    if (!/^[a-z0-9_-]+$/i.test(ban || '')) return null;
    const params = new URLSearchParams({
      qs: 'identifiant_ban:"' + ban + '"', sort: '-date_etablissement_dpe', size: 8,
      select: 'numero_dpe,date_etablissement_dpe,etiquette_dpe,etiquette_ges,surface_habitable_logement'
    });
    const data = await read('https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines?' + params);
    return data.results.map(row => ({
      id: row.numero_dpe, date: row.date_etablissement_dpe, energy: row.etiquette_dpe,
      emissions: row.etiquette_ges, area: row.surface_habitable_logement
    }));
  });
