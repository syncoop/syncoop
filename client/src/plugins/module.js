/** Texts of the modules: connections with the outside services. */
const en = {
  picture: {
    title: 'Picture of the building',
    details: 'Photo credits and details',
    source: 'View source',
    adapted: 'Reformatted',
    add: 'Add a picture',
    replace: 'Replace',
    search: 'Search a picture',
    other: 'Another picture',
    none: 'No picture was found for this address.',
    file: 'Picture',
    upload_help: 'JPEG or PNG. Everybody who can open this page sees it: avoid the faces and the number plates.'
  },
  look: {
    title: 'Appearance',
    help: 'To recognise this organisation among the other ones.',
    colour: 'Colour',
    icon: 'Icon',
    initials: 'Initials',
    logo: 'Logo',
    logo_help: 'JPEG or PNG, square if possible. It replaces the icon.',
    remove: 'Remove the logo',
    colours: { blue: 'Blue', teal: 'Teal', green: 'Green', orange: 'Orange', red: 'Red', pink: 'Pink', purple: 'Purple', brown: 'Brown', grey: 'Grey' }
  },
  module: {
    title: 'Modules',
    description: 'Outside services, and what they receive',
    help: 'Each module connects this server with an outside service. Turn on the ones you need and enter their settings here: no restart is needed.',
    off_help: 'Once a module is off, nothing new is sent. What was already sent or paid is still followed until its end.',
    sentData: 'Sent',
    recipient: 'To',
    nothing: 'nothing about anybody',
    account: 'Only used by those who connect their own account.',
    used: 'Last answer: {date}.',
    problem: 'Last problem: {date}, {reason}',
    problems: { unreachable: 'the service did not answer.', http: 'the service answered with the error {status}.', other: 'the answer was not the expected one.' },
    states: { on: 'On', off: 'Off', incomplete: 'Settings missing', waiting: 'Waiting for the pictures', forbidden: 'Not set on the server' },
    private: 'Private',
    private_help: 'The private modules are added on the server, by who installs it.',
    single: 'Only the first active module of this list is used.',
    configure: 'Configure',
    pictures_search: 'Search the missing pictures now',
    pictures_help: 'Otherwise, every hour.',
    pictures_started: 'The search started. The pictures appear in a few minutes.',
    reset: 'Back to the server settings',
    reset_help: 'What was saved here is removed: the settings of the server are used again.',
    broken: 'The saved settings cannot be read anymore, as the key of the server changed: enter them again.',
    keep: 'Already filled in: leave it empty to keep it.',
    keep_bound: 'Already filled in: leave it empty to keep it. It is asked again for another server.',
    setup: { dossierfacile: 'Applies to all organisations and listings. Leave Connect unchecked for shared links. For Connect register {redirect} and POST /dossierfacile/webhook on the API. Use only test data in preproduction.', smtp: 'The connection is tried before it is saved. The accounts are confirmed, and the passwords reset, with these emails.', claude: 'Leave the key blank to use the Claude AI provider. A dedicated key and model apply only to invoices.', streetview: 'Google charges each view to this key.', enablebanking: 'Create an application on enablebanking.com, with the address of this site followed by /bank/callback as redirect address.', timestamp: 'Address of an authority which follows RFC 3161. It only receives the fingerprint of the proofs.', mollie: 'The fees of the provider cannot be charged to who pays.', stripe: 'The fees of the provider cannot be charged to who pays.', paypal: 'The fees of the provider cannot be charged to who pays.' },
    settings: { externalapi: { swagger: 'Show Swagger UI for the external API' }, agencyreply: { domain: 'Receiving domain', secret: 'Gateway secret' }, recaptcha: { sitekey: 'Site key', secret: 'Secret key', hosts: 'Additional domains, comma-separated' }, dossierfacile: { connect: 'Use DossierFacile Connect (otherwise shared link)', production: 'Production (otherwise preproduction)', webhook: 'Webhook x-api-key (24–256 characters)', sso: 'Production SSO origin', api: 'Production API origin' }, client: 'OAuth client_id', secret: 'OAuth client_secret', cecurity: { portal: 'Cecurity vault URL for manual imports (optional)' }, digiposte: { key: 'OKAPI', client: 'OAuth client_id', secret: 'OAuth client_secret', partner: 'Partner ID', nature: 'Approved PDF document type' }, mcp: { origins: 'Addresses of the assistants which run in a browser, separated by spaces' }, charges: 'Let the co-owners and the tenants pay by card', limit: 'Largest number a month for each condominium or SCI', total: 'Largest number a month for the whole server', plan: 'Only for the paid plans', key: 'API key', model: 'Model', url: 'Address', streetview: { limit: 'Largest number of views a month' }, enablebanking: { application: 'Identifier of the application', key: 'Private key (PEM)', country: 'Country of the banks (two letters)' }, smtp: { host: 'Server', port: 'Port', user: 'User name', pass: 'Password of this server', from: 'Address of the sender' } },
    kinds: {
      externalapi: 'External API', agencyreply: 'Inbound email', captcha: 'CAPTCHA', application: 'Rental applications', listingformat: 'Listing formats', crmprovider: 'CRM connectors', aiprovider: 'AI providers', listingfeed: 'Listing distribution',
      letters: 'Letters', payment: 'Online payments', einvoice: 'Electronic invoices', invoice: 'Reading of the invoices', bank: 'Bank accounts', bankaccount: 'Bank accounts, with the key of the customer', registersearch: 'Search in the national register', register: 'National register of the condominiums',
      locality: 'Local information', market: 'Property market', pdfsign: 'Direct PDF signing', vault: 'Digital vault', legalrates: 'Legal interest rate', rentindexes: 'Indexes of the rents', timestamp: 'Time stamps of the proofs', email: 'Emails', geocoder: 'Position of an address', picture: 'Pictures of the buildings', assistant: 'AI assistants'
    },
    data: {
      postText: 'public post text', socialAccount: 'publishing account ID', photoUrl: 'public photo or its URL',
      captchaResponse: 'browser connection data and verification token', listingData: 'public listing details', aiInput: 'instructions and content submitted to the AI', smsText: 'SMS text',
      identity: 'names', email: 'email addresses', address: 'postal addresses', letter: 'content of the letters', message: 'content of the emails', payment: 'amount, label and entity of a payment', invoice: 'content of the invoices', bank: 'name of the bank and reading of the accounts',
      condominium: 'description of the condominium and its yearly figures', place: 'address or number of a building', position: 'position of a building', hash: 'fingerprint of a document, without its content'
    },
    privacy: 'Outside services of this site',
    privacy_help: 'These services are active on this site. Each one only receives what its function needs, when somebody uses this function.',
    privacy_none: 'No outside service is active on this site.',
    privacy_account: 'only if the manager connected an account'
  },
  error: {
    codes: {
      module_settings: 'Enter the settings of this module first.',
      module_field: 'The field “{field}” is missing or not valid.',
      module_secret: 'Type the password again: the server changed.',
      module_refused: 'The service did not accept these settings, nothing was saved.',
      module_off: 'The administrator turned off this service.',
      module_forbidden: 'The settings of the server do not allow this service.',
      picture_type: 'Only the JPEG and PNG pictures are accepted.'
    }
  }
}

const fr = {
  picture: {
    title: 'Photo de l\'immeuble',
    details: 'Crédits et détails de la photo',
    source: 'Voir la source',
    adapted: 'Image adaptée',
    add: 'Ajouter une photo',
    replace: 'Remplacer',
    search: 'Chercher une photo',
    other: 'Une autre photo',
    none: 'Aucune photo n\'a été trouvée pour cette adresse.',
    file: 'Photo',
    upload_help: 'JPEG ou PNG. Tous ceux qui peuvent ouvrir cette page la voient : évitez les visages et les plaques d\'immatriculation.'
  },
  look: {
    title: 'Apparence',
    help: 'Pour reconnaître cette organisation parmi les autres.',
    colour: 'Couleur',
    icon: 'Icône',
    initials: 'Initiales',
    logo: 'Logo',
    logo_help: 'JPEG ou PNG, carré si possible. Il remplace l\'icône.',
    remove: 'Retirer le logo',
    colours: { blue: 'Bleu', teal: 'Bleu-vert', green: 'Vert', orange: 'Orange', red: 'Rouge', pink: 'Rose', purple: 'Violet', brown: 'Marron', grey: 'Gris' }
  },
  module: {
    title: 'Modules',
    description: 'Services extérieurs, et ce qu\'ils reçoivent',
    help: 'Chaque module relie ce serveur à un service extérieur. Activez ici ceux dont vous avez besoin et saisissez leurs réglages : aucun redémarrage n\'est nécessaire.',
    off_help: 'Dès qu\'un module est désactivé, plus rien de nouveau n\'est envoyé. Ce qui a déjà été envoyé ou payé reste suivi jusqu\'à sa fin.',
    sentData: 'Envoyé',
    recipient: 'À',
    nothing: 'rien sur personne',
    account: 'Utilisé seulement par ceux qui connectent leur propre compte.',
    used: 'Dernière réponse : {date}.',
    problem: 'Dernier problème : {date}, {reason}',
    problems: { unreachable: 'le service n\'a pas répondu.', http: 'le service a répondu avec l\'erreur {status}.', other: 'la réponse n\'était pas celle attendue.' },
    states: { on: 'Activé', off: 'Désactivé', incomplete: 'Réglages manquants', waiting: 'En attente des photos', forbidden: 'Non réglé sur le serveur' },
    private: 'Privé',
    private_help: 'Les modules privés s\'ajoutent sur le serveur, par la personne qui l\'installe.',
    single: 'Seul le premier module actif de cette liste est utilisé.',
    configure: 'Configurer',
    pictures_search: 'Chercher les photos manquantes maintenant',
    pictures_help: 'Sinon, toutes les heures.',
    pictures_started: 'La recherche a commencé. Les photos apparaissent dans quelques minutes.',
    reset: 'Revenir aux réglages du serveur',
    reset_help: 'Ce qui a été enregistré ici est supprimé : les réglages du serveur sont de nouveau utilisés.',
    broken: 'Les réglages enregistrés ne sont plus lisibles, car la clé du serveur a changé : saisissez-les de nouveau.',
    keep: 'Déjà rempli : laissez vide pour le garder.',
    keep_bound: 'Déjà rempli : laissez vide pour le garder. Il est redemandé pour un autre serveur.',
    setup: { dossierfacile: 'Réglage commun à toutes les organisations et annonces. Laissez Connect décoché pour le lien simple. Pour Connect, déclarez {redirect} et POST /dossierfacile/webhook sur l’API. En préproduction, utilisez des données fictives.', smtp: 'La connexion est essayée avant l\'enregistrement. Ces e-mails servent à confirmer les comptes et à réinitialiser les mots de passe.', claude: 'Chaque document est facturé par Anthropic sur cette clé. Avec 0, rien n\'est envoyé.', streetview: 'Google facture chaque affichage sur cette clé.', enablebanking: 'Créez une application sur enablebanking.com, avec l\'adresse de ce site suivie de /bank/callback comme adresse de redirection.', timestamp: 'Adresse d\'une autorité qui suit la RFC 3161. Elle ne reçoit que l\'empreinte des preuves.', mollie: 'Les frais du prestataire ne peuvent pas être facturés à celui qui paie.', stripe: 'Les frais du prestataire ne peuvent pas être facturés à celui qui paie.', paypal: 'Les frais du prestataire ne peuvent pas être facturés à celui qui paie.' },
    settings: { externalapi: { swagger: 'Afficher Swagger UI pour l’API externe' }, agencyreply: { domain: 'Domaine de réception', secret: 'Secret de la passerelle' }, recaptcha: { sitekey: 'Clé du site', secret: 'Clé secrète', hosts: 'Domaines supplémentaires séparés par des virgules' }, dossierfacile: { connect: 'Utiliser DossierFacile Connect (sinon lien simple)', production: 'Production (sinon préproduction)', webhook: 'Clé x-api-key du webhook (24 à 256 caractères)', sso: 'Origine SSO de production', api: 'Origine API de production' }, client: 'OAuth client_id', secret: 'OAuth client_secret', cecurity: { portal: 'URL du coffre Cecurity pour les imports manuels (facultatif)' }, digiposte: { key: 'OKAPI', client: 'OAuth client_id', secret: 'OAuth client_secret', partner: 'Partner ID', nature: 'Nature de document PDF agréée' }, mcp: { origins: 'Adresses des assistants qui fonctionnent dans un navigateur, séparées par des espaces' }, charges: 'Permettre aux copropriétaires et aux locataires de payer par carte', limit: 'Nombre maximum par mois pour chaque copropriété ou SCI', total: 'Nombre maximum par mois pour tout le serveur', plan: 'Seulement pour les offres payantes', key: 'Clé API', model: 'Modèle', url: 'Adresse', streetview: { limit: 'Nombre maximum d\'affichages par mois' }, enablebanking: { application: 'Identifiant de l\'application', key: 'Clé privée (PEM)', country: 'Pays des banques (deux lettres)' }, smtp: { host: 'Serveur', port: 'Port', user: 'Nom d\'utilisateur', pass: 'Mot de passe de ce serveur', from: 'Adresse de l\'expéditeur' } },
    kinds: {
      externalapi: 'API externe', agencyreply: 'Réponses par e-mail', captcha: 'CAPTCHA', application: 'Candidatures locatives', listingformat: 'Formats de diffusion', crmprovider: 'Connecteurs CRM', aiprovider: 'Fournisseurs IA', listingfeed: 'Diffusion des annonces',
      letters: 'Courriers', payment: 'Paiements en ligne', einvoice: 'Factures électroniques', invoice: 'Lecture des factures', bank: 'Comptes bancaires', bankaccount: 'Comptes bancaires, avec la clé du client', registersearch: 'Recherche dans le registre national', register: 'Registre national des copropriétés',
      locality: 'Informations locales', market: 'Marché immobilier', pdfsign: 'Signature directe de PDF', vault: 'Coffre-fort numérique', legalrates: 'Taux d\'intérêt légal', rentindexes: 'Indices des loyers', timestamp: 'Horodatage des preuves', email: 'E-mails', geocoder: 'Position d\'une adresse', picture: 'Photos des immeubles', assistant: 'Assistants IA'
    },
    data: {
      postText: 'texte de la publication', socialAccount: 'identifiant du compte de publication', photoUrl: 'photo publique ou son URL',
      captchaResponse: 'données de connexion du navigateur et jeton de vérification', listingData: 'données publiques des annonces', aiInput: 'instructions et contenu soumis à l’IA', smsText: 'contenu des SMS',
      identity: 'noms', email: 'adresses e-mail', address: 'adresses postales', letter: 'contenu des courriers', message: 'contenu des e-mails', payment: 'montant, libellé et entité d\'un paiement', invoice: 'contenu des factures', bank: 'nom de la banque et lecture des comptes',
      condominium: 'description de la copropriété et ses chiffres annuels', place: 'adresse ou numéro d\'un immeuble', position: 'position d\'un immeuble', hash: 'empreinte d\'un document, sans son contenu'
    },
    privacy: 'Services extérieurs de ce site',
    privacy_help: 'Ces services sont actifs sur ce site. Chacun ne reçoit que ce que demande sa fonction, quand quelqu\'un utilise cette fonction.',
    privacy_none: 'Aucun service extérieur n\'est actif sur ce site.',
    privacy_account: 'seulement si le gestionnaire a connecté un compte'
  },
  error: {
    codes: {
      module_settings: 'Saisissez d\'abord les réglages de ce module.',
      module_field: 'Le champ « {field} » manque ou n\'est pas valable.',
      module_secret: 'Saisissez de nouveau le mot de passe : le serveur a changé.',
      module_refused: 'Le service n\'a pas accepté ces réglages, rien n\'a été enregistré.',
      module_off: 'L\'administrateur a désactivé ce service.',
      module_forbidden: 'Les réglages du serveur n\'autorisent pas ce service.',
      picture_type: 'Seules les photos JPEG et PNG sont acceptées.'
    }
  }
}

export default { en, fr }
