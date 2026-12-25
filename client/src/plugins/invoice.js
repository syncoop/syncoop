/** Texts about the files of the invoices of the suppliers, and their reading. */
const en = {
  invoice: {
    title: 'Invoice',
    file: 'File of the invoice (PDF or photo)',
    help: 'The document is read on this server, and sent to nobody. It is kept with the expense, and only the managers can open it.',
    external: 'Reading: the document is sent to {name}, a service of {company}, which can process it outside the European Union. {left} document(s) left this month.',
    external_limit: '{name} already read all the documents of this month: the next ones are read on this server, and sent to nobody.',
    local: 'Read it on this server only, without sending it',
    read: 'Read the invoice',
    from: 'From an invoice',
    open: 'Open the invoice',
    detach: 'Use another file',
    none: 'No file.',
    draft: 'The operation stays to confirm, until it is paid.',
    duplicate: 'This invoice may already be recorded: {type} “{label}”, {date}, {amount}.',
    types: { expense: 'expense', operation: 'operation', einvoice: 'electronic invoice received' },
    credit: 'This is a credit note: the amount is not filled in. Record it with the refund of the supplier.',
    currency: 'The amounts are in {currency}: enter what was paid in euros.',
    missing: 'Not found: {fields}.',
    fields: { supplier: 'supplier', number: 'number', date: 'date', total: 'amount' },
    sources: {
      electronic: 'Read from the electronic data of the invoice. Check it before saving.',
      text: 'Read from the text of the document. There can be mistakes: check everything before saving.',
      photo: 'Read from the picture of the document. Mistakes are frequent: check everything before saving, digit by digit.',
      external: 'Read by an external service. There can be mistakes: check everything before saving.'
    },
    notices: {
      limit: 'The documents of this month are used up: it was read on this server.',
      pages: 'This document is too long for the external service: it was read on this server.',
      failed: 'The external service did not answer as expected: it was read on this server.'
    },
    duedate: 'To pay before: {date}.',
    iban: 'IBAN written on the invoice: {iban}. Before the first payment, check it with the supplier, by phone.'
  },
  error: {
    codes: {
      invoice_type: 'Only the PDF files and the JPEG or PNG photos are accepted.',
      invoice_photo: 'This photo is too large, or damaged.',
      invoice_pdf: 'This PDF is damaged, or needs a password.',
      invoice_unreadable: 'This document cannot be read: enter the invoice by hand.',
      invoice_busy: 'Too many documents are being read. Try again in a minute.'
    }
  }
}

const fr = {
  invoice: {
    title: 'Facture',
    file: 'Fichier de la facture (PDF ou photo)',
    help: 'Le document est lu sur ce serveur, et n\'est envoyé à personne. Il est conservé avec la dépense, et seuls les gestionnaires peuvent l\'ouvrir.',
    external: 'Lecture : le document est envoyé à {name}, un service de {company}, qui peut le traiter hors de l\'Union européenne. Encore {left} document(s) ce mois-ci.',
    external_limit: '{name} a déjà lu tous les documents de ce mois : les suivants sont lus sur ce serveur, et ne sont envoyés à personne.',
    local: 'Le lire uniquement sur ce serveur, sans l\'envoyer',
    read: 'Lire la facture',
    from: 'Depuis une facture',
    open: 'Ouvrir la facture',
    detach: 'Utiliser un autre fichier',
    none: 'Aucun fichier.',
    draft: 'L\'opération reste à confirmer, jusqu\'à son paiement.',
    duplicate: 'Cette facture est peut-être déjà enregistrée : {type} « {label} », {date}, {amount}.',
    types: { expense: 'dépense', operation: 'opération', einvoice: 'facture électronique reçue' },
    credit: 'C\'est un avoir : le montant n\'est pas rempli. Enregistrez-le avec le remboursement du fournisseur.',
    currency: 'Les montants sont en {currency} : saisissez ce qui a été payé en euros.',
    missing: 'Non trouvé : {fields}.',
    fields: { supplier: 'fournisseur', number: 'numéro', date: 'date', total: 'montant' },
    sources: {
      electronic: 'Lu dans les données électroniques de la facture. Vérifiez avant d\'enregistrer.',
      text: 'Lu dans le texte du document. Des erreurs sont possibles : vérifiez tout avant d\'enregistrer.',
      photo: 'Lu sur l\'image du document. Les erreurs sont fréquentes : vérifiez tout avant d\'enregistrer, chiffre par chiffre.',
      external: 'Lu par un service externe. Des erreurs sont possibles : vérifiez tout avant d\'enregistrer.'
    },
    notices: {
      limit: 'Les documents de ce mois sont épuisés : il a été lu sur ce serveur.',
      pages: 'Ce document est trop long pour le service externe : il a été lu sur ce serveur.',
      failed: 'Le service externe n\'a pas répondu comme prévu : il a été lu sur ce serveur.'
    },
    duedate: 'À payer avant le {date}.',
    iban: 'IBAN écrit sur la facture : {iban}. Avant le premier paiement, vérifiez-le par téléphone auprès du fournisseur.'
  },
  error: {
    codes: {
      invoice_type: 'Seuls les fichiers PDF et les photos JPEG ou PNG sont acceptés.',
      invoice_photo: 'Cette photo est trop grande, ou abîmée.',
      invoice_pdf: 'Ce PDF est abîmé, ou demande un mot de passe.',
      invoice_unreadable: 'Ce document ne peut pas être lu : saisissez la facture à la main.',
      invoice_busy: 'Trop de documents sont en cours de lecture. Réessayez dans une minute.'
    }
  }
}

export default { en, fr }
