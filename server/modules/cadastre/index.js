import { addressModule, layers } from '../localdata.js';

export default addressModule('cadastre', 'Cadastre · IGN', 'https://cadastre.gouv.fr/', ['apicarto.ign.fr'],
  'Parcelles et surfaces cadastrales au point géocodé.', 'Parcels and cadastral areas at the geocoded point.',
  async (point, read) => (await layers(read, 'cadastre/parcelle', point))
    .map(row => ({ id: row.idu, section: row.section, number: row.numero, area: row.contenance })));
