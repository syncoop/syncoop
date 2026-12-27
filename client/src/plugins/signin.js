/** Texts of the sign-in without password, and of the codes sent by email. */
const en = {
  passkey: {
    login: 'Sign in with a passkey',
    or: 'or',
    expired: 'Your session ended: sign in again to continue.',
    title: 'Passkeys',
    help: 'A passkey replaces your password: you sign in with the fingerprint, the face or the code of your device. Nothing can be guessed, nor stolen by a false website, and no other code is asked.',
    created: 'Added on {date}',
    used: 'Last used on {date}',
    synced: 'Copied on your other devices',
    add: 'Add a passkey',
    add_help: 'Your browser then asks where to keep it: this device, your phone or a security key.',
    name: 'Name',
    name_help: 'To recognise it later, such as “My phone”.',
    unsupported: 'This browser does not know the passkeys.',
    remove_help: 'This passkey will not open your account anymore. Remove it from your device as well.',
    confirm: 'Your browser will ask you to confirm with a passkey.',
    canceled: 'The passkey was not used. Try again.',
    password_help: 'Your password still opens your account. You can remove it, and only use your passkeys.',
    password_removed: 'Your account has no password: only your passkeys open it.',
    password_remove: 'Remove my password',
    password_new: 'Choose a password',
    password_text: 'Only your passkeys will open your account. If you lose them, “Lost password?” sends you an email to choose a new password.',
    password_text_noemail: 'Only your passkeys will open your account. This server sends no email: you need two passkeys, in case you lose one.',
    sessions: 'Other devices',
    sessions_help: 'You stay signed in on the devices that you use. If you lost one, or used a shared computer, sign out everywhere else.',
    sessions_close: 'Sign out of the other devices',
    sessions_closed: 'The other devices have to sign in again.'
  },
  twofactor: {
    login_email: 'Write the code that we sent you by email, or one of your recovery codes.',
    resend: 'Send another code',
    sent: 'A new code was sent.',
    wait: 'A code was just sent: wait a minute before another one.',
    scan_email: 'A code was sent to {email}: write it here.',
    with_app: 'With an application',
    with_email: 'By email',
    email_help: 'The application is safer: somebody who reads your emails could get the code, and a new password.',
    methods: { app: 'application', email: 'email' }
  },
  error: {
    codes: {
      passkey_failed: 'This passkey is not accepted, or the request is too old. Try again.',
      passkey_none: 'This account has no passkey.',
      passkey_last: 'It is the only way to open your account: choose a password first.',
      passkey_count: 'There are too many passkeys: remove one first.',
      passkey_recovery: 'This server sends no email: add a second passkey first, in case you lose the first one.',
      twofactor_email: 'This server sends no email.',
      twofactor_address: 'Your sign-in codes are sent to your current address: disable them first in your security settings.'
    }
  }
}

const fr = {
  passkey: {
    login: 'Se connecter avec une clé d\'accès',
    or: 'ou',
    expired: 'Votre session est terminée : reconnectez-vous pour continuer.',
    title: 'Clés d\'accès (passkeys)',
    help: 'Une clé d\'accès remplace votre mot de passe : vous vous connectez avec l\'empreinte, le visage ou le code de votre appareil. Rien ne peut être deviné, ni volé par un faux site, et aucun autre code n\'est demandé.',
    created: 'Ajoutée le {date}',
    used: 'Dernière utilisation le {date}',
    synced: 'Copiée sur vos autres appareils',
    add: 'Ajouter une clé d\'accès',
    add_help: 'Votre navigateur demande ensuite où la garder : cet appareil, votre téléphone ou une clé de sécurité.',
    name: 'Nom',
    name_help: 'Pour la reconnaître plus tard, par exemple « Mon téléphone ».',
    unsupported: 'Ce navigateur ne connaît pas les clés d\'accès.',
    remove_help: 'Cette clé d\'accès n\'ouvrira plus votre compte. Supprimez-la aussi de votre appareil.',
    confirm: 'Votre navigateur vous demandera de confirmer avec une clé d\'accès.',
    canceled: 'La clé d\'accès n\'a pas été utilisée. Réessayez.',
    password_help: 'Votre mot de passe ouvre toujours votre compte. Vous pouvez le supprimer, et n\'utiliser que vos clés d\'accès.',
    password_removed: 'Votre compte n\'a pas de mot de passe : seules vos clés d\'accès l\'ouvrent.',
    password_remove: 'Supprimer mon mot de passe',
    password_new: 'Choisir un mot de passe',
    password_text: 'Seules vos clés d\'accès ouvriront votre compte. Si vous les perdez, « Mot de passe oublié ? » vous envoie un e-mail pour choisir un nouveau mot de passe.',
    password_text_noemail: 'Seules vos clés d\'accès ouvriront votre compte. Ce serveur n\'envoie pas d\'e-mail : il vous faut deux clés d\'accès, au cas où vous en perdriez une.',
    sessions: 'Autres appareils',
    sessions_help: 'Vous restez connecté sur les appareils que vous utilisez. Si vous en avez perdu un, ou utilisé un ordinateur partagé, déconnectez tous les autres.',
    sessions_close: 'Déconnecter les autres appareils',
    sessions_closed: 'Les autres appareils doivent se reconnecter.'
  },
  twofactor: {
    login_email: 'Saisissez le code envoyé par e-mail, ou un de vos codes de secours.',
    resend: 'Envoyer un autre code',
    sent: 'Un nouveau code a été envoyé.',
    wait: 'Un code vient d\'être envoyé : attendez une minute avant d\'en demander un autre.',
    scan_email: 'Un code a été envoyé à {email} : saisissez-le ici.',
    with_app: 'Avec une application',
    with_email: 'Par e-mail',
    email_help: 'L\'application est plus sûre : quelqu\'un qui lit vos e-mails pourrait obtenir le code, et un nouveau mot de passe.',
    methods: { app: 'application', email: 'e-mail' }
  },
  error: {
    codes: {
      passkey_failed: 'Cette clé d\'accès n\'est pas acceptée, ou la demande est trop ancienne. Réessayez.',
      passkey_none: 'Ce compte n\'a pas de clé d\'accès.',
      passkey_last: 'C\'est le seul moyen d\'ouvrir votre compte : choisissez d\'abord un mot de passe.',
      passkey_count: 'Il y a trop de clés d\'accès : supprimez-en une d\'abord.',
      passkey_recovery: 'Ce serveur n\'envoie pas d\'e-mail : ajoutez d\'abord une deuxième clé d\'accès, au cas où vous perdriez la première.',
      twofactor_email: 'Ce serveur n\'envoie pas d\'e-mail.',
      twofactor_address: 'Vos codes de connexion sont envoyés à votre adresse actuelle : désactivez-les d\'abord dans vos paramètres de sécurité.'
    }
  }
}

export default { en, fr }
