# Revue comptable

Revu par Syncoop le 29 décembre 2026.

## 1. Règles des écritures

- Une écriture a au moins deux lignes, équilibrées au centime, et une date comprise dans son exercice.
- Un brouillon peut changer. À la confirmation, l'écriture reçoit un numéro qui augmente sans trou dans l'exercice, et une date de validation. Elle ne peut plus être modifiée ni supprimée.
- Une erreur se corrige par contre-passation : une nouvelle écriture aux montants opposés, liée à la première.
- Un exercice clôturé ne peut plus être rouvert.
- Une dépense future reste un brouillon jusqu'à sa date.

## 2. Copropriété : clôture

1. Les provisions courantes (701) sont reprises et reportées sur les comptes 450 : chaque lot supporte sa part réelle des charges.
2. Les travaux non terminés vont au compte 12 : appels (702) moins coût réalisé. La régularisation n'a lieu qu'à la fin des travaux.
3. Les autres produits et charges, sans clé, sont répartis aux tantièmes généraux.
4. Les soldes sont repris par une écriture d'à-nouveaux dans l'exercice suivant.

Le fonds de travaux est crédité au compte 105 et n'est jamais remboursé.

### Suivi du fonds de travaux

Dans **Finances → Appels de fonds**, le lien **Suivre l’appel** ouvre le
détail de chaque appel, y compris au stade du brouillon. Le même lien figure
dans la fiche de l’appel. Le prévu est ventilé par échéance et par budget.
Les quotes-parts sont estimées en brouillon, puis lues dans les écritures
créées à la publication. Seules les écritures confirmées alimentent le
montant comptabilisé. Le reste à encaisser correspond à ce montant diminué
des règlements affectés à l’appel.

La page **Fonds de travaux** liste les appels contenant un budget de ce type.
Pour un appel mixte, seules les échéances de la partie fonds de travaux
alimentent les colonnes du 105. Le détail de l’appel affiche tous ses budgets.
Un règlement peut être réparti entre plusieurs budgets et plusieurs appels.
La part affectée au fonds apparaît automatiquement dans le suivi global.
Les affectations directes déjà saisies restent hors appel et réduisent
le montant disponible. Pour les ventiler, réduire d’abord l’affectation directe.

Dans **Finances → Fonds de travaux**, l’historique reprend les mouvements
confirmés du 105. Les reports d’un exercice au suivant ne sont pas comptés
une seconde fois. Une contrepassation reste visible avec son écriture d’origine.
Le tableau de bord de l’organisation présente le solde par copropriété active
et leur somme, hors SCI.

La quote-part nette d’un lot est la somme appelée pour ce lot diminuée des
affectations aux travaux. La ventilation est enregistrée lors des nouvelles
affectations. Les anciennes utilisent la clé de répartition disponible.
Les soldes repris sans détail par lot restent hors ventilation. Ainsi, sur
500 € repris globalement, une utilisation de 300 € à 60 % et 40 % laisse
200 € au compte 105. Les mouvements connus des lots sont −180 € et −120 €.
Ils ne permettent pas de reconstituer les droits antérieurs à la reprise.

Dans **Encaissements**, indiquer la part du règlement de chaque lot qui
concerne le fonds. Un règlement peut couvrir plusieurs types de charges.
Un montant de zéro efface le rapprochement. Le montant attribué ne peut
dépasser ni le crédit du lot ni le total encaissé sur l’écriture.

Dans **Banque et intérêts**, sélectionner le compte dédié. L’écart compare
le solde du dernier relevé à celui du compte bancaire en comptabilité à la
même date. Les intérêts sont identifiés parmi les écritures déjà enregistrées.
Ces choix de suivi ne génèrent pas d’écritures.

Dans **Historique**, associer une affectation à la résolution votée. Dans
**Suspensions**, saisir la période décidée en assemblée. Le gestionnaire
vérifie l’objet de la résolution. Syncoop vérifie le vote et l’appartenance
à la copropriété, puis bloque la publication des appels concernés, bornes
incluses. Les échéances déjà publiées doivent être examinées séparément.

### Exemple

Deux lots, 600 et 400 tantièmes. Dans l'année :

| Opération | Montant |
|---|---:|
| Appel du budget courant | 1 200 |
| Appel pour la toiture (travaux) | 2 000 |
| Appel pour le fonds de travaux | 100 |
| Facture d'eau (601), non payée | 1 000 |
| Première facture de la toiture, non payée | 500 |
| Intérêts reçus (715) | 10 |
| Paiement du lot 1 | 1 000 |

Balance après clôture (positif = créditeur, négatif = débiteur) :

| Compte | Solde | Calcul |
|---|---:|---|
| 105 Fonds de travaux | 100 | |
| 12 Travaux en attente | 1 500 | 2 000 appelés − 500 réalisés |
| 401 Fournisseurs | 1 500 | 1 000 + 500 |
| 450-1 Lot 1 | −854 | −600 − 1 200 − 60 + 6 + 1 000 |
| 450-2 Lot 2 | −1 236 | −400 − 800 − 40 + 4 |
| 512 Banque | −1 010 | 1 000 + 10 encaissés (débit) |

L'année suivante, une seconde facture de 1 000 termine la toiture. Coût total 1 500 : les 500 appelés en trop reviennent aux lots, 300 et 200. Le lot 1 passe à −554, le lot 2 à −1 036, et le compte 12 est soldé.

Ces montants sont vérifiés à chaque exécution des tests (`server/test/api/closing.js`).

### Emprunts et subventions

Écritures selon l'[arrêté du 14 mars 2005](https://clcv.org/coproprietaires/arrete-du-14-mars-2005) :

| Événement | Débit | Crédit |
|---|---|---|
| Versement de l'emprunt | 512 | 712 |
| Échéance, appelée aux copropriétaires concernés | 450 | 704 |
| Échéance, payée à la banque (capital, intérêts et assurance) | 661 | 512 |
| Notification d'une subvention | 441 (État) ou 443 (collectivité) | 131 |
| Avancement des travaux, à la clôture | 131 | 711 |
| Versement de la subvention | 512 | 441 ou 443 |

L'échéance s'écrit seule à sa date. Les échéances restantes figurent dans l'annexe 1, les montants à recevoir dans l'annexe 5.

Exemple : travaux de 10 000 votés, 2 000 appelés, emprunt de 6 000 sans intérêt en 3 annuités, subvention locale de 2 000 dont 500 reçus. La première année, 4 000 de travaux sont facturés et une annuité de 2 000 est payée.

| Compte | Solde à la clôture | Calcul |
|---|---:|---|
| 12 Travaux en attente | 4 800 | 2 000 + 6 000 + 800 de subvention − 4 000 |
| 131 Subvention en attente | 1 200 | 2 000 − 40 % |
| 401 Fournisseurs | 4 000 | |
| 443 Subvention à recevoir | −1 500 | |
| 450-1 et 450-2 | −2 400 et −1 600 | 2 000 appelés + 2 000 d'annuité |
| 512 Banque | −4 500 | 6 000 + 500 − 2 000 |

Une facture de 5 000 termine les travaux : coût 9 000, moins 6 000 d'emprunt et 2 000 de subvention. Il reste 1 000 pour 2 000 appelés, donc 1 000 reviennent aux lots. Tests : `server/test/api/funding.js`.

### Vente d'un lot

Le compte 450 reste lié au lot. À la vente, si le gestionnaire le demande, le solde du vendeur et ses avances passent sur un compte à son nom (`450-1-A1`). Ensuite, chaque appel est dû par le propriétaire à sa date, et le résultat de la clôture revient au propriétaire de ce jour-là.

## 3. Contrôles — copropriété

- [ ] **Présentation des cinq annexes.** Elles suivent la version d'origine du [décret du 14 mars 2005](https://www.clcv.org/storage/app/media/coproprietaires/Decret_no_2005-240_du_14_mars_2005.pdf) et de ses [annexes](https://www.clcv.org/storage/app/media/coproprietaires/annexes-decret-14-mars-2005.pdf). Les modifications ultérieures n'ont pas pu être contrôlées.
- [ ] **Approbation des comptes.** Le résultat est réparti à la clôture, puis le vote de l'assemblée est enregistré (approuvé ou refusé). Un refus ne change aucune écriture : que faut-il faire dans ce cas ?
- [ ] **Compte 12.** Un seul compte pour tous les travaux, sans sous-compte par opération.
- [ ] **Compte 105.** Cotisation au crédit du 105 par le débit du 450. Son utilisation pour des travaux votés passe par le 705 et vient en déduction de leur coût. À confirmer.
- [ ] **Charges financières (662)** classées dans les opérations courantes.
- [ ] **Autres produits et charges** répartis aux tantièmes généraux, faute de clé.
- [ ] **Emprunts et subventions** : la subvention devient un produit selon le coût réalisé divisé par le montant voté. L'annuité entière, capital compris, est en 661 et 704. À confirmer.
- [ ] **Emprunt remboursé par certains copropriétaires seulement** : l'emprunt est attribué aux lots de sa répartition à la fin des travaux.
- [ ] **Date de vote des travaux** : l'annexe 5 affiche la dernière modification du budget, pas la date de l'assemblée.
- [ ] **Petites copropriétés** : état des recettes et dépenses proposé si 5 lots principaux au plus, ou budget moyen inférieur à 15 000 € sur 3 exercices ([ordonnance du 30 octobre 2019, article 34](https://www.legifrance.gouv.fr/loda/article_lc/JORFARTI000039295599/)). Les cinq annexes restent-elles obligatoires pour elles ? Non trouvé. Elles restent disponibles. Un garage ou une cave n'est pas comptée comme lot principal.
- [ ] **Vente d'un lot** : compte séparé du vendeur, sous-compte sans lot. Est-ce la bonne présentation ?
- [ ] **Paiements du vendeur** imputés sur les dettes les plus anciennes (article 9 de l'arrêté).

- [ ] **Reprise d'une copropriété** : une écriture d'ouverture avec le solde de chaque lot et des comptes 512, 461, 409, 486, 102, 103, 105, 12, 401, 408, 462 et 487.
- [ ] **Banque** : l'écriture prend la date du mouvement. Un rejet de prélèvement s'enregistre à part, sans annuler le paiement.

## 4. Contrôles — SCI

- [ ] **Résultat à l'IR** et répartition entre associés, y compris lors d'une cession de parts en cours d'année.
- [ ] **Démembrement** : répartition du résultat entre usufruitier et nu-propriétaire.
- [ ] **Résultat à l'IS** : amortissements par composants, taux réduit, affectation du résultat.
- [ ] **Fichier des écritures (FEC)** : numérotation et date de validation selon la doctrine [BOI-CF-IOR-60-40-20](https://bofip.impots.gouv.fr/doctrine/BOI-CF-IOR-60-40-20) et [BOI-BIC-DECLA-30-10-20-40](https://bofip.impots.gouv.fr/doctrine/BOI-BIC-DECLA-30-10-20-40). À passer dans l'outil de contrôle de l'administration.
- [ ] **TVA sur les loyers** : loyers et charges hors taxe, TVA facturée au 44571 et exigible à l'encaissement. La déclaration retient la part de TVA des paiements reçus, et celle des dépenses payées (44562 et 44566). À la déclaration, le solde va au 44551, ou au 44567 en cas de crédit.
- [ ] **Numéros de lignes de la CA3 et de cases de la 2033-A et 2033-B** : écrits de mémoire, le site des impôts étant indisponible. L'écran demande de les vérifier.
- [ ] **Soldes de reprise d'une SCI** : le report à nouveau est la différence. Les loyers impayés avant la reprise ne sont pas repris.
- [ ] **Rentabilité** : rendements calculés sur le prix d'achat, les frais, les travaux et le mobilier, ramenés à une année pleine.
- [ ] **Location meublée dans une SCI à l'IR** (`server/services/FurnishedService.js`) : recettes hors taxe suivies par année civile, limite de 10 % sur l'année ou en moyenne avec les trois précédentes ([BOI-IS-CHAMP-10-30](https://bofip.impots.gouv.fr/doctrine/pgp/6585-PGP)). Ces recettes et les dépenses des biens loués en meublé sortent de la 2072. Un bien loué vide puis meublé dans l'année est partagé au prorata des jours. À confirmer : ce prorata, et le formulaire où déclarer ces recettes.

## 5. Contrôles — location en nom propre

- [ ] **Partage entre vide et meublé** (`server/services/RentalKindService.js`) : dépenses, emprunts et amortissements suivent le bien, au prorata des jours s'il a eu les deux types de baux. Un bien vacant garde le type précédent. Une dépense sans bien est partagée selon les recettes encaissées de l'année. Les cotisations sociales et le mobilier vont toujours au meublé.
- [ ] **Bilan de la 2033-A** : seuls les biens meublés y figurent, l'écart avec les comptes va au compte 108. Un bien vide peut rester sans immobilisation, il n'est alors pas amorti dans les comptes.
- [ ] **Revenus fonciers** ([service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F1991)) : même calcul que la 2072. Micro-foncier jusqu'à 15 000 €, abattement de 30 %, appliqué par défaut sous le plafond. Déficit : 10 700 € sur le revenu global (21 400 € au plus avec des travaux énergétiques de 2023 à 2027), intérêts et surplus reportés dix ans. Calcul par indivisaire, sans connaître les autres revenus du foyer. À confirmer : numéros 213, 222 et 226 de la 2044, forfait de 20 €, usage des déficits antérieurs au micro-foncier.
- [ ] **Plus-values** (`server/services/ownerrules.js`, [service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F10864), [taxe sur les plus-values élevées](https://bofip.impots.gouv.fr/doctrine/BOI-RFPI-TPVIE-20)) : 19 % et 17,2 %, abattements par année, forfaits de 7,5 % et 15 %. En indivision, seuils de 15 000 € et 50 000 € par indivisaire : à confirmer. Les forfaits sont calculés sur le prix d'achat avant réintégration des amortissements : à confirmer. Pas d'estimation pour un loueur professionnel.
- [ ] **Amortissements réintégrés** (article 150 VB, III du CGI, ventes depuis le 15 février 2025) : seulement ceux déduits du résultat, sans le mobilier. La part de chaque bien suit ses amortissements disponibles. L'exception des résidences pour étudiants, personnes âgées ou de soins vient d'articles, pas du texte.
- [ ] **Prélèvements sociaux** ([service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F2329)) : 17,2 % pour les revenus fonciers et les plus-values, 18,6 % pour le meublé non professionnel. Application dès les revenus 2025 : connue par des articles seulement.
- [ ] **Cotisations sociales** ([service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F34102)) : alerte au-dessus de 23 000 €, montants saisis à la main (compte 646, déduits au réel). Aucun calcul.
- [ ] **Comptes entre indivisaires** (`server/services/OwnerAccountService.js`) : chaque versement ou retrait personnel est comparé à la part de chacun le jour de l'opération (part en usufruit), dans des sous-comptes du 108. La réévaluation des créances prévue par l'article 815-13 du code civil n'est pas calculée.
- [ ] **Meublé en indivision** : résultat calculé pour l'ensemble, puis réparti ; déficits, seuil de 23 000 € et statut LMP suivis par personne, par analogie avec les associés d'une société de personnes ([BOI-BIC-CHAMP-40-10](https://bofip.impots.gouv.fr/bofip/3615-PGP.html/identifiant=BOI-BIC-CHAMP-40-10-20260415), qui ne parle pas de l'indivision). Le micro-BIC est signalé comme refusé « sauf exception » ([BOI-BIC-DECLA-10-10-20](https://bofip.impots.gouv.fr/bofip/1799-PGP.html/identifiant=BOI-BIC-DECLA-10-10-20-20260819), § 80, écrit pour un fonds de commerce). À confirmer.
- [ ] **Loi de finances pour 2027** : votée le 18 décembre 2026 d'après la presse, avec un plafond des amortissements du meublé et la fin de leur report. Non promulguée au 26 décembre 2026 : elle n'est pas appliquée, l'écran prévient pour les années à partir de 2027.

- [ ] **Compte 108** : apports, prélèvements et résultat des années closes. Aucune affectation.
- [ ] **Limite des amortissements** (article 39 C, [BOFiP](https://bofip.impots.gouv.fr/doctrine/pgp/4527-PGP)) : loyers et charges facturés, moins les charges des biens et les intérêts. Les honoraires comptables et juridiques (6226) n'entrent pas dans ce calcul. Le calcul est global pour les biens meublés, pas bien par bien. L'excédent est reporté sans limite de durée : à confirmer.
- [ ] **Déficits** : reportés dix ans sur les locations meublées ([BOFiP](https://bofip.impots.gouv.fr/bofip/3610-PGP.html)). Pour un loueur professionnel ([BOFiP](https://bofip.impots.gouv.fr/doctrine/pgp/3615-PGP)), le déficit de l'année va au revenu global.
- [ ] **Micro-BIC** ([BOFiP](https://bofip.impots.gouv.fr/doctrine/pgp/14069-PGP), [service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F32744)) : 77 700 € pour 2025 et 83 600 € de 2026 à 2028, abattement de 50 % ; 15 000 € et 30 % pour les meublés de tourisme non classés ; abattement minimal de 305 €. Le calcul prend les recettes facturées de l'exercice, sans distinguer les encaissements. Les plafonds sont comparés au total de l'activité, pas à celui du foyer.
- [ ] **Passage du forfait au réel** : les amortissements des années au forfait sont considérés comme déduits, par une écriture 108 / 281.
- [ ] **Vente d'un bien** : écritures 657 et 757, hors du résultat imposable. La plus-value est estimée à part.
- [ ] **Locations saisonnières** : produit brut au 7061 au dernier jour du séjour ou du relevé, commission au 6222, taxe de séjour au 4478, somme attendue au 4118. Avec des services hôteliers et la TVA déclarée, 10 % sont compris dans le prix ([BOFiP](https://bofip.impots.gouv.fr/doctrine/BOI-TVA-CHAMP-10-10-50-20)), exigibles au versement. Franchise : 85 000 € l'année précédente, 93 500 € l'année même ([service-public.fr](https://entreprendre.service-public.gouv.fr/vosdroits/F21746)).
- [ ] **Commission d'une plateforme étrangère** : TVA de 20 % autoliquidée au dernier jour du séjour (article 283-2, [BOFiP](https://bofip.impots.gouv.fr/doctrine/pgp/3218-PGP)), même pour un loueur exonéré. À confirmer : que cela concerne bien un loueur non professionnel pour les commissions d'Airbnb ou de Booking, et le taux de 20 %. Elle est alors une charge (6222), ou déduite (44566) si toute l'activité est soumise. Ligne A3 de la CA3. Le numéro de TVA est à demander au service des impôts. La TVA d'une plateforme française et le prorata de déduction d'une activité mixte ne sont pas gérés.
- [ ] **Numéros de cases de la 2031 et de la 2033** : écrits de mémoire, à vérifier.
