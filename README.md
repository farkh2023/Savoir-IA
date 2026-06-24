# Savoir-IA

[![CI](https://github.com/farkh2023/Savoir-IA/actions/workflows/ci.yml/badge.svg)](https://github.com/farkh2023/Savoir-IA/actions/workflows/ci.yml)

## Objectif

Savoir-IA est un dashboard local Node.js pour piloter et explorer l’environnement de `C:\Users\Youss`. Il sert une interface web statique et expose des endpoints locaux sécurisés pour consulter l’état du backend, scanner les fichiers, rechercher, lister les projets, lire l’espace disque et ouvrir des dossiers.

## Fonctionnalités principales

- Dashboard web local servi par Express.
- Endpoints pour santé, scan, recherche, projets, fichiers récents et disque.
- Ouverture sécurisée de dossiers Windows.
- Accès fichiers limité à `C:\Users\Youss`.
- Réponses API standardisées et testées.

## Démarrage rapide

```powershell
npm install
npm.cmd start
```

Ouvrir ensuite :

```text
http://localhost:3000/dashboard.html
```

## Tests

```powershell
npm.cmd test
```

Les tests utilisent le runner natif Node.js (`node --test`) et des mocks/helpers pour éviter les scans réels lourds ou les appels système non déterministes.

Pour un diagnostic visuel local, `dashboard.html?diagnostic=api-error` affiche un bandeau d'erreur simulÃ© sans appeler le backend.

## Documentation

- [API.md](API.md) : contrat des endpoints locaux.
- [AGENTS.md](AGENTS.md) : règles de contribution, sécurité et architecture de test.

## Sécurité

- La racine autorisée est limitée à `C:\Users\Youss`.
- Les chemins sensibles sont validés par `assertSafe`.
- Ne pas commiter de secrets, `.env`, jetons ou identifiants.
- Ne jamais modifier `node_modules/`.

## Notes développeur

- Backend principal : `server.js`.
- Frontend principal : `dashboard.html`.
- Tests : `tests/server.test.js`.
- Pas de build séparé : le projet tourne directement avec Node.js.
