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
      accounting: 'Accounting',
      messages: 'Messages',
      contacts: 'Contacts',
      notifications: 'Notifications',
      help: 'Help',
      sourcecode: 'Source Code',
      condominiums: 'Condominiums',
      settings: 'Settings'
    },
    form: {
      required: 'This field is required',
      invalid: 'Invalid field data',
      create: 'Create',
      edit: 'Edit',
      setup: 'Setup',
      updated: 'Update completed',
      view: 'View',
      name: 'Name',
      continue: 'Continue',
      done: 'Done',
      finish: 'Finish',
      add: 'Add',
      remove: 'Remove',
      properties: 'Properties',
      actions: 'Actions',
      yes: 'Yes',
      no: 'No',
      close: 'Close',
      nodata: 'No data available yet, try again later.',
      delete: {
        title: 'Removal confirmation',
        button: 'Delete',
        description: 'Are you sure you want to remove this entity?<br />You will not be able to recover it once confirmed.'
      },
      update: {
        title: 'Update confirmation',
        button: 'Update',
        description: 'Are you sure you want to update this entity?<br />You will not be able to rollback once confirmed.'
      }
    },
    user: {
      title: 'User',
      firstname: 'Firstname',
      name: 'Name',
      lastname: 'Lastname',
      username: 'Username',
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
      profile: {
        title: 'Profile',
        description: 'Edit your user profile.'
      },
      security: {
        title: 'Security',
        description: 'Change your password and setup additional security parameters.',
        changepassword: 'Change password',
        currentpassword: 'Current password',
        newpassword: 'New password'
      },
      notifications: 'User notifications'
    },
    hoa: {
      title: 'HomeOwner Association',
      name: 'HOA Name',
      address: 'HOA address',
      address_useprofile: 'Use address from my user profile',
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
      notifications: 'Condominium notifications'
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
      owner_to: 'To'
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
      balance: 'Balance'
    },
    notif: {
      newdoc: 'New document available',
      newdoc_descr: 'A new document is available on your folder.',
      newmsg: 'New message',
      newmsg_descr: 'You received a new message.'
    },
    message: {
      send: 'Send',
      sent: 'Message sent.',
      sendnew: 'Send a message',
      sendcondo: 'Send a message to all co-owners',
      subject: 'Subject',
      text: 'Message'
    },
    error: {
      user: {
        authentication: 'User authentication failed.',
        registration: 'User registration failed.'
      },
      form: {
        update: 'Update failed.'
      },
      dataloading: 'Cannot retrieve data.'
    },
    catchMsg: 'Cooperative or volunteer homeowners association, professionnals or amators: manage your condominium without making a syncop!'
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
      accounting: 'Comptabilité',
      messages: 'Messages',
      contacts: 'Contacts',
      notifications: 'Notifications',
      help: 'Aide',
      sourcecode: 'Code Source',
      condominiums: 'Copropriétés',
      settings: 'Paramètres'
    },
    form: {
      required: 'Ce champ est obligatoire',
      invalid: 'Données invalides pour ce champ',
      create: 'Créer',
      edit: 'Modifier',
      setup: 'Configurer',
      updated: 'Mise à jour effectuée',
      view: 'Afficher',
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
      nodata: 'Pas de données disponibles, merci de réessayer plus tard.',
      delete: {
        title: 'Confirmation de suppression',
        button: 'Supprimer',
        description: 'Êtes-vous certain de vouloir supprimer cette entité ?<br />Vous ne serez pas en mesure de procéder à sa restauration après confirmation.'
      },
      update: {
        title: 'Confirmation de mise à jour',
        button: 'Mettre à jour',
        description: 'Êtes-vous certain de vouloir mettre à jour cette entité ?<br />Vous ne serez pas en mesure de revenir en arrière après confirmation.'
      }
    },
    user: {
      title: 'Utilisateur',
      name: 'Nom',
      firstname: 'Prénom',
      lastname: 'Nom',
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
      notifications: 'Notifications de l\'utilisateur'
    },
    hoa: {
      title: 'Syndic',
      name: 'Nom',
      address: 'Adresse du syndic',
      address_useprofile: 'Utiliser l\'adresse de mon profil utilisateur',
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
      balance: 'Solde'
    },
    notif: {
      newdoc: 'Nouveau document disponible',
      newdoc_descr: 'Un nouveau document est disponible dans votre dossier.',
      newmsg: 'Nouveau message',
      newmsg_descr: 'Vous avez reçu un nouveau message.'
    },
    message: {
      send: 'Envoyer',
      sent: 'Message envoyé.',
      sendnew: 'Envoyer un message',
      sendcondo: 'Envoyer un message à tous les copropriétaires',
      subject: 'Sujet',
      text: 'Message'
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
    catchMsg: 'Syndic coopératif ou bénévole, professionnels ou amateurs : gérez votre copropriété sans en faire une syncope !'
  }
}

const i18n = new VueI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages
})

export default i18n
