// Paidscripts Posts - Electron main process (a copy of Funscript Topics that also posts to Paidscripts.fun and other sites)
// -----------------------------------------------------------------------------
// POSTING_LOCKED: posting was unlocked on 2026-10-07 at Andrew's request.
// With it on, the "Post" button only writes a local dry-run file. With it off,
// posting (src/main/posting.js) creates EroScripts topics with your login,
// uploads to Mega, and opens Patreon's editor for you to publish by hand
// (Patreon has no API for making posts). Every post still needs you to type
// FREE / PAID / EDIT to confirm. Set this back to true to lock it again.
// -----------------------------------------------------------------------------
const POSTING_LOCKED = false;

const { app, BrowserWindow, ipcMain, dialog, shell, protocol, session, clipboard, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const { spawn } = require('child_process');
const { Readable } = require('stream');

const APP_TITLE = 'Paidscripts Posts';
const APP_ICON = path.join(__dirname, '..', 'renderer', 'assets', process.platform === 'win32' ? 'paidscripts-posts.ico' : 'paidscripts-posts.png');
const VIDEO_RE = /\.(mp4|webm|mkv|mov|m4v|avi|wmv|funscript)$/i;
// video files passed on the command line (right-click "Create Eroscript/Patreon post")
const filesFromArgv = (argv) => argv.slice(1).filter((a) => VIDEO_RE.test(a) && fs.existsSync(a)).map((a) => path.resolve(a));
let launchFiles = filesFromArgv(process.argv);
// right-click "Check for an EroScripts post": --check <video> opens the small check window instead
// (a second launch's argv can come back reordered, so the video is the first video path anywhere in it)
const checkFromArgv = (argv) => {
  const eq = argv.find((a) => /^--check=/i.test(a));
  const f = eq ? eq.slice(8).replace(/^"|"$/g, '') : (argv.some((a) => String(a).toLowerCase() === '--check') ? filesFromArgv(argv)[0] : null);
  return f && fs.existsSync(f) ? path.resolve(f) : null;
};
const launchCheck = checkFromArgv(process.argv);
if (launchCheck) launchFiles = [];
// Right-click "Create Batch Collection". With many files selected, Windows hands a right-click command only
// the file you clicked (a command line has one %1), so the rest of the selection is read from the Explorer
// window it came from (Shell.Application: the window whose selection has that file). Copies of the app
// started a moment apart are gathered too, then everything goes to the window together (batch:files).
// Right-clicking a folder (or the empty space in one) uses every video and funscript in it (--batch-dir).
const batchFromArgv = (argv) => (argv.some((a) => String(a).toLowerCase() === '--batch') ? filesFromArgv(argv) : null);
const batchDirFromArgv = (argv) => {
  if (!argv.some((a) => String(a).toLowerCase() === '--batch-dir')) return null;
  for (const a of argv.slice(1)) {
    // "N:\" comes through as N:" (the backslash eats the quote)
    const p = String(a).replace(/"$/, '\\');
    try { if (!/^--/.test(p) && fs.statSync(p).isDirectory() && path.resolve(p) !== path.resolve(__dirname, '..', '..')) return path.resolve(p); } catch { /* not a folder */ }
  }
  return null;
};
const filesInDir = (dir) => { try { return fs.readdirSync(dir).filter((n) => VIDEO_RE.test(n)).map((n) => path.join(dir, n)).filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }); } catch { return []; } };
// -> the paths selected in the Explorer window whose selection has `file`, or null (not Windows, the Desktop, no answer)
function explorerSelection(file) {
  if (process.platform !== 'win32' || !file) return Promise.resolve(null);
  const script = "$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $f=$env:AIR_BATCH_FILE; $out=@(); "
    + 'foreach ($w in (New-Object -ComObject Shell.Application).Windows()) { try { $s=@($w.Document.SelectedItems() | ForEach-Object { $_.Path }); if ($s -contains $f) { $out=$s; break } } catch {} }; '
    + 'ConvertTo-Json -Compress -InputObject @($out)';
  return new Promise((resolve) => {
    let out = '', done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    try {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, AIR_BATCH_FILE: file }, windowsHide: true });
      p.stdout.on('data', (d) => { out += d; });
      p.on('error', () => finish(null));
      p.on('close', () => {
        try { const j = JSON.parse(out.trim() || '[]'); const l = (Array.isArray(j) ? j : [j]).filter((x) => typeof x === 'string'); finish(l.length ? l : null); } catch { finish(null); }
      });
      setTimeout(() => { try { p.kill(); } catch { /* done */ } finish(null); }, 12000);
    } catch { finish(null); }
  });
}
let batchPending = [], batchTimer = null, batchReady = false, batchLooks = [], batchFlushing = false;
let batchInfo = { selection: false, folder: false, clicked: [] };
function addPending(files) { for (const f of files || []) if (!batchPending.some((x) => x.toLowerCase() === f.toLowerCase())) batchPending.push(f); }
function queueBatch(files, o = {}) {
  addPending(files);
  if (o.folder) batchInfo.folder = true;
  // the rest of what's selected in Explorer (read right away, while it's still selected)
  else if ((files || []).length && batchLooks.length < 4) { batchInfo.clicked.push(files[0]); batchLooks.push(explorerSelection(files[0])); }
  clearTimeout(batchTimer);
  batchTimer = setTimeout(flushBatch, 2500);
}
async function flushBatch() {
  batchTimer = null;
  if (!batchReady || !mainWin || mainWin.isDestroyed() || !batchPending.length || batchFlushing) return;
  batchFlushing = true;
  try {
    const looks = batchLooks;
    batchLooks = [];
    for (const sel of await Promise.all(looks)) {
      if (!sel) continue;
      batchInfo.selection = true;
      addPending(sel.filter((p) => VIDEO_RE.test(p)).filter((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }).map((p) => path.resolve(p)));
    }
    if (batchTimer) return; // more came meanwhile: they go with these
    const files = batchPending, info = batchInfo;
    batchPending = [];
    batchInfo = { selection: false, folder: false, clicked: [] };
    mainWin.webContents.send('batch:files', files, info);
  } finally { batchFlushing = false; }
}
const launchBatchDir = batchDirFromArgv(process.argv);
const launchBatch = launchBatchDir ? filesInDir(launchBatchDir) : batchFromArgv(process.argv);
if (launchBatch) { launchFiles = []; queueBatch(launchBatch, { folder: !!launchBatchDir }); }
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// Session partitions. Logins persist between launches.
const PARTITIONS = {
  sources: 'persist:sources',       // Sankaku / Rule34 / Hanime1 etc. (scraping)
  eroscripts: 'persist:eroscripts', // EroScripts login (future posting)
  patreon: 'persist:patreon'        // Patreon login (future posting)
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'airmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true } },
  // read-only streaming of a source site's video or picture (other versions of a post)
  { scheme: 'airremote', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true } }
]);

let mainWin = null;

// ---------------------------------------------------------------------------
// Local media protocol with HTTP Range support so <video> can seek and canvas
// reads stay untainted (CORS header on every response).
// URL shape: airmedia://f/<encodeURIComponent(absolutePath)>
// ---------------------------------------------------------------------------
const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
  '.gif': 'image/gif', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.funscript': 'application/json', '.json': 'application/json'
};

function registerMediaProtocol() {
  protocol.handle('airmedia', async (request) => {
    try {
      const u = new URL(request.url);
      const filePath = decodeURIComponent(u.pathname.replace(/^\//, ''));
      const stat = await fsp.stat(filePath);
      const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' };
      const range = request.headers.get('range');
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        let start = m && m[1] ? parseInt(m[1], 10) : 0;
        let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
        if (m && !m[1] && m[2]) { start = stat.size - parseInt(m[2], 10); end = stat.size - 1; }
        end = Math.min(end, stat.size - 1);
        if (start > end || start >= stat.size) {
          return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${stat.size}` } });
        }
        const stream = fs.createReadStream(filePath, { start, end });
        return new Response(Readable.toWeb(stream), {
          status: 206,
          headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': String(end - start + 1) }
        });
      }
      return new Response(Readable.toWeb(fs.createReadStream(filePath)), { status: 200, headers: { ...base, 'Content-Length': String(stat.size) } });
    } catch (err) {
      return new Response('Not found: ' + err.message, { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
  });
}

// airremote://v/<encoded https URL>?ref=<encoded page URL>
// Streams a video (or picture) from a source site with the source-site logins
// and the post as the referrer, passing through Range requests so the player
// can seek. GET only, media types only; nothing is saved to disk.
function registerRemoteProtocol() {
  protocol.handle('airremote', async (request) => {
    const cors = { 'Access-Control-Allow-Origin': '*' };
    try {
      if (request.method !== 'GET') return new Response('Not allowed', { status: 405, headers: cors });
      const u = new URL(request.url);
      const target = decodeURIComponent(u.pathname.replace(/^\//, ''));
      if (!/^https?:\/\//i.test(target)) return new Response('Not allowed', { status: 403, headers: cors });
      const ref = u.searchParams.get('ref') || '';
      // ?ses=eroscripts: a picture uploaded to EroScripts (Edit tab preview), read with your EroScripts login
      const useEs = u.searchParams.get('ses') === 'eroscripts';
      if (useEs && !/^https:\/\/discuss\.eroscripts\.com\//i.test(target)) return new Response('Not allowed', { status: 403, headers: cors });
      const headers = {};
      const range = request.headers.get('range');
      if (range) headers.Range = range;
      const init = { method: 'GET', headers };
      if (/^https?:\/\//i.test(ref)) { init.referrer = ref; headers.Referer = ref; }
      const ses = session.fromPartition(useEs ? PARTITIONS.eroscripts : PARTITIONS.sources);
      const get = async () => {
        try { return await ses.fetch(target, init); } catch { delete init.referrer; delete headers.Referer; return ses.fetch(target, init); }
      };
      let r = await get();
      // refused or busy (a video server can turn away a burst of requests): once more after a moment
      if ([403, 429, 503].includes(r.status)) { await new Promise((res) => setTimeout(res, 1500)); r = await get(); }
      const type = (r.headers.get('content-type') || '').split(';')[0].trim();
      if (r.ok && !/^(video|image)\//.test(type) && !/octet-stream$/.test(type)) return new Response('Not media', { status: 415, headers: { ...cors, 'X-Air-Status': `${r.status} ${type || 'no type'}` } });
      const out = { ...cors, 'Content-Type': /^(video|image)\//.test(type) ? type : 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Air-Status': String(r.status) };
      for (const h of ['content-length', 'content-range']) { const v = r.headers.get(h); if (v) out[h] = v; }
      return new Response(r.body, { status: r.status, headers: out });
    } catch (err) {
      return new Response('Failed: ' + err.message, { status: 502, headers: cors });
    }
  });
}

function createMainWindow(opts = {}) {
  mainWin = new BrowserWindow({
    show: opts.show !== false, // hidden when it was started only for a quick check (it does the check's work)
    width: 1720,
    height: 1000,
    minWidth: 1200,
    minHeight: 700,
    title: APP_TITLE,
    icon: APP_ICON,
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWin.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  // Closing the main window quits the app, including the hidden EroScripts
  // window and the Patreon window (before, the hidden one kept the app running
  // with no window, and the next right-click "open" hit the closed window).
  mainWin.on('closed', () => { mainWin = null; app.quit(); });
  // Links inside previews open in the real browser, never inside the app.
  mainWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  mainWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); } });
}

// Logins and settings live here, outside the app folder, under a fixed name,
// so updating, renaming or moving the app never loses them.
// (its own folder, so Funscript Topics and this tool never share or overwrite each other's settings)
// (the app was called "Paidscripts Post Tool" before: that folder's settings, logins and library are
// copied over once, and the old folder is left as it was)
(function fromOldName() {
  const neu = path.join(app.getPath('appData'), 'Paidscripts Posts'), old = path.join(app.getPath('appData'), 'Paidscripts Post Tool');
  try {
    // (Electron may already have made the new folder, so it's judged by its settings file)
    if (fs.existsSync(path.join(neu, 'settings.json')) || !fs.existsSync(path.join(old, 'settings.json'))) return;
    fs.mkdirSync(neu, { recursive: true });
    for (const name of ['settings.json', 'accounts.json', 'posted.json', 'eroscripts-uploads.json', 'imported-from-topics.txt', 'library', 'site-logos', 'fonts', 'buttons', 'Partitions', 'Cookies', 'Local Storage']) {
      const a = path.join(old, name);
      if (!fs.existsSync(a)) continue;
      try { fs.cpSync(a, path.join(neu, name), { recursive: true, force: true }); } catch { /* in use or locked: skipped */ }
    }
  } catch { /* start fresh */ }
})();
app.setPath('userData', path.join(app.getPath('appData'), 'Paidscripts Posts'));
app.setName(APP_TITLE);
if (process.platform === 'win32') app.setAppUserModelId('fun.paidscripts.posts');
// Earlier versions copied Funscript Topics' settings on first start, which put one scripter's name,
// links and post library into the app. Once, those are moved to "backup-from-topics" (nothing is
// deleted) and the settings start over with sample info (YourName, example.com) to change.
// The logins and the Paidscripts.fun key are kept.
(function clearTopicsCopy() {
  const dir = app.getPath('userData');
  const mark = path.join(dir, 'sample-info-set.txt');
  try {
    if (!fs.existsSync(path.join(dir, 'imported-from-topics.txt')) || fs.existsSync(mark)) return;
    const bak = path.join(dir, 'backup-from-topics');
    fs.mkdirSync(bak, { recursive: true });
    let keep = {};
    try {
      const old = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
      for (const k of ['paidscripts', 'ffmpegPath', 'adGuard']) if (old && old[k] !== undefined) keep[k] = old[k];
    } catch { keep = {}; }
    for (const name of ['settings.json', 'posted.json', 'eroscripts-uploads.json', 'library', 'otherSites.json']) {
      const a = path.join(dir, name);
      if (!fs.existsSync(a)) continue;
      try { fs.cpSync(a, path.join(bak, name), { recursive: true, force: true }); fs.rmSync(a, { recursive: true, force: true }); } catch { /* in use: left as it is */ }
    }
    if (Object.keys(keep).length) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(keep, null, 2));
    fs.writeFileSync(mark, `Settings copied from Funscript Topics were moved to ${bak} on ${new Date().toISOString()}\n`);
  } catch { /* left as it is */ }
})();

// One window: opening another video (e.g. from the right-click menu) while
// the app is open loads it into the window that's already there.
const isPrimary = app.requestSingleInstanceLock();
if (!isPrimary) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const bd = batchDirFromArgv(argv);
    const bf = bd ? filesInDir(bd) : batchFromArgv(argv);
    if (bf) {
      queueBatch(bf, { folder: !!bd });
      if (mainWin && !mainWin.isDestroyed()) { if (!mainWin.isVisible()) mainWin.show(); if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); }
      return;
    }
    const chk = checkFromArgv(argv);
    if (chk) { openQuickCheck(chk); return; }
    const files = filesFromArgv(argv);
    if (!mainWin || mainWin.isDestroyed()) {
      // no window (shouldn't happen any more): open one and hand it the files
      launchFiles = files;
      if (app.isReady()) createMainWindow();
      return;
    }
    if (!mainWin.isVisible()) mainWin.show();
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.focus();
    if (files.length) mainWin.webContents.send('open:files', files);
  });
}
ipcMain.handle('app:launchFiles', () => { const f = launchFiles; launchFiles = []; return f; });
// the window listens for batch:files now (files that came while it was starting go to it)
ipcMain.handle('batch:ready', () => { batchReady = true; if (!batchTimer) setTimeout(flushBatch, 50); return true; });

// ---------------------------------------------------------------------------
// Quick check (right-click a video › "Check for an EroScripts post"): a small window that says
// whether the video has a topic on EroScripts yet. The main window does the work (with your logins)
// and reports each step; the small window shows it and can ask again with another site / post ID.
// ---------------------------------------------------------------------------
let qcWin = null, qcReq = null, qcLast = null, qcReady = false;
function qcSend(data) { qcLast = data; if (qcWin && !qcWin.isDestroyed()) qcWin.webContents.send('qc:update', data); }
function openQuickCheck(file) {
  qcReq = { file };
  if (!qcWin || qcWin.isDestroyed()) {
    qcWin = new BrowserWindow({ width: 560, height: 620, minWidth: 420, minHeight: 380, title: 'EroScripts check', icon: APP_ICON, backgroundColor: '#0f1117', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
    qcWin.setMenuBarVisibility(false);
    qcWin.loadFile(path.join(__dirname, '..', 'renderer', 'check.html'));
    qcWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
    qcWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); } });
    // started only for the check: closing it closes the (hidden) app too
    qcWin.on('closed', () => { qcWin = null; qcReq = null; qcLast = null; if (mainWin && !mainWin.isDestroyed() && !mainWin.isVisible()) app.quit(); });
  } else {
    if (qcWin.isMinimized()) qcWin.restore();
    qcWin.focus();
  }
  runQuickCheck();
}
function runQuickCheck() {
  if (!qcReq) return;
  qcSend({ file: qcReq.file, name: path.basename(qcReq.file), state: 'busy', text: qcReady ? 'Checking…' : 'Starting Paidscripts Posts…' });
  if (qcReady && mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('qc:run', qcReq);
}
ipcMain.handle('qc:ready', () => { qcReady = true; runQuickCheck(); return true; });
ipcMain.on('qc:report', (_e, data) => { if (qcReq && data && data.file === qcReq.file) qcSend(data); });
ipcMain.handle('qc:last', () => qcLast);
// o: { siteId, id } (that site's post) or { words } (search by the title's words)
ipcMain.handle('qc:retry', (_e, o) => {
  if (!qcReq) return false;
  qcReq = o && o.words != null ? { file: qcReq.file, words: String(o.words).slice(0, 200) } : { file: qcReq.file, siteId: String((o && o.siteId) || ''), id: String((o && o.id) || '') };
  runQuickCheck(); return true;
});
ipcMain.handle('qc:openInTopics', () => {
  if (!qcReq || !mainWin || mainWin.isDestroyed()) return false;
  if (!mainWin.isVisible()) mainWin.show();
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.focus();
  mainWin.webContents.send('open:files', [qcReq.file]);
  return true;
});

// Post library thumbnails are copied here, so they outlive the post folders.
ipcMain.handle('library:storeThumb', async (_e, src, id) => {
  const dir = path.join(app.getPath('userData'), 'library');
  await fsp.mkdir(dir, { recursive: true });
  const dest = path.join(dir, `${String(id).replace(/[^a-z0-9_-]/gi, '')}${path.extname(src) || '.webp'}`);
  await fsp.copyFile(src, dest);
  return dest;
});
ipcMain.handle('library:removeThumb', async (_e, p) => {
  const dir = path.join(app.getPath('userData'), 'library');
  if (p && path.resolve(p).startsWith(dir)) { try { await fsp.unlink(p); } catch { /* gone */ } }
  return true;
});

app.whenReady().then(() => {
  if (!isPrimary) return;
  registerMediaProtocol();
  registerRemoteProtocol();
  for (const [key, p] of Object.entries(PARTITIONS)) {
    const ses = session.fromPartition(p);
    ses.setUserAgent(CHROME_UA);
    keepCookies(ses, key);
  }
  installAdBlock(session.fromPartition(PARTITIONS.sources));
  loadAccounts();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] }
  ]));
  createMainWindow({ show: !launchCheck });
  if (launchCheck) openQuickCheck(launchCheck);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  for (const p of Object.values(PARTITIONS)) { try { session.fromPartition(p).cookies.flushStore(); } catch { /* ignore */ } }
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
ipcMain.handle('settings:load', async () => {
  try { return JSON.parse(await fsp.readFile(SETTINGS_FILE(), 'utf8')); } catch { return null; }
});
ipcMain.handle('settings:save', async (_e, data) => {
  await fsp.mkdir(path.dirname(SETTINGS_FILE()), { recursive: true });
  await fsp.writeFile(SETTINGS_FILE(), JSON.stringify(data, null, 2), 'utf8');
  return true;
});
ipcMain.handle('app:info', () => ({
  postingLocked: POSTING_LOCKED, version: app.getVersion(), userData: app.getPath('userData'), platform: process.platform,
  assetsDir: path.join(__dirname, '..', 'renderer', 'assets'),
  testHooks: process.env.PT_TEST === '1' // the automated tests reach the Builder's state (never set in normal use)
}));

// ---------------------------------------------------------------------------
// Posted-items list (what the Edit tab opens). Local file only.
// ---------------------------------------------------------------------------
const RECORDS_FILE = () => path.join(app.getPath('userData'), 'posted.json');
ipcMain.handle('records:load', async () => { try { return JSON.parse(await fsp.readFile(RECORDS_FILE(), 'utf8')); } catch { return []; } });
ipcMain.handle('records:save', async (_e, list) => {
  await fsp.mkdir(path.dirname(RECORDS_FILE()), { recursive: true });
  await fsp.writeFile(RECORDS_FILE(), JSON.stringify(list || [], null, 2), 'utf8');
  return true;
});

// ---------------------------------------------------------------------------
// Read-only requests with the saved logins (GET only, fixed hosts): used to
// load an existing topic / Patreon post into the Edit tab and to refresh the
// EroScripts tag list. Nothing here can change anything on either site.
// ---------------------------------------------------------------------------
const READ_HOSTS = { eroscripts: 'https://discuss.eroscripts.com', patreon: 'https://www.patreon.com' };
ipcMain.handle('remote:get', async (_e, which, pathAndQuery) => {
  const base = READ_HOSTS[which];
  if (!base || typeof pathAndQuery !== 'string' || !pathAndQuery.startsWith('/')) return { ok: false, error: 'Not allowed' };
  try {
    const ses = session.fromPartition(PARTITIONS[which]);
    const r = await ses.fetch(base + pathAndQuery, { method: 'GET', headers: { Accept: 'application/json' } });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { ok: r.ok, status: r.status, json, text: json ? null : text.slice(0, 2000) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// A post page's picture, read from its HTML (og:image / twitter:image / video
// poster) with the source-site logins. GET only; for search results that came
// without a picture. null picture when the page can't be read this way.
ipcMain.handle('remote:postPicture', async (_e, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return { ok: false, error: 'Not allowed' };
  try {
    const ses = session.fromPartition(PARTITIONS.sources);
    const r = await ses.fetch(url, { method: 'GET', headers: { 'User-Agent': CHROME_UA, Accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return { ok: false, status: r.status };
    const html = (await r.text()).slice(0, 400000);
    const attr = (re) => { const m = re.exec(html); return m ? m[1].replace(/&amp;/g, '&') : ''; };
    const pic = attr(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i) || attr(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i)
      || attr(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)/i) || attr(/<video[^>]+poster=["']([^"']+)/i);
    let abs = ''; try { abs = pic ? new URL(pic, url).href : ''; } catch { /* bad link */ }
    return { ok: true, picture: abs };
  } catch (err) { return { ok: false, error: err.message }; }
});

// Read-only image download for the source post's picture (its og:image),
// with the source-site logins and the post as the referrer. GET only.
ipcMain.handle('remote:image', async (_e, url, referer) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return { ok: false, error: 'Not allowed' };
  try {
    const ses = session.fromPartition('persist:sources');
    const init = { method: 'GET', headers: { Accept: 'image/avif,image/webp,image/*;q=0.9' } };
    if (typeof referer === 'string' && /^https?:\/\//i.test(referer)) init.referrer = referer;
    let r;
    try { r = await ses.fetch(url, init); } catch { delete init.referrer; r = await ses.fetch(url, init); }
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\//.test(type)) return { ok: false, status: r.status, error: 'Not an image' };
    const buf = await r.arrayBuffer();
    if (buf.byteLength > 15 * 1048576) return { ok: false, error: 'Image too large' };
    return { ok: true, type, data: buf };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---------------------------------------------------------------------------
// Mega (through MEGAcmd, Mega's own command-line tool). You log in once in
// MEGAcmd itself; this app never sees your Mega password.
// ---------------------------------------------------------------------------
// MEGAcmd (not the MEGA desktop sync app, which has no command line). Looks
// in the folder from Settings, else where MEGAcmd's installer puts it.
function megaDirs(dir) {
  if (dir) return [dir];
  const e = process.env;
  return [path.join(e.LOCALAPPDATA || '', 'MEGAcmd'), path.join(e.ProgramFiles || 'C:\\Program Files', 'MEGAcmd'), path.join(e['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'MEGAcmd')];
}
function megaCmd(dir, name) {
  if (process.platform === 'win32') {
    const dirs = megaDirs(dir);
    const found = dirs.find((d) => fs.existsSync(path.join(d, `mega-${name}.bat`)));
    return path.join(found || dirs[0], `mega-${name}.bat`);
  }
  return dir ? path.join(dir, `mega-${name}`) : `mega-${name}`;
}
function runMega(dir, name, args, timeoutMs = 120000) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let proc;
    if (process.platform === 'win32' && !fs.existsSync(megaCmd(dir, name))) {
      resolve({ ok: false, missing: true, error: `MEGAcmd isn't installed (looked in ${megaDirs(dir).join(', ')}). The MEGA desktop app doesn't include it: install MEGAcmd from mega.io/cmd and log in once, or set its folder in Settings › Mega.` });
      return;
    }
    try {
      if (process.platform === 'win32') {
        // .bat files need the shell; quote everything (titles have spaces)
        const q = (a) => `"${String(a).replace(/"/g, '')}"`;
        // no input (it never waits for an answer); .bat files need the shell
        proc = spawn(q(megaCmd(dir, name)), args.map(q), { windowsHide: true, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
      } else {
        proc = spawn(megaCmd(dir, name), args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      }
    } catch (e) { resolve({ ok: false, error: e.message }); return; }
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { try { proc.kill(); } catch { /* ignore */ } finish({ ok: false, error: `MEGAcmd didn't answer in ${Math.round(timeoutMs / 1000)} s (mega-${name}). Open MEGAcmd and check it's logged in (mega-whoami).` }); }, timeoutMs);
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.stderr.on('data', (d) => { err += d.toString(); });
    proc.on('error', (e) => finish({ ok: false, error: `Could not run MEGAcmd (${megaCmd(dir, name)}): ${e.message}` }));
    // 'exit', not 'close': the first MEGAcmd command starts MEGAcmd's background
    // server, which keeps the output pipe open, so 'close' could wait forever
    proc.on('exit', (code) => setTimeout(() => finish({ ok: code === 0, code, out: out.trim(), error: err.trim() }), 300));
    proc.on('close', (code) => finish({ ok: code === 0, code, out: out.trim(), error: err.trim() }));
  });
}
// Read-only: who is logged in to MEGAcmd.
ipcMain.handle('mega:check', async (_e, dir) => {
  const r = await runMega(dir, 'whoami', [], 30000);
  if (!r.ok) return { ok: false, error: r.error || r.out || 'Not logged in to MEGAcmd' };
  const m = /[\w.+-]+@[\w.-]+/.exec(r.out);
  return { ok: true, account: m ? m[0] : r.out };
});
// Uploads the funscripts into <root>/<post title>/ and makes a folder link.
// Part of posting, so it is locked with it (see POSTING_LOCKED).
async function megaUpload(plan) {
  if (POSTING_LOCKED) throw new Error('Posting is locked: Mega upload is part of posting.');
  const { dir, folder, files } = plan;
  const say = (m) => { try { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('post:log', m); } catch { /* ignore */ } };
  say('Mega: checking the login');
  let r = await runMega(dir, 'whoami', [], 90000); // also starts MEGAcmd's server if it isn't running
  if (r.missing) throw new Error(r.error);
  if (!r.ok || !/@/.test(r.out)) throw new Error('MEGAcmd is not logged in (open MEGAcmd and log in): ' + (r.error || r.out || 'no answer'));
  say('Mega: making the folder');
  r = await runMega(dir, 'mkdir', ['-p', folder], 60000);
  if (!r.ok && !/exist/i.test(r.error + r.out)) throw new Error('could not make the folder ' + folder + ': ' + (r.error || r.out));
  // what's in the folder now (names only), to check each upload really landed
  const listing = async () => { const l = await runMega(dir, 'ls', [folder], 60000); return l.ok ? l.out.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : null; };
  for (const f of files) {
    const name = path.basename(f);
    say('Mega: uploading ' + name);
    r = await runMega(dir, 'put', ['-c', f, folder + '/'], 600000);
    let have = await listing();
    if (!r.ok || (have && !have.includes(name))) {
      // once more, from a plain copy in the temp folder (a network drive or an
      // unusual file name can trip MEGAcmd up)
      say(`Mega: ${name} didn't arrive${r.ok ? '' : ' (' + (r.error || r.out || 'error').split('\n')[0] + ')'}; trying again from a local copy`);
      const tmpDir = path.join(os.tmpdir(), 'funscript-topics-mega');
      await fsp.mkdir(tmpDir, { recursive: true });
      const tmp = path.join(tmpDir, name);
      await fsp.copyFile(f, tmp);
      r = await runMega(dir, 'put', ['-c', tmp, folder + '/'], 600000);
      have = await listing();
      try { await fsp.unlink(tmp); } catch { /* ignore */ }
    }
    if (!r.ok) throw new Error('upload failed for ' + name + ': ' + (r.error || r.out));
    if (have && !have.includes(name)) throw new Error(`${name} isn't in ${folder} after uploading (MEGAcmd said: ${(r.out || r.error || 'nothing').slice(0, 200)})`);
    say(`Mega: ${name} is in the folder`);
  }
  say('Mega: making the share link');
  r = await runMega(dir, 'export', ['-a', '-f', folder], 60000);
  const link = /(https:\/\/mega\.nz\/\S+)/.exec(r.out + ' ' + r.error);
  if (!link) throw new Error('Could not read the share link: ' + (r.error || r.out));
  return { folder, link: link[1] };
}
// ---------------------------------------------------------------------------
// MegaNavy (airscripts.fun): the sign-in page between a paid Patreon post and
// its MEGA folder. Its API: GET /api/tiers, POST /api/drops (multipart, Bearer
// token). See "Funscript MegaNavy\SETUP.md", section 12.
// ---------------------------------------------------------------------------
function meganavyBase(p) {
  const base = String((p && p.url) || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+/.test(base)) throw new Error('Set the MegaNavy address in Settings (e.g. http://meganavy:8081)');
  if (!p.token) throw new Error('Set the MegaNavy API token in Settings');
  return base;
}
// timeoutMs: 30 s for questions; posting a page (big GIF pictures over Tailscale) gets longer
async function meganavyFetch(url, init, timeoutMs = 30000) {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }); }
  catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error(`MegaNavy at ${url.split('/api/')[0]} didn't answer within ${Math.round(timeoutMs / 1000)} s (a big picture over a slow link?). Try again, or use a smaller Patreon picture.`);
    throw new Error(`Can't reach MegaNavy at ${url.split('/api/')[0]} (${err.cause ? err.cause.code || err.cause.message : err.message}). Is Tailscale on, or are you on your home network?`);
  }
}
ipcMain.handle('meganavy:check', async (_e, p) => {
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/tiers', { headers: { Authorization: 'Bearer ' + p.token, Accept: 'application/json' } });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token (copy it again from Settings > API in the dashboard)' };
    if (!r.ok) return { ok: false, error: 'MegaNavy answered HTTP ' + r.status };
    return { ok: true, tiers: await r.json() };
  } catch (err) { return { ok: false, error: err.message }; }
});
// what this MegaNavy can do (GET /api/features): e.g. ['file_tiers'] (one page locking each file at its own
// tier). An older MegaNavy without the endpoint has none of them.
ipcMain.handle('meganavy:features', async (_e, p) => {
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/features', { headers: { Authorization: 'Bearer ' + p.token, Accept: 'application/json' } });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    if (r.status === 404) return { ok: true, features: [] };
    if (!r.ok) return { ok: false, error: 'MegaNavy answered HTTP ' + r.status };
    const j = await r.json().catch(() => ({}));
    return { ok: true, features: Array.isArray(j.features) ? j.features : [] };
  } catch (err) { return { ok: false, error: err.message }; }
});
// Badge pages: makes (or updates) the airscripts.fun page of each theme and sub-badge, so a new badge has its
// page before any post uses it. p: { url, token, themes: [{id, name, tagline, emoji, color}], subs: [{id, name, emoji, color}] }
// a theme made a sub-badge or the other way round (same id, so its airscripts.fun links keep working).
// p: { url, token, id, to: 'theme' | 'sub', badge: { name, emoji, color, tagline } } -> { ok, moved, kept, url, old_url }
ipcMain.handle('meganavy:badgeConvert', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/badges/convert', { method: 'POST', headers: { Authorization: 'Bearer ' + p.token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id: p.id, to: p.to, badge: p.badge || null }) });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    const j = await r.json().catch(() => ({}));
    if (r.status === 404 && j && j.detail === 'Not Found') return { ok: false, missing: true, error: 'this MegaNavy can\'t move badges yet (run Update MegaNavy, then move it again)' };
    if (r.status === 404) return { ok: true, moved: 0, kept: [], none: true }; // MegaNavy never had it: nothing to move there
    if (!r.ok) return { ok: false, error: (j && j.detail) || 'MegaNavy answered HTTP ' + r.status };
    return { ok: true, moved: j.moved || 0, kept: j.kept || [], url: j.url || '', oldUrl: j.old_url || '' };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('meganavy:badges', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/badges', { method: 'POST', headers: { Authorization: 'Bearer ' + p.token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ themes: p.themes || [], subs: p.subs || [] }) });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    if (r.status === 404 || r.status === 405) return { ok: false, missing: true, error: 'this MegaNavy can\'t make badge pages yet (it needs the update with POST /api/badges). Until then a page appears once a post with the badge is sent.' };
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: (j && (j.detail || j.error)) || 'MegaNavy answered HTTP ' + r.status };
    return { ok: true, count: Number(j.count != null ? j.count : (p.themes || []).length + (p.subs || []).length), pages: j.pages || [] };
  } catch (err) { return { ok: false, error: err.message }; }
});
// p: { url, token, title, tier, price, mode, megaPath, megaLink, eroscriptsUrl, videoUrl, notes, thumbnailPath,
//      sources: [{ site, siteId, url, primary, logoPath, label }], durationSec, axes, devices,
//      versions: [{ url, site, siteId, label, main, imagePath }] (other outfits / characters, with pictures),
//      fileNames: [name per file] (a collection), collection: [{ key, title, ..., files, sources, imagePath }],
//      files: [funscript paths] (mode 'files': hosted on the Pi) }
ipcMain.handle('meganavy:create', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const base = meganavyBase(p);
    const form = new FormData();
    let totalBytes = 0; // shown when MegaNavy says the upload is too big
    const formAppend = form.append.bind(form);
    form.append = (k, v, n) => { totalBytes += v && typeof v.size === 'number' ? v.size : String(v).length; return n === undefined ? formAppend(k, v) : formAppend(k, v, n); };
    const put = (k, v) => { if (v != null && v !== '') form.append(k, String(v)); };
    put('title', p.title); put('tier', p.tier); put('price', p.price); put('min_cents', p.minCents); put('mode', p.mode || 'mega');
    put('mega_path', p.megaPath); put('mega_link', p.megaLink); put('eroscripts_url', p.eroscriptsUrl);
    // the Edit tab names the page it picked, so MegaNavy updates that one even when the topic's link changed
    put('drop_id', p.dropId);
    put('video_url', p.videoUrl); put('notes', p.notes);
    // sent again on purpose (a fix or a change): show it as updated in patrons' library (UPDATE!)
    if (p.markUpdated) { put('mark_updated', '1'); put('update_note', p.updateNote); }
    // free stroke, paid axes: each file's tier ([{ name, axis, version, tier, price, free }], in the files' order)
    if (Array.isArray(p.fileTiers)) put('file_tiers', JSON.stringify(p.fileTiers));
    // open download for a free page: 1 = anyone can download its free files without signing in, 0 = sign-in
    // (left out: MegaNavy's own setting). The answer has public_download.
    if (p.public === 0 || p.public === 1) put('public', p.public);
    // badges: { theme: {id, name, tagline, emoji, color} | null, subs: [{id, name, emoji, color}], stroke: {id, name, emoji, color} | null }
    // ({} = the post has no badges any more: MegaNavy clears them)
    if (p.badges && typeof p.badges === 'object') put('badges', JSON.stringify(p.badges));
    put('duration_sec', p.durationSec); put('axes', p.axes); put('devices', p.devices);
    // the main source and the other uploads, with each site's icon (sent once per site)
    const srcs = Array.isArray(p.sources) ? p.sources.filter((s) => s && /^https?:\/\//.test(s.url || '')) : [];
    if (srcs.length) {
      put('sources', JSON.stringify(srcs.map((s) => ({ site: s.site || '', site_id: s.siteId || '', url: s.url, primary: !!s.primary, label: s.label || '' }))));
      const sentLogo = new Set();
      for (const s of srcs) {
        if (!s.siteId || !s.logoPath || sentLogo.has(s.siteId)) continue;
        try {
          const buf = await fsp.readFile(s.logoPath);
          form.append('logo_' + s.siteId, new Blob([buf], { type: 'image/png' }), path.basename(s.logoPath));
          sentLogo.add(s.siteId);
        } catch { /* icon missing: the page shows the site's first letter instead */ }
      }
    }
    // other versions of the video (outfits / characters): their pictures become buttons on the page.
    // Sent only from a full post (the Edit tab leaves them as they are); [] clears them.
    if (Array.isArray(p.versions)) {
      const vers = p.versions.filter((v) => v && /^https?:\/\//.test(v.url || ''));
      const list = [];
      for (const [i, v] of vers.entries()) {
        let image = '';
        if (v.imagePath) {
          try {
            const buf = await fsp.readFile(v.imagePath);
            image = 'version_' + i;
            form.append(image, new Blob([buf], { type: 'image/jpeg' }), path.basename(v.imagePath));
          } catch { /* picture missing: the page shows the version without it */ }
        }
        list.push({ url: v.url, site: v.site || '', site_id: v.siteId || '', label: v.label || '', main: !!v.main, image });
      }
      form.append('versions', JSON.stringify(list));
    }
    // the post's funscripts, for pages that hand them out from the Pi (every file, under its own name)
    const sent = [];
    const names = Array.isArray(p.fileNames) ? p.fileNames : [];
    for (const [i, f] of (Array.isArray(p.files) ? p.files : []).entries()) {
      let buf;
      try { buf = await fsp.readFile(f); } catch { return { ok: false, error: `Can't read ${path.basename(f)} (moved or renamed?), so nothing was sent to MegaNavy` }; }
      const name = names[i] || path.basename(f); // a collection names files so two videos' files never clash
      form.append('files', new Blob([buf], { type: 'application/json' }), name);
      sent.push({ name, size: buf.length });
    }
    // a collection: each video's picture, details, sources and funscripts, for its own card on the page
    if (Array.isArray(p.collection)) {
      const list = [];
      for (const [i, it] of p.collection.entries()) {
        let image = '';
        if (it.imagePath) {
          try {
            const buf = await fsp.readFile(it.imagePath);
            const ext = path.extname(it.imagePath).slice(1).toLowerCase();
            image = 'coll_pic_' + i;
            form.append(image, new Blob([buf], { type: { gif: 'image/gif', png: 'image/png', webp: 'image/webp' }[ext] || 'image/jpeg' }), path.basename(it.imagePath));
          } catch { /* picture missing: the card shows without it */ }
        }
        list.push({ key: it.key || '', title: it.title || '', video_title: it.videoTitle || '', characters: it.characters || '', series: it.series || '',
          artists: it.artists || '', activities: it.activities || '', duration_sec: it.durationSec || 0, axes: it.axes || '',
          files: it.files || [], image, image_kind: it.imageKind || '',
          sources: (it.sources || []).map((x) => ({ site: x.site || '', site_id: x.siteId || '', url: x.url, primary: !!x.primary, label: x.label || '' })) });
      }
      form.append('collection', JSON.stringify(list));
    }
    if (p.thumbnailPath) {
      // only the post's (blurred) Patreon picture is ever sent, never the preview clips
      const buf = await fsp.readFile(p.thumbnailPath);
      const ext = path.extname(p.thumbnailPath).slice(1).toLowerCase();
      const type = { gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || 'application/octet-stream';
      form.append('thumbnail', new Blob([buf], { type }), path.basename(p.thumbnailPath));
    }
    // uploads (funscripts, pictures, a collection's GIF) get up to 10 minutes
    const r = await meganavyFetch(base + '/api/drops', { method: 'POST', headers: { Authorization: 'Bearer ' + p.token }, body: form }, 10 * 60000);
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token (copy it again from Settings > API in the dashboard)' };
    if (!r.ok) {
      // FastAPI's detail is a text, or a list of field errors (shown as text, not [object Object])
      const det = json && json.detail;
      const msg = typeof det === 'string' ? det : det ? JSON.stringify(det).slice(0, 400) : '';
      const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
      if (r.status === 413) return { ok: false, error: `MegaNavy (or the tunnel in front of it) said the upload is too big (HTTP 413, ${mb(totalBytes)} sent: the Patreon picture and the funscripts). Make the Patreon picture smaller (step 7) and try again.` };
      if (r.status === 502 || r.status === 504) return { ok: false, error: `MegaNavy didn't answer in time (HTTP ${r.status}, ${mb(totalBytes)} sent). Check that it's running (Settings › MegaNavy › Test connection), then try again.` };
      return { ok: false, error: msg ? `${msg} (HTTP ${r.status})` : `MegaNavy answered HTTP ${r.status}${text && !json ? ': ' + text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : ''}` };
    }
    if (!json || !json.url) return { ok: false, error: 'MegaNavy answered without a page link' };
    return { ok: true, ...json, filesSent: sent };
  } catch (err) { return { ok: false, error: err.message }; }
});

// only a page's badges (Edit tab: Send the badges to the page); nothing else about the page changes.
// p: { url, token, id, badges: { theme, subs, stroke } or {} to take them off } -> { ok, badges, ids }
ipcMain.handle('meganavy:dropBadges', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/drops/' + encodeURIComponent(p.id) + '/badges', { method: 'POST',
      headers: { Authorization: 'Bearer ' + p.token, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ badges: p.badges || {} }) });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    const j = await r.json().catch(() => ({}));
    if (r.status === 404 && j && j.detail === 'Not Found') return { ok: false, missing: true, error: 'this MegaNavy can\'t take a page\'s badges alone yet (Update MegaNavy)' };
    if (!r.ok) return { ok: false, error: (j && j.detail) || 'MegaNavy answered HTTP ' + r.status };
    return { ok: true, badges: !!j.badges, ids: j.ids || null };
  } catch (err) { return { ok: false, error: err.message }; }
});
// the airscripts.fun pages MegaNavy has (title, tier in cents, mode, link, and with MegaNavy 2026-10-15 its badges), for the Edit tab
ipcMain.handle('meganavy:drops', async (_e, p) => {
  try {
    const base = meganavyBase(p);
    const r = await meganavyFetch(base + '/api/drops', { headers: { Authorization: 'Bearer ' + p.token, Accept: 'application/json' } });
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    if (!r.ok) return { ok: false, error: 'MegaNavy answered HTTP ' + r.status };
    return { ok: true, drops: await r.json() };
  } catch (err) { return { ok: false, error: err.message }; }
});
// p: { url, token, patreonUrl, eroscriptsUrl, gateUrl } -> { ok, status, message }
// MegaNavy reads the published Patreon post (with your creator token) and says
// whether its audience matches the script's tier; it keeps re-checking it too.
ipcMain.handle('meganavy:postCheck', async (_e, p) => {
  try {
    const base = meganavyBase(p);
    const form = new FormData();
    form.append('patreon_url', String(p.patreonUrl || ''));
    if (p.eroscriptsUrl) form.append('eroscripts_url', String(p.eroscriptsUrl));
    if (p.gateUrl) form.append('gate_url', String(p.gateUrl));
    const r = await meganavyFetch(base + '/api/patreon-post', { method: 'POST', headers: { Authorization: 'Bearer ' + p.token }, body: form });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    if (r.status === 401) return { ok: false, error: 'MegaNavy refused the API token' };
    if (!r.ok) return { ok: false, error: (json && json.detail) || `MegaNavy answered HTTP ${r.status}` };
    return { ...json, ok: !!(json && json.ok) };
  } catch (err) { return { ok: false, error: err.message }; }
});

// ---------------------------------------------------------------------------
// Paidscripts.fun: the post's page on the site, made with your Post tool key
// (the site's scripter page › Post tool key). Only these calls are made, each
// with "Authorization: Bearer psk_...":
//   GET   /api/me                       who the key belongs to
//   GET   /api/meta                     the site's tags (to match the EroScripts tags by name)
//   POST  /api/creator/scripts          the new post (funscripts, censored picture, price, tags)
//   PATCH /api/creator/scripts/<id>     its EroScripts link and "Also on" links, once those exist
// ---------------------------------------------------------------------------
function psBase(p) {
  const base = String((p && p.url) || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+/.test(base)) throw new Error('Set the Paidscripts.fun address in Settings (e.g. https://paidscripts.fun, or http://localhost:8787 while testing)');
  if (!/^psk_[0-9a-f]{64}$/.test(String(p.key || '').trim())) throw new Error('Set your Post tool key in Settings › Paidscripts.fun (the site\'s scripter page › Post tool key › Make a key). It starts with psk_');
  return base;
}
async function psFetch(p, pathAndQuery, init = {}, timeoutMs = 30000) {
  const base = psBase(p);
  const headers = { Authorization: 'Bearer ' + String(p.key).trim(), Accept: 'application/json', ...(init.headers || {}) };
  let r;
  try { r = await fetch(base + pathAndQuery, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) }); }
  catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error(`Paidscripts.fun at ${base} didn't answer within ${Math.round(timeoutMs / 1000)} s`);
    throw new Error(`Can't reach Paidscripts.fun at ${base} (${err.cause ? err.cause.code || err.cause.message : err.message}). Is the site running?`);
  }
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  // scripter accounts need two-step sign-in set up on the site before the key works (it never asks Posts for codes)
  if (json && json.code === 'mfa_setup') throw new Error(`Set up two-step sign-in on Paidscripts.fun first (scripter accounts need it), then try again: ${base}/security`);
  if (r.status === 401) throw new Error('Paidscripts.fun refused the Post tool key (make a new one on your scripter page and paste it in Settings)');
  if (!r.ok) throw new Error(((json && (json.error || json.message)) || `Paidscripts.fun answered HTTP ${r.status}${text && !json ? ': ' + text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : ''}`));
  return json || {};
}
const psSafe = (fn) => async (_e, p) => { try { return { ok: true, ...(await fn(p || {})) }; } catch (err) { return { ok: false, error: err.message }; } };
ipcMain.handle('paidscripts:check', psSafe(async (p) => {
  const me = await psFetch(p, '/api/me');
  if (!me.signed_in) throw new Error('Paidscripts.fun doesn\'t know this Post tool key (make a new one on your scripter page)');
  if (!me.is_creator) throw new Error(`Signed in as ${me.name || 'someone'}, but that account isn't a scripter yet`);
  return { name: me.creator_name || me.name || '', site: me.site_name || 'Paidscripts', mock: !!me.mock };
}));
// the newest Paidscripts Posts (and Helper) the site knows of, for the "new version" bar. No key needed.
ipcMain.handle('paidscripts:latest', psSafe(async (p) => {
  const base = /^https?:\/\//.test(String(p.url || '')) && !/localhost|127\.0\.0\.1/.test(p.url) ? String(p.url).replace(/\/+$/, '') : 'https://paidscripts.fun';
  const r = await fetch(base + '/api/tools/version', { headers: { 'user-agent': `PaidscriptsPosts/${app.getVersion()}` } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return { posts: j.posts || null, mine: app.getVersion() };
}));
ipcMain.handle('paidscripts:meta', psSafe(async (p) => {
  const m = await psFetch(p, '/api/meta');
  // tag_rules: what the site's admins set, { confirm: [{ term, note }], instructions, updated_at }
  return { tags: m.tags || [], badges: m.badges || [], tagRules: m.tag_rules && typeof m.tag_rules === 'object' ? m.tag_rules : null };
}));
// p: { url, key, title, description, free, pricePoints, patreonCents, published, locked, offlineDays, tags: [ids],
//      eroscriptsUrl, links: [{site, url}], picturePath,
//      items: [{ title, main, axes: [paths], sources: [urls] }] }  ->  { ok, id, url }
ipcMain.handle('paidscripts:create', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const form = new FormData();
    const put = (k, v) => { if (v != null && v !== '') form.append(k, String(v)); };
    const items = Array.isArray(p.items) ? p.items : [];
    if (!items.length) throw new Error('This post has no funscripts to send');
    const fileOf = async (f) => {
      let buf;
      try { buf = await fsp.readFile(f); } catch { throw new Error(`Can't read ${path.basename(f)} (moved or renamed?), so nothing was sent to Paidscripts.fun`); }
      return new Blob([buf], { type: 'application/json' });
    };
    for (const [n, it] of items.entries()) {
      form.append(`main_${n}`, await fileOf(it.main), path.basename(it.main));
      for (const a of it.axes || []) form.append(`axes_${n}`, await fileOf(a), path.basename(a));
      put(`title_${n}`, it.title);
      put(`video_${n}`, (it.sources || []).filter((u) => /^https:\/\//i.test(u)).join('\n'));
      if (Array.isArray(it.identifiers) && it.identifiers.length) put(`identifiers_${n}`, JSON.stringify(it.identifiers));
    }
    put('title', p.title); put('description', p.description);
    put('free', p.free ? 1 : 0); put('price_points', p.pricePoints); put('patreon_cents', p.patreonCents);
    put('published', p.published ? 1 : 0); put('locked', p.locked ? 1 : 0); put('offline_days', p.offlineDays);
    put('tags', (p.tags || []).join(','));
    // the identifier tags from the video's page (series, characters, artists), for the site's filters
    if (Array.isArray(p.identifiers) && p.identifiers.length) put('identifiers', JSON.stringify(p.identifiers));
    put('eroscripts_url', p.eroscriptsUrl);
    // "Free to use, not for resale" (from the design's Not for resale block): the site writes it into the files
    if (p.noResale) put('no_resale', 1);
    if (Array.isArray(p.links) && p.links.length) put('links', JSON.stringify(p.links));
    if (p.picturePath) {
      // only the post's censored picture (the Patreon picture) is ever sent, never the preview clips
      const buf = await fsp.readFile(p.picturePath);
      const ext = path.extname(p.picturePath).slice(1).toLowerCase();
      const type = { gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || 'application/octet-stream';
      form.append('picture', new Blob([buf], { type }), path.basename(p.picturePath));
      put('pic_confirm', 1);
    }
    const j = await psFetch(p, '/api/creator/scripts', { method: 'POST', body: form }, 10 * 60000);
    if (!j.id) throw new Error('Paidscripts.fun answered without a post');
    return { ok: true, id: j.id, url: j.url || psBase(p) + '/s/' + encodeURIComponent(j.id) };
  } catch (err) { return { ok: false, error: err.message }; }
});
// The public copy of a free post: the same marked files for everyone, made by the site for this post, so a
// pack that resells them can be traced back to it. Saved in userData/public-copies/<id>/ under their own names.
// p: { url, key, id } -> { ok, dir, files: [{ name, path }] }
ipcMain.handle('paidscripts:publicFiles', psSafe(async (p) => {
  const id = String(p.id || '');
  if (!/^[\w-]{1,80}$/.test(id)) throw new Error('No Paidscripts.fun post to get the public copy of');
  const j = await psFetch(p, '/api/creator/scripts/' + encodeURIComponent(id) + '/public-files', {}, 120000);
  const dir = path.join(app.getPath('userData'), 'public-copies', id);
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.mkdir(dir, { recursive: true });
  const files = [];
  for (const f of Array.isArray(j.files) ? j.files : []) {
    const name = path.basename(String(f.name || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
    if (!name || typeof f.text !== 'string') continue;
    const fp = path.join(dir, name);
    await fsp.writeFile(fp, f.text);
    files.push({ name, path: fp, item: f.item, axis: f.axis });
  }
  return { dir, files };
}));
// p: { url, key, id, eroscriptsUrl?, links? } -> { ok }
ipcMain.handle('paidscripts:update', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const body = {};
    if (p.eroscriptsUrl) body.eroscripts_url = p.eroscriptsUrl;
    if (Array.isArray(p.links)) body.links = p.links;
    await psFetch(p, '/api/creator/scripts/' + encodeURIComponent(p.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});

// Profile updates (short news posts on your scripter profile), made with the same Post tool key:
//   POST  /api/creator/updates          { title, body, script_id?, links, published } -> { id, url }
//   PATCH /api/creator/updates/<id>     any of those (links replaces the whole list)
//   GET   /api/creator/updates?limit=N  { updates: [{ id, title, created_at, url, script_id, published }] }
const psUpdateBody = (p) => {
  const body = {};
  if (p.title != null) body.title = String(p.title).trim().slice(0, 120);
  if (p.body != null) body.body = String(p.body).slice(0, 4000);
  if (p.scriptId) body.script_id = String(p.scriptId);
  if (Array.isArray(p.links)) body.links = p.links.filter((l) => l && /^https:\/\//i.test(l.url || '')).slice(0, 12).map((l) => ({ site: String(l.site || ''), url: String(l.url) }));
  if (p.published != null) body.published = !!p.published;
  return body;
};
ipcMain.handle('paidscripts:updateCreate', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const j = await psFetch(p, '/api/creator/updates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(psUpdateBody(p)) });
    if (!j.id) throw new Error('Paidscripts.fun answered without an update');
    return { ok: true, id: j.id, url: j.url || '' };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('paidscripts:updateEdit', async (_e, p) => {
  if (POSTING_LOCKED) return { ok: false, error: 'Posting is locked' };
  try {
    const j = await psFetch(p, '/api/creator/updates/' + encodeURIComponent(p.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(psUpdateBody(p)) });
    return { ok: true, id: j.id || p.id, url: j.url || '' };
  } catch (err) { return { ok: false, error: err.message }; }
});
// Request a site: a saved copy of a video page (and what's wrong), so a tag reader can be made for that site.
// POST /api/creator/site-requests (multipart: site, url, reason, notes, app, page) -> { id }
const SR_MAX = 15 * 1024 * 1024;
async function srPage(p) {
  const f = String(p.pagePath || '');
  if (!/\.(html?|mhtml?)$/i.test(f)) throw new Error('Pick the saved page: a .html or .mhtml file');
  const st = await fsp.stat(f).catch(() => null);
  if (!st) throw new Error(`Can't read ${path.basename(f)} (moved or renamed?)`);
  if (st.size > SR_MAX) throw new Error(`The page is ${(st.size / 1048576).toFixed(1)} MB, over the 15 MB limit (save it as "Webpage, HTML only")`);
  return f;
}
ipcMain.handle('paidscripts:siteRequest', psSafe(async (p) => {
  const f = await srPage(p);
  const form = new FormData();
  for (const [k, v] of [['site', p.site], ['url', p.pageUrl], ['reason', p.reason], ['notes', p.notes], ['app', p.app]]) if (v) form.append(k, String(v).slice(0, 4000));
  form.append('page', new Blob([await fsp.readFile(f)], { type: /\.mht/i.test(f) ? 'multipart/related' : 'text/html' }), path.basename(f));
  // optional: a saved page of the site's search results (for the other uploads search)
  if (p.searchPath) { const g = await srPage({ pagePath: p.searchPath }); form.append('search_page', new Blob([await fsp.readFile(g)], { type: /\.mht/i.test(g) ? 'multipart/related' : 'text/html' }), path.basename(g)); }
  const r = await psFetch(p, '/api/creator/site-requests', { method: 'POST', body: form }, 120000);
  return { id: r.id || null };
}));
// the same request as a folder (the page and request.txt), to send some other way
ipcMain.handle('siteRequest:save', psSafe(async (p) => {
  const f = await srPage(p);
  const safe = String(p.site || 'site').replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'site';
  const dir = path.join(app.getPath('documents'), 'Paidscripts Posts site requests', `${safe} ${new Date().toISOString().slice(0, 10)}`);
  await fsp.mkdir(dir, { recursive: true });
  await fsp.copyFile(f, path.join(dir, path.basename(f)));
  if (p.searchPath) { const g = await srPage({ pagePath: p.searchPath }); await fsp.copyFile(g, path.join(dir, 'search results - ' + path.basename(g))); }
  const why = { new: "The site isn't in the list", tags: "It's in the list, but the tags don't come through", alts: "The other uploads search doesn't look there (or finds nothing)", login: 'It needs a login to see the page', blocked: "It's blocked where I live" }[p.reason] || p.reason || '';
  await fsp.writeFile(path.join(dir, 'request.txt'), [`Site: ${p.site || ''}`, `Video page: ${p.pageUrl || ''}`, `What's wrong: ${why}`, `Notes: ${p.notes || ''}`, `Saved page: ${path.basename(f)}`, `Paidscripts Posts ${p.app || ''}`].join('\r\n') + '\r\n');
  return { dir };
}));
// ---- My blocks: a block's pictures in its file, saving a block file, and sharing on Paidscripts.fun ----
const IMG_MAGIC = [['.png', [0x89, 0x50, 0x4e, 0x47]], ['.jpg', [0xff, 0xd8, 0xff]], ['.gif', [0x47, 0x49, 0x46, 0x38]], ['.webp', [0x52, 0x49, 0x46, 0x46]]];
const imgKind = (buf) => { const hit = IMG_MAGIC.find(([, m]) => m.every((b, i) => buf[i] === b)); return hit && (hit[0] !== '.webp' || buf.slice(8, 12).toString() === 'WEBP') ? hit[0] : null; };
ipcMain.handle('design:readImage', psSafe(async (p) => {
  const dir = path.join(app.getPath('userData'), 'design-images');
  const f = path.resolve(String(p || ''));
  if (!f.startsWith(dir + path.sep)) throw new Error('Only pictures kept by the Design tab can go in a block');
  const buf = await fsp.readFile(f);
  if (buf.length > 8 * 1024 * 1024) throw new Error(`${path.basename(f)} is over 8 MB, too big to go in a block`);
  return { data: buf.toString('base64') };
}));
ipcMain.handle('design:storeImageData', psSafe(async (p) => {
  const buf = Buffer.from(String((p && p.data) || ''), 'base64');
  if (!buf.length || buf.length > 8 * 1024 * 1024) throw new Error('A picture in the block is empty or over 8 MB');
  const ext = imgKind(buf);
  if (!ext) throw new Error('A picture in the block isn\'t a PNG, JPG, GIF or WebP');
  const hash = require('crypto').createHash('sha1').update(buf).digest('hex').slice(0, 10);
  const base = path.basename(String(p.name || 'picture'), path.extname(String(p.name || ''))).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'picture';
  const name = `${base}-${hash}${ext}`;
  const dir = path.join(app.getPath('userData'), 'design-images');
  await fsp.mkdir(dir, { recursive: true });
  const to = path.join(dir, name);
  if (!fs.existsSync(to)) await fsp.writeFile(to, buf);
  return { path: to, name };
}));
ipcMain.handle('dialog:saveTextAs', psSafe(async (p) => {
  const r = await dialog.showSaveDialog(mainWin, { title: p.title || 'Save', defaultPath: path.join(app.getPath('documents'), String(p.defaultName || 'file.txt')), filters: p.filters || [] });
  if (r.canceled || !r.filePath) throw new Error('Not saved');
  await fsp.writeFile(r.filePath, String(p.text || ''), 'utf8');
  return { path: r.filePath };
}));
// POST /api/creator/blocks { file, pic_confirm } -> { id, url };  GET /api/blocks?q=&sort= -> { blocks };  GET /api/blocks/<id> -> { file }
ipcMain.handle('paidscripts:blockShare', psSafe(async (p) => {
  const r = await psFetch(p, '/api/creator/blocks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: p.file, pic_confirm: p.picConfirm ? 1 : 0 }) }, 120000);
  return { id: r.id || null, url: r.url || '', version: Number(r.version) || null, waiting: !!r.waiting_for_check };
}));
ipcMain.handle('paidscripts:blocksList', psSafe(async (p) => {
  const q = new URLSearchParams({ q: String(p.q || ''), sort: String(p.sort || 'popular') });
  const r = await psFetch(p, '/api/blocks?' + q.toString());
  return { blocks: Array.isArray(r.blocks) ? r.blocks : [] };
}));
ipcMain.handle('paidscripts:blockGet', psSafe(async (p) => {
  const r = await psFetch(p, '/api/blocks/' + encodeURIComponent(String(p.id || '')), {}, 120000);
  return { file: r.file || null };
}));
ipcMain.handle('paidscripts:updatesList', psSafe(async (p) => {
  const j = await psFetch(p, '/api/creator/updates?limit=' + Math.min(100, Math.max(1, Number(p.limit) || 20)));
  return { updates: Array.isArray(j.updates) ? j.updates : [] };
}));

// Design tab pictures (and your own logo): copied into the app's folder, so moving or deleting the
// original doesn't break the post design. Same picture, same copy.
ipcMain.handle('design:storeImage', async (_e, src) => {
  try {
    const ext = path.extname(String(src || '')).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) throw new Error('Use a PNG, JPG, GIF or WebP picture');
    const buf = await fsp.readFile(src);
    if (buf.length > 15 * 1024 * 1024) throw new Error('That picture is over 15 MB');
    const hash = require('crypto').createHash('sha1').update(buf).digest('hex').slice(0, 10);
    const base = path.basename(src, path.extname(src)).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'picture';
    const name = `${base}-${hash}${ext === '.jpeg' ? '.jpg' : ext}`;
    const dir = path.join(app.getPath('userData'), 'design-images');
    await fsp.mkdir(dir, { recursive: true });
    const to = path.join(dir, name);
    if (!fs.existsSync(to)) await fsp.writeFile(to, buf);
    return { ok: true, path: to, name };
  } catch (err) { return { ok: false, error: err.code === 'ENOENT' ? 'That picture is gone (moved or deleted?)' : err.message }; }
});

ipcMain.handle('mega:upload', async (_e, plan) => {
  try { return { ok: true, ...(await megaUpload(plan)) }; } catch (err) { return { ok: false, error: err.message }; }
});

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------
ipcMain.handle('dialog:openFiles', async (_e, opts = {}) => {
  const r = await dialog.showOpenDialog(mainWin, {
    title: opts.title || 'Select video and funscript files',
    properties: ['openFile', 'multiSelections'],
    filters: opts.filters || [
      { name: 'Video + Funscript', extensions: ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'funscript'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('dialog:chooseFolder', async () => {
  const r = await dialog.showOpenDialog(mainWin, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('fs:readText', async (_e, p) => fsp.readFile(p, 'utf8'));
ipcMain.handle('fs:readBinary', async (_e, p) => { try { const b = await fsp.readFile(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch { return null; } });

// Google Fonts for the picture text ("Find a font…"): the list of families (kept a week in
// the settings folder) and one family's regular style as a woff2 file
const GF_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
ipcMain.handle('fonts:catalog', async () => {
  const cache = path.join(app.getPath('userData'), 'fonts', 'google-fonts.json');
  try { const st = await fsp.stat(cache); if (Date.now() - st.mtimeMs < 7 * 864e5) return { ok: true, list: JSON.parse(await fsp.readFile(cache, 'utf8')) }; } catch { /* none yet */ }
  try {
    const r = await session.defaultSession.fetch('https://fonts.google.com/metadata/fonts', { headers: { 'User-Agent': GF_UA }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('Google Fonts answered ' + r.status);
    const j = JSON.parse((await r.text()).replace(/^\)\]\}'\s*/, ''));
    const list = (j.familyMetadataList || []).map((f) => ({ f: f.family, c: f.category || '', p: f.popularity || 9999 })).filter((f) => f.f);
    if (!list.length) throw new Error('No fonts in the answer');
    await fsp.mkdir(path.dirname(cache), { recursive: true });
    await fsp.writeFile(cache, JSON.stringify(list));
    return { ok: true, list };
  } catch (err) {
    try { return { ok: true, list: JSON.parse(await fsp.readFile(cache, 'utf8')), stale: true }; } catch { /* no copy either */ }
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('fonts:google', async (_e, family) => {
  try {
    const q = encodeURIComponent(String(family || '').trim()).replace(/%20/g, '+');
    const r = await session.defaultSession.fetch(`https://fonts.googleapis.com/css2?family=${q}&display=swap`, { headers: { 'User-Agent': GF_UA }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('Google Fonts answered ' + r.status);
    const css = await r.text();
    // one @font-face per character set: the latin one (else the last one)
    const blocks = [...css.matchAll(/(\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)].map((m) => ({ set: m[2] || '', body: m[3] }));
    const b = blocks.find((x) => x.set === 'latin') || blocks[blocks.length - 1];
    const url = b && (/url\((https:[^)]+)\)/.exec(b.body) || [])[1];
    if (!url) throw new Error('No font file in the answer');
    const f = await session.defaultSession.fetch(url, { headers: { 'User-Agent': GF_UA }, signal: AbortSignal.timeout(30000) });
    if (!f.ok) throw new Error('The font file answered ' + f.status);
    return { ok: true, data: await f.arrayBuffer(), ext: /\.woff2(\?|$)/.test(url) ? 'woff2' : /\.woff(\?|$)/.test(url) ? 'woff' : 'ttf' };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('fs:exists', async (_e, p) => { try { await fsp.access(p); return true; } catch { return false; } });
ipcMain.handle('fs:listDir', async (_e, dir) => {
  try { return (await fsp.readdir(dir, { withFileTypes: true })).map(d => ({ name: d.name, dir: d.isDirectory() })); } catch { return []; }
});
ipcMain.handle('fs:writeText', async (_e, p, text) => { await fsp.mkdir(path.dirname(p), { recursive: true }); await fsp.writeFile(p, text, 'utf8'); return p; });
ipcMain.handle('fs:writeBinary', async (_e, p, arrayBuffer) => {
  await fsp.mkdir(path.dirname(p), { recursive: true });
  await fsp.writeFile(p, Buffer.from(arrayBuffer));
  const st = await fsp.stat(p);
  return { path: p, size: st.size };
});
// Site logos (for links in the posts): downloaded once into the settings
// folder (site-logos). Tries the site's own icons (apple-touch-icon / icon
// links, then /favicon.ico); if the site blocks that, Google's favicon service.
ipcMain.handle('logo:fetch', async (_e, { siteId, host }) => {
  const dir = path.join(app.getPath('userData'), 'site-logos');
  await fsp.mkdir(dir, { recursive: true });
  const ses = session.fromPartition(PARTITIONS.sources);
  const base = 'https://' + String(host || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const tryGet = async (url) => {
    try {
      const r = await ses.fetch(url, { headers: { Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8' }, signal: AbortSignal.timeout(15000) });
      const type = (r.headers.get('content-type') || '').split(';')[0];
      if (!r.ok || !/^image\//.test(type)) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      return buf.length > 50 ? { buf, type } : null;
    } catch { return null; }
  };
  const cands = [];
  try {
    const r = await ses.fetch(base + '/', { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(15000) });
    const html = r.ok ? await r.text() : '';
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      const tag = m[0];
      const rel = (/rel=["']([^"']+)["']/i.exec(tag) || [])[1] || '';
      const href = (/href=["']([^"']+)["']/i.exec(tag) || [])[1] || '';
      if (!/icon/i.test(rel) || !href) continue;
      const size = Number(((/sizes=["'](\d+)x\d+/i.exec(tag) || [])[1]) || (/apple-touch/i.test(rel) ? 180 : /\.svg/i.test(href) ? 256 : 32));
      cands.push({ url: new URL(href, base + '/').href, size });
    }
  } catch { /* the site may need a check: fall back below */ }
  cands.sort((a, b) => b.size - a.size);
  cands.push({ url: base + '/favicon.ico', size: 16 });
  let got = null, from = '';
  for (const c of cands) { got = await tryGet(c.url); if (got && (c.size >= 32 || cands.length === 1)) { from = c.url; break; } }
  if (!got || /favicon\.ico$/.test(from)) {
    const g = await tryGet('https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(base.replace('https://', '')));
    if (g) { got = g; from = 'Google favicon service'; }
  }
  if (!got) return { ok: false, error: 'Could not download a logo for ' + base };
  const ext = { 'image/png': 'png', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[got.type] || 'img';
  const file = path.join(dir, `${String(siteId).replace(/[^a-z0-9_-]/gi, '')}-raw.${ext}`);
  await fsp.writeFile(file, got.buf);
  return { ok: true, path: file, from, dir };
});
// a folder moved (renamed on the same drive; copied, checked and then removed across drives); never onto
// an existing one
ipcMain.handle('fs:moveDir', async (_e, from, to) => {
  try {
    try { await fsp.access(to); return { ok: false, error: 'already there' }; } catch { /* free */ }
    await fsp.mkdir(path.dirname(to), { recursive: true });
    try { await fsp.rename(from, to); return { ok: true }; } catch (err) { if (err.code !== 'EXDEV') throw err; }
    await fsp.cp(from, to, { recursive: true, errorOnExist: true, force: false });
    const count = async (d) => { let n = 0; for (const e of await fsp.readdir(d, { withFileTypes: true })) n += e.isDirectory() ? await count(path.join(d, e.name)) : 1; return n; };
    if ((await count(from)) !== (await count(to))) return { ok: false, error: 'the copy is incomplete' };
    await fsp.rm(from, { recursive: true, force: true });
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('fs:stat', async (_e, p) => { try { const s = await fsp.stat(p); return { size: s.size, mtimeMs: s.mtimeMs }; } catch { return null; } });
ipcMain.handle('shell:openExternal', async (_e, url) => { if (/^https?:\/\//i.test(url)) await shell.openExternal(url); return true; });
ipcMain.handle('shell:showItem', async (_e, p) => { shell.showItemInFolder(p); return true; });
// what the clipboard holds (a video frame or picture copied in your browser, else its text), for the
// other versions' pictures when a site blocks Topics: { sig, text, image } (image as a data URL, only
// when it differs from `since`, so watching the clipboard doesn't send the same picture over and over)
ipcMain.handle('clipboard:peek', async (_e, since) => {
  const out = { sig: '', text: '', image: null };
  const md5 = (b) => require('crypto').createHash('md5').update(b).digest('hex');
  try {
    if (typeof clipboard.read === 'function') {
      for (const it of (await clipboard.read()) || []) {
        const t = (it.types || []).find((x) => /^image\/(png|jpeg|webp|bmp|gif)$/i.test(x));
        if (!t) continue;
        const buf = Buffer.from(await (await it.getType(t)).arrayBuffer());
        if (!buf.length) continue;
        out.sig = 'img:' + md5(buf);
        if (out.sig !== since) out.image = `data:${t};base64,` + buf.toString('base64');
        return out;
      }
    } else if (typeof clipboard.readImage === 'function') {
      const img = clipboard.readImage();
      if (img && !img.isEmpty()) {
        const buf = img.toPNG();
        out.sig = 'img:' + md5(buf);
        if (out.sig !== since) out.image = 'data:image/png;base64,' + buf.toString('base64');
        return out;
      }
    }
  } catch { /* no picture in it */ }
  try { out.text = String((await clipboard.readText()) || '').trim().slice(0, 4000); } catch { /* nothing */ }
  if (out.text) out.sig = 'txt:' + md5(out.text);
  return out;
});
// Electron 44's clipboard takes ClipboardItems (the older { text, html } form throws)
ipcMain.handle('clipboard:write', async (_e, { text, html }) => {
  const parts = { 'text/plain': new Blob([text || ''], { type: 'text/plain' }) };
  if (html) parts['text/html'] = new Blob([html], { type: 'text/html' });
  try {
    const CI = require('electron').ClipboardItem;
    if (CI) await clipboard.write([new CI(parts)]);
    else clipboard.write({ text: text || '', html: html || undefined });
    return true;
  } catch (err) {
    try { await clipboard.writeText(text || ''); return true; } catch { return false; }
  }
});

// ---------------------------------------------------------------------------
// Ad guard for the source sites. Ad scripts like "popmagic" open a new tab
// and send the page you were on to an ad (a "tab-under"), which is what made
// Rule34.xyz show only an ad. Every window in the sources session:
//   - can't open popups,
//   - can't leave the site it was sent to (navigations to other sites are
//     cancelled, and if one gets through it is sent straight back),
//   - doesn't load anything from the ad hosts below (editable in Settings).
// ---------------------------------------------------------------------------
const DEFAULT_AD_HOSTS = [
  'exoclick.com', 'exosrv.com', 'exdynsrv.com', 'realsrv.com', 'magsrv.com', 'pemsrv.com', 'mnaspm.com', 'tsyndicate.com',
  'trafficjunky.net', 'trafficjunky.com', 'trafficstars.com', 'juicyads.com', 'popads.net', 'popcash.net', 'adsterra.com',
  'hilltopads.net', 'clickadu.com', 'propellerads.com', 'onclickads.net', 'a-ads.com', 'doubleclick.net', 'googlesyndication.com',
  'adnxs.com', 'adsco.re', 'clickaine.com', 'ero-advertising.com', 'plugrush.com', 'tubecorporate.com', 'twinrdsrv.com',
  'syndication.exoclick.com', 'go.mnaspm.com', 'crptgate.com', 'bngpt.com', 'adspyglass.com', 'dtscout.com'
];
let adHosts = new Set(DEFAULT_AD_HOSTS);
let adGuardOn = true;
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const siteOf = (host) => { const parts = String(host || '').replace(/^\./, '').split('.'); return parts.slice(-2).join('.'); };
const sameSite = (a, b) => siteOf(hostOf(a)) === siteOf(hostOf(b));
const isAdHost = (host) => { for (const h of adHosts) if (host === h || host.endsWith('.' + h)) return true; return false; };

ipcMain.handle('adguard:set', (_e, { on, hosts }) => {
  adGuardOn = on !== false;
  adHosts = new Set([...DEFAULT_AD_HOSTS, ...(Array.isArray(hosts) ? hosts : [])].map((h) => String(h).trim().toLowerCase()).filter(Boolean));
  return { on: adGuardOn, count: adHosts.size, defaults: DEFAULT_AD_HOSTS };
});

// strict (fetch windows): never leave the site. Not strict (login windows):
// only ad hosts are blocked, so logins that hop to another domain still work.
function guardWindow(win, homeUrl, strict = true) {
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  const home = homeUrl;
  let bounces = 0;
  const bad = (url) => adGuardOn && /^https?:/i.test(url) && (isAdHost(hostOf(url)) || (strict && !sameSite(url, home)));
  const block = (e, url) => { if (bad(url)) e.preventDefault(); };
  wc.on('will-navigate', block);
  wc.on('will-redirect', block);
  wc.on('did-navigate', (_e, url) => { if (bad(url) && bounces++ < 4) wc.loadURL(home, { userAgent: CHROME_UA }).catch(() => {}); });
}

function installAdBlock(ses) {
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, cb) => {
    if (!adGuardOn) return cb({});
    const h = hostOf(details.url);
    cb({ cancel: isAdHost(h) });
  });
}

// ---------------------------------------------------------------------------
// Fetching source info. Two ways:
//   api:  a plain read-only GET of the site's own data endpoint (Rule34.xyz
//         has one), so no page and no ads at all;
//   page: the real page in a hidden, ad-guarded window that shares the
//         "sources" login, with a read-only extractor run until it has data.
// If the page needs a login or a check, the window is shown so you can get
// through it. "show" opens it visibly from the start.
// ---------------------------------------------------------------------------
async function fetchApi(apiUrl) {
  const ses = session.fromPartition(PARTITIONS.sources);
  const headers = { Accept: 'application/json' };
  // e621 asks apps to say who they are (and blocks browser-looking requests)
  if (/^https:\/\/(www\.)?e621\.net\//.test(apiUrl)) {
    const ua = `PaidscriptsPosts/${app.getVersion()}`;
    headers['User-Agent'] = ua;
    apiUrl += (apiUrl.includes('?') ? '&' : '?') + '_client=' + encodeURIComponent(ua);
  }
  const r = await ses.fetch(apiUrl, { method: 'GET', headers });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  // Danbooru: the post's picture (a video's sample or preview frame; its file_url is the video itself)
  if (/^https:\/\/danbooru\.donmai\.us\/posts\/\d+\.json/.test(apiUrl) && j && j.id) {
    const vars = (j.media_asset && j.media_asset.variants) || [];
    const pic = vars.find((v) => v.type === '720x720' && /^(jpg|webp|png)$/.test(v.file_ext)) || vars.find((v) => v.type === 'sample' && /^(jpg|webp|png)$/.test(v.file_ext)) || vars.find((v) => v.type === '360x360');
    j.ogImage = (pic && pic.url) || (/\.(jpe?g|png|webp)$/i.test(j.large_file_url || '') ? j.large_file_url : '') || j.preview_file_url || '';
  }
  // Derpibooru (Philomena) lists an image's tags by name only: their kinds (character, species, rating...)
  // come from a tag search by id, 50 at a time. Read-only GETs on the same site.
  const dm = /^(https:\/\/(?:www\.)?derpibooru\.org)\/api\/v1\/json\/images\/\d+/.exec(apiUrl);
  if (dm && j && j.image) {
    const ids = (j.image.tag_ids || []).slice(0, 250), cats = {};
    for (let i = 0; i < ids.length; i += 50) {
      const q = ids.slice(i, i + 50).map((x) => 'id:' + x).join(' || ');
      try {
        const r2 = await ses.fetch(`${dm[1]}/api/v1/json/search/tags?per_page=50&q=${encodeURIComponent(q)}`, { method: 'GET', headers });
        if (r2.ok) for (const t of ((await r2.json()) || {}).tags || []) cats[t.name] = t.category || '';
      } catch { /* the tags go in as plain tags */ }
    }
    j.tagCategories = cats;
    // the post's picture (a video's is rendered.png next to its thumbnails)
    const rep = j.image.representations || {};
    j.ogImage = /\.(webm|mp4)$/i.test(rep.thumb || '') ? String(rep.thumb).replace(/[^/]+$/, 'rendered.png') : rep.medium || rep.large || '';
  }
  return j;
}

ipcMain.handle('scrape:run', async (_e, { url, script, apiUrl, method = 'page', timeoutMs = 25000, showOnTimeout = true, show = false }) => {
  rememberSiteHost(url);
  if (apiUrl && method === 'api') {
    try {
      const json = await fetchApi(apiUrl);
      return { ok: true, data: { ready: true, api: true, json, ...(json && json.ogImage ? { ogImage: json.ogImage } : {}) }, finalUrl: apiUrl, via: 'api' };
    } catch (err) {
      // fall through to the page
      if (!script) return { ok: false, error: 'Data request failed: ' + err.message };
    }
  }
  const win = new BrowserWindow({
    show: !!show, width: 1200, height: 900, title: 'Fetching: ' + url,
    webPreferences: { partition: PARTITIONS.sources, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  guardWindow(win, url, true);
  win.webContents.setAudioMuted(true);
  const fsite = siteOf(hostOf(url));
  let closed = false;
  win.on('closed', () => { closed = true; if (shownCounted) visibleSites.set(fsite, Math.max(0, (visibleSites.get(fsite) || 1) - 1)); });
  let shownCounted = false;
  const countShown = () => { if (!shownCounted) { shownCounted = true; visibleSites.set(fsite, (visibleSites.get(fsite) || 0) + 1); } };
  if (show) countShown();
  const started = Date.now();
  let shown = !!show;
  try {
    win.loadURL(url, { userAgent: CHROME_UA }).catch(() => {});
    const hardLimit = timeoutMs + 180000; // extra time if you have to pass a check
    while (!closed && Date.now() - started < hardLimit) {
      await new Promise(r => setTimeout(r, 800));
      if (closed) break;
      let result = null;
      try { result = await win.webContents.executeJavaScript(script, true); } catch { result = null; }
      if (result && result.ready) {
        const finalUrl = win.webContents.getURL();
        if (!closed) win.destroy();
        return { ok: true, data: result, finalUrl, via: 'page' };
      }
      if (!shown && showOnTimeout && Date.now() - started > timeoutMs) {
        shown = true;
        win.setTitle('Log in or pass the check, then this window closes on its own');
        win.show();
        countShown();
      }
      if (!showOnTimeout && Date.now() - started > timeoutMs) break;
    }
    if (!closed) win.destroy();
    return { ok: false, error: closed ? 'Window closed before data was found' : 'Timed out waiting for page data' };
  } catch (err) {
    if (!closed) win.destroy();
    return { ok: false, error: err.message };
  }
});

// ---------------------------------------------------------------------------
// Logins that stay logged in.
//  - Everything lives in this app's user-data folder (%APPDATA%\AIR Topic
//    Builder), never in the app folder, so replacing the app with a newer
//    version keeps every login and setting.
//  - Many sites log you in with "session" cookies that a browser throws away
//    when it closes. Here they are kept (180 days, renewed each time the site
//    sends them again), so closing or updating the app doesn't log you out.
// ---------------------------------------------------------------------------
const KEEP_DAYS = 180;
const AUTH_COOKIE = /(sess|auth|token|login|remember|user|uid|sid|jwt|pass_hash|member|_t$|^_forum_session)/i;
function keepCookies(ses, partitionKey) {
  ses.cookies.on('changed', (_e, cookie, cause, removed) => {
    if (removed) return;
    if (cookie.session) {
      const host = cookie.domain.replace(/^\./, '');
      const url = `${cookie.secure ? 'https' : 'http'}://${host}${cookie.path || '/'}`;
      const c = { url, name: cookie.name, value: cookie.value, path: cookie.path, secure: cookie.secure, httpOnly: cookie.httpOnly,
        expirationDate: Math.floor(Date.now() / 1000) + KEEP_DAYS * 86400 };
      if (!cookie.hostOnly) c.domain = cookie.domain;
      if (cookie.sameSite && cookie.sameSite !== 'unspecified') c.sameSite = cookie.sameSite;
      ses.cookies.set(c).catch(() => {});
    }
    if (AUTH_COOKIE.test(cookie.name)) noteLogin(partitionKey, cookie.domain);
  });
}

// ---------------------------------------------------------------------------
// Accounts list: EroScripts and Patreon always, plus every source site you
// log into (a login cookie showing up for a site you opened or fetched from).
// Saved in accounts.json in the user-data folder.
// ---------------------------------------------------------------------------
const ACCOUNTS_FILE = () => path.join(app.getPath('userData'), 'accounts.json');
let accounts = null;
const knownSiteHosts = new Set();
const visibleSites = new Map(); // site -> open windows you can see (login windows, a fetch window that had to be shown)
function loadAccounts() {
  if (accounts) return accounts;
  try { accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE(), 'utf8')); } catch { accounts = []; }
  for (const fixed of [
    { id: 'eroscripts', name: 'EroScripts', site: 'eroscripts.com', url: 'https://discuss.eroscripts.com/', partition: 'eroscripts', fixed: true },
    { id: 'patreon', name: 'Patreon', site: 'patreon.com', url: 'https://www.patreon.com/', partition: 'patreon', fixed: true }
  ].reverse()) if (!accounts.some((a) => a.id === fixed.id)) accounts.unshift(fixed);
  for (const a of accounts) if (a.partition === 'sources') knownSiteHosts.add(a.site);
  return accounts;
}
let saveTimer = null;
function saveAccounts() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(path.dirname(ACCOUNTS_FILE()), { recursive: true }); fs.writeFileSync(ACCOUNTS_FILE(), JSON.stringify(accounts, null, 2)); } catch { /* ignore */ }
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('accounts:changed', accounts);
  }, 500);
}
function rememberSiteHost(url) { const h = siteOf(hostOf(url)); if (h) knownSiteHosts.add(h); }
function noteLogin(partitionKey, cookieDomain) {
  loadAccounts();
  const site = siteOf(cookieDomain);
  const now = new Date().toISOString();
  if (partitionKey === 'eroscripts' || partitionKey === 'patreon') {
    const a = accounts.find((x) => x.id === partitionKey);
    if (a && site === a.site) { if (!a.lastLogin || Date.now() - Date.parse(a.lastLogin) > 60000) { a.lastLogin = now; saveAccounts(); } }
    return;
  }
  // only a site you are looking at in a window (a login window, or a fetch
  // window shown for a check), never ad/CDN hosts or hidden fetches
  if (!knownSiteHosts.has(site) || isAdHost(site) || !(visibleSites.get(site) > 0)) return;
  let a = accounts.find((x) => x.partition === 'sources' && x.site === site);
  if (!a) {
    a = { id: 'site:' + site, name: site, site, url: 'https://' + site + '/', partition: 'sources', addedAt: now };
    accounts.push(a);
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('accounts:added', a);
  }
  if (!a.lastLogin || Date.now() - Date.parse(a.lastLogin) > 60000) a.lastLogin = now;
  saveAccounts();
}

ipcMain.handle('accounts:list', () => loadAccounts());
ipcMain.handle('accounts:remove', (_e, id) => {
  loadAccounts();
  accounts = accounts.filter((a) => a.fixed || a.id !== id);
  saveAccounts();
  return accounts;
});
ipcMain.handle('accounts:rename', (_e, id, name) => {
  loadAccounts();
  const a = accounts.find((x) => x.id === id);
  if (a && name) { a.name = String(name).slice(0, 60); saveAccounts(); }
  return accounts;
});

// ---------------------------------------------------------------------------
// Login windows (sessions are saved for later). Plain browser windows; the
// app never drives them. Source-site windows get the ad guard too.
// ---------------------------------------------------------------------------
const LOGIN_URLS = {
  eroscripts: 'https://discuss.eroscripts.com/login',
  patreon: 'https://www.patreon.com/login',
  sources: 'https://chan.sankakucomplex.com/'
};
ipcMain.handle('account:openLogin', async (_e, which, customUrl) => {
  const part = PARTITIONS[which];
  if (!part) return false;
  const url = customUrl || LOGIN_URLS[which];
  if (which === 'sources') rememberSiteHost(url);
  const win = new BrowserWindow({
    width: 1100, height: 850, title: `${APP_TITLE} - log in`,
    webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const site = siteOf(hostOf(url));
  if (which === 'sources') guardWindow(win, url, false);
  // (EroScripts / Patreon windows may open login popups, e.g. "Continue with Google")
  visibleSites.set(site, (visibleSites.get(site) || 0) + 1);
  win.loadURL(url, { userAgent: CHROME_UA });
  win.on('closed', () => {
    visibleSites.set(site, Math.max(0, (visibleSites.get(site) || 1) - 1));
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('accounts:changed', loadAccounts());
  });
  return true;
});

// Read-only status check for any account in the list.
ipcMain.handle('account:status', async (_e, idOrWhich) => {
  loadAccounts();
  const a = accounts.find((x) => x.id === idOrWhich) || accounts.find((x) => x.partition === idOrWhich);
  if (!a) return { loggedIn: false, error: 'Unknown account' };
  try {
    const ses = session.fromPartition(PARTITIONS[a.partition]);
    const cookies = (await ses.cookies.get({})).filter((c) => siteOf(c.domain) === a.site);
    const auth = cookies.filter((c) => AUTH_COOKIE.test(c.name));
    const until = auth.reduce((m, c) => Math.max(m, c.expirationDate || 0), 0);
    const base = { cookies: cookies.length, keptUntil: until ? new Date(until * 1000).toISOString().slice(0, 10) : null };
    if (a.id === 'eroscripts') {
      const r = await ses.fetch('https://discuss.eroscripts.com/session/current.json', { method: 'GET' });
      const j = r.ok ? await r.json() : null;
      return { ...base, loggedIn: !!(j && j.current_user), user: j && j.current_user ? j.current_user.username : null };
    }
    if (a.id === 'patreon') {
      try {
        const r = await ses.fetch('https://www.patreon.com/api/current_user?fields%5Buser%5D=full_name,vanity', { method: 'GET', headers: { Accept: 'application/json' } });
        if (r.ok) {
          const j = await r.json();
          const at = j && j.data && j.data.attributes;
          if (at) return { ...base, loggedIn: true, user: at.vanity || at.full_name };
        }
      } catch { /* fall back to the cookie */ }
      const has = cookies.some((c) => c.name === 'session_id');
      return { ...base, loggedIn: has, user: has ? '(session saved)' : null };
    }
    return { ...base, loggedIn: auth.length > 0, user: null, detail: auth.length ? `${auth.length} login cookie${auth.length === 1 ? '' : 's'}` : null };
  } catch (err) {
    return { loggedIn: false, error: err.message };
  }
});

// Log out of one site (clears just that site's cookies in its session).
ipcMain.handle('account:logout', async (_e, id) => {
  loadAccounts();
  const a = accounts.find((x) => x.id === id);
  if (!a) return false;
  const ses = session.fromPartition(PARTITIONS[a.partition]);
  const cookies = (await ses.cookies.get({})).filter((c) => siteOf(c.domain) === a.site);
  for (const c of cookies) {
    const url = `${c.secure ? 'https' : 'http'}://${c.domain.replace(/^\./, '')}${c.path || '/'}`;
    await ses.cookies.remove(url, c.name).catch(() => {});
  }
  await ses.cookies.flushStore().catch(() => {});
  a.lastLogin = null;
  saveAccounts();
  return true;
});

// ---------------------------------------------------------------------------
// Encoding preview media with ffmpeg. The renderer draws each frame (video +
// stroker) to a canvas and streams JPEG/PNG frames here.
// ---------------------------------------------------------------------------
function ffmpegPath(custom) {
  if (custom && fs.existsSync(custom)) return custom;
  try {
    let p = require('ffmpeg-static');
    if (p) { p = p.replace('app.asar', 'app.asar.unpacked'); if (fs.existsSync(p)) return p; }
  } catch { /* not installed */ }
  return 'ffmpeg';
}
const jobs = new Map();
ipcMain.handle('encode:begin', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'airtb-'));
  const id = path.basename(dir);
  jobs.set(id, { dir, count: 0 });
  return id;
});
ipcMain.handle('encode:frame', async (_e, id, index, arrayBuffer, ext = 'jpg') => {
  const job = jobs.get(id);
  if (!job) throw new Error('Unknown encode job');
  await fsp.writeFile(path.join(job.dir, `f_${String(index).padStart(5, '0')}.${ext}`), Buffer.from(arrayBuffer));
  job.count++;
  job.ext = ext;
  return true;
});
ipcMain.handle('encode:finish', async (_e, id, opts) => {
  const job = jobs.get(id);
  if (!job) throw new Error('Unknown encode job');
  const { fps = 15, format = 'webp', outPath, quality = 70, ffmpeg, gifPalette, webpAnim } = opts;
  await fsp.mkdir(path.dirname(outPath), { recursive: true });
  const input = ['-y', '-framerate', String(fps), '-i', path.join(job.dir, `f_%05d.${job.ext || 'jpg'}`)];
  let args;
  if (format === 'gif' && gifPalette === 'full') {
    // whole-picture motion (Patreon wind): one palette for every pixel, ordered dither
    args = [...input, '-vf', 'split[s0][s1];[s0]palettegen=stats_mode=full:max_colors=160[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0', outPath];
  } else if (format === 'gif') {
    args = [...input, '-vf', 'split[s0][s1];[s0]palettegen=stats_mode=diff:max_colors=200[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', '-loop', '0', outPath];
  } else if (format === 'mp4') {
    args = [...input, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(Math.round(40 - quality / 4)), '-movflags', '+faststart', '-an', outPath];
  } else {
    // webpAnim: frames with see-through parts (the download buttons). Plain libwebp lays every frame over the
    // last one, so half see-through edge pixels pile up color; libwebp_anim replaces each frame properly.
    args = [...input, '-c:v', webpAnim ? 'libwebp_anim' : 'libwebp', '-lossless', '0', '-q:v', String(quality), '-compression_level', '5', '-loop', '0', '-an', outPath];
  }
  const bin = ffmpegPath(ffmpeg);
  const result = await new Promise((resolve) => {
    let stderr = '';
    let proc;
    try { proc = spawn(bin, args, { windowsHide: true }); } catch (err) { resolve({ ok: false, error: err.message }); return; }
    proc.stderr.on('data', d => { stderr += d.toString(); if (stderr.length > 20000) stderr = stderr.slice(-20000); });
    proc.on('error', err => resolve({ ok: false, error: `Could not start ffmpeg (${bin}): ${err.message}` }));
    proc.on('close', code => resolve(code === 0 ? { ok: true } : { ok: false, error: stderr.split('\n').slice(-8).join('\n') }));
  });
  try { await fsp.rm(job.dir, { recursive: true, force: true }); } catch { /* ignore */ }
  jobs.delete(id);
  if (!result.ok) return result;
  const st = await fsp.stat(outPath);
  return { ok: true, outPath, size: st.size };
});
ipcMain.handle('encode:check', async (_e, custom) => {
  const bin = ffmpegPath(custom);
  return new Promise((resolve) => {
    let out = '';
    let proc;
    try { proc = spawn(bin, ['-hide_banner', '-version'], { windowsHide: true }); } catch (err) { resolve({ ok: false, bin, error: err.message }); return; }
    proc.stdout.on('data', d => { out += d.toString(); });
    proc.on('error', err => resolve({ ok: false, bin, error: err.message }));
    proc.on('close', code => resolve({ ok: code === 0, bin, version: out.split('\n')[0] }));
  });
});

// ---------------------------------------------------------------------------
// Posting (LOCKED). Only a dry run exists: the payload is saved locally so the
// output can be reviewed. No network request is made.
// ---------------------------------------------------------------------------
ipcMain.handle('post:submit', async (_e, payload) => {
  if (POSTING_LOCKED) {
    const dir = payload && payload.outputDir ? payload.outputDir : path.join(app.getPath('userData'), 'dry-runs');
    const kind = payload && payload.action === 'edit' ? 'edit' : 'post';
    const file = path.join(dir, `dry-run_${kind}_${payload && payload.target ? payload.target.replace(/[^a-z+]/gi, '') : 'post'}_${Date.now()}.json`);
    try {
      await fsp.mkdir(dir, { recursive: true });
      await fsp.writeFile(file, JSON.stringify(payload, null, 2), 'utf8');
    } catch { /* ignore */ }
    return { ok: false, locked: true, dryRunFile: file, message: 'Posting is locked. Nothing was sent. A dry-run payload was saved locally.' };
  }
  return { ok: false, locked: false, message: 'Use the posting steps (this build posts for real).' };
});

// ---------------------------------------------------------------------------
// Live posting (see posting.js). Each call is started by you confirming a post.
// ---------------------------------------------------------------------------
const posting = require('./posting').create({ partition: PARTITIONS.eroscripts, getMainWin: () => mainWin, isLocked: () => POSTING_LOCKED });
const postLog = (msg) => { try { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('post:log', msg); } catch { /* ignore */ } };
const safe = (fn) => async (_e, ...a) => { try { return await fn(...a); } catch (err) { return { ok: false, error: err.message }; } };
ipcMain.handle('es:whoami', safe(() => posting.whoami()));
ipcMain.handle('es:create', safe((p) => posting.esCreate(p, postLog)));
ipcMain.handle('es:edit', safe((p) => posting.esEdit(p, postLog)));
ipcMain.handle('patreon:typeTags', safe((tags) => posting.patreonTypeTags(tags)));
ipcMain.handle('site:open', safe((site, url) => posting.siteOpen(site, url, (info) => {
  try { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('site:nav', info); } catch { /* ignore */ }
})));
ipcMain.handle('site:typeTags', safe((siteId, tags, sep) => posting.siteTypeTags(siteId, tags, sep)));
ipcMain.handle('patreon:open', safe((url) => posting.patreonOpen(url, (info) => {
  try { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('patreon:nav', info); } catch { /* ignore */ }
})));
