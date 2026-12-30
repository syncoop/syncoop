# Audit des cinq annexes de copropriété

## Périmètre

Le scénario de clôture utilise deux lots de 600 et 400 tantièmes. Il couvre
deux clôtures et l’achèvement des travaux pendant le troisième exercice.
Les tests lisent les données de l’API et, en mode navigateur, le texte de
chaque page de trois PDF A4 produits par le service de documents de Syncoop.

Les contrôles s’appuient sur le [décret 2005-240](https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006051416),
la [nomenclature des comptes](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000258165)
et les [tableaux reproduits par la CLCV](https://www.clcv.org/storage/app/media/coproprietaires/Decret_no_2005-240_du_14_mars_2005.pdf).
Cette reproduction historique permet de comparer les colonnes. Elle ne
garantit pas la prise en compte de toutes les évolutions du texte.
La [procédure publiée par Coprolib’](https://www.coprolib.com/fonctionnalites/cloture/)
sert de comparaison documentaire pour la distinction entre la préparation
des comptes et leur approbation. Aucun dossier Coprolib’ n’a été importé.

## Rapprochements en euros

| Annexe | Calcul indépendant | Contrôle |
|---|---|---|
| 1 — Situation financière | Banque 1 010 + créances 854 et 1 236 = 3 100. Fonds 100 + travaux en attente 1 500 + fournisseurs 1 500 = 3 100. | Les deux totaux apparaissent sur la première page. |
| 2 — Compte de gestion | Provisions courantes 1 200 + produits financiers 10 − eau 1 000 = 210. | Le budget et le réalisé sont distincts. Aucune approbation n’est présumée. |
| 3 — Répartition | Charges nettes 1 000 − 10 = 990. Excédent 1 200 − 990 = 210. | Le produit de 10 apparaît en déduction. Le solde rejoint l’annexe 2. |
| 4 — Travaux annuels | N, appels 2 000 − dépenses 500 = 1 500. N+1, appels 0 − dépenses 400 = −400. | Les mouvements de chaque exercice sont isolés. |
| 5 — Travaux non clôturés | N+1, appels cumulés 2 000 − réalisations cumulées 900 = 1 100. | La colonne E rejoint le compte 12 de l’annexe 1. |

Le budget initial de 2 000 € est révisé à 2 300 € en N+1 sans nouvel appel.
La réédition des données de N conserve le montant et le libellé d’origine.
En N+2, la dernière dépense de 600 € porte le coût réel à 1 500 €. Les
500 € d’excédent sont répartis à hauteur de 300 et 200 €. L’opération
disparaît de l’annexe 5. Le test de financement complète ce cas avec un
emprunt et une subvention, dont 1 500 € restent à recevoir.

## Ventilation et dates des annexes 4 et 5

Chaque annexe présente un récapitulatif puis un détail par chantier, poste,
clé et jour. L’annexe 4 reprend les montants votés, réalisés et appelés.
L’annexe 5 ajoute les paiements et les financements attendus. La colonne E
est calculée à partir de D moins C. Les paiements ne sont donc pas déduits
une seconde fois.

- A reprend la date saisie dans le budget de travaux. Elle reste inconnue
  si elle n’a pas été renseignée. Les travaux votés sans facture ni appel
  apparaissent en annexe 5 quand cette date précède ou coïncide avec la clôture.
- B, C et D utilisent les dates comptables des écritures confirmées. La
  date d’une dépense ne prouve pas la réception physique du chantier.
  Les appels d’un même jour sont regroupés sans noms de copropriétaires.
- F utilise la date du contrat ou de notification du financement. Elle ne
  prédit pas la date d’un futur versement.

Le dossier volumineux contient 22 budgets, dont un sans mouvement. Sur le
chantier Ascenseur A, 1 234,56 € relèvent d’une clé spécifique et 75 € d’une
répartition à parts égales. Seule la première facture est payée. Les vingt
autres factures totalisent 2 100 €. Le réalisé cumulé vaut donc 3 409,56 €.
Le test contrôle la présence de chaque chantier dans les récapitulatifs et
les détails, ainsi que l’intégrité des dates lors de la pagination.

## Limites à traiter avant validation réglementaire exhaustive

- Les dates de vote sont déclaratives. Le logiciel ne contrôle pas ici leur
  concordance avec une résolution d’assemblée générale.
- Les anciens historiques limités au montant ne permettent pas de retrouver
  la date du vote. Le libellé et la clé actuels servent alors de repli.
- Le contrôle de pagination et de contenu ne mesure pas les chevauchements
  graphiques. Il ne couvre pas tous les modèles de financement.
  Les comptes de syndic et les coordonnées complètes du
  signataire ne font pas partie des vérifications.

## Reproduction

Depuis le dossier server avec les dépendances du client et du serveur
installées et Chrome disponible pour Puppeteer, sous PowerShell.

```powershell
node scripts/test.js closing funding task moneyreview privatebalances worksfund accountingreferences api/balance api/accounting api/statements
$env:TEST_ANNEX_PDF = '1'
try { node node_modules/mocha/bin/mocha.js --no-config --require test/setup.js --timeout 30000 test/api/closing.js --exit } finally { Remove-Item Env:TEST_ANNEX_PDF }
```

Le test navigateur utilise uniquement une base jetable et un serveur Vite
local. Les PDF sont analysés en mémoire, sans publication ni envoi.
Pour examiner le rendu du grand dossier, définir aussi PREVIEW_ANNEX_PDF
à 1. Le test écrit le PDF et les images des pages à partir de la quatrième
dans un nouveau répertoire temporaire dont il affiche le chemin.
