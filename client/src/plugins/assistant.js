/** Texts about the AI assistants connected to the account of a user. */
const en = {
  assistant: {
    title: 'AI assistants',
    help: 'You can connect an assistant which supports MCP (Model Context Protocol), such as Claude or ChatGPT. Add this address in its connectors: it then asks you to sign in here, without ever seeing your password.',
    address: 'Address to add:',
    application: 'Application',
    rights: 'Rights',
    since: 'Connected on',
    used: 'Last use',
    reads: 'Read',
    writes: 'Read and add',
    remove: 'Disconnect',
    none: 'No assistant is connected.',
    user: 'User',
    all: 'Connected assistants',
    all_help: 'Every assistant connected by the users of this site. Each one has at most the rights of its user, who can connect it again after you disconnect it.',
    off: 'The assistants are turned off: none of them can read anything. They work again if the module is turned on, unless they are disconnected.',
    authorize: 'Connection of an application',
    ask: '“{name}” asks for an access to your account.',
    destination: 'You will be sent back to:',
    publisher: 'Identified by the site:',
    warning: 'The application chose its name itself. Only accept if you started this connection yourself, and if you know this site.',
    local: 'This application runs on your computer, and its name is not verified. Only accept if you have just started this connection yourself.',
    scopes: {
      read: 'Read what you can see: condominiums, companies, accounts, leases, names of the people',
      write: 'Manage tasks, expenses, properties, leases and receipts, prepare operations and, for agencies, update records, mandate dates and client ledger entries within your permissions'
    },
    privacy: 'What it reads is sent to the provider of the assistant, which processes it under its own rules. For the data of other people, check that you are allowed to share it, and that this provider does not reuse it.',
    never: 'It gets no email, phone number, postal address or IBAN from the files of the people. It cannot delete, pay, vote or send a letter. You can disconnect it at any time in “Security”.',
    accept: 'Allow',
    refuse: 'Refuse',
    unavailable: 'This connection is not possible on this site.'
  },
  error: {
    codes: {
      oauth_client: 'This application is unknown: start again from it.',
      oauth_redirect: 'The request is not valid: the application asks to go back to an address which is not its own.'
    }
  }
}

const fr = {
  assistant: {
    title: 'Assistants IA',
    help: 'Vous pouvez connecter un assistant compatible MCP (Model Context Protocol), comme Claude ou ChatGPT. Ajoutez cette adresse dans ses connecteurs : il vous demande alors de vous connecter ici, sans jamais voir votre mot de passe.',
    address: 'Adresse à ajouter :',
    application: 'Application',
    rights: 'Droits',
    since: 'Connectée le',
    used: 'Dernière utilisation',
    reads: 'Lecture',
    writes: 'Lecture et ajout',
    remove: 'Déconnecter',
    none: 'Aucun assistant n\'est connecté.',
    user: 'Utilisateur',
    all: 'Assistants connectés',
    all_help: 'Tous les assistants connectés par les utilisateurs de ce site. Chacun a au plus les droits de son utilisateur, qui peut le connecter à nouveau après une déconnexion.',
    off: 'Les assistants sont désactivés : aucun ne peut rien lire. Ils fonctionneront à nouveau si le module est réactivé, sauf s\'ils sont déconnectés.',
    authorize: 'Connexion d\'une application',
    ask: '« {name} » demande un accès à votre compte.',
    destination: 'Vous serez renvoyé vers :',
    publisher: 'Identifiée par le site :',
    warning: 'L\'application a choisi son nom elle-même. N\'acceptez que si vous avez lancé cette connexion vous-même, et si vous connaissez ce site.',
    local: 'Cette application est sur votre ordinateur, et son nom n\'est pas vérifié. N\'acceptez que si vous venez de lancer cette connexion vous-même.',
    scopes: {
      read: 'Lire ce que vous pouvez voir : copropriétés, sociétés, comptes, baux, nom des personnes',
      write: 'Gérer les tâches, dépenses, biens, baux et quittances, préparer des opérations et, en agence, modifier les fiches, échéances de mandats et écritures du journal selon vos droits'
    },
    privacy: 'Ce qu\'elle lit est envoyé au fournisseur de l\'assistant, qui le traite selon ses propres règles. Pour les données d\'autres personnes, vérifiez que vous avez le droit de les partager, et que ce fournisseur ne les réutilise pas.',
    never: 'Elle ne reçoit ni e-mail, ni téléphone, ni adresse postale, ni IBAN des fiches des personnes. Elle ne peut pas supprimer, payer, voter ou envoyer un courrier. Vous pouvez la déconnecter à tout moment dans « Sécurité ».',
    accept: 'Autoriser',
    refuse: 'Refuser',
    unavailable: 'Cette connexion n\'est pas possible sur ce site.'
  },
  error: {
    codes: {
      oauth_client: 'Cette application est inconnue : recommencez depuis celle-ci.',
      oauth_redirect: 'La demande n\'est pas valide : l\'application demande à revenir à une adresse qui n\'est pas la sienne.'
    }
  }
}

export default { en, fr }
