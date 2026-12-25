/** Letters which are often needed. The words between braces are replaced: see `fill` of LetterService. The manager can change everything. */
export const models = {
  fr: [
    { key: 'free', subject: '', text: 'Madame, Monsieur,\n\n\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'works', subject: 'Travaux à venir', text: 'Madame, Monsieur,\n\nDes travaux auront lieu du ........ au ........ : ........\n\nIls peuvent causer du bruit et gêner le passage. Nous vous prions de nous en excuser.\n\nPour toute question, vous pouvez nous écrire.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'access', subject: 'Accès à {lieu}', text: 'Madame, Monsieur,\n\nUne entreprise doit intervenir le ........ entre ........ et ........ : ........\n\nMerci de permettre l\'accès à {lieu} ce jour-là, ou de nous indiquer qui peut le faire.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'cut', subject: 'Coupure d\'eau', text: 'Madame, Monsieur,\n\nL\'eau sera coupée le ........ de ........ à ........, pour la raison suivante : ........\n\nPensez à fermer vos robinets avant de vous absenter.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'noise', subject: 'Troubles du voisinage', text: 'Madame, Monsieur,\n\nPlusieurs personnes nous ont signalé les faits suivants, qui concernent {lieu} : ........\n\nChacun doit pouvoir vivre au calme, le jour comme la nuit. Nous vous demandons de faire le nécessaire pour que cela cesse.\n\nSi la situation est différente, merci de nous donner votre version des faits.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'insurance', subject: 'Attestation d\'assurance', text: 'Madame, Monsieur,\n\nMerci de nous transmettre votre attestation d\'assurance en cours de validité pour {lieu}.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' },
    { key: 'welcome', subject: 'Bienvenue', text: 'Madame, Monsieur,\n\nBienvenue. Vous trouverez les documents, les comptes et les prochaines réunions de {entite} sur Syncoop.\n\nMerci de nous signaler toute erreur dans votre adresse, votre téléphone ou votre e-mail.\n\nVeuillez agréer, Madame, Monsieur, nos salutations distinguées.' }
  ],
  en: [
    { key: 'free', subject: '', text: 'Dear {name},\n\n\n\nYours sincerely,' },
    { key: 'works', subject: 'Works to come', text: 'Dear {name},\n\nSome works will take place from ........ to ........: ........\n\nThey can be noisy and make the access difficult. We apologise for it.\n\nPlease write to us if you have any question.\n\nYours sincerely,' },
    { key: 'access', subject: 'Access to {place}', text: 'Dear {name},\n\nA company has to come on ........ between ........ and ........: ........\n\nPlease let it access {place} on that day, or tell us who can do it.\n\nYours sincerely,' },
    { key: 'cut', subject: 'Water cut', text: 'Dear {name},\n\nThe water will be cut on ........ from ........ to ........, for this reason: ........\n\nPlease close your taps before you leave.\n\nYours sincerely,' },
    { key: 'noise', subject: 'Disturbance', text: 'Dear {name},\n\nSeveral people told us about these facts, which concern {place}: ........\n\nEverybody must be able to live quietly, day and night. Please do what is needed to stop it.\n\nIf the situation is different, please tell us your version of the facts.\n\nYours sincerely,' },
    { key: 'insurance', subject: 'Insurance certificate', text: 'Dear {name},\n\nPlease send us your current insurance certificate for {place}.\n\nYours sincerely,' },
    { key: 'welcome', subject: 'Welcome', text: 'Dear {name},\n\nWelcome. The documents, the accounts and the next meetings of {entity} are on Syncoop.\n\nPlease tell us about any mistake in your address, your phone number or your email address.\n\nYours sincerely,' }
  ]
};
