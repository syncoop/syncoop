# Pages publiques de Syncoop

Les pages françaises commencent sous `/fr/`. Le contenu des dix fiches se trouve dans `client/scripts/pages.mjs`. Les parcours détaillés, les tableaux et les questions complémentaires sont dans `client/scripts/guides.mjs`. Lors du renouvellement des exemples, rapprocher les chiffres des fiches de ceux des dossiers fictifs. Le générateur `client/scripts/public-site.mjs` produit aussi l’accueil, la présentation des démonstrations, le plan du site et robots.txt. Les URL canoniques pointent sur https://syncoop.org. Caddy sert les fichiers de ce répertoire sans redirection vers l’application Vue.

## Mettre à jour les captures

Depuis la racine du dépôt, après installation des dépendances du client et du serveur, lancer les commandes suivantes.

```sh
node server/scripts/test-browser.js client/public/visuels/fr captures
node server/scripts/test-browser.js client/public/visuels/fr guides
npm --prefix client run build
node server/scripts/test-public-pages.js
```

Les deux premières commandes utilisent Puppeteer sur une base temporaire. La première renouvelle les vues générales, la seconde génère les douze vues détaillées, dont le tableau des versements et la fiche de visite. Le schéma d’auto-hébergement se trouve dans `client/public/visuels/fr/installation.svg`. Vérifier visuellement les images avant publication. Ne jamais utiliser un compte ou un export de production pour illustrer ces pages.

Le test de la dernière commande parcourt les pages compilées à deux largeurs, contrôle les URL canoniques, les titres principaux et les trois calculs.

## Présentation et navigation

L’article est présent dans le HTML généré. Une fois Vue chargé, PublicContent replace cet article dans MainLayout. AppShell fournit le logo, les menus et le pied de page communs. Les styles des fiches sont limités à .fr-content.

## Démonstration en lecture seule

Pour publier les trois visites, régler `DEMO_ENABLED=true` dans le fichier .env de Compose et reconstruire le client et le serveur. Le paramètre est désactivé par défaut. Sans Compose, passer `VITE_DEMO_ENABLED=true` à la commande de build du client et `DEMO_ENABLED=true` au lancement du serveur. Laisser les deux variables désactivées pour ne présenter que les captures.

Les entrées sont `/demo/copropriete`, `/demo/sci` et `/demo/location`. Le sélecteur de profil conserve la même échéance de deux heures dans l’onglet. Sur `/fr/`, le bouton principal ouvre directement la copropriété et chaque colonne ouvre son profil. Si la démo est désactivée, les colonnes renvoient aux captures du profil correspondant. Quitter ramène à `/fr/`. Les vues sont parcourues en mémoire, recharger la page revient au tableau de bord.

L’API publique GET /demo/:profile renvoie uniquement un fichier JSON d’exemple, avec ses PDF fictifs. Elle ne délivre aucun jeton et ne consulte aucune collection. L’échéance est une limite de visite côté navigateur. Les exemples sont publics et téléchargeables. Ne jamais déposer de données personnelles ni de captures de production dans server/demo-data.

Les composants de consultation de Syncoop utilisent un adaptateur local. Un écran ou un filtre sans exemple ne déclenche aucun appel de secours au serveur métier. Les fonctionnalités dynamiques comme la signature, les paiements, le direct et les courriers ne font pas partie de la visite.

### Actualiser les exemples

Depuis la racine du dépôt, sur un poste de développement avec les dépendances de test installées, exécuter les commandes suivantes.

```sh
node server/scripts/test-browser.js server/demo-data demo-data
node server/scripts/test-demo.js
```

La première commande régénère les trois fichiers depuis une base de test jetable et des documents synthétiques. La seconde suppose un client déjà compilé avec VITE_API_BASE=/api et VITE_DEMO_ENABLED=true. Vérifier le calendrier des exemples après un changement d’exercice. Le serveur lit ces fichiers au démarrage.
