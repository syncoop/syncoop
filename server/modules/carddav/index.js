export default {
  id: 'carddav',
  kind: 'addressbook',
  name: 'CardDAV',
  website: 'https://www.rfc-editor.org/rfc/rfc6352',
  description: {
    en: 'Preview contacts from an HTTPS address book before importing them into an agency portfolio. Credentials are used once.',
    fr: 'Prévisualiser les contacts d’un carnet HTTPS avant import dans un dossier de l’agence. Les identifiants servent une seule fois.'
  },
  data: [],
  domains: () => [],
  isDefault: () => false
};
