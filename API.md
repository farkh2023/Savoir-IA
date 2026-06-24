# API locale

Cette API est servie par `server.js` sur `http://localhost:3000` via `npm.cmd start`. Elle est destinée au dashboard local `dashboard.html`.

## Réponses JSON

Les endpoints durcis utilisent ces formats :

- Succès : `{ ok: true, ... }`
- Erreur : `{ ok: false, error: "message clair" }`

Les erreurs de validation retournent `400`. Les refus de sécurité retournent `403` quand un chemin est rejeté par `assertSafe`. Les erreurs `500` doivent rester réservées aux vraies erreurs serveur.

## GET /api/health

Vérifie que le backend répond.

Exemple de réponse :

```json
{ "ok": true, "root": "C:\\Users\\Youss", "ts": "2026-06-24T00:00:00.000Z" }
```

## GET /api/scan

Retourne un résumé des dossiers principaux sous `C:\Users\Youss`, ainsi qu’une liste limitée de fichiers détectés. Cet endpoint ne prend pas de paramètre public.

Limites :

- `MAX_SCAN_RESULTS = 300`
- `MAX_SCAN_DEPTH = 4`
- Le parcours s’arrête dès que `MAX_SCAN_RESULTS` fichiers ont été collectés.
- Le scan est volontairement limité pour éviter les parcours trop coûteux.

Réponse succès :

```json
{
  "ok": true,
  "files": [],
  "count": 0,
  "maxResults": 300,
  "maxDepth": 4,
  "Documents": "12 éléments",
  "Images": "—",
  "Scripts Python": "3 scripts .py"
}
```

Les clés historiques comme `Documents`, `Images`, `Projets` et `Scripts Python` restent au niveau racine pour compatibilité avec le dashboard.

Réponse erreur :

```json
{ "ok": false, "error": "message clair" }
```

Statuts attendus :

- `200` succès
- `400` paramètre fourni alors que `/api/scan` n’accepte pas de paramètre
- `500` erreur serveur

## GET /api/projects

Détecte les dossiers de projet dans `C:\Users\Youss` à partir de marqueurs comme `package.json`, `requirements.txt`, `pyproject.toml`, `.git`, `Cargo.toml` et `go.mod`. Cet endpoint ne prend pas de paramètre public.

Limites :

- `MAX_PROJECTS = 100`
- `MAX_PROJECT_SCAN_RESULTS = 300`
- `MAX_PROJECT_SCAN_DEPTH = 1`
- Le parcours s’arrête dès que `MAX_PROJECTS` projets ou `MAX_PROJECT_SCAN_RESULTS` dossiers inspectés sont atteints.
- Le scan est volontairement limité pour éviter les parcours disque trop coûteux.

Réponse succès :

```json
{
  "ok": true,
  "projects": [],
  "count": 0,
  "maxResults": 100,
  "maxScanResults": 300,
  "maxDepth": 1
}
```

Réponse erreur :

```json
{ "ok": false, "error": "message clair" }
```

Statuts attendus :

- `200` succès
- `400` paramètre fourni alors que `/api/projects` n’accepte pas de paramètre
- `500` erreur serveur

## GET /api/files/recent

Retourne les fichiers récents détectés sous `C:\Users\Youss`. Cet endpoint ne prend pas de paramètre public.

Limites :

- `MAX_RECENT_FILES = 50`
- `MAX_RECENT_SCAN_RESULTS = 300`
- `MAX_RECENT_SCAN_DEPTH = 4`
- Le parcours s’arrête dès que `MAX_RECENT_SCAN_RESULTS` fichiers ont été collectés.
- Seuls les `MAX_RECENT_FILES` plus récents parmi ces fichiers collectés sont retournés.
- Le scan est volontairement limité pour éviter les parcours disque trop coûteux.

Réponse succès :

```json
{
  "ok": true,
  "files": [],
  "count": 0,
  "maxFiles": 50,
  "maxScanResults": 300,
  "maxDepth": 4
}
```

Réponse erreur :

```json
{ "ok": false, "error": "message clair" }
```

Statuts attendus :

- `200` succès
- `400` paramètre fourni alors que `/api/files/recent` n’accepte pas de paramètre
- `500` vraie erreur serveur

## GET /api/disk

Retourne l’espace disque local du lecteur `C:`. En production locale, cet endpoint utilise les commandes système Windows disponibles. En tests, le provider disque est mocké pour ne pas exécuter PowerShell, WMIC ou une autre commande système.

Cet endpoint ne prend pas de paramètre public.

Réponse succès :

```json
{
  "ok": true,
  "disk": {
    "name": "C:",
    "free": "100.0 Go",
    "used": "50.0 Go",
    "total": "150.0 Go",
    "label": "100.0 Go libres / 150.0 Go",
    "pctUsed": 33
  },
  "free": "100.0 Go",
  "used": "50.0 Go",
  "total": "150.0 Go",
  "label": "100.0 Go libres / 150.0 Go",
  "pctUsed": 33
}
```

Les champs racine `free`, `used`, `total`, `label` et `pctUsed` sont conservés pour compatibilité avec le dashboard.

Réponse erreur :

```json
{ "ok": false, "error": "message clair" }
```

Statuts attendus :

- `200` succès
- `400` paramètre fourni alors que `/api/disk` n’accepte pas de paramètre
- `500` information disque indisponible ou format système inattendu

## GET /api/search

Recherche des fichiers par nom et/ou type sous la racine autorisée.

Paramètres autorisés :

- `q` : recherche dans le nom de fichier. Longueur maximale : `80`.
- `type` : filtre de type.
- `sort` : tri optionnel.

Types autorisés :

- `py`
- `js`
- `html`
- `css`
- `json`
- `md`
- `txt`
- `all`

Tris autorisés :

- `name`
- `path`

Limites :

- `MAX_SEARCH_RESULTS = 100`
- `MAX_SEARCH_QUERY_LENGTH = 80`
- `type=all` nécessite `q` pour éviter un scan trop large.
- Le parcours s’arrête dès que `MAX_SEARCH_RESULTS` résultats compatibles sont collectés.

Exemples :

```text
GET /api/search?q=dashboard&type=html
GET /api/search?q=test&type=js&sort=name
```

Réponse succès :

```json
{
  "ok": true,
  "results": [],
  "files": [],
  "count": 0,
  "type": "html"
}
```

`files` est conservé comme alias de `results` pour compatibilité avec le dashboard.

Réponse erreur :

```json
{ "ok": false, "error": "Paramètre q ou type requis" }
```

Statuts attendus :

- `200` succès
- `400` paramètre absent, invalide ou trop long
- `500` vraie erreur serveur

## POST /api/open-folder

Ouvre un dossier local dans l’explorateur Windows après validation par `assertSafe`.

Body recommandé :

```json
{ "path": "C:\\Users\\Youss\\Documents" }
```

`folder` est encore accepté comme alias rétrocompatible :

```json
{ "folder": "C:\\Users\\Youss\\Documents" }
```

Si `path` et `folder` sont fournis ensemble, `path` est prioritaire. Si `path` est présent mais invalide ou refusé par sécurité, `folder` n’est pas utilisé en secours.

Réponse succès :

```json
{ "ok": true, "path": "C:\\Users\\Youss\\Documents" }
```

Réponse erreur :

```json
{ "ok": false, "error": "Dossier introuvable : C:\\Users\\Youss\\..." }
```

Statuts attendus :

- `200` succès
- `400` body invalide, chemin vide ou chemin qui n’est pas un dossier
- `403` chemin refusé par `assertSafe`
- `404` dossier inexistant
- `500` vraie erreur serveur

## Sécurité

- Les accès fichiers sont limités à `C:\Users\Youss`.
- Les chemins sont validés par `assertSafe`.
- Ne pas commiter de `.env`, secrets, jetons ou identifiants.
- Ne jamais modifier `node_modules/`.

## Tests manuels

```powershell
npm.cmd test
npm.cmd start
```

Vérifications rapides :

```text
http://localhost:3000/api/health
http://localhost:3000/api/search?q=dashboard&type=html
http://localhost:3000/api/search?q=test&type=js&sort=name
```
