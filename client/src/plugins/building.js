/** Texts of the buildings with several properties, of a company or of an owner. */
const en = {
  sci: {
    building: {
      join: 'Link existing properties', existing: 'Existing properties', create: 'New properties', addExisting: 'Add an existing property',
      none: 'No unsold properties are available outside a building.', keep: 'Leases and transactions stay with each property.',
      unchanged: 'The building has no address. Each property will keep its own address.',
      address: 'Building address', copied: 'The building will copy the address of {name}.',
      ownAddress: 'Use a separate address for this property', apply: 'Use the building address for the selected properties',
      replace: 'This will replace their current addresses. They will follow future changes to the building address.',
      distribution: 'Suggested shares use floor areas, or equal weights if an area is missing. You can edit each share.', reset: 'Recalculate out of 1,000',
      history: 'Changing the distribution also affects previously shared expenses and loan instalments.',
      open: 'View building', let: '{count} of {total} properties with an active lease', shared: 'Shared documents', attach: 'Link existing documents', missing: 'Building unavailable', noLoans: 'No linked loans', noDocs: 'No linked documents', scope: 'Only amounts allocated to these units are included. Loan balances cover the entire loan.',
      title: 'Building', add: 'Add a building', edit: 'Change the building', all: '{name} (whole building)', lots: 'Properties of the building', others: 'Other properties',
      help: 'For a building rented by parts: flats, shops, parking spaces... Each one has its own lease and its own result. What concerns the whole building (purchase, loan, works, insurance, property tax) is entered once, then divided by the shares.',
      share: 'Share of the building', share_help: 'As in a description of division, for example out of 1000. Without any share, the areas are used when all of them are known, otherwise the parts are the same. A change also applies to what was already shared.',
      place: 'Property or building', part: '{part} % of the building', empty: 'There is no property in this building anymore.'
    }
  },
  sharekey: { automatic: 'Follows the properties of the building' },
  error: {
    codes: {
      key_building: 'This key follows the properties of its building: change their shares instead.', building_used: 'The building still has properties: remove them, or move them out of it.',
      building_shared: 'Operations or loans are already shared in this building: the property has to stay in it.'
    }
  }
}
const fr = {
  sci: {
    building: {
      join: 'Rattacher un bien existant', existing: 'Biens existants', create: 'Nouveaux biens', addExisting: 'Ajouter un bien existant',
      none: 'Aucun bien non vendu et sans immeuble à rattacher.', keep: 'Les baux et opérations restent liés à chaque bien.',
      unchanged: 'L’immeuble n’a pas d’adresse. Chaque bien conservera son adresse actuelle.',
      address: 'Adresse de l’immeuble', copied: 'L’immeuble reprendra l’adresse du premier bien sélectionné, « {name} ».',
      ownAddress: 'Utiliser une adresse propre à ce bien', apply: 'Appliquer l’adresse de l’immeuble aux biens sélectionnés',
      replace: 'Leurs adresses actuelles seront remplacées et suivront les prochaines modifications de l’adresse de l’immeuble.',
      distribution: 'Les tantièmes proposés suivent les surfaces ou, si une surface manque, une répartition égale. Vous pouvez les modifier.', reset: 'Recalculer sur 1 000',
      history: 'La nouvelle répartition s’applique aussi aux dépenses et échéances d’emprunt déjà réparties.',
      open: 'Voir l’immeuble', let: '{count} biens sur {total} avec un bail actif', shared: 'Documents communs', attach: 'Associer des documents existants', missing: 'Immeuble indisponible', noLoans: 'Aucun emprunt associé', noDocs: 'Aucun document associé', scope: 'Seuls les montants affectés à ces lots sont inclus. Le capital restant dû est indiqué pour chaque emprunt entier.',
      title: 'Immeuble', add: 'Ajouter un immeuble', edit: 'Modifier l\'immeuble', all: '{name} (tout l\'immeuble)', lots: 'Lots de l\'immeuble', others: 'Autres biens',
      help: 'Pour un immeuble loué par lots : appartements, commerces, parkings... Chaque lot a son bail et son résultat. Ce qui concerne tout l\'immeuble (achat, emprunt, travaux, assurance, taxe foncière) se saisit une seule fois, puis est réparti selon les tantièmes.',
      share: 'Tantièmes', share_help: 'Comme dans un état descriptif de division, par exemple sur 1000. Sans aucun tantième, les surfaces sont utilisées si elles sont toutes connues, sinon les parts sont égales. Un changement s\'applique aussi à ce qui a déjà été réparti.',
      place: 'Bien ou immeuble', part: '{part} % de l\'immeuble', empty: 'Il n\'y a plus de lot dans cet immeuble.'
    }
  },
  sharekey: { automatic: 'Suit les lots de l\'immeuble' },
  error: {
    codes: {
      key_building: 'Cette clé suit les lots de son immeuble : changez plutôt leurs tantièmes.', building_used: 'L\'immeuble contient encore des lots : supprimez-les, ou sortez-les de l\'immeuble.',
      building_shared: 'Des opérations ou des emprunts sont déjà répartis dans cet immeuble : le lot doit y rester.'
    }
  }
}

export default { en, fr }
