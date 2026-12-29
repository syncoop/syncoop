# Mesures locales du 29 décembre 2026

Depuis `server`, sans serveur externe ni base existante, lancer
`node node_modules/mocha/bin/mocha.js --no-config --require ./test/setup.js test/load.js`.
Les deux scénarios peuvent être sélectionnés avec `--grep reads` ou `--grep renders`.

## Fiches d’organisation

Vingt comptes gestionnaires, dix organisations par compte, 1 000 lectures
authentifiées par palier sur GET /hoa/:hoaid. Chaque requête vérifie le statut
et le nom attendu. La création des données est exclue des mesures.

| Simultanées | Requêtes/s | Médiane (ms) | P95 (ms) | P99 (ms) | P95 boucle Node (ms) | RSS (Mio) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 266 | 4 | 5 | 6 | 11 | 311 |
| 10 | 370 | 25 | 37 | 52 | 15 | 325 |
| 25 | 300 | 83 | 116 | 169 | 31 | 332 |
| 50 | 484 | 97 | 152 | 176 | 35 | 362 |
| 100 | 613 | 158 | 207 | 215 | 54 | 413 |

Aucune erreur sur 5 000 lectures. Le ralentissement à 25 requêtes simultanées
mérite plusieurs répétitions. La mémoire résidente inclut le générateur et
l’API dans le même processus, hors MongoDB. Ces paliers courts ne permettent
pas de conclure à une fuite mémoire ou de dimensionner la production.

## Deuxième passage

Même scénario, 5 000 nouvelles lectures sans erreur. Le temps CPU cumulé
du processus Node comprend le client de test. La recherche MongoDB par
identifiant a examiné une clé et un document selon `explain`.

| Simultanées | Requêtes/s | P95 (ms) | CPU (ms) | RSS (Mio) |
|---:|---:|---:|---:|---:|
| 1 | 258 | 5 | 4 093 | 241 |
| 10 | 318 | 40 | 3 390 | 310 |
| 25 | 334 | 90 | 3 314 | 347 |
| 50 | 406 | 151 | 2 734 | 396 |
| 100 | 392 | 342 | 2 718 | 450 |

Le P95 reste proche de 150 ms à 50 requêtes simultanées sur les deux passages.
À 100, le débit et la latence varient fortement. Le meilleur débit observé
ne constitue donc pas une capacité garantie.

## PDF

Quatre tâches concurrentes ont généré 100 relevés synthétiques de 100 lignes
en 27,036 secondes, soit 3,7 PDF/s. P95 de 1 499 ms. Les 100 fichiers ont
un en-tête PDF. Le test vérifie la génération, sans contrôler visuellement
le contenu. Il a tourné en parallèle de tests fonctionnels.

## Limites

MongoDB temporaire à un seul membre, trafic local, sans TLS ni latence réseau.
Pour aller au-delà, mesurer des écritures comptables et des exports simultanés
sur des historiques volumineux, les plans d’exécution MongoDB et la consommation
CPU des processus séparés sur une durée prolongée.
