# Syncoop face à SPI Syndic

## Décision proposée

Viser d'abord un cabinet indépendant où plusieurs collaborateurs suivent les mêmes immeubles. Lui permettre de reprendre un mandat, de traiter chaque matin les urgences du portefeuille et de contrôler les factures avant règlement. Mesurer ce gain avant de développer des fonctions spécialisées.

La référence est la plaquette Septeo ADB 2025 « Plaquette ADB 2025 VF Syndic 5.pdf » fournie par l'utilisateur. Les pages indiquées sont celles du PDF. Il s'agit des promesses de cette édition. La plaquette ne permet pas de comparer les prix, les délais de support, la fiabilité ni les performances. Côté Syncoop, cette revue porte sur le code, la documentation et les scénarios de test présents dans le dépôt. Une fonction repérée peut nécessiter un module, un abonnement ou un prestataire. Les écarts désignent les parcours complets que la revue n'a pas permis d'établir.

## Ce que le cabinet achète

| Offre de la plaquette | Périmètre annoncé | Conséquence pour Syncoop |
|---|---|---|
| Essentiel, p. 10 | Mandats, AG, extranet, lien avec la gérance, assistance illimitée, formation à distance et aide | Démontrer le parcours d'un cabinet et organiser la reprise et le support dès le pilote. |
| Signature, p. 12 | Ajoute notamment les demandes clients, la saisie automatique des factures, le courrier papier externalisé et la formation sur site | Les dossiers et la lecture de factures existent déjà. Tester le traitement en équipe et la chaîne postale. |
| Options des deux offres, p. 10 et 12 | Avis électronique AR24, lecteur de chèques, hébergement | Comparer chaque prestation séparément. Évaluer le lecteur uniquement sur volume justifié. |

Les pages 3 à 6 décrivent la suite dans son ensemble. L'affectation de chaque fonction à un pack n'y est pas précisée. Les pages 13 à 15 décrivent la migration, la formation et le support, y compris le prérequis de formation pour l'assistance.

## Comparaison par parcours

| Parcours SPI | Fonctions repérées dans Syncoop | Écart à traiter ou à vérifier |
|---|---|---|
| Portefeuille, droits et recherche, p. 6 | [Vue d'organisation](../server/services/HOAService.js), soldes, fonds, tâches, rôles et [recherche locale](../client/src/views/Layout/CondoSearch.vue) | Recherche dans plusieurs immeubles par nom, adresse, lot ou téléphone autorisé. Vues par collaborateur, remplacement et actions groupées. Mesurer le temps de chargement, car la synthèse parcourt les entités successivement. |
| Contrats, mandats et honoraires, p. 3 et 5 | [Fournisseurs et contrats](../server/test/api/supplier.js), [facturation électronique](../server/services/EInvoiceService.js), honoraires ponctuels et de vente | Relier contrat de syndic, durée, forfait, prestations supplémentaires, révision, honoraires travaux et facturation groupée avec export. Distinguer les honoraires du cabinet de l'abonnement Syncoop. |
| Demandes, sinistres et GED, p. 3 | [Dossiers](../server/services/MatterService.js), photos, notes internes, devis, sinistres, documents et historique | Réception commune des courriels et scans, affectation, délais, rapprochement d'une réponse avec son dossier, suivi du contentieux. |
| Visites via Immopad, p. 3 | Photos, incidents, carnet d'entretien et travaux | Parcours mobile de visite avec liste de contrôle, réserves, rapport et actions à suivre. Tester d'abord un modèle simple. |
| Factures et banque, p. 3 et 5 | [Lecture PDF, photo, OCR, détection de doublons](../server/test/api/invoice.js), [rapprochement, prélèvements](../server/test/api/bank.js), dépenses et fournisseurs | Circuit paramétré de validation, dépassements de contrat, préparation groupée des virements fournisseurs et suivi des rejets. Vérifier les formats bancaires demandés. |
| Budgets et copropriétaires, p. 5 | [Appels](../server/test/api/fundraising.js), [fonds de travaux](../server/test/api/worksfund.js), clôture, répartition, impayés, relances et relevés | Donner au cabinet une liste commune des exceptions avec accès à la pièce. Vérifier les besoins de trésorerie et de placement avant toute automatisation. |
| Extranet et paiements, p. 3 | Accès aux documents, signalements, comptes et [paiement configurable](../server/test/api/payment.js) | Vérifier le parcours complet sur mobile et la visibilité des justificatifs selon le rôle. Distinguer mise à disposition, notification et remise effective. |
| AG et votes, p. 4 | [Majorités, procurations, codes de vote](../server/test/api/meeting.js), [correspondance](../server/test/api/correspondence.js), signatures et PV | Simuler une coupure réseau, un second tour puis une reprise. La tenue intégrale hors connexion, la visio intégrée et l'équivalence avec l'application mobile restent à démontrer. |
| Courriers et registre, p. 4 | [Envois et intégrations](etude-envois-et-factures.md), [déclaration annuelle avec préparation et validation](../server/services/RegisterService.js) | Essais avec comptes prestataires, preuves, échecs et reprise. Après AG, proposer une tâche de déclaration préremplie. La documentation signale des essais externes manquants et des opérations de mandat non couvertes. |
| Syndic et gérance, p. 5 | Gestion locative, SCI et remontée des appels en dépense via [recordForOwner](../server/services/FundraisingService.js) | La compensation automatique entre comptes annoncée par SPI est distincte. Mesurer les cas réels et cadrer les autorisations et le contrôle avant tout mouvement de fonds. |
| Reprise et accompagnement, p. 5 et 13 à 15 | [Import des lots, propriétaires et soldes](../server/test/api/import.js), aide et [tickets de support](../server/test/api/operations.js) | Tester une migration depuis un export réel anonymisé, avec rapprochement, pièces et historique. Définir qui accompagne, forme et prend en charge les incidents. |

## Plan de réalisation

Chaque étape peut être évaluée séparément. Les tailles sont relatives et restent à confirmer après les essais. Les fonctions de cabinet doivent rester facultatives pour les syndics bénévoles.

### 0 — Vérifier les obstacles au changement de logiciel · faible à moyen

- Demander à deux cabinets pilotes un export anonymisé, une facture litigieuse et un exemple de reprise de mandat. Relever les temps actuels pour retrouver un dossier, traiter une facture et préparer les priorités du jour.
- Rejouer une reprise avec l'import actuel. Produire un rapport des écarts sur lots, propriétaires, soldes individuels, banque, fonds et pièces manquantes. Vérifier qu'une seconde tentative ne duplique rien.
- Tester en environnement prestataire les fonctions indispensables au pilote. Documenter les prérequis et le recours manuel pour chacune. Préparer une formation courte et un canal de support avec responsable identifié.
- **Décision** — Si les soldes ne se rapprochent pas ou qu'un canal indispensable échoue, traiter ce point avant de migrer un immeuble.

### 1 — Organiser le travail du cabinet · moyen à élevé

- Étendre la vue Organisation. Définir les immeubles accessibles, le responsable et le suppléant. Appliquer les permissions côté serveur aux listes, recherches, totaux et exports.
- Ajouter une recherche transversale paginée. Commencer par les immeubles, lots et personnes. Prévoir le cas d'un même propriétaire dans plusieurs immeubles.
- Réutiliser les tâches pour afficher les demandes sans responsable, factures à traiter, appels en échec, impayés, AG à préparer et mandats à renouveler. Chaque compteur ouvre la liste filtrée correspondante. Ajouter les indicateurs à mesure que leurs données deviennent disponibles.
- **Recette** — À partir d'un appel téléphonique, retrouver la personne, sélectionner le bon lot et attribuer une demande sans changer d'organisation. Un collègue hors périmètre ne voit ni le nom ni un compteur révélateur. Tester sur le volume réel du pilote.

### 2 — Suivre les mandats et préparer les honoraires · élevé

- Créer une fiche mandat par copropriété avec contrat signé, dates, gestionnaire, forfait, périodicité et alertes. Conserver les versions successives et gérer une fin anticipée.
- Préparer les honoraires d'une période avec détail du calcul, exceptions et validation par lot de factures. Réutiliser la facturation existante. Ajouter ensuite les prestations ponctuelles et les honoraires travaux selon les contrats pilotes.
- **Recette** — Sur un portefeuille comprenant un mandat expiré, un renouvellement et une résiliation, justifier chaque ligne. Un second traitement ne produit aucun doublon. Une correction laisse une trace.

### 3 — Traiter les factures et le courrier entrant · élevé

- Ajouter une boîte de réception avec attribution et classement par immeuble. Utiliser les dossiers existants pour les demandes et l'OCR pour les factures. Laisser les rattachements ambigus à confirmer.
- Rapprocher facture, contrat, devis et budget. Signaler les dépassements, demander une seconde validation selon les règles du cabinet et tracer les refus. Commencer par la préparation des règlements et leur rapprochement.
- **Recette** — Une facture reçue deux fois et dépassant le devis doit être signalée, validée par la bonne personne et rapprochée une seule fois. Une réponse au courrier initial doit retrouver le dossier sans exposer de note interne.

### 4 — Choisir les extensions selon l'usage

Prioriser les visites avec rapport si les gestionnaires ressaisissent leurs notes. Si les AG se déroulent souvent sans réseau, commencer par un dossier de séance téléchargeable, puis prototyper la saisie hors connexion avec détection des conflits. Pour les cabinets mixtes, proposer d'abord un rapprochement syndic–gérance à valider. Différer le lecteur de chèques, la télétransmission de remises, les placements automatiques et une bibliothèque de 50 indicateurs jusqu'à démonstration d'un besoin récurrent.

## Mesure du pilote

Comparer avant et après sur les mêmes cas le temps médian de recherche, le délai de validation d'une facture, le nombre de demandes sans responsable, les écarts de reprise non expliqués, les doublons et les heures de support par immeuble. Décider avec le cabinet du seuil de gain justifiant le déploiement. Bloquer l'extension du pilote en présence d'une fuite entre portefeuilles, d'un doublon de facturation ou d'un écart de reprise inexpliqué.
