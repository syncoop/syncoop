# Mandataire immobilier

La démonstration [Mandataire immobilier](/fr/#mandataire) suit Lou Martin, qui présente une maison à Tom Petit et informe Chloé Bernard de la visite. La démo interactive ouvre directement les annonces. Elle réutilise la mise en location de l’agence et les données fictives de location en nom propre. Elle ne crée aucun droit en production.

Dans la démo, choisir **Recherche acquéreur** pour retrouver les critères d’Inès et le trois-pièces correspondant. **Vente et offre → Suivi commercial** montre son offre à 268 000 € pour un prix de 275 000 €. Les données sont fictives et les opérations restent en lecture seule. La démo agence présente en plus la boîte de réception et le dossier de gestion.

## Habiliter un mandataire

Le propriétaire du réseau active la mise en location, la gestion locative ou la transaction dans l’espace agence. Dans **Équipe → Inviter un collaborateur**, choisir **Mandataire immobilier**, renseigner le titulaire, la référence et les dates de l’habilitation, puis sélectionner les dossiers accessibles. Les dates sont inclusives. Le réseau vérifie lui-même les justificatifs. Pour un collaborateur déjà présent, ouvrir **Équipe → Portefeuilles et habilitations**. Le profil **Commercial salarié** donne accès aux fiches attribuées sans habilitation de mandataire ni facturation de commissions au réseau.

Dans **Suivi commercial → Attribuer**, confier séparément chaque fiche utile, y compris les contacts et les biens proposés. Le mandataire retrouve ses fiches dans les dossiers autorisés. Pour retirer l’accès à une fiche, la réattribuer. Pour suspendre tout accès commercial, vider le portefeuille et les remplacements. La fin de l’habilitation bloque l’accès même si une attribution subsiste.

Le mandataire peut transmettre une fiche au réseau avec un commentaire. Le propriétaire répond depuis la même fiche. Les pièces privées des candidats, la préparation des baux, les comptes mandants, les virements et les décisions de vente restent en dehors de ce rôle.

## De la demande à la visite

Créer un contact puis un prospect. Indiquer le projet, le montant en euros, la ville, la surface et le nombre de pièces. Pour un achat ou une location, les suggestions portent sur les fiches accessibles du même dossier, dans la même ville, dans le budget et au moins aussi grandes que demandé. Décrire le bien sur la fiche de vente ou l’annonce locative pour le rendre éligible. Une vente exige un mandat actif et aucune offre acceptée.

Une estimation conserve le montant daté et le commentaire. La relance fixe la prochaine échéance. Enregistrer les propositions et les visites effectuées sur le prospect. Chaque visite produit un bon PDF avec le compte rendu et un emplacement pour la signature. L’enregistrement d’une proposition ne déclenche aucun envoi.

La prospection se limite à ces opérations immobilières. Pour les campagnes, la segmentation et les automatisations commerciales, privilégier un CRM externe. Voir les [connecteurs CRM facultatifs](agence.md#connecteurs-crm).

Le mandataire peut télécharger le bon de visite de ses dossiers. La préparation du document pour signature, la tenue du registre des clés et l’envoi du compte rendu au propriétaire reviennent au gestionnaire habilité. Une demande de vitrine peut être convertie en prospect puis confiée au mandataire avec les fiches nécessaires.

## Suivi d’une vente

1. Activer **Transaction immobilière**, créer la vente et enregistrer le mandat simple ou exclusif avec son numéro unique dans le réseau. Sélectionner le bien et les dates. Exporter le registre CSV depuis **Ventes** en vérifiant les filtres.
2. Saisir une commission fixe ou un barème à deux tranches. Avec **Diffusion externe des annonces**, publier explicitement la vente, puis générer un lien privé XML ou JSON pour l’organisation. Le retrait précède toute modification du prix ou du descriptif publié.
3. Enregistrer les offres et contre-offres datées. L’acceptation arrête la diffusion et écarte les autres offres en attente. L’expiration du mandat exclut également la vente du flux.
4. Suivre la promesse ou le compromis, le notaire, les conditions suspensives et le financement. L’acte exige un achat comptant ou un financement validé et toutes les conditions levées. Ces étapes enregistrent les actes déjà signés.
5. Avant l’acte, répartir la commission TTC entre mandataires et apporteurs. Chaque part est arrondie au centime inférieur. Le solde revient au réseau. Après l’acte, le réseau enregistre les factures et les règlements, y compris partiels. Une vente perdue peut être archivée directement. Une vente signée attend le règlement des parts.

Un mandataire ayant accès à la vente peut envoyer sa facture au réseau depuis sa propre organisation professionnelle avec la facturation électronique configurée. L’envoi utilise la part TTC exacte et une TVA positive. Pour les autres bénéficiaires ou une facture externe, le réseau peut enregistrer la facture reçue. Aucune saisie de règlement ne déclenche de virement.

### Repérer un mandat expiré

Dans **Ventes**, recherchez le numéro du mandat ou utilisez **Ventes à traiter**. Un mandat expiré sur une vente encore ouverte apparaît dans cette liste même si la prochaine relance est prévue plus tard. Le suivi commercial conserve l’annonce pour permettre son retrait. Le bien disparaît du flux de vente et des suggestions aux acheteurs.

Les **Indicateurs du portefeuille** comptent les biens disponibles, les annonces incluses dans le flux et les mandats expirés sur les dossiers accessibles. La présence dans le flux ne confirme pas la publication sur un portail partenaire.

## Assistant MCP

Pour les ventes, `agency_records` distingue la disponibilité du bien (`saleAvailable`), l’expiration du mandat sur un dossier ouvert (`saleExpired`), la conservation de l’annonce (`saleAdvertSaved`) et sa présence dans le flux (`salePublished`).

Utiliser `agency_directory` et `agency_records` pour retrouver les identifiants. Le propriétaire configure le profil avec `agency_agent_portfolio`. Pour chaque opération, `agency_trade` attend la version de la fiche, les montants en centimes et les taux en points de base. Relire la fiche après modification. Les indices commencent à zéro.

`agency_visit_report` renvoie le PDF privé à partir de l’indice de visite. `agency_channels` indique si le flux `salesexport` est disponible. `agency_feed_link` crée ou révoque le lien. `agency_commission_invoice` peut envoyer une facture réelle. Confirmer l’émetteur, le numéro, la TVA, le total et l’échéance avant envoi.

En France, pour un agent commercial personne physique habilité par un titulaire de carte, [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F32994) précise les limites sur les fonds, les consultations juridiques et la rédaction d’actes, avec une exception pour certains mandats au profit du titulaire. Distinguer ce statut de celui d’un titulaire de carte. L’affichage de la démo ne constitue pas un contrôle d’autorisation.
