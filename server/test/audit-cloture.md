# Audit des clôtures et des états fiscaux

## Conclusion

Les reprises de soldes et les affectations testées concordent avec les calculs
manuels. Les trois anomalies de restitution détectées sur une SCI à l’IS ont
été corrigées. Les cinq contrôles font désormais partie de la suite normale.
Les corrections ne réécrivent aucune écriture ni aucune clôture existante.

## Écarts reproduits sur les données des formulaires

Le [BOFiP, BOI-IS-DEF-10-30, § 160](https://bofip.impots.gouv.fr/bofip/2103-PGP.html/identifiant=BOI-IS-DEF-10-30-20130410)
donne un déficit de 2 M€ suivi d’un bénéfice de 1,5 M€. La déduction plafonnée
vaut 1,25 M€, la base imposable 250 000 € et le déficit restant 750 000 €.
Pour rejouer ce calcul, le test ajoute 1 000 € de capital, une avance d’associé
de 2 M€, aucune TVA et un [taux normal de 25 %](https://www.impots.gouv.fr/professionnel/imposition-des-resultats).
Syncoop calcule bien 62 500 € d’IS et 1 437 500 € de résultat net en N+1.

| Contrôle | Après correction (€) | Avant correction (€) |
|---|---:|---:|
| 2033-A provisoire, passif avant affectation de la perte de N | 1 000 | 2 001 000 |
| 2033-A après clôture de N+1, 169, dont TVA | 0 | 2 000 000 |
| 172, dettes fiscales et sociales | 62 500 | 2 062 500 |
| 173, comptes courants d’associés | 2 000 000 | Absente |
| 2065, base imposable après imputation, une fois clôturé | 250 000 | Absente |

1. **Bilan provisoire.** Le calcul des capitaux propres inclut les soldes
   antérieurs 120 et 129. Une ligne distincte explique leur contribution au
   total 142 en attendant l’affectation. Elle ne modifie ni le report en 134,
   ni le résultat de l’exercice en 136. Les deux signes sont testés.
2. **Ventilation des dettes.** Après affectation, l’actif net et le
   passif valent chacun 1 501 000 €. Ce contrôle global masque l’erreur.
   Selon le [2033-A 2026, page 1](https://www.impots.gouv.fr/sites/default/files/formulaires/2033-sd/2026/2033-sd_5394.pdf#page=1),
   les comptes 455 figurent en 173, la TVA en 169 est comprise dans la case
   172 et les autres dettes figurent en 175. La case 169 n’est pas ajoutée
   une deuxième fois au total 176.
3. **Base imposable.** Les nouvelles clôtures IS enregistrent les déficits
   imputés, la base totale et la part au taux réduit. Le récapitulatif du
   [cadre C de la 2065](https://www.impots.gouv.fr/sites/default/files/formulaires/2065-sd/2026/2065-sd_5381.pdf#page=1)
   distingue le résultat avant imputation des bases par taux. Pour les anciennes
   clôtures, le calcul est rapproché de l’impôt et du déficit restant enregistrés.
   Une ventilation impossible à vérifier est signalée à l’utilisateur.

## Comparaisons sur trois exercices

| Dossier | N | N+1 | N+2 |
|---|---|---|---|
| SCI IS, résultat net | +7 500 | −9 000 | +6 000 |
| SCI IS, report après décision | +5 000 | −4 000 | +2 000 |
| SCI IR, résultat comptable | −2 000 | +10 000 | −3 000 |
| SCI IR, report après décision | −2 000 | +5 500 | +2 500 |
| Copropriété, travaux cumulés sur 2 000 € appelés | 500 | 900 | 1 500 |
| Copropriété, solde du 12 | 1 500 | 1 100 | 0 après achèvement |

Les SCI affectent 1 000 € en réserve et 1 500 € aux associés lors du premier
bénéfice. Les règlements de 900 et 600 € soldent les comptes 457. Le test
vérifie la banque, le refus d’une deuxième affectation et la stabilité des
FEC clôturés. Pour l’IR, le scénario porte sur la comptabilité en partie
double et ne détermine pas l’impôt personnel des associés.

La copropriété traverse deux clôtures puis achève les travaux en troisième
année. L’excédent de 500 € revient aux lots pour 300 et 200 €. L’annexe 5
ne contient plus le chantier. Le [décret, article 8](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000006239516)
et le [plan des copropriétés](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000258165)
expliquent pourquoi le 12 a ici un sens différent de celui du
[PCG, page 154](https://www.anc.gouv.fr/files/anc/files/1_Normes_fran%C3%A7aises/Plans%20comptables/2026/PCG--1er-janvier-2026.pdf#page=154).
Le [LPF A47 A-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000027804775)
exclut du FEC les écritures de solde des charges et produits. L’absence de
ces lignes dans le FEC ne permet pas de conclure sur leur matérialisation
dans le journal interne. Syncoop calcule le résultat au bilan de N et passe
le 120 ou 129 à l’ouverture suivante.

## Comparaison des processus et limites

- [Pennylane, clôture](https://help.pennylane.com/fr/articles/69432-cloturer-un-exercice-et-valider-les-ecritures)
  et [affectation](https://help.pennylane.com/fr/articles/836670-affecter-le-resultat-de-l-exercice-et-generer-les-ecritures)
  distinguent la génération des à-nouveaux de la décision d’affectation.
  Syncoop sépare ces étapes. Un futur import devra détecter les reprises
  déjà présentes pour éviter un double report.
- [Coprolib’, clôture](https://www.coprolib.com/fonctionnalites/cloture/) et
  [travaux](https://www.coprolib.com/fonctionnalites/gestion-travaux/)
  distinguent les états préparatoires de la clôture définitive et isolent les
  chantiers. Les tests comparent les données d’annexes et les écritures.
  La preuve de l’approbation par l’AG reste hors périmètre.

Comparaison documentaire pour les logiciels tiers. Seul Syncoop a été
exécuté. Aucun export client tiers, PDF rendu ou envoi EDI n’a été contrôlé.
La location en nom propre reste couverte par la suite existante.

## Reproduction depuis server, sous PowerShell

Les cinq comparaisons du tableau sont systématiques dans closingaudit.

```powershell
node scripts/test.js closing sciresult scireports ownrentals accountingreferences services/fec services/scirules
```
