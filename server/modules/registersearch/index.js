import { createHttp, refuse } from '../http.js';

/** Published every day by the ANAH: https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes */
const API = 'https://tabular-api.data.gouv.fr/api/resources/3ea8e2c3-0038-464a-b17e-cd5c91f65ce2/data/';
const service = { id: 'registersearch', domains: ['data.gouv.fr'] };
const { request } = createHttp(service);
const COLUMNS = {
  number: 'numero_immatriculation', name: 'nom_usage_copropriete', address: 'adresse_reference', postalcode: 'code_postal_adresse', city: 'commune_adresse', registered: 'date_immatriculation', updated: 'date_derniere_maj',
  syndictype: 'type_syndic', syndic: 'raison_sociale_representant_legal', mandate: 'mandat_en_cours', mandateend: 'date_fin_dernier_mandat', lots: 'nombre_total_lots', mainlots: 'nombre_lots_habitation_bureaux_commerces', dwellings: 'nombre_lots_habitation',
  parkings: 'nombre_lots_stationnement', period: 'periode_construction'
};
const PAGE = 20;

/** Search in the open data of the French register of the condominiums. */
export default {
  ...service,
  kind: 'registersearch',
  name: 'data.gouv.fr',
  website: 'https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes',
  data: ['place'],
  isDefault: ({ registerSearch }) => registerSearch,
  /** By `number`, or by `postalcode` with a `word` of the street. */
  async search({ number, postalcode, word }) {
    const params = new URLSearchParams({ page_size: PAGE, columns: Object.values(COLUMNS).join(',') });
    if (number) {
      params.set('numero_immatriculation__exact', number);
    } else {
      params.set('code_postal_adresse__exact', postalcode);
      params.set('adresse_reference__contains', word);
    }
    const response = await request(API + '?' + params);
    if (!response.ok) {
      throw refuse(response.status);
    }
    const { data = [], meta } = await response.json();
    return { total: meta?.total ?? data.length, list: data.map((item) => Object.fromEntries(Object.entries(COLUMNS).map(([key, column]) => [key, item[column] ?? undefined]))) };
  }
};
