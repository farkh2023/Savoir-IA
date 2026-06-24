# Repository Guidelines

## Project Structure & Module Organization

This repository contains a local Node.js dashboard application. The backend entry point is `server.js`, which serves static files and exposes API routes such as `/api/health`, `/api/scan`, `/api/projects`, and `/api/search`. The main frontend is `dashboard.html`, with inline styles and browser-side behavior. Static assets live at the repository root, for example `avatar.png.jpeg`. Dependency metadata is in `package.json` and `package-lock.json`; do not edit `node_modules/`.

## Build, Test, and Development Commands

- `npm install`: install dependencies from `package-lock.json`.
- `npm start`: run `node server.js` and serve the dashboard at `http://localhost:3000/dashboard.html`.
- `npm run dev`: currently the same as `npm start`; use it for local development.

There is no separate build step. The app runs directly with Node.js and serves the HTML file from this directory.

## Coding Style & Naming Conventions

Use CommonJS in backend code, matching `server.js`: `require(...)`, `const`, and function callbacks. Keep indentation at two spaces for JavaScript, HTML, and CSS. Prefer descriptive route and helper names such as `assertSafe`, `walkDir`, and `formatSize`. Keep API responses JSON-shaped and predictable. When editing `dashboard.html`, follow the existing section-comment organization and CSS custom property pattern.

## Testing Guidelines

No automated test framework is configured yet. For changes, run `npm start` and manually verify `GET /api/health` plus any touched endpoint or UI path. If tests are added, prefer a lightweight Node test setup and place files under `tests/`, using names like `server.test.js`.

## Testing Architecture

Use injectable helpers from `server.js` for any test touching local system state. Do not scan the real `C:\Users\Youss`, launch Explorer, call PowerShell, call WMIC, or depend on other heavy/non-deterministic system behavior.

- `setSearchRoot(...)`: test `/api/search` on a temporary directory.
- `setScanRoot(...)`: test `/api/scan` on a temporary directory.
- `setRecentFilesRoot(...)`: test `/api/files/recent` on a temporary directory.
- `setProjectsRoot(...)`: test `/api/projects` on a temporary directory.
- `setDiskInfoProvider(...)`: mock disk data without PowerShell or WMIC.
- `setOpenFolderHandler(...)`: mock folder opening without Explorer.
- `setOpenFolderPathInspector(...)`: mock `fs.existsSync` / `fs.statSync` for `POST /api/open-folder`. Pass a function `(resolvedPath) => { exists, isDirectory }` to simulate any combination of existence and type; pass `null` to restore real fs. Tests for this endpoint must not depend on the real `C:\Users\Youss` being present on the runner — always use this helper for cases that expect `200`, `404` (simulated), or `400` (not-a-directory).

Any new endpoint test that touches the local system must use an injectable helper or mock instead of the real environment.

## Commit & Pull Request Guidelines

This checkout does not include Git history, so no local commit convention can be inferred. Use short, imperative commit messages such as `Add project search endpoint` or `Fix dashboard loading state`. Pull requests should include a concise summary, manual test notes, linked issues when applicable, and screenshots for visible dashboard changes.

## Security & Configuration Tips

The server intentionally restricts file access to `C:\Users\Youss` through `assertSafe`. Preserve that boundary when adding file operations. Keep secrets in environment variables loaded by `dotenv`; do not commit `.env` files or machine-specific credentials.
