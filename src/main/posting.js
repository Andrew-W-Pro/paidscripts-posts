// Posting: EroScripts (Discourse) for real, Patreon and other sites (Payhip, Ko-fi...) as guided windows.
// (Paidscripts.fun is posted to from main.js, with the Post tool key.)
//
// EroScripts: requests run inside a hidden window on discuss.eroscripts.com
// with your saved login, exactly like the forum's own web page does them
// (the CSRF token, cookies and Cloudflare all behave as they do in a browser).
// Only these calls are made:
//   GET  /session/current.json   who is logged in
//   GET  /session/csrf           the form token
//   POST /uploads.json           one per picture, clip and funscript
//   POST /posts.json             the new topic
//   PUT  /posts/<id>.json        edit the first post (adds the Patreon link)
//   PUT  /t/-/<id>.json          edit title / category / tags (Edit tab)
//
// Patreon has no API for making posts, so Patreon is never posted to from
// here. The app opens Patreon's editor in a window with your Patreon login
// and puts the text on the clipboard; you paste and publish it yourself, and
// the app picks up the new post's link from that window.
const { BrowserWindow, app } = require('electron');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const ES = 'https://discuss.eroscripts.com';
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', funscript: 'application/octet-stream', json: 'application/json'
};
const MAX_UPLOAD = 100 * 1048576;

// runs in the EroScripts page
const PAGE_CALL = async (a) => {
  const H = { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' };
  if (a.method && a.method !== 'GET') {
    if (!window.__airCsrf) {
      const c = await fetch('/session/csrf', { headers: H, credentials: 'same-origin' });
      window.__airCsrf = (await c.json()).csrf;
    }
    H['X-CSRF-Token'] = window.__airCsrf;
  }
  let body;
  if (a.file) {
    const blob = await (await fetch('data:' + a.file.type + ';base64,' + a.file.b64)).blob();
    body = new FormData();
    for (const [k, v] of Object.entries(a.fields || {})) body.append(k, v);
    body.append('file', new File([blob], a.file.name, { type: a.file.type }));
  } else if (a.json) {
    body = JSON.stringify(a.json);
    H['Content-Type'] = 'application/json';
  }
  const r = await fetch(a.path, { method: a.method || 'GET', headers: H, body, credentials: 'same-origin' });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, json, text: json ? null : text.slice(0, 400) };
};

function errText(r) {
  if (!r) return 'No response';
  const j = r.json || {};
  if (Array.isArray(j.errors) && j.errors.length) return j.errors.join(' ');
  if (j.error) return String(j.error);
  if (r.status === 403) return 'Not allowed (403). Are you logged in to EroScripts in this app?';
  if (r.status === 429) return 'EroScripts is rate limiting (429). Wait a minute and try again.';
  return `HTTP ${r.status}${r.text ? ': ' + r.text.slice(0, 160) : ''}`;
}

function create({ partition, getMainWin, isLocked }) {
  let esWin = null;
  async function esWindow() {
    if (esWin && !esWin.isDestroyed()) return esWin;
    esWin = new BrowserWindow({ show: false, width: 1000, height: 800, webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true } });
    esWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    esWin.on('closed', () => { esWin = null; });
    try { await esWin.loadURL(ES + '/srv/status'); } catch { /* still on the EroScripts origin */ }
    return esWin;
  }
  const call = async (a) => {
    const w = await esWindow();
    return w.webContents.executeJavaScript(`(${PAGE_CALL.toString()})(${JSON.stringify(a)})`, true);
  };
  const guard = () => { if (isLocked()) throw new Error('Posting is locked in this build.'); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // EroScripts limits how fast uploads and posts can be made ("You've
  // performed this action too many times. Please wait 4 seconds"). When it
  // says so, wait as long as it asks and try again.
  function rateWait(r) {
    if (!r || r.ok) return 0;
    const j = r.json || {};
    const txt = errText(r);
    if (r.status !== 429 && !/too many times|wait \d+ second/i.test(txt)) return 0;
    const ask = Number((j.extras && j.extras.wait_seconds) || (/wait (\d+) second/i.exec(txt) || [])[1] || (/(\d+) minute/i.exec(txt) ? 60 * Number(/(\d+) minute/i.exec(txt)[1]) : 0)) || 5;
    return Math.min(ask, 300);
  }
  // keeps waiting as long as EroScripts asks (up to 15 minutes in all)
  async function callPatiently(a, log, what) {
    const started = Date.now();
    for (;;) {
      const r = await call(a);
      const wait = rateWait(r);
      if (!wait) return r;
      if (Date.now() - started > 15 * 60000) return r;
      log(`EroScripts asked to slow down${what ? ' (' + what + ')' : ''}: waiting ${wait + 2} s, then trying again (it limits how many files an account can upload per minute)`);
      await sleep((wait + 2) * 1000);
    }
  }
  // Files already on EroScripts (by their content) aren't uploaded again:
  // the Tides icon and your avatar after the first post, and everything when
  // a post is tried a second time. Kept on disk for a day (EroScripts removes
  // uploads that never made it into a post after a while).
  const CACHE_FILE = () => path.join(app.getPath('userData'), 'eroscripts-uploads.json');
  const DAY = 24 * 3600 * 1000;
  let uploaded = null;
  async function loadUploaded() {
    if (uploaded) return uploaded;
    try { uploaded = JSON.parse(await fsp.readFile(CACHE_FILE(), 'utf8')) || {}; } catch { uploaded = {}; }
    return uploaded;
  }
  async function rememberUpload(hash, short, posted) {
    const c = await loadUploaded();
    c[hash] = { short, at: Date.now(), posted: !!(posted || (c[hash] && c[hash].posted)) };
    try { await fsp.writeFile(CACHE_FILE(), JSON.stringify(c, null, 1), 'utf8'); } catch { /* ignore */ }
  }
  // after a topic is made, its uploads stay on EroScripts for good
  async function markPosted(shorts) {
    const c = await loadUploaded();
    for (const v of Object.values(c)) if (shorts.includes(v.short)) v.posted = true;
    try { await fsp.writeFile(CACHE_FILE(), JSON.stringify(c, null, 1), 'utf8'); } catch { /* ignore */ }
  }

  async function whoami() {
    const r = await call({ path: '/session/current.json' });
    const u = r.json && r.json.current_user;
    return u ? { ok: true, username: u.username } : { ok: false, error: 'Not logged in to EroScripts in this app (Accounts › EroScripts › Log in).' };
  }

  async function uploadOne(u, log) {
    const st = await fsp.stat(u.path);
    if (st.size > MAX_UPLOAD) throw new Error(`${path.basename(u.path)} is ${(st.size / 1048576).toFixed(1)} MB, too large to upload`);
    const name = path.basename(u.path);
    const buf = await fsp.readFile(u.path);
    const hash = crypto.createHash('sha1').update(buf).digest('hex');
    const c = await loadUploaded();
    const hit = c[hash];
    if (hit && (hit.posted || Date.now() - hit.at < DAY)) { log(`Already on EroScripts: ${name}`); return hit.short; }
    const ext = (name.split('.').pop() || '').toLowerCase();
    const b64 = buf.toString('base64');
    log(`Uploading ${name} (${(st.size / 1024).toFixed(0)} KB)`);
    const r = await callPatiently({ path: '/uploads.json', method: 'POST', fields: { type: 'composer', synchronous: 'true' }, file: { name, type: MIME[ext] || 'application/octet-stream', b64 } }, log, name);
    if (!r.ok || !r.json || !r.json.short_url) throw new Error(`Upload of ${name} failed: ${errText(r)}`);
    await rememberUpload(hash, r.json.short_url);
    await sleep(600); // a little space between uploads
    return r.json.short_url;
  }

  // payload: { title, category:{id}, tags[], raw, uploads:[{placeholder,path}] }
  async function esCreate(p, log = () => {}) {
    guard();
    const me = await whoami();
    if (!me.ok) return me;
    log(`Paidscripts Posts ${app.getVersion()}: logged in to EroScripts as ${me.username}`);
    const map = {};
    const byPath = {};
    for (const u of p.uploads || []) {
      if (!u || !u.placeholder || !u.path || map[u.placeholder]) continue;
      if (!p.raw.includes(u.placeholder)) continue; // not used in this topic
      map[u.placeholder] = byPath[u.path] || (byPath[u.path] = await uploadOne(u, log));
    }
    let raw = p.raw;
    for (const [ph, short] of Object.entries(map)) raw = raw.split(ph).join(short);
    const left = raw.match(/upload:\/\/pending\/[^)\s]+/);
    if (left) return { ok: false, error: `A file in the topic has no upload: ${decodeURIComponent(left[0].slice(17))}. Render the media first.`, uploads: map };
    if (/PENDING-(EROSCRIPTS|MEGA|PATREON|AIRSCRIPTS|PAIDSCRIPTS)/.test(raw)) return { ok: false, error: 'The topic still has a placeholder link in it, so nothing was posted.', uploads: map };
    log('Creating the topic');
    const r = await callPatiently({ path: '/posts.json', method: 'POST', json: { title: p.title, raw, category: p.category && p.category.id, tags: p.tags || [], archetype: 'regular' } }, log, 'new topic');
    if (!r.ok) return { ok: false, error: 'EroScripts refused the topic: ' + errText(r), uploads: map };
    const j = r.json || {};
    if (j.action === 'enqueued' || (!j.topic_id && j.pending_post)) await markPosted(Object.values(map));
    if (j.action === 'enqueued' || (!j.topic_id && j.pending_post)) return { ok: true, queued: true, raw, uploads: map, message: 'The topic is waiting for a moderator to approve it.' };
    if (!j.topic_id) return { ok: false, error: 'EroScripts answered without a topic: ' + errText(r), uploads: map };
    await markPosted(Object.values(map));
    const topicUrl = `${ES}/t/${j.topic_slug || 'topic'}/${j.topic_id}`;
    log('Topic created: ' + topicUrl);
    return { ok: true, topicUrl, topicId: j.topic_id, postId: j.id, raw, uploads: map };
  }

  // { postId, topicId, raw, editReason, title?, categoryId?, tags?, uploads?:[{placeholder,path}] }
  // New files in the text (added scripts, speed lines, site logos) are uploaded first.
  async function esEdit(p, log = () => {}) {
    guard();
    const me = await whoami();
    if (!me.ok) return me;
    const map = {};
    if (p.raw != null && Array.isArray(p.uploads)) {
      const byPath = {};
      for (const u of p.uploads) {
        if (!u || !u.placeholder || !u.path || map[u.placeholder] || !p.raw.includes(u.placeholder)) continue;
        try { map[u.placeholder] = byPath[u.path] || (byPath[u.path] = await uploadOne(u, log)); }
        catch (err) { return { ok: false, error: err.message + '. Nothing was changed.' }; }
      }
      let raw = p.raw;
      for (const [ph, short] of Object.entries(map)) raw = raw.split(ph).join(short);
      p = { ...p, raw };
    }
    if (p.raw != null) {
      if (/upload:\/\/pending\/|PENDING-(EROSCRIPTS|MEGA|PATREON|AIRSCRIPTS|PAIDSCRIPTS)/.test(p.raw)) return { ok: false, error: 'The new text still has a placeholder in it, so nothing was changed.' };
      log('Saving the post text');
      const r = await callPatiently({ path: `/posts/${Number(p.postId)}.json`, method: 'PUT', json: { post: { raw: p.raw, edit_reason: p.editReason || '' } } }, log, 'edit');
      if (!r.ok) return { ok: false, error: 'Could not save the post: ' + errText(r) };
      if (Object.keys(map).length) await markPosted(Object.values(map));
    }
    if (p.topicId && (p.title || p.categoryId || Array.isArray(p.tags))) {
      log('Saving the title, category and tags');
      const body = {};
      if (p.title) body.title = p.title;
      if (p.categoryId) body.category_id = Number(p.categoryId);
      if (Array.isArray(p.tags)) body.tags = p.tags;
      const r = await callPatiently({ path: `/t/-/${Number(p.topicId)}.json`, method: 'PUT', json: body }, log, 'title and tags');
      if (!r.ok) return { ok: false, error: 'Could not save the title or tags: ' + errText(r) };
    }
    return { ok: true, raw: p.raw, uploads: map };
  }

  // ---- Patreon: a normal window with the Patreon login; you post by hand ----
  let ptWin = null;
  function patreonOpen(url, onUrl) {
    guard();
    if (typeof url !== 'string' || !/^https:\/\/(www\.)?patreon\.com\//.test(url)) throw new Error('Not a Patreon link');
    if (!ptWin || ptWin.isDestroyed()) {
      ptWin = new BrowserWindow({ width: 1280, height: 900, title: 'Patreon', parent: undefined, webPreferences: { partition: 'persist:patreon', contextIsolation: true, nodeIntegration: false, sandbox: true } });
      ptWin.on('closed', () => { ptWin = null; onUrl({ closed: true }); });
      const tell = (_e, u) => onUrl({ url: u });
      ptWin.webContents.on('did-navigate', tell);
      ptWin.webContents.on('did-navigate-in-page', tell);
      ptWin.webContents.setWindowOpenHandler(({ url: u }) => {
        if (/^https:\/\/(www\.)?patreon\.com\//.test(u)) { ptWin.loadURL(u); }
        return { action: 'deny' };
      });
    }
    ptWin.loadURL(url);
    ptWin.show(); ptWin.focus();
    return { ok: true };
  }

  // Types each tag into whatever box has focus in the Patreon window, pressing
  // Enter after each one (pasting a list only makes one tag there).
  async function patreonTypeTags(tags) {
    if (!ptWin || ptWin.isDestroyed()) return { ok: false, error: 'Open the Patreon editor first.' };
    const list = (Array.isArray(tags) ? tags : []).map((t) => String(t).trim()).filter(Boolean).slice(0, 50);
    const wc = ptWin.webContents;
    const focused = await wc.executeJavaScript('(() => { const a = document.activeElement; return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable); })()', true).catch(() => false);
    if (!focused) return { ok: false, error: 'Click in Patreon\'s tag box first (More settings › Tags), then try again.' };
    ptWin.focus();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const t of list) {
      await wc.insertText(t);
      await wait(80);
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
      wc.sendInputEvent({ type: 'char', keyCode: '\r' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
      await wait(180);
    }
    return { ok: true, count: list.length };
  }

  // ---- Other sites (Payhip, Ko-fi, Gumroad, anything): like Patreon, a window with that site's own
  // login (kept apart per site) where you make the post by hand; the app copies each part for you and
  // reads the new post's link from the window. site: { id, name, newPostUrl }
  const siteWins = new Map();
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
  // the site's own pages, and the pages of the company behind it (a login can hop to e.g. accounts.<site>)
  const sameSite = (u, home) => { const h = hostOf(u); return !!h && !!home && (h === home || h.endsWith('.' + home) || home.endsWith('.' + h)); };
  function siteOpen(site, url, onUrl) {
    guard();
    const id = String((site && site.id) || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
    if (!id) throw new Error('This site has no id (Settings › Other sites)');
    const target = String(url || (site && site.newPostUrl) || '');
    if (!/^https:\/\//i.test(target)) throw new Error(`Set the "new post" address for ${(site && site.name) || 'this site'} in Settings › Other sites (it must start with https://)`);
    const home = hostOf(target);
    let w = siteWins.get(id);
    if (!w || w.isDestroyed()) {
      w = new BrowserWindow({ width: 1280, height: 900, title: (site && site.name) || 'Post', webPreferences: { partition: 'persist:site-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true } });
      siteWins.set(id, w);
      w.on('closed', () => { siteWins.delete(id); onUrl({ site: id, closed: true }); });
      const tell = (_e, u) => onUrl({ site: id, url: u });
      w.webContents.on('did-navigate', tell);
      w.webContents.on('did-navigate-in-page', tell);
      // a link that opens a new window stays in this window when it's the same site; anything else is not opened
      w.webContents.setWindowOpenHandler(({ url: u }) => { if (sameSite(u, home) || /^https:\/\//i.test(u)) w.loadURL(u); return { action: 'deny' }; });
    }
    w.loadURL(target);
    w.show(); w.focus();
    return { ok: true };
  }
  // types each tag into whatever box has focus in that site's window, pressing Enter after each one
  async function siteTypeTags(siteId, tags, sep) {
    const w = siteWins.get(String(siteId || '').toLowerCase());
    if (!w || w.isDestroyed()) return { ok: false, error: 'Open the site\'s editor first.' };
    const list = (Array.isArray(tags) ? tags : []).map((t) => String(t).trim()).filter(Boolean).slice(0, 50);
    const wc = w.webContents;
    const focused = await wc.executeJavaScript('(() => { const a = document.activeElement; return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable); })()', true).catch(() => false);
    if (!focused) return { ok: false, error: 'Click in the site\'s tag box first, then try again.' };
    w.focus();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // some sites take tags as one line with commas between: type that instead
    if (sep === 'comma') { await wc.insertText(list.join(', ')); return { ok: true, count: list.length }; }
    for (const t of list) {
      await wc.insertText(t);
      await wait(80);
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
      wc.sendInputEvent({ type: 'char', keyCode: '\r' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
      await wait(180);
    }
    return { ok: true, count: list.length };
  }

  return { whoami, esCreate, esEdit, patreonOpen, patreonTypeTags, siteOpen, siteTypeTags, getMainWin };
}

module.exports = { create };
