export default {
  id: 'carddavserver',
  kind: 'addressbookserver',
  name: 'CardDAV',
  website: 'https://www.rfc-editor.org/rfc/rfc6352',
  description: {
    en: 'Read accessible agency contacts in a contacts app with a dedicated password per agency.',
    fr: 'Lire les contacts autorisés de l’agence dans une application de contacts avec un mot de passe dédié par agence.'
  },
  data: [],
  domains: () => [],
  isPossible: ({ caldav }) => !!caldav,
  isDefault: () => false
};
