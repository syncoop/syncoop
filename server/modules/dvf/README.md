# Marché immobilier

Le module DVF est désactivé par défaut. Un administrateur peut l’activer dans les modules, rubrique Marché immobilier. Le bouton Acquisitions et marché local est disponible sur la fiche du bien et dans l’historique du lot. La saisie des acquisitions reste disponible sans fournisseur.

## Données

- La recherche de commune envoie le code postal à l’[API Découpage administratif](https://geo.api.gouv.fr/decoupage-administratif/communes). À l’ouverture, Syncoop sélectionne la commune unique ou celle qui correspond au nom de la ville. Si plusieurs communes restent possibles, le gestionnaire choisit. La catégorie provient de la fiche du bien ou du lot et de son ensemble. Un logement non précisé utilise les statistiques combinées maisons et appartements. Le gestionnaire peut corriger ce choix.
- Seul le code INSEE est envoyé à l’API tabulaire de data.gouv.fr pour consulter les [statistiques DVF mensuelles](https://www.data.gouv.fr/datasets/statistiques-dvf). Les identifiants internes, le prix, les propriétaires et le détail des travaux restent dans Syncoop.
- Pour chaque période de douze mois, le prix moyen au m² est la moyenne des prix moyens mensuels pondérée par le nombre de ventes du segment. Les mois sans ligne DVF n’annulent pas le calcul. Syncoop recherche au moins dix ventes par période et étend la fenêtre à vingt-quatre mois si nécessaire, dans la limite de l’historique disponible. Ce seuil est un choix de présentation.
- La projection multiplie le dernier prix d’achat par le rapport entre le prix moyen récent et celui des douze mois se terminant au mois d’achat. Les périodes peuvent se chevaucher. La composition des ventes peut changer. Le résultat ne tient compte ni de l’état du bien, ni des travaux, ni de la rue. Aucune extrapolation au-delà du dernier mois disponible. Si l’évolution depuis l’achat ne peut pas être calculée, la surface en m² multipliée par le prix moyen récent donne un repère distinct quand la surface et au moins dix ventes sont disponibles. Les zones sans couverture DVF et les échantillons trop petits sont indiqués séparément.

## Autres méthodes de la rubrique Marché immobilier

Les trois modules suivants sont actifs par défaut et peuvent être désactivés séparément. Ils fonctionnent même si DVF est désactivé ou si la commune ne figure pas dans ses données.

- **Notaires-INSEE** applique au prix d’acquisition le rapport entre le dernier indice trimestriel disponible et celui du trimestre d’achat. Les [séries brutes des logements anciens](https://www.insee.fr/fr/plan-du-site/famille-bdm/105071770) distinguent maisons, appartements et ensemble des logements, en Île-de-France et en province métropolitaine. Syncoop choisit la première série couvrant le trimestre d’achat et un trimestre ultérieur, par agglomération, département ou région selon les séries publiées. Pour les appartements en province, les profils de communes des [unités urbaines INSEE](https://www.insee.fr/fr/information/4802589) précèdent la série générale. Ces profils regroupent plusieurs villes. La même requête publique récupère toutes les séries avec un cache de 24 heures. Le prix affiché et la fourchette utilisent l’indice uniquement en l’absence de valeur DVF et de comparaison dans l’immeuble. L’indice reste visible dans le détail. Il ne couvre ni Mayotte ni les locaux commerciaux.
- **Comparables Syncoop** retient, par autre lot, la dernière acquisition renseignée sur 36 mois dans le même ensemble immobilier, de même type et de surface comprise entre 70 et 130 % de celle du bien. À partir de trois lots, la médiane des prix au m² est multipliée par la surface du bien. Les seuils sont des choix de calcul. Les achats saisis doivent correspondre à des prix individuels, sans répartition arbitraire du prix d’un immeuble entier.
- **Rendement locatif** reprend le loyer annuel hors charges et hors TVA des baux actifs. Le simulateur divise ce montant par le rendement brut cible exprimé en fraction. Par exemple, 12 000 € par an à 5 % donnent 240 000 €. Le taux et le loyer modifié sont temporaires. La simulation ne déduit ni vacance, ni travaux, ni frais.

La fourchette apparaît dès que deux méthodes donnent un résultat. Ce sont les bornes des valeurs affichées, y compris la simulation si un taux a été saisi. Les méthodes ne sont pas indépendantes et ne constituent pas une expertise.

## Identité du bien

Le lot reste la référence physique dans la copropriété. Le bien SCI décrit sa détention, sa gestion locative et sa comptabilité. Le lien existant identifie la copropriété et le lot. Une SCI ne peut rattacher deux biens non vendus au même lot. Le prix de la fiche ne crée pas d’écriture et sert de valeur de repli quand aucun achat comptable ne fournit le montant.

Les acquisitions manuelles du lot sont séparées des données visibles par les copropriétaires. Les acquisitions liées sont lues à la demande lorsque les deux entités relèvent de la même organisation. Une modification de la liaison modifie donc la vue combinée. Pour un achat groupé, saisir uniquement le montant attribuable au lot.

Pour un futur service d’annonces, conserver les références externes par fournisseur et mandat de gestion. Résoudre le lot via le lien au moment de publier, vérifier les droits et choisir explicitement les champs publiés. Ne pas utiliser une adresse comme identifiant unique. Aucune publication vers une plateforme d’annonces n’est activée.
