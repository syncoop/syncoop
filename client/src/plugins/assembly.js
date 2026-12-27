/** Names of the agendas ready to complete, see server/services/assemblytemplates.js. */
const en = {
  meeting: {
    templates: {
      complete: 'The texts are in French. Complete what is between brackets, and check each item with your situation.',
      'fr-annual': { label: 'Annual assembly: general case', help: 'Accounts, budget, works fund, property manager, council and thresholds. Remove the property manager and the council when their mandate goes on.' },
      'fr-volunteer': { label: 'Annual assembly: small condominium with a volunteer manager', help: 'The short version, managed by a co-owner. A council is optional up to 5 lots (homes, offices, shops) or under €15,000 of average budget; above, add its election.' },
      'fr-cooperative': { label: 'Annual assembly: cooperative management', help: 'The assembly elects the council, which then elects the manager among its members: there is no vote on the manager.' },
      'fr-old': { label: 'Annual assembly: building over 15 years old', help: 'For homes: adds the collective energy diagnosis and the multi-year works plan. Remove what is already done.' },
      'fr-first': { label: 'First assembly of a new building', help: 'Within the year of the provisional manager: keep them or choose another one, elect the council, vote the first budget.' },
      'fr-works': { label: 'Maintenance works (roof, façade, networks)', help: 'For the works needed to preserve the building. Improvements need the absolute majority: change it in each item.' },
      'fr-energy': { label: 'Energy renovation', help: 'Insulation, heating, ventilation: works, financing, collective loan and public aids.' },
      'fr-urgent': { label: 'Urgent works already started', help: 'The manager has to call this assembly immediately after urgent works.' },
      'fr-syndic': { label: 'Change of property manager', help: 'Ends the mandate early and appoints another manager. Ending it needs serious grounds: have them checked first.' },
      'fr-cooperative-start': { label: 'Switch to a cooperative management', help: 'Adopts the cooperative form and elects the council, which then elects the manager. The rules of the condominium must not forbid it.' },
      'fr-rules': { label: 'Change of the rules of the condominium', help: 'Legal adaptation, and use of the common parts. What touches the private parts or the destination of the building needs unanimity.' },
      'fr-tourism': { label: 'Forbid tourist rentals', help: 'Only for secondary homes, and if the rules already forbid commercial activities in the other lots. Otherwise, unanimity.' },
      'fr-sale': { label: 'Sale of a common part', help: 'Attic, corridor, caretaker\'s lodge... Unanimity if the building needs it to keep its destination.' },
      'fr-private-works': { label: 'Works of a co-owner on the common parts', help: 'Paid by the co-owner. If they take over or destroy a common part, use the double majority.' },
      'fr-charging': { label: 'Charging points for electric cars', help: 'Study, collective equipment, or agreement with an operator: keep what applies.' },
      'fr-lawsuit': { label: 'Legal action', help: 'Not needed to recover unpaid charges, nor to defend the condominium.' }
    }
  },
  error: {
    codes: {
      assembly_incomplete: 'Complete what is between brackets in the agenda first, or remove the item: {label}'
    }
  }
}

const fr = {
  meeting: {
    templates: {
      complete: 'Complétez ce qui est entre crochets, et vérifiez chaque point selon votre situation.',
      'fr-annual': { label: 'Assemblée annuelle : cas général', help: 'Comptes, budget, fonds de travaux, syndic, conseil syndical et seuils. Retirez le syndic et le conseil syndical si leur mandat continue.' },
      'fr-volunteer': { label: 'Assemblée annuelle : petite copropriété, syndic bénévole', help: 'La version courte, gérée par un copropriétaire. Le conseil syndical est facultatif jusqu\'à 5 lots (logements, bureaux, commerces) ou sous 15 000 € de budget moyen ; au-delà, ajoutez son élection.' },
      'fr-cooperative': { label: 'Assemblée annuelle : syndicat coopératif', help: 'L\'assemblée élit le conseil syndical, qui élit ensuite le syndic parmi ses membres : il n\'y a pas de vote sur le syndic.' },
      'fr-old': { label: 'Assemblée annuelle : immeuble de plus de 15 ans', help: 'Pour l\'habitation : ajoute le DPE collectif et le plan pluriannuel de travaux. Retirez ce qui est déjà fait.' },
      'fr-first': { label: 'Première assemblée d\'un immeuble neuf', help: 'Dans l\'année du syndic provisoire : le maintenir ou en choisir un autre, élire le conseil syndical, voter le premier budget.' },
      'fr-works': { label: 'Travaux d\'entretien (toiture, façade, réseaux)', help: 'Pour les travaux nécessaires à la conservation de l\'immeuble. Une amélioration demande la majorité absolue : changez-la dans chaque point.' },
      'fr-energy': { label: 'Rénovation énergétique', help: 'Isolation, chauffage, ventilation : travaux, financement, emprunt collectif et aides.' },
      'fr-urgent': { label: 'Travaux urgents déjà engagés', help: 'Le syndic doit convoquer cette assemblée immédiatement après des travaux urgents.' },
      'fr-syndic': { label: 'Changement de syndic', help: 'Met fin au mandat avant son terme et désigne un autre syndic. La révocation demande des motifs graves : faites-les vérifier avant.' },
      'fr-cooperative-start': { label: 'Passage en syndicat coopératif', help: 'Adopte la forme coopérative et élit le conseil syndical, qui élit ensuite le syndic. Le règlement ne doit pas l\'interdire.' },
      'fr-rules': { label: 'Modification du règlement de copropriété', help: 'Mise en conformité, et usage des parties communes. Ce qui touche aux parties privatives ou à la destination de l\'immeuble demande l\'unanimité.' },
      'fr-tourism': { label: 'Interdiction des meublés de tourisme', help: 'Seulement pour les résidences secondaires, et si le règlement interdit déjà les activités commerciales dans les lots non prévus pour. Sinon, unanimité.' },
      'fr-sale': { label: 'Vente d\'une partie commune', help: 'Combles, couloir, loge... Unanimité si la destination de l\'immeuble en dépend.' },
      'fr-private-works': { label: 'Travaux d\'un copropriétaire sur les parties communes', help: 'À ses frais. S\'ils s\'approprient ou détruisent une partie commune, choisissez la double majorité.' },
      'fr-charging': { label: 'Bornes de recharge pour véhicules électriques', help: 'Étude, équipement collectif ou convention avec un opérateur : gardez ce qui s\'applique.' },
      'fr-lawsuit': { label: 'Action en justice', help: 'Inutile pour recouvrer des charges impayées, ou pour défendre le syndicat.' }
    }
  },
  error: {
    codes: {
      assembly_incomplete: 'Complétez d\'abord ce qui est entre crochets dans l\'ordre du jour, ou retirez le point : {label}'
    }
  }
}

export default { en, fr }
