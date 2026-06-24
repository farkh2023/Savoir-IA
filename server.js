"use strict";

const express  = require("express");
const fs       = require("fs");
const path     = require("path");
const { execFile, exec } = require("child_process");

const app  = express();
const PORT = 3000;
const ROOT = path.resolve("C:\\Users\\Youss");
const APP_DIR = path.resolve("C:\\Users\\Youss\\Savoir-IA");

app.use(express.json());
app.use(express.static(APP_DIR));

/* ──────────────────────────────────────────────────────────────
   CORS souple (même machine, port différent possible en dev)
────────────────────────────────────────────────────────────── */
app.use(function (req, res, next) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

/* ──────────────────────────────────────────────────────────────
   Servir les fichiers statiques depuis ROOT (dashboard.html, avatar…)
────────────────────────────────────────────────────────────── */
app.use(express.static(APP_DIR));

/* ──────────────────────────────────────────────────────────────
   SÉCURITÉ : aucun chemin hors de ROOT n'est autorisé
────────────────────────────────────────────────────────────── */
function assertSafe(input) {
  // Résoudre par rapport à ROOT pour éviter les path traversal
  const abs = path.isAbsolute(input) ? path.resolve(input) : path.resolve(ROOT, input);
  const rootNorm = ROOT.toLowerCase().replace(/\\/g, "/");
  const absNorm  = abs.toLowerCase().replace(/\\/g, "/");
  if (absNorm !== rootNorm && !absNorm.startsWith(rootNorm + "/")) {
    const err = new Error("Accès refusé : chemin hors de C:\\Users\\Youss");
    err.status = 403;
    throw err;
  }
  return abs;
}

/* ──────────────────────────────────────────────────────────────
   UTILITAIRES
────────────────────────────────────────────────────────────── */
function formatSize(bytes) {
  if (!bytes || bytes < 0) return "—";
  if (bytes < 1024) return bytes + " o";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " Ko";
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " Mo";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " Go";
}

const PROJECT_MARKERS = ["package.json", "requirements.txt", "pyproject.toml", ".git", "Cargo.toml", "go.mod"];
const MAX_PROJECTS = 100;
const MAX_PROJECT_SCAN_RESULTS = 300;
const MAX_PROJECT_SCAN_DEPTH = 1;
const MAX_SCAN_RESULTS = 300;
const MAX_SCAN_DEPTH = 4;
const MAX_RECENT_FILES = 50;
const MAX_RECENT_SCAN_RESULTS = 300;
const MAX_RECENT_SCAN_DEPTH = 4;
const MAX_SEARCH_RESULTS = 100;
const MAX_SEARCH_QUERY_LENGTH = 80;
const SEARCH_SORTS = new Set(["name", "path"]);
const SEARCH_TYPES = {
  py: [".py"],
  js: [".js", ".ts"],
  html: [".html"],
  css: [".css"],
  json: [".json"],
  md: [".md"],
  txt: [".txt"],
  all: [".py", ".js", ".ts", ".html", ".css", ".json", ".md", ".txt"]
};
let searchRoot = ROOT;
let scanRoot = ROOT;
let recentFilesRoot = ROOT;
let projectsRoot = ROOT;

let openFolder = function (folderPath, callback) {
  execFile("explorer.exe", [folderPath], { timeout: 5000 }, callback);
};

let openFolderPathInspector = null;

let diskInfoProvider = function (callback) {
  const psCmd = `powershell.exe -NoProfile -Command ` +
    `"Get-PSDrive C | Select-Object @{N='Free';E={$_.Free}},@{N='Used';E={$_.Used}} | ConvertTo-Json"`;

  exec(psCmd, { timeout: 6000 }, function (err, stdout) {
    if (!err) {
      try {
        const data = JSON.parse(stdout.trim());
        const free = Number(data.Free);
        const used = Number(data.Used);
        if (Number.isFinite(free) && Number.isFinite(used)) {
          return callback(null, { free, used });
        }
      } catch {}
    }

    exec(
      'wmic logicaldisk where "DeviceID=\'C:\'" get Size,FreeSpace /format:csv',
      { timeout: 6000 },
      function (err2, stdout2) {
        if (err2) return callback(err2);
        try {
          const lines = stdout2.trim().split(/\r?\n/).filter(l => l.trim() && !l.startsWith("Node"));
          const parts = lines[lines.length - 1].split(",");
          const free = parseInt(parts[1], 10);
          const total = parseInt(parts[2], 10);
          if (!Number.isFinite(free) || !Number.isFinite(total)) {
            return callback(new Error("Format disque inattendu"));
          }
          return callback(null, { free, used: total - free });
        } catch (e) {
          return callback(e);
        }
      }
    );
  });
};

function setOpenFolderHandler(handler) {
  openFolder = handler;
}

function setOpenFolderPathInspector(inspector) {
  openFolderPathInspector = inspector;
}

function setDiskInfoProvider(provider) {
  diskInfoProvider = provider;
}

function setSearchRoot(rootPath) {
  searchRoot = rootPath;
}

function setScanRoot(rootPath) {
  scanRoot = rootPath;
}

function setRecentFilesRoot(rootPath) {
  recentFilesRoot = rootPath;
}

function setProjectsRoot(rootPath) {
  projectsRoot = rootPath;
}

function normalizeSearchQuery(value) {
  if (value === undefined) return "";
  if (typeof value !== "string") return null;
  return value.trim().toLowerCase();
}

function toFileEntry(file) {
  const extTypeMap = { ".py":"py", ".html":"html", ".md":"md", ".json":"json",
                       ".js":"js", ".ts":"js", ".txt":"txt", ".css":"txt",
                       ".jpg":"img", ".jpeg":"img", ".png":"img", ".gif":"img" };

  return {
    name: file.name,
    type: extTypeMap[path.extname(file.name).toLowerCase()] || "txt",
    path: path.dirname(file.fullPath),
    date: file.mtime.toISOString().split("T")[0],
    size: formatSize(file.size)
  };
}

function toDiskPayload(info) {
  if (!info || !Number.isFinite(info.free) || !Number.isFinite(info.used)) {
    throw new Error("Informations disque indisponibles");
  }

  const total = info.free + info.used;
  const disk = {
    name: "C:",
    free: formatSize(info.free),
    used: formatSize(info.used),
    total: formatSize(total),
    label: formatSize(info.free) + " libres / " + formatSize(total),
    pctUsed: total > 0 ? Math.round((info.used / total) * 100) : 0
  };

  return Object.assign({ ok: true, disk }, disk);
}

function isProject(dirPath) {
  for (const m of PROJECT_MARKERS) {
    try { if (fs.existsSync(path.join(dirPath, m))) return m; } catch {}
  }
  return null;
}

/* Parcours récursif avec limite de profondeur, ignore AppData/node_modules/. */
function walkDir(dir, depth, maxDepth, results, options = {}) {
  if (depth > maxDepth) return;
  if (options.limit && results.length >= options.limit) return;
  let items;
  try { items = fs.readdirSync(dir); } catch { return; }
  items.sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
  for (const item of items) {
    if (options.limit && results.length >= options.limit) return;
    if (item.startsWith(".") || item === "AppData" || item === "node_modules" ||
        item === "$RECYCLE.BIN" || item === "System Volume Information") continue;
    const full = path.join(dir, item);
    let stat;
    try { stat = fs.statSync(full); } catch { continue; }
    if (stat.isDirectory()) {
      walkDir(full, depth + 1, maxDepth, results, options);
    } else {
      const file = { name: item, fullPath: full, size: stat.size, mtime: stat.mtime };
      if (!options.filter || options.filter(file)) {
        results.push(file);
      }
    }
  }
}

/* ──────────────────────────────────────────────────────────────
   GET /api/scan
   Retourne le nombre d'éléments dans les dossiers principaux
   + comptage .py, .git, projets
────────────────────────────────────────────────────────────── */
app.get("/api/scan", function (req, res) {
  try {
    const queryKeys = Object.keys(req.query || {});
    if (queryKeys.length > 0) {
      return res.status(400).json({ ok: false, error: "Aucun paramètre n'est accepté pour /api/scan" });
    }

    const folderMap = {
      "Documents":       ["Documents"],
      "Images":          ["Pictures", "Images"],
      "Vidéos":          ["Videos", "Vidéos"],
      "Téléchargements": ["Downloads", "Téléchargements"],
      "Bureau":          ["Desktop", "Bureau"],
    };

    const result = {};

    for (const [label, candidates] of Object.entries(folderMap)) {
      let found = false;
      for (const c of candidates) {
        const p = path.join(scanRoot, c);
        try {
          if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
            result[label] = fs.readdirSync(p).length + " éléments";
            found = true; break;
          }
        } catch {}
      }
      if (!found) result[label] = "—";
    }

    /* Comptage .py et .git avec profondeur et volume limités */
    const allFiles = [];
    walkDir(scanRoot, 0, MAX_SCAN_DEPTH, allFiles, { limit: MAX_SCAN_RESULTS });

    const pyCount  = allFiles.filter(f => f.name.toLowerCase().endsWith(".py")).length;
    result["Scripts Python"] = pyCount + " scripts .py";

    /* Dépôts Git et projets (top level uniquement) */
    let gitCount  = 0;
    let projCount = 0;
    try {
      for (const d of fs.readdirSync(scanRoot)) {
        if (d.startsWith(".") || d === "AppData" || d === "node_modules") continue;
        const dp = path.join(scanRoot, d);
        try {
          if (!fs.statSync(dp).isDirectory()) continue;
          if (fs.existsSync(path.join(dp, ".git"))) gitCount++;
          if (isProject(dp)) projCount++;
        } catch {}
      }
    } catch {}

    result["Dépôts GitHub"]   = gitCount  + " dépôts";
    result["Projets"]         = projCount + " projets";
    result["Fichiers récents"] = allFiles.length > 0
      ? Math.min(allFiles.length, 50) + " fichiers"
      : "—";

    /* Espace disque : rempli par /api/disk, placeholder ici */
    result["Espace disque"] = "→ /api/disk";

    const files = allFiles.map(toFileEntry);

    res.json(Object.assign({
      ok: true,
      files,
      count: files.length,
      maxResults: MAX_SCAN_RESULTS,
      maxDepth: MAX_SCAN_DEPTH
    }, result));
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

/* ──────────────────────────────────────────────────────────────
   GET /api/projects
   Détecte les projets (package.json, requirements.txt, .git…)
────────────────────────────────────────────────────────────── */
app.get("/api/projects", function (req, res) {
  try {
    const queryKeys = Object.keys(req.query || {});
    if (queryKeys.length > 0) {
      return res.status(400).json({ ok: false, error: "Aucun paramètre n'est accepté pour /api/projects" });
    }

    const projects = [];
    const rootsToVisit = [{ dir: projectsRoot, depth: 0 }];
    let scannedDirs = 0;

    while (rootsToVisit.length > 0 &&
           scannedDirs < MAX_PROJECT_SCAN_RESULTS &&
           projects.length < MAX_PROJECTS) {
      const current = rootsToVisit.shift();
      let items;
      try { items = fs.readdirSync(current.dir); } catch { continue; }
      items.sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));

      for (const item of items) {
        if (scannedDirs >= MAX_PROJECT_SCAN_RESULTS || projects.length >= MAX_PROJECTS) break;
        if (item.startsWith(".") || item === "AppData" || item === "node_modules") continue;
        const full = path.join(current.dir, item);
        try {
          if (!fs.statSync(full).isDirectory()) continue;
          scannedDirs++;
          const marker = isProject(full);
          if (marker) {
            const stat = fs.statSync(full);
            projects.push({
              name:   item,
              path:   full,
              marker: marker,
              type:   marker.endsWith(".json") ? "node" : marker === ".git" ? "git" : "python",
              mtime:  stat.mtime,
              date:   stat.mtime.toISOString().split("T")[0]
            });
            continue;
          }
          if (current.depth + 1 < MAX_PROJECT_SCAN_DEPTH) {
            rootsToVisit.push({ dir: full, depth: current.depth + 1 });
          }
        } catch {}
      }
    }
    projects.sort((a, b) => new Date(b.mtime) - new Date(a.mtime));
    res.json({
      ok: true,
      count: projects.length,
      projects,
      maxResults: MAX_PROJECTS,
      maxScanResults: MAX_PROJECT_SCAN_RESULTS,
      maxDepth: MAX_PROJECT_SCAN_DEPTH
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

/* ──────────────────────────────────────────────────────────────
   GET /api/files/recent
   Fichiers récents dans C:\Users\Youss avec parcours limité
────────────────────────────────────────────────────────────── */
app.get("/api/files/recent", function (req, res) {
  try {
    const queryKeys = Object.keys(req.query || {});
    if (queryKeys.length > 0) {
      return res.status(400).json({ ok: false, error: "Aucun paramètre n'est accepté pour /api/files/recent" });
    }

    const allFiles = [];
    walkDir(recentFilesRoot, 0, MAX_RECENT_SCAN_DEPTH, allFiles, { limit: MAX_RECENT_SCAN_RESULTS });
    allFiles.sort((a, b) => new Date(b.mtime) - new Date(a.mtime));

    const files = allFiles.slice(0, MAX_RECENT_FILES).map(toFileEntry);

    res.json({
      ok: true,
      count: files.length,
      files,
      maxFiles: MAX_RECENT_FILES,
      maxScanResults: MAX_RECENT_SCAN_RESULTS,
      maxDepth: MAX_RECENT_SCAN_DEPTH
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

/* ──────────────────────────────────────────────────────────────
   POST /api/open-folder
   Ouvre un dossier dans l'explorateur Windows
   Corps : { "path": "C:\\Users\\Youss\\Documents" }
────────────────────────────────────────────────────────────── */
app.post("/api/open-folder", function (req, res) {
  try {
    const body = req.body || {};
    const folderPath = body.path !== undefined ? body.path : body.folder;
    if (typeof folderPath !== "string" || folderPath.trim() === "") {
      return res.status(400).json({ ok: false, error: "Paramètre path ou folder manquant ou invalide" });
    }

    const safeFolderPath = assertSafe(folderPath);

    /* Vérifier que le dossier existe avant d'ouvrir */
    if (openFolderPathInspector !== null) {
      const info = openFolderPathInspector(safeFolderPath);
      if (!info.exists) {
        return res.status(404).json({ ok: false, error: "Dossier introuvable : " + safeFolderPath });
      }
      if (!info.isDirectory) {
        return res.status(400).json({ ok: false, error: "Le chemin n'est pas un dossier : " + safeFolderPath });
      }
    } else {
      if (!fs.existsSync(safeFolderPath)) {
        return res.status(404).json({ ok: false, error: "Dossier introuvable : " + safeFolderPath });
      }
      if (!fs.statSync(safeFolderPath).isDirectory()) {
        return res.status(400).json({ ok: false, error: "Le chemin n'est pas un dossier : " + safeFolderPath });
      }
    }

    openFolder(safeFolderPath, function (err) {
      /* explorer.exe retourne parfois un code non-zéro même si ça marche, on ignore */
      res.json({ ok: true, path: safeFolderPath });
    });
  } catch (e) {
    res.status(e.status || 500).json({ ok: false, error: e.message });
  }
});

/* ──────────────────────────────────────────────────────────────
   GET /api/disk
   Espace disque du lecteur C:
────────────────────────────────────────────────────────────── */
app.get("/api/disk", function (req, res) {
  const queryKeys = Object.keys(req.query || {});
  if (queryKeys.length > 0) {
    return res.status(400).json({ ok: false, error: "Aucun paramètre n'est accepté pour /api/disk" });
  }

  diskInfoProvider(function (err, info) {
    if (err) {
      return res.status(500).json({ ok: false, error: "Informations disque indisponibles" });
    }

    try {
      return res.json(toDiskPayload(info));
    } catch (e) {
      return res.status(500).json({ ok: false, error: e.message });
    }
  });
});

/* ──────────────────────────────────────────────────────────────
   GET /api/search?q=dashboard&type=html
   Recherche les fichiers par nom et/ou extension (depth 4)
────────────────────────────────────────────────────────────── */
app.get("/api/search", function (req, res) {
  try {
    const allowedParams = new Set(["q", "type", "sort"]);
    for (const key of Object.keys(req.query)) {
      if (!allowedParams.has(key)) {
        return res.status(400).json({ ok: false, error: "Paramètre non autorisé : " + key });
      }
    }

    const query = normalizeSearchQuery(req.query.q);
    if (query === null) {
      return res.status(400).json({ ok: false, error: "Paramètre q invalide" });
    }
    if (query.length > MAX_SEARCH_QUERY_LENGTH) {
      return res.status(400).json({ ok: false, error: "Paramètre q trop long" });
    }

    const rawType = normalizeSearchQuery(req.query.type);
    if (rawType === null) {
      return res.status(400).json({ ok: false, error: "Paramètre type invalide" });
    }
    if (rawType && !Object.prototype.hasOwnProperty.call(SEARCH_TYPES, rawType)) {
      return res.status(400).json({ ok: false, error: "Type inconnu : " + rawType });
    }
    if (req.query.q !== undefined && !query) {
      return res.status(400).json({ ok: false, error: "Paramètre q vide" });
    }
    if (!query && !rawType) {
      return res.status(400).json({ ok: false, error: "Paramètre q ou type requis" });
    }
    if (rawType === "all" && !query) {
      return res.status(400).json({ ok: false, error: "Le type all nécessite un paramètre q" });
    }

    const sort = normalizeSearchQuery(req.query.sort);
    if (sort === null) {
      return res.status(400).json({ ok: false, error: "Paramètre sort invalide" });
    }
    if (sort && !SEARCH_SORTS.has(sort)) {
      return res.status(400).json({ ok: false, error: "Tri inconnu : " + sort });
    }

    const searchTypes = rawType ? SEARCH_TYPES[rawType] : SEARCH_TYPES.all;
    const allFiles = [];
    walkDir(searchRoot, 0, 4, allFiles, {
      limit: MAX_SEARCH_RESULTS,
      filter: function (file) {
        const ext = path.extname(file.name).toLowerCase();
        const name = file.name.toLowerCase();
        return searchTypes.includes(ext) && (!query || name.includes(query));
      }
    });

    const extTypeMap = { ".py":"py", ".html":"html", ".md":"md", ".json":"json",
                         ".js":"js", ".ts":"js", ".txt":"txt", ".css":"css" };

    const results = allFiles
      .sort(function (a, b) {
        if (sort === "name") return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
        if (sort === "path") return a.fullPath.localeCompare(b.fullPath, "fr", { sensitivity: "base" });
        return new Date(b.mtime) - new Date(a.mtime);
      })
      .map(f => ({
        name: f.name,
        type: extTypeMap[path.extname(f.name).toLowerCase()] || "txt",
        path: path.dirname(f.fullPath),
        date: f.mtime.toISOString().split("T")[0],
        size: formatSize(f.size)
      }));

    res.json({
      ok: true,
      results,
      count: results.length,
      type: rawType || "all",
      files: results
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

/* ──────────────────────────────────────────────────────────────
   GET /api/health
   Ping simple pour vérifier que le backend est actif
────────────────────────────────────────────────────────────── */
app.get("/api/health", function (_req, res) {
  res.json({ ok: true, root: ROOT, ts: new Date().toISOString() });
});

/* ──────────────────────────────────────────────────────────────
   Démarrage
────────────────────────────────────────────────────────────── */
function startServer(port = PORT, host = "127.0.0.1") {
  return app.listen(port, host, function () {
    console.log("\n  ✅  Backend Assistant_youss démarré");
    console.log("  🌐  Dashboard : http://localhost:" + port + "/dashboard.html");
    console.log("  📂  Répertoire : " + ROOT);
    console.log("  🔒  Accès restreint à C:\\Users\\Youss");
    console.log("\n  Endpoints disponibles :");
    console.log("    GET  /api/health");
    console.log("    GET  /api/scan");
    console.log("    GET  /api/projects");
    console.log("    GET  /api/files/recent");
    console.log("    POST /api/open-folder   { path: '...' }");
    console.log("    GET  /api/disk");
    console.log("    GET  /api/search?type=py|html|md|json|js|txt\n");
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  app,
  assertSafe,
  setDiskInfoProvider,
  setOpenFolderHandler,
  setOpenFolderPathInspector,
  setProjectsRoot,
  setRecentFilesRoot,
  setScanRoot,
  setSearchRoot,
  startServer,
  ROOT,
  PORT,
  MAX_PROJECTS,
  MAX_PROJECT_SCAN_RESULTS,
  MAX_PROJECT_SCAN_DEPTH,
  MAX_SCAN_RESULTS,
  MAX_SCAN_DEPTH,
  MAX_RECENT_FILES,
  MAX_RECENT_SCAN_RESULTS,
  MAX_RECENT_SCAN_DEPTH,
  MAX_SEARCH_RESULTS,
  MAX_SEARCH_QUERY_LENGTH
};
