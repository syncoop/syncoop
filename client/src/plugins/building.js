/** Texts of the buildings with several properties, of a company or of an owner. */
const en = {
  sci: {
    building: {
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
