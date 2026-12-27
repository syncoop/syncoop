/** Texts of the text messages. */
const en = {
  user: { mobile_help: 'Only used by the managers, and by the other members if you agree to share it. Text messages need a mobile phone.' },
  validation: { phone: 'The {field} field must be a valid phone number' },
  sms: {
    title: 'Text messages (SMS)',
    way: 'Send by',
    email: 'Email',
    sms: 'Text message',
    both: 'Email and text message',
    help: 'Text messages go through {name}, which charges your organisation. {count} of {total} people have a mobile phone: {numbers}.',
    connect: 'To also remind by text message, connect a provider in the settings of the organisation.',
    nobody: 'Nobody here has a known mobile phone. The co-owners write theirs in their account and agree to share it, the one of a tenant is in the lease.',
    assembly: 'Remind by text message',
    assembly_help: 'Those who did not say yet whether they come: {names}. The message is sent with {name}, which charges your organisation. It does not replace the convening letter.',
    assembly_done: 'Text messages sent: {count}.',
    providers: {
      help: 'Optional, for the reminders of payments and of assemblies. You choose each time who receives one, and the provider charges you directly.',
      remove: 'No text message will be sent with this account anymore. Remove it?',
      brevo: { help: 'French provider, with prepaid credits.', account: 'In Brevo, create the API key in the settings “SMTP & API”, and buy SMS credits. The sender is the name shown on the phones.', key: 'API key', sender: 'Sender (11 letters or digits at most)' },
      ovhsms: { help: 'French provider, with prepaid credits.', account: 'Create the three keys on auth.eu.ovhcloud.com/api/createToken, with the rights GET /sms/* and POST /sms/*/jobs. The sender has to be approved by OVHcloud first: without it, a short number is shown.', application: 'Application key', secret: 'Application secret', consumer: 'Consumer key', account_label: 'Name of the SMS account (sms-ab12345-1)', sender: 'Sender approved by OVHcloud (optional)' }
    }
  },
  module: { kinds: { sms: 'Text messages' }, data: { phone: 'phone numbers' } },
  error: { codes: { sms_mobile: 'No mobile phone number is known.', sms_channel: 'No provider of text messages is connected: see the settings of the organisation.' } }
}
const fr = {
  user: { mobile_help: 'Utilisé seulement par les gestionnaires, et par les autres membres si vous acceptez de le partager. Les SMS demandent un portable.' },
  validation: { phone: 'Le champ {field} doit être un numéro de téléphone valide' },
  sms: {
    title: 'SMS',
    way: 'Envoyer par',
    email: 'E-mail',
    sms: 'SMS',
    both: 'E-mail et SMS',
    help: 'Les SMS passent par {name}, qui les facture à votre organisation. {count} personne(s) sur {total} ont un portable : {numbers}.',
    connect: 'Pour relancer aussi par SMS, connectez un prestataire dans les paramètres de l\'organisation.',
    nobody: 'Aucun portable n\'est connu ici. Les copropriétaires saisissent le leur dans leur compte et acceptent de le partager, celui d\'un locataire est dans le bail.',
    assembly: 'Rappeler par SMS',
    assembly_help: 'Ceux qui n\'ont pas encore dit s\'ils viennent : {names}. Le message part avec {name}, qui le facture à votre organisation. Il ne remplace pas la convocation.',
    assembly_done: 'SMS envoyés : {count}.',
    providers: {
      help: 'Facultatif, pour les relances de paiement et les rappels d\'assemblée. Vous choisissez à chaque fois qui en reçoit, et le prestataire vous facture directement.',
      remove: 'Plus aucun SMS ne partira avec ce compte. Le retirer ?',
      brevo: { help: 'Prestataire français, avec des crédits prépayés.', account: 'Dans Brevo, créez la clé API dans les réglages « SMTP et API », et achetez des crédits SMS. L\'expéditeur est le nom affiché sur les téléphones.', key: 'Clé API', sender: 'Expéditeur (11 lettres ou chiffres au plus)' },
      ovhsms: { help: 'Prestataire français, avec des crédits prépayés.', account: 'Créez les trois clés sur auth.eu.ovhcloud.com/api/createToken, avec les droits GET /sms/* et POST /sms/*/jobs. L\'expéditeur doit d\'abord être validé par OVHcloud : sans lui, un numéro court s\'affiche.', application: 'Clé d\'application', secret: 'Secret d\'application', consumer: 'Clé consommateur', account_label: 'Nom du compte SMS (sms-ab12345-1)', sender: 'Expéditeur validé par OVHcloud (facultatif)' }
    }
  },
  module: { kinds: { sms: 'SMS' }, data: { phone: 'numéros de téléphone' } },
  error: { codes: { sms_mobile: 'Aucun numéro de portable n\'est connu.', sms_channel: 'Aucun prestataire de SMS n\'est connecté : voir les paramètres de l\'organisation.' } }
}

export default { en, fr }
