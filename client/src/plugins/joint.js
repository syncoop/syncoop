/** Texts of the joint ownership (indivision): owners in their own name, and lots of a condominium. */
const en = {
  sci: {
    paidby: 'Paid or received personally by', paidby_help: 'Empty when the money went through the bank account of the activity. Otherwise, it does not change this account: it is counted for this person.',
    owner_choice_help: 'Empty when all the owners did it, according to their shares.',
    joint: {
      title: 'Accounts between the owners', help: 'What each owner paid or received personally, compared to their share. A payment is recorded with the category "Personal money added", or in any operation with "Paid or received personally by".',
      given: 'Paid', taken: 'Received', balance: 'Balance', even: 'The owners are even.', owes: '{from} owes {amount} to {to}.',
      settle: 'Record the payment', settle_label: 'Settlement between owners', settle_text: 'To record once {from} has paid {amount} to {to}. The bank account of the activity does not change.',
      group: 'The shares are the same for all the properties of an activity. For a property with other owners or other shares, create another activity.',
      rule_majority: 'Joint ownership: this lease needs the agreement of the owners of at least two thirds of the shares, and the other ones have to be informed (article 815-3 of the civil code). The contract names all the owners.',
      rule_unanimity: 'Joint ownership: this lease needs the agreement of all the owners (article 815-3 of the civil code). The contract names all of them.',
      rule_sale: 'Joint ownership: a sale needs the agreement of all the owners, except with the authorisation of a judge.',
      status: 'In joint ownership, the limit of {limit} is compared here to the share of each owner. They have to add their other furnished rentals and the ones of their household. To check with an accountant.',
      receipts: 'Receipts', result: 'Taxable', losses: 'Deficits kept'
    },
    furnished: { joint_micro: 'In joint ownership, the tax office does not accept the flat rate, except in particular cases such as some spouses. Use the real expenses, or ask an accountant.' }
  },
  estate: {
    joint: {
      title: 'Joint ownership', add: 'Add joint owners', edit: 'Change the joint owners', people: 'All the owners', representative: 'Common representative', mandated: 'This representative was designated',
      help: 'All the owners of this lot can see the condominium. Their common representative is called to the assemblies and votes for them (law of July 10th, 1965, article 23).',
      mandated_help: 'By an agreement of the owners sent to the syndic, or by the court. Otherwise, the convening letter goes to each owner.',
      missing: 'No common representative was designated: the convening letters have to be sent to each owner.', name_help: 'With the email of an existing account, the person can sign in, and their name comes from this account. Otherwise, only their name is needed.'
    }
  },
  task: { estate_mandate: 'Joint ownership without common representative (estates: {count})' },
  error: { codes: { joint_owner: 'Set the owner of the estate first.', joint_twice: 'The same person is there twice.' } }
}
const fr = {
  sci: {
    paidby: 'Payé ou encaissé personnellement par', paidby_help: 'Vide quand l\'argent est passé par le compte bancaire de l\'activité. Sinon, ce compte ne change pas : l\'opération est comptée pour cette personne.',
    owner_choice_help: 'Vide quand tous les propriétaires l\'ont fait, selon leurs parts.',
    joint: {
      title: 'Comptes entre propriétaires', help: 'Ce que chaque propriétaire a payé ou reçu personnellement, comparé à sa part. Un versement s\'enregistre avec la catégorie « Apport personnel », ou dans toute opération avec « Payé ou encaissé personnellement par ».',
      given: 'Payé', taken: 'Reçu', balance: 'Solde', even: 'Les propriétaires sont à jour entre eux.', owes: '{from} doit {amount} à {to}.',
      settle: 'Enregistrer le paiement', settle_label: 'Règlement entre propriétaires', settle_text: 'À enregistrer une fois que {from} a payé {amount} à {to}. Le compte bancaire de l\'activité ne change pas.',
      group: 'Les parts sont les mêmes pour tous les biens d\'une activité. Pour un bien avec d\'autres propriétaires ou d\'autres parts, créez une autre activité.',
      rule_majority: 'Indivision : ce bail demande l\'accord de propriétaires représentant au moins deux tiers des parts, et les autres doivent être informés (article 815-3 du code civil). Le contrat nomme tous les propriétaires.',
      rule_unanimity: 'Indivision : ce bail demande l\'accord de tous les propriétaires (article 815-3 du code civil). Le contrat les nomme tous.',
      rule_sale: 'Indivision : une vente demande l\'accord de tous les propriétaires, sauf autorisation d\'un juge.',
      status: 'En indivision, le seuil de {limit} est comparé ici à la part de chaque propriétaire. Chacun doit y ajouter ses autres locations meublées et celles de son foyer. À vérifier avec un expert-comptable.',
      receipts: 'Recettes', result: 'Imposable', losses: 'Déficits à reporter'
    },
    furnished: { joint_micro: 'En indivision, l\'administration n\'accepte pas le forfait, sauf cas particuliers comme certains époux. Utilisez le régime réel, ou renseignez-vous auprès d\'un expert-comptable.' }
  },
  estate: {
    joint: {
      title: 'Indivision', add: 'Ajouter des indivisaires', edit: 'Modifier les indivisaires', people: 'Tous les propriétaires', representative: 'Mandataire commun', mandated: 'Ce mandataire a été désigné',
      help: 'Tous les propriétaires de ce lot peuvent consulter la copropriété. Leur mandataire commun est convoqué aux assemblées et vote pour eux (loi du 10 juillet 1965, article 23).',
      mandated_help: 'Par un accord des indivisaires transmis au syndic, ou par le tribunal. Sinon, la convocation est adressée à chaque indivisaire.',
      missing: 'Aucun mandataire commun n\'a été désigné : les convocations doivent être envoyées à chaque indivisaire.', name_help: 'Avec l\'adresse e-mail d\'un compte existant, la personne peut se connecter, et son nom vient de ce compte. Sinon, seul son nom est nécessaire.'
    }
  },
  task: { estate_mandate: 'Indivision sans mandataire commun (lots : {count})' },
  error: { codes: { joint_owner: 'Définissez d\'abord le propriétaire du lot.', joint_twice: 'La même personne est présente deux fois.' } }
}

export default { en, fr }
