# Pages publiques de Syncoop

Les pages françaises commencent sous `/fr/`. Le contenu des dix fiches se trouve dans `client/scripts/pages.mjs`. Le générateur `client/scripts/public-site.mjs` produit aussi l’accueil, deux comparatifs, les simulations, le plan du site et robots.txt. Les URL canoniques pointent sur https://syncoop.org. Caddy sert les fichiers de ce répertoire sans redirection vers l’application Vue.

## Mettre à jour les captures

Depuis la racine du dépôt, après installation des dépendances du client et du serveur, lancer les commandes suivantes.

```sh
node server/scripts/test-browser.js client/public/visuels/fr captures
npm --prefix client run build
node server/scripts/test-public-pages.js
```

La première commande utilise Puppeteer et une base temporaire avec les trois exemples de développement. Elle remplace les neuf WebP. Vérifier visuellement les images avant publication. Ne jamais utiliser un compte ou un export de production pour illustrer ces pages.

Le test de la dernière commande parcourt les pages compilées à deux largeurs, contrôle les URL canoniques, les titres principaux et les trois calculs.

## Essai public

La page `/fr/demonstration/` propose des exercices locaux avec des captures fixes. Les valeurs sont lues dans les champs, sans appel API ni persistance dans Syncoop. Les liens directs se terminent par `#copro`, `#sci` ou `#location`.

Pour tester ultérieurement de véritables écritures sans inscription, prévoir une application de démonstration isolée. Le script de développement crée des identifiants connus et exige un administrateur. Ne pas l’exposer à des visiteurs.
