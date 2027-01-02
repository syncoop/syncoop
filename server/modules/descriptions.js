// Shared wording for interchangeable providers. A module's own description takes precedence.
const descriptions = {
  dossierfacile: ['Permet aux candidats de partager leur dossier locatif DossierFacile avec le gestionnaire.', 'Let applicants share their DossierFacile rental file with the manager.'],
  crmprovider: ['Transmet un contact au CRM à la demande du gestionnaire.', 'Send a contact to the CRM at the manager’s request.'],
  reso: ['Convertit les annonces en données RESO et propose une API en lecture pour les partenaires autorisés.', 'Convert listings to RESO data and offer a read-only API to authorised partners.'],
  aiprovider: ['Fournit le modèle et les identifiants utilisés par les fonctions IA, dont la rédaction d’annonces.', 'Provide the model and credentials for AI features, including listing drafts.'],
  invoice: ['Extrait les données des factures pour préparer la saisie des dépenses avec le fournisseur IA associé.', 'Extract invoice details with the corresponding AI provider to prefill expenses.'],
  listingexport: ['Crée des flux privés XML ou JSON distincts pour les locations et les ventes à importer par un diffuseur.', 'Create separate private XML or JSON feeds for rentals and sales for a distributor to import.'],
  socialshare: ['Prépare le texte et le lien d’une annonce à partager soi-même sur les réseaux sociaux.', 'Prepare listing text and a link for manual sharing on social media.'],
  facebook: ['Publie les annonces locatives sur une page Facebook connectée.', 'Post rental listings to a connected Facebook page.'],
  instagram: ['Publie les annonces locatives illustrées sur un compte Instagram professionnel connecté.', 'Post rental listings with photos to a connected professional Instagram account.'],
  linkedin: ['Partage les annonces locatives sur LinkedIn avec le compte configuré.', 'Share rental listings on LinkedIn using the configured account.'],
  digiposte: ['Dépose des documents dans le coffre numérique du destinataire après activation.', 'Deliver documents to the recipient’s digital vault after activation.'],
  ar24: ['Envoie des lettres recommandées électroniques et suit leur distribution.', 'Send electronic registered letters and track delivery.'],
  letters: ['Confie l’impression et l’expédition des courriers postaux au prestataire.', 'Have the provider print and send letters by post.'],
  signature: ['Envoie les documents à signer, suit les signatures et récupère les fichiers signés.', 'Send documents for signature, track progress and retrieve signed files.'],
  sms: ['Envoie les SMS de Syncoop, notamment les relances, via le compte configuré.', 'Send Syncoop text messages, including reminders, through the configured account.'],
  drive: ['Copie les documents de Syncoop vers un espace de stockage externe.', 'Copy Syncoop documents to external storage.'],
  calendar: ['Publie les événements de Syncoop dans un agenda externe compatible CalDAV.', 'Publish Syncoop events to an external CalDAV calendar.'],
  grdf: ['Importe les consommations de gaz des compteurs autorisés via GRDF ADICT.', 'Import gas consumption from authorised meters via GRDF ADICT.'],
  metering: ['Importe les consommations électriques des compteurs Linky après autorisation.', 'Import electricity usage from authorised Linky meters.'],
  payment: ['Permet de régler les sommes dues en ligne et suit le statut des paiements.', 'Accept online payments for amounts due and track payment status.'],
  einvoice: ['Transmet et reçoit les factures électroniques et suit leur traitement.', 'Send and receive electronic invoices and track their processing.'],
  bank: ['Connecte les comptes bancaires autorisés pour importer les opérations à rapprocher.', 'Connect authorised bank accounts to import transactions for reconciliation.'],
  qontobank: ['Lit les soldes et les opérations des comptes Qonto pour le rapprochement bancaire.', 'Read Qonto balances and transactions for bank reconciliation.'],
  registersearch: ['Recherche une copropriété dans les données publiques du registre national.', 'Find a condominium in the public national register data.'],
  anah: ['Transmet les mises à jour de la copropriété au registre national avec les identifiants du télédéclarant.', 'Submit condominium updates to the national register using the authorised filer’s credentials.'],
  geoplateforme: ['Retrouve les coordonnées géographiques d’un bien à partir de son adresse.', 'Find the geographic coordinates of a property from its address.'],
  panoramax: ['Recherche une photographie de rue à proximité du bien dans Panoramax.', 'Find a nearby street photograph on Panoramax.'],
  streetview: ['Recherche une vue de rue du bien avec Google Street View.', 'Find a street-level view of the property with Google Street View.'],
  ign: ['Fournit une vue aérienne du bien à partir des orthophotographies de l’IGN.', 'Show an aerial view of the property using IGN orthophotos.'],
  servicepublic: ['Récupère les taux d’intérêt légal semestriels pour le calcul des intérêts de retard.', 'Retrieve half-yearly statutory interest rates for late payment calculations.'],
  insee: ['Récupère les indices de référence utilisés pour réviser les loyers.', 'Retrieve reference indices for rent reviews.'],
  timestamp: ['Fait horodater l’empreinte d’un document par un service compatible RFC 3161.', 'Obtain a timestamp for a document hash from an RFC 3161 service.'],
  smtp: ['Achemine les e-mails envoyés par Syncoop via le serveur SMTP configuré.', 'Deliver outgoing Syncoop emails through the configured SMTP server.']
};

export function describeModule(module) {
  const text = descriptions[module.id] || descriptions[module.kind];
  if (module.description || module.private || !text) return module;
  const [fr, en] = text;
  module.description = { fr, en };
  return module;
}
