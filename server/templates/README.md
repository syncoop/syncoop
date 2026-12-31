# Modifier les modèles de documents

Les fichiers Markdown de ce dossier sont lus au démarrage du serveur. Pour corriger une phrase, ouvrez le fichier concerné dans un éditeur de texte ou dans GitHub, modifiez la phrase et gardez le nom du fichier. Enregistrez en UTF-8. Redémarrez le serveur de développement pour prévisualiser le résultat.

| Dossier | Contenu | Exemple |
| --- | --- | --- |
| `syndic/fr` | Contrat de syndic professionnel | [Contrat](syndic/fr/contrat.md) |
| `letters/fr` et `letters/en` | Courriers proposés à la création | [Travaux](letters/fr/works.md) |
| `assembly/fr` | Points et résolutions réutilisés dans plusieurs ordres du jour | [Budget](assembly/fr/budget.md) |
| `rental/fr` | Clauses de baux sélectionnées selon le type de location | [Bail étudiant](rental/fr/etudiant.md) |

## Règles d’écriture

- Le premier titre `#` sert d’objet pour les courriers et de titre pour les résolutions. Laissez le courrier libre sans titre.
- Conservez les paragraphes, les lignes vides et les mots entre doubles accolades. Dans les courriers, `{{lieu}}` devient `{lieu}` dans l’éditeur pour rester compatible avec les modèles enregistrés.
- Dans une résolution, `{{budget.montant|montant}}` indique un champ à compléter. Le texte après la barre verticale guide la personne qui prépare l’assemblée. Gardez la clé avant la barre verticale.
- Un fichier de clause locative contient uniquement le texte de la clause. Les conditions d’application, les calculs, les majorités et l’ordre des points restent dans le code.
- Le format pris en charge se limite aux titres, au texte et aux paragraphes. Ne mettez ni HTML, ni code, ni mise en forme Markdown supplémentaire. L’aperçu final est celui de Syncoop.

## Version du contrat

Le nom `syndic/fr/contrat.md` est stable. Pour une nouvelle version réglementaire, mettez à jour la ligne `version` entre les deux séparateurs en tête de fichier. Vérifiez le contenu de l’annexe et les champs associés. Le modèle actuel adapte les données publiques DILA, base LEGI, [annexe 1 du décret du 17 mars 1967](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053191406), licence ouverte 2.0.

Les archives conservent le texte et la version utilisés lors de la génération. Une mise à jour du modèle ne régénère aucun PDF existant.

## Vérification

Depuis le dossier `server`, lancez `npm test -- templates office.js rental.js`. Vérifiez ensuite un aperçu avec des données fictives. Pour une modification réglementaire, faites relire le document et actualisez sa référence avant publication.
