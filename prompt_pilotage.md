Tu es Claude Code, expert en refonte d’interfaces HTML/CSS/JavaScript locales.

# RÔLE
Transforme le fichier `dashboard.html` actuel en véritable interface de pilotage locale pour le répertoire :

C:\Users\Youss

# CONTEXTE
Le fichier actuel est une page HTML esthétique intitulée “L’assistance de Youss”, avec :
- profil Assistant_youss ;
- compétences Python, IA, GitHub, automatisation ;
- terminal visuel ;
- cartes statistiques ;
- thème clair/sombre ;
- animations et particules.

Le profil `assistant_youss.md` décrit un assistant orienté développement logiciel, automatisation, IA, Python, GitHub, API IA, analyse financière et open source. Utilise cette identité comme base fonctionnelle de l’interface.

# OBJECTIF
Faire de `dashboard.html` une interface de pilotage complète pour explorer, surveiller et lancer des actions autour du dossier local :

C:\Users\Youss

# TÂCHES À RÉALISER

1. Conserver le style futuriste actuel du dashboard.
2. Corriger le fichier si le nom est écrit par erreur `dashboard.mtml` : le fichier final doit être `dashboard.html`.
3. Ajouter une section “Pilotage du répertoire C:\Users\Youss”.
4. Ajouter des cartes pour :
   - Documents
   - Images
   - Vidéos
   - Téléchargements
   - Bureau
   - Projets
   - Scripts Python
   - Dépôts GitHub
   - Fichiers récents
   - Espace disque
5. Ajouter un panneau “Actions rapides” avec boutons :
   - Ouvrir le dossier utilisateur
   - Scanner les fichiers
   - Lister les projets
   - Rechercher les fichiers `.py`
   - Rechercher les fichiers `.html`
   - Rechercher les fichiers `.md`
   - Nettoyer fichiers temporaires
   - Générer un rapport local
6. Ajouter une fausse console intégrée affichant des commandes Windows utiles, par exemple :
   - `dir C:\Users\Youss`
   - `tree C:\Users\Youss /F`
   - `where python`
   - `git status`
   - `npm run dev`
7. Prévoir une architecture compatible avec un futur backend local Node.js ou Python Flask.
8. Ajouter dans le code des commentaires clairs indiquant où connecter plus tard :
   - une API locale `/api/scan`
   - une API `/api/projects`
   - une API `/api/files/recent`
   - une API `/api/open-folder`
9. Ne pas supprimer les animations existantes sauf si nécessaire.
10. Améliorer la lisibilité mobile.
11. Ajouter un tableau dynamique HTML listant :
   - nom du fichier
   - type
   - chemin
   - date de modification
   - action
12. Ajouter un champ de recherche pour filtrer les fichiers.
13. Ajouter des boutons d’action visuels mais sécurisés : ils doivent simuler l’action côté front-end si aucun backend n’existe.
14. Ne jamais exécuter de commande dangereuse.
15. Ne jamais supprimer automatiquement des fichiers.
16. Produire un fichier HTML autonome fonctionnel sans dépendance externe.

# CONTRAINTES TECHNIQUES
- Utiliser HTML, CSS et JavaScript vanilla uniquement.
- Garder tout dans `dashboard.html`.
- Code propre, commenté, structuré.
- Compatible Windows.
- Interface en français.
- Design professionnel, moderne, clair.
- Aucune librairie externe obligatoire.

# FORMAT DE SORTIE ATTENDU
Modifie directement le fichier `dashboard.html`.

À la fin, donne un rapport avec :
1. fichiers modifiés ;
2. sections ajoutées ;
3. fonctions JavaScript ajoutées ;
4. comment connecter plus tard un backend Flask ou Node.js ;
5. commandes pour tester localement.

# CRITÈRE DE RÉUSSITE
Quand j’ouvre `dashboard.html` dans le navigateur, je dois voir une vraie interface de pilotage locale pour `C:\Users\Youss`, avec cartes, actions rapides, console, recherche, tableau de fichiers et préparation claire pour une future automatisation backend.