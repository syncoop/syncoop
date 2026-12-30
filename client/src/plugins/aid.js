/** Texts of the housing benefits of the tenants (APL, ALF, ALS). */
const en = {
  sci: {
    aid: {
      title: 'Housing benefit', has: 'The tenant receives a housing benefit', has_help: 'APL, ALF or ALS. The declarations to the benefit office are then followed here.',
      office: 'Paid by', caf: 'CAF', msa: 'MSA', claimnumber: 'Number of the tenant at the office', direct: 'Paid directly to the owner', direct_help: 'The tenant then only pays the rest. The unpaid rents must be reported to the office.',
      amount: 'Amount per month', amount_help: 'Change it when the office sends a new amount.', fromdate: 'Paid for the rents since', fromdate_help: 'Usually the month after the arrival of the tenant. Empty for all the rents.',
      payer: 'Paid by', tenant: 'Tenant', received: 'including the housing benefit: {amount}', pending: 'Benefit expected: {amount}', rest: 'Rest for the tenant: {amount} per month',
      receipt: 'Including the housing benefit paid by the {office}', open: 'Open the website of the office', done: 'Mark as declared', reported: 'Mark as reported', undo: 'Undo',
      rent: 'Rent of July {year} to declare', rent_text: 'Amount to declare, without the charges: {rent}. Charges, only for information: {charges}. Declare it in "Espace bailleur" on the website of the office: without it, the tenant can lose the benefit.',
      rent_done: 'The rent of July {year} is declared.',
      arrears: 'Unpaid rents to report', arrears_direct: 'The debt reached the limit on {since}. It must be reported to the office until {limit}, otherwise there can be a fine.',
      arrears_free: 'The debt reached the limit on {since}. You can report it to the office, and ask it to pay the benefit directly to you.', arrears_done: 'Reported on {date}. Missing amounts today:',
      settled: 'The debt is paid', settled_text: 'The unpaid rents were reported on {date}, and everything is paid now: tell it to the office.',
      departure: 'Departure to report', departure_text: 'The lease ended on {date}: report the departure of the tenant to the office. A benefit paid for the time after it has to be given back.', departure_done: 'The departure is reported.'
    },
    deadlines: { aid_rent: 'Declare the rent of July to the benefit office: {label}' }
  },
  task: {
    aid_friendly: 'Check the payment and send a friendly rent reminder to {label}',
    aid_contact: 'Contact {label} to discuss the outstanding rent',
    aid_rent: 'Declare the rent of July to the benefit office: {label}', aid_arrears: 'Report the unpaid rents to the benefit office: {label}', aid_settled: 'Tell the benefit office that the debt is paid: {label}',
    aid_departure: 'Report the departure to the benefit office: {label}'
  },
  notif: {
    aidarrears: 'Upcoming rent reporting deadline', aidarrears_descr: 'Check the unpaid balance and the reporting deadline in the lease.',
    aidurgent: 'Urgent: unpaid rent to report', aidurgent_descr: 'Check the latest payments. If the debt is still outstanding, report it to the Caf or MSA promptly.'
  }
}

const fr = {
  sci: {
    aid: {
      title: 'Aide au logement', has: 'Le locataire reçoit une aide au logement', has_help: 'APL, ALF ou ALS. Les déclarations à la Caf ou à la MSA sont alors suivies ici.',
      office: 'Versée par', caf: 'Caf', msa: 'MSA', claimnumber: 'Numéro d\'allocataire du locataire', direct: 'Versée directement au propriétaire', direct_help: 'Le locataire ne paie alors que le reste. Les loyers impayés doivent être signalés à l\'organisme.',
      amount: 'Montant par mois', amount_help: 'À modifier quand l\'organisme communique un nouveau montant.', fromdate: 'Versée pour les loyers depuis le', fromdate_help: 'En général, le mois qui suit l\'arrivée du locataire. Vide pour tous les loyers.',
      payer: 'Payé par', tenant: 'Locataire', received: 'dont aide au logement : {amount}', pending: 'Aide attendue : {amount}', rest: 'Reste à la charge du locataire : {amount} par mois',
      receipt: 'Dont aide au logement versée par la {office}', open: 'Ouvrir le site de l\'organisme', done: 'Marquer comme déclaré', reported: 'Marquer comme signalé', undo: 'Annuler',
      rent: 'Loyer de juillet {year} à déclarer', rent_text: 'Montant à déclarer, hors charges : {rent}. Charges, pour information seulement : {charges}. La déclaration se fait dans l\'Espace bailleur, sur le site de l\'organisme : sans elle, le locataire peut perdre son aide.',
      rent_done: 'Le loyer de juillet {year} est déclaré.',
      arrears: 'Loyers impayés à signaler', arrears_direct: 'La dette a atteint le seuil le {since}. Elle doit être signalée à l\'organisme avant le {limit}, sous peine d\'amende.',
      arrears_free: 'La dette a atteint le seuil le {since}. Vous pouvez la signaler à l\'organisme, et lui demander de vous verser directement l\'aide.', arrears_done: 'Signalé le {date}. Montants manquants à ce jour :',
      settled: 'La dette est payée', settled_text: 'Les impayés ont été signalés le {date}, et tout est payé maintenant : prévenez l\'organisme.',
      departure: 'Départ à signaler', departure_text: 'Le bail s\'est terminé le {date} : signalez le départ du locataire à l\'organisme. Une aide versée pour la période suivante est à rembourser.', departure_done: 'Le départ est signalé.'
    },
    deadlines: { aid_rent: 'Déclarer le loyer de juillet à la Caf ou à la MSA : {label}' }
  },
  task: {
    aid_friendly: 'Vérifier le paiement et envoyer une relance amiable à {label}',
    aid_contact: 'Contacter {label} pour faire le point sur le loyer en retard',
    aid_rent: 'Déclarer le loyer de juillet à la Caf ou à la MSA : {label}', aid_arrears: 'Signaler les loyers impayés à la Caf ou à la MSA : {label}', aid_settled: 'Prévenir la Caf ou la MSA que la dette est payée : {label}',
    aid_departure: 'Signaler le départ à la Caf ou à la MSA : {label}'
  },
  notif: {
    aidarrears: 'Impayé de loyer à signaler en priorité', aidarrears_descr: 'Vérifiez le solde restant dû et la date limite de signalement dans le bail.',
    aidurgent: 'Urgent : loyer impayé à signaler', aidurgent_descr: 'Vérifiez les derniers encaissements. Si la dette persiste, signalez-la rapidement à la Caf ou à la MSA.'
  }
}

export default { en, fr }
