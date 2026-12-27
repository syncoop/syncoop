/** Server for the calendar applications (CalDAV), which can only read. Nothing is sent from here: each user connects their own application, which then asks. */
export default {
  id: 'caldavserver',
  kind: 'calendarserver',
  name: 'CalDAV',
  website: 'https://datatracker.ietf.org/doc/html/rfc4791',
  description: {
    en: 'Each user can read their dates in the calendar application of a phone or of a computer, with a password made for it. Nothing can be changed this way. The website needs HTTPS.',
    fr: 'Chaque utilisateur peut lire ses dates dans l\'application d\'agenda d\'un téléphone ou d\'un ordinateur, avec un mot de passe créé pour cela. Rien ne peut être modifié ainsi. Le site doit être en HTTPS.'
  },
  data: [],
  domains: () => [],
  // The password goes with each request
  isPossible: ({ caldav }) => !!caldav
};
