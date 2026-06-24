"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const {
  app,
  assertSafe,
  setDiskInfoProvider,
  setOpenFolderHandler,
  setOpenFolderPathInspector,
  setProjectsRoot,
  setRecentFilesRoot,
  setScanRoot,
  setSearchRoot,
  ROOT,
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
} = require("../server");

let server;
let baseUrl;
let openedPaths = [];
let searchRoot;
let diskProviderCalls = 0;

setDiskInfoProvider(function (callback) {
  diskProviderCalls++;
  callback(null, { free: 1000, used: 3000 });
});

setOpenFolderHandler(function (folderPath, callback) {
  openedPaths.push(folderPath);
  callback(null);
});

test.before(async function () {
  searchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "savoir-ia-search-"));
  fs.writeFileSync(path.join(searchRoot, "dashboard.html"), "<html></html>");
  fs.writeFileSync(path.join(searchRoot, "dashboard.js"), "console.log('dashboard');");
  fs.writeFileSync(path.join(searchRoot, "notes.txt"), "notes");
  fs.writeFileSync(path.join(searchRoot, "styles.css"), "body {}");
  fs.mkdirSync(path.join(searchRoot, "nested"));
  fs.writeFileSync(path.join(searchRoot, "nested", "dashboard.md"), "# dashboard");
  setProjectsRoot(searchRoot);
  setRecentFilesRoot(searchRoot);
  setSearchRoot(searchRoot);
  setScanRoot(searchRoot);

  await new Promise(function (resolve) {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", function () {
      const address = server.address();
      baseUrl = "http://127.0.0.1:" + address.port;
      resolve();
    });
  });
});

test.after(async function () {
  await new Promise(function (resolve, reject) {
    server.close(function (err) {
      if (err) reject(err);
      else resolve();
    });
  });

  setProjectsRoot(ROOT);
  setRecentFilesRoot(ROOT);
  setSearchRoot(ROOT);
  setScanRoot(ROOT);
  setOpenFolderPathInspector(null);
  fs.rmSync(searchRoot, { recursive: true, force: true });
});

async function getJson(route) {
  const response = await fetch(baseUrl + route);
  const text = await response.text();
  let body = null;

  if (text) {
    body = JSON.parse(text);
  }

  return { response, body };
}

async function postJson(route, body) {
  const options = { method: "POST", headers: { "Content-Type": "application/json" } };

  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(baseUrl + route, options);
  const text = await response.text();
  let parsedBody = null;

  if (text) {
    parsedBody = JSON.parse(text);
  }

  return { response, body: parsedBody };
}

function createTempSearchRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "savoir-ia-search-case-"));
}

function createTempScanRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "savoir-ia-scan-case-"));
}

function createTempRecentRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "savoir-ia-recent-case-"));
}

function createTempProjectsRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "savoir-ia-projects-case-"));
}

function writeFileWithMtime(filePath, content, mtime) {
  fs.writeFileSync(filePath, content);
  fs.utimesSync(filePath, mtime, mtime);
}

test("GET /api/health returns a valid health payload", async function () {
  const { response, body } = await getJson("/api/health");

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.root, ROOT);
  assert.match(body.ts, /^\d{4}-\d{2}-\d{2}T/);
});

test("dashboard.html exposes the api-error diagnostic mode", function () {
  const dashboardHtml = fs.readFileSync(path.join(__dirname, "..", "dashboard.html"), "utf8");

  assert.match(dashboardHtml, /URLSearchParams\(window\.location\.search\)/);
  assert.match(dashboardHtml, /diagnosticMode === "api-error"/);
  assert.match(dashboardHtml, /Erreur API de diagnostic/);
});

test("dashboard.html exposes the system status section", function () {
  const dashboardHtml = fs.readFileSync(path.join(__dirname, "..", "dashboard.html"), "utf8");

  assert.match(dashboardHtml, /État système/);
  assert.match(dashboardHtml, /id="system-health"/);
  assert.match(dashboardHtml, /id="system-root"/);
  assert.match(dashboardHtml, /id="system-disk-label"/);
  assert.match(dashboardHtml, /id="system-scan-summary"/);
});

test("main API endpoints respond without crashing", { timeout: 20000 }, async function () {
  const routes = [
    "/api/scan",
    "/api/projects",
    "/api/search?type=js"
  ];

  for (const route of routes) {
    const { response, body } = await getJson(route);

    assert.ok(response.status < 500, route + " returned " + response.status);
    assert.equal(typeof body, "object");
    assert.notEqual(body, null);
  }
});

test("GET /api/scan returns standardized payload from temp root", async function () {
  const tempRoot = createTempScanRoot();
  try {
    fs.mkdirSync(path.join(tempRoot, "Documents"));
    fs.writeFileSync(path.join(tempRoot, "Documents", "doc.txt"), "doc");
    fs.writeFileSync(path.join(tempRoot, "script.py"), "print('ok')");
    setScanRoot(tempRoot);

    const { response, body } = await getJson("/api/scan");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.files));
    assert.equal(typeof body.count, "number");
    assert.equal(body.count, body.files.length);
    assert.equal(body.maxResults, MAX_SCAN_RESULTS);
    assert.equal(body.maxDepth, MAX_SCAN_DEPTH);
    assert.equal(body.Documents, "1 éléments");
  } finally {
    setScanRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/scan does not exceed MAX_SCAN_RESULTS", async function () {
  const tempRoot = createTempScanRoot();
  try {
    for (let i = 0; i < MAX_SCAN_RESULTS + 10; i++) {
      fs.writeFileSync(path.join(tempRoot, "scan-" + i + ".txt"), "x");
    }
    setScanRoot(tempRoot);

    const { response, body } = await getJson("/api/scan");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.files));
    assert.equal(body.files.length, MAX_SCAN_RESULTS);
    assert.equal(body.count, MAX_SCAN_RESULTS);
  } finally {
    setScanRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/scan stops before scanning later folders after limit", async function () {
  const tempRoot = createTempScanRoot();
  const limitDir = path.join(tempRoot, "000_limit");
  const laterDir = path.join(tempRoot, "zzz_after_limit");
  try {
    fs.mkdirSync(limitDir);
    fs.mkdirSync(laterDir);
    for (let i = 0; i < MAX_SCAN_RESULTS; i++) {
      fs.writeFileSync(path.join(limitDir, "early-" + i + ".txt"), "early");
    }
    fs.writeFileSync(path.join(laterDir, "sentinel-after-limit.txt"), "late");
    setScanRoot(tempRoot);

    const { response, body } = await getJson("/api/scan");
    const names = body.files.map(function (item) { return item.name; });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.files.length, MAX_SCAN_RESULTS);
    assert.equal(names.includes("sentinel-after-limit.txt"), false);
  } finally {
    setScanRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/scan rejects query parameters", async function () {
  const { response, body } = await getJson("/api/scan?limit=999999");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /aucun paramètre/i);
});

test("GET /api/files/recent returns standardized payload from temp root", async function () {
  const tempRoot = createTempRecentRoot();
  try {
    writeFileWithMtime(path.join(tempRoot, "old.txt"), "old", new Date("2020-01-01T00:00:00Z"));
    writeFileWithMtime(path.join(tempRoot, "new.txt"), "new", new Date("2025-01-01T00:00:00Z"));
    setRecentFilesRoot(tempRoot);

    const { response, body } = await getJson("/api/files/recent");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.files));
    assert.equal(typeof body.count, "number");
    assert.equal(body.count, body.files.length);
    assert.equal(body.maxFiles, MAX_RECENT_FILES);
    assert.equal(body.maxScanResults, MAX_RECENT_SCAN_RESULTS);
    assert.equal(body.maxDepth, MAX_RECENT_SCAN_DEPTH);
    assert.deepEqual(
      body.files.map(function (item) { return item.name; }),
      ["new.txt", "old.txt"]
    );
  } finally {
    setRecentFilesRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/files/recent does not exceed MAX_RECENT_FILES", async function () {
  const tempRoot = createTempRecentRoot();
  try {
    for (let i = 0; i < MAX_RECENT_FILES + 10; i++) {
      writeFileWithMtime(
        path.join(tempRoot, "recent-" + i + ".txt"),
        "x",
        new Date(Date.UTC(2025, 0, 1, 0, 0, i))
      );
    }
    setRecentFilesRoot(tempRoot);

    const { response, body } = await getJson("/api/files/recent");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.files));
    assert.equal(body.files.length, MAX_RECENT_FILES);
    assert.equal(body.count, MAX_RECENT_FILES);
  } finally {
    setRecentFilesRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/files/recent stops before scanning later folders after scan limit", async function () {
  const tempRoot = createTempRecentRoot();
  const limitDir = path.join(tempRoot, "000_limit");
  const laterDir = path.join(tempRoot, "zzz_after_limit");
  try {
    fs.mkdirSync(limitDir);
    fs.mkdirSync(laterDir);
    for (let i = 0; i < MAX_RECENT_SCAN_RESULTS; i++) {
      writeFileWithMtime(
        path.join(limitDir, "early-" + i + ".txt"),
        "early",
        new Date("2020-01-01T00:00:00Z")
      );
    }
    writeFileWithMtime(
      path.join(laterDir, "sentinel-after-limit.txt"),
      "late",
      new Date("2030-01-01T00:00:00Z")
    );
    setRecentFilesRoot(tempRoot);

    const { response, body } = await getJson("/api/files/recent");
    const names = body.files.map(function (item) { return item.name; });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.files.length, MAX_RECENT_FILES);
    assert.equal(names.includes("sentinel-after-limit.txt"), false);
  } finally {
    setRecentFilesRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/files/recent rejects query parameters", async function () {
  const { response, body } = await getJson("/api/files/recent?limit=999999");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /aucun paramètre/i);
});

test("GET /api/projects returns standardized payload from temp root", async function () {
  const tempRoot = createTempProjectsRoot();
  try {
    const nodeProject = path.join(tempRoot, "node-app");
    const pyProject = path.join(tempRoot, "python-app");
    fs.mkdirSync(nodeProject);
    fs.mkdirSync(pyProject);
    fs.writeFileSync(path.join(nodeProject, "package.json"), "{}");
    fs.writeFileSync(path.join(pyProject, "requirements.txt"), "");
    setProjectsRoot(tempRoot);

    const { response, body } = await getJson("/api/projects");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.projects));
    assert.equal(typeof body.count, "number");
    assert.equal(body.count, body.projects.length);
    assert.equal(body.maxResults, MAX_PROJECTS);
    assert.equal(body.maxScanResults, MAX_PROJECT_SCAN_RESULTS);
    assert.equal(body.maxDepth, MAX_PROJECT_SCAN_DEPTH);
    assert.deepEqual(
      body.projects.map(function (project) { return project.name; }).sort(),
      ["node-app", "python-app"]
    );
  } finally {
    setProjectsRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/projects does not exceed MAX_PROJECTS", async function () {
  const tempRoot = createTempProjectsRoot();
  try {
    for (let i = 0; i < MAX_PROJECTS + 10; i++) {
      const projectDir = path.join(tempRoot, "project-" + i);
      fs.mkdirSync(projectDir);
      fs.writeFileSync(path.join(projectDir, "package.json"), "{}");
    }
    setProjectsRoot(tempRoot);

    const { response, body } = await getJson("/api/projects");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.projects));
    assert.equal(body.projects.length, MAX_PROJECTS);
    assert.equal(body.count, MAX_PROJECTS);
  } finally {
    setProjectsRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/projects stops before scanning later folders after project limit", async function () {
  const tempRoot = createTempProjectsRoot();
  try {
    for (let i = 0; i < MAX_PROJECTS; i++) {
      const projectDir = path.join(tempRoot, "early-project-" + String(i).padStart(3, "0"));
      fs.mkdirSync(projectDir);
      fs.writeFileSync(path.join(projectDir, "package.json"), "{}");
    }
    const sentinelDir = path.join(tempRoot, "zzz-after-limit");
    fs.mkdirSync(sentinelDir);
    fs.writeFileSync(path.join(sentinelDir, "package.json"), "{}");
    setProjectsRoot(tempRoot);

    const { response, body } = await getJson("/api/projects");
    const names = body.projects.map(function (project) { return project.name; });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.projects.length, MAX_PROJECTS);
    assert.equal(names.includes("zzz-after-limit"), false);
  } finally {
    setProjectsRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/projects rejects query parameters", async function () {
  const { response, body } = await getJson("/api/projects?limit=999999");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /aucun paramètre/i);
});

test("GET /api/disk returns standardized payload from mocked provider", async function () {
  diskProviderCalls = 0;
  setDiskInfoProvider(function (callback) {
    diskProviderCalls++;
    callback(null, { free: 1024, used: 3072 });
  });

  const { response, body } = await getJson("/api/disk");

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(typeof body.disk, "object");
  assert.equal(body.disk.name, "C:");
  assert.equal(body.free, "1.0 Ko");
  assert.equal(body.used, "3.0 Ko");
  assert.equal(body.total, "4.0 Ko");
  assert.equal(body.label, "1.0 Ko libres / 4.0 Ko");
  assert.equal(body.pctUsed, 75);
  assert.equal(diskProviderCalls, 1);
});

test("GET /api/disk keeps dashboard-compatible fields", async function () {
  setDiskInfoProvider(function (callback) {
    callback(null, { free: 2048, used: 2048 });
  });

  const { response, body } = await getJson("/api/disk");

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.label, body.disk.label);
  assert.equal(body.free, body.disk.free);
  assert.equal(body.used, body.disk.used);
  assert.equal(body.total, body.disk.total);
  assert.equal(body.pctUsed, body.disk.pctUsed);
});

test("GET /api/disk rejects query parameters without calling provider", async function () {
  diskProviderCalls = 0;
  setDiskInfoProvider(function (callback) {
    diskProviderCalls++;
    callback(null, { free: 1, used: 1 });
  });

  const { response, body } = await getJson("/api/disk?limit=999999");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /aucun paramètre/i);
  assert.equal(diskProviderCalls, 0);
});

test("GET /api/disk returns clean error when provider fails", async function () {
  setDiskInfoProvider(function (callback) {
    callback(new Error("command failed"));
  });

  const { response, body } = await getJson("/api/disk");

  assert.equal(response.status, 500);
  assert.equal(body.ok, false);
  assert.match(body.error, /disque indisponibles/i);
});

test("GET /api/disk returns clean error for empty provider response", async function () {
  setDiskInfoProvider(function (callback) {
    callback(null, null);
  });

  const { response, body } = await getJson("/api/disk");

  assert.equal(response.status, 500);
  assert.equal(body.ok, false);
  assert.match(body.error, /disque indisponibles/i);
});

test("GET /api/disk returns clean error for unexpected provider format", async function () {
  setDiskInfoProvider(function (callback) {
    callback(null, { free: "bad", used: 100 });
  });

  const { response, body } = await getJson("/api/disk");

  assert.equal(response.status, 500);
  assert.equal(body.ok, false);
  assert.match(body.error, /disque indisponibles/i);
});

test("assertSafe allows paths inside C:\\Users\\Youss", function () {
  assert.equal(assertSafe(ROOT), ROOT);
  assert.equal(assertSafe("Documents"), path.join(ROOT, "Documents"));
});

test("assertSafe rejects paths outside C:\\Users\\Youss", function () {
  assert.throws(
    function () { assertSafe("C:\\Windows"); },
    function (err) { return err.status === 403; }
  );

  assert.throws(
    function () { assertSafe("..\\Windows"); },
    function (err) { return err.status === 403; }
  );
});

test("POST /api/open-folder rejects missing body", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /folder/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects empty folder path", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", { folder: "" });

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /path ou folder/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects empty path and folder", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", { path: "", folder: "" });

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /path ou folder/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects C:\\Windows", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", { folder: "C:\\Windows" });

  assert.equal(response.status, 403);
  assert.equal(body.ok, false);
  assert.match(body.error, /hors de C:\\Users\\Youss/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects C:\\Windows from path", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", { path: "C:\\Windows" });

  assert.equal(response.status, 403);
  assert.equal(body.ok, false);
  assert.match(body.error, /hors de C:\\Users\\Youss/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects traversal outside root", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", { folder: "..\\Windows" });

  assert.equal(response.status, 403);
  assert.equal(body.ok, false);
  assert.match(body.error, /hors de C:\\Users\\Youss/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder rejects missing folder under root", async function () {
  openedPaths = [];
  const missingFolder = path.join(ROOT, "__savoir_ia_missing_test_folder__");

  const { response, body } = await postJson("/api/open-folder", { folder: missingFolder });

  assert.equal(response.status, 404);
  assert.equal(body.ok, false);
  assert.match(body.error, /introuvable/i);
  assert.deepEqual(openedPaths, []);
});

test("POST /api/open-folder accepts valid folder alias under root without opening explorer", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: true, isDirectory: true }; });
  try {
    const { response, body } = await postJson("/api/open-folder", { folder: ROOT });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.path, ROOT);
    assert.deepEqual(openedPaths, [ROOT]);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder accepts valid path under root without opening explorer", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: true, isDirectory: true }; });
  try {
    const { response, body } = await postJson("/api/open-folder", { path: ROOT });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.path, ROOT);
    assert.deepEqual(openedPaths, [ROOT]);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder prioritizes path over folder", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: true, isDirectory: true }; });
  try {
    const { response, body } = await postJson("/api/open-folder", {
      path: ROOT,
      folder: "C:\\Windows"
    });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.path, ROOT);
    assert.deepEqual(openedPaths, [ROOT]);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder simulated non-existent folder returns 404", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: false, isDirectory: false }; });
  try {
    const { response, body } = await postJson("/api/open-folder", { folder: ROOT });

    assert.equal(response.status, 404);
    assert.equal(body.ok, false);
    assert.match(body.error, /introuvable/i);
    assert.deepEqual(openedPaths, []);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder simulated path exists but is not a directory returns 400", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: true, isDirectory: false }; });
  try {
    const { response, body } = await postJson("/api/open-folder", { folder: ROOT });

    assert.equal(response.status, 400);
    assert.equal(body.ok, false);
    assert.match(body.error, /pas un dossier/i);
    assert.deepEqual(openedPaths, []);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder C:\\Windows returns 403 even when inspector simulates valid", async function () {
  openedPaths = [];
  setOpenFolderPathInspector(function () { return { exists: true, isDirectory: true }; });
  try {
    const { response, body } = await postJson("/api/open-folder", { path: "C:\\Windows" });

    assert.equal(response.status, 403);
    assert.equal(body.ok, false);
    assert.match(body.error, /hors de C:\\Users\\Youss/i);
    assert.deepEqual(openedPaths, []);
  } finally {
    setOpenFolderPathInspector(null);
  }
});

test("POST /api/open-folder rejects forbidden path even when folder is valid", async function () {
  openedPaths = [];

  const { response, body } = await postJson("/api/open-folder", {
    path: "C:\\Windows",
    folder: ROOT
  });

  assert.equal(response.status, 403);
  assert.equal(body.ok, false);
  assert.match(body.error, /hors de C:\\Users\\Youss/i);
  assert.deepEqual(openedPaths, []);
});

test("GET /api/search rejects missing params", async function () {
  const { response, body } = await getJson("/api/search");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /q ou type requis/i);
});

test("GET /api/search rejects empty q", async function () {
  const { response, body } = await getJson("/api/search?q=");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /q vide/i);
});

test("GET /api/search rejects invalid type", async function () {
  const { response, body } = await getJson("/api/search?type=invalid");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /type inconnu/i);
});

test("GET /api/search returns js results", async function () {
  const { response, body } = await getJson("/api/search?type=js");

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.results));
  assert.ok(body.results.some(function (item) {
    return item.name === "dashboard.js" && item.type === "js";
  }));
});

test("GET /api/search filters by q and type", async function () {
  const { response, body } = await getJson("/api/search?q=dashboard&type=html");

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.deepEqual(
    body.results.map(function (item) { return item.name; }),
    ["dashboard.html"]
  );
});

test("GET /api/search rejects too long q", async function () {
  const tooLong = "a".repeat(MAX_SEARCH_QUERY_LENGTH + 1);
  const { response, body } = await getJson("/api/search?q=" + tooLong + "&type=html");

  assert.equal(response.status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /trop long/i);
});

test("GET /api/search returns at most MAX_SEARCH_RESULTS", async function () {
  const tempRoot = createTempSearchRoot();
  try {
    for (let i = 0; i < MAX_SEARCH_RESULTS + 10; i++) {
      fs.writeFileSync(path.join(tempRoot, "result-" + i + ".js"), "console.log('x');");
    }
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?type=js");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.results));
    assert.equal(body.results.length, MAX_SEARCH_RESULTS);
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/search stops before scanning later folders after limit", async function () {
  const tempRoot = createTempSearchRoot();
  const limitDir = path.join(tempRoot, "000_limit");
  const laterDir = path.join(tempRoot, "zzz_after_limit");
  const oldTime = new Date("2020-01-01T00:00:00Z");
  const newTime = new Date("2030-01-01T00:00:00Z");

  try {
    fs.mkdirSync(limitDir);
    fs.mkdirSync(laterDir);
    for (let i = 0; i < MAX_SEARCH_RESULTS; i++) {
      writeFileWithMtime(path.join(limitDir, "early-" + i + ".js"), "console.log('early');", oldTime);
    }
    writeFileWithMtime(path.join(laterDir, "sentinel-after-limit.js"), "console.log('late');", newTime);
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?type=js");
    const names = body.results.map(function (item) { return item.name; });

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.results.length, MAX_SEARCH_RESULTS);
    assert.equal(names.includes("sentinel-after-limit.js"), false);
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/search returns normal results below limit", async function () {
  const tempRoot = createTempSearchRoot();
  try {
    fs.writeFileSync(path.join(tempRoot, "one.md"), "# one");
    fs.writeFileSync(path.join(tempRoot, "two.md"), "# two");
    fs.writeFileSync(path.join(tempRoot, "skip.js"), "console.log('skip');");
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?type=md");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.results));
    assert.equal(body.results.length, 2);
    assert.deepEqual(
      body.results.map(function (item) { return item.type; }).sort(),
      ["md", "md"]
    );
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/search sorts results by name", async function () {
  const tempRoot = createTempSearchRoot();
  try {
    fs.writeFileSync(path.join(tempRoot, "test-zeta.js"), "console.log('z');");
    fs.writeFileSync(path.join(tempRoot, "test-alpha.js"), "console.log('a');");
    fs.writeFileSync(path.join(tempRoot, "test-middle.js"), "console.log('m');");
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?q=test&type=js&sort=name");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.results));
    assert.deepEqual(
      body.results.map(function (item) { return item.name; }),
      ["test-alpha.js", "test-middle.js", "test-zeta.js"]
    );
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/search sorts results by path", async function () {
  const tempRoot = createTempSearchRoot();
  const aDir = path.join(tempRoot, "a-folder");
  const bDir = path.join(tempRoot, "b-folder");
  try {
    fs.mkdirSync(bDir);
    fs.mkdirSync(aDir);
    fs.writeFileSync(path.join(bDir, "test-file.js"), "console.log('b');");
    fs.writeFileSync(path.join(aDir, "test-file.js"), "console.log('a');");
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?q=test&type=js&sort=path");

    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.ok(Array.isArray(body.results));
    assert.deepEqual(
      body.results.map(function (item) { return item.path; }),
      [aDir, bDir]
    );
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("GET /api/search rejects invalid sort", async function () {
  const tempRoot = createTempSearchRoot();
  try {
    fs.writeFileSync(path.join(tempRoot, "test-file.js"), "console.log('x');");
    setSearchRoot(tempRoot);

    const { response, body } = await getJson("/api/search?q=test&type=js&sort=invalid");

    assert.equal(response.status, 400);
    assert.equal(body.ok, false);
    assert.match(body.error, /tri inconnu/i);
  } finally {
    setSearchRoot(searchRoot);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
