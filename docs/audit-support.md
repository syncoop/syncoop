# Journal d’audit et assistance

## Consulter une organisation

Dans Administration → Organisations, choisir une organisation et indiquer
une référence de ticket de 5 à 300 caractères. Le propriétaire voit ce motif.
Ne pas y saisir de nom de client, de détail financier ou de secret.

Le compte doit avoir le rôle ROLE_ADMIN et une session ouverte avec une clé
d’accès ou un deuxième facteur. Après cinq minutes, la fenêtre conserve le
motif et demande de confirmer l’accès par clé ou code à six chiffres. Si le
compte utilise les codes par e-mail, le premier envoi est automatique.
Cette confirmation vaut pour la seule demande en cours. Elle ne modifie ni
la date de connexion ni les droits de la session.

L’accès est lié au compte, à la session et à une organisation pendant 30 minutes.
Le bandeau permet de le révoquer avant de quitter la page. Fermer l’onglet
ou effacer le stockage local ne révoque pas l’autorisation côté serveur.
Les requêtes portant l’en-tête X-Support-Grant passent par les contrôles
de lecture des organisations et des entités. Les droits ordinaires du compte
restent disponibles en dehors de ce mode. Les fonctions réservées au propriétaire,
dont la restauration des archives, ne sont pas incluses.

## Lire le journal

Administration → Journal d’audit donne accès au journal global après connexion
forte. Le propriétaire consulte le journal de son organisation dans les paramètres,
onglet Journal d’audit. Le filtre de date utilise le jour UTC. L’affichage des
heures suit le fuseau du navigateur. Les entrées se chargent par lots de 100.
L’export CSV inclut tous les lots chargés, y compris les pages hors écran.

Les événements support.open, support.read, support.denied et support.close
décrivent les décisions d’accès. L’échéance est indiquée dans expires à
l’ouverture. L’expiration automatique ne crée pas d’événement de fermeture.
Le champ request relie une décision au résultat http. Un support.read confirme
l’autorisation, sans garantir que le document a été délivré. Un statut 499
signale une réponse interrompue.

Les événements http couvrent les routes d’authentification, les requêtes
contrôlées au niveau organisation ou entité, les mutations authentifiées,
les consultations administratives et les refus 401 et 403. Les routes sont
enregistrées sous forme de modèles. Le journal ne copie pas les corps des
requêtes, les paramètres de recherche ou les jetons. Les tâches en arrière-plan
et les actions directes en base ne passent pas par ce middleware. Le journal
métier tracks reste distinct.

## Exploitation

RETENTION_AUDIT fixe la conservation en jours pour les nouveaux événements
(365 par défaut). MongoDB purge auditEvents selon purgeAt et supportGrants
selon expires au moyen d’index TTL. Le contrôle de validité se fait à chaque
requête, même avant le passage de la purge. Exclure les autorisations temporaires
de toute restauration et limiter l’accès aux sauvegardes.

L’application ne propose aucune modification ou suppression des événements.
Pour protéger aussi les traces contre une intervention directe en base, restreindre
les droits MongoDB et prévoir une copie externe protégée. Ne pas journaliser
les en-têtes Authorization et X-Support-Grant dans les proxys.

Surveiller les messages « Support access denied » et « Audit write failed ».
L’écriture de la décision de lecture est obligatoire avant transmission des
données. Le statut HTTP est écrit après la réponse et peut manquer en cas
d’arrêt brutal ou de panne du stockage. Configurer les alertes dans le système
de supervision de l’hébergeur.
