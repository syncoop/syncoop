# Pages publiques de Syncoop

L’accueil (`/` et `/home`), la présentation (`/about`) et les questions d’aide (`/help`) sont disponibles en HTML français dès la première requête. Le générateur utilise les traductions de Vue. Après chargement, Vue reprend la navigation et la langue de l’utilisateur. Le plan du site retient uniquement `/` pour l’accueil. Les autres écrans de l’application passent par `app.html` avec une directive `noindex`. Toute configuration alternative à Caddy doit conserver cette séparation.

Les pages françaises commencent sous `/fr/`. Le contenu des dix fiches se trouve dans `client/scripts/pages.mjs`. Les parcours détaillés, les tableaux et les questions complémentaires sont dans `client/scripts/guides.mjs`. Lors du renouvellement des exemples, rapprocher les chiffres des fiches de ceux des dossiers fictifs. Le générateur `client/scripts/public-site.mjs` produit aussi l’accueil, la présentation des démonstrations, le plan du site et robots.txt. Les URL canoniques pointent sur https://syncoop.org. Caddy sert les fichiers de ce répertoire sans redirection vers l’application Vue.

La page `/fr/` regroupe les cinq profils et les galeries de captures. Caddy et Vite redirigent définitivement `/fr/demonstration/` vers `/fr/`. Les ancres `#copro`, `#sci`, `#location`, `#mandataire` et `#agence` restent valables pour les anciens favoris.

Les parcours professionnels s’appuient sur les mêmes composants que le logiciel. **Recherche acquéreur** et **Vente et offre** illustrent les critères, la visite et la proposition d’Inès. **Boîte de réception** montre une demande de seconde visite et une réponse. Le dossier locatif de Chloé reste accessible dans la démo agence. L’activation d’un fournisseur, l’envoi d’e-mails et la signature ne sont pas simulés comme des opérations réelles.

## Mettre à jour les captures

Depuis la racine du dépôt, après installation des dépendances du client et du serveur, lancer les commandes suivantes.

```sh
node server/scripts/test-browser.js client/public/visuels/fr captures
node server/scripts/test-browser.js client/public/visuels/fr guides
export VITE_API_BASE=/api VITE_DEMO_ENABLED=true
npm --prefix client run build
node server/scripts/test-demo.js --agency-screens
node server/scripts/test-demo.js --agent-screens
npm --prefix client run build
node server/scripts/test-demo.js
node server/scripts/test-public-pages.js
```

Sous PowerShell, remplacer la ligne `export` par `$env:VITE_API_BASE='/api'` et `$env:VITE_DEMO_ENABLED='true'` sur deux lignes. Le serveur de test intercepte les données fictives sous `/api/demo/`. La deuxième compilation intègre les nouvelles images dans la galerie.

Les deux premières commandes utilisent Puppeteer sur une base temporaire. La première renouvelle les vues générales, la seconde génère les douze vues détaillées, dont le tableau des versements et la fiche de visite. Le schéma d’auto-hébergement se trouve dans `client/public/visuels/fr/installation.svg`. Vérifier visuellement les images avant publication. Ne jamais utiliser un compte ou un export de production pour illustrer ces pages.

Le test de la dernière commande parcourt les pages compilées à deux largeurs, contrôle les URL canoniques, les titres principaux et les trois calculs.

## Présentation et navigation

L’article est présent dans le HTML généré. Une fois Vue chargé, PublicContent replace cet article dans MainLayout. AppShell fournit le logo, les menus et le pied de page communs. Les styles des fiches sont limités à .fr-content.

## Démonstration en lecture seule

Pour publier les cinq visites, régler `DEMO_ENABLED=true` dans le fichier .env de Compose et reconstruire le client et le serveur. Le paramètre est désactivé par défaut. Sans Compose, passer `VITE_DEMO_ENABLED=true` à la commande de build du client et `DEMO_ENABLED=true` au lancement du serveur. Laisser les deux variables désactivées pour ne présenter que les captures et les scénarios.

Les entrées sont `/demo/copropriete`, `/demo/sci`, `/demo/location`, `/demo/mandataire` et `/demo/agence`. Le profil mandataire ouvre les annonces locatives de Lou Martin et limite la navigation à son espace professionnel. Son espace professionnel présente les contacts, les candidatures, les visites et les échanges. Le profil agence ajoute aux locations fictives de Chloé le portefeuille défini dans `server/demo-data/agence.js`. Son journal utilise les règles du serveur. Le sélecteur conserve la même échéance de deux heures dans l’onglet. Quitter ramène à `/fr/`. Les vues sont parcourues en mémoire, recharger la page revient au tableau de bord.

L’API publique GET /demo/:profile renvoie uniquement un fichier JSON d’exemple, avec ses PDF fictifs. Elle ne délivre aucun jeton et ne consulte aucune collection. L’échéance est une limite de visite côté navigateur. Les exemples sont publics et téléchargeables. Ne jamais déposer de données personnelles ni de captures de production dans server/demo-data.

Les composants de consultation de Syncoop utilisent un adaptateur local. Un écran ou un filtre sans exemple ne déclenche aucun appel de secours au serveur métier. Les fonctionnalités dynamiques comme la signature, les paiements, le direct et les courriers ne font pas partie de la visite.

### Actualiser les exemples

Depuis la racine du dépôt, sur un poste de développement avec les dépendances de test installées, exécuter les commandes suivantes.

```sh
node server/scripts/test-browser.js server/demo-data demo-data
node server/scripts/test-demo.js --agency-screens
node server/scripts/test-demo.js --agent-screens
node server/scripts/test-demo.js
```

La première commande régénère les trois fichiers depuis une base de test jetable et des documents synthétiques. Les deux suivantes supposent un client déjà compilé avec VITE_API_BASE=/api et VITE_DEMO_ENABLED=true. L’option `--agency-screens` actualise les quatre captures de l’agence dans `client/public/visuels/fr`. Recompiler le client pour les inclure dans les pages publiques. Vérifier le calendrier des exemples après un changement d’exercice. Le serveur lit ces fichiers au démarrage.
