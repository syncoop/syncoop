# Observatoires locaux des loyers

Source : [Réseau des Observatoires locaux des loyers, résultats nationaux 2025](https://www.data.gouv.fr/datasets/resultats-nationaux-des-observatoires-locaux-des-loyers), Licence Ouverte 2.0.

Depuis le répertoire server, exécuter `node scripts/oll.js Base_OP_2025_Nationale.csv` pour reconstruire areas.json à partir du CSV national. Contrôler les colonnes, l’encodage et les zones à chaque nouvelle édition.

Le module conserve les médianes de loyer mensuel hors charges par m² pour chaque territoire, tous logements confondus ou par type, sans filtre sur les pièces, la période de construction ou l’ancienneté du locataire. La fiche du bail utilise uniquement les territoires dont la ville-centre et le département correspondent à l’adresse. Les communes périphériques ne sont pas déduites du seul code postal.

La moyenne des indicateurs disponibles au m², à poids égaux, est multipliée par la surface du logement. Aucun montant ne modifie les baux ou les estimations de vente.
