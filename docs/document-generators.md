# Générateurs de documents

Le catalogue est calculé à chaque ouverture et chaque requête est vérifiée côté serveur. Les générateurs internes sont dans `server/services/generators/native.js`. Pour étendre un module déjà enregistré dans `server/modules/index.js`, ajouter un tableau facultatif `documentGenerators` à son export. Il conserve son type habituel. Le code est déployé avec le serveur. Son activation et sa désactivation utilisent les réglages habituels du module.

## Exemple

Cet exemple illustre le contrat avec un PDF minimal. Le module fournit le contenu réel du rapport.

```js
documentGenerators: [{
  id: 'annual-report',
  category: 'energy',
  categoryTitle: { fr: 'Énergie', en: 'Energy' },
  icon: 'mdi-flash',
  title: { fr: 'Rapport annuel', en: 'Annual report' },
  hint: { fr: 'Par compteur', en: 'By meter' },
  inputs: ['year', 'meter'],
  capabilities: { preview: true, archive: true, share: false },
  available: ({ condo }) => condo.type !== 'sci',
  async generate({ container }, { year, meter }) {
    const content = await container.get('document').renderPDF(
      '<h1>' + year + '</h1><p>' + meter + '</p>'
    );
    return { name: 'Rapport ' + year, category: 'misc', content };
  }
}]
```

- L’identifiant complet est `module:annual-report`. Le serveur valide les déclarations et l’unicité locale au démarrage. Les titres sont bilingues. Les groupes existants sont `management`, `accounts` et `rental`. Fournir un `categoryTitle` pour un nouveau groupe.
- Le contexte contient `container`, `condo`, `user` et `permissions`. Le droit d’écriture est requis. La fonction facultative `available` peut être asynchrone. Elle doit être rapide et sans effet de bord.
- `generate` renvoie un Buffer PDF dans `content`, un nom et une catégorie de classement facultative (par défaut `misc`). Ne jamais archiver, envoyer de notification ou modifier des données dans cette fonction. Une demande d’archivage régénère le PDF avec les données courantes. Échapper tout contenu libre avant insertion dans du HTML.
- Au moins une des capacités `archive` ou `preview` est requise. `share` exige `archive`. Les documents sont privés par défaut. Le partage explicite les rend accessibles aux membres et déclenche les notifications habituelles.
- Les modules sont du code serveur de confiance. Les fonctions, secrets et paramètres de connexion restent sur le serveur. Les éditeurs Vue spécialisés sont réservés aux générateurs internes.

## Champs

Les champs sont obligatoires et affichés dans l’ordre déclaré. Les sélecteurs renvoient des identifiants de l’entité courante. Le serveur vérifie de nouveau leur appartenance avant génération.

| Champ | Valeur |
| --- | --- |
| `exercise` | Exercice ouvert ou clôturé |
| `year` | Entier de 2000 à 2100 |
| `property` | Bien locatif |
| `owner` | Copropriétaire ou associé |
| `meter` | Compteur |
| `lease` | Bail |
| `period` | Identifiant d’une échéance de loyer du bail sélectionné. Déclarer `lease` avant `period` |
| `dateRange` | Objet `{ from, to }` avec deux dates ISO AAAA-MM-JJ ordonnées |
| `text` | Texte non vide de 4 000 caractères maximum |

## API

Sous `/condominium/:condoid/generators`, utiliser `GET /` pour les métadonnées et `GET /:id/options/:field` pour les choix (avec `?lease=…` pour les périodes). Envoyer les champs à `POST /:id/preview` pour le PDF temporaire ou à `POST /:id/document` pour obtenir `{ document }`. Seul l’archivage accepte une demande de partage explicite. Les courriers personnalisés peuvent créer plusieurs documents.

Les tests d’intégration de `server/test/api/generators.js` utilisent un module temporaire. Depuis `server`, exécuter `node scripts/test.js generators`.
