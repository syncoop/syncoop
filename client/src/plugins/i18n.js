import Vue from 'vue'
import VueI18n from 'vue-i18n'
Vue.use(VueI18n)

const messages = {
  en: {
    menu: {
      login: 'Login',
      register: 'Register',
      home: 'Home',
      about: 'About',
      dashboard: 'Dashboard',
      condodetails: 'Condominium Details',
      tasks: 'Tasks',
      documents: 'Documents',
      finance: 'Finance',
      expenses: 'Budgets and Expenses',
      accounting: 'Accounting',
      fundraising: 'Fundraising',
      meetings: 'Co-owners meeting',
      messages: 'Messages',
      contacts: 'Contacts',
      notifications: 'Notifications',
      help: 'Help',
      sourcecode: 'Source Code',
      condominiums: 'Condominiums',
      settings: 'Settings',
      terms: 'Terms of Use',
      privacy: 'Privacy Policy',
      trademark: 'Trademark',
      license: 'License'
    },
    form: {
      required: 'This field is required',
      invalid: 'Invalid field data',
      create: 'Create',
      edit: 'Edit',
      setup: 'Setup',
      updated: 'Update completed',
      view: 'View',
      browse: 'Browse',
      name: 'Name',
      continue: 'Continue',
      done: 'Done',
      finish: 'Finish',
      add: 'Add',
      remove: 'Remove',
      properties: 'Properties',
      general: 'General',
      actions: 'Actions',
      yes: 'Yes',
      no: 'No',
      close: 'Close',
      save: 'Save',
      nodata: 'No data available yet, try again later.',
      cancel: 'Cancel',
      confirm: 'Confirm',
      publish: 'Publish',
      send: 'Send',
      delete: {
        title: 'Removal confirmation',
        button: 'Delete',
        description: 'Are you sure you want to remove this entity?<br />You will not be able to recover it once confirmed.'
      },
      update: {
        title: 'Update confirmation',
        button: 'Update',
        description: 'Are you sure you want to update this entity?<br />You will not be able to rollback once confirmed.'
      },
      manage: 'Manage',
      search: 'Search',
      pagesize: 'Page Size',
      show: 'Show',
      unknown: 'Unknown',
      open: 'Open'
    },
    user: {
      title: 'User',
      firstname: 'Firstname',
      name: 'Name',
      lastname: 'Lastname',
      username: 'Username',
      fullname: 'Fullname',
      password: 'Password',
      age: 'Age',
      gender: 'Gender',
      gender_m: 'M',
      gender_f: 'F',
      email: 'Email',
      mobile: 'Mobile',
      login: 'Login',
      register: 'Register',
      create: 'Create user',
      account: 'Account',
      confirm: {
        title: 'User email confirmation',
        success: 'Your email has been successfully validated. Your account is now enabled.',
        error: 'Email confirmation failed, please check the confirmation code.'
      },
      profile: {
        title: 'Profile',
        description: 'Edit your user profile.'
      },
      security: {
        title: 'Security',
        description: 'Change your password and setup additional security parameters.',
        changepassword: 'Change password',
        currentpassword: 'Current password',
        newpassword: 'New password',
        lostpassword: 'Lost password?',
        resetsent: 'Password reset link has been sent to you by email.'
      },
      roles: 'Roles',
      notifications: {
        title: 'User notifications',
        enabled: 'Enable',
        email: 'Email',
        notif_message: 'Messages',
        notif_document: 'Documents',
        notif_other: 'Others'
      },
      search: 'Search an user',
      role_user: 'User',
      role_admin: 'Admin',
      state: 'State',
      state_active: 'Active',
      state_unconfirmed: 'Unconfirmed',
      state_blocked: 'Blocked'
    },
    admin: {
      title: 'Administration',
      users: 'Users',
      users_description: 'Manage Users',
      accounting_numbers: 'Accounting Numbers',
      accounting_numbers_description: 'Manage Accounting Numbers',
      accounting_numbers_defaults: 'Create Default Accounting Numbers',
      expensecategories: 'Expense Categories',
      expensecategories_description: 'Manage Expense Categories',
      expensecategories_defaults: 'Create Default Expense Categories'
    },
    hoa: {
      title: 'HomeOwner Association',
      name: 'HOA Name',
      address: 'HOA address',
      address_useprofile: 'Use address from my user profile',
      users: 'Users',
      new: {
        title: 'New HOA',
        description: 'Create a new HomeOwner Association and start to manage condominiums.'
      }
    },
    condo: {
      title: 'Condominium',
      name: 'Condominium Name',
      estatelist: 'Estates / Co-owners',
      estatesetlist: 'Estates Sets',
      nbestates: 'Number of real estates',
      new: {
        title: 'New Condominium',
        description: 'Create and manage a new condominium.'
      },
      notifications: 'Condominium notifications',
      region: 'Region',
      overview: 'Overview'
    },
    estateset: {
      title: 'Real estate set',
      address: 'Address of real estate set',
      type: 'Type',
      type_house: 'House',
      type_building: 'Building',
      type_parking: 'Parking',
      new: {
        title: 'New real estate set',
        description: 'Create a new real estate set inside the condominium.'
      }
    },
    estate: {
      title: 'Real Estate',
      num: 'Num',
      summary: 'Summary',
      owner: 'Owner',
      owners: 'Owners',
      currentowner: 'Owner',
      area: 'Area',
      fraction: 'Fraction',
      resident: 'Resident',
      type_appartment: 'Appartment',
      type_cellar: 'Cellar',
      type_parking_space: 'Parking space',
      type_attic: 'Attic',
      type_garden: 'Garden',
      history: 'History',
      contact: 'Contact',
      changeowner: 'Change the real estate owner',
      registereduser: 'Registered user',
      guest: 'Guest',
      owner_from: 'From',
      owner_to: 'To',
      my: 'My Estates'
    },
    docs: {
      title: 'Documents',
      upload: 'Upload',
      upload_title: 'Upload a new document',
      name: 'Document name',
      file: 'Document file',
      category: 'Category',
      date: 'Date',
      categories: {
        my: 'My Documents',
        contracts: 'Contracts',
        condominium_rules: 'Condominium Rules',
        sketches: 'Sketches',
        immatriculation: 'Immatriculation',
        diagnostics: 'Diagnostics',
        general_assemblies: 'General Assemblies',
        misc: 'Misc',
        undefined: ''
      }
    },
    address: {
      title: 'Address',
      street: 'Street',
      city: 'City',
      postalcode: 'Postal Code',
      state: 'State',
      country: 'Country'
    },
    accounting: {
      balance: {
        title: 'Balance',
        initial: 'Initial Balance',
        current: 'Current Balance',
        forecast: 'Forecast Balance',
        description: 'Browse and manage the account history.'
      },
      entries: 'Entries',
      sheets: 'Sheets',
      ledger: 'Ledger',
      number: 'Accounting Number',
      class: 'Class',
      class_advance: 'Advance',
      class_thirdparty: 'Third Party',
      class_financial: 'Financial',
      class_expense: 'Expense',
      class_income: 'Income',
      label: 'Label',
      code: 'Code',
      parent: 'Parent',
      create: 'Add a new accounting entry',
      date: 'Date',
      category: 'Category',
      value: 'Value',
      note: 'Notes',
      entry: {
        title: 'Accounting Entry',
        id: 'Id',
        lastupdate: 'Last update',
        state: {
          draft: 'Draft',
          confirmed: 'Confirmed',
          canceled: 'Canceled'
        }
      },
      splits: 'Splits',
      sum: 'Sum',
      debit: 'Debit',
      credit: 'Credit',
      total: 'Total',
      account: 'Account',
      accounts: 'Accounts',
      fromdate: 'From',
      todate: 'To',
      exercise: {
        fromdate: 'Start date of exercise',
        todate: 'End date of exercise',
        title: 'Accounting Year',
        new: {
          title: 'New Accounting Year',
          description: 'Create a new accounting year.'
        },
        state: {
          draft: 'Draft',
          opened: 'Opened',
          opened_button: 'Start',
          closed: 'Closed',
          closed_button: 'Close',
          canceled: 'Canceled',
          canceled_button: 'Cancel'
        },
        previous: 'Previous Exercise'
      }
    },
    expense: {
      title: 'Expense',
      label: 'Label',
      value: 'Value',
      fromdate: 'From',
      todate: 'To',
      frequency: {
        title: 'Recurrence',
        type: 'Frequency',
        type_once: 'Once',
        type_daily: 'Daily',
        type_daily_unit: 'Day',
        type_weekly: 'Weekly',
        type_weekly_unit: 'Week',
        type_monthly: 'Monthly',
        type_monthly_unit: 'Month',
        type_yearly: 'Yearly',
        type_yearly_unit: 'Year',
        factor: 'Every'
      },
      division: {
        title: 'Division',
        type: 'Type',
        type_fraction: 'Fraction',
        type_equal: 'Equal Share',
        type_resident: 'Resident',
        estates: 'Only charge Estates'
      },
      entries: 'Entries',
      note: 'Note',
      category: {
        title: 'Expense Category',
        code: 'Category Code',
        label: 'Label',
        credit: 'Credit Account Number',
        debit: 'Debit Account Number'
      },
      create: 'Create new expense'
    },
    budget: {
      title: 'Budget',
      label: 'Label',
      type: 'Type',
      type_regular: 'Regular',
      type_exceptional: 'Exceptional',
      amount: 'Amount',
      create: 'Create new budget',
      history: 'Budget History'
    },
    fundraising: {
      title: 'Fundraising',
      label: 'Label',
      budget: 'Budget',
      splits: 'Fundraising calls',
      create: 'New fundraising',
      create_confirmation: 'A new fundraising will be created in Draft state. You will be able to edit it before publishing.',
      requestdate: 'Request date',
      duedate: 'Due date',
      amount: 'Amount',
      amountpdf: 'Fundraising amount',
      refund: 'Refund',
      state: 'State',
      state_draft: 'Draft',
      state_published: 'Published'
    },
    meeting: {
      label: 'Label',
      date: 'Date',
      state: 'State',
      type: 'Type',
      assemblies: 'Assemblies',
      assembly: {
        ordinary: 'Ordinary Assembly',
        extraordinary: 'Extraordinary Assembly',
        ordinary_descr: 'Review the past exercice and planify the next one.',
        extraordinary_descr: 'Take decisions that cannot wait the ordinary assembly.',
        createordinary: 'Define an ordinary general assembly',
        createextraordinary: 'Define an extraordinary general assembly',
        start: 'Start assembly',
        vote: 'Vote',
        votefor: 'For',
        voteagainst: 'Against',
        voteabsent: 'Abstention',
        voteconfirm: 'You\'re about to validate your votes. Are you sure?',
        agenda: 'Agenda',
        agenda_item: 'Agenda Item',
        participants: 'Participants',
        mention: 'Mention',
        addmention: 'Add a mention',
        label: 'Label',
        description: 'Description',
        date: 'Date',
        time: 'Time',
        type: 'Type',
        createfrom: 'Create from',
        createfrom_blank: 'Blank',
        createfrom_previous: 'Previous Assembly',
        majority: 'Majority',
        majority_none: 'No Majority',
        majority_simple: 'Simple Majority',
        majority_absolute: 'Absolute Majority',
        procuration: 'Procuration',
        procuration_define: 'Set a procuration',
        attend: 'Attend',
        attendance: 'Attendance',
        selfparticipate: 'I will participate',
        stats: 'Statistics',
        state: {
          title: 'State',
          draft: 'Draft',
          published: 'Published',
          canceled: 'Canceled',
          failed: 'Failed',
          closed: 'Closed'
        }
      }
    },
    notif: {
      newdoc: 'New document available',
      newdoc_descr: 'A new document is available on your folder.',
      newmsg: 'New message',
      newmsg_descr: 'You received a new message.'
    },
    message: {
      global: 'Condominium Messages',
      private: 'Private Messages',
      send: 'Send',
      sent: 'Message sent.',
      sendnew: 'Send a message',
      sendcondo: 'Send a message to all co-owners',
      subject: 'Subject',
      text: 'Message',
      from: 'from',
      to: 'to',
      me: 'Me'
    },
    error: {
      user: {
        authentication: 'User authentication failed.',
        registration: 'User registration failed.'
      },
      form: {
        update: 'Update failed.'
      },
      dataloading: 'Cannot retrieve data.',
      creation: 'Cannot create the item.'
    },
    home: {
      catchMsg: 'Cooperative or volunteer homeowners association, professionnals or amators: manage your condominium without making a syncop!',
      action_title: '',
      action_text: 'Free your condominium, valorize your estate.',
      action_button: 'Take control',
      freedom_title: 'Free as freedom',
      freedom_text: 'No obligation: join and leave when you want. Syncoop is free and open source (AGPL license). No need to use our servers, you can export your data and host your own instance!',
      tools_title: 'Tools that do your work',
      tools_text: 'Don\'t waste your time on paperwork and calculations. Let Syncoop worry about what should be done next and deal with all this boring stuff. Sleep well.',
      transparency_title: 'Real time transparency',
      transparency_text: 'Be notified and aware in real-time about any change on your condominium. Dedicated digital space shared by all co-owners.',
      freebeer_title: 'Free as in beer',
      freebeer_text: 'All features without fees (except third-party features that we have to pay at use like Postal office). If you don\'t make a business and just help yourself and other co-owners, we believe you pay enough with your time.',
      accounting_title: 'Accounting with stats',
      accounting_text: 'View budgets and track expenses. Generate useful statistics to better understand the condominium accountancy evolution.',
      community_title: 'Community driven',
      community_text: 'You can contribute to the project in severals ways. Enhance the code, send feedback, get involved.',
      pro_title: 'For professional as well',
      pro_text: 'Amateurs and professionals have the same legal requirements, then software. Syncoop is best suited to help ethical professionals on their work.'
    }
  },
  fr: {
    menu: {
      login: 'Authentification',
      register: 'Inscription',
      home: 'Accueil',
      about: 'A Propos',
      dashboard: 'Tableau de bord',
      condodetails: 'Détails Copropriété',
      tasks: 'Tâches',
      documents: 'Documents',
      finance: 'Finance',
      expenses: 'Budgets et Dépenses',
      accounting: 'Comptabilité',
      fundraising: 'Appels de fonds',
      meetings: 'Réunion des copropriétaires',
      messages: 'Messages',
      contacts: 'Contacts',
      notifications: 'Notifications',
      help: 'Aide',
      sourcecode: 'Code Source',
      condominiums: 'Copropriétés',
      settings: 'Paramètres',
      terms: 'Conditions d\'utilisation',
      privacy: 'Politique de confidentialité',
      trademark: 'Marque',
      license: 'Licence'
    },
    form: {
      required: 'Ce champ est obligatoire',
      invalid: 'Données invalides pour ce champ',
      create: 'Créer',
      edit: 'Modifier',
      setup: 'Configurer',
      updated: 'Mise à jour effectuée',
      view: 'Afficher',
      browse: 'Parcourir',
      name: 'Nom',
      continue: 'Continuer',
      done: 'Terminer',
      finish: 'Terminer',
      add: 'Ajouter',
      remove: 'Supprimer',
      properties: 'Propriétés',
      actions: 'Actions',
      yes: 'Oui',
      no: 'Non',
      close: 'Fermer',
      nodata: 'Pas de données disponibles, merci de réessayer ultérieurement.',
      delete: {
        title: 'Confirmation de suppression',
        button: 'Supprimer',
        description: 'Êtes-vous certain de vouloir supprimer cette entité ?<br />Vous ne serez pas en mesure de procéder à sa restauration après confirmation.'
      },
      update: {
        title: 'Confirmation de mise à jour',
        button: 'Mettre à jour',
        description: 'Êtes-vous certain de vouloir mettre à jour cette entité ?<br />Vous ne serez pas en mesure de revenir en arrière après confirmation.'
      },
      manage: 'Gérer',
      unknown: 'Inconnu'
    },
    user: {
      title: 'Utilisateur',
      name: 'Nom',
      firstname: 'Prénom',
      lastname: 'Nom',
      fullname: 'Nom complet',
      username: 'Nom d\'utilisateur',
      password: 'Mot de passe',
      age: 'Âge',
      gender: 'Genre',
      gender_m: 'H',
      gender_f: 'F',
      email: 'Courriel',
      mobile: 'Mobile',
      login: 'Authentification',
      register: 'Inscription',
      create: 'Créer le compte',
      account: 'Compte',
      profile: {
        title: 'Profil',
        description: 'Modifier votre profil utilisateur.'
      },
      security: {
        title: 'Securité',
        description: 'Changer votre mot de passe et configurer des paramètres de sécurité supplémentaires.',
        changepassword: 'Changer de mot de passe',
        currentpassword: 'Mot de passe actuel',
        newpassword: 'Nouveau mot de passe'
      },
      roles: 'Rôles',
      notifications: 'Notifications de l\'utilisateur',
      search: 'Search an user'
    },
    hoa: {
      title: 'Syndic',
      name: 'Nom',
      address: 'Adresse du syndic',
      address_useprofile: 'Utiliser l\'adresse de mon profil utilisateur',
      users: 'Utilisateurs',
      new: {
        title: 'Nouveau Syndic',
        description: 'Créer un nouveau syndic de copropriétés et démarrer sa gestion.'
      }
    },
    condo: {
      title: 'Copropriété',
      name: 'Nom de la copropriété',
      estatelist: 'Lots / Copropriétaires',
      estatesetlist: 'Ensembles immobiliers',
      nbestates: 'Nombre de lots',
      new: {
        title: 'Nouvelle copropriété',
        description: 'Créer et gérer une nouvelle copropriété.'
      },
      notifications: 'Notifications de la copropriété'
    },
    estateset: {
      title: 'Ensemble de biens de copropriété',
      address: 'Adresse de l\'ensemble de biens',
      type: 'Type',
      type_house: 'Maison',
      type_building: 'Immeuble',
      type_parking: 'Parking',
      new: {
        title: 'Nouvel ensemble immobilier',
        description: 'Définir un nouvel ensemble immobilier au sein de la copropriété.'
      }
    },
    estate: {
      title: 'Lot',
      num: 'Num',
      summary: 'Résumé',
      owner: 'Propriétaire',
      owners: 'Propriétaires',
      currentowner: 'Propriétaire',
      area: 'Surface',
      fraction: 'Fraction',
      resident: 'Résidents',
      type: 'Type',
      type_appartment: 'Appartement',
      type_cellar: 'Cave',
      type_parking_space: 'Place de parking',
      type_attic: 'Grenier',
      type_garden: 'Jardin',
      history: 'Historique',
      contact: 'Contact',
      changeowner: 'Changer le propriétaire du bien',
      registereduser: 'Utilisateur enregistré',
      guest: 'Invité',
      owner_from: 'Depuis',
      owner_to: 'Jusqu\'à'
    },
    address: {
      title: 'Adresse',
      street: 'Rue',
      city: 'Ville',
      postalcode: 'Code Postal',
      state: 'Etat/Région',
      country: 'Pays'
    },
    accounting: {
      balance: {
        title: 'Solde',
        current: 'Solde actuel',
        forecast: 'Solde prévisionnel',
        description: 'Parcourir et gérer l\'historique du compte.'
      }
    },
    notif: {
      newdoc: 'Nouveau document disponible',
      newdoc_descr: 'Un nouveau document est disponible dans votre dossier.',
      newmsg: 'Nouveau message',
      newmsg_descr: 'Vous avez reçu un nouveau message.'
    },
    message: {
      global: 'Messages copropriété',
      private: 'Messages privés',
      send: 'Envoyer',
      sent: 'Message envoyé.',
      sendnew: 'Envoyer un message',
      sendcondo: 'Envoyer un message à tous les copropriétaires',
      subject: 'Sujet',
      text: 'Message',
      from: 'de',
      to: 'pour',
      me: 'Moi'
    },
    error: {
      user: {
        authentication: 'L\'authentification a échoué.',
        registration: 'L\'enregistrement a échoué.'
      },
      form: {
        update: 'La mise à jour a échoué.'
      },
      dataloading: 'Impossible de récupérer les données.'
    },
    home: {
      catchMsg: 'Conçu pour la gestion de votre syndic coopératif de façon bénévole, Syncoop correspond aussi bien aux propriétaires amateurs qu\'aux professionnels soucieux de transparence avec leurs clients.',
      action_title: '',
      action_text: 'Libérez votre copropriété, valorisez votre bien.',
      action_button: 'Prendre le contrôle',
      freedom_title: 'Libre',
      freedom_text: 'Pas d\'obligations : rejoignez et quittez quand vous le voulez. Syncoop est libre et open source (licence AGPL). N\'utilisez pas forcément nos serveurs, vous pouvez exporter vos données et héberger votre propre instance !',
      tools_title: 'Des outils qui font votre travail',
      tools_text: 'Ne perdez pas votre temps dans la paperasserie et les calculs. Laissez Syncoop s\'occuper pour vous de ce qui doit être fait prochainement et de toutes les choses ennuieuses. Dormez bien.',
      transparency_title: 'Transparence en temps réel',
      transparency_text: 'Soyez notifié et informé en temps réel à propos des changements de la copropriété. Profitez d\'un espace digital dédié partagé entre tous les copropriétaires.',
      freebeer_title: 'Gratuit',
      freebeer_text: 'Toutes les fonctionnalités sans frais (sauf pour les fonctionnalités tierces que nous devons payer, comme le courrier postal). Si vous n\'en faites pas une affaire et souhaiter juste vous aider vous et les autres copropriétaires, nous pensons que vous ne devez pas donner plus que votre temps.',
      accounting_title: 'Comptabilité avec statistiques',
      accounting_text: 'Visualisez les budgets et suivez les dépenses. Générez des statistiques utiles pour comprendre l\'évolution comptable de la copropriété.',
      community_title: 'Piloté par la communauté',
      community_text: 'Vous pouvez contribuer au projet de différentes façons. Améliorez le code, envoyez vos retours, impliquez-vous.',
      pro_title: 'Egalement pour les professionnels',
      pro_text: 'Amateurs et professionnels ont les mêmes contraintes légales, et donc les mêmes besoins logiciels. Syncoop convient parfaitement au professionnels de l\'immobilier ayant à coeur l\'éthique au travail.'
    }
  }
}

const i18n = new VueI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages
})

export default i18n
