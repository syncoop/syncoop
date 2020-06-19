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
      hoadetails: 'HOA Details',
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
      remove: 'Remove'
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
      properties: 'Properties',
      estatelist: 'Estates / Co-owners',
      estatesetlist: 'Estates Sets',
      nbestates: 'Number of real estates',
      address: 'HOA address',
      address_useprofile: 'Use address from my user profile',
      address_unique: 'Real estates address is the same than HOA address',
      new: {
        title: 'New HOA',
        description: 'Create a new HomeOwner Association and start to manage the condominium.'
      }
    },
    estateset: {
      title: 'Real estate set',
      address: 'Address of real estate set',
      type: 'Type',
      type_house: 'House',
      type_building: 'Building',
      type_parking: 'Parking'
    },
    estate: {
      title: 'Real Estate',
      num: 'Num',
      currentowner: 'Owner',
      area: 'Area',
      fraction: 'Fraction'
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
      hoadetails: 'Détails Copropriété',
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
      remove: 'Supprimer'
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
      properties: 'Propriétés',
      estatelist: 'Lots / Copropriétaires',
      estatesetlist: 'Ensembles immobiliers',
      nbestates: 'Nombre de lots',
      address: 'Adresse du syndic',
      address_useprofile: 'Utiliser l\'adresse de mon profil utilisateur',
      address_unique: 'L\'adresse du syndic et des biens de copropriété sont identiques',
      new: {
        title: 'Nouveau Syndic',
        description: 'Créer un nouveau syndic de copropriétés et démarrer sa gestion.'
      }
    },
    estateset: {
      title: 'Ensemble de biens de copropriété',
      address: 'Adresse de l\'ensemble de biens',
      type: 'Type',
      type_house: 'Maison',
      type_building: 'Immeuble',
      type_parking: 'Parking'
    },
    estate: {
      title: 'Lot',
      num: 'Num',
      currentowner: 'Propriétaire',
      area: 'Surface',
      fraction: 'Fraction'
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
