import { useOfficeText, downloadFile } from './officeText'
import api from '@/services/HOAService'

export const activities = ['syndic', 'management', 'letting', 'sales']
const names = {
  availableSlot: ['Créneau libre', 'Available slot'],
  serviceFee: ['Honoraires ponctuels', 'One-off fee'], serviceRef: ['Référence unique de la prestation', 'Unique service reference'],
  term: ['Renouveler ou résilier', 'Renew or terminate'],
  sales: ['Transaction immobilière', 'Property sales'], sale: ['Ventes', 'Sales'], prospect: ['Prospects', 'Leads'],
  origin: ['Origine du contact', 'Lead source'], intervention: ['Interventions', 'Maintenance'], viewing: ['Visites locatives', 'Rental viewings'],
  contacted: ['Contact établi', 'Contacted'], valuation: ['Estimation', 'Valuation'], proposal: ['Proposition', 'Proposal'],
  won: ['Mandat gagné', 'Won'], lost: ['Perdu', 'Lost'], marketed: ['En vente', 'On market'], offer: ['Offre', 'Offer'],
  agreement: ['Compromis', 'Preliminary agreement'], deed: ['Acte signé', 'Deed signed'], scheduled: ['Planifiée', 'Scheduled'],
  confirmed: ['Confirmée', 'Confirmed'], cancelled: ['Annulée', 'Cancelled'], quote: ['Devis', 'Quote'], approved: ['Approuvée', 'Approved'],
  vatRate: ['TVA incluse dans les honoraires (%)', 'VAT included in fees (%)'], retention: ['Réserve de trésorerie (€)', 'Cash reserve (€)'],
  opening: ['Solde de reprise', 'Opening balance'],
  collect: ['Prélèvement des honoraires', 'Fee withdrawal'], collected: ['Honoraires prélevés', 'Withdrawn fees'], tenant: ['Bail locatif', 'Lease'],
  syndic: ['Syndic', 'Condominiums'], management: ['Gestion locative', 'Rental management'], letting: ['Mise en location', 'Letting'],
  task: ['Agenda et tâches', 'Schedule and tasks'], contact: ['Contacts', 'Contacts'], mandate: ['Mandats locatifs', 'Management mandates'],
  listing: ['Annonces', 'Listings'], candidate: ['Candidatures', 'Applications'], message: ['Messagerie', 'Messages'],
  open: ['En cours', 'Open'], closed: ['Clôturé', 'Closed'], done: ['Terminé', 'Done'], new: ['Reçue', 'Received'],
  visit: ['Visite', 'Viewing'], accepted: ['Acceptée', 'Accepted'], declined: ['Refusée', 'Declined'],
  receipt: ['Encaissement', 'Receipt'], expense: ['Dépense', 'Expense'], reserve: ['Préparer le reversement', 'Prepare transfer'],
  cancel: ['Annuler la réservation', 'Cancel reservation'], settle: ['Confirmer le virement effectué', 'Confirm completed transfer'],
  reverse: ['Extourne', 'Reversal'], cost: ['Coût interne', 'Internal cost'], settings: ['Configurer l’agence', 'Agency settings'],
  available: ['Disponible', 'Available'], fees: ['Honoraires TTC', 'Fees incl. tax'], margin: ['Marge indicative', 'Indicative margin'],
  pending: ['Réservé', 'Reserved'], bank: ['Banque', 'Bank'], property: ['Bien', 'Property'], person: ['Responsable', 'Assigned to'],
  activities: ['Activités', 'Activities'], brand: ['Nom du portail', 'Portal name'], color: ['Couleur', 'Colour'], phone: ['Téléphone', 'Phone'],
  label: ['Intitulé', 'Title'], reference: ['Référence bancaire unique', 'Unique bank reference'], date: ['Date', 'Date'], time: ['Heure', 'Time'],
  end: ['Fin du mandat', 'End date'], basisPoints: ['Honoraires TTC sur le loyer encaissé hors charges (%)', 'Fees on rent excluding charges (%)'],
  amount: ['Montant (€)', 'Amount (€)'], rent: ['Loyer (€)', 'Rent (€)'], charges: ['Dont charges (€)', 'Including charges (€)'], note: ['Description', 'Description']
}
export function useAgency () {
  const office = useOfficeText()
  const name = key => names[key] ? office.tr(...names[key]) : key
  return { ...office, name, money: cents => office.euro(cents / 100) }
}
export async function statement (mandate, hoa, month) {
  downloadFile(await api.agencyStatement(hoa, mandate._id, month), mandate.label + (month ? '-' + month : '') + '.pdf')
}
