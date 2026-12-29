# Assemblées en direct

Dans les propriétés de l’assemblée, activer le vote guidé pour soumettre les résolutions une à une. Le lien HTTPS de réunion est facultatif. Il peut aussi être utilisé avec les bulletins classiques. En copropriété française, conserver un lieu physique. Le modèle d’assemblée extraordinaire « Participation à distance aux prochaines assemblées » permet de préparer la décision préalable.

## Avant la séance

- Créer une salle privée chez le prestataire, avec contrôle des admissions. Utiliser un lien participant distinct du lien de modération. Vérifier la durée de validité et tester le son dans la salle.
- Renseigner le lien avant la génération des convocations. Les participants y accèdent dans Syncoop. Les mandataires externes utilisent leur accès personnel.
- Enregistrer les intentions à distance dans l’onglet Participants. La date affichée pour les copropriétés françaises est indicative dans l’application. Le syndic vérifie les demandes tardives.
- Saisir et confirmer les bulletins par correspondance avant l’ouverture de la séance guidée. Seuls les choix confirmés comptent.

## Pendant la réunion

Le gestionnaire ouvre la séance puis vérifie les identités. Dans Participants, confirmer la présence à distance, y compris pour les mandataires. Une déconnexion ne vaut pas départ. Si une personne ayant voté par correspondance rejoint la réunion, mettre sa présence à jour avant le prochain scrutin.

Sélectionner un point et ouvrir le scrutin après discussion. Les titulaires et mandataires confirment séparément chaque choix. La saisie en salle dans l’ordre du jour est définitive dès son enregistrement. Les votes manquants restent sans réponse. La clôture fige les résultats et les publie. Traiter un éventuel second vote depuis la résolution avant de passer au point suivant.

En cas de panne, suspendre la séance et consigner les personnes et votes concernés dans Incident technique. Ces notes sont reprises au procès-verbal. Reprendre après vérification des connexions. Clôturer ou retirer chaque résolution soumise au vote avant de terminer l’assemblée.

## Exploitation

Les flux SSE utilisent les mêmes droits que les lectures HTTP. Les notifications ne transportent aucun bulletin. Chaque connexion et chaque notification entraînent une relecture autorisée. Le serveur envoie un commentaire toutes les 20 secondes et renouvelle la connexion après 5 minutes. Prévoir un proxy sans mise en tampon pour text/event-stream et un délai d’inactivité supérieur à 50 secondes.

La diffusion est locale au processus Node.js. Utiliser une seule instance API tant que la diffusion interprocessus n’est pas configurée. Les votes et la séance persistent dans MongoDB. Aucun service supplémentaire ni migration des anciennes assemblées ne sont nécessaires.

### Intégration vidéo facultative

Par défaut, le bouton ouvre la réunion dans un autre onglet. Pour un prestataire autorisant l’intégration par iframe, définir VITE_CONFERENCE_ORIGIN au moment de la compilation du client avec une origine HTTPS exacte sans barre finale, par exemple `https://visio.example.org`. Seuls les liens de cette origine proposent l’intégration. Le chargement commence au clic.

Dans la configuration de déploiement Caddy, ajouter uniquement cette origine à `frame-src blob:` dans Content-Security-Policy et déléguer les permissions nécessaires à cette même origine. Exemple de valeur de Permissions-Policy après adaptation du domaine et de l’échappement des guillemets dans le Caddyfile :

```
camera=(self "https://visio.example.org"), microphone=(self "https://visio.example.org"), display-capture=(self "https://visio.example.org"), geolocation=()
```

Conserver les restrictions par défaut pour une utilisation par lien externe. Tester les permissions, le partage d’écran et la reprise sur les navigateurs ciblés. L’admission, la création des salles, leur fermeture et les rôles vidéo restent chez le prestataire.
