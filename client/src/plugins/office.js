const labels = {
  enclose: ['Projet de contrat de syndic à joindre', 'Management contract to enclose'],
  encloseHint: ['Le projet sélectionné sera imprimé dans chaque convocation.', 'The selected draft will be included in every letter.'],
  overview: ['Suivi du cabinet', 'Office overview'], workspace: ['Espace agence', 'Agency workspace'],
  restricted: ['Commencer sans accès aux immeubles et attribuer le portefeuille depuis le cabinet', 'Start without building access and assign a portfolio from the office'],
  arrears: ['Impayés', 'Arrears'], processing: ['Factures reçues à traiter', 'Incoming invoices to process'],
  office: ['Cabinet', 'Office'], mandate: ['Mandats', 'Mandates'], extra: ['Prestations', 'Services'], visit: ['Visites', 'Inspections'], dispute: ['Contentieux', 'Disputes'],
  portfolio: ['Portefeuilles', 'Portfolios'], fees: ['Honoraires', 'Fees'], search: ['Rechercher dans le portefeuille', 'Search the portfolio'],
  agent: ['Mandataire immobilier', 'Real estate agent'], standard: ['Accès habituel', 'Standard access'], technical: ['Technique · visites', 'Technical · inspections'], litigation: ['Contentieux uniquement', 'Disputes only'], assistant: ['Assistance · visites et contentieux', 'Assistant · inspections and disputes'],
  all: ['Tous les immeubles', 'All buildings'], cover: ['Remplacement temporaire', 'Temporary cover'], job: ['Périmètre fonctionnel', 'Functional scope'],
  condo: ['Copropriété', 'Condominium'], person: ['Responsable', 'Assigned to'], date: ['Date', 'Date'], title: ['Intitulé', 'Title'], notes: ['Observations', 'Notes'],
  end: ['Fin du mandat', 'End of mandate'], termination: ['Fin anticipée', 'Early termination'], annual: ['Forfait annuel HT (€)', 'Annual fee excl. VAT (€)'],
  interval: ['Périodicité', 'Frequency'], rate: ['TVA (%)', 'VAT (%)'], visits: ['Visites prévues', 'Inspections included'], revision: ['Date de révision', 'Revision date'], revised: ['Nouveau forfait annuel HT (€)', 'New annual fee excl. VAT (€)'],
  handover: ['Transmission au successeur', 'Handover'], assembly: ['AG de désignation', 'Appointing meeting'], documents: ['Pièces liées', 'Linked documents'],
  amount: ['Montant (€)', 'Amount (€)'], costs: ['Frais (€)', 'Costs (€)'], lot: ['Lot', 'Lot'], contact: ['Intervenants', 'Contacts'], follow: ['Prochaine action', 'Next action'],
  open: ['Ouvert', 'Open'], notice: ['Mise en demeure', 'Formal notice'], court: ['Procédure', 'Proceedings'], agreement: ['Accord', 'Agreement'], closed: ['Clôturé', 'Closed'],
  stage: ['Étape', 'Stage'], done: ['Visite effectuée', 'Completed inspection'], checks: ['Points de contrôle', 'Checklist'], payments: ['Échéancier', 'Instalments'], paid: ['Réglé', 'Paid'],
  incidents: ['Incidents et travaux ouverts', 'Open issues and works'], claims: ['Sinistres ouverts', 'Open claims'], renew: ['Fin sous 90 jours', 'Ending within 90 days'], meetings: ['AG en préparation', 'Draft meetings'],
  late: ['Actions en retard', 'Overdue actions'], lots: ['Lots', 'Lots'], buildings: ['Copropriétés', 'Condominiums'], add: ['Ajouter', 'Add'], save: ['Enregistrer', 'Save'],
  history: ['Historique', 'History'], print: ['Imprimer / PDF', 'Print / PDF'], close: ['Fermer', 'Close'], from: ['Début', 'Start'], until: ['Fin', 'End'], empty: ['Aucun résultat', 'No results'],
  pending: ['À facturer HT', 'Due excl. VAT'], issued: ['Transmis ou réservé', 'Submitted or reserved'], due: ['Échéance', 'Due date'], prefix: ['Préfixe', 'Prefix'], first: ['Prochain numéro', 'Next number'],
  send: ['Transmettre les factures', 'Submit invoices'], export: ['Exporter en CSV', 'Export CSV'], incident: ['Créer un incident', 'Create an issue'],
  remaining: ['Solde du dossier', 'Case balance'], error: ['Opération impossible. Vérifiez les dates, les droits et les données, puis actualisez.', 'Unable to proceed. Check dates, permissions and data, then refresh.'],
  refresh: ['Actualiser', 'Refresh'], searchHint: ['Nom, adresse, lot, téléphone, fournisseur, facture, dossier…', 'Name, address, lot, phone, supplier, invoice, case…']
}

export const officeLabels = index => Object.fromEntries(Object.entries(labels).map(([key, pair]) => [key, pair[index]]))
