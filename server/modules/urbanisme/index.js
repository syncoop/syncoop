import { addressModule, layers } from '../localdata.js';

export default addressModule('urbanisme', 'Géoportail de l’urbanisme', 'https://www.geoportail-urbanisme.gouv.fr/', ['apicarto.ign.fr'],
  'Zonage et servitudes surfaciques au point géocodé.', 'Zoning and area-based easements at the geocoded point.',
  async (point, read) => {
    const [zones, easements] = await Promise.allSettled(['zone-urba', 'assiette-sup-s'].map(path => layers(read, 'gpu/' + path, point)));
    return {
      zones: zones.value?.map(row => [row.partition, row.libelong || row.libelle].filter(Boolean).join(' · ')) ?? null,
      easements: easements.value ? [...new Set(easements.value.map(row => [row.suptype?.toUpperCase(), row.nomsuplitt || row.typeass].filter(Boolean).join(' · ')))] : null
    };
  });
