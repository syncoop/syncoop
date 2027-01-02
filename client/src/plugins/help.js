/** Texts of the help page: the questions by theme, below the first steps. */
const en = {
  help: {
    start: 'First steps',
    questions: 'Questions',
    search: 'Search in the help',
    nothing: 'No answer for this search.',
    open: 'Open the page',
    groups: { professional: 'Agencies and agents', accounts: 'Accounts', rentals: 'Rentals', life: 'Assemblies and daily life', messages: 'Letters and signatures', member: 'Co-owners, associates and tenants', account: 'My account and my data' },
    topics: {
      activities: { title: 'What does an agency team see?', text: 'Choose sales, letting, rental management or condominium management in the professional organisation. Assign portfolios in Team. Agents see their assigned commercial records.' },
      website: { title: 'Publish an agency website', text: 'In Public website, select the services, public contact details and listings. Enable the website to share its link. Website enquiries appear in the inbox.' },
      conversations: { title: 'Where do I reply?', text: 'All properties shows group messages and your own private threads. Reply to client portal messages in the portal tab. Website enquiries are answered by email.' },
      keys: { title: 'Divide an expense between some owners only', text: 'In the details of the condominium, create a share key with the estates concerned, for a lift or a staircase for example. Then choose it in the budget or the expense. An expense can also be divided with the meters.' },
      fundings: { title: 'Loans, subsidies and works fund', text: 'In the budgets and expenses, the tab of the loans and subsidies follows what is expected, received and paid back. What the owners are called for is reduced by it.' },
      closing: { title: 'Close a year', text: 'Check the entries which are not confirmed, then close the year in the accounting. The difference between the calls and the actual expenses is divided between the owners. The approval by the assembly is recorded afterwards, and changes no entry.' },
      statements: { title: 'Balance sheet and result', text: 'They are on the page of the accounting year. Before the closing, the document is marked as provisional and shows what is expected.' },
      result: { title: 'Balance sheet, result and closing', text: 'The page of the result has the balance sheet and the income statement, with a forecast while the year is not closed. Close the year there, then allocate the result.' },
      bank: { title: 'Import the bank statements', text: 'Choose the file given by your bank. Each line is compared with what is expected: check the proposal, then confirm it. Nothing is recorded without you. With Qonto, a key is enough to read the account several times a day.' },
      invoices: { title: 'Fill in an expense from its invoice', text: 'Give a PDF or a photo when you add an expense: the supplier, the date and the amounts are read, and you check them. A warning appears if the invoice seems already recorded.' },
      late: { title: 'Claim a late payment', text: 'The page of the late payments proposes the next step: reminder, formal notice, then interest and costs when the law allows them. Nothing is sent without your action. A text message is possible if a provider is connected and the number is a mobile one.' },
      lease: { title: 'Write a lease', text: 'In "Rentals", use the icon of the contract in front of the tenant. The page of the lease has the other documents too: contract, inspection of the premises, guarantee and receipts. The contract depends on the kind of lease. It is a model: read it before the signature.' },
      revision: { title: 'Update a rent, or settle the charges', text: 'In "Rentals", use "Update the rent and the charges". The task appears on the anniversary: the index of INSEE is found, the new rent is calculated, and the letter is prepared. The expenses of the last year help to choose the new provision. The rent of a dwelling of class F or G is not increased.' },
      aid: { title: 'Follow a housing benefit', text: 'Tick the housing benefit in the lease. Syncoop then gives the July rent to declare each year, tells when unpaid rents must be reported, and separates the part of the Caf or MSA when it pays you directly. You make the declarations yourself, on their website.' },
      rural: { title: 'Rent land to a farmer', text: 'Choose the rural lease: Syncoop follows the rents, the national index and the date before which a notice must be given. It does not write the contract.' },
      building: { title: 'A building with several units', text: 'Add a building instead of a property, with its flats, shops and parkings. The price, the loan and the common expenses are divided between them, and each one has its own lease.' },
      joint: { title: 'Several owners of the same property', text: 'Add each owner with their part. The leases name all of them, the taxes are calculated for each person, and the accounts between owners show who paid or received too much.' },
      jointestate: { title: 'An estate with several owners', text: 'On the page of the estate, add the joint owners, then their common representative: this person is convened and votes.' },
      assembly: { title: 'Prepare an assembly', text: 'Create it from a model of agenda, complete it, then publish it. The tab of the steps gives each deadline: letters, supporting documents, votes, minutes. The votes can be recorded in the room, by correspondence or by a representative.' },
      sciassembly: { title: 'Prepare an assembly', text: 'Create it with its agenda, then publish it. The tab of the steps gives each deadline: letters, accounts, votes, minutes.' },
      sale: { title: 'Sell an estate', text: 'On the page of the estate, the tab of the sale prepares the figures before the promise, the statement for the notary, its fee, and the opposition to the price if the seller leaves with a debt. Then change the owner, and separate the accounts of the seller and the buyer.' },
      matters: { title: 'Incidents, quotes and works', text: 'A reported problem becomes a file with its messages, photos, quotes and supplier. The larger works go in the works plan, then on the agenda of an assembly.' },
      halo: { title: 'What does the halo of the logo mean?', text: 'It shines when nothing important is left: first steps done, no late payment, and no urgent task. The optional steps do not count.' },
      mail: { title: 'Send a letter', text: 'Write a letter or choose a document, then its recipients. You can print it, hand it over, or send it with a provider if one is connected. The cost is shown before you order.' },
      signature: { title: 'Have a document signed', text: 'Two ways: on paper, or on a screen. The signature drawn here is a simple one. For a stronger proof, connect a signature provider in the settings of the organisation.' },
      modules: { title: 'Connect a bank, a letter or a signature provider', text: 'They are always optional. The administrator turns the modules on, then each organisation adds its own account in its settings, and pays for its own use.' },
      balance: { title: 'See what I owe', text: 'The dashboard of the condominium shows the balance of each of your estates. The co-owners see the balances of each other, unless the manager chose to hide them.' },
      vote: { title: 'Vote, or give my vote to somebody', text: 'Open the assembly: you can say if you come, choose a representative, vote by correspondence, or vote once the session is open.' },
      report: { title: 'Report a problem', text: 'In the incidents and works, describe it and add photos. The manager answers there, and you are told about what happens next.' },
      security: { title: 'Sign in without a password, or in two steps', text: 'In the security of your account, add a passkey (fingerprint, face or code of your device), or turn on the second step with an application or an email.' },
      drive: { title: 'Keep a copy of my documents', text: 'Your documents can be copied to your own drive, such as Google Drive, OneDrive, Nextcloud or kDrive, when this site offers it. An organisation can have its own copy too, from its settings.' },
      data: { title: 'Get or delete my data', text: 'Your account has a page to download what concerns you, or to delete the account. What the law asks to keep, such as the accounts, stays.' },
      limits: { title: 'What does Syncoop not do?', text: 'It prepares documents and figures, but does not send your tax returns, and does not replace an accountant or a lawyer. An error or a question? The manager of your organisation is the first person to ask.' }
    }
  }
}

const fr = {
  help: {
    start: 'Premiers pas',
    questions: 'Questions',
    search: 'Rechercher dans l\'aide',
    nothing: 'Aucune réponse pour cette recherche.',
    open: 'Ouvrir la page',
    groups: { professional: 'Agences et mandataires', accounts: 'Comptes', rentals: 'Locations', life: 'Assemblées et vie courante', messages: 'Courriers et signatures', member: 'Copropriétaires, associés et locataires', account: 'Mon compte et mes données' },
    topics: {
      activities: { title: 'Que voit mon équipe ?', text: 'Dans une organisation professionnelle, activez la transaction, la mise en location, la gestion locative ou le syndic. Attribuez les portefeuilles dans Équipe. Les mandataires retrouvent les fiches commerciales qui leur sont confiées.' },
      website: { title: 'Publier une vitrine d’agence', text: 'Dans Site vitrine, renseignez les coordonnées publiques et choisissez les fiches à présenter. Activez le site et partagez son adresse. Les demandes arrivent dans la boîte de réception.' },
      conversations: { title: 'Où répondre aux clients ?', text: 'Tous les biens regroupe les messages collectifs et vos échanges privés. Répondez aux clients invités dans Portail client et aux visiteurs par e-mail dans Vitrine.' },
      keys: { title: 'Répartir une dépense entre certains copropriétaires', text: 'Dans les détails de la copropriété, créez une clé de répartition avec les lots concernés, pour un ascenseur ou un escalier par exemple. Choisissez-la ensuite dans le budget ou la dépense. Une dépense peut aussi se répartir selon les compteurs.' },
      fundings: { title: 'Emprunts, subventions et fonds de travaux', text: 'Dans les budgets et dépenses, l\'onglet des emprunts et subventions suit ce qui est attendu, reçu et remboursé. Ce qui est demandé aux copropriétaires est réduit d\'autant.' },
      closing: { title: 'Clôturer un exercice', text: 'Vérifiez les écritures non confirmées, puis clôturez l\'exercice dans la comptabilité. L\'écart entre les appels et les dépenses réelles est réparti entre les copropriétaires. L\'approbation par l\'assemblée s\'enregistre ensuite, et ne change aucune écriture.' },
      statements: { title: 'Bilan et compte de résultat', text: 'Ils sont sur la page de l\'exercice comptable. Avant la clôture, le document est marqué comme provisoire et montre ce qui est prévu.' },
      result: { title: 'Bilan, compte de résultat et clôture', text: 'La page du résultat contient le bilan et le compte de résultat, avec un prévisionnel tant que l\'exercice n\'est pas clôturé. Clôturez-y l\'exercice, puis affectez le résultat.' },
      bank: { title: 'Importer les relevés bancaires', text: 'Choisissez le fichier donné par votre banque. Chaque ligne est comparée à ce qui est attendu : vérifiez la proposition, puis confirmez-la. Rien n\'est enregistré sans vous. Avec Qonto, une clé suffit pour lire le compte plusieurs fois par jour.' },
      invoices: { title: 'Remplir une dépense depuis sa facture', text: 'Donnez un PDF ou une photo en ajoutant une dépense : le fournisseur, la date et les montants sont lus, et vous les vérifiez. Un avertissement apparaît si la facture semble déjà enregistrée.' },
      late: { title: 'Réclamer un impayé', text: 'La page des impayés propose l\'étape suivante : relance, mise en demeure, puis intérêts et frais quand la loi les permet. Rien ne part sans votre action. Un SMS est possible si un prestataire est connecté et si le numéro est un portable.' },
      lease: { title: 'Rédiger un bail', text: 'Dans « Locations », utilisez l\'icône du contrat en face du locataire. La page du bail contient aussi les autres documents : contrat, état des lieux, cautionnement et quittances. Le contrat dépend du type de bail. C\'est un modèle : relisez-le avant la signature.' },
      revision: { title: 'Actualiser un loyer, ou régulariser les charges', text: 'Dans « Locations », utilisez « Actualiser le loyer et les charges ». La tâche apparaît à la date anniversaire : l\'indice de l\'Insee est trouvé, le nouveau loyer est calculé, et la lettre est préparée. Les dépenses de l\'année passée aident à choisir la nouvelle provision. Le loyer d\'un logement classé F ou G n\'est pas augmenté.' },
      aid: { title: 'Suivre une aide au logement', text: 'Cochez l\'aide au logement dans le bail. Syncoop donne alors chaque année le loyer de juillet à déclarer, prévient quand des impayés doivent être signalés, et sépare la part de la Caf ou de la MSA quand elle vous est versée directement. Vous faites les déclarations vous-même, sur leur site.' },
      rural: { title: 'Louer des terres à un agriculteur', text: 'Choisissez le bail rural : Syncoop suit les loyers, l\'indice national des fermages et la date limite pour donner congé. Il ne rédige pas le contrat.' },
      building: { title: 'Un immeuble avec plusieurs lots', text: 'Ajoutez un immeuble au lieu d\'un bien, avec ses appartements, commerces et parkings. Le prix, l\'emprunt et les dépenses communes sont répartis entre eux, et chacun a son propre bail.' },
      joint: { title: 'Un bien en indivision', text: 'Ajoutez chaque propriétaire avec sa part. Les baux les nomment tous, l\'impôt est calculé par personne, et les comptes entre propriétaires montrent qui a trop payé ou trop reçu.' },
      jointestate: { title: 'Un lot en indivision', text: 'Sur la page du lot, ajoutez les indivisaires, puis leur mandataire commun : c\'est cette personne qui est convoquée et qui vote.' },
      assembly: { title: 'Préparer une assemblée', text: 'Créez-la depuis un modèle d\'ordre du jour, complétez-la, puis publiez-la. L\'onglet des étapes donne chaque date limite : convocations, pièces justificatives, votes, procès-verbal. Les votes s\'enregistrent en séance, par correspondance ou par un mandataire.' },
      sciassembly: { title: 'Préparer une assemblée', text: 'Créez-la avec son ordre du jour, puis publiez-la. L\'onglet des étapes donne chaque date limite : convocations, comptes, votes, procès-verbal.' },
      sale: { title: 'Vendre un lot', text: 'Sur la page du lot, l\'onglet Vente prépare le pré-état daté, l\'état daté pour le notaire, ses honoraires, et l\'opposition au prix si le vendeur part avec une dette. Changez ensuite le propriétaire, et séparez les comptes du vendeur et de l\'acquéreur.' },
      matters: { title: 'Incidents, devis et travaux', text: 'Un problème signalé devient un dossier avec ses messages, ses photos, ses devis et son fournisseur. Les travaux plus importants vont dans le plan de travaux, puis à l\'ordre du jour d\'une assemblée.' },
      halo: { title: 'Que veut dire l\'auréole du logo ?', text: 'Elle brille quand il ne reste rien d\'important : premiers pas terminés, aucun impayé et aucune tâche urgente. Les étapes facultatives ne comptent pas.' },
      mail: { title: 'Envoyer un courrier', text: 'Écrivez une lettre ou choisissez un document, puis ses destinataires. Vous pouvez l\'imprimer, le remettre en main propre, ou l\'envoyer par un prestataire s\'il y en a un de connecté. Le coût est affiché avant la commande.' },
      signature: { title: 'Faire signer un document', text: 'Au choix : sur papier, ou sur un écran. La signature dessinée ici est une signature simple. Pour une preuve plus forte, connectez un prestataire de signature dans les paramètres de l\'organisation.' },
      modules: { title: 'Connecter une banque, un service de courrier ou de signature', text: 'C\'est toujours facultatif. L\'administrateur active les modules, puis chaque organisation ajoute son propre compte dans ses paramètres, et paie son propre usage.' },
      balance: { title: 'Voir ce que je dois', text: 'Le tableau de bord de la copropriété affiche le solde de chacun de vos lots. Les copropriétaires voient les soldes des autres, sauf si le gestionnaire a choisi de les masquer.' },
      vote: { title: 'Voter, ou donner mon pouvoir', text: 'Ouvrez l\'assemblée : vous pouvez dire si vous venez, choisir un mandataire, voter par correspondance, ou voter une fois la séance ouverte.' },
      report: { title: 'Signaler un problème', text: 'Dans les incidents et travaux, décrivez-le et ajoutez des photos. Le gestionnaire y répond, et vous êtes informé de la suite.' },
      security: { title: 'Se connecter sans mot de passe, ou en deux étapes', text: 'Dans la sécurité de votre compte, ajoutez une clé d\'accès (empreinte, visage ou code de votre appareil), ou activez la deuxième étape avec une application ou un e-mail.' },
      drive: { title: 'Garder une copie de mes documents', text: 'Vos documents peuvent être copiés sur votre propre drive, comme Google Drive, OneDrive, Nextcloud ou kDrive, si ce site le propose. Une organisation peut aussi avoir sa copie, depuis ses paramètres.' },
      data: { title: 'Récupérer ou supprimer mes données', text: 'Votre compte a une page pour télécharger ce qui vous concerne, ou pour supprimer le compte. Ce que la loi demande de garder, comme la comptabilité, reste.' },
      limits: { title: 'Que ne fait pas Syncoop ?', text: 'Il prépare des documents et des montants, mais n\'envoie pas vos déclarations fiscales, et ne remplace ni un comptable ni un avocat. Une erreur ou une question ? Le gestionnaire de votre organisation est la première personne à contacter.' }
    }
  }
}

export default { en, fr }
