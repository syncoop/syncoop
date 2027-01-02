export default {
  id: 'externalapi',
  kind: 'externalapi',
  name: 'REST API v1',
  description: {
    en: 'Agency owners can grant external applications read access to selected data using dedicated OAuth credentials.',
    fr: 'Les propriétaires d’agence peuvent autoriser des applications externes à lire certaines données avec des identifiants OAuth dédiés.'
  },
  settings: [{ key: 'swagger', type: 'checkbox', optional: true }],
  data: [],
  domains: () => [],
  isDefault: () => false
};
