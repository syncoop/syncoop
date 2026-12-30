# Contrôles comptables français

Depuis server, lancer `npm test -- accountingreferences sciresult closing ownrentals`.
Les montants sont des cas synthétiques recalculés à la main. Les textes définissent
les rubriques et les règles, sans fournir ces jeux de données. Les tests utilisent
un exercice relatif et les références fiscales portent sur les revenus 2025.

## Copropriété

Voir le [décret 2005-240, annexes 1 à 5](https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006051416)
et la [nomenclature de l’arrêté du 14 mars 2005](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000258165).

Dans accountingreferences, les appels de 600 et 400 € couvrent exactement
la facture d’eau. Les règlements de 725,37 et 274,63 € soldent collectivement
les appels. L’annexe 1 doit conserver 125,37 € de créances et autant de dettes
envers les copropriétaires. Après règlement de 800 € au fournisseur, la banque
et le solde fournisseur valent chacun 200 €. Chaque côté totalise 325,37 €.
Le scénario complémentaire de closing rapproche les annexes 2 à 5 avec
2 000 € appelés pour travaux et 500 € réalisés, soit 1 500 € au compte 12.

## SCI à l’IR et location nue en nom propre

Comparer la [2072-S et ses annexes](https://www.impots.gouv.fr/formulaire/2072-s-sd/declaration-des-societes-immobilieres-non-soumises-limpot-sur-les-societes)
et la [2044](https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5486.pdf).
Le régime interne bic sert ici à créer un propriétaire en nom propre avec un bail nu.

| Poste | Clé interne | 2044 | Euros |
|---|---:|---:|---:|
| Onze loyers encaissés hors provisions | 1 | 211 | 11 000 |
| Forfait de gestion | 7 | 222 | 20 |
| Réparations | 9 | 224 | 1 680 |
| Taxe hors part récupérable | 12 | 227 | 800 |
| Charges hors emprunt | 16 | 240 | 2 500 |
| Intérêts et assurance | 17 | 250 | 100 |
| Résultat au réel | 18 | 263 | 8 400 |

Le douzième règlement arrive en janvier suivant. Les 500 € de capital remboursé
sont exclus. Les quotes-parts 60/40 donnent 5 040 et 3 360 €. En micro-foncier,
la simulation applique 30 % d’abattement aux loyers, soit 4 620 et 3 080 € imposables.

## SCI à l’IS

Dans sciresult, 24 000 € de loyers acquis dont 2 000 € à recevoir, moins
4 000 € de réparations et 150 000 / 50 = 3 000 € d’amortissement hors terrain,
donnent 17 000 €. Sous hypothèse d’éligibilité au [taux réduit](https://www.impots.gouv.fr/professionnel/imposition-des-resultats),
l’impôt est de 2 550 € et le résultat net de 14 450 €.
Le contrôle du [FEC, article A47 A-1 du LPF](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000027804775)
relit le texte tabulé produit, en centimes, par journal et numéro d’écriture,
puis rapproche les soldes 411, 2813, 681, 695 et 444 du calcul manuel.

Les contrôles des annexes et des revenus portent sur les données de l’API.
Ils ne vérifient ni la mise en page PDF ni la télédéclaration. Le contrôle
du FEC reste partiel et ne vaut pas validation par la DGFiP.
