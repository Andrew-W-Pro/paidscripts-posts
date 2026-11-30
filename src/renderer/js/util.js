// Shared helpers (classic script; everything hangs off window.AIR)
window.AIR = window.AIR || {};
(function (AIR) {
  const U = {};

  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  U.esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  U.el = (tag, attrs = {}, ...children) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
    return e;
  };

  U.basename = (p) => String(p || '').split(/[\\/]/).pop();
  U.dirname = (p) => { const s = String(p || ''); const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\')); return i >= 0 ? s.slice(0, i) : ''; };
  U.sep = (p) => (String(p || '').includes('\\') ? '\\' : '/');
  U.join = (dir, ...parts) => { const s = U.sep(dir); return [String(dir).replace(/[\\/]+$/, ''), ...parts].join(s); };
  U.stripExt = (name) => String(name || '').replace(/\.[^.]+$/, '');
  U.ext = (name) => { const m = /\.([^.\\/]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };

  U.mediaUrl = (absPath) => 'airmedia://f/' + encodeURIComponent(absPath);
  // a source site's video or picture, streamed read-only through the main process
  // a file uploaded to EroScripts (upload://abc.png), shown with your EroScripts login
  U.esUploadUrl = (short) => (/^upload:\/\/[A-Za-z0-9]+\.\w+$/.test(short || '') ? 'airremote://v/' + encodeURIComponent('https://discuss.eroscripts.com/uploads/short-url/' + short.slice(9)) + '?ses=eroscripts' : '');
  U.remoteUrl = (url, referer) => 'airremote://v/' + encodeURIComponent(url) + (referer ? '?ref=' + encodeURIComponent(referer) : '');

  U.fmtTime = (sec, withMs = false) => {
    if (!isFinite(sec)) return '--:--';
    sec = Math.max(0, sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    const core = (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
    return withMs ? core + '.' + String(ms).padStart(3, '0') : core;
  };
  U.parseTime = (txt) => {
    if (typeof txt === 'number') return txt;
    const parts = String(txt || '').trim().split(':').map(Number);
    if (parts.some(isNaN)) return NaN;
    return parts.reduce((acc, v) => acc * 60 + v, 0);
  };
  U.fmtBytes = (n) => (n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB');

  U.titleCase = (s) => String(s || '').replace(/\b([a-z])([a-z']*)/g, (m, a, b) => a.toUpperCase() + b);
  U.smartCase = (s) => (s && s === s.toLowerCase() && /[a-z]/.test(s) ? U.titleCase(s) : s);
  U.slug = (s) => String(s || '').toLowerCase().trim().replace(/[_\s]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  U.norm = (s) => String(s || '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  U.uniq = (arr) => Array.from(new Set(arr.filter((x) => x != null && x !== '')));
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.deepClone = (o) => JSON.parse(JSON.stringify(o));
  U.listJoin = (arr, sep = ', ') => (arr || []).filter(Boolean).join(sep);

  U.canvasToBuffer = (canvas, type = 'image/jpeg', quality = 0.9) => new Promise((res, rej) => {
    canvas.toBlob((b) => (b ? b.arrayBuffer().then(res, rej) : rej(new Error('toBlob failed'))), type, quality);
  });

  U.toast = (msg, kind = 'info', ms = 3500) => {
    let host = document.getElementById('toasts');
    if (!host) { host = U.el('div', { id: 'toasts' }); document.body.appendChild(host); }
    const t = U.el('div', { class: 'toast toast-' + kind }, msg);
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  };

  AIR.U = U;
})(window.AIR);
