# Contrôles comptables français

## Reprise historique de FEC

Depuis les états comptables, choisir **Importer des FEC** avec un compte habilité en écriture. Fournir un fichier par exercice clos antérieur au premier exercice géré dans Syncoop. Les fichiers peuvent être sélectionnés dans le désordre. Chaque lot accepte 10 fichiers au maximum, 5 Mio par fichier, 12 Mio au total et 50 000 lignes par exercice.

Le format accepté comporte 18 colonnes débit/crédit, séparées par une tabulation ou une barre verticale, en UTF-8 ou Windows-1252. Vérifier l’entité, les dates déduites du nom et les correspondances avec les comptes existants. Un SIREN absent du nom ne peut pas être contrôlé. La numérotation externe peut être alphanumérique et propre au journal. Le contrôle ne certifie pas la continuité de cette numérotation.

La prévisualisation compare les soldes en centimes entre exercices importés contigus, y compris si le voisin a déjà été archivé. Les journaux AN, ANO, RAN, ANOUVEAUX et A-NOUVEAUX identifient les à-nouveaux. Un intervalle sans fichier empêche le rapprochement. L’exercice courant reste hors de ce contrôle.

L’import confirmé conserve le fichier original et donne accès au grand livre et à la balance. Il ne génère ni à-nouveaux dans les comptes actifs, ni déclarations, ni annexes d’AG. Pour vérifier le parcours complet sur une base de test locale, exécuter `test/api/fecimport.js` avec `TEST_FEC_BROWSER=1`.

### Fichiers publics ValidateFin

Le scénario facultatif de `test/api/fecimport.js` utilise les exemples [2025 valide](https://validatefin.com/fr/resources/samples/fec-text-valid) et [2024 avec erreurs](https://validatefin.com/fr/resources/samples/fec-text-broken). Les empreintes SHA-256 sont vérifiées avant lecture. Les deux exemples sont indépendants.

Depuis `server`, en PowerShell, sur une base de test locale uniquement

```powershell
foreach ($year in 2024, 2025) {
  $name = "123456782FEC${year}1231.txt"
  Invoke-WebRequest -UseBasicParsing "https://validatefin.com/samples/fec/$name" -OutFile (Join-Path $env:TEMP "syncoop-$name")
}
$env:TEST_VALIDATEFIN = '1'
node node_modules/mocha/bin/mocha.js --no-config --require test/setup.js --timeout 60000 test/api/fecimport.js --grep ValidateFin --exit
```

Le test vérifie le refus du fichier erroné sans écriture. Pour 2025, la SCI de test reçoit les comptes manquants dans sa base temporaire. Le test compare les 15 soldes aux lignes du fichier intact, auxiliaires clients et fournisseurs séparés. Il ne teste pas la création de ces comptes depuis l’interface.

## Validation des exports

Le paramètre `?validate=true` de la route d’export comptable ajoute un rapport
`validation` au fichier. Le téléchargement reste possible après examen des anomalies.
Le rapport compte toutes les anomalies et détaille les 100 premières. La première
ligne correspond à l’en-tête. Les clés des soldes utilisent le format compte/auxiliaire.

Le validateur vise le profil Syncoop à 18 colonnes, avec numérotation globale
à partir de 1, montants positifs à deux décimales et journal AN pour les reprises.
Les autres conventions de logiciels tiers nécessitent une adaptation avant import.
Une répétition exacte de deux blocs contigus est signalée pour vérification.
Le rapprochement des lignes utilise les écritures confirmées du grand livre.
La balance provient d’une agrégation distincte des comptes. Les comparaisons
utilisent des centimes, avec un solde débiteur positif. Le champ `openingChecked`
indique si un exercice clôturé immédiatement antérieur a permis de rapprocher
les à-nouveaux. Pour les SCI et les propriétaires, le résultat des classes 6 et 7
est reporté en 120, 129 ou 108 selon le régime et le signe.

Depuis server, lancer `npm test -- services/fec accountingreferences sciresult closing ownrentals privatebalances`.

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
| Résultat avant réintégration | 18 | 261 | 8 400 |

Le douzième règlement arrive en janvier suivant. Les 500 € de capital remboursé
sont exclus. Les quotes-parts 60/40 donnent 5 040 et 3 360 €. En micro-foncier,
la simulation applique 30 % d’abattement aux loyers, soit 4 620 et 3 080 € imposables.

Le second passage du test vérifie les ajustements manuels de la
[2072-S-A1](https://www.impots.gouv.fr/sites/default/files/formulaires/2072-s-sd/2026/2072-s-sd_5352.pdf)
et de la [2044](https://www.impots.gouv.fr/sites/default/files/formulaires/2044/2026/2044_5486.pdf).
Les valeurs sont synthétiques et vérifient les opérations arithmétiques.

| Ajustement | 2072-S-A1 | 2044 | Euros |
|---|---:|---:|---:|
| Dépenses du bailleur transférées par convention | 2 | 212 | 300 |
| Autres recettes | 3 | 213 | 50 |
| Jouissance réservée hors habitation | 4 | 214 | 650 |
| Régularisation des provisions antérieures | 14 | 230 | 200 |
| Déduction spécifique | 15 | 228 | 1 000 |

Les recettes atteignent 12 000 €. Les charges valent 2 500 − 200 + 1 000
= 3 300 €. Après 100 € d’intérêts et assurance, le résultat de 8 600 €
se répartit en 5 160 et 3 440 €. La saisie de la déduction spécifique
retient le réel pour la simulation. Syncoop ne vérifie pas l’éligibilité
au dispositif ni son taux. Le tableau s’arrête au résultat de l’immeuble
avant les réintégrations. La ligne 263 du 2044 additionne les lignes 261 et 262.

## Résultat fiscal du 2033-B

Le [2033-B, page 2](https://www.impots.gouv.fr/sites/default/files/formulaires/2033-sd/2026/2033-sd_5394.pdf#page=2)
reprend les montants du [cas de clôture à l’IS](audit-cloture.md).
En N, les cases 354 et 372 portent le déficit de 2 000 000 € en valeur positive.
En N+1, 352 vaut 1 500 000 €, 360 vaut 1 250 000 € et 370 vaut 250 000 €.
Les cinq cases sont contrôlées avant et après clôture. Les cases 360, 370 et
372 sont omises si une ancienne clôture ne permet pas de retrouver la base.
Cette ventilation concerne l’IS uniquement. Elle ne détaille pas chaque
réintégration et déduction fiscale entre les cases 310 et 352.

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
