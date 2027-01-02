/** Texts of the copies on a drive, and of the import of the meter readings. */
const en = {
  pdfsign: {
    title: 'PDF signing and vault import', sign: 'Sign and download a copy', original: 'Download original', open: 'Open vault', vault: 'Manual vault import',
    help: 'Send this PDF to {name} for direct signing with the organisation’s account. No one is invited to sign. The original stays unchanged.',
    test: 'Sandbox account. Only use test documents.',
    steps: 'Download the original or the signed copy. Open the vault, choose a folder under Documents, then select + Nouveau → Importer des fichiers. Check the deposit certificate there.',
    providers: {
      help: 'Direct PDF signing', remove: 'Disconnect this signing account?',
      cecurity: { help: 'Managers can send PDFs to Cecurity and download signed copies.', account: 'Use the Cecurity Services API account for this organisation. Use separate credentials for the sandbox.', login: 'Login', password: 'Password' }
    }
  },
  vault: {
    own: 'I agree to share my email with La Poste to activate Digiposte.', recipient: 'Recipient', consent: 'The tenant agrees to receive rent receipts in Digiposte. La Poste will receive this email address.',
    enrol: 'Send activation email', active: 'Vault activated', wait: 'Ask the recipient to activate their vault using the email from La Poste.',
    check: 'Check activation and refresh', help: 'Automatic delivery applies to new PDFs only. Clear the selection and save to stop. Copies already deposited remain in Digiposte.',
    rules: 'Send automatically', save: 'Save delivery rules', send: 'Send to Digiposte', history: 'Deposit history',
    pending: 'Awaiting confirmation', unknown: 'Delivery uncertain. Check Digiposte before sending again.', sent: 'Deposited', failed: 'Failed. Select the document to retry.',
    error: 'Automatic delivery could not be checked. The next run will try again.'
  },
  drive: {
    title: 'Copies on a drive',
    description: 'Your documents, also on your own drive',
    providers: {
      help: 'The new documents of everything this organisation manages, private ones included, are copied to your drive every hour. The ones already there are copied first.',
      help_user: 'The documents you can read as a co-owner or an associate are copied to your own drive every hour. What you manage is copied by the drive of its organisation.',
      help_more: 'Nothing is read from the drive. What you remove or change on one side stays the same on the other one, except that the signed version of a document replaces its first one.',
      none: 'No drive is available on this site.',
      remove: 'The copies stop. The files which are already on the drive stay there.',
      googledrive: {
        help: 'Your Google account. Syncoop only sees the files it creates there. The documents are then kept by Google, an American company.',
        account: 'Google asks you to choose your account and to accept. The documents go to a folder "Syncoop", that you can move. You can end this access at any time here, or in the security settings of your Google account.'
      },
      onedrive: {
        help: 'Your Microsoft account. Syncoop only sees its own folder there. The documents are then kept by Microsoft, an American company.',
        account: 'Microsoft asks you to choose your account and to accept. The documents go to the folder of this application, in "Apps". You can end this access at any time here, or in your Microsoft account. For an account of a company, its administrator may have to accept first.'
      },
      webdav: {
        help: 'A drive on your own server or in Switzerland: Nextcloud, kDrive (Infomaniak, with an offer which includes WebDAV), or any other one with WebDAV.',
        account: 'Nextcloud: enter the address of its website, your user name, and an application password (Settings > Security). kDrive: https://NUMBER.connect.kdrive.infomaniak.com, where NUMBER is in the address of your kDrive after /drive/, your email address, and an application password. Everybody who opens this folder on the drive reads its documents.',
        url: 'Address',
        username: 'User name',
        password: 'Application password',
        folder: 'Folder (Syncoop if it is empty)'
      }
    },
    shared: 'The documents for every co-owner or associate',
    personal: 'The documents only for me, such as my calls for funds',
    account: 'Account: {account}',
    reconnect: 'Connect again',
    back: 'Back to the drives',
    continue: 'Continue to {name}',
    connect_failed: 'The drive is not connected: the access was not given, or something went wrong. You can start again.',
    copied: '{copied} document(s) copied',
    waiting: '{waiting} waiting',
    failed: '{failed} which cannot be copied',
    done: 'Last copy: {date}',
    now: 'Copy now'
  },
  agenda: {
    title: 'Sync',
    send: 'Send to an online calendar',
    description: 'The dates of Syncoop in your own calendar',
    providers: {
      help_user: 'The dates of everything you can see here, such as the assemblies, the payments, the tasks, the deadlines and the stays, are sent to your own calendar every hour. They go to a separate calendar, "Syncoop", that you can show or hide.',
      help_more: 'It goes one way: nothing is read from your calendar, and your own appointments are never touched. Change a date here, not there. Only what you can see is sent, and the amounts are not.',
      none: 'No calendar is available on this site.',
      remove: 'The dates are not sent anymore. The ones which are already in your calendar stay there: you can remove the calendar "Syncoop" there.',
      caldav: {
        help: 'A calendar with CalDAV: Nextcloud, iCloud (iPhone, Mac), Infomaniak, and others. Google Calendar and Outlook do not accept it: use the file of the page "Calendar" for them.',
        account: 'Nextcloud: the address of its website, your user name, and an application password (Settings > Security). iCloud: https://caldav.icloud.com, your Apple address, and an app-specific password created on account.apple.com. Infomaniak: https://sync.infomaniak.com, the user name given by config.infomaniak.com, and an application password.',
        url: 'Address', username: 'User name', password: 'Application password', calendar: 'Name of the calendar (Syncoop if it is empty)'
      }
    },
    server: {
      title: 'Read from a phone or a computer',
      contacts: 'Read this agency’s contacts in your contacts app. The password only grants read access to names, emails and phone numbers in your portfolio. Your app may keep local copies.', disconnect: 'Disconnect this agency’s address book?',
      help: 'Your calendar application (iPhone, Mac, Thunderbird, or Android with DAVx⁵) reads the dates of Syncoop directly, with one calendar for each condominium or SCI. It can only read them.',
      password: 'Password', missing: 'To create', created: 'Created on {date}', once: 'Copy this password now: it is not shown again.', used: 'Last used: {date}',
      create: 'Create the password', replace: 'New password', replace_help: 'The previous password stops working: the applications which use it need the new one. Do you want to continue?', remove: 'The applications cannot read your dates anymore. Do you want to continue?'
    },
    copied: '{copied} date(s) in your calendar', done: 'Last sync: {date}', now: 'Sync now'
  },
  meter: {
    import: 'Import a file',
    import_help: 'The CSV or Excel file of the company which reads the meters, with one line by meter. It needs the columns "Number" and "Index". "Date", "Previous index", "Previous date", "Type", "Lot", "Place" and "Estimated" are also read.',
    import_template: 'Download an example',
    import_date: 'Day of the readings without date',
    import_type: 'Type of the new meters without type',
    import_value: 'Index',
    import_new: 'new',
    import_replaced: 'replaces the reading of this day',
    import_found: '{count} reading(s) to save, {meters} new meter(s).',
    import_left: 'The lines in red are left out.',
    import_run: 'Import',
    import_done: '{saved} reading(s) saved.',
    link: 'Read automatically',
    link_help: 'For a meter whose gas contract is in the name of this condominium, of this company, or in your own name. {name} sends an email to the holder: a person confirms within 3 days, a company has nothing to do. The readings then come about once a month, by themselves.',
    link_token_help: 'For the Linky meter of an individual. On {website}, agree with your Enedis account, then paste here the token it gives. "Enregistrement" and "collecte" of the hourly consumption must be on in the account of Enedis. What is used each day is added to the last reading: write the index of the meter first to follow the real one. To end the consent itself, use the site of Enedis.',
    link_agree_help: 'For the Linky meter of an individual, such as a flat rented in your own name: Enedis does not offer it for a contract in the name of a company or a condominium. You sign in to your account on {website}, agree for this meter, and come back here. What is used each day is added to the last reading: write the index of the meter first to follow the real one. The agreement lasts almost 3 years, and you can end it at any time in your account of Enedis.',
    link_prm_where: '14 digits, on the electricity bill, or on the meter with the key "+".',
    link_failed: 'The meter is not connected: Enedis was not allowed to give its data, or something went wrong. You can start again.',
    link_token: 'Token',
    link_prm: 'Delivery point (PRM)',
    link_prm_help: '14 digits. Leave it empty when the token is only for one meter.',
    link_number: 'Delivery point (PCE)',
    link_number_help: 'On the gas bill: 14 digits, or GI and 6 digits.',
    link_company: 'The holder is a condominium or a company',
    link_name: 'Name of the holder, as on the bill',
    link_email: 'Email address of the holder',
    link_postalcode: 'Postal code of the meter',
    link_from: 'Readings from',
    link_until: 'Consent until ({years} years at most)',
    link_agreed: 'I am the holder of this contract, or I have the power to give this consent for them',
    link_stop: 'Stop the automatic reading',
    link_stop_text: 'The consent is taken back: nothing more is read. The readings already here stay.',
    link_stop_outside: 'Nothing more is read. The readings already here stay. To end the agreement itself, use your account of Enedis.',
    link_consent: 'Consent',
    link_states: { waiting: 'Waiting for the confirmation', active: 'Read automatically', refused: 'Automatic reading refused', ended: 'Automatic reading ended', failed: 'Automatic reading refused', revoking: 'Automatic reading being stopped' },
    link_next: 'Next one around {date}',
    import_errors: {
      value: 'The index is not a number.', date: 'The date is missing: enter it above.', future: 'The date is in the future.', type: 'This meter is not known: choose its type above to add it.', ambiguous: 'Several meters have this number.',
      lot: 'This lot or property does not exist.', twice: 'This meter is there twice on the same day.', lower: 'The index is lower than the one before, or higher than the one after. For a replaced meter, write its reading by hand.'
    }
  },
  notif: { meterlink_ended: 'A meter is not read anymore', meterlink_ended_descr: 'The automatic reading ended, was refused, or its consent is over. The page of the meters says why.', calendar: 'Your calendar is not up to date anymore', calendar_descr: 'Your calendar does not accept the dates. Open its settings to see why.', drive: 'Your documents are not copied anymore', drive_descr: 'The drive does not accept the copies of the documents. Open its settings to see why.' },
  module: {
    kinds: { addressbook: 'Agency contact import', addressbookserver: 'Agency contacts read by applications', drive: 'Copies on a drive', calendar: 'Calendars of the users', calendarserver: 'Calendars read by applications', metering: 'Automatic reading of the meters' },
    data: { meter: 'number and postal code of a meter' },
    setup: { enedis: 'The contract is for a company, on datahub-enedis.fr. In the developer portal, create an application, whose name is shown to the holders, then subscribe to the interfaces "Services souscrits" and "Mesures". Give Enedis this return address:\n{redirect}\nThen copy the identifiers of the application here. Only the meters of the individuals can be connected this way.', googledrive: 'To be done once, for everybody. In Google Cloud (console.cloud.google.com): create a project, turn on "Google Drive API", then fill in the consent screen for external users and publish it. While it stays in testing, each connection ends after 7 days. Create an OAuth client of the type "Web application", with this redirect address:\n{redirect}\nThen copy its identifiers here. Each organisation and each user then connects their own account.', onedrive: 'To be done once, for everybody. In Microsoft Entra (entra.microsoft.com), "App registrations": create an application for the accounts of any organisation and the personal accounts, with this redirect address of the type "Web":\n{redirect}\nAdd the delegated permission Files.ReadWrite.AppFolder of Microsoft Graph, then a client secret, and copy here the application ID and the value of the secret. The secret expires: replace it before its date. The name of the application is the one of the folder of the users.', consoapi: 'Free service made by an individual, for the individuals who cannot sign a contract with Enedis. It depends on its author, and blocks the servers which call it too much. For a site open to many people, its author asks for a name which identifies the site.', grdf: 'Free, but the contract is only for a company or an association. GRDF then gives the identifier by email and the secret by text message, with the addresses to use. Those who connect a meter give their consent, which is kept as a proof.', caldav: 'Each user enters their own calendar. Without the next choice, the addresses of the local network of this server are refused.', webdav: 'Each organisation and each user enters their own drive. Without the next choice, the addresses of the local network of this server are refused.' },
    settings: { enedis: { client: 'Client ID', secret: 'Client Secret', sandbox: 'Test environment of Enedis (sandbox), without real meters' }, googledrive: { client: 'Client ID', secret: 'Client secret' }, onedrive: { client: 'Application (client) ID', secret: 'Value of the client secret' }, consoapi: { agent: 'Name of this site, sent with each call' }, grdf: { company: 'Name of the company which signed the contract', client: 'Client ID', secret: 'Client Secret', token: 'Address of the tokens', url: 'Address of the API' }, local: 'Allow the addresses of the local network of this server, also without https' }
  },
  error: {
    codes: {
      address_forbidden: 'This address is not allowed: it is on a private network.',
      calendar_address: 'No calendar answers at this address. It must start with https://',
      calendar_create: 'Your service refuses to create a calendar from here: create one there with this name, then try again.',
      calendar_missing: 'The calendar was removed there: connect it again.',
      calendar_refused: 'The calendar refused the user name or the password.',
      calendar_full: 'The space of your calendar is full.',
      calendar_failed: 'The calendar answered with an error.',
      calendar_unreachable: 'The calendar does not answer.',
      drive_address: 'No drive answers at this address. It must start with https://',
      drive_ended: 'The access to the drive is over: connect it again.',
      drive_state: 'The connection expired: start again.',
      drive_consent: 'The access to the files was not given: start again, and accept it.',
      drive_service: 'The connection of this site with the drive does not work: tell its administrator.',
      drive_refused: 'The drive refused the user name or the password.',
      drive_full: 'The drive is full.',
      drive_failed: 'The drive answered with an error.',
      drive_unreachable: 'The drive does not answer.',
      metering_number: 'The number of the delivery point is not valid: 14 digits, or GI and 6 digits for the gas.',
      metering_state: 'The request expired or was refused: start again.',
      metering_other: 'The agreement given at Enedis is for another meter: check the number of the delivery point, and start again.',
      metering_waiting: 'Enedis does not know this agreement yet: load this page again in a minute.',
      metering_dates: 'The dates are not valid: the readings start before today (at most 5 years ago for the gas, one year for the electricity), and a consent lasts 3 years at most.',
      metering_type: 'This service does not read this type of meter, or the meter is not used anymore.',
      metering_token: 'The token is not valid, or not for this meter: get another one.',
      metering_nodata: 'Enedis has no data for this meter: turn on the recording and the collection of the hourly consumption in your account of Enedis, then try again in a few days.',
      metering_blocked: 'The service blocked this server.',
      metering_agreed: 'Give your consent first.',
      metering_linked: 'This meter or this delivery point is already connected.',
      metering_exists: 'There is already an access for this delivery point: it must be ended first.',
      metering_refused: 'The service refused:',
      metering_ended: 'The service ended the access, for instance because the holder of the contract changed.',
      metering_quota: 'Too many requests: try again later.',
      reading_lower_automatic: 'A reading is lower than the previous one: if the meter was replaced, write this reading by hand.',
      meter_columns: 'The columns are not recognized: at least "Number" and "Index" are required.',
      meter_nothing: 'There is no reading to save in this file.'
    }
  }
}
const fr = {
  pdfsign: {
    title: 'Signature PDF et import dans un coffre', sign: 'Signer et télécharger une copie', original: 'Télécharger l’original', open: 'Ouvrir le coffre', vault: 'Import manuel dans le coffre',
    help: 'Envoyez ce PDF à {name} pour une signature directe avec le compte de l’organisation. Aucune invitation à signer ne sera envoyée. L’original reste inchangé.',
    test: 'Compte de test. Utilisez uniquement des documents de test.',
    steps: 'Téléchargez l’original ou la copie signée. Ouvrez le coffre, choisissez un dossier dans Documents puis sélectionnez + Nouveau → Importer des fichiers. Vérifiez le certificat de dépôt dans le coffre.',
    providers: {
      help: 'Signature directe de PDF', remove: 'Déconnecter ce compte de signature ?',
      cecurity: { help: 'Les gestionnaires peuvent envoyer des PDF à Cecurity et télécharger les copies signées.', account: 'Utilisez le compte API Services Cecurity de cette organisation. Utilisez des identifiants distincts pour les tests.', login: 'Identifiant', password: 'Mot de passe' }
    }
  },
  vault: {
    own: 'J’accepte de transmettre mon adresse e-mail à La Poste pour activer Digiposte.', recipient: 'Destinataire', consent: 'Le locataire accepte de recevoir ses quittances dans Digiposte. Son adresse e-mail sera transmise à La Poste.',
    enrol: 'Envoyer le courriel d’activation', active: 'Coffre activé', wait: 'Le destinataire doit activer son coffre depuis le courriel de La Poste.',
    check: 'Vérifier l’activation et actualiser', help: 'Seuls les nouveaux PDF sont envoyés automatiquement. Pour arrêter, videz la sélection et enregistrez. Les copies déjà déposées restent dans Digiposte.',
    rules: 'Envoyer automatiquement', save: 'Enregistrer les règles', send: 'Envoyer vers Digiposte', history: 'Historique des dépôts',
    pending: 'En attente de confirmation', unknown: 'Dépôt incertain. Vérifiez dans Digiposte avant tout nouvel envoi.', sent: 'Déposé', failed: 'Échec. Sélectionnez le document pour réessayer.',
    error: 'Vérification impossible. Un nouvel essai aura lieu au prochain passage.'
  },
  drive: {
    title: 'Copies sur un drive',
    description: 'Vos documents, aussi sur votre propre drive',
    providers: {
      help: 'Les nouveaux documents de tout ce que gère cette organisation, y compris les documents privés, sont copiés sur votre drive toutes les heures. Ceux qui existent déjà sont copiés d\'abord.',
      help_user: 'Les documents que vous pouvez lire comme copropriétaire ou associé sont copiés sur votre propre drive toutes les heures. Ce que vous gérez est copié par le drive de son organisation.',
      help_more: 'Rien n\'est lu sur le drive. Ce que vous supprimez ou modifiez d\'un côté ne change pas de l\'autre, sauf la version signée d\'un document, qui remplace la première.',
      none: 'Aucun drive n\'est disponible sur ce site.',
      remove: 'Les copies s\'arrêtent. Les fichiers déjà présents sur le drive y restent.',
      googledrive: {
        help: 'Votre compte Google. Syncoop n\'y voit que les fichiers qu\'il crée. Les documents sont alors conservés par Google, une société américaine.',
        account: 'Google vous demande de choisir votre compte et d\'accepter. Les documents vont dans un dossier « Syncoop », que vous pouvez déplacer. Vous pouvez mettre fin à cet accès à tout moment ici, ou dans les paramètres de sécurité de votre compte Google.'
      },
      onedrive: {
        help: 'Votre compte Microsoft. Syncoop n\'y voit que son propre dossier. Les documents sont alors conservés par Microsoft, une société américaine.',
        account: 'Microsoft vous demande de choisir votre compte et d\'accepter. Les documents vont dans le dossier de cette application, dans « Applications ». Vous pouvez mettre fin à cet accès à tout moment ici, ou dans votre compte Microsoft. Pour le compte d\'une entreprise, son administrateur doit parfois accepter d\'abord.'
      },
      webdav: {
        help: 'Un drive sur votre propre serveur ou en Suisse : Nextcloud, kDrive (Infomaniak, avec une offre qui comprend WebDAV), ou tout autre drive avec WebDAV.',
        account: 'Nextcloud : saisissez l\'adresse de son site, votre identifiant, et un mot de passe d\'application (Paramètres > Sécurité). kDrive : https://NUMERO.connect.kdrive.infomaniak.com, où NUMERO est dans l\'adresse de votre kDrive après /drive/, votre adresse e-mail, et un mot de passe d\'application. Toute personne qui ouvre ce dossier sur le drive lit ses documents.',
        url: 'Adresse',
        username: 'Identifiant',
        password: 'Mot de passe d\'application',
        folder: 'Dossier (Syncoop s\'il est vide)'
      }
    },
    shared: 'Les documents destinés à tous les copropriétaires ou associés',
    personal: 'Les documents qui ne sont que pour moi, comme mes appels de fonds',
    account: 'Compte : {account}',
    reconnect: 'Reconnecter',
    back: 'Retour aux drives',
    continue: 'Continuer vers {name}',
    connect_failed: 'Le drive n\'est pas connecté : l\'accès n\'a pas été donné, ou une erreur est survenue. Vous pouvez recommencer.',
    copied: '{copied} document(s) copié(s)',
    waiting: '{waiting} en attente',
    failed: '{failed} impossible(s) à copier',
    done: 'Dernière copie : {date}',
    now: 'Copier maintenant'
  },
  agenda: {
    title: 'Synchroniser',
    send: 'Envoyer vers un agenda en ligne',
    description: 'Les dates de Syncoop dans votre propre agenda',
    providers: {
      help_user: 'Les dates de tout ce que vous voyez ici (assemblées, paiements, tâches, échéances, séjours...) sont envoyées dans votre propre agenda toutes les heures. Elles vont dans un agenda séparé, « Syncoop », que vous pouvez afficher ou masquer.',
      help_more: 'L\'envoi est à sens unique : rien n\'est lu dans votre agenda, et vos rendez-vous personnels ne sont jamais touchés. Modifiez une date ici, pas là-bas. Seul ce que vous pouvez voir est envoyé, sans les montants.',
      none: 'Aucun agenda n\'est disponible sur ce site.',
      remove: 'Les dates ne sont plus envoyées. Celles déjà présentes dans votre agenda y restent : vous pouvez y supprimer l\'agenda « Syncoop ».',
      caldav: {
        help: 'Un agenda avec CalDAV : Nextcloud, iCloud (iPhone, Mac), Infomaniak, et d\'autres. Google Agenda et Outlook ne l\'acceptent pas : utilisez pour eux le fichier de la page « Calendrier ».',
        account: 'Nextcloud : l\'adresse de son site, votre identifiant, et un mot de passe d\'application (Paramètres > Sécurité). iCloud : https://caldav.icloud.com, votre adresse Apple, et un mot de passe pour application créé sur account.apple.com. Infomaniak : https://sync.infomaniak.com, l\'identifiant donné par config.infomaniak.com, et un mot de passe d\'application.',
        url: 'Adresse', username: 'Identifiant', password: 'Mot de passe d\'application', calendar: 'Nom de l\'agenda (Syncoop s\'il est vide)'
      }
    },
    server: {
      contacts: 'Consultez les contacts de cette agence dans votre carnet d’adresses. Ce mot de passe donne accès en lecture aux noms, e-mails et téléphones de votre portefeuille. Votre application peut conserver des copies locales.', disconnect: 'Déconnecter le carnet d’adresses de cette agence ?',
      title: 'Lire depuis un téléphone ou un ordinateur',
      help: 'Votre application d\'agenda (iPhone, Mac, Thunderbird, ou Android avec DAVx⁵) lit directement les dates de Syncoop, avec un agenda par copropriété ou SCI. Elle peut seulement les lire.',
      password: 'Mot de passe', missing: 'À créer', created: 'Créé le {date}', once: 'Copiez ce mot de passe maintenant : il ne sera plus affiché.', used: 'Dernière utilisation : {date}',
      create: 'Créer le mot de passe', replace: 'Nouveau mot de passe', replace_help: 'Le mot de passe précédent ne fonctionnera plus : les applications qui l\'utilisent auront besoin du nouveau. Voulez-vous continuer ?', remove: 'Les applications ne pourront plus lire vos dates. Voulez-vous continuer ?'
    },
    copied: '{copied} date(s) dans votre agenda', done: 'Dernière synchronisation : {date}', now: 'Synchroniser maintenant'
  },
  meter: {
    import: 'Importer un fichier',
    import_help: 'Le fichier CSV ou Excel de la société qui relève les compteurs, avec une ligne par compteur. Il faut les colonnes « Numéro » et « Index ». « Date », « Ancien index », « Date ancien index », « Type », « Lot », « Emplacement » et « Estimé » sont aussi lues.',
    import_template: 'Télécharger un exemple',
    import_date: 'Jour des relevés sans date',
    import_type: 'Type des nouveaux compteurs sans type',
    import_value: 'Index',
    import_new: 'nouveau',
    import_replaced: 'remplace le relevé de ce jour',
    import_found: '{count} relevé(s) à enregistrer, {meters} nouveau(x) compteur(s).',
    import_left: 'Les lignes en rouge sont laissées de côté.',
    import_run: 'Importer',
    import_done: '{saved} relevé(s) enregistré(s).',
    link: 'Relever automatiquement',
    link_help: 'Pour un compteur dont le contrat de gaz est au nom de cette copropriété, de cette société, ou à votre nom. {name} envoie un e-mail au titulaire : une personne confirme sous 3 jours, une société n\'a rien à faire. Les relevés arrivent ensuite environ une fois par mois, tout seuls.',
    link_token_help: 'Pour le compteur Linky d\'un particulier. Sur {website}, donnez votre accord avec votre compte Enedis, puis collez ici le token obtenu. L\'enregistrement et la collecte de la consommation horaire doivent être activés dans le compte Enedis. Ce qui est consommé chaque jour s\'ajoute au dernier relevé : saisissez d\'abord l\'index du compteur pour suivre le vrai. Pour retirer l\'accord lui-même, passez par le site d\'Enedis.',
    link_agree_help: 'Pour le compteur Linky d\'un particulier, comme un logement loué en nom propre : Enedis ne le propose pas pour un contrat au nom d\'une société ou d\'une copropriété. Vous vous connectez à votre compte sur {website}, donnez votre accord pour ce compteur, puis revenez ici. Ce qui est consommé chaque jour s\'ajoute au dernier relevé : saisissez d\'abord l\'index du compteur pour suivre le vrai. L\'accord dure presque 3 ans, et vous pouvez y mettre fin à tout moment dans votre compte Enedis.',
    link_prm_where: '14 chiffres, sur la facture d\'électricité, ou sur le compteur avec la touche « + ».',
    link_failed: 'Le compteur n\'est pas connecté : Enedis n\'a pas reçu votre accord, ou une erreur est survenue. Vous pouvez recommencer.',
    link_token: 'Token',
    link_prm: 'Point de livraison (PRM)',
    link_prm_help: '14 chiffres. Laissez vide si le token ne concerne qu\'un compteur.',
    link_number: 'Point de comptage (PCE)',
    link_number_help: 'Sur la facture de gaz : 14 chiffres, ou GI et 6 chiffres.',
    link_company: 'Le titulaire est une copropriété ou une société',
    link_name: 'Nom du titulaire, comme sur la facture',
    link_email: 'Adresse e-mail du titulaire',
    link_postalcode: 'Code postal du compteur',
    link_from: 'Relevés à partir du',
    link_until: 'Consentement jusqu\'au ({years} ans au plus)',
    link_agreed: 'Je suis titulaire de ce contrat, ou j\'ai le pouvoir de donner ce consentement pour lui',
    link_stop: 'Arrêter le relevé automatique',
    link_stop_text: 'Le consentement est retiré : plus rien n\'est relevé. Les relevés déjà présents restent.',
    link_stop_outside: 'Plus rien n\'est relevé. Les relevés déjà présents restent. Pour mettre fin à l\'accord lui-même, passez par votre compte Enedis.',
    link_consent: 'Consentement',
    link_states: { waiting: 'En attente de confirmation', active: 'Relevé automatiquement', refused: 'Relevé automatique refusé', ended: 'Relevé automatique terminé', failed: 'Relevé automatique refusé', revoking: 'Relevé automatique en cours d\'arrêt' },
    link_next: 'Prochain vers le {date}',
    import_errors: {
      value: 'L\'index n\'est pas un nombre.', date: 'La date manque : saisissez-la ci-dessus.', future: 'La date est dans le futur.', type: 'Ce compteur n\'est pas connu : choisissez son type ci-dessus pour l\'ajouter.', ambiguous: 'Plusieurs compteurs ont ce numéro.',
      lot: 'Ce lot ou ce bien n\'existe pas.', twice: 'Ce compteur est présent deux fois le même jour.', lower: 'L\'index est plus petit que le précédent, ou plus grand que le suivant. Pour un compteur remplacé, notez son relevé à la main.'
    }
  },
  notif: { meterlink_ended: 'Un compteur n\'est plus relevé', meterlink_ended_descr: 'Le relevé automatique est terminé, refusé, ou son consentement a expiré. La page des compteurs indique pourquoi.', calendar: 'Votre agenda n\'est plus à jour', calendar_descr: 'Votre agenda n\'accepte plus les dates. Ouvrez ses réglages pour voir pourquoi.', drive: 'Vos documents ne sont plus copiés', drive_descr: 'Le drive n\'accepte plus les copies des documents. Ouvrez ses réglages pour voir pourquoi.' },
  module: {
    kinds: { addressbook: 'Import de contacts d’agence', addressbookserver: 'Contacts d’agence lus par des applications', drive: 'Copies sur un drive', calendar: 'Agendas des utilisateurs', calendarserver: 'Agendas lus par des applications', metering: 'Relevé automatique des compteurs' },
    data: { meter: 'numéro et code postal d\'un compteur' },
    setup: { enedis: 'Le contrat est réservé à une entreprise, sur datahub-enedis.fr. Dans le portail développeur, créez une application, dont le nom est montré aux titulaires, puis souscrivez aux interfaces « Services souscrits » et « Mesures ». Donnez à Enedis cette adresse de retour :\n{redirect}\nCopiez ensuite ici les identifiants de l\'application. Seuls les compteurs des particuliers peuvent être connectés ainsi.', googledrive: 'À faire une seule fois, pour tout le monde. Dans Google Cloud (console.cloud.google.com) : créez un projet, activez « Google Drive API », puis remplissez l\'écran de consentement pour des utilisateurs externes et publiez-le. Tant qu\'il reste en test, chaque connexion s\'arrête au bout de 7 jours. Créez un client OAuth de type « Application Web », avec cette adresse de redirection :\n{redirect}\nCopiez ensuite ses identifiants ici. Chaque organisation et chaque utilisateur connecte alors son propre compte.', onedrive: 'À faire une seule fois, pour tout le monde. Dans Microsoft Entra (entra.microsoft.com), « Inscriptions d\'applications » : créez une application pour les comptes de toutes les organisations et les comptes personnels, avec cette adresse de redirection de type « Web » :\n{redirect}\nAjoutez l\'autorisation déléguée Files.ReadWrite.AppFolder de Microsoft Graph, puis un secret client, et copiez ici l\'ID d\'application et la valeur du secret. Le secret expire : remplacez-le avant sa date. Le nom de l\'application est celui du dossier chez les utilisateurs.', consoapi: 'Service gratuit fait par un particulier, pour les particuliers qui ne peuvent pas signer de contrat avec Enedis. Il dépend de son auteur, et bloque les serveurs qui l\'appellent trop. Pour un site ouvert à de nombreuses personnes, son auteur demande un nom qui identifie le site.', grdf: 'Gratuit, mais le contrat est réservé à une société ou une association. GRDF donne ensuite l\'identifiant par e-mail et le secret par SMS, avec les adresses à utiliser. Ceux qui connectent un compteur donnent leur consentement, qui est conservé comme preuve.', caldav: 'Chaque utilisateur saisit son propre agenda. Sans le choix suivant, les adresses du réseau local de ce serveur sont refusées.', webdav: 'Chaque organisation et chaque utilisateur saisit son propre drive. Sans le choix suivant, les adresses du réseau local de ce serveur sont refusées.' },
    settings: { enedis: { client: 'Client ID', secret: 'Client Secret', sandbox: 'Environnement de test d\'Enedis (bac à sable), sans vrais compteurs' }, googledrive: { client: 'ID client', secret: 'Code secret du client' }, onedrive: { client: 'ID d\'application (client)', secret: 'Valeur du secret client' }, consoapi: { agent: 'Nom de ce site, envoyé à chaque appel' }, grdf: { company: 'Nom de la société qui a signé le contrat', client: 'Client ID', secret: 'Client Secret', token: 'Adresse des jetons', url: 'Adresse de l\'API' }, local: 'Autoriser les adresses du réseau local de ce serveur, même sans https' }
  },
  error: {
    codes: {
      address_forbidden: 'Cette adresse n\'est pas autorisée : elle est sur un réseau privé.',
      calendar_address: 'Aucun agenda ne répond à cette adresse. Elle doit commencer par https://',
      calendar_create: 'Votre service refuse la création d\'un agenda depuis ici : créez-en un chez lui avec ce nom, puis réessayez.',
      calendar_missing: 'L\'agenda a été supprimé là-bas : reconnectez-le.',
      calendar_refused: 'L\'agenda a refusé l\'identifiant ou le mot de passe.',
      calendar_full: 'L\'espace de votre agenda est plein.',
      calendar_failed: 'L\'agenda a répondu par une erreur.',
      calendar_unreachable: 'L\'agenda ne répond pas.',
      drive_address: 'Aucun drive ne répond à cette adresse. Elle doit commencer par https://',
      drive_ended: 'L\'accès au drive a pris fin : reconnectez-le.',
      drive_state: 'La connexion a expiré : recommencez.',
      drive_consent: 'L\'accès aux fichiers n\'a pas été donné : recommencez, et acceptez-le.',
      drive_service: 'La liaison de ce site avec le drive ne fonctionne pas : prévenez son administrateur.',
      drive_refused: 'Le drive a refusé l\'identifiant ou le mot de passe.',
      drive_full: 'Le drive est plein.',
      drive_failed: 'Le drive a répondu par une erreur.',
      drive_unreachable: 'Le drive ne répond pas.',
      metering_number: 'Le numéro du point de comptage n\'est pas valide : 14 chiffres, ou GI et 6 chiffres pour le gaz.',
      metering_state: 'La demande a expiré ou a été refusée : recommencez.',
      metering_other: 'L\'accord donné chez Enedis concerne un autre compteur : vérifiez le numéro du point de livraison, puis recommencez.',
      metering_waiting: 'Enedis ne connaît pas encore cet accord : rechargez cette page dans une minute.',
      metering_dates: 'Les dates ne sont pas valides : les relevés commencent avant aujourd\'hui (au plus 5 ans en arrière pour le gaz, un an pour l\'électricité), et un consentement dure 3 ans au plus.',
      metering_type: 'Ce service ne relève pas ce type de compteur, ou le compteur n\'est plus utilisé.',
      metering_token: 'Le token n\'est pas valide, ou pas pour ce compteur : obtenez-en un autre.',
      metering_nodata: 'Enedis n\'a pas de données pour ce compteur : activez l\'enregistrement et la collecte de la consommation horaire dans votre compte Enedis, puis réessayez dans quelques jours.',
      metering_blocked: 'Le service a bloqué ce serveur.',
      metering_agreed: 'Donnez d\'abord votre consentement.',
      metering_linked: 'Ce compteur ou ce point de comptage est déjà connecté.',
      metering_exists: 'Il existe déjà un accès pour ce point de comptage : il faut d\'abord y mettre fin.',
      metering_refused: 'Le service a refusé :',
      metering_ended: 'Le service a mis fin à l\'accès, par exemple parce que le titulaire du contrat a changé.',
      metering_quota: 'Trop de demandes : réessayez plus tard.',
      reading_lower_automatic: 'Un relevé est inférieur au précédent : si le compteur a été remplacé, saisissez ce relevé à la main.',
      meter_columns: 'Les colonnes ne sont pas reconnues : il faut au moins « Numéro » et « Index ».',
      meter_nothing: 'Il n\'y a aucun relevé à enregistrer dans ce fichier.'
    }
  }
}

export default { en, fr }
