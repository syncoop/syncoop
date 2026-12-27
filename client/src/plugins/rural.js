/** Texts of the leases of farmland and farm buildings. */
const en = {
  sci: {
    rural: {
      rent: 'Rent for a year', rent_help: 'Between the limits set by the prefect for the department and the kind of land: Syncoop does not know them.', charges: 'Charges for a year', yearly: 'for a year',
      charges_help: 'Such as the part of the property tax paid by the farmer, according to the lease. It can also be settled every year.',
      months: 'Months of payment', months_help: 'From one to four. Each payment is for the months before it. The months and the day do not change afterwards.', paid: 'paid on {months}',
      renewaldate: 'Last renewal (start of the nine years)', renewal: 'End of the nine years', renewal_text: '{end}. Without a notice before {notice}, it is renewed for nine years.',
      index_year: 'Year of the index', index_year_help: 'As in the lease, such as 2026', index_value_help: 'Published by the Ministry of Agriculture every year, before October 1st',
      contract: 'Syncoop does not write rural leases: most of their rules cannot be changed, and depend on the department. Use the standard contract of your department (prefecture or chamber of agriculture), and keep it in the documents. The notice of the owner is given by a bailiff, eighteen months before the end.',
      contract_link: 'Rules on service-public.gouv.fr',
      warning: 'Do not use this contract for land or buildings rented to a farmer: the rules of the rural lease would apply anyway. Create a rural lease instead.'
    }
  },
  error: {
    codes: {
      lease_paymentmonths: 'Choose from one to four months of payment for a rural lease.', lease_index: 'This index is not possible for this kind of lease, or its year or quarter is not valid.',
      lease_rural: 'A lease cannot become a rural lease, nor the opposite: create another one.', letter_rural: 'Syncoop does not write the contract of a rural lease.'
    }
  }
}
const fr = {
  sci: {
    rural: {
      rent: 'Loyer annuel (fermage)', rent_help: 'Entre les limites fixées par le préfet selon le département et le type de terres : Syncoop ne les connaît pas.', charges: 'Charges annuelles', yearly: 'par an',
      charges_help: 'Par exemple la part de taxe foncière payée par l\'agriculteur, selon le bail. Elle peut aussi être régularisée chaque année.',
      months: 'Mois de paiement', months_help: 'De un à quatre. Chaque paiement porte sur les mois qui le précèdent. Les mois et le jour ne changent plus ensuite.', paid: 'payé le {months}',
      renewaldate: 'Dernier renouvellement (début des neuf ans)', renewal: 'Fin des neuf ans', renewal_text: '{end}. Sans congé avant le {notice}, il est renouvelé pour neuf ans.',
      index_year: 'Année de l\'indice', index_year_help: 'Comme dans le bail, par exemple 2026', index_value_help: 'Publié chaque année par le ministère de l\'Agriculture, avant le 1er octobre',
      contract: 'Syncoop ne rédige pas les baux ruraux : leurs règles sont en grande partie obligatoires, et dépendent du département. Utilisez le contrat type de votre département (préfecture ou chambre d\'agriculture), et conservez-le dans les documents. Le congé du bailleur est donné par commissaire de justice, dix-huit mois avant la fin.',
      contract_link: 'Règles sur service-public.gouv.fr',
      warning: 'N\'utilisez pas ce contrat pour des terres ou des bâtiments loués à un agriculteur : les règles du bail rural s\'appliqueraient quand même. Créez plutôt un bail rural.'
    }
  },
  error: {
    codes: {
      lease_paymentmonths: 'Choisissez de un à quatre mois de paiement pour un bail rural.', lease_index: 'Cet indice n\'est pas possible pour ce type de bail, ou son année ou son trimestre n\'est pas valide.',
      lease_rural: 'Un bail ne peut pas devenir un bail rural, ni l\'inverse : créez-en un autre.', letter_rural: 'Syncoop ne rédige pas le contrat d\'un bail rural.'
    }
  }
}

export default { en, fr }
