# Demande d’intégration Ubiflow

Brouillon pour le [formulaire partenaire](https://www.ubiflow.net/devenir-partenaire). Joindre uniquement [l’exemple fictif](annonces-exemple.xml) pour cette première prise de contact.

## Intégration de Syncoop pour la diffusion d’annonces locatives

Bonjour,

Nous souhaitons permettre aux agences utilisant Syncoop de diffuser leurs annonces de location en France sur Leboncoin et SeLoger via Ubiflow. Chaque agence doit pouvoir utiliser ses propres abonnements et choisir les annonces à diffuser.

Syncoop peut exposer par HTTPS un flux complet en XML ou en JSON par organisation. L’exemple joint contient une annonce fictive avec une référence stable, des montants en centimes d’euros et une surface en mètres carrés. Le loyer mensuel charges comprises (`monthlyRentCents`) est de 985,75 € dont 55 € de charges (`chargesCents`). Le loyer hors charges (`monthlyRentExcludingChargesCents`) est donc de 930,75 €. Le champ `feesIncluded` (également nommé `included` dans le premier export) concerne uniquement les honoraires. Le champ `payer` indique la répartition des honoraires (0 pour le bailleur, 1 pour le locataire, 2 pour les deux). L’adresse de la photo est illustrative.

Pourriez-vous nous préciser les points suivants ?

- Pouvez-vous importer ce flux ou faut-il adopter votre format, une API ou un dépôt de fichiers ?
- Comment identifier chaque agence, authentifier les échanges et sélectionner les portails destinataires ?
- Quels champs, diagnostics, mentions et médias sont requis pour chaque portail ?
- Comment gérez-vous les mises à jour, les retraits, notamment celui de la dernière annonce, et les éventuels doublons ?
- Comment récupérer les statuts de diffusion et les erreurs par portail ?

Pourriez-vous nous transmettre la documentation technique, les conditions de partenariat et les modalités d’accès à un environnement de test ?

Merci pour votre aide.

L’équipe Syncoop
