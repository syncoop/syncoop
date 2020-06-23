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
      sourcecode: 'Source Code'
    },
    form: {
      required: 'This field is required',
      invalid: 'Invalid field data',
      create: 'Create',
      edit: 'Edit',
      update: 'Update',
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
      actions: 'Actions'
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
      }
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
      }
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
      owners: 'Owners',
      currentowner: 'Owner',
      area: 'Area',
      fraction: 'Fraction',
      type_appartment: 'Appartment',
      type_cellar: 'Cellar',
      type_parking_space: 'Parking space',
      type_attic: 'Attic',
      type_garden: 'Garden'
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
      sourcecode: 'Code Source'
    },
    form: {
      required: 'Ce champ est obligatoire',
      invalid: 'Données invalides pour ce champ',
      create: 'Créer',
      edit: 'Modifier',
      update: 'Mettre à jour',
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
      actions: 'Actions'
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
      }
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
      }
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
      owners: 'Propriétaires',
      currentowner: 'Propriétaire',
      area: 'Surface',
      fraction: 'Fraction',
      type: 'Type',
      type_appartment: 'Appartement',
      type_cellar: 'Cave',
      type_parking_space: 'Place de parking',
      type_attic: 'Grenier',
      type_garden: 'Jardin'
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
  fallbackLocale: 'fr',
  messages
})

export default i18n
