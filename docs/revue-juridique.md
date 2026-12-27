# Revue juridique

Document pour un avocat. L'application gère des copropriétés et des SCI, pour des bénévoles et des professionnels, avec un accent sur le droit français et alsacien-mosellan. Rien ici n'a encore été vérifié par un professionnel.

## 1. Textes à relire

Les anciennes pages étaient des modèles américains : panier d'achat, publicité par e-mail, licence mondiale et irrévocable sur le contenu des utilisateurs. Elles ne décrivaient pas l'application. De nouveaux projets les remplacent, en français et en anglais, dans `client/src/plugins/legal.js`.

Les trois pages (avec le contrat de sous-traitance) affichent « Projet » tant que `VITE_LEGAL_REVIEWED=true` n'est pas défini dans la configuration du client.

- [ ] Conditions d'utilisation : responsabilité, suspension, droit applicable, tribunaux, clauses pour les consommateurs.
- [ ] Politique de confidentialité : bases légales, durées, destinataires.
- [ ] Mentions légales : la page `/legal` existe, avec les [informations demandées](https://www.simonnetavocat.fr/mentions-legales-dun-site-internet-obligations-sanctions-et-modele/). Elle signale ce que l'exploitant doit encore renseigner (`client/.env.example`).
- [ ] Contrat de sous-traitance (article 28 du RGPD) : projet sur la page `/processing`, sur le plan des [clauses de la CNIL](https://www.cnil.fr/fr/sous-traitance-exemple-de-clauses). À relire en particulier : 48 heures pour signaler une violation, 30 jours pour annoncer un nouveau sous-traitant, pas de transfert hors de l'Union européenne, formation du personnel. L'exploitant doit pouvoir tenir ces engagements.
- [ ] Registre des traitements, et lieu d'hébergement des données : à compléter par l'exploitant.
- [ ] Acceptation des conditions : une case à l'inscription, redemandée quand la version change. La version et la date sont conservées, puis supprimées avec le compte. Faut-il garder cette preuve plus longtemps ?
- [ ] Contrat de sous-traitance : accepté par le créateur de l'organisation, avec la version, la date et son identifiant. Ce bénévole ou gestionnaire a-t-il le pouvoir d'engager le syndicat ?
- [ ] Vente à des consommateurs : médiateur à indiquer (`VITE_LEGAL_MEDIATOR`).

- [ ] « Remise numérique avec preuve » : le nom et les avertissements suffisent-ils à éviter toute confusion avec une lettre recommandée électronique (article L. 101 du code des postes, amende jusqu'à 375 000 € pour une société) ? Voir [l'étude](etude-envois-et-factures.md).
- [ ] Lettres recommandées comprises dans l'offre : contrat du prestataire (envoi pour le compte de clients), mandat donné par la copropriété, responsabilité si une lettre part en retard ou se perd, perte des lettres non utilisées, prestataire à ajouter aux sous-traitants de la page `/processing` (à la suite de `VITE_LEGAL_STORAGE`). L'expéditeur indiqué est bien la copropriété ou la SCI.
- [ ] Offre Pro : un syndic professionnel ne peut pas refacturer librement son logiciel à ses copropriétés (contrat type). Les lettres, elles, sont en principe des frais remboursables.
- [ ] Offre payante (absente par défaut) : conditions de vente à écrire (`PLAN_TERMS_URL`), pouvoir du gestionnaire de commander, rétractation, mentions de la facture (`PLAN_SELLER_NOTE`), pénalités de retard. Un syndic professionnel peut-il la faire payer à la copropriété, ou est-elle comprise dans son forfait ?
- [ ] Assistants IA (désactivés par défaut) : un gestionnaire peut envoyer les noms et les comptes des copropriétaires et des locataires au fournisseur de son assistant, parfois hors de l'Union européenne. L'avertissement affiché et le contrat de sous-traitance suffisent-ils ? Faut-il l'accord de l'assemblée, ou réserver cette connexion à certains gestionnaires ?
- [ ] Lecture des factures : faite sur le serveur par défaut, sans rien envoyer. Si l'exploitant choisit un service externe (`INVOICE_READER`), le document lui est envoyé, parfois hors de l'Union européenne et avec 30 jours de conservation. Le gestionnaire en est averti et peut refuser à chaque document : cela vaut-il l'accord écrit que prévoit le contrat de sous-traitance ? L'exploitant doit signer le contrat de ce service et l'ajouter à ses sous-traitants.
- [ ] Facture jointe à une dépense : visible des seuls gestionnaires et comptables. Les copropriétaires peuvent consulter les pièces justificatives avant l'assemblée (article 18-1 de la loi de 1965) : l'application ne l'organise pas encore.
- [ ] Déclaration directe au registre des copropriétés : l'application garde, chiffrés, le certificat et la clé privée du syndic. Son autorité de certification le permet-elle ?
- [ ] Paiement en ligne des charges (désactivé par défaut) : chaque copropriété ou SCI a son propre contrat avec le prestataire, et l'exploitant ne touche jamais l'argent. Est-ce suffisant pour ne pas être un service de paiement ? Un syndic professionnel peut-il proposer ces prestataires sur le compte séparé ?
- [ ] Lien de paiement personnel, sans mot de passe : il montre le montant dû et l'IBAN à qui le possède. Acceptable ?
- [ ] Cinq ans de conservation des courriers et de l'adresse réseau du destinataire, même après la suppression de son compte : durée justifiée ?

## 2. Données personnelles : ce que fait l'application

| Donnée | Conservation | Ensuite |
|---|---|---|
| Compte utilisateur | Jusqu'à sa suppression par la personne | Seul le nom reste dans les lots, les parts et les assemblées |
| Compte jamais confirmé | 30 jours | Supprimé |
| Notifications | 1 an, réglable | Supprimées |
| Mandat de prélèvement (IBAN) | 430 jours après sa révocation | Supprimé |
| Courriers et leurs preuves | 5 ans, réglable (1 an au moins) | Supprimés avec leurs fichiers |
| Mouvements bancaires | Pas de suppression automatique | À décider |
| E-mail et téléphone d'un locataire | 3 ans après la fin du bail, réglable | Effacés, le nom reste |
| Relances et mises en demeure | Pas de suppression automatique | À décider |
| Problèmes signalés, photos et messages | Pas de suppression automatique ; un compte supprimé n'y est plus nommé | À décider |
| Réponses aux sondages | Jusqu'à la suppression du sondage ou du compte | Supprimées |
| Relevés des compteurs | Pas de suppression automatique | À décider |
| Comptes, documents, procès-verbaux | Pas de suppression automatique | À décider |

La durée pour les locataires suit le [référentiel de la CNIL sur la gestion locative](https://www.cnil.fr/sites/cnil/files/atoms/files/referentiel_relatif_aux_traitements_de_donnees_personnelles_mis_en_oeuvre_dans_le_cadre_de_la_gestion_locative.pdf) : au plus 3 ans en gestion directe, 5 ans par un professionnel. Il n'est pas obligatoire.

- [ ] Ces durées conviennent-elles, y compris pour les professionnels ?
- [ ] Photos des incidents : la position et les autres données du téléphone sont retirées, pas les visages ni les plaques. L'écran demande de les éviter.
- [ ] Sondage anonyme : les noms ne sont montrés à personne, mais ils sont enregistrés pour ne compter chacun qu'une fois. Ce n'est donc pas un anonymat au sens du RGPD : le mot convient-il ?
- [ ] Les relevés d'un compteur d'eau ou de chauffage renseignent sur les habitudes d'un logement : ils sont réservés aux gestionnaires et aux comptables.
- [ ] Quand effacer les noms des anciens locataires et copropriétaires ? Rien n'est automatique.
- [ ] Les copropriétaires d'une même copropriété voient leurs coordonnées respectives (choix du projet). Faut-il leur accord ?
- [ ] Les documents déjà générés (quittances, procès-verbaux, convocations) ne sont pas modifiés par un effacement.
- [ ] L'historique des actions garde l'identifiant technique d'un compte supprimé, sans durée définie.
- [ ] Les sauvegardes gardent les données effacées : durée à fixer par l'exploitant.

## 3. Règles de fond

- [ ] **Loi du 2 janvier 1970 (loi Hoguet)** : obligations des utilisateurs professionnels, et de l'exploitant s'il rend d'autres services que l'hébergement.
- [ ] **Assemblées** : majorités, limites des pouvoirs, second vote, vote par correspondance, délais et contenu des convocations, contenu du procès-verbal.
- [ ] **Indivision et usufruit en copropriété** : le mandataire commun est convoqué et vote ([article 23](https://www.doctrine.fr/l/texts/lois/JORFTEXT000000880200/articles/LEGIARTI000006471764)). Sans mandataire désigné, l'application propose de convoquer chaque indivisaire, mais laisse voter le premier. À confirmer.
- [ ] **Baux ruraux** ([service-public.fr](https://entreprendre.service-public.gouv.fr/vosdroits/F32147)) : seuls les loyers, l'indice national des fermages et la date limite du congé (dix-huit mois avant la fin des neuf ans) sont suivis. Le contrat n'est pas rédigé, et les limites de loyer du préfet ne sont pas vérifiées. Non traités : petites parcelles, baux à long terme, fermage en denrées, métayage.
- [ ] **Baux en indivision** : rappel de l'accord des deux tiers des parts pour un bail d'habitation ([service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F1296)), de l'unanimité pour un bail commercial ([source secondaire](https://gdroit.fr/droit-des-biens/gestion-de-lindivision-la-conclusion-ou-le-renouvellement-de-baux-autres-que-ceux-portant-sur-un-immeuble-a-usage-agricole-commercial-industriel-ou-artisanal/)). Même règle pour un [bail rural](https://entreprendre.service-public.gouv.fr/vosdroits/F32147). Un bail professionnel ou de parking suit la règle des deux tiers : à confirmer.
- [ ] **SCI** : usufruitier votant sur l'affectation du résultat, nu-propriétaire sur le reste (article 1844 du code civil) ; majorités prévues par les statuts.
- [ ] **État daté** (article 5 du décret du 17 mars 1967) : trois parties et une annexe. La version lue du décret est [ancienne](https://guidecopro.fr/wp-content/uploads/2025/09/decret-du-17-mars-1967-1.pdf) ; la [modification de décembre 2025](https://www.avocats-gloria.com/actualites/fonds-de-travaux-de-copropriete-ce-que-lacquereur-dun-lot-finance-sans-le-recuperer) est connue par un article seulement. À vérifier :
  - la quote-part restante des emprunts est inscrite dans les sommes dues par le vendeur, sans distinguer le type d'emprunt, et n'est pas appelée à la vente ;
  - une provision est exigible à la date de son écriture ;
  - les échéances différées, les versements d'une caution et les procédures sont saisis à la main ;
  - seuls les appels déjà planifiés figurent dans la partie de l'acquéreur ;
  - honoraires facturés au vendeur, plafonnés à 380 € TTC par vente ([service-public.gouv.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F37294?lang=fr)), en produits divers (compte 714) : ce compte est à confirmer.
- [ ] **Pré-état daté** (article L721-2 du code de la construction et de l'habitation, connu par un [article d'avocat](https://www.simonnetavocat.fr/pre-etat-date-etat-date-anatomie-dune-arnaque/)) : quatre groupes de chiffres et la liste des documents à joindre. Les impayés et les dettes sont ceux du dernier exercice clôturé et approuvé ; les charges du lot sont celles appelées et réelles, sans déduire ce qui reste impayé.
- [ ] **Opposition au prix de vente** ([article 20 de la loi de 1965](https://www.doctrine.fr/l/texts/lois/JORFTEXT000000880200/articles/LEGIARTI000006471657)) : quinze jours à partir de l'avis de mutation, quatre catégories de créances ([article d'avocat](https://www.simonnetavocat.fr/lopposition-au-prix-de-vente-du-syndic/)). L'application prépare le décompte ; la répartition par ancienneté est à vérifier par le gestionnaire, et l'acte est signifié par un commissaire de justice. Le certificat de l'article 20 n'est pas produit.
- [ ] **Baux** : révision annuelle, blocage pour les classes F et G, plafond du dépôt de garantie, régularisation des charges, quittances.
- [ ] **Contrats produits pour les SCI** (`client/src/utils/leasetext.js`) : location vide ou meublée, bail commercial, acte de cautionnement, état des lieux, mise en demeure, quittance et facture. La clause résolutoire suit le [décret du 6 juillet 2026](https://www.service-public.gouv.fr/particuliers/actualites/A19067), applicable depuis le 1er octobre 2026 et connu seulement par des articles. La notice d'information à annexer n'est pas fournie. L'application rappelle que ce sont des modèles.
- [ ] **Types de baux** (`server/services/furnishedrules.js`) : vide, meublé, étudiant, mobilité, commercial, autre. Durées, dépôt de garantie et forfait de charges d'après l'[ANIL](https://www.anil.org/bail-mobilite/) et service-public.gouv.fr ([bail mobilité](https://www.service-public.gouv.fr/particuliers/vosdroits/F34759)). L'application ne vérifie pas la situation du locataire (étudiant, motif du bail mobilité) et ne produit pas l'avenant du bail mobilité. Le type « autre » n'a pas de contrat.
- [ ] **Mobilier** : les éléments du décret n° 2015-981 préremplissent l'état des lieux. L'application ne refuse pas une liste incomplète.
- [ ] **Bailleur en nom propre** : nom, adresse et indivisaires saisis par l'utilisateur. Un bail vide dure trois ans, la durée est saisie dans le contrat.
- [ ] **Meublés de tourisme** ([service-public.gouv.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F2043)) : 120 nuits par an pour une résidence principale, ou la limite saisie (90 au plus bas) ; numéro d'enregistrement de 13 caractères, réclamé mais non vérifié. L'autorisation de changement d'usage, le règlement de copropriété et l'information du syndic ne sont pas contrôlés.
- [ ] **Quittances et avis envoyés par e-mail** : envoi automatique au choix du gestionnaire. La quittance suppose l'accord du locataire, que l'application ne vérifie pas.
- [ ] **Prélèvements** : préavis de 14 jours, preuve du mandat papier, délai de contestation de 13 mois.
- [ ] **Convocations, procès-verbaux et mises en demeure en copropriété** : l'application les imprime, elle ne les notifie pas. La mention sur l'envoi postal (décret du 22 décembre 2025, connu par des articles) figure sur les convocations et les appels de fonds. Voir `etude-envois-et-factures.md`.
- [ ] **Impayés de copropriété** : texte de la mise en demeure (`server/services/LetterService.js` et `server/locales/fr.json`, clés `formalnotice_*`) : délai de 30 jours à compter du lendemain de la première présentation, exigibilité des autres provisions (article 19-2 de la loi de 1965), intérêts (article 36 du décret de 1967), frais à la charge du débiteur (article 10-1). Les articles n'ont pas pu être relus sur Légifrance, qui refuse la lecture automatique. Points à vérifier :
  - les paiements sont affectés aux sommes les plus anciennes, sans demander au débiteur ce qu'il a choisi (article 1342-10 du code civil) ;
  - la mise en demeure ne doit réclamer que des sommes déjà exigibles : l'application y met tout ce qui est échu, y compris les régularisations et les travaux ;
  - les rythmes proposés (7 jours, 15 jours, 30 jours) sont des choix du projet, sauf le dernier ;
  - rien n'est envoyé ni facturé sans l'action d'un gestionnaire.
- [ ] **Intérêts et frais de retard** (`server/services/LateFeeService.js`, taux dans `server/services/legalrates.js`) : un gestionnaire les ajoute, après une mise en demeure. Points à vérifier :
  - le taux légal retenu est celui de « tous les autres cas » (2,75 % au second semestre 2026), le créancier étant un syndicat ou une SCI et non un particulier. Les taux de 2023 à 2026 sont dans l'application ; les suivants sont lus sur service-public.fr, puis confirmés par un administrateur (utilisables avant, avec la mention « non confirmé »). Ils ne viennent pas des arrêtés eux-mêmes ;
  - chaque somme produit des intérêts à compter de la première mise en demeure faite après son échéance, sur 365 jours, sans intérêts sur les intérêts ni sur les frais. L'application connaît la date de création de la lettre : le gestionnaire indique celle de l'envoi ;
  - après la clôture d'un exercice, le solde repris compte comme une nouvelle somme : il faut une nouvelle mise en demeure pour faire courir des intérêts ;
  - la majoration de cinq points après un jugement (article L. 313-3 du code monétaire et financier) n'est pas calculée ;
  - copropriété : le règlement peut écarter les intérêts (article 36 du décret de 1967), et le juge peut réduire les frais (article 10-1 de la loi de 1965). Ils sont enregistrés au compte 714 ;
  - logement : ni frais ni taux choisi (article 4 de la loi du 6 juillet 1989). Pour un autre bien, dont un garage loué avec un logement, l'application laisse le gestionnaire juger ;
  - locataire professionnel : taux du bail et indemnité de 40 €, saisis par le gestionnaire et enregistrés sans TVA au compte 758, ligne 3 de la déclaration 2072 une fois payés.
- [ ] **Carnet d'entretien** : contenu du décret n° 2001-477 du 30 mai 2001. Le document créé est visible de tous les copropriétaires. Le diagnostic technique global y est une simple ligne.
- [ ] **Plan pluriannuel de travaux** (`server/services/WorksPlanService.js`) : la décision vient du vote de l'assemblée. Majorité absolue proposée pour le plan, au choix pour les travaux. Cotisation minimale au fonds de travaux : le plus élevé de 5 % du budget prévisionnel et de 2,5 % des travaux du plan adopté (article 14-2-1 de la loi de 1965), sans suivre une éventuelle suspension votée. L'application ne vérifie pas le contenu du projet de plan (analyse du bâti, diagnostic de performance énergétique), ni sa mise à jour tous les dix ans.
- [ ] **Arrivées et départs pendant l'assemblée** (article 17 du décret de 1967) : l'heure et le vote suivant figurent au procès-verbal. Un copropriétaire parti est absent pour les votes suivants. Peut-il encore donner un pouvoir en partant ?
- [ ] **Étapes de l'assemblée** : 21 jours en copropriété, 15 jours en SCI, un mois pour notifier le procès-verbal, deux mois pour contester. Les dates sont comptées en jours entiers, sans jour férié ni prolongation, et la fin du délai se calcule sur la dernière lettre reçue connue de l'application.
- [ ] **Modèles d'ordre du jour** (`server/services/assemblytemplates.js`) : cinq modèles pour l'assemblée ordinaire et onze pour l'extraordinaire, avec une majorité proposée par résolution ([service-public.gouv.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F2137)). À vérifier en priorité, car aucune source directe n'a été trouvée : la maîtrise d'œuvre (même majorité que les travaux), la ratification des travaux urgents (article 24), la publication d'une modification du règlement (article 24). La publication de l'ordre du jour est refusée tant qu'un texte entre crochets reste à compléter.
- [ ] **Compteurs** : la clé répartit selon la consommation. Pour le chauffage, 30 % du combustible sont proposés pour tous, répartis selon les tantièmes des lots qui ont un compteur ou selon une clé choisie. Le gestionnaire peut changer ce taux : vérifier les cas où le règlement en garde un autre, et le numéro actuel des articles (code de la construction, R. 174-10 selon une réponse ministérielle).
- [ ] **Sondages** : présentés comme un simple avis, sans valeur de vote.
- [ ] **Sinistres** : l'application rappelle les délais habituels de déclaration (5 jours ouvrés, 2 pour un vol), que le contrat peut changer.
- [ ] **Lien de vote reçu par e-mail** : valeur.
- [ ] **Annexes comptables** : à joindre à la convocation puis au procès-verbal. L'application les génère, mais ne les joint pas elle-même.
- [ ] **Photos des immeubles** (désactivées par défaut) : l'adresse est envoyée à la Géoplateforme, sa position à Panoramax, à l'IGN ou à Google selon `PICTURES`. Un logement loué par une personne physique est une donnée personnelle : base légale, information, et mention des auteurs et des licences sous chaque photo (CC BY-SA 4.0, Licence Ouverte 2.0) à confirmer.
- [ ] **Services extérieurs** : la politique de confidentialité affiche la liste des modules actifs. Vérifier que cette liste, qui change avec les réglages, suffit pour les destinataires, et que le contrat de sous-traitance reste d'accord avec elle.
- [ ] **Signature électronique** (`server/services/SignatureService.js`, `server/services/AttendanceSheetService.js`) : signature simple au sens de l'article 1367 du code civil, dessinée sur un écran, avec un code envoyé par e-mail ou en présence d'un gestionnaire, puis document scellé. Points à vérifier :
  - feuille de présence : signée à l'arrivée sur l'appareil d'un gestionnaire, ou sur celui du participant pendant l'assemblée, puis certifiée par le président de séance ([ANIL](https://www.anil.org/aj-reforme-droit-copropriete-mesures-reglementaires/)). Niveau de preuve suffisant ?
  - la feuille est certifiée après la clôture des votes, alors que l'assemblée peut encore être réunie ;
  - procès-verbal, bail et état des lieux : l'application propose les signataires, l'utilisateur les confirme ;
  - acte de caution : signature électronique refusée par l'application, car la caution écrit elle-même une mention. Position à confirmer ;
  - présidence par le syndic : l'application avertit, sans l'empêcher ;
  - conservation : adresse réseau et dessin inscrits dans le document, un an pour les demandes sans suite.
- [ ] **Durée des sessions** : 7 jours sans utilisation, 30 jours au plus. À confirmer au regard des recommandations de la CNIL, puisque l'application contient des IBAN.
