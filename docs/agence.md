# Agences immobilières

## Accès rapide

Pour une agence ayant activé la mise en location, la gestion locative ou la transaction, **Espace commercial** remplace **Espace agence**. Le journal des mandants, les mandats locatifs et les interventions se trouvent dans **Gestion locative**. Les autres organisations conservent leur navigation habituelle.

### Dossiers du portefeuille

Le tableau de bord d’une organisation professionnelle distingue **Dossiers gérés** et **Biens gérés**. Choisir **Nouveau dossier bailleur** pour une personne physique ou une indivision, **Nouveau dossier SCI** pour une société civile immobilière et la création d’une copropriété pour un mandat de syndic. Le nom du dossier sert au classement interne. Saisir l’identité et l’adresse du bailleur pour les documents destinés aux locataires. Le dossier et le mandat sont distincts. La création d’un dossier ne vaut pas signature d’un mandat.

Le parcours d’un bailleur particulier conserve l’intitulé **Location en nom propre**. Le changement de vocabulaire pour les agences ne modifie ni le régime fiscal, ni la propriété des biens, ni les permissions.

### Équipe

Le propriétaire choisit **Équipe → Inviter un collaborateur**, renseigne son adresse, son métier et ses dossiers. Le commercial salarié suit ses fiches sans accès à la comptabilité. Le mandataire indépendant doit également disposer d’une habilitation datée. Une invitation pour la même adresse remplace le code précédent.

Transmettre le code privé par un canal adapté ou choisir **Préparer l’e-mail** pour ouvrir sa messagerie. Aucun message ne part automatiquement. Le collaborateur crée ou active son compte à cette adresse, puis utilise **Tableau de bord → Rejoindre mon agence**. Le code est à usage unique et expire après sept jours. Le propriétaire peut le révoquer dans **Équipe**.

Après acceptation, attribuer les fiches dans **Suivi commercial → Attribuer**. Les deux profils commerciaux ne voient que les fiches attribuées dans leur portefeuille. Le propriétaire peut basculer entre **Toute l’équipe** et **Mon activité**. Modifier un périmètre dans **Équipe → Portefeuilles et habilitations**. Pour retirer un membre, ouvrir **Gérer les collaborateurs**.

### Liens publics et diffusion

Dans **Espace commercial → Annonces**, le propriétaire choisit une annonce locative ouverte.

- **Candidatures publiques** permet de saisir les justificatifs et la durée de conservation, puis **Activer le lien** génère la page de candidature.
- **Visites publiques** permet de sélectionner un responsable, une date et une heure. **Ouvrir le créneau** affiche le lien de réservation.
- Avec le module **Diffusion externe des annonces**, sélectionner les fiches via **Diffusion** puis choisir **Générer mon flux**. Réserver ce lien privé à l’intégrateur. Dans **Ventes**, utiliser **Créer le lien privé** pour le flux de vente distinct.

## Site vitrine

Le site est désactivé par défaut. Le propriétaire d’une organisation professionnelle ouvre **Site vitrine**. Renseigner une adresse permanente unique, un nom et un e-mail publics. Personnaliser la couleur, le logo, la présentation, le téléphone et les mentions professionnelles. Enregistrer hors ligne pour préparer les fiches.

Le menu suit les activités configurées par l’agence.

| Activité | Rubriques publiques |
| --- | --- |
| Transaction immobilière | **Acheter** affiche les ventes et **Vendre** propose une demande d’estimation. |
| Mise en location | **Louer** affiche les locations disponibles. |
| Gestion locative | **Gestion locative** présente les services aux propriétaires. |
| Syndic | **Syndic** propose une prise de contact pour la copropriété. |

Dans **Personnaliser les pages de services**, saisir les textes pour la vente, la gestion ou le syndic. Un texte par défaut est proposé si le champ reste vide. La prise de contact ouvre la messagerie du visiteur avec un objet prérempli. Le lien **Mon Espace** reste présent pour tous et ouvre le tableau de bord sécurisé du compte Syncoop.

Sélectionner un bien dans **Annonces de la vitrine**, rédiger le titre et le descriptif publics et ajouter éventuellement une photo. Les notes internes restent privées. Pour une location, cocher les liens de visite et de candidature à afficher si ces services sont ouverts. Contrôler les informations et les mentions à publier avant de cocher **Activer le site vitrine de cette agence** et d’enregistrer.

### Rechercher un bien et recevoir des alertes

Dans **Site vitrine**, renseigner si nécessaire la présentation publique de l’équipe, le barème et les mentions légales. La présentation est un texte libre. Les collaborateurs et leurs coordonnées privées ne sont jamais publiés automatiquement. Le plan XML se trouve à `/agence/identifiant?sitemap=xml`. Les fiches portent un titre, une description, une URL canonique et des métadonnées Open Graph.

Dans **Acheter** ou **Louer**, filtrer par commune, budget en euros, surface et nombre de pièces minimum. Appliquer les filtres avant de demander une alerte. Si l’agence active cette option, un visiteur peut enregistrer sa recherche par e-mail. Le lien de confirmation expire sous 24 h. Une recherche confirmée dure six mois. Le traitement `jobs/agencyNotices.js` vérifie les fiches publiques disponibles et propose au plus un nouveau bien par recherche et par passage. Chaque alerte contient un lien de désabonnement. La vente et la location restent distinctes.

### Boîte de réception

- **Vitrine** reçoit les demandes générales, les demandes liées à une fiche et les projets d’estimation, de gestion ou de syndic. Nom, e-mail et message sont obligatoires. La commune, la surface, le type de bien, l’occupation ou le nombre de lots précisent le projet selon le service. Les coordonnées sont déclaratives. Le propriétaire reçoit une notification suivant ses préférences.
- Le propriétaire peut rechercher une demande par contact, texte, statut ou responsable, la confier à un gestionnaire habilité, la convertir une fois en prospect dans un dossier ou la supprimer. Un gestionnaire voit les demandes qui lui sont affectées. Les statuts sont **Non lu**, **Lu**, **Traité** et **Archivé**. Une nouvelle réponse remet le fil en non lu. Une conversion réutilise le contact du dossier si son adresse existe déjà.
- **Tous les biens** regroupe les messages collectifs des biens autorisés et les échanges privés auxquels le lecteur participe. Filtrer par bien ou rechercher dans les objets, noms et messages. Le menu de chaque conversation permet de la marquer comme lue, non lue, traitée ou archivée pour son propre compte. Une nouvelle réponse reçue rouvre le fil. Les messages des biens acceptent un PDF ou un JPEG de 5 Mo maximum accessible aux seuls lecteurs du message. **Répondre à tous** nécessite le droit de diffusion. **Écrire en privé** ouvre un échange distinct avec l’auteur du dernier message collectif.
- **Portail client** regroupe les échanges par contact dans les dossiers autorisés. Répondre sur le portail, demander un justificatif ou ouvrir celui reçu. Les pièces ne sont jamais reprises dans les fiches publiques.

Pour une réponse de vitrine, vérifier l’adresse et le contenu avant envoi. Un PDF ou JPEG peut être joint au courriel. Le fil conserve le nom de la pièce envoyée. La réponse part via le serveur SMTP configuré. Le dernier lien envoyé permet une réponse pendant 30 jours, une seule fois. Désactiver la vitrine coupe les réponses publiques et conserve les messages. Les outils MCP `agency_inbox` et `message_conversation` respectent les permissions du lecteur.

### Passerelle de réponses par e-mail

Le module facultatif **Inbound email · Syncoop** ajoute une adresse de réponse propre au dernier envoi. Il ne relève aucune boîte IMAP. Configurer dans l’administration un domaine de réception et un secret aléatoire de 32 à 128 caractères. Configurer chez le prestataire la réception de `reply+…@domaine` puis la transmission HTTPS vers `/api/agency-replies` avec `Authorization: Bearer <secret>` et un corps JSON.

```json
{"to":"reply+<identifiant>@reponses.exemple.fr","from":"visiteur@example.org","text":"Samedi à 10 h me convient."}
```

La passerelle doit vérifier l’expéditeur, conserver l’adresse destinataire complète et extraire au plus 3 000 caractères de texte sans citation. Syncoop vérifie l’adresse du contact, le domaine, la durée de validité et l’identifiant avant d’ajouter la réponse. Les pièces entrantes de la passerelle ne sont pas importées. Utiliser le portail pour les justificatifs. Tester d’abord sur un domaine de démonstration.

### Protection des formulaires publics

Dans **Administration → Modules → CAPTCHA**, activer un seul fournisseur. Les deux sont désactivés par défaut pour toute l’instance. Le CAPTCHA local est prioritaire si les deux sont actifs. Son code visuel expire après cinq minutes et une tentative. Pour Google reCAPTCHA v2, utiliser les clés du mode case à cocher, déclarer les domaines dans Google et inscrire les domaines supplémentaires séparés par des virgules dans le module. Le navigateur communique alors avec Google. Prévoir cette information sur la vitrine.

Le contrôle s’applique à l’inscription, à la récupération du mot de passe et, sans session, au contact, à la demande du code de visite et à la réservation. Un domaine dédié doit également relayer `/captcha/*`. Une connexion à Syncoop sur un autre domaine ne se transmet pas à la vitrine.

### Accès public

Le site est accessible sans compte à `/agence/identifiant`. Les coordonnées de l’agence sont publiques. Les visiteurs peuvent partager le lien d’une fiche. Une location fermée, une vente acceptée ou un mandat expiré ne sont plus proposés. Une révision des conditions de vente demande une nouvelle sélection. Désactiver le site conserve les fiches et coupe immédiatement leur accès public. Le site et les flux partenaires sont indépendants.

### Domaine dédié facultatif

L’exploitant doit contrôler le domaine, faire pointer son DNS vers le serveur HTTPS et configurer le proxy. Avec le déploiement Caddy HTTPS du projet, monter un répertoire en lecture seule sur `/etc/caddy/sites` du service `web`. Y créer un fichier par agence, par exemple `parc.caddy`. Remplacer le domaine fictif et l’identifiant par ceux de l’agence.

```caddyfile
http://biens.exemple.fr:8081 {
    redir https://biens.exemple.fr{uri} 308
}
https://biens.exemple.fr:8443 {
    handle /captcha/* {
        import backend
    }
    handle / {
        rewrite * /agence/agence-du-parc
        import backend
    }
    respond 404
}
```

Recréer le service web après vérification de la configuration. Contrôler le certificat et tester l’accueil et une fiche avec sa chaîne de requête. Seule la racine du domaine est reliée à cette vitrine. Les formulaires de réservation et de candidature restent sur l’adresse sécurisée de l’application. Retirer le domaine du serveur lors de sa résiliation.

### Assistant

Les outils `agency_team`, `agency_salesperson_portfolio` et `agency_agent_portfolio` gèrent les invitations et les affectations. `agency_website` présente la sélection et `agency_website_manage` remplace les paramètres ou une fiche complète, retire une fiche ou désactive le site. Confirmer toute publication et conserver les codes d’invitation confidentiels.

## Contrat de syndic

Dans **Mandats**, enregistrer les conditions, rouvrir le mandat et choisir **Contrat de syndic**. Le modèle vise les sociétés exerçant comme syndics professionnels en France. Il adapte les données publiques DILA, base LEGI, [annexe 1 du décret du 17 mars 1967](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053191406), version du 25 décembre 2025, licence ouverte 2.0. Les champs adaptés concernent la personne morale, les choix du forfait et la présentation des tarifs. Contrôler les mentions et l’actualité du modèle avant utilisation.

Vérifier l’aperçu puis archiver le projet. Le PDF reste réservé aux gestionnaires et auditeurs dans la GED. La version archivée conserve les clauses et les prix. Ajouter la proposition à l’AG puis, lors de la génération des convocations, choisir explicitement le projet à joindre. Préparer séparément la [fiche d’information sur les prix et les prestations](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000044030465).

Dans **Versions archivées et dépôt signé**, déposer le PDF signé en regard de la bonne version. Ce dépôt déclaratif ne vérifie pas les signatures et ne vaut pas décision d’AG. La génération n’écrit aucune opération comptable.

## Démarrer

Créer une organisation de type **Agence immobilière ou syndic professionnel**, saisir son SIREN, puis sélectionner les activités. Une organisation professionnelle existante conserve le syndic par défaut. Son propriétaire peut ouvrir **Espace agence → Configurer l’agence** dans le menu de gauche pour ajouter la gestion locative ou la mise en location, personnaliser le nom du portail, sa couleur et son adresse de contact.

Le tableau de bord présente les structures et les biens. Dans le menu de gauche, **Suivi du cabinet** regroupe les indicateurs du syndic. Les accès aux mandats, prestations, visites, contentieux, honoraires et portefeuilles dépendent des activités et des droits de chacun.

L’agence conserve ses portefeuilles et remplacements. Créer les dossiers locatifs habituels, en nom propre ou en SCI selon le bailleur, et y enregistrer les biens. Un mandant particulier n’a pas besoin de créer une société. Dans l’espace agence, le filtre vide affiche les dossiers autorisés. Sélectionner un dossier pour créer des fiches. Le bouton **Baux et loyers** ouvre le parcours locatif existant.

| Rôle | Actions |
|---|---|
| Propriétaire de l’organisation | Configure les activités, accorde les accès au portail, valide les mandats et saisit les mouvements |
| Gestionnaire standard | Suit les contacts, messages, tâches, annonces et candidats de son portefeuille, consulte les comptes rendus |
| Comptable | Consulte son portefeuille et exporte les données |
| Technique, assistance et contentieux | Conservent leurs écrans spécialisés du cabinet |
| Client invité | Consulte les éléments associés à sa fiche et échange avec l’agence |

Les alertes filtrent les tâches échues, les candidatures reçues et les mandats arrivant à échéance sous 90 jours. Les compteurs par collaborateur indiquent les dossiers en cours et en retard dans chaque onglet concerné. La date d’un prospect ou d’une vente est celle de la prochaine échéance.

- **Gestion locative** donne accès aux interventions par bien. Les prospects sont aussi accessibles avec la mise en location ou la transaction seules. Sélectionner un contact, un responsable et une date. L’étape « Mandat gagné » ne crée pas de contrat.
- **Mise en location** permet de planifier les visites d’une annonce ouverte. Deux visites actives du même responsable ne peuvent pas débuter à la même heure. Passer une candidature à **Acceptée** puis choisir **Préparer le bail**. Vérifier le nom, le prénom et les conditions du bail avant enregistrement.
- **Transaction immobilière** ajoute le suivi des ventes de l’estimation à l’acte signé. Il est désactivé par défaut. Le montant reste commercial et ne génère aucune écriture. **Réviser le prix et la commission** conserve les anciennes valeurs et la prochaine échéance. Le tableau totalise les prix et les commissions par étape pour les ventes filtrées. Un tiret indique une commission inconnue. Les dossiers perdus ou signés ne permettent plus de réviser le prix. Désactiver cette activité masque les dossiers et conserve leur historique.

### Traitements mensuels et gestion du mandat

Lors de la création du mandat, le propriétaire peut saisir ses clauses. **Projet de mandat PDF** reprend les données actuelles de l’agence, du mandant, du bien et les conditions du mandat. Il s’agit d’un document de travail. Une fois la signature obtenue, **Archiver le mandat signé** conserve chaque exemplaire PDF distinct dans la GED du dossier, avec une empreinte et un lien depuis le mandat. Le dépôt ne vérifie pas la signature. Ces exemplaires restent réservés aux gestionnaires et auditeurs.

Sélectionner un dossier locatif dans **Mandats locatifs**, puis **Traitements mensuels**. Le contrôle utilise les appels de loyer dont la date d’échéance est couverte par un mandat affiché. Il indique le reste dû, les retards, les réglages d’envoi du bail et les quittances manquantes. La génération groupée crée les documents admissibles dans la GED. Elle ne les envoie pas. En cas d’interruption, les documents déjà créés sont conservés. Rouvrir l’écran pour actualiser les résultats avant de reprendre.

**Renouveler ou résilier** enregistre une nouvelle échéance et un motif. Le serveur vérifie les périodes clôturées, les encaissements et les autres mandats du bien. Les modifications restent visibles dans la fiche. Cette opération ne signe aucun document. Le registre CSV est un export chronologique de la sélection. Après le dernier jour du mandat, le montant proposé au reversement inclut le reliquat de réserve.

### Automatiser les contrôles

Dans les paramètres de l’agence, activer les traitements souhaités. Les quatre options sont indépendantes et désactivées par défaut. Le traitement planifié des locations (`jobs/sci.js`, toutes les 12 h avec la planification interne) examine le mois précédent et le mois en cours. **Traiter le portefeuille** permet au propriétaire de reprendre un mois antérieur pour tous les dossiers actifs, même lorsqu’un filtre est affiché.

- Les quittances admissibles sont déposées dans la GED sans envoi. Les baux avec envoi automatique de quittances conservent leur propre circuit.
- Les retards créent une tâche par appel impayé. Les échéances de mandat créent une tâche par date de fin dans les 60 jours précédents. Ces tâches sont affectées au propriétaire et restent à valider manuellement.
- Pour chaque mois clôturé, un avis avec accès au compte rendu est déposé une seule fois sur le portail du mandant déjà invité et connecté. Si la clôture est tardive, relancer le mois concerné. Aucun courriel ne part de ce traitement.

Aucune clôture, facture ou opération bancaire n’est déclenchée par le traitement planifié.

### Clés, visites et comptes rendus

Dans un mandat de gestion, une annonce ou une vente rattachée à un bien, ouvrir **Registre des clés**. Identifier chaque trousseau par un repère neutre. Ne jamais saisir de code d’accès. Enregistrer la réception, le prêt, le retour du prêt puis la restitution. Le registre est commun aux fiches du même bien et conserve la chronologie. Les outils MCP `agency_keys` et `agency_keys_record` consultent le registre et enregistrent les mouvements confirmés. Un prêt en cours doit revenir à l’agence avant restitution.

Dans le **Suivi commercial** du prospect, enregistrer une visite effectuée. **Document et signature** crée une fois le PDF dans les documents réservés aux gestionnaires puis ouvre le parcours de signature existant. Vérifier le contenu, le signataire et le fournisseur avant envoi. Le PDF inclut la note de visite. Pour le propriétaire, rédiger séparément le compte rendu. L’envoi se fait sur le portail lié au vendeur ou au bailleur du mandat applicable le jour de la visite. La note interne ne part pas automatiquement.

Le rapprochement des critères d’un prospect avec les biens du dossier reste interne. Les alertes publiques reposent sur une recherche confirmée par le visiteur. Créer un prospect ne l’inscrit à aucune liste.

### Réservation publique d’une visite

Dans **Annonces → Visites publiques**, le propriétaire choisit le collaborateur, le jour et l’heure du serveur (Europe/Paris par défaut). Le premier créneau génère un lien par annonce. Vérifier le titre avant de partager ce lien. La page affiche le nom commercial, le titre et les horaires disponibles sans montrer les autres visiteurs, les notes ou les collaborateurs.

Par défaut, le visiteur choisit un créneau et indique son nom et son adresse électronique. La visite reste à confirmer par l’agence. Dans les réglages de mise en location, ou via MCP avec `agency_visit_settings`, le responsable peut exiger un prénom distinct, un téléphone, une adresse vérifiée et jusqu’à cinq réponses, autoriser un message libre ou confirmer automatiquement. Le délai minimum est de 0 à 720 heures. La durée de 5 à 240 minutes (30 par défaut) s’applique aux nouvelles visites. Deux visites d’un même agent ne peuvent pas se chevaucher.

Une session Syncoop active préremplit les coordonnées et rattache la visite si l’adresse correspond. Sinon, le visiteur peut demander un code par e-mail (SMTP requis, valable 15 minutes, cinq essais). Ce code est obligatoire si l’agence exige une adresse vérifiée. Après vérification, un compte actif correspondant retrouve la visite sur son tableau de bord et peut l’annuler. Une adresse déclarée seule ne crée aucun lien. La réservation ne donne aucun droit sur la fiche client. Un créneau peut être annulé depuis les visites. Révoquer le lien ou clôturer l’annonce retire les créneaux libres sans annuler les réservations prises.

Avec MCP, utiliser `agency_import` avec `openSlot` et les champs `listing`, `person`, `date`, `time` (HH:mm), puis lire `bookingUrl` avec `agency_records` sur les annonces. L’action `revokeSlots` prend le champ `listing`.

### Prestataires d’annonces

Les fournisseurs **Anthropic (Claude)**, **OpenAI** et **Mistral** sont désactivés par défaut. L’administrateur active chaque module et choisit son modèle. Avec une clé globale, les organisations sans clé locale peuvent utiliser le compte de l’exploitant. Sans clé globale, le propriétaire connecte le compte dans les paramètres de l’organisation, onglet des prestataires. Ce réglage est disponible même sans activité d’agence dès qu’un fournisseur IA est activé. Les appels peuvent être facturés par le fournisseur. La lecture des factures nécessite une activation distincte. Choisir le lecteur du même fournisseur et régler ses quotas. Pour Claude, une clé dédiée existante reste prioritaire et réservée aux factures. Sans compte utilisable, la lecture reste locale.

L’annonce reste interne jusqu’à une publication explicite. Sous **Annonces**, le propriétaire peut connecter un compte auprès d’un module actif. **Diffusion** affiche les prestataires disponibles et la portée du compte. Relire le texte avant toute transmission, y compris à une IA. Le brouillon proposé par l’IA reste dans la boîte de dialogue. Le retrait se fait séparément auprès de chaque passerelle, avant de clôturer l’annonce, de déconnecter le compte ou de désactiver la mise en location.

Le type `aiprovider` fournit `generate(credentials, { system, input, maxTokens })` et renvoie du texte. Chaque fonctionnalité définit ses instructions et les données à transmettre. Pour la rédaction, seuls le titre, le loyer en euros et le texte saisi accompagnent les instructions. Le brouillon est limité à 3 000 caractères.

La passerelle facultative **Publication directe (API HTTPS)** accepte une adresse HTTPS publique de base et une clé globale ou, dans **Annonces**, une adresse et une clé par organisation. Le service distant doit accepter une authentification Bearer et répondre avec un statut 200, 201 ou 204. La vérification utilise `GET /account`, la publication `PUT /listings/{key}` avec le JSON ci-dessous et le retrait `DELETE /listings/{key}` (404 également accepté pour le retrait). Il faut déployer un récepteur compatible ou utiliser un module propre au diffuseur. Aucun portail commercial n’est préconfiguré. Retirer les annonces avant de changer de destination ou de désactiver le module.

Le type `listingfeed` fournit `publish(credentials, payload)` et `withdraw(credentials, { key })`. La passerelle doit utiliser la clé stable de l’annonce pour mettre à jour une publication existante. Les données transmises sont `transaction` (valeur `rent`), `key`, `title`, `rent` en centimes et `text`. Le module lève une erreur en cas d’échec.

Chaque module déclare ses champs de compte et sa fonction de vérification. Il peut aussi fournir `globalAccount(settings)` pour autoriser explicitement des identifiants globaux provenant des paramètres du serveur. Un compte connecté par l’agence est prioritaire. Une clé locale illisible désactive le prestataire pour cette agence. Aucun prestataire de diffusion ou de rédaction d’annonces n’est livré activé.

### Portails commerciaux

Pour les locations en France, saisir dans **Diffusion → Données publiques des portails** la commune, le code postal, le type (maison ou appartement), la surface, le nombre de pièces, les charges et les honoraires. Vérifier que le loyer est charges comprises. Les champs du formulaire sont en euros, ceux de l’API en centimes. Vérifier les photos et le texte avant toute transmission.

### Diffusion externe des annonces

Dans l’administration du serveur, ouvrir **Diffusion des annonces** et activer **Diffusion externe des annonces**. Chaque organisation professionnelle ayant activé la mise en location gère sa diffusion dans **Annonces**. Le flux principal Syncoop fonctionne sans saisir d’identifiant.

**Vente.** Dans **Ventes**, le flux Syncoop dédié utilise `transaction=sale`, un prix total `salePriceCents` et des honoraires `commissionCents`. Le lien couvre les ventes publiées de toute l’organisation. Les connecteurs de portails et réseaux sociaux restent réservés aux locations. Voir le [parcours mandataire](mandataire.md).

**Flux locatifs.** Les annonces portent `transaction=rent`. Les anciens enregistrements locatifs sans ce champ restent lisibles avec leur loyer mensuel. Les mandats de vente et les transactions de type vente sont exclus. Le XML Green-Acres exige `advert_type=rentals`, Kyero exige `price_freq=month`. Avant de proposer la vente sur ces portails, ajouter un schéma de prix de vente, des validations et des tests propres à chaque destination. Ne jamais déduire une vente de l’absence de loyer.

**Ajouter une destination** permet de nommer plusieurs flux Syncoop XML/JSON, flux Green-Acres ou Kyero et passerelles HTTPS. Les profils appartiennent à l’organisation. Le module réutilise les comptes historiques des portails. Vérifier les liens existants lors de son activation.

- **Sélection individuelle** permet de choisir les annonces destination par destination.
- **Toutes les annonces du flux principal** reprend uniquement les annonces approuvées dans le flux principal, actuelles et futures. Pour une ancienne annonce sans copie des données publiques, actualiser la sélection du flux principal. Un format incompatible peut bloquer la mise à jour. Suspendre cette destination ou corriger les champs manquants.
- La passerelle HTTPS vérifie le compte à la création. Chaque envoi est manuel. Les clés des destinations sont chiffrées et ne sont pas retournées au client.
- **Suspendre** coupe l’accès à cette destination. **Reprendre** réactive le même lien. Les autres destinations, y compris les flux qui reprennent la sélection principale, restent indépendantes. Pour supprimer une destination, retirer ses publications individuelles. La dernière lecture ou transmission réussie et la date d’un éventuel échec concernent le transfert, sans garantie de mise en ligne.

#### Partage du flux Syncoop

1. Dans **Ajouter une destination**, choisir **Flux à récupérer (XML / JSON)** et son format. Pour le flux principal déjà présent, choisir XML (par défaut) ou JSON puis **Générer mon flux**. Le lien peut être créé avant la première annonce.
2. Copier immédiatement l’URL privée. Toute personne qui la détient peut lire la sélection de tous les dossiers de cette organisation. Seule une empreinte du lien est conservée.
3. Choisir **Inclure dans le flux** sur chaque annonce à partager. Vérifier le fichier téléchargé et faire confirmer le format Syncoop par l’intégrateur avant de lui transmettre le lien. [Exemple XML](annonces-exemple.xml) et [exemple JSON](annonces-exemple.json).
4. **Remplacer le lien** invalide l’ancien et applique le format choisi. **Révoquer le lien** arrête le partage sans effacer la sélection. Après le retrait de la dernière annonce, le flux générique reste accessible avec une liste vide. Un import de remplacement peut retirer les annonces absentes.

Le JSON contient `version` et un tableau `listings`. Il reprend les champs de chaque `listing` XML. Montants en centimes, surfaces en m². L’intégrateur lit ce flux par GET. La publication directe décrite plus haut envoie au contraire chaque modification vers un serveur distant.

Via MCP, consulter `agency_channels`. L’outil `agency_destination` crée un flux nommé (`adapter=generic`, `kyero` ou `greenacres`, `all=true` pour reprendre la sélection principale), le suspend, le réactive ou le supprime. Saisir les clés HTTPS dans l’interface de l’agence. Préparer ou retirer les annonces avec `agency_listing` puis utiliser `agency_feed_link` avec l’identifiant fourni par `agency_channels` (`provider=listingexport` pour le flux principal), `action=share` et `format=xml` ou `json`. Utiliser `action=revoke` pour couper l’accès.

### Réseaux sociaux

Activer les modules souhaités dans **Diffusion des annonces**. Chaque module fonctionne indépendamment du flux principal. Les annonces internes ne sont jamais publiées par leur simple création.

- **Partage manuel** propose la feuille de partage du navigateur si elle est disponible et la copie du texte. La personne choisit elle-même l’application et le destinataire.
- **Facebook** publie un texte ou une [photo avec légende](https://developers.facebook.com/docs/graph-api/reference/page/photos/) sur une Page. Utiliser l’identifiant numérique de la Page et son jeton autorisé à publier. [Documentation Page Feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/).
- **Instagram** utilise un compte professionnel relié à une Page via Facebook Login. Renseigner l’identifiant Instagram et un jeton autorisé pour ce compte. La publication comprend le texte et une URL HTTPS publique donnant accès à une image JPEG. Meta récupère l’image. [Documentation Instagram de Meta](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api).
- **LinkedIn** publie du texte sur une page d’organisation, avec une [image JPEG ou PNG](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api) facultative pour les automatismes. Fournir l’identifiant numérique et un jeton qui permet de consulter l’organisation et d’y publier. [Documentation Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api).

Dans **Annonces**, le propriétaire connecte un compte par réseau et par organisation. Les jetons sont fournis par l’organisation, chiffrés sur le serveur et à renouveler dans l’interface. Les modules ne lisent pas les e-mails. L’identifiant du compte désigne la destination. L’envoi manuel reprend l’aperçu et, pour Instagram, l’image choisie. Le modèle facultatif accepte `[[title]]` (intitulé), `[[rent]]` (loyer) et `[[text]]` (texte public saisi). Vérifier que le texte mentionne bien une location.

Dans **Annonces → Régler la publication**, le propriétaire choisit le mode par compte. L’automatisme nécessite le module **Diffusion externe des annonces** et la mise en location. Il se déclenche sur **Diffusion → Flux principal → Inclure dans le flux**, même sans URL de flux partagée. Les annonces déjà incluses ne sont pas publiées rétroactivement.

| Mode | À l’approbation du flux principal |
|---|---|
| Manuel (par défaut) | Aucun envoi ni proposition |
| Avec validation | Le texte est enregistré pour relecture dans **Diffusion → Réseaux sociaux** |
| Automatique | Envoi immédiat après enregistrement |
| Planifié | Envoi au prochain créneau quotidien dans le fuseau affiché |

Seules les locations sont admises. Le modèle du mode automatique a priorité sur celui du compte. L’option de visite ajoute le lien public existant au moment de l’approbation. Ouvrir les créneaux au préalable. Une photo publique est obligatoire pour Instagram. Les notes internes restent privées. Actualiser le flux ne republie pas une annonce déjà envoyée. Changer les règles annule les propositions et programmations automatiques en attente du réseau concerné. Reconnecter le compte impose de réactiver ses règles.

Retirer l’annonce du flux principal annule ses automatismes en attente. La clôture de l’annonce annule également les programmations manuelles. Pour [Facebook](https://developers.facebook.com/docs/graph-api/reference/page-post/) et [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api), le retrait à la clôture est une option séparée, désactivée par défaut. Il couvre aussi les envois manuels du compte. Le traitement planifié procède au retrait. Pour Instagram ou en cas d’échec, supprimer la publication sur le réseau puis confirmer le retrait manuel. L’historique des états est disponible par annonce et par réseau.

Dans **Diffusion**, renseigner le texte public, choisir le compte, relire l’aperçu puis publier, programmer en heure locale ou enregistrer pour validation. Le propriétaire peut valider une proposition enregistrée immédiatement ou pour plus tard. Une seule publication par annonce et par réseau est suivie. Une publication existante n’est jamais remplacée automatiquement.

Avec la planification interne, `jobs/social.js` examine les envois toutes les cinq minutes. En planification externe, prévoir la même exécution. Le traitement bloque l’envoi si le compte a été modifié, le module désactivé, le propriétaire changé, l’annonce clôturée ou le dossier archivé. Un envoi incertain n’est jamais relancé automatiquement. Vérifier le réseau avant toute nouvelle tentative. Annuler dans Syncoop empêche un envoi encore en attente et ne supprime aucune publication distante.

Via MCP, `agency_channels` indique les comptes et les règles sans jeton. `agency_social_settings` règle un réseau après confirmation. `agency_social` propose `list`, `review`, `approve`, `send`, `schedule`, `cancel`, `remove` (suppression distante) et `removed` (confirmation d’un retrait manuel). Utiliser le texte final, l’identifiant de destination et une date UTC pour une programmation. La validation reprend le texte enregistré. Fournir la révision retournée par `list` pour modifier un état existant.

### Vérification du flux proposé à Ubiflow

- [Ubiflow](https://www.ubiflow.net/blog/les-3-notions-a-connaitre-pour-optimiser-la-diffusion-de-vos-annonces-immobilieres-avec-ubiflow) accepte le XML, le JSON et les photos par URL. La structure des données doit être convenue avec son équipe. Le flux Syncoop distingue le loyer mensuel charges comprises, les charges et le loyer hors charges. Les honoraires sont séparés.
- [MonLoyer](https://monloyer.immo/guides/flux-xml) décrit une récupération par URL privée et mentionne un pivot AC3 / Pro-Immo. Syncoop propose le même mode de récupération, avec son propre schéma. L’export actuel fournit une seule photo facultative et ne contient pas de dépôt de garantie.
- [UP by Cellance](https://cellance-assist.freshdesk.com/support/solutions/articles/103000417927-transmission-des-annonces-via-l-api-ubiflow) décrit la gestion de campagnes via API, avec dates, choix des médias et suivi. Ces fonctions ne sont pas couvertes par nos exports.

Les tests vérifient la syntaxe XML et les valeurs de l’exemple Syncoop. Avant mise en production, demander à Ubiflow de tester la création, la modification et le retrait de la dernière annonce, puis vérifier les retours pour chaque portail. La révocation du lien Syncoop ne garantit pas la suppression distante.

### Formats des portails

**Green-Acres et Kyero** produisent des flux XML. Connecter un compte distinct par organisation (identifiant en minuscules, 1 à 15 caractères alphanumériques, tiret ou soulignement). Choisir la sélection, télécharger le flux complet et vérifier le résultat avant de communiquer une URL au portail. Le flux reprend les annonces sélectionnées de tous les dossiers, indépendamment du filtre affiché. Les montants des loyers et les surfaces sont entiers.

- [Green-Acres](https://www.green-acres.com/fr/GatewayInfo) utilise un flux de remplacement. Une annonce omise peut disparaître. Saisir un titre de 60 caractères maximum et des montants en euros entiers.
- [Kyero v3](https://help.kyero.com/estate-agents/xml-import-specification) utilise le loyer mensuel. Renseigner également le département et une photo publique HTTPS. Contrôler le fichier avec le validateur du portail.

Pour Green-Acres et Kyero, **Générer mon flux** autorise la lecture du XML par toute personne disposant de cette URL. La copier immédiatement. La remplacer invalide l’ancienne. Chaque mise à jour est visible sur le lien. Le retrait de la dernière annonce sélectionnée individuellement révoque le lien. Si la sélection principale devient vide, les flux de portails qui la reprennent deviennent indisponibles jusqu’à la prochaine annonce. Vérifier les suppressions auprès du portail, notamment après révocation. Avec MCP, `agency_channels` distingue les canaux XML (`exportFeed`), `agency_listing` prépare ou retire une annonce et `agency_feed_link` crée ou révoque le chemin du flux sur le serveur API.

Aucun connecteur direct Leboncoin ou SeLoger n’est fourni. [Demande d’intégration Ubiflow](ubiflow.md) pour faire étudier le flux Syncoop.

## Préparer les honoraires

Pour une prestation ponctuelle, saisir une référence unique par mandat, un intitulé, la date et le montant TTC. Le disponible du mandant diminue dès l’enregistrement. La banque ne diminue qu’au prélèvement effectif.

Dans **Mandats locatifs**, choisir le mois puis **Préparer les honoraires**. Le tableau et son export CSV en centimes détaillent les honoraires et prélèvements du mois par mandat. Le reste à prélever est cumulé à la fin du mois. Sans taux de TVA connu, la ventilation HT et TVA reste indéterminée. La consultation et l’export ne créent aucune facture.

Pour un mandant particulier avec adresse française et TVA positive sur les honoraires, choisir **Particulier · PDF** après clôture. Vérifier la période, le numéro, l’échéance et le destinataire. La validation réserve définitivement le mois et le numéro dans la même série que les factures professionnelles. Le PDF reste téléchargeable dans le tableau et les factures de l’organisation. Le remettre au client séparément. Il n’est transmis ni à la plateforme ni au portail.

Une fois le mois clôturé, le propriétaire peut choisir **Facturer** pour un mandat avec honoraires positifs et TVA positive. La ventilation du journal doit correspondre au calcul de TVA sur le total HT. Vérifier le client professionnel français, son SIREN, son adresse, le numéro de facture et l’échéance avant envoi à la plateforme connectée de l’organisation. Le mode test ne réserve pas la période. En production, la réservation du mandat et du mois empêche un second envoi, même si le numéro change. En cas d’échec, vérifier l’état dans les factures électroniques et auprès de la plateforme avant toute correction.

Une fois le PDF émis ou l’envoi confirmé, **Rapprocher** associe un prélèvement existant du même mandat à cette facture, y compris un prélèvement effectué plus tard. Plusieurs prélèvements sont possibles dans la limite du TTC. Chaque prélèvement est associé en totalité à une seule facture. **Détacher** annule le lien avant une éventuelle contrepassation. Ces liens internes ne modifient ni la banque ni le statut de paiement sur la plateforme.

Avec MCP, utiliser `agency_import` avec l’action `serviceFee`, sa référence `serviceRef` et le montant TTC `amount` en centimes. Consulter le récapitulatif avec `agency_fees`. Après confirmation explicite, `agency_issue_fee` transmet la facture pour un mandat marqué `billable`. Pour le rapprochement, utiliser `agency_import` avec `matchFee`, les identifiants `mandate`, `invoice`, `collection` et l’action `link` ou `unlink`.

## Importer

Dans **Contacts** ou **Mandats locatifs**, sélectionner un dossier puis **Importer**. Utiliser un CSV ou la première feuille d’un XLSX de 2 Mo et 500 lignes de données au maximum. L’ordre des colonnes est libre. Les en-têtes sont en français.

```csv
Nom;Email;Téléphone
Camille Martin;camille@example.org;0600000000
```

Le téléphone est facultatif. Le contrôle repère les adresses déjà présentes dans le dossier et celles répétées dans le fichier. Seules les lignes valides sont proposées à l’import.

```csv
Mandat;Date;Référence;Montant;Charges
G-104;2026-06-05;JUIN-104;950,00;100,00
```

Pour les encaissements, créer les mandats au préalable. Saisir le montant total encaissé et les charges incluses, en euros, avec deux décimales au maximum. Utiliser des références bancaires uniques dans l’organisation. Classer les opérations dans l’ordre chronologique pour chaque mandat. Une erreur de validation à la confirmation annule tout le lot.

## Tenir le journal des mandants

Quand plusieurs lignes du relevé correspondent au même mouvement du journal, choisissez manuellement la bonne ligne. Une suggestion ne valide aucun rapprochement. L’assistant utilise la version de ligne fournie par `agency_bank_review` pour confirmer ou annuler une opération via `agency_bank_match`. Après une modification concurrente, rechargez le relevé.

Le journal auxiliaire ne génère aucun ordre bancaire. Dans **Mandats locatifs → Encaissement**, sélectionner le bail du bien pour enregistrer en une seule fois le mouvement mandant et le paiement du locataire dans les livres du bailleur. Vérifier la date de début et le locataire. Le bail reçoit le montant total, même en cas de règlement partiel. Les charges saisies servent au calcul des honoraires du mandat. Le compte locataire conserve ses règles habituelles d’affectation des paiements.

**Si le loyer existe déjà**, utiliser **Rapprocher un loyer déjà enregistré** uniquement lorsque l’agence a reçu les fonds. Les paiements confirmés du bien, sans source affectée et compris dans la période du mandat, sont proposés. La sélection reprend la date et le montant. L’extourne du rapprochement conserve le paiement initial. Les paiements en ligne, les opérations pour le compte d’un associé et les reprises sont exclus.

Les colonnes facultatives **Bail** et **Opération** acceptent les identifiants Syncoop. Sans ces colonnes, l’import alimente uniquement le journal. **Bail** seul crée un nouveau paiement. **Bail** et **Opération** ensemble rapprochent un paiement existant. Ne pas importer une seconde fois un paiement avec une nouvelle référence. Les droits, les liens et les montants sont revérifiés à la confirmation.

Les mouvements liés portent la mention **Bail** et la fin de son identifiant. Les corriger depuis le journal par une extourne, qui crée aussi un remboursement sur le bail à la date choisie. La modification et la suppression directes du paiement lié sont bloquées. Si une écriture échoue, par exemple sur un exercice clôturé, les deux livres restent inchangés.

1. Associer le mandat au contact et au bien. Le numéro est unique dans l’agence et les périodes d’un même bien ne se chevauchent pas. Le taux TTC s’applique au montant encaissé hors charges, avec arrondi au centime par encaissement.
2. Si nécessaire, reprendre le solde disponible positif comme première écriture. La reprise ne calcule aucun honoraire.
3. Enregistrer les encaissements et dépenses justifiés. Le coût interne ne réduit que la marge indicative, calculée comme les honoraires TTC moins les coûts renseignés.
4. Filtrer les mandats, contrôler les montants et préparer les reversements. Le montant proposé déduit la réserve de trésorerie facultative du mandat. Une préparation réserve les fonds sans modifier la banque. Les lots sont limités à 500 réservations.
5. Effectuer les virements hors de Syncoop. Après vérification du relevé bancaire, confirmer chaque paiement avec sa référence et sa date ou annuler la réservation. Enregistrer séparément les honoraires effectivement prélevés.
6. Utiliser une extourne motivée pour corriger une écriture. Un reversement retourné rétablit le disponible sans rouvrir l’ancienne réservation. Chaque correction garde le lien vers l’écriture initiale.
7. Comparer le journal exporté au relevé. La banque doit correspondre au disponible, augmenté du montant réservé et des honoraires restant à prélever. Les coûts internes et leur contrepartie sont analytiques. Les colonnes débit et crédit de l’export sont en centimes.

Dans la démonstration, 950 € dont 100 € de charges donnent 59,50 € d’honoraires à 7 %. Après 120 € de plomberie, le disponible atteint 770,50 €. La préparation place cette somme en attente. Après confirmation bancaire il reste 59,50 € en banque jusqu’au prélèvement des honoraires.

**Virements SEPA** produit un fichier XML de virements en euros pour les réservations ouvertes. Cette première version accepte les IBAN français. Le titulaire débiteur reprend le nom de l’organisation et les bénéficiaires reprennent le libellé de chaque contact. Vérifier ces noms et saisir les IBAN uniquement pour les lignes à inclure. Syncoop ne conserve pas ces IBAN. Le fichier contient les coordonnées bancaires et doit être protégé. Les identifiants de bout en bout sont stables, mais il reste possible d’exporter deux fois une réservation ouverte. Contrôler chaque dépôt auprès de la banque. [Format de référence EPC, pain.001.001.09](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2024-11/EPC132-08%20SCT%20C2PSP%20IG%202025%20V1.0.pdf).

Le mois choisi s’applique au PDF et à la balance mensuelle par mandat et par compte. Le journal CSV reste cumulatif. Le PDF groupé, limité à 100 mandats, est réservé à l’usage interne. Si le taux de TVA a été renseigné à la création du mandat, le journal et le PDF ventilent les honoraires TTC par encaissement. Un taux vide laisse cette ventilation indéterminée.

Après vérification du relevé et de la balance, le propriétaire peut clôturer un mandat jusqu’à un mois terminé inclus. Ce verrouillage est définitif dans l’application. Les corrections restent possibles par extourne à une date ouverte. La clôture du journal ne clôture pas l’exercice de la SCI.

## Portail

Dans **Contacts**, choisir le dossier, vérifier la fiche puis inviter le client. Transmettre personnellement le code confidentiel par un canal sécurisé. Il est valable 24 heures et utilisable une fois. Le destinataire se connecte à Syncoop et choisit **Rejoindre le portail de mon agence** dans son tableau de bord. Une nouvelle invitation remplace l’accès précédent. **Révoquer** coupe l’accès de cette fiche.

Dans un message, cocher **Demander un justificatif sur le portail** pour autoriser un dépôt unique de PDF ou photo. Le client voit la confirmation du dépôt. Le fichier est conservé dans la GED du dossier et consultable depuis le message par le gestionnaire. Pour un autre fichier, envoyer une nouvelle demande. Les visites planifiées peuvent être confirmées ou annulées depuis le portail. Les notes internes restent masquées.

Les messages sont visibles sur le portail, y compris les échanges antérieurs associés à cette fiche. Ne pas utiliser une fiche pour deux destinataires différents. Le bailleur peut télécharger son compte rendu cumulé. Pour un locataire, le propriétaire de l’organisation doit aussi partager explicitement le bail depuis le contact ayant la même adresse électronique. Le portail présente le reste dû, le dépôt versé et les quittances PDF déjà générées pour les loyers entièrement réglés.

## Données et intégrations

- `agencysettings` conserve une configuration par organisation et la version utilisée pour sérialiser les modifications concurrentes.
- `agencyrecords` regroupe des fiches validées par type dans `agencyRules.js`. Les clés de périmètre `hoa` et `condo` sont des ObjectId. Les liens métier utilisent des identifiants textuels validés. Les contacts sont uniques par dossier et adresse électronique. Les biens et les baux sont les enregistrements locatifs existants.
- `agencybills` réserve un couple mandat et mois et conserve les liens de rapprochement. La récupération sélective restaure cette réservation pour éviter une nouvelle émission. Les factures de l’organisation (`einvoices`) et les PDF locaux (`feepdfs`) relèvent de la sauvegarde complète.
- `agencyjournal` conserve les mouvements horodatés, leur auteur, la séquence par mandat et les lignes équilibrées en centimes signés. Les soldes sont recalculés. La suppression d’un dossier avec journal entraîne son archivage. Les accès au portail ne sont pas rétablis par une récupération sélective.
- Le bailleur peut également consulter son disponible et ses réservations et sélectionner un mois pour le PDF.
- Avec MCP, commencer par `agency_summary`, puis `agency_directory` pour identifier les dossiers et les collaborateurs. `agency_records` liste les fiches et les mouvements sans messages, coordonnées ou références bancaires. `agency_unmatched_rents` liste les paiements rapprochables.
- Avec le droit d’écriture, `create_rental_entity` crée un dossier bailleur vide et ouvre le premier exercice. Vérifier l’incidence sur l’abonnement et les doublons avant chaque création. `create_rental_record` ajoute un bien ou un bail simple en euros. `agency_import` accepte jusqu’à 500 actions dans une transaction. Utiliser les centimes et les points de base. Importer les contacts puis relire leurs identifiants avant les mandats. Les actions de journal restent réservées au propriétaire. Aucun outil ne transmet de virement. Pour les ventes, `saleTerms` attend `record`, `revision` (0 au départ), `amount`, `commission` en centimes et `date`.
- `agency_routines` consulte ou remplace la liste des automatismes activés. `agency_automation` exécute les options activées pour le mois. `agency_message` écrit sur le portail, avec `requestFile` pour demander une pièce. `agency_channels` liste les modules disponibles. `agency_listing` distingue le brouillon IA (`draft`), la publication (`publish`) et le retrait (`withdraw`). Confirmer chaque transmission et vérifier le compte avant l’appel. Les secrets et le contenu des justificatifs ne transitent pas par ces outils.
- Pour émettre un PDF local avec `agency_issue_fee`, passer `individual: true` et omettre `siren`.
- `agency_month` liste les appels du mois et le reste dû en euros. `generate_rent_receipt` utilise l’identifiant d’appel pour produire une quittance dans la GED. Les nouveaux outils sont proposés aux comptes qui ont accès à une organisation professionnelle. Les droits du dossier sont vérifiés par les routes habituelles.
- Le scénario public `/demo/agence` est accessible depuis `/fr/` lorsque les [démonstrations sont activées](pages-publiques.md). Les données sont fictives.

## Limites avant exploitation réelle

Le rapprochement des fonds détenus nécessite une confirmation manuelle de chaque affectation. Faire contrôler le journal et les reprises par le professionnel comptable de l’agence, et tester le fichier SEPA auprès de la banque avant tout dépôt réel. La facturation et la comptabilité générale de l’agence restent distinctes du journal auxiliaire.

Les échanges du portail et les demandes de vitrine ont des destinataires différents. Les comptes rendus clôturés peuvent être envoyés automatiquement aux bailleurs liés si l’option correspondante est activée. La passerelle entrante couvre les réponses aux demandes de vitrine uniquement.

## Rapprocher le compte mandants

Dans **Mandats locatifs → Rapprochement bancaire**, le propriétaire de l’organisation importe un relevé CSV, OFX, CFONB ou CAMT. Le compte est commun aux dossiers de l’organisation, même lorsqu’un dossier est sélectionné à l’écran. Limites de 5 Mo et 2 000 lignes par import. Le premier IBAN disponible fixe le compte attendu. Pour un relevé sans IBAN, vérifier le compte à la main.

Confirmer les dates et le nombre de lignes. La détection des doublons utilise la date, le montant signé, le libellé et la référence normalisés, puis le rang des occurrences identiques dans le fichier. Pour des relevés qui se recouvrent, contrôler les lignes identiques. Deux lignes indiscernables réparties sur deux exports partiels peuvent être confondues.

Seul un mouvement de même montant signé peut être affecté. Une référence unique ou une date proche à trois jours près fournit une suggestion. Contrôler le mandat, confirmer la liaison ou motiver une exclusion. La reprise initiale est exclue des suggestions. Saisir le solde de fin de relevé pour voir l’écart au journal. Le CSV reprend les références de rapprochement. Aucune opération bancaire ne part de cet écran.

Le paramètre **Rapprochement obligatoire dès** bloque la clôture si un mouvement bancaire du mandat reste à rapprocher ou si une ligne du compte commun reste sans traitement depuis ce mois. Une affectation à un mouvement clôturé ne peut plus être annulée. La comparaison au solde saisi reste un contrôle visuel. Un relevé incomplet peut fausser ce contrôle.

## Informer les clients

Dans les paramètres d’agence, choisir les e-mails automatiques. Tous sont initialement désactivés. L’introduction est commune et chaque type peut avoir son texte complémentaire. Les nouveaux événements sont traités toutes les quinze minutes par `jobs/agencyNotices.js`. Avec une planification externe, programmer aussi ce script. Tester le serveur SMTP avant activation.

- Les messages du portail déclenchent un avis sans le texte privé. Les demandes de justificatifs restées sans dépôt sont relancées une fois à sept jours.
- Pour joindre le PDF au courriel du compte lié au bailleur, activer aussi le traitement des comptes rendus clôturés. Vérifier la personne invitée avant activation. Le PDF envoyé peut être conservé hors du portail.
- Les visites confirmées et annulées utilisent l’adresse vérifiée à la réservation ou le compte actif du contact invité. Le rappel vise les visites confirmées depuis plus de 24 heures et prévues dans les 24 prochaines heures.
- Depuis un contact, développer **Historique** pour revoir ses échanges et les événements associés.

## Recevoir des candidatures

Dans une annonce locative ouverte, développer **Candidatures publiques**. Définir les pièces utiles, une par ligne, et la durée de conservation des pièces, de 1 à 90 jours. Le lien est distinct de la réservation de visite. L’annonce et sa liste sont consultables sans compte. Le dépôt demande un compte Syncoop actif. Une seule candidature est créée par contact et par annonce. Le candidat peut revenir au même lien pour compléter une candidature encore au stade initial. Les pièces sont des PDF ou des images JPEG ou PNG de 5 Mo maximum chacune. Un dossier complet signifie que chaque emplacement a reçu un fichier. L’agence reste responsable de son examen.

Le module facultatif **DossierFacile** se règle exclusivement dans **Administration → Modules → Candidatures locatives**. Le choix du serveur s’applique à toutes les organisations et aux annonces existantes. Le dépôt manuel reste disponible. Aucun paramètre DossierFacile ne figure dans les dossiers des organisations, les annonces ou leurs outils de configuration MCP.

- Module désactivé, seul le dépôt manuel est proposé.
- Module actif, Connect décoché, le candidat transmet un [lien de partage](https://aide.dossierfacile.logement.gouv.fr/fr/article/comment-partager-son-dossier-valide-1orckmm/). Syncoop vérifie le domaine HTTPS. L’agence contrôle elle-même le contenu.
- Module actif avec Connect, le candidat autorise DossierFacile à partager son dossier. Le statut apparaît sur la candidature et dans `agency_records`. Le lien de consultation devient disponible dès validation si DossierFacile le fournit. L’agence décide séparément de la suite à donner. Les liens simples déjà reçus restent consultables lorsque le module est actif.

### Raccorder le serveur à DossierFacile Connect

Demander les accès auprès de [DossierFacile](https://partenaire.dossierfacile.logement.gouv.fr/documentation-technique/dossierfacile-connect) en précisant que le serveur héberge plusieurs organisations indépendantes. Faire confirmer le périmètre du partenariat avant mise en production.

1. Déclarer comme retour OAuth l’URL publique de Syncoop suivie de `/dossierfacile-return`. Déclarer pour le webhook l’URL de base de l’API suivie de `/dossierfacile/webhook`, par exemple `https://syncoop.example/api/dossierfacile/webhook` avec le préfixe `/api`.
2. Dans le module global, cocher Connect et renseigner le client OAuth, son secret et la clé aléatoire du webhook (24 à 256 caractères ASCII imprimables sans espace). Configurer la même clé côté partenaire dans l’en-tête `x-api-key`. Syncoop exige ce webhook pour suivre les révocations.
3. Laisser Production décoché pour tester avec les serveurs de préproduction et des données fictives. Utiliser une instance de test dédiée car ce choix concerne tous les candidats. Vérifier le retour OAuth, le profil, les changements de statut, les dossiers groupés et la révocation avec l’équipe partenaire. Après autorisation, saisir les identifiants de production et les origines HTTPS SSO et API communiquées par DossierFacile, puis cocher Production.
4. Le retour OAuth doit s’effectuer dans le même onglet et avec le même compte Syncoop dans les dix minutes. Le serveur lit le profil une fois, sans conserver le jeton ni les pièces. Pour un groupe, le profil doit identifier le locataire qui a donné son accord. Syncoop ne déduit pas son identité de la position dans le groupe.

La synchronisation repose sur les notifications reçues. Une révocation, une suppression ou un changement de foyer coupe le lien et le partage avec le bailleur. Un retour à un statut non validé retire aussi le partage. Le lien enregistré par Connect est chiffré et soumis à la durée de conservation des pièces. Une copie du lien hors de Syncoop reste soumise aux conditions du service externe.

Le propriétaire de l’organisation peut ouvrir les pièces et partager un dossier complet ou un lien avec le compte invité du mandant actif pour ce bien. Le portail vérifie le mandat et le compte à chaque téléchargement. Le partage est révocable. Un refus ou la clôture de l’annonce le retire. La suppression des pièces, manuelle ou à échéance, conserve le contact et la candidature. Les fichiers expirés deviennent inaccessibles immédiatement, puis MongoDB les supprime par son index TTL. Une restauration sélective ne rétablit aucun lien public de candidature ni pièce. Une candidature acceptée peut servir à préparer le bail.

## Diffusion et prospects

Les flux acceptent jusqu’à dix URL HTTPS ordonnées. La première reste la photo principale pour les réseaux. Les retours HTTP des passerelles sont affichés sans enregistrer le corps de la réponse. Pour OAuth, configurer le client et le secret dans le module de chaque réseau. Déclarer l’adresse du site suivie de `/social-return`. Dans le compte de l’organisation, indiquer l’identifiant numérique de la page Facebook, du compte professionnel Instagram ou de l’organisation LinkedIn. Autoriser la connexion depuis le même onglet. La saisie manuelle reste disponible. Renouveler l’autorisation si le jeton expire.

Pour un partenaire compatible, choisir **Recevoir les prospects** sur la destination. Transmettre au partenaire l’URL affichée et la clé par un canal confidentiel. Le renouvellement invalide la clé précédente. Le partenaire envoie une requête `POST /listing-leads` avec `Authorization: Bearer <clé>` et `Content-Type: application/json`.

```json
{"reference":"0123456789abcdef01234567","externalId":"contact-17","email":"lea@example.org","name":"Léa","message":"Visite possible samedi ?"}
```

Utiliser l’identifiant Syncoop brut de l’annonce, sans préfixe de compte. Seul le message est facultatif. Une même référence externe pour la même destination et la même annonce renvoie de nouveau HTTP 204 sans recréer de fiche. L’annonce doit être ouverte et publiée sur cette destination. Le contact ne reçoit aucun accès. Le responsable retrouve un prospect en gestion locative, une tâche en mise en location seule. Un partenaire dont le format diffère doit adapter son envoi.

## Indicateurs et assistant

Pour une candidature acceptée, `agency_lease_preview` vérifie le dossier, le bien et le loyer en centimes avant la préparation du bail. Cette consultation ne crée aucun bail et ne transmet pas les coordonnées du candidat.

Les utilisateurs liés au portail ou à une réservation peuvent choisir les e-mails automatiques dans **Profil → Notifications de l’utilisateur → E-mails des agences**. Ils peuvent régler séparément les messages, les justificatifs, les comptes rendus, les confirmations et annulations de visite et les rappels. Seuls les envois activés par l’agence sont proposés à la distribution. Les codes de vérification restent indépendants.

Les indicateurs respectent le filtre du portefeuille. Les honoraires facturés TTC excluent les essais et les échecs. La marge correspond aux honoraires du journal diminués des coûts saisis. La projection est la somme des loyers affichés des annonces ouvertes multipliés par les taux des mandats actifs, avant déduction des charges. Le compteur des mandats sans bail en cours compare les biens sous mandat actif aux dates des baux enregistrés. L’ancienneté des annonces ouvertes ne mesure pas la vacance réelle des logements.

Les outils MCP `agency_bank_import` (CSV), `agency_bank_review`, `agency_bank_match`, `agency_notices` et `agency_applications` réutilisent les contrôles du serveur. L’import CSV transmet le contenu du relevé à l’assistant. Préférer le dépôt direct lorsque ces données doivent rester dans Syncoop. Les fichiers privés, clés de réception et autorisations OAuth restent dans l’interface dédiée.

Voir aussi le [parcours mandataire](mandataire.md).

## Connecteurs CRM

Activer uniquement les modules souhaités dans **Administration → Connecteurs CRM**. Dans une organisation professionnelle avec activité commerciale, le propriétaire configure ses accès sous **Contacts**. Il n’existe pas de compte CRM global qui recevrait les contacts de plusieurs organisations.

| Module | Compte de l’organisation |
| --- | --- |
| [HubSpot](https://developers.hubspot.com/docs/api-reference/crm-contacts-v3/guide) | Jeton d’application privée avec accès aux contacts en lecture et écriture |
| [Pipedrive](https://pipedrive.readme.io/docs/core-api-concepts-authentication) | Préfixe de l’entreprise et jeton API utilisateur |
| [Salesforce](https://developer.salesforce.com/blogs/2024/02/invoke-rest-apis-with-the-salesforce-integration-user-and-oauth-client-credentials) | Préfixe My Domain de production et identifiants OAuth client credentials, avec lecture et création sur Contact |

La connexion teste la recherche. Vérifier également les droits de création et les champs obligatoires spécifiques à votre CRM. Sur une fiche, **Envoyer vers** demande confirmation. L’outil MCP équivalent est `agency_send_contact`. Le serveur recherche l’adresse e-mail exacte et ignore les contacts déjà trouvés. En cas de création, seuls l’intitulé, l’adresse e-mail et le téléphone éventuel sont transmis. L’intitulé complet est conservé dans le champ nom de famille pour HubSpot et Salesforce. En cas de délai ou de réponse incertaine, vérifier le CRM avant de recommencer. Il n’y a ni synchronisation automatique ni modification des fiches existantes.

## Flux RESO

Activer **Diffusion externe des annonces** puis **Formats de diffusion → RESO · Property JSON (DD 2.1)**. Dans **Annonces** ou **Ventes**, télécharger le fichier pour valider la correspondance avec le partenaire. Créer ensuite une URL privée pour le flux choisi. Chaque URL couvre toute la sélection publiée de l’organisation, y compris les futures publications. Révoquer un lien avant de désactiver le module si le partenaire doit perdre définitivement son accès.

Le module transforme les flux publics approuvés. Il ne lit ni les contacts ni les notes internes. Chaque téléchargement contient un instantané JSON complet avec un tableau `value`. Une annonce retirée disparaît du prochain instantané. Le partenaire doit traiter cette disparition. Les liens de vente et de location sont indépendants. Avec MCP, consulter `agency_channels` puis utiliser `agency_feed_link` avec `format=json` et le fournisseur correspondant.

| Fournisseur | PropertyType | Montant en euros |
| --- | --- | --- |
| `resorent` | `Residential Lease` | `SyncoopMonthlyRent` charges comprises, `SyncoopMonthlyRentExcludingCharges` et `SyncoopMonthlyCharges` |
| `resosale` | `Residential` | `ListPrice`, `SyncoopCommission` et `SyncoopCommissionPayer` |

Le fichier reprend une partie du [dictionnaire RESO Property 2.1](https://dd.reso.org/DD2.1/Property/). Utiliser `ListingKey` pour identifier l’annonce. Les surfaces sont en mètres carrés. Les champs préfixés par `Syncoop` sont des extensions locales, dont `SyncoopCurrency` fixé à EUR, `SyncoopFees` et `SyncoopPhotoUrls` pour les locations. Le champ [LeaseAmount](https://dd.reso.org/DD2.1/Property/LeaseAmount/) concerne le bail des locaux d’une entreprise. Vérifier la prise en charge des extensions avec le destinataire.

## API RESO en lecture et réplication

### Mise en service

Le module RESO ajoute un accès partenaire au même périmètre que le flux JSON approuvé. Le téléchargement JSON existant reste disponible. Sa collection `value` porte l’annotation `@reso.context` du [RESO Common Format](https://transport.reso.org/proposals/reso-common-format/), avec le dictionnaire 2.1 et les extensions Syncoop documentées ci-dessus.

1. Activer les modules de diffusion externe et RESO, puis publier les annonces voulues dans le flux principal de l’organisation.
2. Dans **Annonces** pour la location ou **Ventes** pour la transaction, ouvrir **API RESO · Partenaires et visites libres**. Contrôler la sélection publique. Le propriétaire peut renseigner un nom public et une plage de portes ouvertes par annonce. Une visite individuelle, un créneau de réservation et le nom du responsable interne restent privés.
3. Choisir **Ajouter un partenaire**. Chaque accès couvre une organisation et un seul type de transaction, y compris les futures annonces publiées dans ce flux. Créer deux accès pour un partenaire qui doit lire les deux catalogues. L’accès API fonctionne indépendamment du lien privé de téléchargement.
4. Transmettre au partenaire le point d’accès, l’adresse du serveur de jetons, le `client_id` et le `client_secret` par un canal sécurisé. Le secret apparaît une seule fois. Utiliser exclusivement HTTPS en production. La racine publique par défaut est `WEBSITE_ROOT/api/reso`. Définir `RESO_ROOT` si le proxy utilise un autre chemin public et le faire pointer vers `/reso` du serveur.
5. Contrôler les 30 derniers accès depuis le même panneau. Le journal conserve le partenaire, la ressource, la date et le statut pendant 90 jours. Pour remplacer un secret, créer un nouvel accès, reprendre la synchronisation initiale puis révoquer l’ancien. La révocation supprime les jetons, la réplique et la séquence de cet accès. Désactiver un module suspend les lectures, sans révoquer les identifiants.

MCP donne accès à la consultation via `agency_reso` et aux commandes `create`, `revoke` et `public` via `agency_reso_manage`. La création renvoie un secret dans le résultat de l’outil. Privilégier l’interface si l’assistant conserve l’historique. La commande `public` remplace les informations publiques sur les deux canaux, fichier et API. Omettre le nom ou les deux dates retire les informations correspondantes. Utiliser des dates ISO avec heure et décalage.

### Requêtes du partenaire

Envoyer un POST au point `/oauth/token` de la racine RESO, avec authentification HTTP Basic (identifiant et secret du partenaire), corps `application/x-www-form-urlencoded` et `grant_type=client_credentials`. Le jeton Bearer dure une heure. Renouveler la demande pour le remplacer. Le paramètre facultatif `scope` doit correspondre à `rent` ou `sale` selon le contrat d’accès. Les exemples ci-dessous sont relatifs à la racine RESO. Encoder les paramètres et transmettre le jeton dans l’en-tête `Authorization`.

```http
GET /
GET /$metadata
GET /Property?$filter=City eq 'Paris' and ListPrice lt 350000&$select=ListingKey,City,ListPrice&$orderby=ListPrice asc
GET /Property?$filter=SyncoopMonthlyRent le 1200&$expand=Media,OpenHouse&$count=true
GET /Property('IDENTIFIANT')?$expand=ListOffice,ListAgent
GET /EntityEvent?$filter=EntityEventSequence gt 125&$orderby=EntityEventSequence asc
```

Le service expose un sous-ensemble des [conventions Web API Core](https://transport.reso.org/proposals/web-api-core/). Les métadonnées XML décrivent les ressources `Property`, `Media`, `Office`, `Member`, `OpenHouse`, `Field`, `Lookup` et `EntityEvent`. La lecture accepte les comparaisons `eq ne gt ge lt le`, les opérateurs `and or in`, les parenthèses, `$select`, `$orderby`, `$count`, `$skip`, `$top` et les quatre relations de Property indiquées ci-dessus. Les noms et les chaînes sont sensibles à la casse. Les expressions non prises en charge renvoient une erreur. Pages de 100 éléments maximum, réductibles avec `Prefer: odata.maxpagesize=20`. Suivre `@odata.nextLink` jusqu’à son absence.

### Reprise avec EntityEvent

Pour constituer une copie locale, commencer au curseur 0 et lire [EntityEvent](https://transport.reso.org/proposals/entity-events/) par séquence croissante. La première lecture des données constitue la réplique avec les objets déjà publics. Les lectures suivantes comparent la sélection approuvée avec le dernier état observé pour cet accès. Des modifications intermédiaires entre deux lectures peuvent se regrouper. Le journal décrit les états à répliquer, pas un audit de chaque saisie.

Pour chaque événement, utiliser `ResourceName` et `ResourceRecordKey` pour relire la fiche. En cas de `SyncoopAction=delete` ou de réponse 404 sur cette fiche, supprimer sa copie locale. Pour les créations et mises à jour, remplacer la copie par la version courante. Ne jamais traiter un échec d’autorisation ou une erreur temporaire comme un retrait. Conserver le dernier `EntityEventSequence` traité avec succès par identifiant client. Après interruption, repartir avec `$filter=EntityEventSequence gt N`. L’en-tête `Syncoop-Event-Sequence` indique le dernier numéro disponible, qui peut dépasser celui de la page traitée.

Le service ne propose ni import, ni écriture de biens par les partenaires, ni certification RESO. Tester le profil avec le consommateur avant tout déploiement.
