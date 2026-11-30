// Paidscripts Posts - renderer app
(function (AIR) {
  const { U, Sites, Tags, Funscript: F, Gfx: G, Render: R, Markdown: MD } = AIR;
  const { $, $$, el, esc } = U;
  const api = window.api;

  const VIDEO_EXT = ['mp4', 'webm', 'mkv', 'mov', 'm4v'];
  const PENDING = { patreon: 'PENDING-PATREON-POST-URL', es: 'PENDING-EROSCRIPTS-TOPIC-URL', mega: 'PENDING-MEGA-URL', gate: 'PENDING-AIRSCRIPTS-PAGE', ps: 'PENDING-PAIDSCRIPTS-POST' };
  const DEVICE_LIKE = new Set(['the-handy-2', 'osr6', 'funsr-pro', 'sr-mini', 'funsr', 'funosr', 'handy-2', 'thehandy', 'fleshlight', 'onahole', 'sleeve', 'lovense', 'hismith', 'satisfyer', 'buttplug', 'cubilink', 'vacuglide-2', 'teledong', 'g90ak', 'solcae-pro', 'nipple-toy-cdr01', 'machine', 'toy', 'sex-toys', 'doll', 'robot', 'mount', 'vesa', 'gamepad', 'restim', 'e-stim']);
  const COMMON_DEVICES = ['sr6', 'osr2', 'the-handy', 'the-handy-2-pro', 'keon', 'ssr1', 'funsr-pro', 'sr-mini'];

  let settings = null;
  const TIDES_ICON = 'paidscripts-icon-small.png'; // (older templates' "Made with" icon)
  const DISCORD_AVATAR = 'paidscripts-icon-small.png'; // (older templates)
  const FUNLOCK_ICON = 'funlock-small.png'; // the .funlock logo, under 100 px so EroScripts shows it inline
  const AIR_ICON = 'paidscripts-icon-small.png'; // under 100 px, so EroScripts shows it inline (no lightbox)
  const mdEsc = (t) => String(t || '').replace(/([[\]])/g, '\\$1'); // brackets in titles would break [link](url)

  // ---- post library: earlier posts (title, mode, EroScripts link, thumbnail) ----
  let library = [];
  const recentName = (r) => `recent_${r.id}${((r.thumbPath || '').match(/\.\w+$/) || ['.webp'])[0]}`;
  const uploadedLocal = {}; // upload:// link -> local copy, for the preview
  function libraryUploads() {
    S.uploads[TIDES_ICON] = U.mediaUrl(U.join(appInfo.assetsDir, TIDES_ICON));
    S.uploads[DISCORD_AVATAR] = U.mediaUrl(U.join(appInfo.assetsDir, DISCORD_AVATAR));
    S.uploads[AIR_ICON] = U.mediaUrl(U.join(appInfo.assetsDir, AIR_ICON));
    S.uploads[FUNLOCK_ICON] = U.mediaUrl(U.join(appInfo.assetsDir, FUNLOCK_ICON));
    if (settings) logoUploads();
    for (const r of library) if (r.thumbPath) {
      S.uploads[recentName(r)] = U.mediaUrl(r.thumbPath);
      if (r.thumbUpload) uploadedLocal[r.thumbUpload] = U.mediaUrl(r.thumbPath); // preview shows the local copy
    }
  }
  async function reloadLibrary() {
    library = ((await api.loadRecords()) || []).filter((r) => r && r.id);
    libraryUploads();
    if (initDone) refreshAll();
  }
  let initDone = false;
  // The earlier posts shown at the bottom, in this order and never twice: the newest few with this
  // post's theme, then with its first sub-badge, then the newest of the same kind (free / paid).
  // The theme and sub-badge sections take the same kind first, then the other kind to fill up.
  function recommendRecords() {
    const mode = S.post.mode, cur = (S.post.esTopicUrl || '').trim();
    const pool = library.filter((r) => r.esUrl && (r.thumbPath || r.thumbUpload) && r.esUrl !== cur)
      .sort((a, b) => String(b.postedAt || '').localeCompare(String(a.postedAt || '')));
    const sameFirst = (list) => [...list.filter((r) => r.mode === mode), ...list.filter((r) => r.mode !== mode)];
    const used = new Set();
    const take = (list, n) => { const out = []; for (const r of list) { if (out.length >= n) break; const k = r.id || r.esUrl; if (used.has(k)) continue; used.add(k); out.push(r); } return out; };
    const n = Number(settings.badgeRecCount) || 3;
    const t = postTheme(), sub = postSubs()[0] || null;
    const theme = t ? take(sameFirst(pool.filter((r) => r.theme === t.id)), n) : [];
    const subR = sub ? take(sameFirst(pool.filter((r) => (r.subs || []).includes(sub.id))), n) : [];
    const recent = take(pool.filter((r) => r.mode === mode), settings.recentCount || 6);
    return { theme, sub: subR, recent, t, subBadge: sub, all: [...theme, ...subR, ...recent] };
  }
  const recentRecords = () => recommendRecords().recent;
  const recItem = (r) => ({ title: r.title, titleMd: mdEsc(r.title), alt: String(r.title || '').replace(/[[\]|]/g, '').trim(), url: r.esUrl, src: r.thumbUpload || mediaSrc(recentName(r)), w: 200, h: 140 });
  function recentPosts() { return recentRecords().map(recItem); }
  // "More <theme> scripts" and "More <sub-badge> scripts", in their colors, above the recent posts
  function badgeRecsMd(R) {
    const out = [];
    // a picture opens its EroScripts post; the line under the heading opens the badge's page on the download site
    const sect = (color, title, list, url, what) => {
      if (!list.length) return;
      // (a plain link: EroScripts doesn't color a link's text, and a [color] tag inside a link breaks it)
      const how = url ? `[size=2]Click a picture for its EroScripts post, or **[see every ${what} script in my library](${url})**[/size]\n` : '';
      out.push(`### [color=${color}]${title}[/color]\n${how}${recentPostsMd(list.map(recItem)).trim()}`);
    };
    if (R.t) sect(R.t.color, `More ${mdEsc(R.t.name)} scripts${R.t.emoji ? ' ' + R.t.emoji : ''}`, R.theme, badgeUrl('theme', R.t.id), `${mdEsc(R.t.name)}${R.t.emoji ? ' ' + R.t.emoji : ''}`);
    if (R.subBadge) sect(R.subBadge.color, `More ${mdEsc(subLabel(R.subBadge))} scripts`, R.sub, badgeUrl('sub', R.subBadge.id), mdEsc(subLabel(R.subBadge)));
    return out.join('\n\n');
  }
  // ===========================================================================
  // Badges: the post's theme (a holiday or season), sub-badges (what's in it) and stroke style
  // ===========================================================================
  // The theme shows at the top of both posts in its own color, and the topic's section headings
  // take that color too. Themes are suggested from a little before their date until a few days after
  // (Settings › Badges › days after). The sub-badges can be picked any time of the year.
  const STROKE_STYLES = {
    full: { id: 'full', name: 'Full strokes', emoji: '💪', color: '#1FA89A', note: 'deep strokes that use the whole range' },
    accurate: { id: 'accurate', name: 'Motion-accurate', emoji: '🎯', color: '#8E6CD8', note: 'follows the motion on screen, so the depth changes with it' }
  };
  const themeList = () => (Array.isArray(settings.themes) ? settings.themes : []).filter((t) => t && t.id && t.name);
  const subList = () => (Array.isArray(settings.subBadges) ? settings.subBadges : []).filter((t) => t && t.id && t.name);
  const themeById = (id) => themeList().find((t) => t.id === id) || null;
  const subById = (id) => subList().find((t) => t.id === id) || null;
  const themeLabel = (t) => `${t.name}${t.tagline ? ', ' + t.tagline : ''}${t.emoji ? ' ' + t.emoji : ''}`;
  const subLabel = (b) => `${b.emoji ? b.emoji + ' ' : ''}${b.name}`;
  const badgeId = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'badge-' + Date.now().toString(36);
  function easterDate(y) { // Gregorian (Meeus/Jones/Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }
  function thanksgivingDate(y) { const d = new Date(y, 10, 1); const first = 1 + ((4 - d.getDay() + 7) % 7); return new Date(y, 10, first + 21); }
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  // [start, end] of a theme in a year (its holiday date or its from/to days), null = any time (never suggested)
  function themeWindow(t, y) {
    if (t.rule === 'easter') { const e = easterDate(y); return [addDays(e, -(t.before != null ? t.before : 14)), e]; }
    if (t.rule === 'thanksgiving') { const d = thanksgivingDate(y); return [addDays(d, -(t.before != null ? t.before : 24)), d]; }
    const md = (v) => { const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(v || '').trim()); return m ? [Number(m[1]) - 1, Number(m[2])] : null; };
    const a = md(t.from), b = md(t.to);
    if (!a || !b) return null;
    const start = new Date(y, a[0], a[1]);
    let end = new Date(y, b[0], b[1]);
    if (end < start) end = new Date(y + 1, b[0], b[1]); // e.g. Dec 26 to Jan 7
    return [start, end];
  }
  function themeSuggested(t, now = new Date()) {
    const lag = Number(settings.themeLagDays != null ? settings.themeLagDays : 7) || 0;
    for (const y of [now.getFullYear() - 1, now.getFullYear()]) {
      const w = themeWindow(t, y);
      if (!w) continue;
      const end = addDays(w[1], lag); end.setHours(23, 59, 59);
      if (now >= w[0] && now <= end) return true;
    }
    return false;
  }
  const suggestedThemes = () => themeList().filter((t) => themeSuggested(t));
  // the sub-badges this video's tags point to (each badge's keywords), and the theme's own
  function suggestedSubs() {
    const words = [];
    for (const g of Tags.GROUPS) for (const c of S.chips[g] || []) if (c.on) words.push(String(c.text).toLowerCase());
    words.push(...(S.rawTerms || []).map((x) => String(x).toLowerCase()), String(S.meta.title || '').toLowerCase());
    const t = themeById(S.post.theme);
    return subList().filter((b) => (b.match || []).some((k) => k && words.some((w) => w.includes(String(k).toLowerCase())))
      || (t && (b.themes || []).includes(t.id)));
  }
  // stroke style: the share of strokes that use most of the range (on the stroke axis the previews use)
  const strokeCache = new WeakMap();
  function strokeStats() {
    const ax = S.axes && S.axes.stroke;
    if (!ax || !ax.actions || ax.actions.length < 10) return null;
    if (strokeCache.has(ax)) return strokeCache.get(ax);
    const a = ax.actions;
    const turns = [a[0].pos];
    let dir = 0;
    for (let i = 1; i < a.length; i++) {
      const d = Math.sign(a[i].pos - a[i - 1].pos);
      if (!d) continue;
      if (dir && d !== dir) turns.push(a[i - 1].pos);
      dir = d;
    }
    turns.push(a[a.length - 1].pos);
    const amps = [];
    for (let i = 1; i < turns.length; i++) { const v = Math.abs(turns[i] - turns[i - 1]); if (v >= 5) amps.push(v); }
    const full = amps.filter((v) => v >= (settings.fullStrokeMin || 75)).length;
    const out = amps.length ? { n: amps.length, share: full / amps.length } : null;
    strokeCache.set(ax, out);
    return out;
  }
  function strokeAuto() { const st = strokeStats(); if (!st || st.n < 20) return null; return st.share >= (settings.fullStrokeShare || 0.6) ? 'full' : 'accurate'; }
  function strokeStyleId() {
    const v = S.post.strokeStyle || 'auto';
    if (v === 'none') return null;
    if (v === 'auto') return S.collection ? null : strokeAuto();
    return STROKE_STYLES[v] ? v : null;
  }
  // each badge's page (your library showing every script with it), from Settings › Badges
  function badgeUrl(kind, id) {
    const bp = settings.badgePages || {};
    const lib = String((settings.library && settings.library.url) || '').replace(/\/+$/, '');
    let site = ''; try { site = new URL(lib).origin; } catch { /* no library address */ }
    if (bp.on === false || !id || !bp[kind] || !site) return '';
    return String(bp[kind]).replace('{site}', site).replace('{library}', lib).replace('{id}', encodeURIComponent(id));
  }
  // ---- badge pages on MegaNavy: a new or changed badge gets its page right away (POST /api/badges),
  // and the dashboard's Badge pages editor opens from here to dress it up
  const mnReady = () => !!(settings.meganavy && settings.meganavy.on && settings.meganavy.url && settings.meganavy.token);
  const badgeEditUrl = (kind, id) => `${String(settings.meganavy.url || '').replace(/\/+$/, '')}/badge-pages/${kind}/${encodeURIComponent(id)}`;
  const badgeOut = (b, theme) => ({ id: b.id, name: b.name, emoji: b.emoji || '', color: b.color || '', ...(theme ? { tagline: b.tagline || '' } : {}) });
  // themes / subs: the badges to make pages for (all of them when left out). quiet: no toast unless it fails
  async function sendBadgePages(themes, subs, quiet) {
    if (!mnReady()) { if (!quiet) U.toast('Turn MegaNavy on and set its address and token (Settings › MegaNavy) to make badge pages', 'warn', 7000); return null; }
    const mn = settings.meganavy;
    const r = await api.meganavyBadges({ url: mn.url, token: mn.token, themes: (themes || themeList()).map((t) => badgeOut(t, true)), subs: (subs || subList()).map((b) => badgeOut(b, false)) });
    if (!r.ok) { U.toast('Badge pages: ' + r.error, r.missing ? 'warn' : 'err', 9000); return r; }
    if (!quiet) U.toast(`${r.count} badge page${r.count === 1 ? '' : 's'} on the download site ready to customize (dashboard › Badge pages)`, 'ok', 6000);
    return r;
  }
  function openBadgeEditor(kind, id) {
    if (!mnReady()) { U.toast('Set MegaNavy up first (Settings › MegaNavy)', 'warn'); return; }
    api.openExternal(badgeEditUrl(kind, id));
  }
  const linkTo = (text, url) => (url ? `[${text}](${url})` : text);
  const postTheme = () => themeById(S.post.theme);
  const postSubs = () => (S.post.subBadges || []).map(subById).filter(Boolean);
  // the badge lines at the top of a post
  function badgesMd() { return badgesMdFor({ theme: S.post.theme, subs: S.post.subBadges, stroke: strokeStyleId() }); }
  // sel: { theme: id, subs: [ids], stroke: 'full' | 'accurate' | null }
  function badgesMdFor(sel) {
    const t = themeById(sel && sel.theme), subs = ((sel && sel.subs) || []).map(subById).filter(Boolean), st = STROKE_STYLES[sel && sel.stroke] || null;
    if (!t && !subs.length && !st) return '';
    const lines = [];
    // each badge links to its page on the download site (every script with it)
    // The badges in their colors, then one line of plain links to their pages. EroScripts can't put a
    // [color] tag inside a link (it shows the raw text) and colors every link its own way, so the colored
    // badges themselves aren't links.
    if (t) lines.push(`[size=5][color=${t.color}]**${mdEsc(t.name)}**${t.tagline ? ', ' + mdEsc(t.tagline) : ''}${t.emoji ? ' ' + t.emoji : ''}[/color][/size]`);
    const chips = subs.map((b) => `[color=${b.color}]**${b.emoji ? b.emoji + ' ' : ''}${mdEsc(b.name)}**[/color]`);
    if (st) chips.push(`[color=${st.color}]**${st.emoji} ${st.name}**[/color]`);
    if (chips.length) lines.push(chips.join('  ·  '));
    if (st) lines.push(`[size=2][color=${st.color}]${st.name}: ${st.note}[/color][/size]`);
    const links = [t && badgeUrl('theme', t.id) ? linkTo(`${mdEsc(t.name)}${t.emoji ? ' ' + t.emoji : ''}`, badgeUrl('theme', t.id)) : '',
      ...subs.map((b) => (badgeUrl('sub', b.id) ? linkTo(mdEsc(subLabel(b)), badgeUrl('sub', b.id)) : '')),
      st && badgeUrl('stroke', st.id) ? linkTo(`${st.emoji} ${st.name}`, badgeUrl('stroke', st.id)) : ''].filter(Boolean);
    if (links.length) lines.push(`[size=2]See them all in my library: ${links.join(' · ')}[/size]`);
    return `[center]${lines.join('\n')}[/center]`;
  }
  // the theme's color on the topic's headings and accents (instead of the usual light blue)
  function themeRecolor(md) {
    const t = postTheme();
    if (!t || !t.color || settings.themeColorSections === false) return md;
    const acc = dzAccent();
    return md.split('[color=#3ABEF9]').join(`[color=${t.color}]`).split(`[color=${acc}]`).join(`[color=${t.color}]`);
  }
  // for MegaNavy (its library filters and colors)
  function badgesPayload() { return badgesPayloadFor({ theme: S.post.theme, subs: S.post.subBadges, stroke: strokeStyleId() }); }
  function badgesPayloadFor(sel) {
    const t = themeById(sel && sel.theme), st = STROKE_STYLES[sel && sel.stroke] || null;
    const pick = (b) => ({ id: b.id, name: b.name, emoji: b.emoji || '', color: b.color || '' });
    return { theme: t ? { ...pick(t), tagline: t.tagline || '' } : null, subs: ((sel && sel.subs) || []).map(subById).filter(Boolean).map(pick), stroke: st ? pick(st) : null };
  }
  // ---- badges on an older post (Edit tab): the block under the topic's title, and its heading colors ----
  const ACCENT = '#3ABEF9';
  const themeAccent = (id) => { const t = themeById(id); return t && t.color && settings.themeColorSections !== false ? t.color : ACCENT; };
  // a block of lines right under the title that is a badge block (by its words, not its position alone)
  function isBadgeBlock(text) {
    if (/See them all in my library|Click a badge to see all/.test(text)) return true;
    const has = (b) => text.includes(`**${mdEsc(b.name)}**`) || text.includes(`**${b.emoji ? b.emoji + ' ' : ''}${mdEsc(b.name)}**`);
    return themeList().some(has) || subList().some(has) || Object.values(STROKE_STYLES).some((b) => text.includes(`**${b.emoji} ${b.name}**`));
  }
  // which badges a topic shows now (for a post made before Topics kept them)
  function badgesInTopic(raw) {
    const r = String(raw || '');
    const t = themeList().find((x) => r.includes(`**${mdEsc(x.name)}**${x.tagline ? ', ' : ''}`) && r.includes(`[color=${x.color}]**${mdEsc(x.name)}**`));
    const subs = subList().filter((b) => r.includes(`[color=${b.color}]**${b.emoji ? b.emoji + ' ' : ''}${mdEsc(b.name)}**[/color]`)).map((b) => b.id);
    const st = Object.values(STROKE_STYLES).find((b) => r.includes(`**${b.emoji} ${b.name}**`));
    return { theme: t ? t.id : '', subs, stroke: st ? st.id : null };
  }
  // the topic with these badges under its title (replacing the old ones) and its headings in the theme's color
  function applyBadgesToTopic(raw, sel, prevTheme) {
    const lines = String(raw || '').split('\n');
    const TITLE = /^\[center\]\[size=5\]\[color=#[0-9a-fA-F]{6}\]\*\*.*\*\*\[\/color\]\[\/size\]\[\/center\]\s*$/;
    let ti = lines.findIndex((l) => TITLE.test(l));
    // the old block (from the line under the title to its [/center])
    if (ti >= 0 && /^\[center\]/.test(lines[ti + 1] || '')) {
      let k = ti + 1;
      while (k < lines.length && !lines[k].includes('[/center]')) k++;
      const block = lines.slice(ti + 1, k + 1).join('\n');
      if (k < lines.length && isBadgeBlock(block)) lines.splice(ti + 1, k - ti);
    }
    let out = lines.join('\n');
    // headings and accents: the old theme's color (or the usual light blue) becomes the new one
    const from = themeAccent(prevTheme), to = themeAccent(sel.theme);
    if (from.toLowerCase() !== to.toLowerCase()) out = out.replace(new RegExp(`\\[color=${from}\\]`, 'gi'), `[color=${to}]`);
    const md = badgesMdFor(sel);
    if (!md) return out;
    const L = out.split('\n');
    ti = L.findIndex((l) => TITLE.test(l));
    if (ti >= 0) L.splice(ti + 1, 0, md);
    else {
      const d = L.findIndex((l) => l.trim() === '[/details]');
      L.splice(d >= 0 && d < 8 ? d + 1 : 0, 0, md, '');
    }
    return L.join('\n');
  }
  // ---- the Builder's badge picker (step 4) ----
  function renderBadges() {
    const host = $('#badgeBox');
    if (!host || !S || !S.post) return;
    const sugT = suggestedThemes(), sugS = suggestedSubs(), st = strokeStats(), auto = strokeAuto();
    const key = JSON.stringify([S.post.theme, S.post.subBadges, S.post.strokeStyle, themeList().length, subList().map((b) => b.id), sugT.map((t) => t.id), sugS.map((b) => b.id), auto, st && Math.round(st.share * 100), !!S.collection]);
    if (host.dataset.key === key) return;
    host.dataset.key = key;
    host.innerHTML = '';
    // theme
    const sel = el('select', { id: 'themeSelect' }, el('option', { value: '' }, 'No theme'));
    if (sugT.length) sel.appendChild(el('optgroup', { label: 'Suggested now' }, ...sugT.map((t) => el('option', { value: t.id, selected: S.post.theme === t.id }, themeLabel(t)))));
    sel.appendChild(el('optgroup', { label: 'All themes' }, ...themeList().filter((t) => !sugT.includes(t)).map((t) => el('option', { value: t.id, selected: S.post.theme === t.id }, themeLabel(t)))));
    sel.addEventListener('change', () => { S.post.theme = sel.value; refreshAll(); });
    const t = postTheme();
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Theme'), sel,
      t ? el('button', { class: 'link small', onclick: () => editBadge('theme', t) }, 'edit') : null,
      t && badgeUrl('theme', t.id) ? el('button', { class: 'link small', title: badgeUrl('theme', t.id), onclick: () => api.openExternal(badgeUrl('theme', t.id)) }, 'page ↗') : null,
      t && mnReady() ? el('button', { class: 'link small', title: 'Dress up its page: banner, background, colors, effects (MegaNavy dashboard › Badge pages)', onclick: () => openBadgeEditor('theme', t.id) }, 'customize page ↗') : null,
      el('button', { class: 'link small', onclick: () => editBadge('theme') }, '+ new theme…')));
    const sugLeft = sugT.filter((x) => x.id !== S.post.theme);
    if (sugLeft.length) host.appendChild(el('div', { class: 'badge-row small' }, el('span', { class: 'muted' }, 'Suggested now:'),
      ...sugLeft.map((x) => el('button', { class: 'badge-chip', style: { '--bc': x.color }, title: 'Use this theme', onclick: () => { S.post.theme = x.id; refreshAll(); } }, themeLabel(x)))));
    // sub-badges
    const on = new Set(S.post.subBadges || []);
    const subsSorted = [...subList()].sort((a, b) => (on.has(b.id) - on.has(a.id)) || (sugS.includes(b) - sugS.includes(a)) || a.name.localeCompare(b.name));
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Sub-badges'),
      el('span', { class: 'muted small' }, on.size ? 'the first one also gets its own "More …" section at the bottom' : 'what\'s in it, at a glance (any time of the year)'),
      el('button', { class: 'link small', onclick: () => editBadge('sub') }, '+ new sub-badge…')));
    host.appendChild(el('div', { class: 'badge-chips' }, ...subsSorted.map((b) => {
      const chip = el('button', { class: 'badge-chip' + (on.has(b.id) ? ' on' : '') + (sugS.includes(b) && !on.has(b.id) ? ' sug' : ''), style: { '--bc': b.color }, title: (sugS.includes(b) ? 'Suggested by the tags or the theme. ' : '') + 'Click to add or remove; right-click to edit',
        onclick: () => { const list = (S.post.subBadges || []).filter((x) => x !== b.id); if (!on.has(b.id)) list.push(b.id); S.post.subBadges = list; refreshAll(); } }, subLabel(b));
      chip.addEventListener('contextmenu', (e) => { e.preventDefault(); editBadge('sub', b); });
      return chip;
    })));
    const subsOn = postSubs();
    if (subsOn.length && (mnReady() || subsOn.some((b) => badgeUrl('sub', b.id)))) host.appendChild(el('div', { class: 'badge-row small' }, el('span', { class: 'muted' }, 'Pages:'),
      ...subsOn.map((b) => el('span', { class: 'badge-page-links' }, subLabel(b), ' ',
        badgeUrl('sub', b.id) ? el('button', { class: 'link small', title: badgeUrl('sub', b.id), onclick: () => api.openExternal(badgeUrl('sub', b.id)) }, 'page ↗') : null,
        mnReady() ? el('button', { class: 'link small', title: 'Dress up its page (MegaNavy dashboard › Badge pages)', onclick: () => openBadgeEditor('sub', b.id) }, 'customize ↗') : null))));
    // stroke style
    const cur = S.post.strokeStyle || 'auto';
    const autoTxt = S.collection ? 'Auto (pick one)' : auto ? `Auto: ${STROKE_STYLES[auto].emoji} ${STROKE_STYLES[auto].name}` : 'Auto';
    const autoTip = S.collection ? 'A collection has several scripts: pick Full or Motion-accurate by hand' : st ? `${Math.round(st.share * 100)}% of the strokes use at least ${settings.fullStrokeMin || 75}% of the range (Full strokes from ${Math.round((settings.fullStrokeShare || 0.6) * 100)}%)` : 'Load a script first';
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Strokes'),
      el('div', { class: 'segmented small' }, ...[['auto', autoTxt], ['full', `${STROKE_STYLES.full.emoji} Full strokes`], ['accurate', `${STROKE_STYLES.accurate.emoji} Motion-accurate`], ['none', 'No badge']].map(([v, txt]) =>
        el('button', { class: cur === v ? 'active' : '', title: v === 'auto' ? autoTip : '', onclick: () => { S.post.strokeStyle = v; refreshAll(); } }, txt)))));
    // what the posts show
    const sid = strokeStyleId();
    const prev = [t ? el('div', { class: 'badge-prev-theme', style: { color: t.color } }, el('b', {}, t.name), t.tagline ? ', ' + t.tagline : '', t.emoji ? ' ' + t.emoji : '') : null,
      el('div', {}, ...postSubs().map((b) => el('span', { class: 'badge-chip on', style: { '--bc': b.color } }, subLabel(b))), sid ? el('span', { class: 'badge-chip on', style: { '--bc': STROKE_STYLES[sid].color } }, `${STROKE_STYLES[sid].emoji} ${STROKE_STYLES[sid].name}`) : null)];
    if (t || postSubs().length || sid) host.appendChild(el('div', { class: 'badge-prev' }, ...prev));
  }
  // new or edited theme / sub-badge (saved in Settings › Badges)
  function editBadge(kind, item) {
    const isTheme = kind === 'theme';
    const box = $('#modalBox');
    box.innerHTML = '';
    const v = item || { name: '', tagline: '', emoji: '', color: isTheme ? '#FF7A1A' : '#7C4DFF', from: '', to: '', match: [], themes: [] };
    const f = {
      name: el('input', { value: v.name || '', placeholder: isTheme ? 'e.g. Halloween' : 'e.g. Monster Girls' }),
      tagline: el('input', { value: v.tagline || '', placeholder: 'e.g. the spooky month' }),
      emoji: el('input', { value: v.emoji || '', placeholder: 'e.g. 👻 (Win + . opens the emoji picker)' }),
      color: el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v.color || '') ? v.color : '#FF7A1A' }),
      from: el('input', { value: v.from || '', placeholder: 'MM-DD, e.g. 10-01' }),
      to: el('input', { value: v.to || '', placeholder: 'MM-DD, e.g. 10-31' }),
      match: el('input', { value: (v.match || []).join(', '), placeholder: 'tags that suggest it, e.g. lamia, slime girl' }),
      themes: el('select', { multiple: true, size: 4 }, ...themeList().map((t) => el('option', { value: t.id, selected: (v.themes || []).includes(t.id) }, themeLabel(t))))
    };
    const close = () => $('#modal').classList.add('hidden');
    box.appendChild(el('h2', {}, item ? `Edit ${isTheme ? 'theme' : 'sub-badge'}` : `New ${isTheme ? 'theme' : 'sub-badge'}`));
    // renaming keeps the id, so its download page and the links in older posts keep working
    if (item) box.appendChild(el('p', { class: 'hint' }, 'Id ', el('span', { class: 'badge-id' }, item.id),
      `: it stays the same when you rename it, so its page (${badgeUrl(kind, item.id) || (isTheme ? '/t/' : '/b/') + item.id}) and the links in older posts keep working. New posts show the new name.`));
    box.appendChild(el('div', { class: 'grid2' },
      el('label', {}, 'Name', f.name), isTheme ? el('label', {}, 'Tagline (after a comma)', f.tagline) : el('label', {}, 'Suggested by these tags', f.match),
      el('label', {}, isTheme ? 'Emoji or icons (one or more, after the name)' : 'Emoji or icons (one or more, in front of the name)', f.emoji), el('label', {}, 'Color', f.color),
      isTheme ? el('label', {}, 'Suggested from (MM-DD; blank = never suggested)', f.from) : el('label', {}, 'Suggested with these themes', f.themes),
      isTheme ? el('label', {}, `Until (MM-DD; plus ${settings.themeLagDays != null ? settings.themeLagDays : 7} days after)`, f.to) : null));
    if (item && item.rule) box.appendChild(el('p', { class: 'hint' }, `Its dates follow ${item.rule === 'easter' ? 'Easter' : 'Thanksgiving'} each year.`));
    const save = async () => {
      const name = f.name.value.trim();
      if (!name) { U.toast('Give it a name', 'warn'); return; }
      const listKey = isTheme ? 'themes' : 'subBadges';
      const list = (Array.isArray(settings[listKey]) ? settings[listKey] : []).slice();
      const next = { ...(item || {}), id: item ? item.id : badgeId(name), name, emoji: f.emoji.value.trim(), color: f.color.value };
      if (!item && list.some((x) => x.id === next.id)) next.id += '-' + Date.now().toString(36).slice(-3);
      if (isTheme) Object.assign(next, { tagline: f.tagline.value.trim(), from: f.from.value.trim(), to: f.to.value.trim() });
      else Object.assign(next, { match: f.match.value.split(',').map((x) => x.trim()).filter(Boolean), themes: [...f.themes.selectedOptions].map((o) => o.value) });
      const at = list.findIndex((x) => x.id === next.id);
      if (at >= 0) list[at] = next; else list.push(next);
      settings[listKey] = list;
      await persistSettings();
      if (isTheme && !item) S.post.theme = next.id;
      if (!isTheme && !item) S.post.subBadges = [...(S.post.subBadges || []), next.id];
      close(); syncBadgeTextareas(); refreshAll();
      // its page on the download site: made now (or updated with the new name, emoji and color)
      if (mnReady()) {
        const r = await sendBadgePages(isTheme ? [next] : [], isTheme ? [] : [next], true);
        if (r && r.ok) {
          const kind = isTheme ? 'theme' : 'sub';
          const ok = await confirmBox(item ? 'Badge page updated' : 'Badge page made', `${isTheme ? themeLabel(next) : subLabel(next)} has its page on the download site${badgeUrl(kind, next.id) ? ` (${badgeUrl(kind, next.id)})` : ''}. Open the MegaNavy dashboard to give it a banner, background, colors and effects?`, 'Customize the page', 'Later');
          if (ok) openBadgeEditor(kind, next.id);
        }
      }
    };
    const del = item ? el('button', { class: 'btn ghost', onclick: async () => {
      const listKey = isTheme ? 'themes' : 'subBadges';
      settings[listKey] = (settings[listKey] || []).filter((x) => x.id !== item.id);
      await persistSettings();
      if (isTheme && S.post.theme === item.id) S.post.theme = '';
      if (!isTheme) S.post.subBadges = (S.post.subBadges || []).filter((x) => x !== item.id);
      close(); syncBadgeTextareas(); refreshAll();
    } }, 'Delete') : null;
    const conv = item ? el('button', { class: 'btn ghost', title: isTheme ? 'Make it a sub-badge (same id and page link)' : 'Make it a theme (same id and page link)',
      onclick: () => convertBadge(kind, item) }, isTheme ? 'Make it a sub-badge' : 'Make it a theme') : null;
    box.appendChild(el('div', { class: 'modal-actions' }, del, conv, el('span', { style: { flex: '1' } }), el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), el('button', { class: 'btn primary', onclick: save }, 'Save')));
    $('#modal').classList.remove('hidden');
    setTimeout(() => f.name.focus(), 50);
  }
  // A theme made a sub-badge, or a sub-badge a theme. Its id stays the same, so its download page
  // link and the links in older posts keep working (MegaNavy sends the old /t/ or /b/ link to the new page).
  //   theme -> sub-badge: it becomes the main (first) sub-badge of every post that had it as its theme
  //   sub-badge -> theme: it becomes the theme of every post that had it, unless the post already has another
  //                       theme (those keep theirs and lose this badge; they're listed)
  async function convertBadge(kind, item) {
    const toTheme = kind === 'sub';
    const label = toTheme ? subLabel(item) : themeLabel(item);
    const go = await confirmBox(toTheme ? 'Make it a theme?' : 'Make it a sub-badge?',
      (toTheme
        ? `${label} becomes a theme: the theme of every post that has it, unless a post already has another theme (those keep theirs and lose this badge; you'll get the list).`
        : `${label} becomes a sub-badge: the main (first) one on every post that had it as its theme.`)
      + ` Its id (${item.id}) stays the same, so its download page and the links in older posts keep working. Older topics keep showing it the old way until you edit them.`,
      toTheme ? 'Make it a theme' : 'Make it a sub-badge', 'Cancel');
    if (!go) return;
    const id = item.id;
    const next = toTheme
      ? { id, name: item.name, emoji: item.emoji || '', color: item.color || '#FF7A1A', tagline: '', from: '', to: '' }
      : { id, name: item.name, emoji: item.emoji || '', color: item.color || '#7C4DFF', match: [], themes: [] };
    const fromKey = toTheme ? 'subBadges' : 'themes', toKey = toTheme ? 'themes' : 'subBadges';
    settings[fromKey] = (settings[fromKey] || []).filter((x) => x.id !== id);
    settings[toKey] = [...(settings[toKey] || []).filter((x) => x.id !== id), next];
    // sub-badges suggested together with this theme don't point at it any more
    if (!toTheme) settings.subBadges = settings.subBadges.map((b) => (Array.isArray(b.themes) && b.themes.includes(id) ? { ...b, themes: b.themes.filter((t) => t !== id) } : b));
    await persistSettings();
    // moves it on one post (this one, or a post library record): -> 'moved', 'kept' or ''
    const move = (o, themeKey, subsKey) => {
      const subs = Array.isArray(o[subsKey]) ? o[subsKey] : [];
      if (!toTheme && o[themeKey] === id) { o[themeKey] = ''; o[subsKey] = [id, ...subs.filter((x) => x !== id)]; return 'moved'; }
      if (toTheme && subs.includes(id)) { o[subsKey] = subs.filter((x) => x !== id); if (!o[themeKey]) { o[themeKey] = id; return 'moved'; } return 'kept'; }
      return '';
    };
    move(S.post, 'theme', 'subBadges');
    const recs = ((await api.loadRecords()) || []).filter(Boolean);
    let nRec = 0;
    const keptRec = [];
    for (const r of recs) {
      const m = move(r, 'theme', 'subs');
      if (m) nRec++;
      if (m === 'kept') keptRec.push(r.title || r.esUrl || 'Untitled');
    }
    if (nRec) { await api.saveRecords(recs); await reloadLibrary(); }
    syncBadgeTextareas();
    refreshAll();
    // MegaNavy: the pages with it, its page look and anyone's access to it move along
    let mnLine = '';
    if (mnReady()) {
      const mn = settings.meganavy;
      const r = await api.meganavyBadgeConvert({ url: mn.url, token: mn.token, id, to: toTheme ? 'theme' : 'sub', badge: badgeOut(next, toTheme) });
      if (!r.ok) mnLine = ` the download site: ${r.error}`;
      else {
        if (r.none) await sendBadgePages(toTheme ? [next] : [], toTheme ? [] : [next], true);
        mnLine = ` the download site: ${r.moved} page${r.moved === 1 ? '' : 's'} moved${r.kept && r.kept.length ? `; these kept their own theme: ${r.kept.map((k) => k.title).join(', ')}` : ''}.`;
      }
    }
    const msg = `${toTheme ? themeLabel(next) : subLabel(next)} is a ${toTheme ? 'theme' : 'sub-badge'} now. Post library: ${nRec} post${nRec === 1 ? '' : 's'} moved${keptRec.length ? `; these kept their own theme: ${keptRec.join(', ')}` : ''}.${mnLine}`;
    await confirmBox(toTheme ? 'Now a theme' : 'Now a sub-badge', msg, 'OK', 'Close');
  }
  // the Settings tab's JSON boxes, after a change made outside them (so Save settings doesn't undo it)
  function syncBadgeTextareas() {
    for (const k of ['themes', 'subBadges']) {
      const inp = $(`[data-set="${k}"]`);
      if (inp && document.activeElement !== inp) inp.value = JSON.stringify(settings[k] || [], null, 2);
    }
  }
  // Settings › Badges: every theme and sub-badge; click one to rename, recolor or move it
  function renderBadgeManage() {
    const host = $('#badgeManage');
    if (!host) return;
    const key = JSON.stringify([themeList().map((t) => [t.id, t.name, t.emoji, t.color]), subList().map((b) => [b.id, b.name, b.emoji, b.color])]);
    if (host.dataset.key === key) return;
    host.dataset.key = key;
    host.innerHTML = '';
    const row = (title, kind, list, label) => el('div', { class: 'badge-row' }, el('b', {}, title),
      ...(list.length ? list.map((x) => el('button', { class: 'badge-chip', style: { '--bc': x.color }, title: `${x.id}: click to rename, recolor or make it a ${kind === 'theme' ? 'sub-badge' : 'theme'}`, onclick: () => editBadge(kind, x) }, label(x)))
        : [el('span', { class: 'muted small' }, 'none yet')]),
      el('button', { class: 'link small', onclick: () => editBadge(kind) }, kind === 'theme' ? '+ new theme…' : '+ new sub-badge…'));
    host.appendChild(row('Themes', 'theme', themeList(), themeLabel));
    host.appendChild(row('Sub-badges', 'sub', [...subList()].sort((a, b) => a.name.localeCompare(b.name)), subLabel));
  }
  // a library post's badges (Edit tab › Post library), for the "More …" sections of later posts
  function editRecordBadges(rec, done) {
    const box = $('#modalBox');
    box.innerHTML = '';
    const sel = el('select', {}, el('option', { value: '' }, 'No theme'), ...themeList().map((t) => el('option', { value: t.id, selected: rec.theme === t.id }, themeLabel(t))));
    const on = new Set(rec.subs || []);
    const chips = el('div', { class: 'badge-chips' }, ...subList().map((b) => {
      const c = el('button', { class: 'badge-chip' + (on.has(b.id) ? ' on' : ''), style: { '--bc': b.color } }, subLabel(b));
      c.addEventListener('click', () => { if (on.has(b.id)) on.delete(b.id); else on.add(b.id); c.classList.toggle('on', on.has(b.id)); });
      return c;
    }));
    const close = () => $('#modal').classList.add('hidden');
    box.appendChild(el('h2', {}, 'Badges'));
    box.appendChild(el('p', { class: 'hint' }, `"${rec.title || 'Untitled'}": later posts with the same theme or first sub-badge show it in their "More …" sections.`));
    box.appendChild(el('label', {}, 'Theme', sel));
    box.appendChild(el('div', { class: 'small' }, el('b', {}, 'Sub-badges')));
    box.appendChild(chips);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'),
      el('button', { class: 'btn primary', onclick: () => { rec.theme = sel.value; rec.subs = subList().map((b) => b.id).filter((id) => on.has(id)); close(); done(rec); } }, 'Save')));
    $('#modal').classList.remove('hidden');
  }
  const recordBadgeText = (r) => [r.theme && themeById(r.theme) ? themeById(r.theme).name + (themeById(r.theme).emoji ? ' ' + themeById(r.theme).emoji : '') : '', ...(r.subs || []).map(subById).filter(Boolean).map(subLabel)].filter(Boolean).join(' · ');

  // The earlier posts' pictures. EroScripts adds a click count after a link once it's been
  // clicked; in its picture grid that pushes pictures out of line, so by default they go in a
  // table instead: every row stays lined up and the counts sit beside the pictures. The cells
  // are left-aligned, so a count only takes the space to the right of its picture and never
  // moves the picture itself (centered cells shifted a picture left by half the count's width).
  function recentTable(items) {
    if (!items.length) return '';
    const n = items.length === 4 ? 2 : Math.min(3, items.length);
    const cell = (p) => (p ? `[![${String(p.alt || '').replace(/[[\]|]/g, '')}\\|${p.w}x${p.h}](${p.src})](${p.url})` : ' ');
    const rows = [];
    for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n));
    const line = (r) => '| ' + Array.from({ length: n }, (_, k) => cell(r[k])).join(' | ') + ' |';
    return [line(rows[0]), '|' + Array(n).fill(':--').join('|') + '|', ...rows.slice(1).map(line)].join('\n');
  }
  function recentPostsMd(list) {
    if (!list.length) return '';
    if (settings.recentLayout === 'grid') return '[grid]\n' + list.map((p) => `[![${p.alt}|${p.w}x${p.h}](${p.src})](${p.url})`).join('\n') + '\n[/grid]';
    return '\n' + recentTable(list) + '\n';
  }
  async function addToLibrary() {
    const b = buildPosts();
    const esUrl = (S.post.esTopicUrl || '').trim();
    if (!/^https?:\/\/discuss\.eroscripts\.com\/t\//.test(esUrl)) { U.toast('Paste the EroScripts topic link in step 8 first', 'warn'); return; }
    if (!S.media.thumb || !S.media.thumb.path) { U.toast('Render the media first (the thumbnail is what shows in later posts)', 'warn'); return; }
    const id = Date.now().toString(36);
    const thumbPath = await api.libraryStoreThumb(S.media.thumb.path, id);
    const all = (await api.loadRecords()) || [];
    const rest = all.filter((r) => r.esUrl !== esUrl);
    rest.unshift({ id, title: b.titles.es, mode: S.post.mode, esUrl, ptUrl: S.post.patreonPostUrl || '', thumbPath, postedAt: new Date().toISOString(), theme: S.post.theme || '', subs: (S.post.subBadges || []).slice() });
    await api.saveRecords(rest);
    await reloadLibrary();
    U.toast(`Added to your ${S.post.mode} post library: it will show under "More ${S.post.mode} scripts" in later posts`, 'ok', 6000);
  }
  let appInfo = { postingLocked: true };
  let liveBuild = false; // true while building the text that really gets posted
  function buildLive() { liveBuild = true; try { return buildPosts(); } finally { liveBuild = false; } }

  // wind look for the Patreon image: a new random seed for every post
  // each effect's natural loop length (a travelling tornado needs longer)
  const fxSeconds = (id) => ((AIR.Effects && AIR.Effects.LIST.find((f) => f.id === id)) || {}).seconds || 4;
  const newWind = (effect) => {
    const d = (settings && settings.wind) || { on: true, strength: 50, seconds: 4 };
    return { on: d.on !== false, effect: effect || 'breeze', path: 'edge', strength: d.strength || 50, seconds: fxSeconds(effect) || d.seconds || 4, seed: (Math.random() * 4294967296) >>> 0 };
  };
  const blankVersions = () => ({ items: [], time: null, frames: [] });
  const blankState = () => ({
    files: { video: null, funscripts: [], base: '' },
    videoInfo: { duration: 0, width: 0, height: 0 },
    axes: {},
    stats: null,
    durationSec: 0,
    source: { candidates: [], siteId: '', id: '', url: '', status: 'idle', error: '', raw: null },
    meta: { title: '', release: '', originalArtistUrl: '' },
    chips: { artists: [], characters: [], series: [], activities: [], tags: [] },
    unknown: [],
    rawTerms: [],
    post: {
      mode: 'free', devices: [], display: '', vr: '', scriptType: '', sexuality: '',
      locked: null, // Locked (.funlock) on Paidscripts.fun: null = your setting (Settings › Paidscripts.fun)
      esTagsExtra: [], esTagsRemoved: [], titleOverride: { es: null, patreon: null },
      notes: '', patreonPostUrl: '', esTopicUrl: '', megaUrl: '', tier: '', tierAuto: true, tierName: '', price: '', versionLabels: {},
      // script manager: version order and notes, per-file axis/version changes,
      // funscripts added by hand and ones taken out
      versionOrder: [], versionNotes: {}, fileMeta: {}, extraFiles: [], removedFiles: [],
      altSources: [], // other uploads of the video: [{ site, url, id }]
      esRecs: [], // other EroScripts topics for this video, recommended in the topic: [{ url, title, thumb, cat, author }]
      gateUrl: '', // the download page MegaNavy made for this paid post
      // open download (MegaNavy): 'auto' (MegaNavy's setting), 'open' or 'closed'; publicDownload is MegaNavy's
      // last answer (true / false, null = not known); esLinksPage = the EroScripts topic's download is the page
      openDl: 'auto', publicDownload: null, esLinksPage: false,
      // badges: theme id, sub-badge ids (the first gets its own "More …" section), stroke style (auto / full / accurate / none)
      theme: '', subBadges: [], strokeStyle: 'auto',
      piFiles: [], // funscript names last sent to MegaNavy for this post
      libraryPic: '', // the library picture this topic was posted with (fixed once posted)
      libraryPeek: '', // the one the preview shows until then (kind:id)
      libraryKind: '', // 'icon' (square, free topics) or 'thumb' (16:9, paid topics)
      altInfo: {}, // what was read from the other uploads: { url: { site, norm } }, merged into the chips
      chipMoves: {}, // tags you dragged to another group: { 'tag text': 'characters' }
      timelapseOff: false, // Funscript Tides' editing timelapse left out of the post
      // Paidscripts Posts: the post on Paidscripts.fun (id and link) and on the other sites ({ siteId: link })
      psId: '', psUrl: '', psPublic: null, siteLinks: {}
    },
    clips: [],
    media: { previews: [], thumb: null, speedGraphs: [], patreonImage: null, sourceThumb: null, timelapse: null },
    timelapse: null, // Funscript Tides' editing timelapse for this video (AIR.Timelapse.parse), when it wrote one
    uploads: {},
    versions: blankVersions(),
    patreon: { mediaType: 'blur', heads: [], frame: 0.1, mode: 'blur', blur: 28, feather: 0.35, safe: false, safeText: '', safeSub: '', wind: newWind(),
      // the picture's shape: 'auto' makes vertical videos landscape
      shape: { aspect: 'auto', fit: 'blurfill', x: 0.5, y: 0.5, zoom: 1 } },
    thumbCrop: null, // EroScripts thumbnail framing (null = centred, cropped)
    srcPic: null, // the Finding the video picture: where it comes from and its text
    outputDir: ''
  });
  let S = blankState();

  // ===========================================================================
  // Settings
  // ===========================================================================
  function mergeSettings(saved) {
    const d = U.deepClone(AIR.DEFAULTS);
    if (!saved) return d;
    const out = { ...d, ...saved };
    for (const k of ['clip', 'thumb', 'patreonImage', 'collection', 'contentCheck', 'commissions', 'badgePages', 'titleTemplates', 'esCategories', 'deviceLabels', 'genericSelectors', 'mega', 'meganavy', 'library', 'patreonSafe', 'sr6View', 'speedGraph', 'overlay', 'toon', 'wind', 'watermark']) out[k] = { ...d[k], ...(saved[k] || {}) };
    out.tool = d.tool; // Funscript Tides only
    // 0.10.4: only a heading above the recent-posts grid changed, so a saved
    // topic template gets just that (any edits of yours stay)
    // 0.13.0: an "Also on:" line for other uploads goes above the file-name note
    const PATCHES = {
      11: (t) => {
        const RECENT_OLD = '{{#if recentPosts}}\n\n[grid]\n';
        const a = d.esTemplate.indexOf('{{#if recentPosts}}');
        const head = d.esTemplate.slice(a, d.esTemplate.indexOf('{{recentPostsMd}}', a)) + '[grid]\n';
        return t.includes(RECENT_OLD) ? t.replace(RECENT_OLD, head) : t;
      },
      12: (t) => {
        if (t.includes('altSourcesMd')) return t;
        const block = '{{#if altSourcesMd}}\n[center][size=2]Also on: {{altSourcesMd}}[/size][/center]\n{{/if}}\n';
        const at = t.indexOf('{{#if sourcePattern}}');
        return at >= 0 ? t.slice(0, at) + block + t.slice(at) : t;
      }
    };
    // 13: the Patreon download link's label follows MegaNavy (download page vs MEGA)
    const PT_PATCHES = { 13: (t) => t.replace('[Funscript files (Mega)]({{megaUrl}})', '[{{downloadLabel}}]({{megaUrl}})') };
    if (saved.templatesRev >= 10 && saved.templatesRev < d.templatesRev && typeof saved.esTemplate === 'string') {
      let t = saved.esTemplate, pt = typeof saved.patreonTemplate === 'string' ? saved.patreonTemplate : d.patreonTemplate;
      for (let r = saved.templatesRev + 1; r <= d.templatesRev; r++) { if (PATCHES[r]) t = PATCHES[r](t); if (PT_PATCHES[r]) pt = PT_PATCHES[r](pt); }
      out.esTemplate = t;
      out.patreonTemplate = pt;
      out.templatesRev = d.templatesRev;
    } else if ((saved.templatesRev || 1) < d.templatesRev) {
      if (saved.esTemplate && saved.esTemplate !== d.esTemplate) out.esTemplatePrev = saved.esTemplate;
      if (saved.patreonTemplate && saved.patreonTemplate !== d.patreonTemplate) out.patreonTemplatePrev = saved.patreonTemplate;
      out.esTemplate = d.esTemplate; out.patreonTemplate = d.patreonTemplate; out.templatesRev = d.templatesRev;
      // 0.6.3: the first clip large and the rest in rows below is the new default layout
      if ((saved.templatesRev || 1) < 4 && out.clip.postLayout === 'stack') out.clip.postLayout = 'featured';
    }
    // Whatever version saved the templates, make sure the new pieces are in
    // them (another copy of Topics may have saved them with a newer number)
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('altSourcesMd')) {
      const block = '{{#if altSourcesMd}}\n[center][size=2]Also on: {{altSourcesMd}}[/size][/center]\n{{/if}}\n';
      let t = out.esTemplate;
      let at = t.indexOf('{{#if sourcePattern}}');
      if (at < 0) { const f = t.indexOf('Finding the video'); at = f >= 0 ? t.indexOf('\n### ', f) + 1 : -1; }
      out.esTemplate = at > 0 ? t.slice(0, at) + block + t.slice(at) : t;
    }
    if (typeof out.patreonTemplate === 'string') out.patreonTemplate = out.patreonTemplate.replace('[Funscript files (Mega)]({{megaUrl}})', '[{{downloadLabel}}]({{megaUrl}})');
    if (typeof out.esTemplate === 'string' && out.esTemplate.includes('{{#if recentPosts}}\n\n[grid]\n')) out.esTemplate = PATCHES[11](out.esTemplate);
    // 0.23.0: other versions of the video (outfits / characters) as a table of labelled pictures in Finding the video
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('variantPicsMd')) {
      const A = '### [color=#3ABEF9]Finding the video[/color]\n{{#if sourceUrl}}\n{{#if versionFrames}}';
      const Z = '{{/if}}\n{{/if}}\n{{/if}}\n{{#if altSourcesMd}}';
      if (out.esTemplate.includes(A) && out.esTemplate.includes(Z)) {
        out.esTemplate = out.esTemplate.replace(A, '### [color=#3ABEF9]Finding the video[/color]\n{{#if sourceUrl}}\n{{#if variantPicsMd}}\n{{variantPicsMd}}\n{{else}}\n{{#if versionFrames}}')
          .replace(Z, '{{/if}}\n{{/if}}\n{{/if}}\n{{/if}}\n{{#if altSourcesMd}}');
      }
    }
    // 0.51.0: "Also on" is built whole (a line, or columns per site), so the template has just {{altSourcesMd}}
    for (const k of ['esTemplate', 'esCollectionTemplate']) {
      if (typeof out[k] === 'string') out[k] = out[k].split('[center][size=2]Also on: {{altSourcesMd}}[/size][/center]').join('{{altSourcesMd}}');
    }
    // 0.58.0: this video's labels show under its picture in Finding the video
    for (const k of ['esTemplate', 'esCollectionTemplate']) {
      if (typeof out[k] !== 'string' || out[k].includes('mainLabelText')) continue;
      out[k] = out[k].split('\n[size=2]Click the picture to open the post on {{sourceSite}}[/size][/center]').join('\n{{#if mainLabelText}}**{{mainLabelText}}**\n{{/if}}[size=2]Click the picture to open the post on {{sourceSite}}[/size][/center]')
        .split('**[Open the video on {{sourceSite}} (post {{sourceId}})]({{sourceUrl}})**').join('**[Open the video on {{sourceSite}} (post {{sourceId}})]({{sourceUrl}})**{{#if mainLabelText}} · {{mainLabelText}}{{/if}}');
    }
    // 0.31.0: shorter Commissions (one line, linking the commissions page) and a tighter note under
    // "Finding the video". Unchanged old wording is swapped; a Commissions block you edited is swapped too.
    {
      const SWAPS = [["{{#if sourcePattern}}\nThe script's file name is the video's post ID on {{sourceSite}}, so `{{scriptFile}}` goes with `{{sourcePattern}}`. If the ID opens a different video for you (some regions and mirror sites number their posts differently), search the site for the title, artist or characters above instead.\n{{/if}}\n\n[size=2][color=#A7E6FF]The video comes from public video sites and boards. I don't host or share video files; what I make and share is only the funscript. If the video or link gets taken down, try searching for another upload of it. If the one you find has different timing, {{#if paid}}message me with the new source and I'll update the script to match (paid scripts are only updated by me).{{else}}you're welcome to shift the script to match it, or let me know and I may update it.{{/if}}[/color][/size]", "{{#if sourcePattern}}\n[size=2]The file name is the {{sourceSite}} post ID: `{{scriptFile}}` → `{{sourcePattern}}`. Wrong video or taken down? Search the title, artist or characters for another upload.[/size]\n{{/if}}\n[size=2][color=#A7E6FF]I share funscripts only, never video files. Another upload with different timing? {{#if paid}}Send me the link and I'll update the script (paid scripts are only updated by me).{{else}}Shift the script to match, or send me the link.{{/if}}[/color][/size]"], ["[size=2][color=#A7E6FF]The videos come from public video sites and boards. I don't host or share video files; what I make and share is only the funscripts. If a video or link gets taken down, try searching for another upload of it. If the one you find has different timing, {{#if paid}}message me with the new source and I'll update the script to match (paid scripts are only updated by me).{{else}}you're welcome to shift the script to match it, or let me know and I may update it.{{/if}}[/color][/size]", "[size=2][color=#A7E6FF]I share funscripts only, never video files. Taken down, or another upload with different timing? {{#if paid}}Send me the link and I'll update the script (paid scripts are only updated by me).{{else}}Shift the script to match, or send me the link.{{/if}}[/color][/size]"], ["[color=#3572EF]The video comes from public video sites and boards; I don't host or share video files, only the funscript. If the video is taken down, search for another upload. If it has different timing, {{#if paid}}message me with the new source and I'll update the script (paid scripts are only updated by me).{{else}}you're welcome to adjust the script to match, or let me know.{{/if}}[/color]", "[color=#3572EF]I share funscripts only, never video files. Taken down, or another upload with different timing? {{#if paid}}Send me the link and I'll update the script (paid scripts are only updated by me).{{else}}Shift the script to match, or send me the link.{{/if}}[/color]"], ["[color=#3572EF]The videos come from public video sites and boards; I don't host or share video files, only the funscripts. If a video is taken down, search for another upload. If it has different timing, {{#if paid}}message me with the new source and I'll update the script (paid scripts are only updated by me).{{else}}you're welcome to adjust the script to match, or let me know.{{/if}}[/color]", "[color=#3572EF]I share funscripts only, never video files. Taken down, or another upload with different timing? {{#if paid}}Send me the link and I'll update the script (paid scripts are only updated by me).{{else}}Shift the script to match, or send me the link.{{/if}}[/color]"]];
      const NEW_COMM = { es: "{{#if commissions}}\n\n![AIR|28x20]({{airIcon}}) **Commissions:** I script anything you want (animated videos only). Details, pricing and whether I'm open: [{{commissionsHost}}]({{commissionsUrl}})\n{{/if}}", pt: "{{#if commissions}}\n\n**Commissions:** I script anything you want (animated videos only). Details, pricing and whether I'm open: [{{commissionsHost}}]({{commissionsUrl}})\n{{/if}}" };
      for (const [k, kind] of [['esTemplate', 'es'], ['esCollectionTemplate', 'es'], ['patreonTemplate', 'pt'], ['patreonCollectionTemplate', 'pt']]) {
        if (typeof out[k] !== 'string') continue;
        let t = out[k];
        for (const [a, b] of SWAPS) t = t.split(a).join(b);
        if (!t.includes('commissionsUrl')) t = t.replace(/\{\{#if commissions\}\}[\s\S]*?\{\{\/if\}\}/, NEW_COMM[kind]);
        out[k] = t;
      }
    }
    // 0.35.0: under the note about video files (EroScripts), a line inviting people to share other uploads
    // of the video or host the file. Saved templates get it under that note if they don't have it yet.
    {
      const ASK = "[size=2][color=#A7E6FF]You're encouraged to share links to other uploads of the video in the replies, or to host the video file yourself for others.[/color][/size]";
      for (const k of ['esTemplate', 'esCollectionTemplate']) {
        if (typeof out[k] !== 'string' || out[k].includes('host the video file')) continue;
        out[k] = out[k].replace(/^(\[size=2\]\[color=#A7E6FF\]I share funscripts only[^\n]*)$/m, `$1\n${ASK}`);
      }
    }
    // 0.40.0: themes and sub-badges have their own pages (/t/<id>, /b/<id>) instead of the filtered library
    if (out.badgePages) {
      if (out.badgePages.theme === '{library}?theme={id}') out.badgePages.theme = '{site}/t/{id}';
      if (out.badgePages.sub === '{library}?sub={id}') out.badgePages.sub = '{site}/b/{id}';
    }
    // 0.39.0: badges (theme, sub-badges, stroke style) under the title, and "More <theme> / <sub-badge> scripts"
    // above the recent posts. Saved templates get them where they still have the default lines.
    {
      const TITLE = '[center][size=5][color=#3ABEF9]**{{title}}**[/color][/size][/center]\n';
      const PIC = '{{#if patreonImage}}\n![{{patreonImage.name}}]({{patreonImage.src}})\n{{/if}}\n';
      const RECENT = '{{#if recentPosts}}\n\n### [color=#3ABEF9]More of my';
      for (const k of ['esTemplate', 'esCollectionTemplate']) {
        if (typeof out[k] !== 'string') continue;
        if (!out[k].includes('badgesMd') && out[k].includes(TITLE)) out[k] = out[k].replace(TITLE, TITLE + '{{#if badgesMd}}\n{{badgesMd}}\n{{/if}}\n');
        if (!out[k].includes('badgeRecsMd') && out[k].includes(RECENT)) out[k] = out[k].replace(RECENT, '{{#if badgeRecsMd}}\n\n{{badgeRecsMd}}\n{{/if}}\n' + RECENT);
      }
      for (const k of ['patreonTemplate', 'patreonCollectionTemplate']) {
        if (typeof out[k] === 'string' && !out[k].includes('badgesPtMd') && out[k].includes(PIC)) out[k] = out[k].replace(PIC, PIC + '{{#if badgesPtMd}}\n{{badgesPtMd}}\n\n{{/if}}\n');
      }
    }
    // 0.37.0: the file-name tip under Finding the video ("The file name is the <site> post ID: ...") is gone
    for (const k of ['esTemplate', 'esCollectionTemplate']) {
      if (typeof out[k] === 'string') out[k] = out[k].replace(/\{\{#if sourcePattern\}\}\n\[size=2\]The file name is[^\n]*\n\{\{\/if\}\}\n/g, '');
    }
    // 0.35.1: in Finding the video, "Also on" (the other uploads) goes right under the video's picture, above the
    // file-name tip and the notes about video files. A saved template that has it lower down gets it moved up.
    for (const k of ['esTemplate', 'esCollectionTemplate']) {
      let t = out[k];
      if (typeof t !== 'string') continue;
      const f = t.indexOf('Finding the video');
      if (f < 0) continue;
      const end = (() => { const n = t.indexOf('\n### ', f); return n < 0 ? t.length : n; })();
      const m = /\{\{#if altSourcesMd\}\}\n[^\n]*\n\{\{\/if\}\}\n/.exec(t.slice(f, end));
      if (!m) continue;
      const at = f + m.index;
      const marks = ['{{#if sourcePattern}}', '[size=2]The file name is', '[size=2][color=#A7E6FF]I share funscripts only', '[size=2][color=#A7E6FF]You\'re encouraged to share']
        .map((x) => t.indexOf(x, f)).filter((i) => i >= 0 && i < end);
      const first = marks.length ? Math.min(...marks) : -1;
      if (first < 0 || at < first) continue;
      const block = m[0];
      t = t.slice(0, at) + t.slice(at + block.length);
      out[k] = t.slice(0, first) + block + t.slice(first);
    }
    // 0.28.0: free stroke, paid axes: a locked file is listed (no download) and the topic says where the paid axes are
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('splitMd')) {
      out.esTemplate = out.esTemplate.replace('{{#each files}}\n[{{name}}]({{src}})\n{{/each}}', '{{#each files}}\n{{#if locked}}\n:lock: {{name}} ({{lockTier}} and up)\n{{else}}\n[{{name}}]({{src}})\n{{/if}}\n{{/each}}');
      const at = out.esTemplate.indexOf('{{#if patreonPostUrl}}\nAlso posted on Patreon');
      if (at >= 0) out.esTemplate = out.esTemplate.slice(0, at) + '{{#if splitMd}}\n{{splitMd}}\n\n{{/if}}\n' + out.esTemplate.slice(at);
    }
    // 0.29.0: a locked file says "Ripple and up" or "free for Followers on Patreon"
    if (typeof out.esTemplate === 'string') out.esTemplate = out.esTemplate.replace(':lock: {{name}} ({{lockTier}} and up)', ':lock: {{name}} ({{lockText}})');
    if (typeof out.esCollectionTemplate === 'string' && !out.esCollectionTemplate.includes('lockText')) {
      out.esCollectionTemplate = out.esCollectionTemplate.replace('{{#each files}}\n[{{name}}]({{src}})\n{{/each}}', '{{#each files}}\n{{#if locked}}\n:lock: {{name}} ({{lockText}})\n{{else}}\n[{{name}}]({{src}})\n{{/if}}\n{{/each}}')
        .replace("Each video's script files are in its section above: click its picture.\n", "Each video's script files are in its section above: click its picture.\n{{#if splitMd}}\n\n{{splitMd}}\n\n{{/if}}\n");
    }
    if (typeof out.patreonCollectionTemplate === 'string' && !out.patreonCollectionTemplate.includes('splitPtMd')) {
      const m = /These are free\.[^\n]*\n/.exec(out.patreonCollectionTemplate);
      if (m) out.patreonCollectionTemplate = out.patreonCollectionTemplate.replace(m[0], m[0] + '{{#if splitPtMd}}\n{{splitPtMd}}\n{{/if}}\n');
    }
    if (typeof out.patreonTemplate === 'string' && !out.patreonTemplate.includes('splitPtMd')) {
      const m = /This one is free\.[^\n]*\n/.exec(out.patreonTemplate);
      if (m) out.patreonTemplate = out.patreonTemplate.replace(m[0], m[0] + '{{#if splitPtMd}}\n{{splitPtMd}}\n{{/if}}\n');
    }
    // 0.43.0: the free download is a button picture plus the file name in big text ({{downloadMd}}), under a
    // "Download" heading, and "Also posted on Patreon" is small, so the download stands out. Unedited blocks are swapped.
    {
      const G = '{{#each scriptGroups}}\n{{#if label}}\n**{{label}}**\n{{/if}}\n{{#if note}}\n[size=2]{{note}}[/size]\n{{/if}}\n{{#each files}}\n{{#if locked}}\n:lock: {{name}} ({{lockText}})\n{{else}}\n[{{name}}]({{src}})\n{{/if}}\n{{/each}}\n\n{{/each}}\n';
      const PTL = 'Also posted on Patreon: [{{patreonTitleMd}}]({{patreonPostUrl}})\n';
      for (const k of ['esTemplate', 'esCollectionTemplate']) {
        let t = out[k];
        if (typeof t !== 'string') continue;
        // fix the 0.28/0.29 lock lines first, so the block matches
        t = t.replace(':lock: {{name}} ({{lockTier}} and up)', ':lock: {{name}} ({{lockText}})');
        if (k === 'esTemplate') t = t.split(G).join('{{downloadMd}}\n\n').replace('{{#if paid}}Get the script{{else}}Script files{{/if}}', '{{#if paid}}Get the script{{else}}Download{{/if}}');
        else t = t.split('[color=#3ABEF9]**Script files**[/color]\n' + G).join('[color=#3ABEF9]**Download**[/color]\n{{downloadMd}}\n');
        t = t.replace('{{downloadMd}}\n{{#if splitMd}}', '{{downloadMd}}\n\n{{#if splitMd}}');
        if (t.includes(PTL) && !t.includes('[size=2]' + PTL.slice(0, -1) + '[/size]')) t = t.split(PTL).join('[size=2]' + PTL.slice(0, -1) + '[/size]\n');
        // 0.43.1: the heading says Download Funscript / Download Funscripts
        t = t.replace('{{#if paid}}Get the script{{else}}Download{{/if}}', '{{#if paid}}Get the script{{else}}{{downloadHeading}}{{/if}}').replace('[color=#3ABEF9]**Download**[/color]\n{{downloadMd}}', '[color=#3ABEF9]**{{downloadHeading}}**[/color]\n{{downloadMd}}');
        out[k] = t;
      }
    }
    // 0.50.0: a collection topic's Download all (.zip) button, under the count line
    if (typeof out.esCollectionTemplate === 'string' && !out.esCollectionTemplate.includes('zipMd')) out.esCollectionTemplate = out.esCollectionTemplate.split('[center]**{{countText}}** in one post{{#if totalLength}} · {{totalLength}} in all{{/if}}{{#if axesAll}} · {{axesAll}}{{/if}}[/center]\n').join('[center]**{{countText}}** in one post{{#if totalLength}} · {{totalLength}} in all{{/if}}{{#if axesAll}} · {{axesAll}}{{/if}}[/center]\n{{#if zipMd}}\n{{zipMd}}\n{{/if}}\n');
    // 0.48.3: a collection video's section header gets a "click to open" button next to its picture
    if (typeof out.esCollectionTemplate === 'string' && !out.esCollectionTemplate.includes('openBtn')) out.esCollectionTemplate = out.esCollectionTemplate.split('{{#if cover}}<img src="{{cover.src}}" alt="{{labelHtml}}" width="{{cover.w}}" height="{{cover.h}}">{{/if}}</summary>').join('{{#if cover}}<img src="{{cover.src}}" alt="{{labelHtml}}" width="{{cover.w}}" height="{{cover.h}}">{{/if}}{{#if openBtn}} <img src="{{openBtn.src}}" alt="{{openBtn.alt}}" width="{{openBtn.w}}" height="{{openBtn.h}}">{{/if}}</summary>');
    // 0.45.0: paid topics get the storm button ({{paidGetMd}}) in place of "This script is on my Patreon / Get it here"
    for (const [k, a] of [['esTemplate', '[center]This script is on my Patreon\n[size=5]**[Get it here]({{patreonPostUrl}})**[/size]\n'], ['esCollectionTemplate', '[center]These {{countText}} are on my Patreon\n[size=5]**[Get them here]({{patreonPostUrl}})**[/size]\n']]) {
      if (typeof out[k] === 'string' && !out[k].includes('paidGetMd')) out[k] = out[k].split(a).join('[center]{{paidGetMd}}\n');
    }
    // 0.20.0: the earlier posts' pictures come from the app (a lined-up table, or the grid; Settings › Commissions)
    if (typeof out.esTemplate === 'string') out.esTemplate = out.esTemplate.replace('[grid]\n{{#each recentPosts}}\n[![{{alt}}|{{w}}x{{h}}]({{src}})]({{url}})\n{{/each}}\n[/grid]', '{{recentPostsMd}}');
    // 0.17.0: Length and speed lists every funscript (its stats, note and speed line); only an unedited old block is swapped
    if (typeof out.esTemplate === 'string') {
      const OLD_SPEED = '### [color=#3ABEF9]Length and speed[/color]\n**{{duration}}** · {{actions}} actions · avg {{avgSpeed}} · peak {{maxSpeed}}\n{{#if lengthNote}}\n{{lengthNote}}\n{{/if}}\n{{#each speedGraphs}}\n![{{name}}|{{w}}x{{h}}]({{src}})\n{{/each}}\n';
      if (out.esTemplate.includes(OLD_SPEED)) {
        const a = d.esTemplate.indexOf('### [color=#3ABEF9]Length and speed[/color]'), b = d.esTemplate.indexOf('### [color=#3ABEF9]Finding the video', a);
        out.esTemplate = out.esTemplate.replace(OLD_SPEED, d.esTemplate.slice(a, b).replace(/\n+$/, '\n'));
      }
    }
    // 0.57.0: the editing timelapse from Funscript Tides goes at the end of Length and speed (your edits stay)
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('timelapse')) {
      const a = d.esTemplate.indexOf('{{#if timelapse}}'), b = d.esTemplate.indexOf('{{/if}}', a) + 8;
      const block = d.esTemplate.slice(a, b);
      const t = out.esTemplate;
      let at = t.indexOf('### [color=#3ABEF9]Finding the video');
      if (at >= 1 && t[at - 1] === '\n') at -= 1; // (before the blank line above the heading)
      if (a >= 0 && at >= 0) out.esTemplate = t.slice(0, at) + (t[at - 1] === '\n' ? '' : '\n') + block + t.slice(at);
    }
    // 0.18.0: "Other scripts for this video" (recommended EroScripts topics) goes above the library section
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('esRecs')) {
      const a = d.esTemplate.indexOf('{{#if esRecs}}'), b = d.esTemplate.indexOf('{{#if library}}', a);
      const block = d.esTemplate.slice(a, b);
      const t = out.esTemplate;
      let at = t.indexOf('{{#if library}}');
      if (at < 0) at = t.indexOf('{{#if commissions}}');
      if (at < 0) at = t.indexOf('[center]More scripts on');
      out.esTemplate = at >= 0 ? t.slice(0, at) + block + t.slice(at) : t + '\n' + block;
    }
    // 0.16.0: the library section (topic) and line (Patreon text); your other edits stay
    if (typeof out.esTemplate === 'string' && !out.esTemplate.includes('{{#if library}}')) {
      const a = d.esTemplate.indexOf('{{#if library}}'), block = d.esTemplate.slice(a, d.esTemplate.indexOf('{{#if commissions}}', a));
      const t = out.esTemplate;
      let at = t.indexOf('{{#if commissions}}');
      if (at < 0) at = t.indexOf('[center]More scripts on');
      out.esTemplate = at >= 0 ? t.slice(0, at) + block + t.slice(at) : t + '\n' + block;
    }
    if (typeof out.patreonTemplate === 'string') {
      const freeLine = (d.patreonTemplate.match(/This one is free\.[^\n]*\n/) || [''])[0];
      out.patreonTemplate = out.patreonTemplate.replace('This one is free. Grab the funscript from the EroScripts topic above.\n', freeLine);
      if (!out.patreonTemplate.includes('libraryUrl')) {
        const a = d.patreonTemplate.indexOf('{{#if libraryUrl}}'), b = d.patreonTemplate.indexOf('{{/if}}', a) + 8;
        const block = d.patreonTemplate.slice(a, b);
        const t = out.patreonTemplate;
        let at = t.indexOf('[color=#3572EF]The video comes');
        if (at < 0) at = t.indexOf('{{#if commissions}}');
        if (at >= 2 && t.slice(at - 2, at) === '\n\n') at -= 1; // same spacing as the default
        out.patreonTemplate = at >= 0 ? t.slice(0, at) + block + (t[at] === '\n' ? '' : '\n') + t.slice(at) : t + '\n' + block;
      }
    }
    delete out.blockedTerms; delete out.patreonScrub;
    for (const k of ['esTagMap', 'hanimeDict']) out[k] = { ...d[k], ...(saved[k] || {}) };
    out.adGuard = { ...d.adGuard, ...(saved.adGuard || {}) };
    out.srcPicText = { ...d.srcPicText, ...(saved.srcPicText || {}) };
    out.srcPicLogo = { ...d.srcPicLogo, ...(saved.srcPicLogo || {}) };
    if (!Array.isArray(out.altLabels) || !out.altLabels.length) out.altLabels = d.altLabels.slice();
    out.siteLogos = { ...(saved.siteLogos || {}) };
    // saved tiers keep your edits; fields added in an update (like the length limits) are filled in
    if (Array.isArray(saved.tiers)) out.tiers = saved.tiers.map((t) => ({ ...(d.tiers.find((x) => x.id === t.id) || {}), ...t, ...(t.id === 'hurricane' && t.price === '$35/mo' ? { price: '$40/mo' } : {}), ...(t.id === 'breeze' && t.name === 'Breeze' ? { name: 'Followers' } : {}) }));
    // sites: your edits win, but new fields and new built-in sites from an update are added
    const savedSites = Array.isArray(saved.sites) ? saved.sites : [];
    out.sites = [
      ...d.sites.map((ds) => ({ ...ds, ...(savedSites.find((x) => x.id === ds.id) || {}) })),
      ...savedSites.filter((x) => !d.sites.some((ds) => ds.id === x.id))
    ];
    // Paidscripts Posts: its own settings, and the "Also on" links block in every post template
    out.paidscripts = { ...d.paidscripts, ...(saved.paidscripts || {}) };
    out.otherSites = Array.isArray(saved.otherSites) ? saved.otherSites.filter((x) => x && x.id) : [];
    for (const k of AIR.POST_LINK_TEMPLATES.es) if (typeof out[k] === 'string') out[k] = AIR.ensurePostLinks(out[k], 'es');
    for (const k of AIR.POST_LINK_TEMPLATES.pt) if (typeof out[k] === 'string') out[k] = AIR.ensurePostLinks(out[k], 'pt');
    // your own blocks (before the design, so its rows of them are kept)
    out.customBlocks = (Array.isArray(saved.customBlocks) ? saved.customBlocks : []).map(AIR.Design.cleanCustom).filter(Boolean);
    AIR.Design.setCustom(out.customBlocks);
    // the Design tab's rows (on for everyone; switch it off there to use the template in Settings)
    out.design = AIR.Design.normalize(saved.design);
    // 0.2: parts of the Patreon text can be left out (Design tab › Patreon and other sites): saved
    // Patreon templates get the switches round their length, EroScripts link and thank-you lines
    out.textParts = { patreon: { ...((saved.textParts || {}).patreon || {}) }, other: { ...((saved.textParts || {}).other || {}) } };
    for (const k of ['patreonTemplate', 'patreonCollectionTemplate']) {
      if (typeof out[k] !== 'string') continue;
      for (const [flag, re] of [['noLength', /^(\*\*Length:\*\* \{\{duration\}\}[^\n]*)$/m], ['noEsLink', /^(\*\*Previews, where to find[^\n]*\{\{esTopicUrl\}\}[^\n]*)$/m], ['noThanks', /^(Thank you for the support![^\n]*)$/m]]) {
        if (!out[k].includes(flag)) out[k] = out[k].replace(re, `{{#unless ${flag}}}\n$1\n{{/unless}}`);
      }
    }
    // 0.2 (Paidscripts Posts): the "I share funscripts only, never video files" note and the "share links to
    // other uploads" line under Finding the video are gone: sharing video links is up to each person now
    for (const k of ['esTemplate', 'esCollectionTemplate', 'esBatchTemplate', 'patreonTemplate', 'patreonCollectionTemplate']) {
      if (typeof out[k] === 'string') out[k] = out[k].replace(/^(\[size=2\]\[color=#A7E6FF\](I share funscripts only|You're encouraged to share links)|\[color=#3572EF\]I share funscripts only)[^\n]*\n/gm, '');
    }
    return out;
  }
  async function persistSettings() { await api.saveSettings(settings); }

  // ===========================================================================
  // Init
  // ===========================================================================
  async function init() {
    appInfo = await api.appInfo();
    if (appInfo.testHooks) window.__PT = { get S() { return S; }, get settings() { return settings; }, set postPlan(v) { postPlan = v; }, buildLive, buildFor, psStep, runLive, postLinkList, syncLinks, persistSettings, openNewUpdate, runUpdate, updateText, renderDesign, designTemplate, Design: AIR.Design, refreshTagRules, contentCheck, buildPosts, buildFor };
    settings = mergeSettings(await api.loadSettings());
    if (settings.esTagsCache) AIR.applyEsTags(settings.esTagsCache);
    api.adguardSet({ on: settings.adGuard.on, hosts: settings.adGuard.hosts });
    S.view = { ...settings.sr6View };
    S.overlay = { ...settings.overlay };
    S.wm = newWatermark(false);
    AIR.Watermark.init(U.mediaUrl(watermarkLogo())).then(() => { drawPlayer(); drawBlurEditor(); });
    if (AIR.SR6 && AIR.SR6.setLogo) AIR.SR6.setLogo(U.mediaUrl(strokerLogo()));
    await reloadLibrary();
    checkStart().catch(() => {});
    $('#btnShowStart').addEventListener('click', () => { settings.startShown = true; settings.startHidden = false; persistSettings().catch(() => {}); renderStart(); gsGo('builder'); });
    for (const id of ['#btnSiteRequest', '#btnSiteRequest2', '#btnSiteRequest3']) $(id).addEventListener('click', openSiteRequest);
    renderSiteSearch();
    $('#dzMake').addEventListener('click', () => openBlockMaker(null));
    $('#dzImportBlock').addEventListener('click', importBlock);
    $('#dzShared').addEventListener('click', openSharedBlocks);
    refreshTagRules().catch(() => {}); // the admins' latest tag rules (quietly: the last ones stay if the site can't be reached)
    checkForNewVersion().catch(() => {}); // a bar at the top when a newer Paidscripts Posts is out
    $('#lockBadge').classList.toggle('hidden', !appInfo.postingLocked);
    bindTabs();
    bindDesign();
    // your name in posts: your EroScripts name, once you're logged in (until you set one in Settings)
    bindBuilder();
    bindCollection();
    bindSettings();
    bindAccounts();
    applyPostDefaults();
    fillStaticSelects();
    syncInputsFromState();
    refreshAll();
    initDone = true;
    AIR.Builder = { buildPosts, resolveSrc, confirmBox, refreshAll, reloadLibrary, getState: () => S, getSettings: () => settings, getAppInfo: () => appInfo,
      // for the Edit tab
      altLinksMd, altBlockMd, siteColumnsMd, altLogoUploads, collectionWithAlts, ensureLogos, meganavySourcesFor, meganavyReady, megaFolderFor, mediaSrc, persistSettings, findEsTopics, registerOnebox, findAltSources, readSourceInfo, postVideo, remakeForEdit, versionPicsForEdit, finishPostForEdit, recentTable,
      // for the Checker tab
      searchEsTopics, esImg, esTopicUrlOf, esTopicIdOf, openCompare, altKey, dedupeAlts, openAltLabels,
      // collections
      uploadList, meganavySources, openCollection,
      // previews per set
      clipAxes,
      // the Edit tab's Copy from the Builder tab: the text as it's really posted, and the files it needs
      buildLive: () => buildLive(), missingUploads,
      // badges (Edit tab › Post library, and an older post's badges)
      editRecordBadges, recordBadgeText, themeList, subList, themeLabel, subLabel, STROKE_STYLES, badgesPayloadFor, badgesInTopic, applyBadgesToTopic,
      currentBadges: () => ({ theme: S.post.theme || '', subs: (S.post.subBadges || []).slice(), stroke: strokeStyleId() }),
      // Settings › Badges › Make all the badge pages
      sendBadgePages,
      // the download block (Edit tab: an older topic's Script files in the new layout)
      upgradeDownloadSection, tierButtonFix, paidTierOf, tierLook, drawTierButton, downloadMdFor, dlButtonsReady, dlButtonsIn,
      // the Patreon audience badges (Patreon step 5)
      ptAudienceBadges: () => ptAudienceBadges(),
      // ...and one that links the download page instead of attaching the funscript
      pageLinkedFiles, attachDownloadSection, funscriptsForTopic,
      // ...and a posted collection's "click to open" buttons
      addCollectionOpenBtns, collectionMissingBtns,
      // ...and its Download all (.zip) button
      zipMdFor, collectionZipInfo };
    // files from the right-click menu / a second launch
    api.onPostLog((m) => postLogSink && postLogSink(m));
    api.onPatreonNav((info) => patreonNavSink && patreonNavSink(info));
    api.onSiteNav((info) => siteNavSink && siteNavSink(info));
    api.onOpenFiles((paths) => { $$('.tab').find((t) => t.dataset.tab === 'builder').click(); loadPaths(paths); });
    await gatherPostFolders().catch(() => {});
    const launch = await api.launchFiles();
    if (launch && launch.length) loadPaths(launch);
    if (AIR.Edit) AIR.Edit.init();
    if (AIR.Checker) AIR.Checker.init();
    AIR.Fonts.loadSpecial(settings.customFonts).catch(() => {});
    // the quick EroScripts check (right-click a video): this window does the work for the small one
    api.onQuickCheck((req) => quickCheck(req).catch((err) => api.qcReport({ file: req.file, name: U.basename(req.file), state: 'error', text: err.message })));
    api.qcReady();
    // right-click "Create Batch Collection" (the selected files, gathered)
    api.onBatchFiles((files, info) => { $$('.tab').find((t) => t.dataset.tab === 'builder').click(); batchFromRightClick(files, info).catch((err) => U.toast('Batch collection: ' + err.message, 'err', 8000)); });
    api.batchReady();
  }

  // ---- quick check: does this video have a topic on EroScripts yet? ----
  // The file name gives the site and post ID (or you pick them); the post's title, artist and
  // characters are read from the site, then EroScripts is searched for them (the Checker tab's
  // search). A topic that matched the post ID, or two of the searches, counts as this video's.
  let qcRun = 0;
  // a video's title from its file name: "Some_Video-Title 1080p.mp4" -> "Some Video Title"
  const titleFromFile = (file) => U.stripExt(U.basename(file || '')).replace(/\.(roll|pitch|twist|surge|sway|stroke)$/i, '')
    .replace(/[-_ .]*\b(2160|1440|1080|720|480|360)p?\b/gi, '').replace(/\b(rule34video|r34video|r34v)\b/gi, '').replace(/[_.]+/g, ' ').replace(/\s+-\s+|-/g, ' ').replace(/\s+/g, ' ').trim();
  const qcWords = (t) => U.uniq(String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((w) => w.length >= 2));
  // how much of the words a title has (0..1)
  const qcOverlap = (words, title) => { const w = qcWords(words), t = new Set(qcWords(title)); return w.length ? w.filter((x) => t.has(x)).length / w.length : 0; };
  // a file saved under its video's title (Rule34Video does that): the title is searched on Rule34Video for its
  // post (then checked as usual), and on EroScripts as it is. -> the post picked, or null (only the EroScripts search)
  async function qcFindByTitle(words, report) {
    const site = (settings.sites || []).find((x) => x.id === 'rule34video' && x.enabled !== false && x.searchUrl);
    if (!site || qcWords(words).length < 2) return { pick: null, others: [] };
    report({ state: 'busy', text: `Searching Rule34Video for "${words}"…` });
    const url = Sites.searchUrlFor(site, words);
    let res = null;
    try { res = url ? await api.scrape({ url, script: Sites.searchExtractor(site.postPattern), method: 'page', timeoutMs: 15000, showOnTimeout: false }) : null; } catch { res = null; }
    const items = res && res.ok ? res.data.items || [] : [];
    const scored = items.map((it) => ({ it, s: qcOverlap(words, it.text || '') })).filter((x) => x.s >= 0.6).sort((a, b) => b.s - a.s);
    const mk = (x) => ({ siteId: site.id, site: site.name, id: String(x.it.id), url: site.urlTemplate.replace('{id}', encodeURIComponent(String(x.it.id))), score: x.s });
    return { pick: scored.length ? mk(scored[0]) : null, others: scored.slice(1, 5).map(mk), searched: !!(res && res.ok) };
  }
  async function quickCheck(req) {
    const run = ++qcRun;
    const file = req.file, name = U.basename(file);
    const sites = (settings.sites || []).filter((x) => x.enabled !== false && x.urlTemplate);
    let cands = Sites.detect(file, sites).slice(0, 5).map((c) => ({ siteId: c.siteId, site: c.site.name, id: c.id, url: c.url }));
    const base = U.stripExt(name).replace(/\.(roll|pitch|twist|surge|sway|stroke)$/i, '');
    const guessId = (base.match(/\d{3,}/) || [''])[0];
    const fileTitle = titleFromFile(file);
    const out = { file, name, sites: sites.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name)), cands, guessId, words: fileTitle };
    const report = (d) => { if (run === qcRun) api.qcReport({ ...out, ...d }); };
    let pick = null, words = '';
    if (req.siteId) {
      const site = sites.find((x) => x.id === req.siteId);
      const id = String(req.id || '').trim();
      if (site && id) pick = { siteId: site.id, site: site.name, id, url: site.urlTemplate.replace('{id}', encodeURIComponent(id)) };
    } else if (req.words != null) words = String(req.words).trim();
    else {
      pick = cands[0] || null;
      // a file named by its title, not a post ID: search by the title instead
      if (!pick && qcWords(fileTitle).length >= 2) words = fileTitle;
    }
    if (!pick && words) {
      out.words = words;
      const found = await qcFindByTitle(words, report);
      if (run !== qcRun) return;
      if (found.pick) {
        pick = found.pick;
        out.cands = cands = [found.pick, ...found.others];
        out.found = `Found on Rule34Video by its title: #${pick.id}`;
      } else {
        // no post found: EroScripts is searched with the words themselves
        out.info = found.searched ? `Rule34Video had no video titled like "${words}", so EroScripts was searched for the words only.` : `Searched EroScripts for the words only${(settings.sites || []).some((x) => x.id === 'rule34video') ? ' (Rule34Video couldn\'t be searched)' : ''}.`;
        const short = qcWords(words).filter((w) => w.length >= 3).slice(0, 4).join(' ');
        const qs = [words, ...(short && short !== words.toLowerCase() ? [short] : [])].filter((x) => x && x.length >= 3);
        const { list, failed, cats } = await searchEsTopics(qs, { includeOwn: true, onStatus: (t) => report({ state: 'busy', text: t }) });
        if (run !== qcRun) return;
        const topics = list.map(({ t, hits, author, own }) => {
          const title = t.title || t.fancy_title || 'Topic ' + t.id;
          return { title, url: esTopicUrlOf(t), author, own: !!own, hits, cat: cats[t.category_id] || '', date: t.created_at ? String(t.created_at).slice(0, 10) : '',
            thumb: (() => { const th = t.image_url || (t.thumbnails && t.thumbnails[0] && t.thumbnails[0].url) || ''; return th ? esImg(th) : ''; })(),
            strong: qcOverlap(words, title) >= 0.75 };
        }).sort((a, b) => (b.strong - a.strong));
        if (!list.length && failed) { report({ state: 'error', topics, text: `Couldn't search EroScripts (${failed}). Log in to EroScripts on the Accounts tab.` }); return; }
        const strong = topics.filter((x) => x.strong);
        if (strong.length) report({ state: 'posted', topics, text: `${strong.length} topic${strong.length === 1 ? '' : 's'} with "${words}" in the title. Open it to make sure it's the same video.` });
        else if (topics.length) report({ state: 'maybe', topics, text: `${topics.length} topic${topics.length === 1 ? '' : 's'} matched some of "${words}". Open them to check.` });
        else report({ state: 'clear', topics, text: `Nothing on EroScripts for "${words}". You're good to post it (or pick its site and post ID above to be sure).` });
        return;
      }
    }
    if (!pick) {
      report({ state: 'nosite', text: `${name} doesn't match the post ID pattern of any of your sites (Settings › Source sites). Pick the site and its post ID above, or search by the title's words.` });
      return;
    }
    Object.assign(out, { siteId: pick.siteId, id: pick.id, url: pick.url });
    report({ state: 'busy', text: `Reading ${pick.site} #${pick.id}…` });
    const inf = await readSourceInfo(pick.url).catch(() => null);
    if (run !== qcRun) return;
    const qs = [String(pick.id)];
    if (words) qs.push(words);
    if (inf) {
      if (inf.title) qs.push(inf.title);
      const art = (inf.artists || [])[0], ch = (inf.characters || [])[0];
      if (art && ch) qs.push(`${art} ${ch}`); else if (ch || art) qs.push(ch || art);
    }
    const searches = U.uniq(qs.map((x) => String(x).trim()).filter((x) => x.length >= 3));
    out.info = (out.found ? out.found + '. ' : '') + (inf ? [inf.title, (inf.artists || []).join(', '), (inf.characters || []).join(', ')].filter(Boolean).join(' · ') : `Couldn't read ${pick.site} #${pick.id} (it may need a login under Accounts), so only its post ID${words ? ' and the title were' : ' was'} searched.`);
    const { list, failed, cats } = await searchEsTopics(searches, { includeOwn: true, onStatus: (t) => report({ state: 'busy', text: t }) });
    if (run !== qcRun) return;
    const topics = list.map(({ t, hits, author, own }) => ({
      title: t.title || t.fancy_title || 'Topic ' + t.id, url: esTopicUrlOf(t), author, own: !!own, hits,
      cat: cats[t.category_id] || '', date: t.created_at ? String(t.created_at).slice(0, 10) : '',
      thumb: (() => { const th = t.image_url || (t.thumbnails && t.thumbnails[0] && t.thumbnails[0].url) || ''; return th ? esImg(th) : ''; })(),
      strong: hits.includes(String(pick.id)) || hits.length >= 2
    })).sort((a, b) => (b.strong - a.strong));
    const strong = topics.filter((x) => x.strong);
    if (!list.length && failed) { report({ state: 'error', topics, text: `Couldn't search EroScripts (${failed}). Log in to EroScripts on the Accounts tab.` }); return; }
    if (strong.length) {
      const mine = strong.filter((x) => x.own).length;
      report({ state: 'posted', topics, text: `${strong.length} topic${strong.length === 1 ? '' : 's'} for ${pick.site} #${pick.id}${mine ? ` (${mine === strong.length ? 'yours' : mine + ' yours'})` : ''}. Open it to make sure it's the same video.` });
    } else if (topics.length) report({ state: 'maybe', topics, text: `No topic matched the post ID, but ${topics.length} matched the title, artist or characters. Open them to check.` });
    else report({ state: 'clear', topics, text: `Nothing on EroScripts for ${pick.site} #${pick.id}${inf && inf.title ? ` or "${inf.title}"` : ''}. You're good to post it.` });
  }

  function bindTabs() {
    $$('.tab').forEach((b) => b.addEventListener('click', () => {
      $$('.tab').forEach((x) => x.classList.toggle('active', x === b));
      $$('.tabpane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
      if (b.dataset.tab === 'settings') loadSettingsForm();
      if (b.dataset.tab === 'builder') renderStart();
      if (b.dataset.tab === 'design') { renderDesign(); if (!settings.designSeen) { settings.designSeen = true; persistSettings().catch(() => {}); } }
      if (b.dataset.tab === 'settings') { renderBrandSettings(); renderSiteSearch(); }
    }));
  }

  function applyPostDefaults() {
    S.post.devices = (settings.defaultDevices || []).slice();
    S.post.display = settings.defaultDisplay;
    S.post.vr = settings.defaultVr;
    S.post.scriptType = settings.defaultScriptType;
    S.post.tierName = settings.paidTierName || '';
    S.post.price = settings.paidPrice || '';
    S.patreon.blur = settings.patreonImage.blur;
    S.patreon.feather = settings.patreonImage.feather;
    S.patreon.mode = settings.patreonImage.mode;
  }

  function fillStaticSelects() {
    const G2 = AIR.ES_REQUIRED_GROUPS;
    const fill = (sel, list, withAuto) => {
      sel.innerHTML = '';
      if (withAuto) sel.appendChild(el('option', { value: '' }, 'auto'));
      list.forEach((v) => sel.appendChild(el('option', { value: v }, v)));
    };
    fill($('#displaySel'), G2.Display);
    fill($('#vrSel'), G2.VR);
    fill($('#typeSel'), G2['Script type']);
    fill($('#sexSel'), G2.Sexuality, true);
    const dl = $('#knownTags');
    dl.innerHTML = '';
    U.uniq([...(AIR.ES_ALL_TAGS || []), ...Object.values(settings.esTagMap)]).sort().forEach((t) => dl.appendChild(el('option', { value: t })));
    const c = settings.clip;
    $('#clipSec').value = c.seconds; $('#clipCount').value = c.count; $('#clipFps').value = c.fps;
    $('#clipHeight').value = c.height; $('#clipFormat').value = c.format; $('#strokerStyle').value = c.stroker;
    $('#deviceLayout').value = c.device || 'overlay'; $('#postLayout').value = c.postLayout || 'stack';
    $('#twistMarker').value = c.twistMarker || 'auto';
    $('#depthGauge').value = c.depthGauge || 'all';
    syncOverlayControls();
  }

  function syncInputsFromState() {
    $('#videoTitle').value = S.meta.title || '';
    $('#release').value = S.meta.release || '';
    $('#artistUrl').value = S.meta.originalArtistUrl || '';
    $('#megaUrl').value = S.post.megaUrl || '';
    $('#tierName').value = S.post.tierName || '';
    $('#tierPrice').value = S.post.price || '';
    $('#notes').value = S.post.notes || '';
    $('#patreonPostUrl').value = S.post.patreonPostUrl || '';
    $('#esTopicUrl').value = S.post.esTopicUrl || '';
    $('#displaySel').value = S.post.display;
    $('#vrSel').value = S.post.vr;
    $('#typeSel').value = S.post.scriptType;
    $('#sexSel').value = S.post.sexuality || '';
    $('#blurMode').value = S.patreon.mode;
    $('#ptSafe').checked = !!S.patreon.safe;
    syncWindControls();
    $('#ptSafeFields').classList.toggle('hidden', !S.patreon.safe);
    $('#ptSafeText').value = S.patreon.safeText || '';
    $('#ptSafeText').placeholder = settings.patreonSafe.text;
    $('#ptSafeSub').value = S.patreon.safeSub || '';
    $('#ptSafeSub').placeholder = settings.patreonSafe.sub;
    $('#blurStrength').value = S.patreon.blur;
    $('#blurFeather').value = Math.round(S.patreon.feather * 100);
    setMode(S.post.mode, true);
    $$('#ptMediaToggle button').forEach((b) => b.classList.toggle('active', b.dataset.pm === S.patreon.mediaType));
    $('#blurEditor').classList.toggle('hidden', S.patreon.mediaType !== 'blur');
  }

  // ===========================================================================
  // Builder bindings
  // ===========================================================================
  function bindBuilder() {
    // stop the window from navigating to dropped files
    ['dragover', 'drop'].forEach((ev) => window.addEventListener(ev, (e) => e.preventDefault()));
    const dz = $('#dropzone');
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault(); dz.classList.remove('over');
      const paths = Array.from(e.dataTransfer.files || []).map((f) => api.pathForFile(f)).filter(Boolean);
      if (paths.length) loadPaths(paths);
    });
    $('#btnBrowse').addEventListener('click', async () => { const p = await api.openFiles(); if (p.length) loadPaths(p); });

    $('#siteSelect').addEventListener('change', () => {
      const site = getSite($('#siteSelect').value);
      S.source.siteId = site ? site.id : '';
      renderFetchMethod();
      updateSourceUrl();
    });
    $('#fetchMethod').addEventListener('change', async () => {
      const site = getSite(S.source.siteId);
      if (!site) return;
      site.fetchMethod = $('#fetchMethod').value; // remembered per site
      await persistSettings();
    });
    // the post ID box also takes a whole link or "ID/the-video-name/" (Rule34Video):
    // the ID is the first part, and the rest is kept for the link
    $('#siteId').addEventListener('change', () => {
      const v = $('#siteId').value.trim();
      if (/^https?:\/\//i.test(v)) {
        const hit = Sites.fromUrl(v, settings.sites);
        if (hit) { S.source.siteId = hit.siteId; S.source.id = hit.id; S.source.exactUrl = { siteId: hit.siteId, id: hit.id, url: hit.url }; renderSourceBox(); updateSourceUrl(); return; }
      }
      if (v.includes('/')) {
        const parts = v.split('/').map((x) => x.trim()).filter(Boolean);
        const site = getSite(S.source.siteId);
        S.source.id = parts[0] || '';
        S.source.exactUrl = site && parts.length > 1 ? { siteId: site.id, id: S.source.id, url: site.urlTemplate.replace('{id}', parts.map(encodeURIComponent).join('/')) } : null;
        $('#siteId').value = S.source.id;
        updateSourceUrl();
      }
    });
    $('#siteId').addEventListener('input', () => { const v = $('#siteId').value.trim(); if (v.includes('/')) return; S.source.id = v; updateSourceUrl(); });
    $('#btnFetch').addEventListener('click', fetchSource);
    $('#btnFindByName').addEventListener('click', () => { if (!S.files.video && !S.files.funscripts.length) { U.toast('Load the video first', 'warn'); return; } findSourceByName(); });
    $('#btnUseUrl').addEventListener('click', () => {
      const hit = Sites.fromUrl($('#pasteUrl').value.trim(), settings.sites);
      if (!hit) { U.toast('That URL does not match a known site. Add the site in Settings.', 'warn'); return; }
      S.source.siteId = hit.siteId; S.source.id = hit.id;
      S.source.exactUrl = { siteId: hit.siteId, id: hit.id, url: hit.url };
      renderSourceBox(); updateSourceUrl(); fetchSource();
    });
    $('#sourceLink').addEventListener('click', (e) => { e.preventDefault(); if (S.source.url) api.openExternal(S.source.url); });

    $$('#modeToggle button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.mode !== S.post.mode) S.post.tierAuto = false; setMode(b.dataset.mode); renderFileInfo(); }));
    $('#postLocked').addEventListener('change', () => { S.post.locked = $('#postLocked').checked; renderLockedToggle(); refreshAll(); });
    $('#splitOn').addEventListener('change', () => {
      S.post.split = $('#splitOn').checked;
      if (S.post.split) setMode('free', true);
      S.post.tierAuto = true; autoTier(true);
      renderFileInfo(); renderSplitToggle(); refreshAll();
    });
    const bindVal = (id, fn) => $(id).addEventListener('input', () => { fn($(id).value); refreshAll(); });
    bindVal('#megaUrl', (v) => { S.post.megaUrl = v.trim(); });
    $('#tierSelect').addEventListener('change', () => {
      const v = $('#tierSelect').value;
      if (v === 'auto') { S.post.tierAuto = true; autoTier(); }
      else { S.post.tierAuto = false; applyTier(v); }
    });
    $('#btnPickFrame').addEventListener('click', openFramePicker);
    $('#btnVersionsRefresh').addEventListener('click', () => { const site = getSite(S.source.siteId); if (S.source.raw) findVersions(site, S.source.raw); else U.toast('Fetch the post info first', 'warn'); });
    bindVal('#tierName', (v) => { S.post.tierName = v; });
    bindVal('#tierPrice', (v) => { S.post.price = v; });
    bindVal('#videoTitle', (v) => { S.meta.title = v; });
    bindVal('#release', (v) => { S.meta.release = v; });
    bindVal('#artistUrl', (v) => { S.meta.originalArtistUrl = v.trim(); });
    bindVal('#notes', (v) => { S.post.notes = v; });
    bindNotes();
    bindVal('#patreonPostUrl', (v) => { S.post.patreonPostUrl = ptPostUrl(v) || v.trim(); });
    bindVal('#esTopicUrl', (v) => { S.post.esTopicUrl = v.trim(); });
    $('#openDl').addEventListener('change', () => { S.post.openDl = $('#openDl').value; refreshAll(); });
    bindVal('#esTitle', (v) => { S.post.titleOverride.es = v; });
    // with the same title on both, editing either box edits the one title
    bindVal('#ptTitle', (v) => { if (settings.sameTitle !== false) S.post.titleOverride.es = v; else S.post.titleOverride.patreon = v; });
    $('#esTitleReset').addEventListener('click', () => { S.post.titleOverride.es = null; refreshAll(); });
    $('#ptTitleReset').addEventListener('click', () => { if (settings.sameTitle !== false) S.post.titleOverride.es = null; else S.post.titleOverride.patreon = null; refreshAll(); });
    $('#sameTitle').addEventListener('change', () => { settings.sameTitle = $('#sameTitle').checked; persistSettings(); refreshAll(); });

    $('#displaySel').addEventListener('change', (e) => { S.post.display = e.target.value; refreshAll(); });
    $('#vrSel').addEventListener('change', (e) => { S.post.vr = e.target.value; refreshAll(); });
    $('#typeSel').addEventListener('change', (e) => { S.post.scriptType = e.target.value; refreshAll(); });
    $('#sexSel').addEventListener('change', (e) => { S.post.sexuality = e.target.value; refreshAll(); });
    const addTag = () => { const t = $('#addTag').value; $('#addTag').value = ''; addEsTag(t); };
    $('#btnBrowseTags').addEventListener('click', openTagBrowser);
    $('#btnRefreshTags').addEventListener('click', refreshEsTags);
    $('#btnAddTag').addEventListener('click', addTag);
    $('#addTag').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTag(); });

    // clip settings
    const clipSet = (id, key, num = true) => $(id).addEventListener('change', () => { settings.clip[key] = num ? Number($(id).value) : $(id).value; persistSettings(); syncOverlayControls(); drawPlayer(); refreshAll(); });
    clipSet('#clipSec', 'seconds'); clipSet('#clipCount', 'count'); clipSet('#clipFps', 'fps'); clipSet('#clipHeight', 'height');
    clipSet('#clipFormat', 'format', false); clipSet('#strokerStyle', 'stroker', false);
    clipSet('#deviceLayout', 'device', false); clipSet('#postLayout', 'postLayout', false);
    clipSet('#twistMarker', 'twistMarker', false);
    clipSet('#depthGauge', 'depthGauge', false);
    $('#btnFindClips').addEventListener('click', () => findClips(true));
    $('#btnAddClip').addEventListener('click', addClipAtPlayhead);
    $('#btnRender').addEventListener('click', () => renderMedia());
    $('#btnRenderAll').addEventListener('click', () => renderMedia({ all: true }));
    $('#btnCancelRender').addEventListener('click', () => { if (renderJob) renderJob.cancelled = true; });
    $('#timelapseOn').addEventListener('change', (e) => { S.post.timelapseOff = !e.target.checked; refreshAll(); });
    $('#btnTimelapsePlay').addEventListener('click', toggleTlPlayer);

    // player
    const v = $('#mainVideo');
    $('#btnPlay').addEventListener('click', togglePlay);
    $('#scrub').addEventListener('input', () => {
      const d = S.durationSec || 0;
      playerTime = ($('#scrub').value / 1000) * d;
      loopRange = null; showLoop();
      if (v.src) v.currentTime = playerTime; else drawPlayer();
    });
    v.addEventListener('seeked', drawPlayer);
    v.addEventListener('loadeddata', drawPlayer);

    // patreon media
    $$('#ptMediaToggle button').forEach((b) => b.addEventListener('click', () => {
      S.patreon.mediaType = b.dataset.pm;
      $$('#ptMediaToggle button').forEach((x) => x.classList.toggle('active', x === b));
      $('#blurEditor').classList.toggle('hidden', S.patreon.mediaType !== 'blur');
      refreshAll();
    }));
    bindBlurEditor();
    bindThumbCrop();
    bindViewControls();
    bindWmControls();
    bindTimeline();
    $('#btnExportPatreon').addEventListener('click', exportPatreonImage);

    // finish
    $('#btnSaveDraft').addEventListener('click', saveDraft);
    $('#btnAddLibrary').addEventListener('click', addToLibrary);
    $('#btnPtLinkToEs').addEventListener('click', async () => {
      const raw = $('#patreonPostUrl').value;
      const url = ptPostUrl(raw);
      if (!url) { U.toast('Paste the Patreon post link first (…patreon.com/…/posts/…)', 'warn'); return; }
      S.post.patreonPostUrl = url; $('#patreonPostUrl').value = url;
      if (appInfo.postingLocked) { U.toast('Posting is locked', 'warn'); return; }
      const btn = $('#btnPtLinkToEs'); btn.disabled = true;
      try {
        const r = await addPatreonLinkToTopic((t) => U.toast(t, 'info', 2500));
        if (r.ok) { U.toast('EroScripts topic updated with the Patreon link', 'ok', 5000); await recordPost(); if (S.outputDir) saveDraft().catch(() => {}); }
        else U.toast(r.error || 'Could not update the topic', 'err', 8000);
      } finally { btn.disabled = false; refreshAll(); }
    });
    $('#btnOpenFolder').addEventListener('click', () => { if (S.outputDir) api.showItem(S.outputDir); });
    $('#btnCopyEs').addEventListener('click', () => { const b = buildPosts(); if (guardBlocked() || ccGuard(b)) return; api.copy(b.esMarkdown); U.toast('EroScripts markdown copied', 'ok'); });
    $('#btnCopyPt').addEventListener('click', () => {
      const b = buildPosts();
      if (guardBlocked() || ccGuard(b)) return;
      // the download page doesn't exist until the post goes through Post…
      if (b.ptHtml.includes(PENDING.gate)) { U.toast('This paid post has no download page yet. Use Post… (it makes the page, then gives you the Patreon text with its link).', 'warn', 8000); return; }
      if (b.ptHtml.includes(PENDING.ps)) { U.toast('This paid post isn\'t on Paidscripts.fun yet. Use Post… (it makes the Paidscripts.fun post, then gives you the Patreon text with its link).', 'warn', 8000); return; }
      api.copy(b.ptPlain, b.ptHtml); U.toast('Patreon text copied (rich text)', 'ok');
    });
    $('#btnPost').addEventListener('click', openPostModal);
    $('#btnUpdatePage').addEventListener('click', updateLibraryPage);
    $('#btnUpdatePosts').addEventListener('click', openUpdatePosts);

    // raw toggles
    $$('.segmented.tiny').forEach((seg) => seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      const raw = b.dataset.v === '1';
      const k = seg.dataset.raw;
      $(k === 'es' ? '#esPreview' : '#ptPreview').classList.toggle('hidden', raw);
      $(k === 'es' ? '#esRaw' : '#ptRaw').classList.toggle('hidden', !raw);
    }));
  }

  function setMode(mode, silent) {
    S.post.mode = mode;
    if (mode === 'paid') S.post.split = false;
    renderSplitToggle(); renderLockedToggle();
    $$('#modeToggle button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $('#paidFields').classList.toggle('hidden', mode !== 'paid');
    // keep the tier if it fits this kind of post, else the default for it
    const cur = currentTier();
    if (!cur || !!cur.free !== (mode !== 'paid')) applyTier(defaultTierFor(mode), true);
    else renderTierSelect();
    const badge = $('#modeBadge');
    badge.textContent = mode === 'paid' ? 'PAID' : 'FREE';
    badge.className = 'mode-badge ' + mode;
    $('#modeHint').textContent = mode === 'paid'
      ? `EroScripts: ${settings.esCategories.paid.name}. The topic links to the Patreon post; the Mega link only goes in the Patreon post.`
      : `EroScripts: ${settings.esCategories.free.name} with the funscript attached. Patreon post is public and links to the topic.`;
    if (!silent) refreshAll();
  }

  // the "free stroke, paid axes" switch (step 2): for posts with more than one funscript
  // ---- open downloads: a free download page anyone can download from, no sign-in ----
  // When MegaNavy answers public_download: true, the EroScripts topic's free files link to the page
  // instead of being attached (EroScripts allows funscripts hosted elsewhere when they download with no
  // sign-up). If the page stops being open, the topic gets its attachments back.
  const openDlFree = () => S.post.mode !== 'paid';
  // a free batch collection is open on Automatic: its topic's Download all (.zip) needs the page to skip the sign-in
  // (a free post's download mustn't ask for one), and MegaNavy on its own opens only pages with one funscript
  const openDlNow = () => ((S.post.openDl || 'auto') === 'auto' && S.collection && S.collection.batch ? 'open' : S.post.openDl || 'auto');
  const mnOn = () => !!(settings.meganavy && settings.meganavy.on);
  // 0.44.0: a free post's EroScripts topic always has its funscript attached (no more linking the
  // download page instead). The Open setting only says whether the page itself needs a sign-in.
  // A topic posted the old way gets its funscript attached on the next Post… or page update (or from the Edit tab).
  const linkUpfront = () => false;
  const esLinksPage = () => false;
  // until the page exists (seconds, while posting) the files link to the library; then the topic gets the page's link
  const interimUrl = () => (settings.library && settings.library.url) || settings.patreonHomeUrl || '';
  const dlSrc = (src) => (esLinksPage() ? (S.post.gateUrl || (liveBuild ? interimUrl() : PENDING.gate)) : src);
  // the link text says it opens the download page, where the free funscript downloads right away
  const dlName = (name) => (esLinksPage() ? `${name}: free, quick download (no sign-in)` : name);
  function renderOpenDl() {
    const w = $('#openDlWrap');
    if (!w || !S || !S.post) return;
    const show = openDlFree() && !!(settings.meganavy && settings.meganavy.on);
    w.classList.toggle('hidden', !show);
    if (!show) return;
    $('#openDl').value = S.post.openDl || 'auto';
    const autoOpt = $('#openDl').querySelector('option[value="auto"]');
    if (autoOpt) autoOpt.textContent = S.collection && S.collection.batch ? 'Automatic (open: a batch has Download all)' : 'Automatic (MegaNavy\'s setting)';
    const n = $('#openDlNote');
    const posted = !!(S.post.esTopicUrl || '').trim();
    n.textContent = (posted && S.post.esLinksPage ? 'This topic\'s download still links the download page: the next Post… or page update attaches the funscript (or use the Edit tab). ' : '')
      + 'The EroScripts topic always has the funscript attached; this only sets whether the download page needs a Patreon sign-in.';
  }
  // puts the topic's download right after MegaNavy answered: links to the page when it's open, else attached
  async function syncEsDownload(log) {
    const has = (S.post.esTopicUrl || '').trim() || (S.post.esPost && S.post.esPost.postId);
    if (!has) return;
    const want = false; // 0.44.0: free topics always have the funscript attached
    const fixLink = want && !!S.post.esLinksPage && !!S.post.esLinkInterim; // posted with the stand-in library link
    if (want === !!S.post.esLinksPage && !fixLink) return;
    const was = { links: !!S.post.esLinksPage, interim: !!S.post.esLinkInterim };
    const r = await editEsTopic(log, () => { S.post.esLinksPage = want; S.post.esLinkInterim = false; }, want ? 'The download is the download page (open, no sign-in)' : 'The funscript is attached');
    if (r && r.ok) log(want ? 'EroScripts topic: the download links to the download page (no sign-in needed); no funscript is attached.' : 'EroScripts topic: the funscript is attached again (it linked the download page).', 'ok');
    else {
      S.post.esLinksPage = was.links; S.post.esLinkInterim = was.interim;
      log('EroScripts topic not changed: ' + ((r && r.error) || 'the edit failed') + (want ? (was.links ? ' Its download still points to the library: fix it in the Edit tab.' : ' It keeps the attached funscript.') : ' Its download points to the download site, which needs a sign-in now: fix it in the Edit tab.'), want && !was.links ? 'warn' : 'bad');
    }
  }
  // ---- Locked (.funlock): a paid post's files on Paidscripts.fun come as locked files ----
  // (free posts never: their funscript is attached to the topic, and free downloads mustn't need a sign-in)
  const lockDays = () => Math.min(30, Math.max(7, Math.round(Number((settings.paidscripts || {}).offlineDays) || 30)));
  function postLocked() {
    const P = settings.paidscripts || {};
    if (!S || !S.post || S.post.mode !== 'paid' || !P.on || S.collection) return false;
    return S.post.locked == null ? !!P.locked : !!S.post.locked;
  }
  function renderLockedToggle() {
    const w = $('#lockedWrap');
    if (!w || !S || !S.post) return;
    w.classList.toggle('hidden', !(S.post.mode === 'paid' && (settings.paidscripts || {}).on && !S.collection));
    $('#postLocked').checked = postLocked();
    $('#lockedNote').textContent = postLocked()
      ? `Patrons get a .funlock file: it plays in MultiFunPlayer with the Paidscripts plugin (or other players through the Paidscripts Helper) after they sign in, and works offline for ${lockDays()} days at a time. The topic shows the speed graphs and the script's info, so people can see it before they get it.`
      : 'Patrons get a normal funscript download (each one is its own marked copy).';
  }
  function renderSplitToggle() {
    const w = $('#splitWrap');
    if (!w || !S || !S.post) return;
    const can = false; // free stroke, paid axes is retired (0.44.0)
    w.classList.toggle('hidden', !can);
    $('#splitOn').checked = splitOn();
    const n = $('#splitNote');
    if (n) n.textContent = splitOn() ? (() => { const gs = splitGroups(); const free = S.files.funscripts.filter((f) => !fileLocked(f)); return `Free: ${splitWhat(free) || 'nothing'}${gs.map((g) => ` · ${g.tier.free ? g.tier.name : g.tier.name + '+'}: ${splitWhat(g.files)}`).join('')}. Set each file's tier in step 1 (Scripts).`; })() : '';
  }
  // ---- Patreon tiers: picking one sets the tier text and the image effect ----
  const tierList = () => (Array.isArray(settings.tiers) ? settings.tiers : []).filter((t) => t && t.id);
  const tiersFor = (mode) => tierList().filter((t) => !!t.free === (mode !== 'paid'));
  function currentTier() { return tierList().find((t) => t.id === S.post.tier) || null; }
  function defaultTierFor(mode) {
    const list = tiersFor(mode);
    if (mode === 'paid') return (list.find((t) => t.id === settings.defaultPaidTier) || list[0] || {}).id || '';
    return (list[0] || {}).id || '';
  }
  function renderTierSelect() {
    const sel = $('#tierSelect');
    sel.innerHTML = '';
    const list = tierList();
    const pick = splitOn() ? { tier: tiersFor('free')[0] || null, why: 'free stroke, paid axes (each paid file has its own tier in step 1)' } : pickTier();
    sel.appendChild(el('option', { value: 'auto' }, pick.tier ? `Auto: ${pick.tier.name}${pick.tier.price ? ' · ' + pick.tier.price : ''}` : 'Auto'));
    list.forEach((t) => sel.appendChild(el('option', { value: t.id }, `${t.name}${t.price ? ' · ' + t.price : ''}`)));
    if (!list.length) sel.appendChild(el('option', { value: '' }, 'No tiers set (Settings › Patreon tiers)'));
    sel.value = S.post.tierAuto ? 'auto' : S.post.tier || '';
    const t = currentTier();
    const fx = t && AIR.Effects.LIST.find((f) => f.id === t.effect);
    const why = S.post.tierAuto ? `Picked from the script: ${pick.why}` : pick.tier && t && pick.tier.id !== t.id ? `Set by hand (the script alone would be ${pick.tier.name}: ${pick.why})` : 'Set by hand';
    $('#tierHint').textContent = (t ? why : '') + (fx ? ` · Patreon image effect: ${fx.label}` : '');
  }
  // The lowest tier whose length limits cover this script: single-axis
  // stroke scripts use "single", anything with more axes uses "multi".
  function scriptLengthSec() {
    if (S.collection) return Math.round(S.durationSec || 0); // a collection: all its videos together
    const ends = S.files.funscripts.map((f) => f.end || 0).filter((e) => e > 0);
    return Math.round(ends.length ? Math.max(...ends) : S.durationSec || 0);
  }
  // ---- free stroke, paid axes: one post where the stroke is free (Free Scripts on EroScripts, public
  // on Patreon) and the other files are for patrons, each file at its own tier. One the download site
  // page holds them all and locks each file below its tier (MegaNavy's file_tiers). ----
  // a collection: on when it's free and any of its videos has a file that isn't free (each video keeps its own)
  // 0.44.0: "free stroke, paid axes" is retired: every file of a free post is free, every file of a paid post is paid
  const splitOn = () => false;
  const tierById = (id) => tierList().find((t) => t.id === id) || null;
  function defaultSplitTier() {
    const paid = tierList().filter((t) => !t.free);
    const ends = S.files.funscripts.map((f) => f.end || 0).filter((e) => e > 0);
    const len = Math.round(ends.length ? Math.max(...ends) : S.durationSec || 0);
    const fit = paid.filter((t) => t.auto !== false).find((t) => t.multi === null || (t.multi > 0 && len <= t.multi));
    return (fit || paid.find((t) => t.id === settings.defaultPaidTier) || paid[0] || {}).id || '';
  }
  // a file's tier in a free-stroke post: 'free' or a paid tier's id (the stroke is free unless you change it)
  function fileTierId(f) {
    if (S.collection) return f.tier && (f.tier === 'free' || tierById(f.tier)) ? f.tier : 'free';
    const m = (S.post.fileMeta || {})[f.name] || {};
    if (m.tier && (m.tier === 'free' || tierById(m.tier))) return m.tier;
    return f.axis === 'stroke' ? 'free' : defaultSplitTier();
  }
  const fileLocked = (f) => splitOn() && fileTierId(f) !== 'free';
  // Free stroke, paid axes: the EroScripts topic only has the free files, so its axis tags (and
  // multi-axis / single-axis) follow those. null = every axis is in the topic.
  function esFreeAxes() {
    if (!splitOn()) return null;
    const files = S.collection ? S.collection.items.flatMap((it) => (it.scripts || []).filter((f) => !f.tier || f.tier === 'free'))
      : S.files.funscripts.filter((f) => !fileLocked(f));
    return U.uniq(files.map((f) => f.axis || 'stroke'));
  }
  const esTagState = () => ({ ...S, esFreeAxes: esFreeAxes() });
  // 'Followers' is the free Patreon tier: not in the EroScripts topic, but free for anyone who follows on Patreon
  const lockText = (t) => (!t ? '' : t.free ? `free for ${t.name || 'Patreon followers'} on Patreon` : `${t.name} and up`);
  // the paid files by tier, lowest tier first
  function splitGroups() {
    const order = tierList();
    const out = [];
    for (const f of S.files.funscripts) {
      if (!fileLocked(f)) continue;
      const id = fileTierId(f);
      const t = tierById(id) || { id, name: id, price: '' };
      let g = out.find((x) => x.tier.id === t.id);
      if (!g) { g = { tier: t, files: [] }; out.push(g); }
      g.files.push(f);
    }
    return out.sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier));
  }
  const splitWhat = (fs) => U.uniq(fs.map((f) => (F.AXIS_LABEL[f.axis] || f.axis) + (f.variant ? ` (${f.variant})` : ''))).join(', ');
  // the lines in the posts about the paid axes (EroScripts topic, Patreon text)
  function splitMd(forPatreon) {
    if (!splitOn()) return '';
    const gs = splitGroups();
    if (!gs.length) return '';
    const L = settings.library || {};
    const lib = L.on && L.url ? L.url : '';
    const gate = forPatreon && S.post.gateUrl ? S.post.gateUrl : '';
    const where = gate ? `its [download page](${gate})` : lib ? `the [library](${lib})` : `[my Patreon](${settings.patreonHomeUrl || ''})`;
    const rows = gs.map((g) => `* **${splitWhat(g.files)}**: ${g.tier.free ? `free for my Patreon ${g.tier.name || 'followers'} (follow me on Patreon, no payment)` : `${g.tier.name}${g.tier.price ? ` (${g.tier.price})` : ''} and up`}`);
    const anyPaid = gs.some((g) => !g.tier.free);
    return `:lock: The other axes are for my ${anyPaid ? 'patrons' : 'Patreon followers'}, on ${where}${lib || gate ? ' (sign in with Patreon)' : ''}:\n${rows.join('\n')}`;
  }
  function pickTier() {
    const len = scriptLengthSec();
    const multi = axisNames().length > 1;
    const kind = multi ? 'multi-axis' : 'single-axis stroke';
    const why = `${U.fmtTime(len)} ${kind}`;
    if (!S.files.funscripts.length) return { tier: null, why: 'no script loaded' };
    const fits = (t) => {
      const lim = multi ? t.multi : t.single;
      if (lim === undefined) return false;
      return lim === null || (lim > 0 && len <= lim);
    };
    const tier = tierList().filter((t) => t.auto !== false).find(fits) || tierList().filter((t) => !t.free).slice(-1)[0] || null;
    return { tier, why };
  }
  // when the tier is on Auto: pick it from the script and match free / paid to it
  function autoTier(silent) {
    // free stroke, paid axes: the post itself is free; each paid file has its own tier
    // (a collection whose videos have locked files is free too, unless you pick PAID yourself)
    const collTiers = S.collection && S.post.tierAuto && S.collection.items.some((it) => (it.scripts || []).some((f) => f.tier && f.tier !== 'free'));
    if (splitOn() || collTiers) { const ft = tiersFor('free')[0]; if (ft && S.post.tier !== ft.id) applyTier(ft.id, silent); else renderTierSelect(); return; }
    if (!S.post.tierAuto) { renderTierSelect(); return; }
    const { tier } = pickTier();
    if (!tier) { renderTierSelect(); return; }
    applyTier(tier.id, silent);
  }
  // silent: don't refresh the posts (the caller does)
  function applyTier(id, silent) {
    S.post.tier = id || '';
    const t = currentTier();
    if (t && !!t.free !== (S.post.mode !== 'paid')) setMode(t.free ? 'free' : 'paid', true); // the tier decides free or paid
    if (t) {
      if (S.post.mode === 'paid') { S.post.tierName = t.name; S.post.price = t.price || ''; }
      else { S.post.tierName = ''; S.post.price = ''; }
      $('#tierName').value = S.post.tierName; $('#tierPrice').value = S.post.price;
      if (S.patreon.wind && t.effect) {
        const valid = AIR.Effects.LIST.some((f) => f.id === t.effect);
        S.patreon.wind.on = valid;
        if (valid && S.patreon.wind.effect !== t.effect) { S.patreon.wind.effect = t.effect; S.patreon.wind.seconds = fxSeconds(t.effect); }
        S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage; // needs exporting again
        syncWindControls(); drawBlurEditor();
      }
    }
    renderTierSelect();
    if (!silent) refreshAll();
  }

  // ===========================================================================
  // Files
  // ===========================================================================
  const isVideo = (p) => VIDEO_EXT.includes(U.ext(p));
  const isFun = (p) => U.ext(p) === 'funscript';

  // opts: { draftPath } loads that saved draft without asking (the Edit tab remaking a post's previews)
  async function loadPaths(paths, opts = {}) {
    // several videos picked or dropped at once: a collection, each one set up in turn
    const vids = U.uniq(paths.filter(isVideo));
    if (vids.length > 1 && !opts.single) {
      if (S.collection) { await collAddPaths(paths); return; }
      const ok = await confirmBox(`${vids.length} videos`, `Make a collection with these ${vids.length} videos (one post, each video in its own section)? They open one at a time: set each one up (source, pictures, 1 to 3 previews rendered in step 6), then Add to the collection, and the next one opens. Or just open the first one as a normal post.`, 'Make a collection', 'Just the first one');
      if (ok) {
        const f = await newCollection();
        if (!f) return;
        await openCollection(f);
        await collAddPaths(vids);
        return;
      }
      paths = [vids[0], ...paths.filter((p) => !isVideo(p))];
    }
    if (S.collection) await saveCollection(true).catch(() => {}); // a collection open here is kept
    // a collection (collection.json) opens as one
    if (paths.some(isCollFile)) { if (S.files.video && S.outputDir && !S.collection) await saveDraft().catch(() => {}); await openCollection(paths.find(isCollFile)); return; }
    let video = paths.find(isVideo) || null;
    let funs = paths.filter(isFun);
    if (!video && !funs.length) { U.toast('Drop a video and/or .funscript file', 'warn'); return; }
    // only funscripts while a video is open: add them to it
    if (!video && S.files.video) { await addFunscripts(funs); return; }
    const dir = U.dirname(video || funs[0]);
    const names = (await api.listDir(dir)).filter((f) => !f.dir).map((f) => f.name);
    const stripRes = (b) => b.replace(/-(2160|1440|1080|720|480|360|240)p?$/i, '');
    let fbase = funs.length ? F.commonBase(funs) : '';
    if (!video) {
      const hit = names.find((n) => isVideo(n) && [U.stripExt(n), stripRes(U.stripExt(n))].some((vbn) => funs.every((f) => F.matchesBase(f, vbn))));
      if (hit) video = U.join(dir, hit);
    }
    if (video) {
      const vb = U.stripExt(U.basename(video));
      fbase = names.some((n) => isFun(n) && F.matchesBase(n, vb)) ? vb : stripRes(vb);
      // every funscript for this video: axis files and versions (e.g. a 1200-speed stroke)
      names.filter((n) => isFun(n) && F.matchesBase(n, fbase)).forEach((n) => funs.push(U.join(dir, n)));
    }
    funs = U.uniq(funs);

    const prevPost = S.post;
    const prevView = S.view, prevOverlay = S.overlay;
    stopBgAlt();
    S = blankState();
    S.view = prevView || { ...settings.sr6View };
    S.overlay = prevOverlay || { ...settings.overlay };
    S.wm = newWatermark(true);
    libraryUploads();
    S.post = { ...blankState().post, devices: prevPost.devices, display: prevPost.display, vr: prevPost.vr, scriptType: prevPost.scriptType, tier: prevPost.tier, tierName: prevPost.tierName, price: prevPost.price, mode: prevPost.mode };
    if (S.patreon.wind && currentTier() && currentTier().effect) { S.patreon.wind.effect = currentTier().effect; S.patreon.wind.seconds = fxSeconds(currentTier().effect); S.patreon.wind.on = AIR.Effects.LIST.some((f) => f.id === currentTier().effect); }
    S.patreon.blur = settings.patreonImage.blur; S.patreon.feather = settings.patreonImage.feather; S.patreon.mode = settings.patreonImage.mode;
    S.files.video = video;

    S.files.base = fbase;
    await readFunscripts(funs);
    rebuildScripts();
    await loadTimelapse(names, dir);

    const base = U.stripExt(U.basename(video || funs[0])).replace(/\.(roll|pitch|twist|surge|sway)$/i, '');
    const postName = postFolderName(base);
    const root = (settings.postFolderRoot || '').trim();
    S.outputDir = U.join(root || dir, postName);
    if (root) await adoptPostFolder(U.join(dir, postName), S.outputDir); // (one left next to the video comes along)

    if (video) {
      const v = $('#mainVideo');
      v.src = U.mediaUrl(video);
      await new Promise((res) => { v.onloadedmetadata = res; v.onerror = res; });
      S.videoInfo = { duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight };
    } else {
      $('#mainVideo').removeAttribute('src');
    }
    S.durationSec = S.videoInfo.duration || (S.stats ? S.stats.durationSec : 0);

    // one speed line per funscript (written to disk on render)
    makeSpeedGraphs(false);
    timelapsePreview();

    // source detection
    S.source.candidates = Sites.detect(video || funs[0], settings.sites);
    const top = S.source.candidates[0];
    if (top) { S.source.siteId = top.siteId; S.source.id = top.id; }
    renderFileInfo();
    renderSourceBox();
    updateSourceUrl();
    syncInputsFromState();
    S.post.tierAuto = true; // each new video starts on Auto
    autoTier(true);
    findClips(false);
    blurEditorLoadVideo();

    if (opts.draftPath && (await api.exists(opts.draftPath))) {
      S.outputDir = U.dirname(opts.draftPath); // the post's own folder: new files replace its old ones
      await loadDraft(opts.draftPath);
      return;
    }
    const draftPath = U.join(S.outputDir, 'draft.json');
    if (await api.exists(draftPath)) {
      const ok = await confirmBox('Saved draft found', 'Load the draft saved for this video? (Choosing No starts fresh; the draft file stays on disk.)', 'Load draft', 'Start fresh');
      if (ok) { await loadDraft(draftPath); return; }
    }
    refreshAll();
    if (top) fetchSource();
  }

  // ---- post folders: all in one place (Settings › Post folders go in) ----
  const postFolderName = (base) => (settings.outputFolderName || '{name}_post').replace('{name}', base);
  const normPath = (x) => String(x || '').replace(/[\\/]+/g, '\\').replace(/\\$/, '').toLowerCase();
  const samePath = (a, b) => normPath(a) === normPath(b);

  // a post folder made before (next to the video) moves into the post folders' place, unless one is already there
  async function adoptPostFolder(old, now) {
    if (samePath(old, now) || !(await api.exists(old)) || (await api.exists(now))) return false;
    const r = await api.moveDir(old, now);
    if (r.ok) U.toast('Moved this video\'s post folder into ' + U.basename(U.dirname(now)), 'ok', 5000);
    else U.toast('Could not move the post folder (' + r.error + '): using ' + old, 'warn', 7000);
    if (!r.ok) S.outputDir = old;
    return r.ok;
  }

  // once at start: the post folders still next to their videos in the project folders (the folders beside
  // the post folders' place: Free, Paid, Other, Working) move into it
  async function gatherPostFolders() {
    const root = (settings.postFolderRoot || '').trim();
    if (!root) return;
    const parent = U.dirname(root);
    if (!parent || samePath(parent, root) || !(await api.exists(parent))) return;
    const tpl = settings.outputFolderName || '{name}_post';
    const at = tpl.indexOf('{name}');
    if (at < 0) return;
    const pre = tpl.slice(0, at), post = tpl.slice(at + 6);
    if (!pre && !post) return;
    let moved = 0, kept = 0;
    for (const sub of await api.listDir(parent)) {
      const folder = U.join(parent, sub.name);
      if (!sub.dir || samePath(folder, root)) continue;
      for (const e of await api.listDir(folder)) {
        if (!e.dir || !e.name.startsWith(pre) || !e.name.endsWith(post) || e.name.length <= pre.length + post.length) continue;
        const from = U.join(folder, e.name);
        if (!(await api.exists(U.join(from, 'draft.json'))) && !(await api.listDir(from)).length) continue;
        const r = await api.moveDir(from, U.join(root, e.name));
        if (r.ok) moved++; else kept++;
      }
    }
    if (moved || kept) U.toast(`Post folders: moved ${moved} into ${U.basename(root)}` + (kept ? ` (${kept} left where they are: one of that name is already there)` : ''), moved ? 'ok' : 'warn', 7000);
  }

  function scriptVersions() {
    const notes = S.post.versionNotes || {};
    return F.versions(S.files.funscripts, S.post.versionLabels || {}, S.post.versionOrder || []).map((g) => ({ ...g, note: (notes[g.key] || '').trim() }));
  }

  // ---- script files: read, rebuild, add more, change axis / version ----
  async function readFunscripts(paths) {
    let n = 0;
    for (const p of paths) {
      if (S.files.funscripts.some((f) => f.path === p)) continue;
      try {
        const parsed = F.parse(await api.readText(p));
        const { axis, variant } = F.describeFile(p, S.files.base || '');
        const st = F.stats(parsed.actions);
        parsedCache.set(p, parsed);
        const acts = parsed.actions || [];
        S.files.funscripts.push({ path: p, axis, variant, auto: { axis, variant }, name: U.basename(p), maxSpeed: st.maxSpeed, actions: st.actions, end: acts.length ? acts[acts.length - 1].at / 1000 : 0 });
        n++;
      } catch (err) { U.toast('Could not read ' + U.basename(p) + ': ' + err.message, 'err'); }
    }
    return n;
  }
  // applies the manager's changes, then picks the files the previews use
  function rebuildScripts() {
    const removed = S.post.removedFiles || [];
    S.files.funscripts = S.files.funscripts.filter((f) => !removed.includes(f.name));
    for (const f of S.files.funscripts) {
      const m = (S.post.fileMeta || {})[f.name] || {};
      f.axis = m.axis || f.auto.axis;
      f.variant = m.variant != null ? m.variant : f.auto.variant;
      f.primary = false;
    }
    S.files.funscripts.sort((a, b) => F.AXIS_ORDER.indexOf(a.axis) - F.AXIS_ORDER.indexOf(b.axis) || (a.variant || '').localeCompare(b.variant || ''));
    // the previews use one file per axis: the first version in your order
    // (the standard one unless you moved another up), else the slowest
    S.axes = {};
    const vers = scriptVersions();
    for (const axis of F.AXIS_ORDER) {
      const same = S.files.funscripts.filter((f) => f.axis === axis);
      if (!same.length) continue;
      const g = vers.find((v) => v.files.some((f) => f.axis === axis));
      const pick = (g && g.files.find((f) => f.axis === axis)) || same.slice().sort((a, b) => a.maxSpeed - b.maxSpeed)[0];
      pick.primary = true;
      S.axes[axis] = { ...parsedCache.get(pick.path), path: pick.path };
    }
    S.stats = F.stats(S.axes.stroke ? S.axes.stroke.actions : []);
  }
  // ---- previews per set: each preview can show a different set (version) of the funscripts ----
  // c.ver = the version key the preview uses (null = the first version in your order).
  // With two or more sets a preview uses its set's own files: a "left person" preview never borrows
  // the "right person" roll. A set that's only another speed (named by a number, e.g. "1200") also
  // uses the standard set's other axes.
  function axesFor(ver) {
    const vers = scriptVersions();
    if (vers.length < 2) return S.axes;
    const g = vers.find((v) => v.key === (ver == null ? vers[0].key : ver)) || vers[0];
    const std = /^\d+$/.test(g.key) ? vers.find((v) => v.key === '') : null;
    const out = {};
    for (const axis of F.AXIS_ORDER) {
      const f = g.files.find((x) => x.axis === axis) || (std && std.files.find((x) => x.axis === axis));
      if (f && parsedCache.has(f.path)) out[axis] = { ...parsedCache.get(f.path), path: f.path };
    }
    return Object.keys(out).length ? out : S.axes;
  }
  // a set's short name: the name you gave it in the script manager, else "Standard" / "Left" / "1200 speed"
  function setName(g) {
    const own = (S.post.versionLabels || {})[g.key];
    if (own) return own;
    if (g.key === '') return 'Standard';
    if (/^\d+$/.test(g.variant)) return (g.speed ? g.speed.short : g.variant) + ' speed';
    return g.variant.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  // the set a clip uses (null when there's one set, or the clip's set is gone)
  function clipVer(c) {
    if (!c || c.ver == null) return null;
    const vers = scriptVersions();
    return vers.length > 1 && vers.some((v) => v.key === c.ver) ? c.ver : null;
  }
  const clipAxes = (c) => axesFor(clipVer(c));
  // the set's name, for the clip list, the timeline and the picture's alt text (blank with one set)
  function clipSetLabel(c) {
    const vers = scriptVersions();
    if (vers.length < 2) return '';
    const v = clipVer(c);
    return setName(vers.find((x) => x.key === (v == null ? vers[0].key : v)) || vers[0]);
  }
  // the player follows the clip you're looping, else the selected clip
  function viewAxes() { return clipAxes(loopRange || S.clips.find((x) => x.id === S.selClip)); }
  // ---- each set has its own device and logo spot on the previews ----
  // S.overlay, S.view, S.wm.clip (spot) and S.wm.tag always hold the layout of one set, S.liveSet.
  // Showing or rendering a clip of another set puts the current one away in S.setLayouts and takes
  // that set's out, so moving the device or logo changes it for the set you're looking at only.
  // A set that has none yet starts from the first set's.
  const WM_SPOT = ['x', 'y', 'size', 'angle'];
  function setKeyOf(c) {
    const vers = scriptVersions();
    if (vers.length < 2) return null;
    const v = clipVer(c);
    return v == null ? vers[0].key : v;
  }
  function snapLayout() {
    const clip = {};
    for (const k of WM_SPOT) if (S.wm && S.wm.clip && S.wm.clip[k] != null) clip[k] = S.wm.clip[k];
    return { overlay: { ...S.overlay }, view: { ...S.view }, clip, tag: { ...((S.wm && S.wm.tag) || {}) } };
  }
  function applyLayout(L) {
    S.overlay = { ...S.overlay, ...L.overlay };
    S.view = { ...S.view, ...L.view };
    if (S.wm) {
      const clip = { ...S.wm.clip };
      for (const k of WM_SPOT) delete clip[k];
      S.wm.clip = { ...clip, ...L.clip };
      S.wm.tag = { ...L.tag };
    }
  }
  function useSetLayout(key) {
    if (!S.setLayouts) S.setLayouts = {};
    const live = S.liveSet == null ? null : S.liveSet;
    if (key == null || key === live) return false;
    const vers = scriptVersions();
    if (live != null) S.setLayouts[live] = snapLayout();
    else if (!S.setLayouts[vers[0].key]) S.setLayouts[vers[0].key] = snapLayout(); // the layout so far is the first set's
    const L = S.setLayouts[key] || S.setLayouts[vers[0].key];
    if (L) applyLayout(L);
    S.liveSet = key;
    return true;
  }
  // the layouts saved with the draft (the live one put away first)
  function setLayoutsForDraft() {
    if (S.liveSet != null) { if (!S.setLayouts) S.setLayouts = {}; S.setLayouts[S.liveSet] = snapLayout(); }
    return S.setLayouts && Object.keys(S.setLayouts).length ? S.setLayouts : null;
  }
  // the player's set: the clip you loop, else the selected clip, else the first set
  function syncPlayerLayout() {
    if (!useSetLayout(setKeyOf(loopRange || S.clips.find((x) => x.id === S.selClip)))) return;
    syncViewControls(); syncOverlayControls(); syncWmControls(); setLayoutNote();
  }
  function setLayoutNote() {
    const n = $('#setLayoutNote');
    if (!n) return;
    const vers = scriptVersions();
    n.classList.toggle('hidden', vers.length < 2);
    if (vers.length < 2) return;
    const key = S.liveSet == null ? vers[0].key : S.liveSet;
    const g = vers.find((v) => v.key === key) || vers[0];
    n.innerHTML = '';
    n.append(el('b', {}, `Spot for the ${setName(g)} set. `),
      'Each set has its own device and logo spot (and turn and zoom): select one of its clips, then move them. ',
      el('button', { class: 'btn ghost tiny', title: 'Give every set the device and logo spot shown now', onclick: () => {
        const L = snapLayout();
        for (const v of scriptVersions()) S.setLayouts[v.key] = JSON.parse(JSON.stringify(L));
        U.toast('Every set uses this spot now', 'ok');
        refreshAll();
      } }, 'Use this spot for every set'));
  }
  // a copy of a clip for the next set, so the same moment can be shown for each person
  function clipForOtherSet(c) {
    const vers = scriptVersions();
    if (vers.length < 2) return;
    const used = S.clips.filter((x) => Math.abs(x.start - c.start) < 0.05).map((x) => (clipVer(x) == null ? vers[0].key : x.ver));
    const cur = clipVer(c) == null ? vers[0].key : c.ver;
    const at = vers.findIndex((v) => v.key === cur);
    const next = vers.slice(at + 1).concat(vers.slice(0, at)).find((v) => !used.includes(v.key)) || vers[(at + 1) % vers.length];
    const cl = { id: clipSeq++, start: c.start, end: c.end, score: c.score, source: c.source === 'auto' ? 'adjusted' : c.source, label: c.label, include: true, isThumb: false, ver: next.key };
    S.clips.push(cl);
    S.clips.sort((a, b) => a.start - b.start);
    S.selClip = cl.id;
    clipThumbsDirty = true;
    refreshAll();
  }
  // after a change in the manager: speed lines, tier, file list, post
  function scriptsChanged() {
    rebuildScripts();
    renderFileInfo();
    refreshSpeedGraphs();
    if (S.post.tierAuto) autoTier(true);
    refreshAll();
  }
  async function addFunscripts(paths) {
    const fresh = (paths || []).filter(isFun);
    if (!fresh.length) return;
    S.post.removedFiles = (S.post.removedFiles || []).filter((n) => !fresh.some((p) => U.basename(p) === n));
    const n = await readFunscripts(fresh);
    for (const p of fresh) if (!S.post.extraFiles.includes(p)) S.post.extraFiles.push(p);
    scriptsChanged();
    U.toast(n ? `Added ${n} funscript${n > 1 ? 's' : ''} to this video` : 'Those funscripts are already in this post', n ? 'ok' : 'warn');
  }

  // ---- speed lines: one image per uploaded funscript ----
  const parsedCache = new Map(); // path -> parsed funscript (every file, not only the ones the previews use)
  function speedGraphList() {
    const vers = scriptVersions();
    const many = vers.length > 1;
    const list = [];
    for (const g of vers) {
      for (const f of g.files) {
        const axis = F.AXIS_LABEL[f.axis] || f.axis;
        const i = list.length;
        const slug = (f.axis + (g.key ? '_' + g.key : '')).replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
        list.push({ title: many && g.label ? `${axis} · ${g.label}` : axis, file: f.name, path: f.path, name: `speed_${i + 1}_${slug}.png`, tint: i, axis: f.axis, actions: (parsedCache.get(f.path) || {}).actions || [] });
      }
    }
    return list;
  }
  // ---- the editing timelapse (Funscript Tides): the timeline from first generated to exported ----
  const TL_NAME = 'timelapse.webp';
  // the file Tides wrote: named in the main funscript's metadata.timelapse, else "<base>.timelapse.json" beside it
  async function loadTimelapse(names, dir) {
    S.timelapse = null;
    const main = S.axes.stroke || Object.values(S.axes)[0];
    const md = (main && main.metadata) || {};
    const tries = [];
    if (main && main.path && typeof md.timelapse === 'string' && md.timelapse) tries.push(U.join(U.dirname(main.path), U.basename(md.timelapse)));
    const own = `${S.files.base || ''}.timelapse.json`;
    if (S.files.base && (names || []).includes(own)) tries.push(U.join(dir, own));
    for (const p of U.uniq(tries)) {
      try {
        if (!(await api.exists(p))) continue;
        const lapse = await AIR.Timelapse.parse(await api.readText(p));
        // only the axes that are in this post
        lapse.axes = lapse.axes.filter((a) => S.axes[a]);
        if (!lapse.axes.length) continue;
        S.timelapse = { ...lapse, path: p, sig: `${p}|${lapse.frames.length}|${lapse.edits}|${lapse.frames[lapse.frames.length - 1].t}` };
        return S.timelapse;
      } catch (err) { console.warn('timelapse', p, err); }
    }
    return null;
  }
  const timelapseOn = () => !!(S.timelapse && !S.collection && !S.post.timelapseOff);
  function timelapseSize() {
    const sg = settings.speedGraph || { width: 690, height: 64 };
    return AIR.Timelapse.layout(S.timelapse, sg.width || 690, Math.max(56, sg.height || 64));
  }
  // until it is rendered, the post shows the finished picture
  function timelapsePreview() {
    if (!S.timelapse) return;
    const m = S.media.timelapse;
    if (m && m.path && m.sig === S.timelapse.sig) return;
    const L = timelapseSize();
    const c = document.createElement('canvas');
    c.width = L.W; c.height = L.H;
    AIR.Timelapse.drawFrame(c, S.timelapse, S.timelapse.frames.length - 1, { laneH: L.laneH, durationSec: S.durationSec });
    S.uploads[TL_NAME] = c.toDataURL('image/png');
    S.media.timelapse = { name: TL_NAME, w: L.W, h: L.H, temp: true };
  }
  // the animated WebP in the post folder (step 6's render)
  async function renderTimelapse(onProgress) {
    const T = AIR.Timelapse, lapse = S.timelapse;
    const L = timelapseSize();
    const c = document.createElement('canvas');
    c.width = L.W; c.height = L.H;
    const lane = document.createElement('canvas');
    const fps = T.fpsFor(lapse);
    const seq = T.sequence(lapse, fps);
    const id = await api.encodeBegin();
    let buf = null, last = -1;
    for (let i = 0; i < seq.length; i++) {
      if (renderJob && renderJob.cancelled) throw new Error('Cancelled');
      if (seq[i] !== last) { // (a held picture is drawn once)
        T.drawFrame(c, lapse, seq[i], { laneH: L.laneH, laneCanvas: lane, durationSec: S.durationSec });
        buf = await U.canvasToBuffer(c, 'image/png');
        last = seq[i];
      }
      await api.encodeFrame(id, i, buf, 'png');
      if (onProgress) onProgress((i + 1) / seq.length);
    }
    const out = U.join(S.outputDir, TL_NAME);
    const res = await api.encodeFinish(id, { fps, format: 'webp', outPath: out, quality: 82, ffmpeg: settings.ffmpegPath });
    if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
    S.media.timelapse = { path: res.outPath, size: res.size, w: L.W, h: L.H, format: 'webp', name: TL_NAME, sig: lapse.sig, frames: lapse.frames.length, edits: lapse.edits };
    S.uploads[TL_NAME] = U.mediaUrl(res.outPath) + '?v=' + Date.now();
    return S.media.timelapse;
  }
  // the template's {{timelapse}}: nothing when there is none, it is off, or (posting for real) it isn't rendered
  function timelapseVar() {
    if (!timelapseOn()) return null;
    const m = S.media.timelapse;
    if (!m || (liveBuild && !m.path)) return null;
    const n = S.timelapse.edits;
    return { name: 'Editing timelapse', src: mediaSrc(TL_NAME), w: m.w, h: m.h, edits: n, editsText: n ? `${n} edit${n === 1 ? '' : 's'}` : 'edited' };
  }
  // step 6: the box with its own player (the pictures in turn, as the WebP will play them)
  let tlPlay = null;
  function refreshTimelapseBox() {
    const box = $('#timelapseBox');
    if (!box) return;
    const lapse = S.timelapse;
    box.classList.toggle('hidden', !lapse || !!S.collection);
    if (!lapse || S.collection) { if (tlPlay) { clearInterval(tlPlay.timer); tlPlay = null; } return; }
    $('#timelapseOn').checked = !S.post.timelapseOff;
    const m = S.media.timelapse;
    const done = m && m.path && m.sig === lapse.sig;
    $('#timelapseNote').textContent = `${lapse.frames.length} pictures of the timeline, ${lapse.edits} edit${lapse.edits === 1 ? '' : 's'} in Funscript Tides (${lapse.axes.map((a) => F.AXIS_LABEL[a] || a).join(', ')}). ` +
      (S.post.timelapseOff ? 'Left out of the post.' : done ? `Rendered: ${TL_NAME}.` : 'Rendered with the media below; until then the post shows the finished picture.');
    const cv = $('#timelapseCanvas');
    const L = timelapseSize();
    if (cv.width !== L.W || cv.height !== L.H) { cv.width = L.W; cv.height = L.H; }
    if (!tlPlay || tlPlay.lapse !== lapse) {
      if (tlPlay) clearInterval(tlPlay.timer);
      const fps = AIR.Timelapse.fpsFor(lapse);
      tlPlay = { lapse, seq: AIR.Timelapse.sequence(lapse, fps), i: 0, last: -1, fps, playing: false, timer: 0, lane: document.createElement('canvas') };
      drawTlPlayer();
    }
  }
  function drawTlPlayer() {
    if (!tlPlay) return;
    const k = tlPlay.playing ? tlPlay.seq[tlPlay.i % tlPlay.seq.length] : tlPlay.lapse.frames.length - 1;
    if (k === tlPlay.last && !tlPlay.force) return;
    tlPlay.last = k; tlPlay.force = false;
    const L = timelapseSize();
    AIR.Timelapse.drawFrame($('#timelapseCanvas'), tlPlay.lapse, k, { laneH: L.laneH, laneCanvas: tlPlay.lane, durationSec: S.durationSec });
  }
  function toggleTlPlayer() {
    if (!tlPlay) return;
    tlPlay.playing = !tlPlay.playing;
    $('#btnTimelapsePlay').textContent = tlPlay.playing ? '❚❚ Pause' : '▶ Play';
    clearInterval(tlPlay.timer);
    tlPlay.i = 0; tlPlay.force = true;
    if (tlPlay.playing) tlPlay.timer = setInterval(() => { tlPlay.i++; drawTlPlayer(); }, 1000 / tlPlay.fps);
    drawTlPlayer();
  }

  // write: also save the PNGs into the post folder (render, or a label change after a render)
  async function makeSpeedGraphs(write) {
    const list = speedGraphList();
    const sg = settings.speedGraph || { width: 690, height: 64 };
    // files of the same axis share a scale, so versions compare at a glance
    const smoothSec = Math.min(4, Math.max(0.5, (S.durationSec || 60) / 150));
    const top = {};
    for (const it of list) for (const v of G.speedProfile(it.actions, S.durationSec, 400, smoothSec)) top[it.axis] = Math.max(top[it.axis] || 0, v);
    const out = [];
    for (const it of list) {
      const opts = { title: it.title, file: it.file, tint: it.tint, scaleMax: Math.max(60, (top[it.axis] || 0) * 1.08), smoothSec };
      if (write) {
        const r = await R.exportSpeedLine(it.actions, S.durationSec, U.join(S.outputDir, it.name), sg.width, sg.height, opts);
        out.push({ ...r, name: it.name, title: it.title });
        S.uploads[it.name] = U.mediaUrl(r.path) + '?v=' + Date.now();
      } else {
        const c = document.createElement('canvas');
        c.width = sg.width; c.height = sg.height;
        G.drawSpeedLine(c, it.actions, S.durationSec, opts);
        S.uploads[it.name] = c.toDataURL('image/png');
        out.push({ name: it.name, title: it.title, w: c.width, h: c.height, temp: true });
      }
    }
    S.media.speedGraphs = out;
    return out;
  }
  let speedTimer = 0;
  function refreshSpeedGraphs() {
    clearTimeout(speedTimer);
    speedTimer = setTimeout(async () => {
      const wasWritten = (S.media.speedGraphs || []).some((g) => g.path);
      await makeSpeedGraphs(wasWritten);
      refreshAll();
    }, 350);
  }

  // The clips that go in the post, in order. Rendered clips use their file;
  // clips not rendered yet show their still frame in the preview.
  // The included clips in the order they go in the post: the timeline's order unless you
  // dragged them into another (c.pos); clips added after that go at the end
  function postClips() {
    const key = (c) => (c.pos != null ? c.pos : 1e6 + c.start);
    return S.clips.filter((c) => c.include).sort((a, b) => key(a) - key(b));
  }
  function postPreviews() {
    const out = [];
    const cs = settings.clip;
    for (const c of postClips()) {
      if (c.rendered && c.rendered.path) {
        out.push({ name: U.basename(c.rendered.path), w: c.rendered.w, h: c.rendered.h, path: c.rendered.path, size: c.rendered.size, format: c.rendered.format, rendered: true, set: clipSetLabel(c) });
      } else {
        const name = `clip-${c.id}-not-rendered.jpg`;
        S.uploads[name] = clipThumbCache.get(S.files.video + '|' + (c.start + c.end) / 2) || '';
        const L = R.layoutSize(clipKind(), $('#mainVideo'), { height: cs.height, showGraph: cs.showGraph, strokerWidthRatio: cs.strokerWidthRatio, overlay: S.overlay });
        out.push({ name, w: L.W, h: L.H, rendered: false, set: clipSetLabel(c) });
      }
    }
    return out;
  }

  // ---- script manager: every funscript in the post, grouped by version ----
  // Files with the same version name are one set (e.g. stroke + twist); the
  // sets are listed in the posts in this order, each with its name and note.
  function scriptManager() {
    const wrap = el('div', { class: 'script-mgr' });
    const vers = scriptVersions();
    const keys = vers.map((g) => g.key);
    const move = (i, d) => {
      const k = keys.slice();
      const j = i + d;
      if (j < 0 || j >= k.length) return;
      [k[i], k[j]] = [k[j], k[i]];
      S.post.versionOrder = k;
      scriptsChanged();
    };
    const setMeta = (f, patch) => {
      const m = { ...((S.post.fileMeta || {})[f.name] || {}), ...patch };
      if (m.axis === f.auto.axis) delete m.axis;
      if (m.variant != null && m.variant.trim().toLowerCase() === (f.auto.variant || '').toLowerCase()) delete m.variant;
      S.post.fileMeta = { ...(S.post.fileMeta || {}), [f.name]: m };
      scriptsChanged();
    };
    wrap.appendChild(el('div', { class: 'sm-head' },
      el('span', { class: 'k' }, 'Scripts'),
      el('span', { class: 'muted small' }, 'Each box is one version, listed in the posts in this order. Files with the same version name are one multi-axis set.'),
      el('button', { class: 'btn ghost small', onclick: async () => { const p = await api.openFiles({ title: 'Add funscripts to this post', filters: [{ name: 'Funscript', extensions: ['funscript'] }] }); if (p.length) addFunscripts(p); } }, '+ Add funscripts…')));
    vers.forEach((g, i) => {
      const card = el('div', { class: 'sm-ver' });
      const label = el('input', { class: 'sm-label', value: S.post.versionLabels[g.key] || '', placeholder: g.auto || (g.key ? g.variant : 'Standard'), title: 'How this version is named in the posts' });
      label.addEventListener('input', () => { S.post.versionLabels[g.key] = label.value; refreshAll(); refreshSpeedGraphs(); });
      const note = el('textarea', { class: 'sm-note', rows: 1, placeholder: 'Note for users (optional), shown with its speed line and download, e.g. "Bottoms out harder than the standard one" or "No speed limit: goes past 600"' });
      note.value = S.post.versionNotes[g.key] || '';
      note.addEventListener('input', () => { S.post.versionNotes = { ...S.post.versionNotes, [g.key]: note.value }; refreshAll(); });
      card.appendChild(el('div', { class: 'sm-ver-head' },
        el('div', { class: 'sm-order' },
          el('button', { class: 'btn ghost tiny', title: 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, '▲'),
          el('button', { class: 'btn ghost tiny', title: 'Move down', disabled: i === vers.length - 1, onclick: () => move(i, 1) }, '▼')),
        el('span', { class: 'sm-num' }, `${i + 1}`), label,
        el('span', { class: 'muted small' }, g.speed.label)));
      card.appendChild(note);
      for (const f of g.files) {
        const ax = el('select', { class: 'sm-axis', title: 'Axis' }, ...F.AXIS_ORDER.map((a) => el('option', { value: a, selected: a === f.axis }, F.AXIS_LABEL[a] || a)));
        ax.addEventListener('change', () => setMeta(f, { axis: ax.value }));
        const ver = el('input', { class: 'sm-vername', value: f.variant || '', placeholder: 'standard', title: 'Version name: files with the same one form a set' });
        ver.addEventListener('change', () => setMeta(f, { variant: ver.value.trim() }));
        const rm = el('button', { class: 'btn ghost tiny', title: 'Leave this file out of the post', onclick: () => {
          if (S.files.funscripts.length < 2) { U.toast('A post needs at least one funscript', 'warn'); return; }
          S.post.removedFiles = U.uniq([...(S.post.removedFiles || []), f.name]);
          S.post.extraFiles = (S.post.extraFiles || []).filter((p) => p !== f.path);
          removedPaths[f.name] = f.path;
          scriptsChanged();
        } }, '×');
        // free stroke, paid axes: who gets this file
        let tierSel = null;
        if (splitOn()) {
          const cur = fileTierId(f);
          tierSel = el('select', { class: 'sm-tier' + (cur === 'free' ? ' free' : (tierById(cur) || {}).free ? ' followers' : ' paid'), title: 'Who gets this file: Free (in the EroScripts topic) or a Patreon tier and up (locked on the download page)' },
            el('option', { value: 'free', selected: cur === 'free' }, 'Free (everyone)'),
            ...tierList().filter((t) => t.free).slice(0, 1).map((t) => el('option', { value: t.id, selected: cur === t.id, title: 'Not in the EroScripts topic; free on the download site for anyone who follows you on Patreon' }, `👥 ${t.name}`)),
            ...tierList().filter((t) => !t.free).map((t) => el('option', { value: t.id, selected: cur === t.id }, `🔒 ${t.name}`)));
          tierSel.addEventListener('change', () => setMeta(f, { tier: tierSel.value }));
        }
        card.appendChild(el('div', { class: 'sm-file' + (f.primary ? ' primary' : '') + (fileLocked(f) ? ' locked' : '') },
          el('span', { class: 'mono ellipsis', title: `${f.path}\npeak ${f.maxSpeed} u/s${f.primary ? '\nused for the previews' : ''}` }, f.name),
          ax, ver, tierSel, el('span', { class: 'muted small' }, `peak ${f.maxSpeed}`), rm));
      }
      wrap.appendChild(card);
    });
    const gone = S.post.removedFiles || [];
    if (gone.length) {
      wrap.appendChild(el('div', { class: 'muted small sm-gone' }, `Left out: ${gone.join(', ')} `,
        el('button', { class: 'link', onclick: async () => {
          const dir = U.dirname(S.files.video || (S.files.funscripts[0] || {}).path || '');
          const paths = gone.map((n) => removedPaths[n] || U.join(dir, n));
          S.post.removedFiles = [];
          await readFunscripts(paths);
          scriptsChanged();
        } }, 'put back')));
    }
    return wrap;
  }
  const removedPaths = {};


  function renderFileInfo() {
    const box = $('#fileInfo');
    box.classList.remove('hidden');
    box.innerHTML = '';
    const line = (k, ...v) => box.appendChild(el('div', { class: 'file-line' }, el('span', { class: 'k' }, k), ...v));
    if (S.files.video) line('Video', el('span', { class: 'mono ellipsis', title: S.files.video }, U.basename(S.files.video)),
      el('span', { class: 'muted' }, `${U.fmtTime(S.videoInfo.duration)} · ${S.videoInfo.width}×${S.videoInfo.height}`));
    else line('Video', el('span', { class: 'muted' }, 'none found (SR6-only previews still work)'));
    if (!S.files.funscripts.length) line('Scripts', el('span', { class: 'muted' }, 'none found'));
    box.appendChild(scriptManager());
    if (S.stats) line('Stats', el('span', { class: 'muted' }, `${S.stats.actions} actions · avg ${S.stats.avgSpeed} u/s · peak ${S.stats.maxSpeed} u/s · ${S.stats.strokesPerMin} strokes/min`));
    line('Post folder', el('span', { class: 'mono ellipsis muted', title: S.outputDir }, S.outputDir));
  }

  // ===========================================================================
  // Source detection + fetch
  // ===========================================================================
  const getSite = (id) => (settings.sites || []).find((s) => s.id === id);

  function renderSourceBox() {
    $('#sourceBox').classList.remove('hidden');
    const sel = $('#siteSelect');
    sel.innerHTML = '';
    const candIds = S.source.candidates.map((c) => c.siteId);
    const ordered = [...candIds.map(getSite).filter(Boolean), ...settings.sites.filter((s) => !candIds.includes(s.id))];
    ordered.forEach((s) => sel.appendChild(el('option', { value: s.id }, s.name + (candIds.includes(s.id) ? ' (match)' : ''))));
    sel.value = S.source.siteId || (ordered[0] && ordered[0].id) || '';
    if (!S.source.siteId && ordered[0]) S.source.siteId = ordered[0].id;
    $('#siteId').value = S.source.id || '';
    renderFetchMethod();
    const c = S.source.candidates.find((x) => x.siteId === S.source.siteId);
    $('#detectWhy').textContent = c ? c.why + (S.source.candidates.length > 1 ? ` (also matches: ${S.source.candidates.slice(1).map((x) => x.site.name).join(', ')})` : '') : (S.source.candidates.length ? '' : 'No site matched the file name. If the video is saved under its title, use Find by name…; or pick the site, or paste the post link.');
  }

  function updateSourceUrl() {
    const site = getSite(S.source.siteId);
    const ex = S.source.exactUrl;
    S.source.url = site && S.source.id ? (ex && ex.siteId === site.id && ex.id === S.source.id ? ex.url : site.urlTemplate.replace('{id}', encodeURIComponent(S.source.id))) : '';
    $('#sourceLink').textContent = S.source.url || '';
    renderSourceThumb();
    renderAltSources();
    $('#sourceLink').title = S.source.url || '';
    refreshAll();
  }

  async function fetchSource() {
    const site = getSite(S.source.siteId);
    if (!site || !S.source.url) { setFetchStatus('Pick a site and enter the post ID first', 'err'); return; }
    setFetchStatus('Fetching ' + site.name + '… (a window opens if the site needs a login or check)', 'busy');
    $('#btnFetch').disabled = true;
    try {
      const method = fetchMethodFor(site);
      const apiUrl = site.apiUrlTemplate && S.source.id ? site.apiUrlTemplate.replace('{id}', encodeURIComponent(S.source.id)) : null;
      if (method === 'api') setFetchStatus('Reading ' + site.name + "'s data (no page, no ads)…", 'busy');
      let res = await api.scrape({ url: S.source.url, script: Sites.extractorFor(site, settings), apiUrl, method: method === 'api' ? 'api' : 'page',
        show: method === 'show', timeoutMs: 20000, showOnTimeout: true });
      // a data answer with nothing in it (the site answers differently than expected): read the page
      if (res.ok && res.via === 'api' && emptyInfo(site, res.data)) {
        setFetchStatus('The data request came back empty, reading ' + site.name + "'s page instead…", 'busy');
        res = await api.scrape({ url: S.source.url, script: Sites.extractorFor(site, settings), method: 'page', timeoutMs: 20000, showOnTimeout: true });
      }
      if (!res.ok) { setFetchStatus('Could not read the page: ' + res.error + '. Try another fetch method.', 'err'); return; }
      S.source.raw = res.data;
      // the page's own address (e.g. with the video's name in it) is kept for the link
      if (res.via === 'page' && res.finalUrl && res.finalUrl.includes(String(S.source.id)) && res.finalUrl.includes(site.host.replace(/^www\./, ''))) {
        S.source.exactUrl = { siteId: site.id, id: S.source.id, url: res.finalUrl };
        updateSourceUrl();
      }
      applyScrape(site, res.data);
      makeSourceThumb(false);
      findVersions(site, res.data);
      setFetchStatus(`Got info from ${site.name}${res.via === 'api' ? ' (data only)' : ''}`, 'ok');
      S.source.status = 'ok';
      setTimeout(() => startBgAltSearch(), 0); // other uploads: searched in the background from now on
    } catch (err) {
      setFetchStatus('Fetch failed: ' + err.message, 'err');
    } finally {
      $('#btnFetch').disabled = false;
      refreshAll();
    }
  }
  function emptyInfo(site, data) {
    try {
      const n = Sites.normalize(site.id, data, settings);
      return !['artists', 'characters', 'series', 'activities', 'tags'].some((k) => (n[k] || []).length);
    } catch { return true; }
  }
  function fetchMethodFor(site) {
    const m = site.fetchMethod || 'page';
    return m === 'api' && !site.apiUrlTemplate ? 'page' : m;
  }
  function renderFetchMethod() {
    const site = getSite(S.source.siteId);
    const sel = $('#fetchMethod');
    sel.innerHTML = '';
    if (!site) return;
    if (site.apiUrlTemplate) sel.appendChild(el('option', { value: 'api' }, 'Data only (no page, no ads)'));
    sel.appendChild(el('option', { value: 'page' }, 'Page, hidden, ad guard'));
    sel.appendChild(el('option', { value: 'show' }, 'Page in a window I can see'));
    sel.value = fetchMethodFor(site);
  }

  function setFetchStatus(msg, kind) { const s = $('#fetchStatus'); s.textContent = msg; s.className = 'status ' + (kind || ''); S.source.status = kind; }

  // ===========================================================================
  // Other versions: the post's parent / child posts on the source site (the
  // same video, e.g. in other outfits). Each can be switched off; a frame
  // picker shows the same moment from every version (from a few random spots)
  // and the chosen frames go in "Finding the video", each linked to its post.
  // ===========================================================================
  async function findVersions(site, raw) {
    const prev = new Map(((S.versions && S.versions.items) || []).map((x) => [x.id, x]));
    const list = [];
    const add = (r, kind) => {
      if (!r || !r.id || r.id === S.source.id || list.some((x) => x.id === r.id)) return;
      const old = prev.get(r.id);
      list.push({ id: r.id, url: r.url, thumb: r.thumb || '', kind: r.kind || kind, include: old ? old.include : true });
    };
    (raw.related || []).forEach((r) => add(r));
    // the parent's other children are versions too
    const parent = list.find((x) => x.kind === 'parent');
    if (parent && site) {
      setVersionsNote('Checking the parent post for its other versions…');
      try {
        const res = await api.scrape({ url: parent.url, script: Sites.extractorFor(site, settings), method: 'page', timeoutMs: 20000, showOnTimeout: false });
        if (res.ok && res.data) {
          if (!parent.thumb && res.data.ogImage) parent.thumb = res.data.ogImage;
          (res.data.related || []).forEach((r) => add({ ...r, kind: r.kind === 'child' ? 'sibling' : r.kind }));
        }
      } catch { /* the parent alone is still listed */ }
    }
    S.versions = { ...blankVersions(), ...(S.versions || {}), items: list };
    renderVersions();
  }
  function setVersionsNote(t) { const n = $('#versionsNote'); if (n) n.textContent = t || ''; }
  const KIND_LABEL = { parent: 'parent post', child: 'child post', sibling: 'other child of the parent' };

  function renderVersions() {
    const box = $('#versionsBox');
    if (!box) return;
    const V = S.versions || blankVersions();
    box.classList.toggle('hidden', !V.items.length);
    if (!V.items.length) return;
    const on = V.items.filter((x) => x.include).length;
    setVersionsNote(`${V.items.length} found on ${(getSite(S.source.siteId) || {}).name || 'the site'}, ${on} in the post`);
    const host = $('#versionList');
    host.innerHTML = '';
    const frameOf = (id) => (V.frames || []).find((f) => f.id === id);
    const mainF = frameOf('main');
    if (mainF) host.appendChild(el('div', { class: 'version main' }, el('img', { src: S.uploads[mainF.name] || '' }), el('div', { class: 'small' }, 'This post')));
    V.items.forEach((it) => {
      const f = frameOf(it.id);
      const src = f ? S.uploads[f.name] : it.thumb ? U.remoteUrl(it.thumb, it.url) : '';
      const chk = el('input', { type: 'checkbox', checked: it.include, title: 'Show this version in the post' });
      chk.addEventListener('change', () => { it.include = chk.checked; renderVersions(); refreshAll(); });
      host.appendChild(el('div', { class: 'version' + (it.include ? '' : ' off') },
        src ? el('img', { src, title: it.url }) : el('div', { class: 'noimg' }, 'no preview'),
        el('label', { class: 'inline small' }, chk, `${it.id}`),
        el('div', { class: 'muted small' }, KIND_LABEL[it.kind] || it.kind,
          it.status ? el('span', { class: it.status === 'local' ? 'ok' : it.status === 'none' ? 'bad' : '' }, ' · ' + ({ local: 'on disk', stream: 'from the site', none: 'no video found' }[it.status] || it.status)) : null),
        el('button', { class: 'link small', onclick: () => api.openExternal(it.url) }, 'open post')));
    });
    $('#versionFrameNote').textContent = V.time != null ? `Frame at ${U.fmtTime(V.time, true)}` : 'No frame picked yet';
  }

  // where to get each version's video: a file next to yours named by its post
  // ID, else the post page's own video (streamed, nothing saved)
  async function versionVideoSrc(it) {
    if (it.src) return it.src;
    if (S.files.video) {
      const dir = U.dirname(S.files.video);
      try {
        const names = await api.listDir(dir);
        const hit = (names || []).map((n) => (typeof n === 'string' ? n : n.name)).find((n) => VIDEO_EXT.includes(U.ext(n)) && U.stripExt(n).replace(/-(?:2160|1440|1080|720|480|360|240)p?$/i, '') === it.id);
        if (hit) { it.status = 'local'; it.src = { path: U.join(dir, hit) }; return it.src; }
      } catch { /* not on disk */ }
    }
    // the video link the search already read (checking lengths, Compare) is reused while it's fresh
    const have = it.url && !it.fresh ? freshVideoLink(it.url) : '';
    if (have) { it.status = 'stream'; it.src = { src: U.remoteUrl(have, it.url) }; return it.src; }
    try {
      const res = await siteTurn(it.url, () => api.scrape({ url: it.url, script: Sites.VIDEO_JS, method: 'page', timeoutMs: 25000, showOnTimeout: false }));
      if (res.ok && res.data && res.data.video) {
        it.status = 'stream';
        keepVideoLink(it.url, res.data.video);
        it.src = { src: U.remoteUrl(res.data.video, it.url) };
        if (!it.thumb && res.data.ogImage) it.thumb = res.data.ogImage;
        return it.src;
      }
      if (res && res.data && res.data.ogImage && !it.thumb) it.thumb = res.data.ogImage;
      it.why = res && res.data && res.data.why ? res.data.why : res && !res.ok ? 'timeout' : 'none';
    } catch { it.why = 'error'; }
    it.status = 'none';
    return null;
  }

  // spots spread over the script's active part, jittered so each shuffle differs
  function randomSpots(n, dur) {
    const a = (S.axes.stroke && S.axes.stroke.actions) || [];
    const t0 = a.length ? a[0].at / 1000 : dur * 0.05, t1 = a.length ? a[a.length - 1].at / 1000 : dur * 0.95;
    const lo = Math.max(0.5, t0), hi = Math.max(lo + 1, Math.min(dur - 0.5, t1));
    return Array.from({ length: n }, (_, i) => lo + ((i + 0.15 + Math.random() * 0.7) / n) * (hi - lo));
  }
  function grabFrame(v, w) {
    const h = Math.round(w * (v.videoHeight || 9) / (v.videoWidth || 16));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    return c;
  }

  async function openFramePicker() {
    const V = S.versions || blankVersions();
    const items = V.items.filter((x) => x.include);
    if (!S.files.video) { U.toast('Load the video first', 'warn'); return; }
    if (!items.length) { U.toast('Tick at least one other version first', 'warn'); return; }
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const status = el('p', { class: 'muted' }, 'Loading the videos…');
    const cells = el('div', { class: 'frame-row single' });
    const slider = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, class: 'frame-slider', disabled: true });
    const timeLbl = el('span', { class: 'mono frame-time' }, '0:00');
    const back = el('button', { class: 'btn ghost small', title: 'One frame back (Left arrow)' }, '◀');
    const fwd = el('button', { class: 'btn ghost small', title: 'One frame forward (Right arrow)' }, '▶');
    const rnd = el('button', { class: 'btn ghost small', title: 'Jump to a random spot in the script' }, 'Random spot');
    const use = el('button', { class: 'btn primary', disabled: true }, 'Use this frame');
    let videos = [];
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'Escape') close();
    };
    const close = () => {
      $('#modal').classList.add('hidden'); box.classList.remove('xwide');
      window.removeEventListener('keydown', onKey);
      videos.forEach((x) => { if (x.v) { x.v.removeAttribute('src'); x.v.load(); x.v.remove(); } });
    };
    box.appendChild(el('h2', {}, 'Pick a frame for the versions'));
    box.appendChild(el('p', { class: 'hint' }, 'Slide to the moment that shows the differences best; every version shows that same moment. Arrow keys step one frame.'));
    box.appendChild(status);
    box.appendChild(cells);
    box.appendChild(el('div', { class: 'row frame-controls' }, back, slider, fwd, timeLbl, rnd));
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), use));
    $('#modal').classList.remove('hidden');
    window.addEventListener('keydown', onKey);

    // load every video once
    try {
      videos.push({ id: 'main', label: 'This post', v: await R.loadVideo(S.files.video) });
    } catch (err) { status.textContent = 'Your video could not be loaded: ' + err.message; return; }
    for (const it of items) {
      status.textContent = `Loading version ${it.id}…`;
      const src = await versionVideoSrc(it);
      let v = null;
      if (src) { try { v = await R.loadVideo(src.path ? src.path : src); } catch { it.status = 'none'; } }
      videos.push({ id: it.id, label: it.id, v });
    }
    renderVersions();
    if (videos.filter((x) => x.v).length < 2) { status.textContent = 'None of the other versions\' videos could be loaded (not on disk, and the post pages gave no video). Try logging in to the site in the Accounts tab.'; return; }
    status.textContent = '';

    // one canvas per version, redrawn as the slider moves
    const W = 300;
    videos.forEach((x) => {
      x.canvas = el('canvas', { width: W, height: Math.round(W * ((x.v && x.v.videoHeight) || 9) / ((x.v && x.v.videoWidth) || 16)) });
      cells.appendChild(el('div', { class: 'frame-cell' + (x.v ? '' : ' missing') }, x.v ? x.canvas : el('div', { class: 'small muted' }, 'no video'), el('div', { class: 'small muted' }, x.label)));
    });
    const dur = Math.min(...videos.filter((x) => x.v).map((x) => x.v.duration || Infinity), S.durationSec || Infinity);
    const total = isFinite(dur) && dur > 0 ? dur : S.durationSec || 30;
    const fps = settings.clip.fps || 15;
    let cur = V.time != null ? Math.min(V.time, total) : randomSpots(1, total)[0];
    let busy = false, pending = null;
    const show = async (t) => {
      if (busy) { pending = t; return; }
      busy = true;
      cur = Math.max(0, Math.min(total - 0.05, t));
      slider.value = Math.round((cur / total) * 1000);
      timeLbl.textContent = U.fmtTime(cur, true);
      await Promise.all(videos.filter((x) => x.v).map(async (x) => {
        await R.seek(x.v, cur);
        x.canvas.getContext('2d').drawImage(x.v, 0, 0, x.canvas.width, x.canvas.height);
      }));
      busy = false;
      if (pending != null) { const p2 = pending; pending = null; show(p2); }
    };
    const step = (d) => show(cur + d / fps);
    slider.addEventListener('input', () => show((Number(slider.value) / 1000) * total));
    back.addEventListener('click', () => step(-1));
    fwd.addEventListener('click', () => step(1));
    rnd.addEventListener('click', () => show(randomSpots(1, total)[0]));
    use.addEventListener('click', async () => {
      use.disabled = true;
      status.textContent = 'Saving the frames…';
      const t = cur;
      const frames = [];
      for (const x of videos) {
        if (!x.v) continue;
        await R.seek(x.v, t);
        const c = grabFrame(x.v, 320);
        const name = x.id === 'main' ? 'version_main.jpg' : `version_${x.id}.jpg`;
        const buf = await U.canvasToBuffer(c, 'image/jpeg', 0.88);
        const w = await api.writeBinary(U.join(S.outputDir, name), buf);
        S.uploads[name] = U.mediaUrl(w.path) + '?v=' + Date.now();
        frames.push({ id: x.id, name, path: w.path, size: w.size, w: c.width, h: c.height });
      }
      S.versions.time = t;
      S.versions.frames = frames;
      close();
      renderVersions();
      refreshAll();
      U.toast(`Frames saved at ${U.fmtTime(t, true)}`, 'ok');
    });
    slider.disabled = false; use.disabled = false;
    await show(cur);
  }

  // the versions that go in the post: this post first, then each ticked version, with their frames
  function versionFrames() {
    const V = S.versions || blankVersions();
    if (!V.frames || !V.frames.length || !S.source.url) return [];
    const byId = new Map(V.frames.map((f) => [f.id, f]));
    const out = [];
    const site = (getSite(S.source.siteId) || {}).name || 'the site';
    const main = byId.get('main');
    const items = V.items.filter((x) => x.include && byId.has(x.id));
    if (!main || !items.length) return [];
    out.push({ alt: `This post on ${site}`, url: S.source.url, src: mediaSrc(main.name), w: main.w, h: main.h, path: main.path, size: main.size, name: main.name });
    items.forEach((x) => { const f = byId.get(x.id); out.push({ alt: `Version ${x.id} on ${site}`, url: x.url, src: mediaSrc(f.name), w: f.w, h: f.h, path: f.path, size: f.size, name: f.name }); });
    return out;
  }

  // ---- the source post's picture for "Finding the video" (links to the post) ----
  // From the site's own preview image (og:image) when the fetch found one,
  // else a still from the video. Saved as source_thumb.jpg, up to 320 px.
  // ---- the picture in "Finding the video" (linked to the source post) ----
  // Comes from the site's post picture, a frame of your video or an image
  // file, with optional text on it ("Click for Video"). Saved at twice the
  // size it shows in the topic, so the text stays sharp.
  // fonts and looks for the text: AIR.Fonts (fonts.js), with holiday fonts for the US holidays coming up
  const spMax = 640; // saved size (shown at half in the topic)
  function srcPic() {
    if (!S.srcPic) S.srcPic = { source: 'site', frameT: null, filePath: '', text: { ...settings.srcPicText } };
    S.srcPic.text = { ...settings.srcPicText, ...(S.srcPic.text || {}) };
    S.srcPic.logo = { ...settings.srcPicLogo, ...(S.srcPic.logo || {}) };
    return S.srcPic;
  }
  const fitTo = (w, h, max) => { const k = Math.min(1, max / w, max / h); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
  function toCanvas(img, w0, h0) {
    const [w, h] = fitTo(w0, h0, spMax);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c;
  }
  // the picture without text, from where srcPic says
  async function srcPicBase(source) {
    const P = srcPic();
    const want = source || P.source;
    const raw = S.source.raw || {};
    if (want === 'site' && raw.ogImage && /^https?:\/\//.test(raw.ogImage)) {
      try {
        const r = await api.remoteImage(raw.ogImage, S.source.url);
        if (r && r.ok) { const bmp = await createImageBitmap(new Blob([r.data], { type: r.type })); return { canvas: toCanvas(bmp, bmp.width, bmp.height), from: 'site' }; }
      } catch { /* fall back to a video frame */ }
    }
    if (want === 'file' && P.filePath) {
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the image')); i.src = U.mediaUrl(P.filePath); });
        return { canvas: toCanvas(img, img.naturalWidth, img.naturalHeight), from: 'file' };
      } catch { /* fall back */ }
    }
    if (S.files.video) {
      try {
        const v = await R.loadVideo(S.files.video);
        const c = S.clips.find((x) => x.isThumb) || S.clips[0];
        const t = P.frameT != null ? P.frameT : c ? (c.start + c.end) / 2 : (S.durationSec || 0) * 0.3;
        await R.seek(v, t);
        const out = toCanvas(v, v.videoWidth, v.videoHeight);
        v.removeAttribute('src'); v.load(); v.remove();
        return { canvas: out, from: 'video' };
      } catch { /* no picture */ }
    }
    return null;
  }
  async function spFontReady(font) {
    await AIR.Fonts.loadSpecial(settings.customFonts);
    try { await document.fonts.load(`48px "${font}"`); } catch { /* system font */ }
  }
  // ---- special fonts: a font file of yours, or one from Google Fonts ----
  const fontDir = () => U.join(appInfo.userData, 'fonts');
  const fontTaken = (family) => AIR.Fonts.allBundled().includes(family) || (settings.customFonts || []).some((f) => f.family === family);
  async function keepFont(family, data, ext, from) {
    await AIR.Fonts.addFace(family, data);
    const file = U.join(fontDir(), family.replace(/[^\w .-]+/g, '_') + '.' + ext);
    await api.writeBinary(file, data);
    settings.customFonts = [...(settings.customFonts || []).filter((f) => f.family !== family), { family, file, from }];
    await persistSettings();
    return family;
  }
  async function addFontFile() {
    const p = await api.openFiles({ title: 'A font file', filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
    if (!p || !p[0]) return null;
    const data = await api.readBinary(p[0]);
    if (!data) { U.toast('Could not read that file', 'err'); return null; }
    let family = U.stripExt(U.basename(p[0])).replace(/[-_](Regular|Bold|Medium|Book|Normal|VariableFont.*|Variable)$/i, '').replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'My font';
    if (AIR.Fonts.allBundled().includes(family)) family += ' (yours)';
    try { return await keepFont(family, data, U.ext(p[0]) || 'ttf', 'file'); }
    catch (err) { U.toast('That file didn\'t work as a font: ' + err.message, 'err', 6000); return null; }
  }
  // Find a font: searches the Google Fonts list, shows each in your text, and adds the one you pick
  function openFontFinder(sample, onPick) {
    const old = document.querySelector('.font-finder');
    if (old) old.remove();
    const q = el('input', { placeholder: 'Search by name (e.g. snow, script, pixel)…', style: { flex: '1' } });
    const cat = el('select', {}, ...[['', 'All kinds'], ['Display', 'Display'], ['Handwriting', 'Handwriting'], ['Sans Serif', 'Sans serif'], ['Serif', 'Serif'], ['Monospace', 'Monospace']].map(([v, t]) => el('option', { value: v }, t)));
    const list = el('div', { class: 'ff-list' });
    const note = el('span', { class: 'muted small' }, 'Loading the Google Fonts list…');
    const more = el('button', { class: 'btn ghost small hidden' }, 'Show more');
    const close = () => { box.remove(); };
    const box = el('div', { class: 'font-finder', onclick: (e) => { if (e.target === box) close(); } },
      el('div', { class: 'ff-box' },
        el('div', { class: 'row' }, el('b', {}, 'Find a font'), el('span', { class: 'muted small' }, 'free fonts from Google Fonts; the one you add is saved with the app and goes under Special'), el('span', { style: { flex: '1' } }), el('button', { class: 'btn ghost small', onclick: close }, 'Close')),
        el('div', { class: 'row' }, q, cat), list, el('div', { class: 'row' }, note, el('span', { style: { flex: '1' } }), more)));
    document.body.appendChild(box);
    setTimeout(() => q.focus(), 30);
    let catalog = [], shown = 0, hits = [], gen = 0;
    const buffers = new Map();
    const queue = [];
    let running = 0;
    const pump = () => {
      while (running < 3 && queue.length) {
        const job = queue.shift();
        running++;
        job().finally(() => { running--; pump(); });
      }
    };
    const row = (f) => {
      const prev = el('div', { class: 'ff-sample' }, 'Loading…');
      const builtIn = AIR.Fonts.allBundled().includes(f.f), mine = (settings.customFonts || []).some((x) => x.family === f.f);
      const add = el('button', { class: 'btn small', disabled: builtIn || mine }, builtIn ? 'Built in' : mine ? 'Added' : 'Add');
      add.addEventListener('click', async () => {
        add.disabled = true; add.textContent = 'Adding…';
        try {
          let got = buffers.get(f.f);
          if (!got) { const r = await api.fontsGoogle(f.f); if (!r.ok) throw new Error(r.error); got = r; }
          await keepFont(f.f, got.data.slice(0), got.ext, 'google');
          add.textContent = 'Added';
          U.toast(`${f.f} added under Special fonts`, 'ok');
          if (onPick) onPick(f.f);
        } catch (err) { add.disabled = false; add.textContent = 'Add'; U.toast('Could not get it: ' + err.message, 'err', 6000); }
      });
      const r = el('div', { class: 'ff-row' }, el('div', { class: 'ff-name' }, el('b', {}, f.f), el('span', { class: 'muted small' }, f.c)), prev, add);
      const my = gen;
      queue.push(async () => {
        if (my !== gen) return;
        const res = await api.fontsGoogle(f.f).catch((e) => ({ ok: false, error: e.message }));
        if (!res.ok) { prev.textContent = 'No preview'; return; }
        buffers.set(f.f, res);
        const fam = '__ff_' + f.f;
        try { await AIR.Fonts.addFace(fam, res.data.slice(0)); prev.style.fontFamily = `"${fam}"`; prev.textContent = sample || f.f; } catch { prev.textContent = 'No preview'; }
      });
      pump();
      return r;
    };
    const showMore = () => {
      hits.slice(shown, shown + 15).forEach((f) => list.appendChild(row(f)));
      shown = Math.min(hits.length, shown + 15);
      more.classList.toggle('hidden', shown >= hits.length);
      note.textContent = hits.length ? `${hits.length} font${hits.length === 1 ? '' : 's'}, most used first` : 'No fonts with that name';
    };
    const search = () => {
      gen++; queue.length = 0;
      const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      hits = catalog.filter((f) => (!cat.value || f.c === cat.value) && words.every((w) => f.f.toLowerCase().includes(w) || f.c.toLowerCase().includes(w))).sort((a, b) => a.p - b.p);
      list.innerHTML = ''; shown = 0;
      showMore();
    };
    let t = 0;
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 250); });
    cat.addEventListener('change', search);
    more.addEventListener('click', showMore);
    api.fontsCatalog().then((r) => {
      if (!r.ok) { note.textContent = 'Couldn\'t reach Google Fonts (' + r.error + '). You can still add a font file.'; return; }
      catalog = r.list;
      search();
    });
  }
  // draws the text on ctx (W x H); returns its box for dragging
  function drawSpText(ctx, W, H, t) {
    if (!t || !t.on || !String(t.value || '').trim()) return null;
    const txt = t.caps ? String(t.value).toUpperCase() : String(t.value);
    const lines = txt.split(/\\n|\n/);
    let px = Math.max(8, Math.round(H * (t.size || 0.2)));
    ctx.save();
    const setFont = () => { ctx.font = `${px}px "${t.font}", "Segoe UI", sans-serif`; };
    setFont();
    // shrink to fit the width
    const widest = () => Math.max(...lines.map((l) => ctx.measureText(l).width));
    while (px > 8 && widest() > W * 0.94) { px = Math.floor(px * 0.94); setFont(); }
    const lh = px * 1.08, bh = lh * lines.length, bw = widest();
    const cx = U.clamp(t.x, 0, 1) * W, cy = U.clamp(t.y, 0, 1) * H, angle = t.angle || 0;
    ctx.translate(cx, cy); ctx.rotate((angle * Math.PI) / 180);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    lines.forEach((l, i) => {
      const y = -bh / 2 + lh * (i + 0.5);
      if (t.glow) { ctx.save(); ctx.shadowColor = t.glowColor || t.fill; ctx.shadowBlur = px * 0.45; ctx.fillStyle = t.glowColor || t.fill; ctx.fillText(l, 0, y); ctx.fillText(l, 0, y); ctx.restore(); }
      if (t.strokeW > 0) { ctx.strokeStyle = t.stroke; ctx.lineWidth = Math.max(1, px * t.strokeW); ctx.strokeText(l, 0, y); }
      ctx.fillStyle = t.fill; ctx.fillText(l, 0, y);
    });
    ctx.restore();
    const pad = px * 0.12;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw + 2 * pad, h: bh + 2 * pad, cx, cy, angle };
  }
  // the source site's logo on the picture (box for dragging)
  async function spLogoImage() {
    const lg = logoOf(S.source.siteId);
    if (!lg) return null;
    try { return await loadImg(U.mediaUrl(lg.path) + '?v=' + (lg.v || 0)); } catch { return null; }
  }
  function drawSpLogo(ctx, W, H, cfg, img) {
    if (!cfg || !cfg.on || !img) return null;
    const h = Math.max(8, H * U.clamp(cfg.size || 0.22, 0.06, 0.6)), w = h * (img.naturalWidth / img.naturalHeight || 1);
    const cx = U.clamp(cfg.x, 0, 1) * W, cy = U.clamp(cfg.y, 0, 1) * H, angle = cfg.angle || 0;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate((angle * Math.PI) / 180);
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = h * 0.18;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, angle };
  }
  async function saveSourcePic(base) {
    const P = srcPic();
    await spFontReady(P.text.font);
    const out = document.createElement('canvas');
    out.width = base.canvas.width; out.height = base.canvas.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(base.canvas, 0, 0);
    drawSpLogo(ctx, out.width, out.height, P.logo, await spLogoImage());
    drawSpText(ctx, out.width, out.height, P.text);
    const buf = await U.canvasToBuffer(out, 'image/jpeg', 0.9);
    const w = await api.writeBinary(U.join(S.outputDir, 'source_thumb.jpg'), buf);
    const [dw, dh] = fitTo(out.width, out.height, 320); // shown at this size in the topic
    S.media.sourceThumb = { name: 'source_thumb.jpg', path: w.path, size: w.size, w: dw, h: dh, from: base.from, text: P.text.on ? P.text.value : '' };
    S.uploads['source_thumb.jpg'] = U.mediaUrl(w.path) + '?v=' + Date.now();
  }
  async function makeSourceThumb(forceFrame) {
    if (!S.outputDir) return;
    if (forceFrame) srcPic().source = 'frame';
    const base = await srcPicBase();
    if (!base) { renderSourceThumb(); return; }
    await saveSourcePic(base);
    renderSourceThumb();
    if (initDone) refreshAll();
  }
  function renderSourceThumb() {
    const box = $('#srcThumbBox');
    if (!box) return;
    box.innerHTML = '';
    const t = S.media.sourceThumb;
    if (!S.source.url) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (t && S.uploads[t.name]) box.appendChild(el('img', { src: S.uploads[t.name], title: 'Shown in "Finding the video", linked to the post' }));
    const fromTxt = !t ? 'No post picture yet' : t.from === 'site' ? `Post picture from ${(getSite(S.source.siteId) || {}).name || 'the site'}` : t.from === 'file' ? 'Post picture: your image' : 'Post picture: a frame from the video';
    const nv = (S.media.variantThumbs || []).length;
    box.appendChild(el('span', { class: 'muted small' }, fromTxt + (t && t.text ? ` · "${t.text}"` : '') + (nv ? ` · plus ${nv} other version${nv === 1 ? '' : 's'}` : '')));
    box.appendChild(el('button', { class: 'btn small', onclick: openSourcePicEditor }, 'Edit picture…'));
  }

  async function openSourcePicEditor() {
    if (!S.outputDir) { U.toast('Load the video first', 'warn'); return; }
    const P = srcPic();
    const work = { source: P.source, frameT: P.frameT, filePath: P.filePath, text: { ...P.text }, logo: { ...P.logo } };
    await ensureLogos([S.source.siteId]);
    const logoImg = await spLogoImage();
    let logoBox = null;
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const cv = el('canvas', { class: 'sp-canvas' });
    const ctx = cv.getContext('2d');
    let base = null, video = null, textBox = null, busy = 0;
    let VS = []; // the other versions (outfits / characters), shown at the same moment with the same text
    let clipWatch = null; // { x, since, timer, until }: watching the clipboard for one version's frame
    const status = el('span', { class: 'muted small' }, '');
    const draw = async () => {
      if (!base) { cv.width = 640; cv.height = 360; ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, 640, 360); return; }
      await spFontReady(work.text.font);
      cv.width = base.canvas.width; cv.height = base.canvas.height;
      ctx.drawImage(base.canvas, 0, 0);
      logoBox = drawSpLogo(ctx, cv.width, cv.height, work.logo, logoImg);
      textBox = drawSpText(ctx, cv.width, cv.height, work.text);
      const hs = AIR.Gizmo.hsFor(cv);
      if (logoBox) AIR.Gizmo.draw(ctx, logoBox, { hs });
      if (textBox) AIR.Gizmo.draw(ctx, textBox, { hs });
      drawVariants();
    };
    // ---- other versions: each shows the same moment as this video (shift one with its own slider
    // when its upload starts earlier or later), with the same text and its own site's logo ----
    const defaultT = () => { const c = S.clips.find((x) => x.isThumb) || S.clips[0]; return c ? (c.start + c.end) / 2 : (S.durationSec || 0) * 0.3; };
    const mainT = () => (work.frameT != null ? work.frameT : defaultT());
    const variantsBox = el('div', { class: 'sp-variants' });
    const composeOn = (c, b, lg) => {
      const x = c.getContext('2d');
      if (c.width !== b.width || c.height !== b.height) { c.width = b.width; c.height = b.height; }
      x.drawImage(b, 0, 0);
      drawSpLogo(x, c.width, c.height, work.logo, lg);
      drawSpText(x, c.width, c.height, work.text);
    };
    function drawVariants() { for (const x of VS) if (x.base) composeOn(x.canvas, x.base, x.logo); }
    // the moment to pause a version's video at in your browser (this video's moment with its offset)
    const variantT = (x) => Math.max(0, mainT() + x.offset);
    async function seekVariant(x) {
      if (x.extT) x.extT.textContent = U.fmtTime(variantT(x), true);
      if (!x.video) { if (x.base) composeOn(x.canvas, x.base, x.logo); return; }
      const d = x.video.duration || 0;
      const t = U.clamp(mainT() + x.offset, 0, Math.max(0, d - 0.05));
      x.slider.value = d ? Math.round((t / d) * 1000) : 0;
      x.tLbl.textContent = `${U.fmtTime(t, true)}${Math.abs(x.offset) >= 0.01 ? ` (${x.offset > 0 ? '+' : ''}${x.offset.toFixed(2)} s)` : ''}`;
      const id = ++x.busy;
      await R.seek(x.video, t);
      if (id !== x.busy) return;
      x.base = toCanvas(x.video, x.video.videoWidth, x.video.videoHeight);
      composeOn(x.canvas, x.base, x.logo);
    }
    const seekVariants = () => Promise.all(VS.map(seekVariant));
    async function setupVariants() {
      const list = variantsList();
      variantsBox.innerHTML = '';
      cv.classList.toggle('small', list.length > 0);
      if (!list.length) return;
      await ensureLogos(U.uniq(list.map((x) => x.siteId).filter(Boolean)));
      const fps = settings.clip.fps || 15;
      variantsBox.appendChild(el('div', { class: 'row small' }, el('b', {}, `Other versions (${list.length})`),
        el('span', { class: 'muted' }, 'the same moment as above, with the same text; slide one if its upload starts earlier or later. Each gets its own picture, linked to its post.')));
      const strip = el('div', { class: 'sp-vstrip' });
      variantsBox.appendChild(strip);
      VS = list.map((v) => {
        const x = { ...v, include: v.ref.picInclude !== false, offset: Number(v.ref.offset) || 0, video: null, base: null, logo: null, busy: 0 };
        x.canvas = el('canvas', { class: 'sp-vcanvas', width: 320, height: 180 });
        x.note = el('div', { class: 'muted small' }, 'waiting for its turn…');
        x.retry = el('button', { class: 'link hidden', title: 'Read its video from its post again' }, 'Try again');
        // when the site blocks Topics: its frame (or its video's link) from your own browser
        x.ext = el('div', { class: 'sp-ext hidden' });
        x.getBtn = el('button', { class: 'link', title: 'Get its frame or video from your own browser (when the site blocks Topics)', onclick: () => toggleExt(x) }, 'from my browser');
        x.slider = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, disabled: true });
        x.tLbl = el('span', { class: 'mono small' }, '');
        x.labelEl = el('span', { class: 'small' }, altLabelText(v.ref) || 'no labels');
        const inc = el('input', { type: 'checkbox', checked: x.include, title: 'Make a picture for this version' });
        inc.addEventListener('change', () => { x.include = inc.checked; cell.classList.toggle('off', !x.include); });
        x.slider.addEventListener('input', () => { const d = x.video ? x.video.duration || 0 : 0; x.offset = (Number(x.slider.value) / 1000) * d - mainT(); clearTimeout(x.t); x.t = setTimeout(() => seekVariant(x), 60); });
        const nudge = (n) => { x.offset += n / fps; seekVariant(x); };
        const cell = el('div', { class: 'sp-vcell' + (x.include ? '' : ' off') },
          el('div', { class: 'row small' }, el('label', { class: 'inline' }, inc, el('b', {}, `${v.site}${v.id ? ' #' + v.id : ''}`)), el('span', { style: { flex: '1' } }),
            el('button', { class: 'link', onclick: () => api.openExternal(v.url) }, 'open')),
          x.canvas,
          el('div', { class: 'row small' },
            el('button', { class: 'btn ghost tiny', title: 'One frame back', onclick: () => nudge(-1) }, '◀'), x.slider,
            el('button', { class: 'btn ghost tiny', title: 'One frame forward', onclick: () => nudge(1) }, '▶')),
          el('div', { class: 'row small' }, x.tLbl, el('span', { style: { flex: '1' } }),
            el('button', { class: 'btn ghost tiny', title: 'Back to the same moment as this video', onclick: () => { x.offset = 0; seekVariant(x); } }, 'Line up')),
          el('div', { class: 'row small' }, el('span', { class: 'muted' }, 'Label:'), x.labelEl,
            el('button', { class: 'link', onclick: () => openAltLabels(v.ref.site ? v.ref : { ...v.ref, site: v.site }, (labels) => { v.ref.labels = labels; x.labelEl.textContent = altLabelText(v.ref) || 'no labels'; renderAltSources(); }) }, 'edit')),
          x.note, el('div', { class: 'row small sp-vlinks' }, x.retry, x.getBtn), x.ext);
        // a saved video or picture (or a link) dropped on it
        cell.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); cell.classList.add('drop'); });
        cell.addEventListener('dragleave', (e) => { if (!cell.contains(e.relatedTarget)) cell.classList.remove('drop'); });
        cell.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); cell.classList.remove('drop'); dropOn(x, e.dataTransfer); });
        strip.appendChild(cell);
        return x;
      });
      // their videos: a file next to yours named by its post ID, else the post page's own video.
      // Three at a time (the ticked ones first), so one slow or stuck site doesn't hold up the rest.
      const limit = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what)), ms))]);
      const WHY = { rate: 'the site said "too many requests" (it slows you down after several pages in a row)', picture: 'its post is a picture, not a video',
        login: 'its post asked for a login (Accounts tab)', none: 'no video player showed up on its post', timeout: 'its post didn\'t finish loading', error: 'its post couldn\'t be opened' };
      // what the video server answered for a stream (when the player can't load it)
      async function streamAnswer(src) {
        if (!src || !src.src || !/^airremote:/.test(src.src)) return '';
        try {
          const r = await limit(fetch(src.src, { headers: { Range: 'bytes=0-1' } }), 15000, 'no answer');
          const st = r.headers.get('X-Air-Status') || String(r.status);
          try { await r.body.cancel(); } catch { /* done */ }
          const code = parseInt(st, 10);
          return code === 403 ? 'the video server refused it (403: its link may have expired, or it needs a login)' : code === 429 ? 'the video server said "too many requests" (429)'
            : code >= 400 ? `the video server answered ${st}` : /^\d+ /.test(st) ? `the link isn't a video (${st})` : '';
        } catch (err) { return 'the video server didn\'t answer (' + err.message + ')'; }
      }
      async function loadOne(x, force) {
        if (x.manual && !force) return; // you already gave it one from your browser
        x.retry.classList.add('hidden');
        // your own video file for it (picked or dropped before)
        if (x.ref.videoFile && await api.exists(x.ref.videoFile).catch(() => false)) {
          try { x.note.textContent = 'loading your video file…'; await setVideo(x, await R.loadVideo(x.ref.videoFile, 40000), 'your file'); return; } catch { /* read its post instead */ }
        }
        // the frame you copied from your browser last time (so a blocking site isn't needed again)
        if (!force && x.ref.pastedPic && await api.exists(x.ref.pastedPic).catch(() => false)) {
          if (await useImage(x, U.mediaUrl(x.ref.pastedPic) + '?v=' + Date.now(), 'the frame you copied before', { keep: false })) {
            x.note.textContent += '. Try again reads its video instead.';
            return;
          }
        }
        x.note.textContent = 'loading its video…';
        try {
          let src = null, lastWhy = '';
          for (let attempt = 1; attempt <= 3; attempt++) {
            const it = { id: x.id, url: x.url, thumb: x.ref.thumb, fresh: attempt > 1 };
            src = await limit(versionVideoSrc(it), 60000, 'reading its post took too long (the site didn\'t answer)').finally(() => { if (it.thumb && !x.ref.thumb) x.ref.thumb = it.thumb; });
            if (!src) {
              lastWhy = WHY[it.why] || WHY.none;
              if (it.why === 'picture' || it.why === 'login' || attempt === 3) throw new Error(`its video couldn't be read: ${lastWhy}`);
              const wait = it.why === 'rate' ? 15000 * attempt : 4000 * attempt;
              x.note.textContent = `${lastWhy}; trying again in ${Math.round(wait / 1000)} s (${attempt + 1} of 3)…`;
              await new Promise((r) => setTimeout(r, wait));
              continue;
            }
            try {
              x.video = await R.loadVideo(src.path ? src.path : src, 40000);
              break;
            } catch (err) {
              if (src.path) throw err;
              const why = await streamAnswer(src);
              postVideoCache.delete(x.url);
              lastWhy = why || err.message;
              if (attempt === 3) throw new Error(`its video couldn't be loaded: ${lastWhy}`);
              x.note.textContent = `${lastWhy}; reading its post again (${attempt + 1} of 3)…`;
              await new Promise((r) => setTimeout(r, 3000 * attempt));
            }
          }
          x.note.textContent = `${U.fmtTime(x.video.duration || 0)} long${src.path ? ' (your file)' : ''}`;
          x.slider.disabled = false; x.pasted = false; x.manual = false; delete x.ref.pastedPic;
          await seekVariant(x);
        } catch (err) {
          postVideoCache.delete(x.url);
          if (x.manual) return; // you gave it one from your browser meanwhile
          // the frame you copied before, else the post's own picture, so the version still gets one
          showExt(x);
          if (x.ref.pastedPic && await useImage(x, U.mediaUrl(x.ref.pastedPic) + '?v=' + Date.now(), 'the frame you copied before', { keep: false })) {
            x.note.textContent = `${err.message}. Using the frame you copied before.`;
            x.retry.classList.remove('hidden');
            return;
          }
          const thumb = x.ref.thumb;
          const img = thumb ? await limit(loadImg(/^https?:/i.test(thumb) ? U.remoteUrl(thumb, x.url) : thumb), 20000, 'picture').catch(() => null) : null;
          if (img) {
            x.base = toCanvas(img, img.naturalWidth, img.naturalHeight);
            composeOn(x.canvas, x.base, x.logo);
            x.note.textContent = `Using its post picture: ${err.message}`;
          } else x.note.textContent = err.message;
          x.note.textContent = x.note.textContent.replace(/\.?\s*$/, '.') + ' You can get it from your own browser below.';
          x.retry.classList.remove('hidden');
        }
      }
      // ---- from your own browser (a site that blocks Topics' window still plays in yours) ----
      function stopWatch(msg) {
        const w = clipWatch;
        clipWatch = null;
        if (!w) return;
        clearTimeout(w.timer);
        w.x.ext.classList.remove('watching');
        if (w.x.watchLbl) { w.x.watchLbl.innerHTML = ''; if (msg) w.x.watchLbl.textContent = msg; }
        if (w.x.watchBtn) w.x.watchBtn.textContent = 'Open it and watch the clipboard';
      }
      function fillExt(x) {
        x.ext.innerHTML = '';
        x.extT = el('b', { class: 'mono' }, U.fmtTime(variantT(x), true));
        x.watchLbl = el('div', { class: 'small' });
        x.watchBtn = el('button', { class: 'btn ghost tiny', title: 'Opens its post in your browser; Topics then takes the frame (or video link) you copy there', onclick: () => {
          if (clipWatch && clipWatch.x === x) { stopWatch('Stopped watching the clipboard.'); return; }
          api.openExternal(x.url); startWatch(x);
        } }, 'Open it and watch the clipboard');
        x.ext.append(
          el('div', { class: 'small' }, 'Pause its video at ', x.extT, ' in your browser (or where it matches), right-click it › ', el('b', {}, 'Copy video frame'),
            '. Or ', el('b', {}, 'Copy video address'), ' and line it up here. A screenshot (Win+Shift+S) works too, or drop a saved video or picture on this box.'),
          el('div', { class: 'row small sp-ext-btns' }, x.watchBtn,
            el('button', { class: 'btn ghost tiny', title: 'Use what is on the clipboard now', onclick: () => pasteNow(x) }, 'Paste'),
            el('button', { class: 'btn ghost tiny', title: 'A video you saved from your browser (Save video as…)', onclick: () => pickVideoFile(x) }, 'Video file…'),
            el('button', { class: 'btn ghost tiny', title: 'A picture you saved', onclick: () => pickPicFile(x) }, 'Picture file…')),
          x.watchLbl);
      }
      function showExt(x) { if (!x.ext.childNodes.length) fillExt(x); x.ext.classList.remove('hidden'); }
      function toggleExt(x) {
        if (x.ext.classList.contains('hidden')) showExt(x);
        else { if (clipWatch && clipWatch.x === x) stopWatch(); x.ext.classList.add('hidden'); }
      }
      async function startWatch(x) {
        stopWatch();
        showExt(x);
        const first = await api.peekClipboard('').catch(() => null);
        const w = clipWatch = { x, since: first ? first.sig : '', until: Date.now() + 5 * 60000, timer: 0 };
        x.ext.classList.add('watching');
        x.watchBtn.textContent = 'Stop watching';
        x.watchLbl.textContent = 'Watching the clipboard: copy the frame (or the video\'s address) in your browser…';
        const tick = async () => {
          if (clipWatch !== w) return;
          if (Date.now() > w.until) { stopWatch('Stopped watching the clipboard after 5 minutes. Copy it, then click Paste.'); return; }
          const d = await api.peekClipboard(w.since).catch(() => null);
          if (clipWatch !== w) return;
          if (d && d.sig && d.sig !== w.since) {
            w.since = d.sig;
            x.watchLbl.textContent = 'Got something from the clipboard…';
            if (await useClip(x, d, true)) { stopWatch('Got it from your browser.'); return; }
            if (clipWatch === w) x.watchLbl.textContent = 'Still watching the clipboard: that wasn\'t a frame or a video link it could load.';
          }
          w.timer = setTimeout(tick, 900);
        };
        w.timer = setTimeout(tick, 900);
      }
      async function pasteNow(x) {
        const d = await api.peekClipboard('').catch(() => null);
        if (!d || !d.sig) { x.note.textContent = 'The clipboard is empty: copy the video frame (or its address) in your browser first.'; return; }
        if (await useClip(x, d, false)) stopWatch();
      }
      const firstUrl = (t) => { const m = /https?:\/\/[^\s"'<>]+/i.exec(String(t || '')); return m ? m[0] : ''; };
      const IMG_RE = /\.(png|jpe?g|webp|gif|avif|bmp)(?:[?#]|$)/i;
      // a copied frame, or a link to its video (or a picture)
      async function useClip(x, d, quiet) {
        if (d.image) return useImage(x, d.image, 'the frame you copied');
        const link = firstUrl(d.text);
        if (!link) { if (!quiet) x.note.textContent = 'The clipboard has no picture or link: copy the video frame (or its address) in your browser first.'; return false; }
        const bare = (u) => u.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.|chan\.)?/i, '');
        if (bare(link) === bare(x.url) || (x.id && link.includes(x.id) && !/\.(mp4|webm|m4v|mov|mkv)(?:[?#]|$)/i.test(link) && !IMG_RE.test(link))) {
          if (!quiet) x.note.textContent = 'That\'s the link to its post. Right-click the video itself and pick Copy video address (or Copy video frame).';
          return false;
        }
        if (IMG_RE.test(link)) return useImage(x, U.remoteUrl(link, x.url), 'the picture you copied');
        return useVideoLink(x, link);
      }
      async function setVideo(x, v, what) {
        if (x.video && x.video !== v) { x.video.removeAttribute('src'); x.video.load(); x.video.remove(); }
        x.video = v; x.pasted = false; delete x.ref.pastedPic;
        x.note.textContent = `${U.fmtTime(v.duration || 0)} long (${what})`;
        x.slider.disabled = false;
        await seekVariant(x);
      }
      async function useVideoLink(x, link) {
        x.note.textContent = 'loading the video link you copied…';
        const src = { src: U.remoteUrl(link, x.url) };
        try {
          const v = await R.loadVideo(src, 40000);
          x.manual = true;
          keepVideoLink(x.url, link);
          await setVideo(x, v, 'from the link you copied');
          x.retry.classList.add('hidden');
          return true;
        } catch (err) {
          const why = await streamAnswer(src);
          x.note.textContent = `The link you copied didn't load: ${why || err.message}. Its links only work for a few minutes, so copy it again, or Copy video frame instead (or Save video as… and Video file…).`;
          return false;
        }
      }
      // a still picture for it (as it is: there's no video to move with the slider); keep: saved next to
      // the post's files so it's used again next time without the site
      async function useImage(x, url, what, opts = {}) {
        const img = await limit(loadImg(url), 20000, 'picture').catch(() => null);
        if (!img) { x.note.textContent = `Couldn't open ${what}.`; return false; }
        if (x.video) { x.video.removeAttribute('src'); x.video.load(); x.video.remove(); x.video = null; }
        x.slider.disabled = true;
        x.tLbl.textContent = 'a still picture';
        x.base = toCanvas(img, img.naturalWidth, img.naturalHeight);
        x.pasted = true; x.manual = true;
        composeOn(x.canvas, x.base, x.logo);
        x.note.textContent = `Using ${what} (the slider only moves a video)`;
        x.retry.classList.remove('hidden');
        if (opts.keep !== false && S.outputDir) {
          try {
            const name = `source_variant_${String(x.key).replace(/[^\w]+/g, '_')}_frame.png`;
            const w = await api.writeBinary(U.join(S.outputDir, name), await U.canvasToBuffer(x.base, 'image/png'));
            x.ref.pastedPic = w.path;
          } catch { /* used this time only */ }
        }
        return true;
      }
      async function useVideoFile(x, p) {
        x.note.textContent = 'loading your video file…';
        try {
          const v = await R.loadVideo(p, 40000);
          x.manual = true; x.ref.videoFile = p;
          await setVideo(x, v, 'your file');
          x.retry.classList.add('hidden');
          return true;
        } catch (err) { x.note.textContent = `Your video file didn't load: ${err.message}`; return false; }
      }
      async function pickVideoFile(x) {
        const p = await api.openFiles({ title: `A video for ${x.site}${x.id ? ' #' + x.id : ''}`, filters: [{ name: 'Videos', extensions: VIDEO_EXT }] });
        if (p && p.length) { stopWatch(); await useVideoFile(x, p[0]); }
      }
      async function pickPicFile(x) {
        const p = await api.openFiles({ title: `A picture for ${x.site}${x.id ? ' #' + x.id : ''}`, filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }] });
        if (p && p.length) { stopWatch(); await useImage(x, U.mediaUrl(p[0]), 'your picture'); }
      }
      async function dropOn(x, dt) {
        if (!dt) return;
        stopWatch();
        const f = (dt.files && dt.files[0]) || null;
        if (f) {
          const p = api.pathForFile(f), ext = U.ext(f.name || p);
          if (VIDEO_EXT.includes(ext) && p) { await useVideoFile(x, p); return; }
          if (/^image\//.test(f.type || '') || IMG_RE.test('.' + ext)) { await useImage(x, p ? U.mediaUrl(p) : URL.createObjectURL(f), 'the picture you dropped'); return; }
        }
        const text = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
        if (text) { await useClip(x, { text }, false); return; }
        x.note.textContent = 'Drop a video, a picture, or a link to its video.';
      }
      for (const x of VS) {
        const lg = x.siteId ? logoOf(x.siteId) : null;
        x.logo = lg ? await loadImg(U.mediaUrl(lg.path) + '?v=' + (lg.v || 0)).catch(() => null) : null;
        x.retry.addEventListener('click', () => { stopWatch(); loadOne(x, true); });
      }
      const queue = [...VS.filter((x) => x.include), ...VS.filter((x) => !x.include)];
      const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(www|chan|beta|v)\./, ''); } catch { return u; } };
      const busy = new Set();
      queue.forEach((x) => { if (!busy.has(hostOf(x.url))) x.note.textContent = 'waiting for its turn…'; else x.note.textContent = 'waiting for its turn (one at a time per site)…'; });
      const worker = async () => {
        for (;;) {
          const i = queue.findIndex((x) => !busy.has(hostOf(x.url)));
          if (i < 0) { if (!queue.length) return; await new Promise((r) => setTimeout(r, 300)); continue; }
          const x = queue.splice(i, 1)[0], h = hostOf(x.url);
          busy.add(h);
          try { await loadOne(x); } finally { busy.delete(h); }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    }
    // ---- picture source ----
    const seg = el('div', { class: 'segmented' });
    const srcBtn = (id, label) => el('button', { 'data-src': id, onclick: () => setSource(id) }, label);
    seg.append(srcBtn('site', 'Site picture'), srcBtn('frame', 'Video frame'), srcBtn('file', 'Image file…'));
    const frameRow = el('div', { class: 'row small' });
    const slider = el('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, style: { flex: '1' } });
    const tLbl = el('span', { class: 'mono' }, '0:00');
    frameRow.append(el('span', {}, 'Frame'), slider, tLbl, el('button', { class: 'btn ghost small', onclick: () => { const v = $('#mainVideo'); work.frameT = v.currentTime || 0; slider.value = Math.round((work.frameT / (S.durationSec || 1)) * 1000); grabFrame(); } }, 'Use player frame'));
    const grabFrame = async () => {
      const id = ++busy;
      if (!video) { status.textContent = 'Loading the video…'; video = await R.loadVideo(S.files.video); }
      const t = work.frameT != null ? work.frameT : 0;
      tLbl.textContent = U.fmtTime(t);
      await R.seek(video, t);
      if (id !== busy) return;
      base = { canvas: toCanvas(video, video.videoWidth, video.videoHeight), from: 'video' };
      status.textContent = '';
      draw();
      seekVariants();
    };
    slider.addEventListener('input', () => { work.frameT = (slider.value / 1000) * (S.durationSec || 0); tLbl.textContent = U.fmtTime(work.frameT); clearTimeout(slider._t); slider._t = setTimeout(grabFrame, 60); });
    async function setSource(id) {
      if (id === 'file') {
        const p = await api.openFiles({ title: 'Pick an image', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }] });
        if (!p.length) return;
        work.filePath = p[0];
      }
      if (id === 'frame' && !S.files.video) { U.toast('No video loaded', 'warn'); return; }
      work.source = id;
      [...seg.children].forEach((b) => b.classList.toggle('active', b.dataset.src === id));
      frameRow.classList.toggle('hidden', id !== 'frame');
      status.textContent = 'Loading…';
      if (id === 'frame') {
        if (work.frameT == null) { const c = S.clips.find((x) => x.isThumb) || S.clips[0]; work.frameT = c ? (c.start + c.end) / 2 : (S.durationSec || 0) * 0.3; }
        slider.value = Math.round((work.frameT / (S.durationSec || 1)) * 1000);
        await grabFrame();
        return;
      }
      const keep = S.srcPic; S.srcPic = { ...work };
      const b = await srcPicBase(id);
      S.srcPic = keep;
      base = b;
      status.textContent = !b ? 'No picture' : id === 'site' && b.from !== 'site' ? 'The site had no picture, so this is a video frame' : '';
      draw();
    }
    // ---- text ----
    const T = work.text;
    const on = el('input', { type: 'checkbox' }); on.checked = !!T.on;
    const txt = el('textarea', { rows: 2 }); txt.value = T.value;
    await AIR.Fonts.loadSpecial(settings.customFonts);
    const font = el('select', {});
    const fillFonts = () => AIR.Fonts.fillSelect(font, T.font, settings.customFonts);
    fillFonts();
    const fontRemove = el('button', { class: 'btn ghost small', title: 'Take this font off the Special list' }, 'Remove');
    const syncFontRemove = () => fontRemove.classList.toggle('hidden', !(settings.customFonts || []).some((f) => f.family === T.font));
    const useFont = (fam) => { if (!fam) return; T.font = fam; fillFonts(); syncFontRemove(); draw(); };
    fontRemove.addEventListener('click', async () => {
      settings.customFonts = (settings.customFonts || []).filter((f) => f.family !== T.font);
      await persistSettings();
      T.font = 'Bebas Neue'; fillFonts(); syncFontRemove(); draw();
    });
    const fontTools = el('div', { class: 'row small' },
      el('button', { class: 'btn ghost small', title: 'A .ttf, .otf, .woff or .woff2 file; it goes under Special fonts', onclick: async () => useFont(await addFontFile()) }, 'Add a font file…'),
      el('button', { class: 'btn ghost small', title: 'Search the free Google Fonts and add one', onclick: () => openFontFinder((T.value || 'Click for Video').split(/\\n|\n/)[0], useFont) }, 'Find a font…'),
      fontRemove);
    const size = el('input', { type: 'range', min: 6, max: 45, value: Math.round(T.size * 100) });
    const outline = el('input', { type: 'range', min: 0, max: 30, value: Math.round(T.strokeW * 100) });
    const fill = el('input', { type: 'color', value: T.fill });
    const stroke = el('input', { type: 'color', value: T.stroke });
    const glow = el('input', { type: 'checkbox' }); glow.checked = !!T.glow;
    const glowColor = el('input', { type: 'color', value: T.glowColor });
    const caps = el('input', { type: 'checkbox' }); caps.checked = !!T.caps;
    const asDefault = el('input', { type: 'checkbox' });
    const L = work.logo;
    const logoOn = el('input', { type: 'checkbox', disabled: !logoImg }); logoOn.checked = !!L.on && !!logoImg;
    const logoSize = el('input', { type: 'range', min: 6, max: 60, value: Math.round(L.size * 100) });
    logoOn.addEventListener('change', () => { L.on = logoOn.checked; draw(); });
    logoSize.addEventListener('input', () => { L.size = logoSize.value / 100; draw(); });
    const sync = () => { on.checked = !!T.on; txt.value = T.value; font.value = T.font; size.value = Math.round(T.size * 100); outline.value = Math.round(T.strokeW * 100); fill.value = T.fill; stroke.value = T.stroke; glow.checked = !!T.glow; glowColor.value = T.glowColor; caps.checked = !!T.caps; };
    const upd = () => {
      Object.assign(T, { on: on.checked, value: txt.value, font: font.value, size: size.value / 100, strokeW: outline.value / 100, fill: fill.value, stroke: stroke.value, glow: glow.checked, glowColor: glowColor.value, caps: caps.checked });
      draw();
    };
    [on, glow, caps].forEach((x) => x.addEventListener('change', upd));
    [txt, size, outline, fill, stroke, glowColor].forEach((x) => x.addEventListener('input', upd));
    font.addEventListener('change', () => { upd(); syncFontRemove(); });
    syncFontRemove();
    // looks for the holidays coming up first, then every day
    const presets = el('div', { class: 'sp-presets' }, ...AIR.Fonts.looks().flatMap((g) => [el('div', { class: 'sp-look-group' }, g.label),
      ...Object.entries(g.looks).map(([k, v]) => el('button', { class: 'btn ghost', style: { fontFamily: `"${v.font}"`, color: v.fill }, onclick: () => { Object.assign(T, v, { on: true }); sync(); fillFonts(); syncFontRemove(); draw(); } }, k))]));
    // the text and the logo on the picture: drag to move, a corner to resize, the round handle to turn
    let dragS = null;
    const toPic = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
    const onMoveL = () => {};
    AIR.Gizmo.bind(cv, () => [
      logoBox ? { box: () => logoBox, get: () => ({ x: L.x, y: L.y, size: L.size || 0.22, angle: L.angle || 0 }), set: (p) => Object.assign(L, p), area: () => ({ W: cv.width, H: cv.height }), min: 0.06, max: 0.6, end: () => { logoSize.value = Math.round(L.size * 100); } } : null,
      textBox ? { box: () => textBox, get: () => ({ x: T.x, y: T.y, size: T.size || 0.2, angle: T.angle || 0 }), set: (p) => Object.assign(T, p), area: () => ({ W: cv.width, H: cv.height }), min: 0.06, max: 0.45, end: sync } : null
    ], draw);
    cv.addEventListener('mousedown', (e) => { if (!T.on) return; const p = toPic(e); dragS = { px: p.x, py: p.y, x: T.x, y: T.y }; if (textBox) { /* clicking anywhere moves it there if not on the text */ const inBox = p.x * cv.width >= textBox.x && p.x * cv.width <= textBox.x + textBox.w && p.y * cv.height >= textBox.y && p.y * cv.height <= textBox.y + textBox.h; if (!inBox) { T.x = p.x; T.y = p.y; dragS = { px: p.x, py: p.y, x: T.x, y: T.y }; draw(); } } });
    const onMove = (e) => { if (!dragS) return; const p = toPic(e); T.x = U.clamp(dragS.x + p.x - dragS.px, 0, 1); T.y = U.clamp(dragS.y + p.y - dragS.py, 0, 1); draw(); };
    const onUp = () => { dragS = null; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    cv.addEventListener('wheel', (e) => { if (!T.on) return; e.preventDefault(); T.size = U.clamp(T.size * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.06, 0.45); sync(); draw(); }, { passive: false });
    const close = () => {
      $('#modal').classList.add('hidden'); box.classList.remove('xwide');
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); window.removeEventListener('mousemove', onMoveL);
      if (video) { video.removeAttribute('src'); video.load(); video.remove(); }
      for (const x of VS) if (x.video) { x.video.removeAttribute('src'); x.video.load(); x.video.remove(); }
      if (clipWatch) { clearTimeout(clipWatch.timer); clipWatch = null; }
    };
    // each included version's picture, with its offset and choice kept for next time
    async function saveVariantPics() {
      const out = [];
      for (const x of VS) {
        x.ref.offset = Math.round(x.offset * 1000) / 1000;
        x.ref.picInclude = x.include;
        if (!x.include || !x.base) continue;
        await spFontReady(work.text.font);
        const c = document.createElement('canvas');
        composeOn(c, x.base, x.logo);
        const name = `source_variant_${String(x.key).replace(/[^\w]+/g, '_')}.jpg`;
        const w = await api.writeBinary(U.join(S.outputDir, name), await U.canvasToBuffer(c, 'image/jpeg', 0.9));
        S.uploads[name] = U.mediaUrl(w.path) + '?v=' + Date.now();
        out.push({ key: x.key, url: x.url, name, path: w.path, size: w.size, w: c.width, h: c.height });
      }
      S.media.variantThumbs = out;
    }
    const save = el('button', { class: 'btn primary' }, 'Use this picture');
    save.addEventListener('click', async () => {
      if (!base) { U.toast('No picture yet', 'warn'); return; }
      save.disabled = true;
      S.srcPic = { source: work.source, frameT: work.frameT, filePath: work.filePath, text: { ...T }, logo: { ...L } };
      if (asDefault.checked) { settings.srcPicText = { ...T }; settings.srcPicLogo = { ...L }; await persistSettings(); }
      await saveSourcePic(base);
      await saveVariantPics();
      if (S.remake) S.remake.made.sourcePic = true;
      close();
      renderSourceThumb();
      refreshAll();
      U.toast('Picture saved' + (asDefault.checked ? ', and the text look is your new default' : ''), 'ok');
      // made for the Edit tab's other versions: the new Finding the video goes straight back there
      if (S.remake && S.remake.versions) sendVersionsToEdit();
    });
    box.appendChild(el('h2', {}, 'Picture for "Finding the video"'));
    box.appendChild(el('p', { class: 'hint' }, 'This picture links to the video\'s post. Pick where it comes from, then add text if you like. Right on the picture: drag the text or logo to move it, drag a corner to resize it, drag the round handle to turn it (Shift: 15° steps), double-click to level it.'));
    box.appendChild(el('div', { class: 'sp-wrap' },
      el('div', {}, seg, frameRow, cv, status, variantsBox),
      el('div', { class: 'sp-ctl' },
        el('label', { class: 'inline' }, on, 'Add text'),
        el('label', {}, 'Text', txt),
        el('div', {}, el('div', { class: 'muted small' }, 'Looks'), presets),
        el('label', {}, 'Font', font),
        fontTools,
        el('label', {}, 'Size', size),
        el('div', { class: 'sp-colors' }, el('label', { class: 'inline' }, 'Color', fill), el('label', { class: 'inline' }, 'Outline', stroke), el('label', { class: 'inline' }, glow, 'Glow', glowColor)),
        el('label', {}, 'Outline thickness', outline),
        el('label', { class: 'inline' }, caps, 'ALL CAPS'),
        el('label', { class: 'inline' }, logoOn, logoImg ? `Add the ${(getSite(S.source.siteId) || {}).name || 'site'} logo (drag it to place it)` : 'Site logo: none yet (Settings › Site logos)'),
        el('label', {}, 'Logo size', logoSize),
        el('label', { class: 'inline small' }, asDefault, 'Use this text look for new posts'))));
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), save));
    $('#modal').classList.remove('hidden');
    frameRow.classList.add('hidden');
    await setSource(work.source === 'file' && !work.filePath ? 'site' : work.source);
    setupVariants().then(() => { if (VS.length && work.source !== 'frame') status.textContent = 'The other versions show the moment at ' + U.fmtTime(mainT(), true) + '. Pick Video frame for this one too and they all follow its slider.'; });
  }

  // ===========================================================================
  // Site logos: each site's own icon, downloaded once into the settings folder
  // (site-logos), with its background made transparent so it sits cleanly in
  // the post (or rounded / a circle). Used for the "Also on" links and,
  // optionally, on the picture in Finding the video.
  // ===========================================================================
  const logoName = (id) => `logo_${id}.png`;
  const logoOf = (id) => { const l = (settings.siteLogos || {})[id]; return l && l.path ? l : null; };
  function logoUploads() {
    for (const [id, l] of Object.entries(settings.siteLogos || {})) if (l && l.path) S.uploads[logoName(id)] = U.mediaUrl(l.path) + '?v=' + (l.v || 0);
  }
  const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the image')); i.src = src; });
  // makes the background transparent: everything joined to the corners that is
  // close to the corner colour (soft edge), when the corners are one solid colour
  function clearBackground(ctx, W, H) {
    const im = ctx.getImageData(0, 0, W, H), d = im.data;
    const px = (x, y) => (y * W + x) * 4;
    const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => d.slice(px(x, y), px(x, y) + 4));
    if (corners.some((c) => c[3] < 200)) return false; // already transparent
    const ref = corners[0];
    const dist = (i, c) => Math.max(Math.abs(d[i] - c[0]), Math.abs(d[i + 1] - c[1]), Math.abs(d[i + 2] - c[2]));
    if (corners.some((c) => Math.max(Math.abs(c[0] - ref[0]), Math.abs(c[1] - ref[1]), Math.abs(c[2] - ref[2])) > 40)) return false;
    const tol = 42, seen = new Uint8Array(W * H), stack = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const k = y * W + x;
      if (seen[k]) continue;
      seen[k] = 1;
      const i = k * 4, dd = dist(i, ref);
      if (dd > tol * 1.6) continue;
      d[i + 3] = dd <= tol ? 0 : Math.round(d[i + 3] * (dd - tol) / (tol * 0.6));
      if (dd <= tol) stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    ctx.putImageData(im, 0, 0);
    return true;
  }
  async function processLogo(id) {
    const l = (settings.siteLogos || {})[id];
    if (!l || !l.raw) return null;
    const img = await loadImg(U.mediaUrl(l.raw) + '?v=' + Date.now());
    const w0 = img.naturalWidth || 64, h0 = img.naturalHeight || 64;
    const k = 128 / Math.max(w0, h0);
    const W = Math.max(8, Math.round(w0 * k)), H = Math.max(8, Math.round(h0 * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, W, H);
    const bg = l.bg || 'auto';
    if (bg === 'auto' || bg === 'remove') clearBackground(ctx, W, H);
    if (bg === 'round' || bg === 'circle') {
      const m = document.createElement('canvas'); m.width = W; m.height = H;
      const mc = m.getContext('2d');
      mc.beginPath();
      if (bg === 'circle') mc.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
      else { const r = Math.min(W, H) * 0.22; mc.roundRect(0, 0, W, H, r); }
      mc.fill();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(m, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    }
    const buf = await U.canvasToBuffer(c, 'image/png');
    const out = await api.writeBinary(U.join(appInfo.userData, 'site-logos', `${id}.png`), buf);
    settings.siteLogos[id] = { ...l, path: out.path, w: W, h: H, v: Date.now() };
    await persistSettings();
    logoUploads();
    return settings.siteLogos[id];
  }
  async function downloadLogo(id, quiet) {
    const site = getSite(id);
    if (!site) return null;
    const r = await api.logoFetch(id, site.host);
    if (!r.ok) { if (!quiet) U.toast(r.error, 'warn', 6000); return null; }
    settings.siteLogos = settings.siteLogos || {};
    settings.siteLogos[id] = { ...(settings.siteLogos[id] || {}), raw: r.path, from: r.from, bg: (settings.siteLogos[id] || {}).bg || 'auto' };
    return processLogo(id);
  }
  // gets the logos the post needs, quietly, the first time they're needed
  const logoTried = new Set();
  async function ensureLogos(ids) {
    let changed = false;
    for (const id of ids) {
      if (!id || logoOf(id) || logoTried.has(id)) continue;
      logoTried.add(id);
      if (await downloadLogo(id, true)) changed = true;
    }
    if (changed) { renderSiteLogos(); refreshAll(); }
  }
  function renderSiteLogos() {
    const host = $('#siteLogoList');
    if (!host) return;
    host.innerHTML = '';
    for (const site of settings.sites || []) {
      const l = (settings.siteLogos || {})[site.id] || {};
      const pic = l.path ? el('img', { class: 'logo-prev', src: U.mediaUrl(l.path) + '?v=' + (l.v || 0) }) : el('div', { class: 'logo-prev none' }, 'none');
      const bg = el('select', { title: 'Background' },
        ...[['auto', 'Transparent (auto)'], ['remove', 'Remove background'], ['keep', 'Keep as is'], ['round', 'Rounded corners'], ['circle', 'Circle']].map(([v, t]) => el('option', { value: v, selected: (l.bg || 'auto') === v }, t)));
      bg.addEventListener('change', async () => { settings.siteLogos[site.id] = { ...l, bg: bg.value }; await processLogo(site.id); renderSiteLogos(); refreshAll(); });
      if (!l.raw) bg.disabled = true;
      host.appendChild(el('div', { class: 'logo-row' }, pic, el('b', {}, site.name), bg,
        el('button', { class: 'btn ghost small', onclick: async () => { U.toast(`Getting the ${site.name} logo…`, 'info', 2000); if (await downloadLogo(site.id)) { renderSiteLogos(); refreshAll(); } } }, l.raw ? 'Get again' : 'Get from site'),
        el('button', { class: 'btn ghost small', onclick: async () => {
          const p = await api.openFiles({ title: `Logo for ${site.name}`, filters: [{ name: 'Images', extensions: ['png', 'svg', 'webp', 'ico', 'jpg', 'jpeg', 'gif'] }] });
          if (!p.length) return;
          settings.siteLogos = settings.siteLogos || {};
          settings.siteLogos[site.id] = { ...l, raw: p[0], from: 'your file', bg: l.bg || 'auto' };
          await processLogo(site.id); renderSiteLogos(); refreshAll();
        } }, 'Use my file…'),
        el('span', { class: 'muted small' }, l.from ? `from ${l.from}` : '')));
    }
  }

  // ---- Settings › library: which pictures the topics rotate through ----
  function renderLibraryPics() {
    const host = $('#libraryPics');
    if (!host) return;
    const L = settings.library = settings.library || {};
    L.use = L.use || []; L.own = L.own || [];
    const all = libraryChoices('thumb');
    const icons = libraryChoices('icon');
    const use = all.filter((c) => L.use.includes(c.id));
    const next = use.length && L.rotate !== 'random' ? use[(L.next || 0) % use.length] : null;
    const nextFree = use.length && L.rotate !== 'random' ? use[(L.nextFree || 0) % use.length] : null;
    host.innerHTML = '';
    for (const c of all) {
      const on = L.use.includes(c.id);
      const box = el('input', { type: 'checkbox', checked: on });
      const tile = el('div', { class: 'lib-pic' + (on ? ' on' : ''), title: c.path },
        el('img', { src: U.mediaUrl(c.path), alt: c.label }),
        c.own ? null : el('img', { class: 'lib-icon', src: U.mediaUrl(icons.find((x) => x.id === c.id).path), alt: '', title: 'Square version for free topics' }),
        (() => { const t = [next && next.id === c.id ? 'next paid' : '', nextFree && nextFree.id === c.id ? 'next free' : ''].filter(Boolean).join(' · '); return t ? el('span', { class: 'lib-next' }, t) : null; })(),
        el('div', { class: 'lib-cap' }, box, el('span', {}, c.label),
          c.own ? el('button', { class: 'btn ghost small lib-del', title: 'Remove this picture', onclick: async (e) => {
            e.stopPropagation();
            L.own = L.own.filter((o) => o.path !== c.id); L.use = L.use.filter((id) => id !== c.id);
            await persistSettings(); renderLibraryPics(); refreshAll();
          } }, '×') : null));
      const toggle = async () => {
        L.use = L.use.includes(c.id) ? L.use.filter((id) => id !== c.id) : [...L.use, c.id];
        await persistSettings(); renderLibraryPics(); refreshAll();
      };
      tile.addEventListener('click', (e) => { if (e.target !== box) toggle(); });
      box.addEventListener('change', toggle);
      host.appendChild(tile);
    }
    $('#libraryNote').textContent = use.length
      ? `${use.length} of ${all.length} in use${next ? ` · next paid topic: ${next.label} (large) · next free topic: ${nextFree.label} (square)` : ' · picked at random (large for paid topics, square for free ones)'}`
      : 'No picture ticked, so topics get no library section';
  }

  // ---- videos saved under their title: find the post by name ----
  function nameFromFile() {
    const p = S.files.video || (S.files.funscripts[0] || {}).path || '';
    return U.stripExt(U.basename(p)).replace(/\.(roll|pitch|twist|surge|sway|stroke)$/i, '').replace(/[-_ ](2160|1440|1080|720|480|360)p?$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // Search the sites with your own words, for a video whose file name and title don't find it.
  // Each result can be this video's post (step 1: its info is read, then other uploads are searched with
  // it) or another upload (linked under the post picture; its tags are read and the search for other
  // uploads runs again with them). mode: 'main' (Find by name…) or 'alt' (Finding the video).
  function findSourceByName() { return openKeywordSearch('main'); }
  let altAddChain = Promise.resolve();
  // a link added by hand or from the keyword search: its tags, then the other-uploads search again with them
  function altAdded(rerun = true) {
    altAddChain = altAddChain.then(async () => {
      await fetchAltInfo(altNote);
      if (rerun) { startBgAltSearch(true); altNote('Searching the other sites again, now with what the added upload says (Finding the video › Other uploads).'); }
    }).catch(() => {});
    return altAddChain;
  }
  function addAltLink(entry) {
    const before = (S.post.altSources || []).length;
    S.post.altSources = dedupeAlts([...(S.post.altSources || []), entry]);
    renderAltSources(); refreshAll();
    return S.post.altSources.length > before;
  }
  function altEntryFromUrl(url) {
    const hit = Sites.fromUrl(url, settings.sites);
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
    return { site: hit ? hit.site.name : host, url: hit ? hit.url : url, id: hit ? hit.id : '' };
  }
  function openKeywordSearch(mode = 'main') {
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('xwide'); };
    const info0 = altInfo();
    const guess = (mode === 'alt' && (S.meta.title || [info0.artists[0], info0.characters[0]].filter(Boolean).join(' '))) || nameFromFile() || S.meta.title || '';
    const words = el('input', { value: guess, style: { flex: '1' }, placeholder: 'Words to search for: title, artist, characters…' });
    // Rule34Video and Rule34.xyz first: they're the ones that usually find videos by words
    const FIRST = ['rule34video', 'rule34xyz'];
    const sites = (settings.sites || []).filter((s) => s.enabled !== false && s.searchUrl && s.postPattern)
      .map((x, i) => ({ x, r: FIRST.includes(x.id) ? FIRST.indexOf(x.id) : FIRST.length + i })).sort((a, b) => a.r - b.r).map((o) => o.x);
    const kind = mode === 'alt' ? 'alts' : 'find';
    const myDefaults = sites.filter((s) => siteSearchOn(s.id, kind));
    const pick = el('select', {}, el('option', { value: '' }, myDefaults.length === sites.length ? 'All sites' : `My sites (${myDefaults.length})`), ...sites.map((s) => el('option', { value: s.id }, s.name + (siteSearchOn(s.id, kind) ? '' : ' (not a default)'))));
    const go = el('button', { class: 'btn primary' }, 'Search');
    const status = el('div', { class: 'muted small' });
    const results = el('div', { class: 'alt-results' });
    let token = {};
    box.appendChild(el('h2', {}, mode === 'alt' ? 'Search for the video with your own words' : 'Find the post with your own words'));
    box.appendChild(el('p', { class: 'hint' }, 'For a video whose file name or title doesn\'t find it. Type the title, artist, characters or anything that would be in its post. On tag sites (Sankaku, Rule34, e621, Derpibooru) each word is a tag; put commas between tags that have spaces, e.g. grace ashcroft, zonkpunch. Open a result to check it, then use it as this video\'s post or add it as another upload. Either way, its info is used to search for other uploads.'));
    box.appendChild(el('div', { class: 'row' }, words, pick, go));
    box.appendChild(status);
    box.appendChild(results);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => { token = null; close(); } }, 'Close')));
    $('#modal').classList.remove('hidden');
    const run = async () => {
      const mine = token = {};
      results.innerHTML = '';
      const list = pick.value ? sites.filter((s) => s.id === pick.value) : myDefaults;
      const info = { title: words.value.replace(/,/g, ' '), artists: [], characters: [], series: [] };
      let found = 0, pictures = 0, searching = true;
      // results that don't say how long they are: their video is looked for (three at a time); a post with
      // no video (a picture) is taken out
      const queue = [];
      let running = 0;
      const doneText = () => (found ? 'Open the ones that look right to check, then use one as this video\'s post or add it as another upload.' : 'Nothing found. Try fewer or other words (on tag sites, commas between tags with spaces), or paste the link instead.')
        + (pictures ? ` (${pictures} picture post${pictures === 1 ? '' : 's'} left out)` : '') + (queue.length || running ? ` Checking ${queue.length + running} for a video…` : '');
      const pump = () => {
        while (running < 3 && queue.length && token === mine) {
          const job = queue.shift();
          running++;
          job().catch(() => {}).finally(() => { running--; if (token === mine && !searching) status.textContent = doneText(); pump(); });
        }
      };
      for (const site of list) {
        const url = Sites.searchUrlFor(site, words.value);
        if (!url) continue;
        if (token !== mine) return;
        status.textContent = `Searching ${site.name}…`;
        let res;
        try {
          res = site.searchApi ? await api.scrape({ url, apiUrl: url, method: 'api', script: null })
            : await api.scrape({ url, script: Sites.searchExtractor(site.postPattern), method: 'page', timeoutMs: 15000, showOnTimeout: false });
        } catch (err) { res = { ok: false, error: err.message }; }
        if (token !== mine) return;
        const items = res && res.ok ? (site.searchApi ? Sites.itemsFromApi(res.data.json) : res.data.items || []) : [];
        const sorted = items.map((it) => ({ ...it, score: Sites.scoreItem(it, info, S.durationSec) })).sort((a, b) => b.score - a.score).slice(0, 12);
        found += sorted.length;
        const grid = el('div', { class: 'alt-grid' });
        const missing = [];
        const count = { n: sorted.length };
        const headNote = el('span', { class: 'muted small' }, res && res.ok ? ` ${sorted.length} result${sorted.length === 1 ? '' : 's'}` : ` couldn't search (${(res && res.error) || 'no answer'}; the site may need you to log in under Accounts)`);
        sorted.forEach((it) => {
          const lenEl = el('span', { class: 'muted' }, it.duration ? ` · ${U.fmtTime(it.duration)}${S.durationSec ? ` (yours ${U.fmtTime(S.durationSec)})` : ''}` : ' · checking for a video…');
          const isMain = site.id === S.source.siteId && String(it.id) === String(S.source.id);
          const linked = (S.post.altSources || []).some((a) => altKey(a) === altKey({ url: it.url, id: it.id, siteId: site.id }));
          const asAlt = el('button', { class: 'btn small' + (mode === 'alt' ? '' : ' ghost'), disabled: isMain || linked, title: 'Link it under the post picture ("Also on"). Its tags are read and the other sites are searched again with them.' }, linked ? 'Linked ✓' : 'Add as another upload');
          asAlt.addEventListener('click', () => {
            addAltLink({ site: site.name, url: it.url, id: String(it.id) });
            asAlt.textContent = 'Linked ✓'; asAlt.disabled = true;
            status.textContent = `Linked ${site.name} #${it.id}. Its tags are being read, then the other sites are searched again with them.`;
            altAdded(true);
          });
          const card = el('div', { class: 'alt-item' },
            resultPicture(it, url, missing),
            el('div', { class: 'alt-meta' },
              el('div', { class: 'row small' }, el('span', { class: 'mono muted' }, '#' + it.id), lenEl, isMain ? el('span', { class: 'badge' }, 'this video\'s post') : null),
              el('div', { class: 'alt-text small' }, (it.text || '').slice(0, 120) || '(no title)'),
              el('div', { class: 'row small' },
                el('button', { class: 'btn ghost small', onclick: () => api.openExternal(it.url) }, 'Open to check'),
                S.files.video ? el('button', { class: 'btn ghost small', title: 'Play it next to your video, muted and in step', onclick: () => openCompare(builderMainVideo, { url: it.url, video: it.video, label: `${site.name} #${it.id}` }) }, 'Compare') : null),
              el('div', { class: 'row small' },
                el('button', { class: 'btn small' + (mode === 'alt' ? ' ghost' : ''), disabled: isMain, title: 'The post this video is from (step 1): its info fills the details, then the other sites are searched for more uploads with it', onclick: () => {
                  token = null;
                  S.source.siteId = site.id; S.source.id = String(it.id);
                  S.source.exactUrl = { siteId: site.id, id: String(it.id), url: it.url };
                  close(); renderSourceBox(); updateSourceUrl(); fetchSource();
                } }, 'Use as this video\'s post'),
                asAlt)));
          grid.appendChild(card);
          if (!it.duration) queue.push(async () => {
            const d = await probeDuration(it.url, it.video);
            if (token !== mine) return;
            if (d) { it.duration = d; lenEl.textContent = ` · ${U.fmtTime(d)}${S.durationSec ? ` (yours ${U.fmtTime(S.durationSec)})` : ''}`; return; }
            // no video in the post: a picture post, left out
            card.remove(); found--; pictures++; count.n--;
            headNote.textContent = count.n ? ` ${count.n} result${count.n === 1 ? '' : 's'}` : ' nothing but picture posts';
          });
        });
        results.appendChild(el('div', { class: 'alt-site' }, el('div', { class: 'alt-site-head' }, el('b', {}, site.name), headNote), grid));
        fillMissingPictures(missing);
        pump();
      }
      searching = false;
      if (token === mine) status.textContent = doneText();
    };
    go.addEventListener('click', run);
    words.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    if (words.value.trim()) run(); else words.focus();
  }

  // ---- other scripts for this video on EroScripts (recommended in the topic) ----
  // Each pick is a topic link on its own line, which EroScripts shows as a card
  // (title, picture, category). AIR.oneboxes lets the preview draw the same card.
  AIR.oneboxes = AIR.oneboxes || {};
  const esImg = (u) => (/^https:\/\/discuss\.eroscripts\.com\//i.test(u || '') ? 'airremote://v/' + encodeURIComponent(u) + '?ses=eroscripts' : u || '');
  let esCats = null;
  async function esCategoryNames() {
    if (esCats) return esCats;
    esCats = {};
    const r = await api.remoteGet('eroscripts', '/site.json');
    const cats = (r && r.json && r.json.categories) || [];
    const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
    for (const c of cats) esCats[c.id] = c.parent_category_id && byId[c.parent_category_id] ? `${byId[c.parent_category_id].name} › ${c.name}` : c.name;
    return esCats;
  }
  let esMe = null; // your EroScripts username (your own topics are left out of the search)
  async function esUsername() {
    if (esMe !== null) return esMe;
    const r = await api.remoteGet('eroscripts', '/session/current.json');
    esMe = (r && r.json && r.json.current_user && r.json.current_user.username) || '';
    return esMe;
  }
  const esTopicUrlOf = (t) => `https://discuss.eroscripts.com/t/${t.slug || 'topic'}/${t.id}`;
  const esTopicIdOf = (u) => { const m = /\/t\/(?:[^/?#]+\/)?(\d+)/.exec(u || ''); return m ? m[1] : null; };
  function registerOnebox(r) { if (r && r.url) AIR.oneboxes[r.url] = { title: r.title, thumb: r.thumb ? esImg(r.thumb) : '', cat: r.cat || '', author: r.author || '' }; }
  // what to search for: the video's post IDs, its title, and artist + character
  function esRecQueries() {
    const q = [];
    if (S.source.id) q.push(String(S.source.id));
    for (const a of S.post.altSources || []) if (a.id) q.push(String(a.id));
    const info = altInfo();
    if (info.title) q.push(info.title);
    const art = info.artists[0], ch = info.characters[0];
    if (art && ch) q.push(`${art} ${ch}`); else if (ch || art) q.push(ch || art);
    return U.uniq(q.map((x) => String(x).trim()).filter((x) => x.length >= 3)).slice(0, 6);
  }
  // Searches EroScripts (each query, opening posts only) for topics about a video.
  // opts: { exclude: [topic ids], includeOwn: false, onStatus(text) }
  // -> { list: [{ t, hits, author, own }], ownSkipped: Set, failed, cats }
  async function searchEsTopics(qs, opts = {}) {
    const cats = await esCategoryNames();
    const me = String(await esUsername()).toLowerCase();
    const mine = new Set((library || []).map((r) => esTopicIdOf(r.esUrl)).filter(Boolean));
    const exclude = new Set((opts.exclude || []).map(String));
    const found = new Map();
    const ownSkipped = new Set();
    let failed = '';
    for (const q of qs) {
      if (opts.onStatus) opts.onStatus(`Searching EroScripts for "${q}"…`);
      // in:first = only each topic's opening post, so the author found is the topic's own
      const r = await api.remoteGet('eroscripts', '/search.json?q=' + encodeURIComponent(/\bin:/.test(q) ? q : q + ' in:first'));
      if (!r || !r.ok || !r.json) { failed = (r && (r.error || r.status)) || 'no answer'; continue; }
      const authors = {};
      for (const p of r.json.posts || []) if (p.post_number === 1 || !authors[p.topic_id]) authors[p.topic_id] = p.username;
      for (const t of r.json.topics || []) {
        if (exclude.has(String(t.id))) continue;
        const own = mine.has(String(t.id)) || (me && String(authors[t.id] || '').toLowerCase() === me);
        if (own && !opts.includeOwn) { ownSkipped.add(t.id); continue; }
        const hit = found.get(t.id) || { t, hits: [], author: authors[t.id] || '', own: !!own };
        hit.hits.push(q);
        found.set(t.id, hit);
      }
    }
    // most searches matched first, then script categories, then newest
    const list = [...found.values()].sort((a, b) => b.hits.length - a.hits.length || (/script/i.test(cats[b.t.category_id] || '') - /script/i.test(cats[a.t.category_id] || '')) || String(b.t.created_at || '').localeCompare(String(a.t.created_at || ''))).slice(0, 30);
    return { list, ownSkipped, failed, cats };
  }
  // opts: { queries:[], current:[recs], exclude:[topic ids], onDone(list) }
  async function findEsTopics(opts) {
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('xwide'); };
    const chosen = new Map((opts.current || []).map((r) => [r.url, r]));
    const words = el('input', { value: (opts.queries || []).join('; '), style: { flex: '1' }, title: 'Separate searches with ;' });
    const go = el('button', { class: 'btn primary' }, 'Search');
    const status = el('div', { class: 'muted small' });
    const results = el('div', { class: 'alt-grid es-rec-grid' });
    const done = el('button', { class: 'btn primary' }, 'Use the ticked ones');
    const count = () => { done.textContent = chosen.size ? `Recommend ${chosen.size} topic${chosen.size === 1 ? '' : 's'}` : 'Recommend none'; };
    box.appendChild(el('h2', {}, 'Other scripts for this video on EroScripts'));
    box.appendChild(el('p', { class: 'hint' }, 'Searches EroScripts for other topics about the same video (by its post IDs, title, artist and characters). Tick the ones to recommend; they show as link cards under "Other scripts for this video" in the topic. Separate searches with ;'));
    box.appendChild(el('div', { class: 'row' }, words, go));
    box.appendChild(status);
    box.appendChild(results);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), done));
    $('#modal').classList.remove('hidden');
    count();
    done.addEventListener('click', () => { close(); opts.onDone([...chosen.values()]); });
    const mine = new Set((library || []).map((r) => esTopicIdOf(r.esUrl)).filter(Boolean));
    const run = async () => {
      results.innerHTML = '';
      const qs = words.value.split(';').map((x) => x.trim()).filter((x) => x.length >= 3);
      if (!qs.length) { status.textContent = 'Type something to search for (3 letters or more).'; return; }
      const { list, ownSkipped, failed, cats } = await searchEsTopics(qs, { exclude: opts.exclude, onStatus: (t) => { status.textContent = t; } });
      for (const { t, hits, author } of list) {
        const url = esTopicUrlOf(t);
        const thumb = t.image_url || (t.thumbnails && t.thumbnails[0] && t.thumbnails[0].url) || '';
        const rec = { url, title: t.title || t.fancy_title || 'Topic ' + t.id, thumb, cat: cats[t.category_id] || '', author };
        const tick = el('input', { type: 'checkbox', checked: chosen.has(url) || [...chosen.values()].some((c) => esTopicIdOf(c.url) === String(t.id)) });
        tick.addEventListener('change', () => { if (tick.checked) chosen.set(url, rec); else { for (const [k, c] of chosen) if (esTopicIdOf(c.url) === String(t.id)) chosen.delete(k); } count(); });
        results.appendChild(el('div', { class: 'alt-item' + (mine.has(String(t.id)) ? ' mine' : '') },
          thumb ? el('img', { src: esImg(thumb), loading: 'lazy' }) : el('div', { class: 'alt-noimg' }, 'no picture'),
          el('div', { class: 'alt-meta' },
            el('div', { class: 'alt-text small' }, el('b', {}, rec.title)),
            el('div', { class: 'muted small' }, [rec.cat, author ? 'by ' + author : '', t.created_at ? String(t.created_at).slice(0, 10) : '', mine.has(String(t.id)) ? 'your topic' : ''].filter(Boolean).join(' · ')),
            (t.tags || []).length ? el('div', { class: 'muted small ellipsis' }, (t.tags || []).map((x) => (typeof x === 'string' ? x : x.name)).slice(0, 8).join(', ')) : null,
            el('div', { class: 'muted small' }, `matched: ${hits.join(', ')}`),
            el('div', { class: 'row small' },
              el('label', { class: 'inline' }, tick, ' Recommend'),
              el('button', { class: 'btn ghost small', onclick: () => api.openExternal(url) }, 'Open to check')))));
      }
      const own = ownSkipped.size ? ` (${ownSkipped.size} of your own left out)` : '';
      status.textContent = list.length ? `${list.length} topic${list.length === 1 ? '' : 's'} found${own}. Open any to check it's the same video, then tick the ones to recommend.`
        : failed ? `Couldn't search EroScripts (${failed}). Log in on the Accounts tab.` : `Nothing found from other scripters${own}. Try other words (the video's title, or artist and character).`;
    };
    go.addEventListener('click', run);
    words.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    run();
  }
  // ---- things to do before posting: their buttons pulse until done ----
  // Other scripts on EroScripts and other uploads of the video only need to be opened once per post
  // (picking nothing is fine); a topic that's already up isn't held back by them.
  const recsDone = () => !!S.post.recsOpened || (S.post.esRecs || []).length > 0;
  const altsDone = () => !!S.post.altsOpened || (S.post.altSources || []).length > 0 || !S.source.url;
  function openRecsFinder() {
    if (!S.files.video && !S.files.funscripts.length) { U.toast('Load the video first', 'warn'); return; }
    S.post.recsOpened = true;
    findEsTopics({ queries: esRecQueries(), current: S.post.esRecs || [], exclude: [esTopicIdOf(S.post.esTopicUrl)].filter(Boolean),
      onDone: (list) => { S.post.esRecs = list; renderEsRecs(); refreshAll(); } });
    renderNeeds();
  }
  function openAltFinder() {
    S.post.altsOpened = true;
    if (bgAlt && bgAlt.show && bgAlt.forUrl === bgKey()) bgAlt.show(); else findAltSources();
    renderNeeds();
  }
  function renderNeeds() {
    if (!S || !S.post) return;
    const btn = $('#btnRender');
    if (btn) {
      const clips = postClips();
      const thumbClip = S.clips.find((c) => c.isThumb) || clips[0];
      btn.classList.toggle('needs', !btn.disabled && S.files.funscripts.length > 0 && (clips.some((c) => !c.rendered) || (!!thumbClip && !S.media.thumb)));
    }
    const ex = $('#btnExportPatreon');
    if (ex) ex.classList.toggle('needs', S.patreon.mediaType === 'blur' && !S.media.patreonImage && !!S.files.video);
    const rf = $('#btnEsRecsFind');
    if (rf) rf.classList.toggle('needs', !recsDone() && (!!S.files.video || S.files.funscripts.length > 0));
    $$('.alt-open-btn').forEach((b) => b.classList.toggle('needs', !altsDone()));
  }
  function renderEsRecs() {
    const host = $('#esRecsBox');
    if (!host) return;
    const list = S.post.esRecs || [];
    list.forEach(registerOnebox);
    host.innerHTML = '';
    host.appendChild(el('div', { class: 'row small' }, el('b', {}, 'Other scripts for this video'),
      el('span', { class: 'muted' }, list.length ? `${list.length} recommended in the topic` : 'none: other scripters\' topics for the same video, as link cards')));
    if (list.length) {
      const chips = el('div', { class: 'alt-chips' });
      list.forEach((r, i) => chips.appendChild(el('span', { class: 'alt-chip' },
        el('a', { href: '#', title: r.url, onclick: (e) => { e.preventDefault(); api.openExternal(r.url); } }, (r.title || r.url).slice(0, 60) + (r.author ? ` (${r.author})` : '')),
        el('button', { class: 'link', title: 'Remove', onclick: () => { S.post.esRecs.splice(i, 1); renderEsRecs(); refreshAll(); } }, '×'))));
      host.appendChild(chips);
    }
    const inp = el('input', { placeholder: 'or paste an EroScripts topic link…', style: { flex: '1' } });
    const add = async () => {
      const u = inp.value.trim(), id = esTopicIdOf(u);
      if (!/^https:\/\/discuss\.eroscripts\.com\/t\//.test(u) || !id) { U.toast('Paste an EroScripts topic link (https://discuss.eroscripts.com/t/…)', 'warn'); return; }
      const t = await api.remoteGet('eroscripts', `/t/${id}.json`);
      const j = (t && t.json) || {};
      const cats = await esCategoryNames();
      const rec = { url: j.slug ? `https://discuss.eroscripts.com/t/${j.slug}/${id}` : u.replace(/[?#].*$/, ''), title: j.title || 'Topic ' + id, thumb: j.image_url || '', cat: cats[j.category_id] || '', author: (j.details && j.details.created_by && j.details.created_by.username) || '' };
      S.post.esRecs = [...(S.post.esRecs || []).filter((r) => esTopicIdOf(r.url) !== id), rec];
      inp.value = ''; renderEsRecs(); refreshAll();
    };
    host.appendChild(el('div', { class: 'row' },
      el('button', { class: 'btn ghost small', id: 'btnEsRecsFind', onclick: openRecsFinder }, 'Find on EroScripts…'), inp, el('button', { class: 'btn ghost small', onclick: add }, 'Add')));
    renderNeeds();
  }

  // Search results that came without a picture: read it from the post page (its
  // share picture, or the video's poster), two at a time, so you don't have to
  // open each one to check it.
  function fillMissingPictures(entries) {
    let i = 0;
    const worker = async () => {
      while (i < entries.length) {
        const e = entries[i++];
        let pic = '';
        try {
          const r = await api.postPicture(e.url);
          pic = r && r.ok ? r.picture : '';
          if (!pic) {
            const s = await api.scrape({ url: e.url, script: Sites.POST_PICTURE_JS, method: 'page', timeoutMs: 12000, showOnTimeout: false });
            pic = s && s.ok && s.data ? s.data.picture : '';
          }
        } catch { pic = ''; }
        if (pic && e.holder.isConnected) {
          const img = el('img', { src: U.remoteUrl(pic, e.url), loading: 'lazy' });
          img.addEventListener('error', () => { img.replaceWith(el('div', { class: 'alt-noimg' }, 'no picture')); });
          e.holder.replaceWith(img);
        } else if (e.holder.isConnected) e.holder.textContent = 'no picture on the post';
      }
    };
    return Promise.all([worker(), worker()]);
  }
  // a result's picture, or a box that fills in from the post page
  function resultPicture(it, referer, missing) {
    if (it.thumb) {
      const img = el('img', { src: U.remoteUrl(it.thumb, referer), loading: 'lazy' });
      // the listed picture didn't load: try the post page's instead
      img.addEventListener('error', () => { const h = el('div', { class: 'alt-noimg' }, 'finding picture…'); img.replaceWith(h); fillMissingPictures([{ url: it.url, holder: h }]); });
      return img;
    }
    const holder = el('div', { class: 'alt-noimg' }, 'finding picture…');
    missing.push({ url: it.url, holder });
    return holder;
  }

  // ---- Compare: your video and a found upload side by side, muted, in step ----
  // main: () => Promise<{ src, label }>; other: { url, video?, label }
  // a post's video link, kept 10 minutes (some sites' links are signed and stop working after a while)
  const postVideoCache = new Map(), postVideoAt = new Map();
  const VIDEO_LINK_MS = 10 * 60000;
  const freshVideoLink = (url) => (postVideoCache.has(url) && Date.now() - (postVideoAt.get(url) || 0) < VIDEO_LINK_MS ? postVideoCache.get(url) : '');
  const keepVideoLink = (url, v) => { postVideoCache.set(url, v); postVideoAt.set(url, Date.now()); };
  async function postVideo(url, known) {
    if (known) return known;
    const have = freshVideoLink(url);
    if (have) return have;
    const res = await siteTurn(url, () => api.scrape({ url, script: Sites.VIDEO_JS, method: 'page', timeoutMs: 20000, showOnTimeout: false }));
    const v = res && res.ok && res.data && res.data.video ? res.data.video : '';
    if (v) keepVideoLink(url, v);
    return v;
  }
  // one post page at a time per site, a moment apart: several pages of one site at once can get you
  // turned away for a while ("too many requests"), which is what made most versions from one site fail
  const siteTurns = new Map();
  function siteTurn(url, fn, gapMs = 1200) {
    let host = ''; try { host = new URL(url).hostname.replace(/^(www|chan|beta|v)\./, ''); } catch { /* not a link */ }
    const prev = siteTurns.get(host) || Promise.resolve();
    const run = prev.then(() => fn());
    siteTurns.set(host, run.catch(() => null).then(() => new Promise((r) => setTimeout(r, gapMs))));
    return run;
  }
  // the video your post is about: the file you loaded, else the main source post's video
  async function builderMainVideo() {
    if (S.files.video) return { src: U.mediaUrl(S.files.video), label: 'Your video (' + U.basename(S.files.video) + ')' };
    if (S.source.url) { const v = await postVideo(S.source.url); if (v) return { src: U.remoteUrl(v, S.source.url), label: 'Main source' }; }
    return null;
  }
  let comparePop = null;
  async function openCompare(main, other, onTick) {
    if (comparePop) comparePop.remove();
    const left = el('video', { muted: true, playsinline: true, preload: 'auto' });
    const right = el('video', { muted: true, playsinline: true, preload: 'auto' });
    left.muted = right.muted = true;
    const lNote = el('div', { class: 'cmp-note' }, 'Loading your video…');
    const rNote = el('div', { class: 'cmp-note' }, 'Reading the video from the post…');
    const seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, style: { flex: '1' } });
    const time = el('span', { class: 'mono small' }, '0:00');
    const play = el('button', { class: 'btn small' }, 'Play');
    const off = el('input', { type: 'number', step: '0.1', value: '0', style: { width: '70px' }, title: 'Seconds the other upload is ahead (+) or behind (-), e.g. 20 when it has a 20 s intro' });
    const nudge = (d) => { off.value = (Number(off.value || 0) + d).toFixed(1); sync(true); };
    const close = () => { cancelAnimationFrame(raf); left.pause(); right.pause(); left.removeAttribute('src'); right.removeAttribute('src'); left.load(); right.load(); comparePop.remove(); comparePop = null; };
    comparePop = el('div', { class: 'cmp-pop' },
      el('div', { class: 'cmp-head' }, el('b', {}, 'Compare'), el('span', { class: 'muted small' }, 'Both muted and playing in step. If the other upload has an intro or is cut, shift it with Offset.'),
        el('button', { class: 'btn ghost small', onclick: close }, '×')),
      el('div', { class: 'cmp-videos' },
        el('div', { class: 'cmp-side' }, el('div', { class: 'cmp-label' }, 'Your post'), left, lNote),
        el('div', { class: 'cmp-side' }, el('div', { class: 'cmp-label' }, other.label || 'Found upload'), right, rNote)),
      el('div', { class: 'row' }, play, seek, time),
      el('div', { class: 'row small' }, el('span', { class: 'muted' }, 'Offset (s)'),
        el('button', { class: 'btn ghost tiny', onclick: () => nudge(-1) }, '−1'), el('button', { class: 'btn ghost tiny', onclick: () => nudge(-0.1) }, '−0.1'), off,
        el('button', { class: 'btn ghost tiny', onclick: () => nudge(0.1) }, '+0.1'), el('button', { class: 'btn ghost tiny', onclick: () => nudge(1) }, '+1'),
        el('span', { style: { flex: '1' } }),
        el('button', { class: 'btn ghost small', onclick: () => api.openExternal(other.url) }, 'Open the post'),
        onTick ? el('button', { class: 'btn small', onclick: () => { onTick(); close(); } }, 'Same video: tick it') : null));
    document.body.appendChild(comparePop);
    off.addEventListener('input', () => sync(true));
    const want = () => left.currentTime + Number(off.value || 0);
    function sync(force) {
      if (!right.src || !isFinite(right.duration || NaN)) return;
      const t = Math.max(0, Math.min(right.duration - 0.05, want()));
      if (force || Math.abs(right.currentTime - t) > 0.12) right.currentTime = t;
      if (!left.paused && right.paused && want() >= 0) right.play().catch(() => {});
      if (left.paused && !right.paused) right.pause();
    }
    let raf = 0;
    const tick = () => {
      if (left.duration) { seek.value = String(Math.round(1000 * left.currentTime / left.duration)); time.textContent = `${U.fmtTime(left.currentTime)} / ${U.fmtTime(left.duration)}`; }
      sync(false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    play.addEventListener('click', () => { if (left.paused) { left.play().catch(() => {}); play.textContent = 'Pause'; } else { left.pause(); play.textContent = 'Play'; } sync(true); });
    seek.addEventListener('input', () => { if (left.duration) { left.currentTime = left.duration * Number(seek.value) / 1000; sync(true); } });
    for (const [v, n] of [[left, lNote], [right, rNote]]) {
      v.addEventListener('loadeddata', () => { n.textContent = `${U.fmtTime(v.duration)} long`; });
      v.addEventListener('error', () => { n.textContent = 'This video wouldn\'t play here. Use Open the post to check it.'; });
    }
    const m = await main();
    if (!m) lNote.textContent = 'No video for your post yet (load it, or fetch the source first).';
    else if (comparePop) { left.src = m.src; lNote.textContent = m.label; }
    const v = await postVideo(other.url, other.video).catch(() => '');
    if (!comparePop) return;
    if (!v) { rNote.textContent = 'Couldn\'t get the video from this post (the site may need you to log in under Accounts). Use Open the post to check it.'; return; }
    right.src = U.remoteUrl(v, other.url);
    rNote.textContent = other.label || 'Found upload';
    right.addEventListener('loadedmetadata', () => sync(true), { once: true });
  }

  // ---- alternate sources: other uploads of this video on the other sites ----
  function altInfo() {
    const on = (g) => Tags.onList(S.chips, g);
    return { artists: on('artists'), characters: on('characters'), series: on('series'), title: S.meta.title || '' };
  }
  const altNote = (t) => { const n = $('#altNote'); if (n) n.textContent = t || ''; };
  function renderAltSources() {
    const box = $('#altSrcBox');
    if (!box) return;
    box.innerHTML = '';
    if (!S.files.funscripts.length && !S.files.video) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const list = S.post.altSources = dedupeAlts(S.post.altSources || []);
    ensureLogos([...list.map((a) => { const h = Sites.fromUrl(a.url, settings.sites); return h && h.siteId; }), S.source.siteId].filter(Boolean));
    const styleSel = el('select', { title: 'How the links look in the topic' }, ...[['logo+name', 'Logo + name'], ['logo', 'Logos only'], ['name', 'Names only']].map(([v, t]) => el('option', { value: v, selected: (settings.altLinkStyle || 'logo+name') === v }, t)));
    styleSel.addEventListener('change', async () => { settings.altLinkStyle = styleSel.value; await persistSettings(); refreshAll(); });
    const layoutSel = el('select', { title: 'Columns: one column per site with its links under it (and under each version\'s picture). One line: all the links in a row.' }, ...[['columns', 'Columns per site'], ['inline', 'One line']].map(([v, t]) => el('option', { value: v, selected: altLayout() === v }, t)));
    layoutSel.addEventListener('change', async () => { settings.altLinkLayout = layoutSel.value; await persistSettings(); refreshAll(); });
    box.appendChild(el('div', { class: 'row small' }, el('b', {}, 'Other places to get the video'), list.length ? layoutSel : null, list.length ? styleSel : null,
      el('span', { class: 'muted' }, list.length ? `${list.length} linked under the post picture` : 'none yet: for users who can\'t or don\'t want to log in to the main site')));
    const chips = el('div', { class: 'alt-chips' });
    list.forEach((a, i) => {
      const v = el('input', { type: 'checkbox', checked: !!a.variant, title: 'Another outfit or character: gets its own labelled picture in Finding the video' });
      v.addEventListener('change', () => { a.variant = v.checked; renderAltSources(); refreshAll(); if (a.variant && !(a.labels && a.labels.length)) labelNewVersions([a]); });
      const lab = altLabelText(a);
      chips.appendChild(dragLink(el('span', { class: 'alt-chip' + (a.variant ? ' variant' : ''), title: 'Drag onto a picture under Pictures in Finding the video' },
        el('a', { href: '#', title: a.url, onclick: (e) => { e.preventDefault(); api.openExternal(a.url); } }, `${a.site} ${a.id ? '#' + a.id : ''}`.trim()),
        lab ? el('span', { class: 'alt-chip-labels', title: 'Shown in the link and under its picture' }, lab) : null,
        el('label', { class: 'inline tiny', title: v.title }, v, 'other version'),
        el('button', { class: 'link', title: 'Labels: its characters and what differs (Nude, Outfit 1…), shown in its link text', onclick: () => openAltLabels(a, (labels) => { a.labels = labels; renderAltSources(); refreshAll(); }) }, lab ? 'edit labels' : 'labels…'),
        el('button', { class: 'link', title: 'Remove', onclick: () => { S.post.altSources.splice(i, 1); renderAltSources(); rebuildChips(); } }, '×')), a.url));
    });
    if (list.length) box.appendChild(chips);
    // this video's own labels (shown under its picture in Finding the video), and with other versions, where their pictures are made
    const vars = variantsList();
    const mainLab = altLabelText({ labels: S.post.mainLabels });
    const mainBtn = el('button', { class: 'link', title: 'Labels for the video you scripted to: shown under its picture in Finding the video', onclick: () => openAltLabels({ site: (getSite(S.source.siteId) || {}).name || 'This video', url: S.source.url, id: S.source.id, labels: S.post.mainLabels || [] }, (labels) => { S.post.mainLabels = labels; renderAltSources(); refreshAll(); }, { title: 'Labels for this video (the one you scripted to)', main: true }) }, mainLab ? 'edit labels' : 'labels…');
    if (vars.length) {
      const made = (S.media.variantThumbs || []).length;
      box.appendChild(el('div', { class: 'row small alt-variants-note' },
        el('span', {}, `${vars.length} other version${vars.length === 1 ? '' : 's'}. This video: `), el('b', {}, mainLab || 'no labels'), mainBtn,
        el('span', { class: 'muted' }, made ? ` · their pictures are in Finding the video (Edit picture… to change them)` : ' · Edit picture… (above) makes their pictures, at the same moment as this video\'s'),
        el('button', { class: 'btn ghost small', onclick: openSourcePicEditor }, 'Edit picture…')));
      const vp = versionPicsPanel();
      if (vp) box.appendChild(vp);
    } else if (S.source.url) {
      box.appendChild(el('div', { class: 'row small alt-variants-note' },
        el('span', {}, 'This video: '), el('b', {}, mainLab || 'no labels'), mainBtn,
        el('span', { class: 'muted' }, mainLab ? ' · shown under its picture in Finding the video' : ' · a label shows under its picture in Finding the video')));
    }
    const inp = el('input', { placeholder: 'Paste a link to the video somewhere else (any site)…', style: { flex: '1' } });
    const add = () => {
      const url = inp.value.trim();
      const entry = /^https?:\/\//.test(url) ? altEntryFromUrl(url) : null;
      if (!entry) { U.toast('Paste a full link (https://…)', 'warn'); return; }
      if (!addAltLink(entry)) { U.toast('That upload is already linked', 'warn'); return; }
      inp.value = '';
      // its tags are read, and the other sites are searched again with them (a known site only)
      altAdded(!!entry.id);
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    box.appendChild(el('div', { class: 'row small' },
      el('button', { class: 'btn small alt-open-btn', onclick: openAltFinder, title: 'Searches the other sites for this video (it starts by itself in the background once the video\'s info is read)' }, bgAlt && bgAlt.forUrl === bgKey() ? (bgAlt.done ? `Other uploads found (${bgAlt.found})…` : 'Other uploads (searching…)') : 'Find other uploads…'),
      el('button', { class: 'btn ghost small', onclick: () => openKeywordSearch('alt'), title: 'Search the sites with your own words, when the title or file name doesn\'t find it' }, 'Search by keywords…'), inp, el('button', { class: 'btn ghost small', onclick: add }, 'Add'),
      list.length ? el('button', { class: 'btn ghost small', title: 'Read the tags of the linked uploads again and add them to the chips', onclick: () => { S.post.altInfo = {}; fetchAltInfo(altNote); } }, 'Get their tags again') : null));
    box.appendChild(el('div', { class: 'muted small', id: 'altNote' }, ''));
    renderNeeds();
  }
  // opts (Edit tab): { info, current:[{site,url,id}], main:{siteId,id,url}, duration, onDone(list) }
  async function findAltSources(opts = {}) {
    const info = opts.info || altInfo();
    const main = opts.main || { siteId: S.source.siteId, id: S.source.id, url: S.source.url };
    const dur = opts.duration != null ? opts.duration : S.durationSec;
    if (!info.artists.length && !info.characters.length && !info.title) { U.toast('Fetch the source first (or add an artist / character): the search uses them', 'warn', 6000); return; }
    const sites = (settings.sites || []).filter((s) => s.enabled !== false && s.searchUrl && s.postPattern && siteSearchOn(s.id, 'alts'));
    if (!sites.length) { U.toast('No sites are ticked for "Other uploads" (Settings › Sites to search). You can still paste links by hand.', 'warn', 7000); return; }
    // background: the search runs while you work on the rest; its results wait (opts.onReady gets show())
    const bg = !!opts.background;
    const forState = S;
    const box = $('#modalBox');
    const wrap = el('div', { class: 'alt-picker' });
    const show = () => { box.innerHTML = ''; box.classList.add('xwide'); box.appendChild(wrap); $('#modal').classList.remove('hidden'); };
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('xwide'); if (wrap.parentNode) wrap.remove(); };
    const chosen = new Map((opts.current || S.post.altSources || []).map((a) => [a.url, a]));
    const status = el('div', { class: 'muted small' }, 'Searching…');
    let found = 0;
    const results = el('div', { class: 'alt-results' });
    const setStatus = (t, done) => { status.textContent = t; if (opts.onStatus) opts.onStatus(t, { found, same: topGrid ? topGrid.children.length : 0, done: !!done }); };
    const use = el('button', { class: 'btn primary' }, 'Use the ticked ones');
    wrap.appendChild(el('h2', {}, 'Other uploads of this video'));
    wrap.appendChild(el('p', { class: 'hint' }, `Searching ${sites.map((s) => s.name).join(', ')} for ${[...info.artists.slice(0, 1), ...info.characters.slice(0, 2)].join(', ') || info.title}. Open a result to check it's the same video, then tick it.`));
    // not in the results: a link pasted by hand (any site), or a search with your own words
    if (!opts.onDone) {
      const manual = el('input', { placeholder: 'Not in the results? Paste a link to the video (any site)…', style: { flex: '1' } });
      const manualNote = el('div', { class: 'muted small' });
      const again = el('button', { class: 'btn small hidden', title: 'Search the other sites again, now with what the added uploads say' }, 'Search again with it');
      again.addEventListener('click', () => { close(); altAdded(true).then(() => { if (bgAlt && bgAlt.show) bgAlt.show(); }); });
      const addManual = () => {
        const url = manual.value.trim();
        const entry = /^https?:\/\//.test(url) ? altEntryFromUrl(url) : null;
        if (!entry) { U.toast('Paste a full link (https://…)', 'warn'); return; }
        chosen.set(entry.url, entry);
        const isNew = addAltLink(entry);
        manual.value = '';
        manualNote.textContent = isNew ? `Linked ${entry.site}${entry.id ? ' #' + entry.id : ''}.${entry.id ? ' Its tags are being read; Search again with it looks for more uploads using them.' : ''}` : 'That upload is already linked.';
        if (isNew && entry.id) { altAdded(false); again.classList.remove('hidden'); }
      };
      manual.addEventListener('keydown', (e) => { if (e.key === 'Enter') addManual(); });
      wrap.appendChild(el('div', { class: 'row small' }, manual, el('button', { class: 'btn ghost small', onclick: addManual }, 'Add'), again,
        el('button', { class: 'btn ghost small', title: 'Search the sites with your own words, when the title or file name doesn\'t find it', onclick: () => openKeywordSearch('alt') }, 'Search by keywords…')));
      wrap.appendChild(manualNote);
    }
    wrap.appendChild(status);
    wrap.appendChild(results);
    wrap.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, bg ? 'Close (keeps the results)' : 'Cancel'), use));
    if (bg) { if (opts.onReady) opts.onReady(show); } else show();
    use.addEventListener('click', async () => {
      if (opts.onDone) { close(); opts.onDone(dedupeAlts([...chosen.values()])); return; }
      if (S !== forState) { close(); U.toast('These results were for another video', 'warn'); return; }
      S.post.altSources = dedupeAlts([...chosen.values()]);
      close(); renderAltSources(); refreshAll();
      U.toast(`${S.post.altSources.length} other upload${S.post.altSources.length === 1 ? '' : 's'} linked`, 'ok');
      // their tags first (the labels offer their characters), then labels for the new versions
      await fetchAltInfo(altNote);
      labelNewVersions(S.post.altSources);
    });
    const here = main.url || '';
    const token = {};
    if (bg) bgAltToken = token; else altSearchToken = token;
    const alive = () => (bg ? bgAltToken === token : altSearchToken === token && wrap.isConnected && !$('#modal').classList.contains('hidden'));
    // videos with (nearly) the same length as yours are the likeliest uploads of it: they go first,
    // and the closest ones also into "Same length as your video" at the top
    const CLOSE = 2, NEAR = 6;
    let topGrid = null;
    const lenRank = (it) => (!dur || !it.duration ? 2 : Math.abs(it.duration - dur) <= CLOSE ? 0 : Math.abs(it.duration - dur) <= NEAR ? 1 : 3);
    const topGroup = el('div', { class: 'alt-site alt-same hidden' }, el('div', { class: 'alt-site-head' }, el('b', {}, 'Same length as your video'), el('span', { class: 'muted small' }, dur ? ` (${U.fmtTime(dur)}), the likeliest matches` : '')));
    topGrid = el('div', { class: 'alt-grid' });
    topGroup.appendChild(topGrid);
    results.appendChild(topGroup);
    const entries = [];
    const levelOf = (score) => (score >= 45 ? ['strong', 'Strong match'] : score >= 25 ? ['likely', 'Likely'] : ['weak', 'Weak']);
    const lengthText = (it) => (it.duration ? `length ${U.fmtTime(it.duration)}${dur ? ` (yours ${U.fmtTime(dur)})` : ''}${dur && Math.abs(it.duration - dur) <= CLOSE ? ' · same length' : ''}` : it.checking ? 'checking its length…' : it.checked ? 'length unknown (open it to check)' : '');
    // puts each card where it belongs: the top group when it's the same length, else its site's grid, best first
    const place = (group) => {
      const mine = entries.filter((e) => e.group === group);
      mine.sort((x, y) => lenRank(x.it) - lenRank(y.it) || y.it.score - x.it.score);
      for (const e of mine) (lenRank(e.it) === 0 ? topGrid : e.grid).appendChild(e.card);
      const moved = mine.filter((e) => lenRank(e.it) === 0).length, head = group.querySelector('.alt-site-head span');
      if (head && mine.length) head.textContent = ` ${mine.length} result${mine.length === 1 ? '' : 's'}, best first${moved ? ` (${moved} of them at the top: same length)` : ''}`;
      const tops = entries.filter((e) => lenRank(e.it) === 0).sort((x, y) => Math.abs(x.it.duration - dur) - Math.abs(y.it.duration - dur));
      tops.forEach((e) => topGrid.appendChild(e.card));
      topGroup.classList.toggle('hidden', !tops.length);
    };
    const refreshCard = (e) => {
      e.it.score = Sites.scoreItem(e.it, info, dur);
      const lv = levelOf(e.it.score);
      e.level.className = 'alt-level ' + lv[0]; e.level.textContent = lv[1];
      e.len.textContent = lengthText(e.it);
      e.siteTag.classList.toggle('hidden', lenRank(e.it) !== 0);
    };
    for (const site of sites) {
      const qs = Sites.searchQueries(site, info);
      if (!qs.length) continue;
      const group = el('div', { class: 'alt-site' }, el('div', { class: 'alt-site-head' }, el('b', {}, site.name), el('span', { class: 'muted small' }, ' searching…')));
      results.appendChild(group);
      // one entry per video: the same post can come back from several searches under different links
      const items = new Map();
      for (const q of qs) {
        setStatus(`Searching ${site.name}: ${q.label}`);
        let res;
        try {
          res = site.searchApi
            ? await api.scrape({ url: q.url, apiUrl: q.url, method: 'api', script: null })
            : await api.scrape({ url: q.url, script: Sites.searchExtractor(site.postPattern), method: 'page', timeoutMs: 15000, showOnTimeout: false });
        } catch (err) { res = { ok: false, error: err.message }; }
        if (!res || !res.ok) { group.querySelector('.alt-site-head span').textContent = ` couldn't search (${(res && res.error) || 'no answer'}; the site may need you to log in under Accounts)`; continue; }
        const got = site.searchApi ? Sites.itemsFromApi(res.data.json) : (res.data.items || []);
        got.forEach((it) => {
          const k = String(it.id || it.url);
          const old = items.get(k);
          if (!old) items.set(k, { ...it, query: q.label });
          else { if (!old.thumb && it.thumb) old.thumb = it.thumb; if (!old.duration && it.duration) old.duration = it.duration; if ((it.text || '').length > (old.text || '').length) old.text = it.text; }
        });
      }
      if (!alive()) return;
      const sorted = [...items.values()]
        .filter((it) => !(site.id === main.siteId && String(it.id) === String(main.id)) && it.url !== here)
        .map((it) => ({ ...it, score: Sites.scoreItem(it, info, dur) }))
        .sort((a, b) => lenRank(a) - lenRank(b) || b.score - a.score).slice(0, 12);
      found += sorted.length;
      group.querySelector('.alt-site-head span').textContent = sorted.length ? ` ${sorted.length} result${sorted.length === 1 ? '' : 's'}, best first` : ' nothing found';
      const grid = el('div', { class: 'alt-grid' });
      group.appendChild(grid);
      const missing = [];
      sorted.forEach((it) => {
        const tick = el('input', { type: 'checkbox' });
        const key = altKey({ url: it.url, id: it.id, siteId: site.id });
        const prev = [...chosen.values()].find((c) => altKey(c) === key);
        tick.checked = !!prev;
        // another version of the video (another outfit or character): it gets its own labelled picture
        const alt = el('input', { type: 'checkbox', title: 'The same video with another outfit or character: it gets its own picture and labels in the post' });
        alt.checked = !!(prev && prev.variant);
        const sync = () => {
          const old = [...chosen.values()].find((c) => altKey(c) === key);
          for (const [u, c] of chosen) if (altKey(c) === key) chosen.delete(u);
          if (tick.checked) chosen.set(it.url, { ...(old || {}), site: site.name, url: it.url, id: it.id, variant: alt.checked, ...(it.thumb || (old && old.thumb) ? { thumb: it.thumb || old.thumb } : {}) });
        };
        tick.addEventListener('change', () => { if (!tick.checked) alt.checked = false; sync(); });
        alt.addEventListener('change', () => { if (alt.checked) tick.checked = true; sync(); });
        const lv = levelOf(it.score);
        const level = el('span', { class: 'alt-level ' + lv[0] }, lv[1]);
        const len = el('div', { class: 'muted small alt-len' }, lengthText(it));
        const siteTag = el('span', { class: 'badge hidden' }, site.name);
        const card = el('label', { class: 'alt-item', title: it.text.slice(0, 400) },
          resultPicture(it, site.urlTemplate.replace('{id}', it.id), missing),
          el('div', { class: 'alt-meta' },
            el('div', { class: 'row small' }, tick, level, siteTag, el('span', { class: 'mono muted' }, '#' + it.id)),
            el('div', { class: 'alt-text small' }, it.text.slice(0, 120) || '(no description)'),
            len,
            el('label', { class: 'inline small alt-variant', onclick: (e) => e.stopPropagation() }, alt, 'Other outfit / character'),
            el('div', { class: 'row small' },
              el('button', { class: 'btn ghost small', onclick: (e) => { e.preventDefault(); api.openExternal(it.url); } }, 'Open to check'),
              el('button', { class: 'btn small', title: 'Play it next to your video, muted and in step', onclick: (e) => { e.preventDefault();
                openCompare(opts.compareMain || builderMainVideo, { url: it.url, video: it.video, label: `${site.name} #${it.id}` }, () => { if (!tick.checked) { tick.checked = true; tick.dispatchEvent(new Event('change')); } }); } }, 'Compare'))));
        const e = { it, card, grid, group, level, len, siteTag, site };
        entries.push(e);
        refreshCard(e);
      });
      place(group);
      fillMissingPictures(missing);
    }
    const doneText = found ? `Done. ${found} result${found === 1 ? '' : 's'}: open the ones that look right to make sure it's the same video, then tick them.` : 'Done. Nothing found on the other sites (you can still paste links by hand).';
    // the results that didn't say how long they are: their videos are looked for (three at a time, likeliest
    // first), so the same-length ones can move to the front. A post with no video is a picture post: it's
    // taken out, so only videos are offered.
    const todo = found ? entries.filter((e) => !e.it.duration).sort((x, y) => y.it.score - x.it.score) : [];
    setStatus(doneText, !todo.length);
    if (!todo.length) return;
    todo.forEach((e) => { e.it.checking = true; refreshCard(e); });
    let done = 0, pictures = 0;
    const left = () => (pictures ? ` ${pictures} picture post${pictures === 1 ? '' : 's'} (no video) left out.` : '');
    const worker = async () => {
      while (todo.length && alive()) {
        const e = todo.shift();
        e.it.duration = (await probeDuration(e.it.url, e.it.video).catch(() => null)) || null;
        e.it.checking = false; e.it.checked = true;
        if (!alive()) return;
        done++;
        if (!e.it.duration) {
          // no video: out of the results (and unticked if it was ticked)
          e.card.remove();
          entries.splice(entries.indexOf(e), 1);
          for (const [u, c] of chosen) if (altKey(c) === altKey({ url: e.it.url, id: e.it.id, siteId: e.site.id }) && !(S.post.altSources || []).some((a) => altKey(a) === altKey(c))) chosen.delete(u);
          found--; pictures++;
          const head = e.group.querySelector('.alt-site-head span');
          if (head && !entries.some((x) => x.group === e.group)) head.textContent = ' nothing but picture posts';
        } else refreshCard(e);
        place(e.group);
        setStatus(`Done. ${found} video${found === 1 ? '' : 's'} so far. Checking the ones that don't say their length: ${done} done${todo.length ? `, ${todo.length} to go` : ''}.${left()}`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (alive()) setStatus(`Done. ${found} video${found === 1 ? '' : 's'}: open the ones that look right to make sure it's the same video, then tick them.${topGrid.children.length ? ` ${topGrid.children.length} the same length as yours, at the top.` : ''}${left()}`, true);
  }
  let altSearchToken = null, bgAltToken = null;
  // ---- the background search for other uploads: starts once the video's info is read, while you
  // work on the rest (previews, pictures…); its results wait in "Finding the video" ----
  let bgAlt = null; // { forUrl, text, found, same, done, show }
  function stopBgAlt() { bgAltToken = null; bgAlt = null; }
  // what the background search is for: this video's post, or (without one) the uploads linked by hand
  const bgKey = () => S.source.url || ((S.post.altSources || []).length ? 'linked:' + S.post.altSources.map(altKey).join('|') : '');
  function startBgAltSearch(force) {
    if (S.collection || !bgKey()) return;
    if (!force && settings.altAutoSearch === false) return;
    if (!force && bgAlt && bgAlt.forUrl === bgKey()) return;
    const info = altInfo();
    if (!info.artists.length && !info.characters.length && !info.title) return;
    const mine = { forUrl: bgKey(), text: 'Searching the other sites…', found: 0, same: 0, done: false, show: null, startedAt: Date.now() };
    bgAlt = mine;
    findAltSources({ background: true, onReady: (show) => { mine.show = show; },
      onStatus: (t, st) => { if (bgAlt !== mine) return; Object.assign(mine, st, { text: t }); renderFindAuto(); if (st.done) renderAltSources(); } }).catch((err) => { if (bgAlt === mine) { mine.text = 'Search stopped: ' + err.message; mine.done = true; renderFindAuto(); } });
    renderFindAuto();
  }
  function renderFindAuto() {
    const host = $('#findAuto');
    if (!host) return;
    host.innerHTML = '';
    const b = bgAlt && (bgAlt.forUrl === bgKey() || (!S.source.url && String(bgAlt.forUrl).startsWith('linked:'))) ? bgAlt : null;
    const auto = el('input', { type: 'checkbox', checked: settings.altAutoSearch !== false });
    auto.addEventListener('change', async () => { settings.altAutoSearch = auto.checked; await persistSettings(); if (auto.checked) startBgAltSearch(); });
    const head = el('div', { class: 'row small' }, el('b', {}, 'Other uploads: '),
      el('span', { class: b && !b.done ? 'find-busy' : 'muted' }, b ? (b.done ? `${b.found} found${b.same ? `, ${b.same} the same length as yours` : ''}` : (b.found ? `searching… ${b.found} found so far` : 'searching…')) : S.source.url ? (S.source.status === 'ok' ? 'not searched yet' : 'starts once the video\'s info is read (step 1)') : 'starts once the video\'s source is set (step 1)'));
    host.appendChild(head);
    if (b) host.appendChild(el('div', { class: 'muted small find-line' }, b.text));
    host.appendChild(el('div', { class: 'row small' },
      b && b.show ? el('button', { class: 'btn small primary alt-open-btn', onclick: openAltFinder }, b.done ? 'Review and tick…' : 'See what\'s found so far…') : null,
      bgKey() ? el('button', { class: 'btn ghost small', onclick: () => startBgAltSearch(true) }, b ? 'Search again' : 'Search now') : null,
      el('button', { class: 'btn ghost small', onclick: () => openKeywordSearch('alt'), title: 'Search the sites with your own words, when the title or file name doesn\'t find it' }, 'Search by keywords…'),
      el('label', { class: 'inline small' }, auto, 'Start by itself for every video')));
    renderNeeds();
  }
  // same video = same site and post ID (links to it can differ: a slug, a trailing /, ?query)
  function altKey(a) {
    const hit = a && a.url ? Sites.fromUrl(a.url, settings.sites) : null;
    const siteId = (hit && hit.siteId) || a.siteId || (() => { try { return new URL(a.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
    const id = (hit && hit.id) || a.id || String(a.url || '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    return siteId + ':' + id;
  }
  const dedupeAlts = (list) => { const seen = new Set(); return (list || []).filter((a) => { const k = altKey(a); if (seen.has(k)) return false; seen.add(k); return true; }); };
  // a post's video length (seconds): its video link (cached), then just the file's header
  const durCache = new Map();
  async function probeDuration(url, known) {
    if (durCache.has(url)) return durCache.get(url);
    const v = await postVideo(url, known).catch(() => '');
    let d = null;
    if (v) {
      d = await new Promise((resolve) => {
        const vid = document.createElement('video');
        vid.muted = true; vid.preload = 'metadata';
        const fin = (x) => { clearTimeout(t); vid.removeAttribute('src'); vid.load(); resolve(x); };
        const t = setTimeout(() => fin(null), 15000);
        vid.onloadedmetadata = () => fin(isFinite(vid.duration) && vid.duration > 0 ? vid.duration : null);
        vid.onerror = () => fin(null);
        vid.src = U.remoteUrl(v, url);
      });
    }
    durCache.set(url, d);
    return d;
  }


  function applyScrape(site, raw) {
    const norm = Sites.normalize(site.id, raw, settings);
    S.meta.title = norm.title || S.meta.title || '';
    if (norm.meta.release) S.meta.release = norm.meta.release;
    if (norm.meta.originalArtistUrl) S.meta.originalArtistUrl = norm.meta.originalArtistUrl;
    S.meta.studios = norm.meta.studios || []; // the names the page says are studios (sent as studio, not artist)
    S.chips = Tags.buildChips(norm, settings);
    mergeAltChips();
    applyChipMoves();
    S.unknown = norm.unknown || [];
    const rawTerms = [];
    if (raw.typed) Object.values(raw.typed).forEach((l) => rawTerms.push(...l));
    ['hashtags', 'genreTags', 'genres', 'tags', 'artists', 'characters', 'series', 'activities'].forEach((k) => Array.isArray(raw[k]) && rawTerms.push(...raw[k]));
    S.rawTerms = rawTerms;
    syncInputsFromState();
  }

  // ===========================================================================
  // Chips
  // ===========================================================================
  const GROUP_LABELS = { artists: 'Artist(s)', characters: 'Character(s)', series: 'Series / game', activities: 'Sexual activities', tags: 'Other tags' };

  // tags read from the other uploads (e.g. Sankaku has far more than Rule34Video)
  // are added to the chips; ones already there are left as they are
  function mergeAltChips() {
    const has = (t) => Tags.GROUPS.some((g) => (S.chips[g] || []).some((c) => U.norm(c.text) === U.norm(t)));
    for (const [url, a] of Object.entries(S.post.altInfo || {})) {
      if (!a || !a.norm || !(S.post.altSources || []).some((x) => x.url === url)) continue;
      const extra = Tags.buildChips(a.norm, settings);
      for (const g of Tags.GROUPS) {
        S.chips[g] = S.chips[g] || [];
        // names fill an empty group (on); otherwise they're offered (off). Activities and
        // other tags are on when they're known terms, as with the main source.
        const named = g === 'artists' || g === 'characters' || g === 'series';
        const fill = named && !S.chips[g].some((x) => x.on);
        for (const c of extra[g] || []) {
          // a name the main source only had under Other tags, typed here (e.g. a
          // character on Sankaku / e621): move it into its group, switched on
          const ti = g !== 'tags' ? (S.chips.tags || []).findIndex((x) => U.norm(x.text) === U.norm(c.text)) : -1;
          if (ti >= 0) {
            const [old] = S.chips.tags.splice(ti, 1);
            S.chips[g].push({ ...old, on: true, star: named && g !== 'artists' ? !S.chips[g].some((x) => x.star) : false, from: a.site });
            continue;
          }
          if (!has(c.text)) S.chips[g].push({ ...c, star: false, from: a.site, on: named ? fill : c.on });
        }
      }
      if (!S.meta.title && a.norm.title) S.meta.title = a.norm.title;
      if (!S.meta.originalArtistUrl && a.norm.meta && a.norm.meta.originalArtistUrl) S.meta.originalArtistUrl = a.norm.meta.originalArtistUrl;
    }
  }
  // chips from the main source again, then the other uploads and your moves
  function rebuildChips() {
    const site = getSite(S.source.siteId);
    if (site && S.source.raw) applyScrape(site, S.source.raw);
    else { mergeAltChips(); applyChipMoves(); }
    refreshAll();
  }
  // reads each other upload's tags (once per link) and adds them to the chips
  // the tags a video post has (for the Edit tab's other-uploads search)
  async function readSourceInfo(url) {
    const hit = Sites.fromUrl(url, settings.sites);
    if (!hit) return null;
    const site = hit.site;
    const method = fetchMethodFor(site);
    const apiUrl = site.apiUrlTemplate ? site.apiUrlTemplate.replace('{id}', encodeURIComponent(hit.id)) : null;
    try {
      let res = await api.scrape({ url, script: Sites.extractorFor(site, settings), apiUrl, method: method === 'api' ? 'api' : 'page', timeoutMs: 20000, showOnTimeout: false });
      if (res && res.ok && res.via === 'api' && emptyInfo(site, res.data)) res = await api.scrape({ url, script: Sites.extractorFor(site, settings), method: 'page', timeoutMs: 20000, showOnTimeout: false });
      if (!res || !res.ok) return null;
      const n = Sites.normalize(site.id, res.data, settings);
      return { artists: n.artists || [], characters: n.characters || [], series: n.series || [], title: n.title || '', siteId: site.id, id: hit.id };
    } catch { return null; }
  }
  async function fetchAltInfo(note) {
    const list = (S.post.altSources || []).filter((a) => !(S.post.altInfo || {})[a.url]);
    S.post.altInfo = S.post.altInfo || {};
    let got = 0;
    for (const a of list) {
      const hit = Sites.fromUrl(a.url, settings.sites);
      if (!hit) continue;
      const site = hit.site;
      if (note) note(`Reading tags from ${site.name} #${hit.id}…`);
      const method = fetchMethodFor(site);
      const apiUrl = site.apiUrlTemplate ? site.apiUrlTemplate.replace('{id}', encodeURIComponent(hit.id)) : null;
      try {
        let res = await api.scrape({ url: a.url, script: Sites.extractorFor(site, settings), apiUrl, method: method === 'api' ? 'api' : 'page', timeoutMs: 20000, showOnTimeout: false });
        if (res && res.ok && res.via === 'api' && emptyInfo(site, res.data)) res = await api.scrape({ url: a.url, script: Sites.extractorFor(site, settings), method: 'page', timeoutMs: 20000, showOnTimeout: false });
        if (!res || !res.ok) { if (note) note(`${site.name}: couldn't read it (${(res && res.error) || 'no answer'})`); continue; }
        S.post.altInfo[a.url] = { site: site.name, norm: Sites.normalize(site.id, res.data, settings) };
        got++;
      } catch (err) { if (note) note(`${site.name}: ${err.message}`); }
    }
    if (got) rebuildChips();
    if (note) note(got ? `Added tags from ${got} other upload${got === 1 ? '' : 's'} (dashed chips; drag any to another group)` : '');
    return got;
  }
  function applyChipMoves() {
    const moves = S.post.chipMoves || {};
    for (const [text, to] of Object.entries(moves)) {
      for (const g of Tags.GROUPS) {
        if (g === to) continue;
        const i = (S.chips[g] || []).findIndex((c) => U.norm(c.text) === U.norm(text));
        if (i < 0) continue;
        const [c] = S.chips[g].splice(i, 1);
        S.chips[to] = S.chips[to] || [];
        if (!S.chips[to].some((x) => U.norm(x.text) === U.norm(text))) S.chips[to].push({ ...c, on: true, star: to !== 'tags' && to !== 'activities' && !S.chips[to].some((x) => x.star) });
      }
    }
  }
  // drag a tag onto another group (Ctrl/Alt while dropping copies it instead)
  function moveChip(fromG, i, toG, copy) {
    const src = S.chips[fromG] || [];
    const c = src[i];
    if (!c || fromG === toG) return;
    S.chips[toG] = S.chips[toG] || [];
    const dst = S.chips[toG];
    if (!dst.some((x) => U.norm(x.text) === U.norm(c.text))) dst.push({ text: c.text, on: true, star: toG !== 'tags' && toG !== 'activities' && !dst.some((x) => x.star), manual: c.manual, from: c.from });
    if (!copy) {
      src.splice(i, 1);
      S.post.chipMoves = { ...(S.post.chipMoves || {}), [c.text]: toG };
    }
    refreshAll();
  }

  function renderChips() {
    const host = $('#chipGroups');
    host.innerHTML = '';
    for (const g of Tags.GROUPS) {
      const list = S.chips[g] || [];
      const wrap = el('div', { class: 'chip-group' });
      wrap.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('text/x-chip')) { e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? 'copy' : 'move'; wrap.classList.add('drop'); } });
      wrap.addEventListener('dragleave', (e) => { if (!wrap.contains(e.relatedTarget)) wrap.classList.remove('drop'); });
      wrap.addEventListener('drop', (e) => {
        wrap.classList.remove('drop');
        let d = null;
        try { d = JSON.parse(e.dataTransfer.getData('text/x-chip')); } catch { return; }
        e.preventDefault();
        moveChip(d.g, d.i, g, e.ctrlKey || e.altKey);
      });
      wrap.appendChild(el('div', { class: 'gh' }, GROUP_LABELS[g], el('span', { class: 'muted' }, `${list.filter((c) => c.on).length}/${list.length}`),
        list.length > 6 ? el('button', { class: 'link small', onclick: () => { const all = list.every((c) => c.on); list.forEach((c) => { c.on = !all; }); refreshAll(); } }, 'toggle all') : null));
      const chips = el('div', { class: 'chips' });
      list.forEach((c, i) => {
        const chip = el('span', { class: 'chip' + (c.on ? ' on' : '') + (c.manual ? ' manual' : '') + (c.from ? ' alt' : ''), draggable: 'true',
          title: (c.on ? 'Included (click to exclude)' : 'Excluded (click to include)') + (c.from ? `\nFrom ${c.from}` : '') + '\nDrag it to another group to move it there (hold Ctrl to copy)' });
        chip.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-chip', JSON.stringify({ g, i })); e.dataTransfer.effectAllowed = 'copyMove'; chip.classList.add('dragging'); });
        chip.addEventListener('dragend', () => chip.classList.remove('dragging'));
        chip.appendChild(document.createTextNode(c.text));
        if (g !== 'tags') chip.appendChild(el('button', { class: 'star' + (c.star ? ' on' : ''), title: 'Use in title', onclick: (e) => { e.stopPropagation(); c.star = !c.star; if (c.star) c.on = true; refreshAll(); } }, c.star ? '★' : '☆'));
        if (c.manual) chip.appendChild(el('button', { class: 'x', title: 'Remove', onclick: (e) => { e.stopPropagation(); list.splice(i, 1); refreshAll(); } }, '×'));
        chip.addEventListener('click', () => { c.on = !c.on; if (!c.on) c.star = false; refreshAll(); });
        chips.appendChild(chip);
      });
      const add = el('input', { class: 'chip-add', placeholder: '+ add' });
      add.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !add.value.trim()) return;
        list.push({ text: add.value.trim(), on: true, star: g !== 'tags' && !list.some((x) => x.star), manual: true });
        S.chips[g] = list;
        refreshAll();
        setTimeout(() => { const n = $$('.chip-add')[Tags.GROUPS.indexOf(g)]; if (n) n.focus(); }, 0);
      });
      chips.appendChild(add);
      wrap.appendChild(chips);
      host.appendChild(wrap);
    }
    renderUnknown();
  }

  function renderUnknown() {
    const box = $('#unknownBox');
    if (!S.unknown.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = '';
    box.appendChild(el('div', { class: 'small' }, el('b', {}, 'New tags to translate. '), 'Fill these in once; they are remembered for next time.'));
    S.unknown.forEach((u) => {
      const en = el('input', { value: u.en || '', placeholder: 'English' });
      en.addEventListener('input', () => { u.en = en.value; });
      const role = el('select', {}, ...['series', 'character', 'artist', 'activity', 'tag', 'skip'].map((r) => el('option', { value: r, selected: u.role === r }, r)));
      role.addEventListener('change', () => { u.role = role.value; });
      box.appendChild(el('div', { class: 'u-row' }, el('span', { class: 'mono' }, u.raw), en, role));
    });
    box.appendChild(el('div', { class: 'row' }, el('button', { class: 'btn small', onclick: saveUnknown }, 'Save translations')));
  }

  async function saveUnknown() {
    for (const u of S.unknown) {
      if (u.role !== 'skip' && !u.en.trim()) { U.toast('Add an English name for ' + u.raw + ' (or set it to skip)', 'warn'); return; }
      const es = settings.esTagMap[U.norm(u.en)] || undefined;
      settings.hanimeDict[u.raw] = { en: u.en.trim() || u.raw, role: u.role, ...(es ? { es } : {}) };
    }
    await persistSettings();
    const site = getSite(S.source.siteId);
    if (site && S.source.raw) applyScrape(site, S.source.raw);
    U.toast('Translations saved', 'ok');
    refreshAll();
  }

  // ===========================================================================
  // Titles + context
  // ===========================================================================
  function axisNames() { return F.AXIS_ORDER.filter((a) => S.axes[a]); }

  function titleCtx() {
    const pick = (g, join = ', ') => (Tags.starList(S.chips, g) || Tags.onList(S.chips, g)).join(join);
    const starredActs = Tags.starList(S.chips, 'activities');
    const titleActs = (starredActs || Tags.onList(S.chips, 'activities').slice(0, 2)).join(', ');
    const axes = axisNames();
    return {
      artists: pick('artists'), characters: pick('characters'), series: pick('series'),
      activities: Tags.onList(S.chips, 'activities').join(', '), titleActivities: titleActs,
      // non-Latin titles stay out of the post title (still shown in Details)
      videoTitle: /^[\x20-\x7E\u00C0-\u024F]+$/.test(S.meta.title || '') ? S.meta.title : '', multiAxis: axes.length > 1, axes: axes.map((a) => F.AXIS_LABEL[a]).join(' · '), creator: settings.creator
    };
  }
  const tidyTitle = (s) => String(s || '').replace(/\[\s*\]/g, '').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/^\s*[-|]\s*/, '').replace(/\s*[-|]\s*$/, '').trim();

  function computeTitles() {
    const C = S.collection;
    const ctx = C ? { ...titleCtx(), name: C.name, count: C.items.length, countText: `${C.items.length} script${C.items.length === 1 ? '' : 's'}` } : titleCtx();
    // a batch (many videos): the names only when there are few (all of them won't fit in a title)
    if (C && C.batch) for (const g of ['artists', 'characters', 'series']) if (String(ctx[g] || '').split(', ').length > 2) ctx[g] = '';
    const tt = settings.titleTemplates, dt = AIR.DEFAULTS.titleTemplates;
    // free stroke, paid axes (only the stroke free): [Multi-Axis] becomes [Paid Multi-Axis], so it's clear the
    // extra axes are for patrons. With another axis free too, it stays [Multi-Axis].
    const fa = esFreeAxes();
    const paidMulti = !!fa && fa.every((a) => a === 'stroke') && axisNames().some((a) => a !== 'stroke');
    const pm = (t) => (paidMulti ? t.replace(/\[Multi-Axis\]/i, '[Paid Multi-Axis]') : t);
    const esAuto = pm(tidyTitle(AIR.renderTemplate(C ? tt.collectionEs || dt.collectionEs : tt.eroscripts, ctx)) || (C ? `${C.name || 'My'} Collection` : U.stripExt(U.basename(S.files.video || ''))));
    const ptAuto = pm(tidyTitle(AIR.renderTemplate(C ? tt.collectionPt || dt.collectionPt : tt.patreon, ctx)) || esAuto);
    const es = S.post.titleOverride.es != null ? S.post.titleOverride.es : esAuto;
    // "Same title on both" (on unless you turn it off): Patreon gets the EroScripts title, word for word
    if (settings.sameTitle !== false) return { es, pt: es, esAuto, ptAuto: esAuto, same: true };
    return {
      es,
      pt: S.post.titleOverride.patreon != null ? S.post.titleOverride.patreon : ptAuto,
      esAuto, ptAuto
    };
  }

  // ( and ) are encoded too, so names like "(PLAPS 600)clip.funscript" don't break [text](link)
  function mediaSrc(name) { return 'upload://pending/' + encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29'); }
  function resolveSrc(src) {
    if (!src) return '';
    if (src.startsWith('upload://pending/')) return S.uploads[decodeURIComponent(src.slice('upload://pending/'.length))] || '';
    if (src.startsWith('upload://')) return uploadedLocal[src] || U.esUploadUrl(src);
    return src;
  }

  // Preview layout. featured: the first clip large, the rest in centred rows
  // of up to three below it (balanced, e.g. 4 = 2 + 2, 5 = 3 + 2); a single
  // leftover clip is shown centred at 60% so it isn't as large as the first.
  function previewLayout(previews) {
    const mode = settings.clip.postLayout || 'featured';
    const out = { previews, previewGrid: mode === 'grid', previewMain: null, previewRows: [] };
    if (mode !== 'featured' || !previews.length) return out;
    out.previewMain = previews[0];
    const rest = previews.slice(1);
    const rows = Math.ceil(rest.length / 3);
    let i = 0;
    for (let r = 0; r < rows; r++) {
      const n = Math.floor(rest.length / rows) + (r < rest.length % rows ? 1 : 0);
      const items = rest.slice(i, i + n); i += n;
      out.previewRows.push(items.length === 1 ? { single: true, item: items[0] } : { single: false, items });
    }
    return out;
  }

  // A line under the length when the script doesn't match the video's length
  // (EroScripts' template asks for it).
  function lengthNote() {
    const ends = S.files.funscripts.map((f) => f.end || 0).filter((e) => e > 0);
    if (!ends.length) return '';
    const lo = Math.min(...ends), hi = Math.max(...ends);
    if (ends.length > 1 && hi - lo > Math.max(30, hi * 0.1)) return `The script files run from ${U.fmtTime(lo)} to ${U.fmtTime(hi)}.`;
    const vid = S.videoInfo.duration || 0;
    if (vid && Math.abs(vid - hi) > Math.max(30, vid * 0.1)) return `The script covers ${U.fmtTime(hi)} of the ${U.fmtTime(vid)} video.`;
    return '';
  }

  // "Also on:" links for other uploads of the video, each with its site's logo
  // (used by the Builder and by the Edit tab)
  function altLinksMd(list) {
    const n = {};
    list.forEach((a) => { n[a.site] = (n[a.site] || 0) + 1; });
    const k = {};
    const style = settings.altLinkStyle || 'logo+name';
    return list.map((a) => {
      k[a.site] = (k[a.site] || 0) + 1;
      // labelled versions read "Sankaku Complex - Heart of Hope Juno, Nude"; two plain links to one site are numbered
      const name = altLabelText(a) ? `${mdEsc(a.site)} - ${mdEsc(altLabelText(a))}` : `${mdEsc(a.site)}${n[a.site] > 1 ? ' ' + k[a.site] : ''}`;
      const hit = Sites.fromUrl(a.url, settings.sites);
      const lg = hit && style !== 'name' ? logoOf(hit.siteId) : null;
      if (!lg) return `[${name}](${a.url})`;
      const h = style === 'logo' ? 28 : 20, w = Math.max(8, Math.round(h * (lg.w || 1) / (lg.h || 1)));
      const pic = `![${a.site.replace(/[[\]|]/g, '')}|${w}x${h}](${mediaSrc(logoName(hit.siteId))})`;
      return style === 'logo' ? `[${pic}${altLabelText(a) ? ' ' + mdEsc(altLabelText(a)) : ''}](${a.url})` : `[${pic} ${name}](${a.url})`;
    }).join(style === 'logo' ? ' ' : ' · ');
  }
  // Other uploads as columns, one per site: the site's logo and name on top, its links under it.
  // plain: links read "Open" (or "Link 2" when a site has more than one), for a version whose
  // labels are already in its caption; otherwise a link with labels shows them.
  const altLayout = () => settings.altLinkLayout || 'columns';
  function siteHeadMd(site, siteId, style) {
    const nm = `**${mdEsc(site)}**`;
    const lg = siteId && style !== 'name' ? logoOf(siteId) : null;
    if (!lg) return nm;
    const h = style === 'logo' ? 28 : 20, w = Math.max(8, Math.round(h * (lg.w || 1) / (lg.h || 1)));
    const pic = `![${String(site).replace(/[[\]|]/g, '')}\\|${w}x${h}](${mediaSrc(logoName(siteId))})`;
    return style === 'logo' ? pic : `${pic} ${nm}`;
  }
  function siteColumnsMd(entries, opts = {}) {
    const style = settings.altLinkStyle || 'logo+name';
    const cols = [];
    for (const a of entries || []) {
      if (!a || !a.url) continue;
      const hit = Sites.fromUrl(a.url, settings.sites);
      let host = ''; try { host = new URL(a.url).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
      const site = a.site || (hit && hit.site ? hit.site.name : '') || host || 'Link';
      let c = cols.find((x) => x.site === site);
      if (!c) cols.push(c = { site, siteId: a.siteId || (hit ? hit.siteId : ''), links: [] });
      if (!c.links.some((x) => x.url === a.url)) c.links.push(a);
    }
    if (!cols.length) return '';
    const txt = (t) => mdEsc(t).replace(/\|/g, '\\|');
    const n = Math.max(...cols.map((c) => c.links.length));
    const lines = ['| ' + cols.map((c) => siteHeadMd(c.site, c.siteId, style)).join(' | ') + ' |', '|' + cols.map(() => ':-:').join('|') + '|'];
    for (let r = 0; r < n; r++) {
      lines.push('| ' + cols.map((c) => {
        const a = c.links[r];
        if (!a) return ' ';
        const lab = opts.plain ? '' : altLabelText(a);
        return `[${txt(lab || (c.links.length > 1 ? `Link ${r + 1}` : 'Open'))}](${a.url})`;
      }).join(' | ') + ' |');
    }
    return lines.join('\n');
  }
  // the whole "Also on" piece for the topic: a centered line of links, or columns per site
  // (the table ends with a blank line so the note after it isn't read as a row)
  function altBlockMd(list, layout) {
    if (!list || !list.length) return '';
    if ((layout || altLayout()) === 'inline') return `[center][size=2]Also on: ${altLinksMd(list)}[/size][/center]`;
    return `[center][size=2]Also on:[/size][/center]\n\n${siteColumnsMd(list)}\n`;
  }
  // ---- other versions of the video (another outfit or character) and their labels ----
  // a label without characters no font can show (private-use icons, zero-width marks, control characters)
  const cleanLabel = (t) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\ufffc\ufffd\ue000-\uf8ff]|[\udb80-\udbff][\udc00-\udfff]/g, '').replace(/\s+/g, ' ').trim();
  const altLabelText = (a) => ((a && a.labels) || []).map(cleanLabel).filter(Boolean).join(', ');
  // a character tag as people read it: "juno_(heart_of_hope)" -> "Heart of Hope Juno"
  function prettyName(t) {
    let x = String(t || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(x);
    if (m && m[1]) x = `${m[2]} ${m[1]}`;
    const small = new Set(['of', 'the', 'a', 'an', 'and', 'in', 'on', 'at', 'to', 'for', 'de', 'no']);
    return x.split(' ').map((w, i) => (i && small.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  }
  // the versions that get their own picture in Finding the video: other uploads marked as another
  // version, and the ticked other versions of the post on its own site
  function variantsList() {
    const out = [];
    for (const a of S.post.altSources || []) {
      if (!a.variant) continue;
      const hit = Sites.fromUrl(a.url, settings.sites);
      out.push({ key: 'a:' + altKey(a), site: a.site, siteId: hit ? hit.siteId : '', url: a.url, id: a.id || (hit && hit.id) || '', ref: a });
    }
    const mainSite = (getSite(S.source.siteId) || {}).name || 'Same site';
    for (const it of ((S.versions && S.versions.items) || []).filter((x) => x.include)) out.push({ key: 'v:' + it.id, site: mainSite, siteId: S.source.siteId, url: it.url, id: it.id, ref: it });
    return out;
  }
  // Finding the video when there are pictures of the other versions: a table, this video first,
  // each picture linked to its post with its site and labels under it
  // with columns: every version once (this video first), its picture, its labels, and under it the sites
  // it's on as columns. This video's other uploads go with it; versions with the same labels share one.
  function versionGroups() {
    const main = S.media.sourceThumb;
    const vt = (S.media.variantThumbs || []).filter((v) => v && v.path);
    const key = (l) => (l || []).map((x) => String(x).toLowerCase().trim()).filter(Boolean).sort().join('|');
    const mainSite = getSite(S.source.siteId);
    const groups = [{ main: true, k: key(S.post.mainLabels), labels: S.post.mainLabels || [], thumb: main && main.path ? { ...main, url: S.source.url } : null,
      links: [{ site: mainSite ? mainSite.name : '', siteId: S.source.siteId || '', url: S.source.url }, ...dedupeAlts(S.post.altSources || []).filter((a) => !a.variant)] }];
    for (const x of variantsList()) {
      const k = key(x.ref && x.ref.labels);
      let g = k ? groups.find((y) => y.k === k) : null;
      if (!g) groups.push(g = { k, labels: (x.ref && x.ref.labels) || [], thumb: null, links: [] });
      const t = vt.find((v) => v.key === x.key);
      // the picture: the link you dropped on it (picPick), else the first one with a picture
      if (t && (!g.thumb || (!g.main && x.ref && x.ref.picPick && !g.picked))) { g.thumb = { ...t, url: x.url }; if (x.ref && x.ref.picPick) g.picked = true; }
      g.links.push({ site: x.site, siteId: x.siteId, url: x.url, id: x.id, labels: x.ref && x.ref.labels, key: x.key, hasPic: !!t });
    }
    return groups;
  }
  // Pictures in Finding the video (Columns per site): each version's picture with its links under it.
  // Drag a link onto its own version's picture to use that link's picture; onto another version to move it
  // there (it takes that version's labels); onto this video's picture to make it one of this video's uploads.
  const VP_DRAG = 'application/x-air-alt';
  function dragLink(node, url) {
    node.draggable = true;
    node.addEventListener('dragstart', (e) => { e.dataTransfer.setData(VP_DRAG, url); e.dataTransfer.setData('text/plain', url); e.dataTransfer.effectAllowed = 'move'; document.body.classList.add('vp-dragging'); });
    node.addEventListener('dragend', () => document.body.classList.remove('vp-dragging'));
    return node;
  }
  function versionPicDrop(g, url) {
    const groups = versionGroups();
    const tg = groups.find((y) => (g.main ? y.main : !y.main && y.k === g.k && (g.k || y.links.some((l) => l.url === (g.links[0] || {}).url))));
    if (!tg || !url) return;
    const x = variantsList().find((v) => v.url === url);
    const alt = (S.post.altSources || []).find((a) => a.url === url);
    const from = groups.find((y) => y.links.some((l) => l.url === url));
    const done = (msg) => { renderAltSources(); refreshAll(); U.toast(msg + (S.remake && S.remake.versions ? ' Send it to the Edit tab again to put it in the topic.' : ''), 'ok', 5000); };
    if (from === tg) {
      if (tg.main || !x) { U.toast('This video\'s own picture is the one you made (Edit picture…); its uploads can\'t change it', 'warn', 6000); return; }
      const has = (S.media.variantThumbs || []).some((v) => v && v.path && v.key === x.key);
      if (!has) { U.toast(`${x.site}${x.id ? ' #' + x.id : ''} has no picture yet: Edit picture… makes one (keep it ticked there)`, 'warn', 7000); return; }
      for (const l of tg.links) { const r = variantsList().find((v) => v.url === l.url); if (r && r.ref) delete r.ref.picPick; }
      x.ref.picPick = true;
      done(`${altLabelText({ labels: tg.labels }) || 'That version'} now uses the picture of ${x.site}${x.id ? ' #' + x.id : ''}.`);
      return;
    }
    if (tg.main) {
      if (!alt) { U.toast('Only uploads on other sites can join this video\'s picture', 'warn', 6000); return; }
      alt.variant = false; delete alt.picPick;
      done(`${alt.site}${alt.id ? ' #' + alt.id : ''} is now listed under this video's picture (not another version).`);
      return;
    }
    if (!tg.k) { U.toast('That version has no labels, so other links can\'t share it: give it labels first (edit labels)', 'warn', 7000); return; }
    const ref = x ? x.ref : alt;
    if (!ref) return;
    if (alt && ref === alt) alt.variant = true;
    ref.labels = tg.labels.slice(); delete ref.picPick;
    done(`${(x || alt).site}${(x || alt).id ? ' #' + (x || alt).id : ''} moved to ${altLabelText({ labels: tg.labels })}.`);
  }
  function versionPicsPanel() {
    const groups = versionGroups();
    if (groups.length < 2 || altLayout() !== 'columns') return null;
    const wrap = el('div', { class: 'vp-panel' },
      el('div', { class: 'row small' }, el('b', {}, 'Pictures in Finding the video'),
        el('span', { class: 'muted' }, 'drag a link onto its picture to use that link\'s picture; onto another picture to move it to that version.'),
        S.remake && S.remake.versions ? el('button', { class: 'btn ghost small', title: 'Put the new Finding the video in the Edit tab', onclick: sendVersionsToEdit }, 'Send to the Edit tab') : null));
    const grid = el('div', { class: 'vp-grid' });
    groups.forEach((g, i) => {
      const src = g.thumb ? (S.uploads[g.thumb.name] || (g.thumb.path ? U.mediaUrl(g.thumb.path) : '')) : '';
      const pic = el('div', { class: 'vp-pic', title: g.main ? 'This video\'s picture' : 'Drop one of its links here to use that link\'s picture' },
        src ? el('img', { src, draggable: false }) : el('div', { class: 'vp-none muted small' }, g.main ? 'no picture yet' : 'no picture yet (Edit picture…)'));
      const links = el('div', { class: 'vp-links' });
      g.links.forEach((l, j) => {
        const used = !g.main && g.thumb && g.thumb.url === l.url;
        const isMainSrc = g.main && j === 0;
        const chip = el('span', { class: 'vp-link' + (used ? ' used' : '') + (l.hasPic === false ? ' nopic' : ''), title: isMainSrc ? 'The video you scripted to' : `${l.url}\nDrag onto a picture` + (used ? '\n(its picture is the one used)' : l.hasPic === false ? '\n(no picture made for it)' : '') },
          used ? '★ ' : '', `${l.site || 'Link'}${l.id ? ' #' + l.id : ''}`);
        if (!isMainSrc) dragLink(chip, l.url);
        links.appendChild(chip);
      });
      const card = el('div', { class: 'vp-card' + (g.main ? ' main' : '') }, pic,
        el('div', { class: 'small' }, el('b', {}, altLabelText({ labels: g.labels }) || (g.main ? 'This video' : `Version ${i + 1}`)), g.main ? el('span', { class: 'muted' }, ' (the one I scripted to)') : null), links);
      card.addEventListener('dragover', (e) => { if (![...e.dataTransfer.types].includes(VP_DRAG)) return; e.preventDefault(); e.stopPropagation(); card.classList.add('over'); });
      card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('over'); });
      card.addEventListener('drop', (e) => { const url = e.dataTransfer.getData(VP_DRAG); if (!url) return; e.preventDefault(); e.stopPropagation(); card.classList.remove('over'); document.body.classList.remove('vp-dragging'); versionPicDrop(g, url); });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  }
  function variantColumnsMd() {
    const groups = versionGroups();
    if (groups.length < 2) return '';
    const size = (w, h) => [240, Math.max(1, Math.round((h || 135) * 240 / Math.max(1, w || 240)))];
    const out = groups.map((g, i) => {
      const lab = altLabelText({ labels: g.labels });
      const name = lab ? mdEsc(lab) : g.main ? 'This version' : `Version ${i + 1}`;
      let pic = '';
      if (g.thumb) { const [W, H] = size(g.thumb.w, g.thumb.h); pic = `[![${String(lab || 'Version ' + (i + 1)).replace(/[[\]|]/g, '')}|${W}x${H}](${mediaSrc(g.thumb.name)})](${g.thumb.url})\n`; }
      return `${pic}[size=2]**${name}**${g.main ? ' (the one I scripted to)' : ''}[/size]\n\n${siteColumnsMd(g.links, { plain: true })}\n`;
    });
    return `[center][size=2]This video comes in more than one version (other outfits or characters). Under each picture are the sites that version is on; the first is the one I scripted to.[/size][/center]\n\n${out.join('\n')}`;
  }
  // the version pictures the topic uses (to upload)
  function variantPicUploads() {
    const vt = (S.media.variantThumbs || []).filter((v) => v && v.path);
    if (altLayout() !== 'columns') return vt;
    const used = new Set(versionGroups().map((g) => g.thumb && g.thumb.name).filter(Boolean));
    return vt.filter((v) => used.has(v.name));
  }
  function variantPicsMd() {
    const main = S.media.sourceThumb;
    const vt = (S.media.variantThumbs || []).filter((v) => v && v.path);
    if (!vt.length || !main || !main.path || !S.source.url) return '';
    if (altLayout() === 'columns') return variantColumnsMd();
    const vl = variantsList();
    const size = (w, h) => [240, Math.max(1, Math.round((h || 135) * 240 / Math.max(1, w || 240)))];
    const cell = (name, w, h, alt, url) => { const [W, H] = size(w, h); return `[![${String(alt).replace(/[[\]|]/g, '')}\\|${W}x${H}](${mediaSrc(name)})](${url})`; };
    const site = (getSite(S.source.siteId) || {}).name || 'the site';
    const mainLabel = altLabelText({ labels: S.post.mainLabels });
    const cells = [{ img: cell(main.name, main.w, main.h, site, S.source.url), cap: `[size=2]**${mdEsc(site)}**${mainLabel ? ': ' + mdEsc(mainLabel) : ''} (the one I scripted to)[/size]` }];
    for (const v of vt) {
      const x = vl.find((y) => y.key === v.key);
      if (!x) continue;
      const lab = altLabelText(x.ref);
      cells.push({ img: cell(v.name, v.w, v.h, `${x.site} ${lab}`, x.url), cap: `[size=2]**${mdEsc(x.site)}**${lab ? ': ' + mdEsc(lab) : ''}[/size]` });
    }
    if (cells.length < 2) return '';
    const n = cells.length === 4 ? 2 : Math.min(3, cells.length);
    const row = (list, k) => '| ' + Array.from({ length: n }, (_, i) => (list[i] ? list[i][k] : ' ')).join(' | ') + ' |';
    const lines = [];
    for (let i = 0; i < cells.length; i += n) {
      const r = cells.slice(i, i + n);
      lines.push(row(r, 'img'));
      if (!i) lines.push('|' + Array(n).fill(':--').join('|') + '|');
      lines.push(row(r, 'cap'));
    }
    return `[center][size=2]This video comes in more than one version (other outfits or characters). Click a picture to open that version's post; the first is the one I scripted to.[/size][/center]\n\n${lines.join('\n')}\n`;
  }
  // choose a version's labels: its characters (read from its tags) and the general ones (Nude, Outfit 1…),
  // or add your own (kept for next time)
  // opts: { title, skip, onSkip, main (this video: its labels show under its picture) }
  async function openAltLabels(a, onDone, opts = {}) {
    const old = document.querySelector('.label-editor');
    if (old) old.remove();
    const chosen = new Set(a.labels || []);
    const same = (x, y) => String(x).toLowerCase() === String(y).toLowerCase();
    const preview = el('div', { class: 'le-preview' });
    const upd = () => { preview.textContent = `${opts.main ? 'Under the picture: ' : a.site || 'This video'}${chosen.size ? (opts.main ? '' : ' - ') + [...chosen].join(', ') : opts.main ? '(nothing)' : ''}`; };
    const chip = (label, extra) => {
      const b = el('button', { class: 'le-chip' + (chosen.has(label) ? ' on' : '') + (extra ? ' ' + extra : ''), title: extra === 'once' ? 'Only on this one (not kept in the list)' : '' }, label);
      b.addEventListener('click', () => { if (chosen.has(label)) chosen.delete(label); else chosen.add(label); b.classList.toggle('on', chosen.has(label)); upd(); });
      return b;
    };
    let names = []; // the characters shown (from the tags, this post, and the ones you typed)
    let chars = [], tagsRead = false; // the characters its own tags name (read below)
    const own = Tags.onList(S.chips, 'characters') || [];
    const charsBox = el('div', { class: 'le-chips' });
    function renderChars() {
      names = U.uniq([...chars.map(prettyName), ...own.map(prettyName), ...(S.post.extraChars || [])].map(cleanLabel).filter(Boolean));
      charsBox.innerHTML = '';
      names.forEach((nm) => charsBox.appendChild(chip(nm)));
      if (!tagsRead && a.url) charsBox.appendChild(el('span', { class: 'muted small' }, 'Reading its tags…'));
      else if (!names.length) charsBox.appendChild(el('span', { class: 'muted small' }, 'No character tags found: add one below.'));
      if (chars.length) charsBox.appendChild(el('span', { class: 'muted small' }, ` from its tags: ${chars.slice(0, 6).join(', ')}`));
    }
    const genBox = el('div', { class: 'le-chips' });
    // the saved list, then this one's own labels that aren't in it or the characters (one-time labels)
    const renderGen = () => {
      genBox.innerHTML = '';
      const saved = settings.altLabels || [];
      saved.forEach((l) => genBox.appendChild(chip(l)));
      const once = [...chosen].filter((c) => !saved.some((x) => same(x, c)) && !names.some((x) => same(x, c)));
      if (once.length) { genBox.appendChild(el('span', { class: 'muted small' }, 'only this one:')); once.forEach((l) => genBox.appendChild(chip(l, 'once'))); }
    };
    // a character typed in (when the tags don't name one): kept with this post, so its other versions offer it too
    const charIn = el('input', { placeholder: 'add a character (e.g. Juno)…', style: { flex: '1' } });
    const addChar = () => {
      const v = cleanLabel(charIn.value);
      if (!v) return;
      const nm = names.find((x) => same(x, v)) || v;
      if (!(S.post.extraChars || []).some((x) => same(x, nm))) S.post.extraChars = [...(S.post.extraChars || []), nm];
      chosen.add(nm); charIn.value = '';
      renderChars(); renderGen(); upd();
    };
    charIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') addChar(); });
    const custom = el('input', { placeholder: 'your own label (e.g. Bunny Suit)…', style: { flex: '1' } });
    // keep: put it on the list for good; else only on this one
    const addCustom = async (keep) => {
      const v = cleanLabel(custom.value);
      if (!v) return;
      const saved = (settings.altLabels || []).find((x) => same(x, v));
      if (keep && !saved) { settings.altLabels = [...(settings.altLabels || []), v]; await persistSettings(); }
      chosen.add(saved || v); custom.value = ''; renderGen(); upd();
    };
    custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') addCustom(!e.shiftKey); });
    const close = () => box.remove();
    const done = () => { close(); onDone([...chosen]); };
    const box = el('div', { class: 'label-editor', onclick: (e) => { if (e.target === box) close(); } },
      el('div', { class: 'le-box' },
        el('div', { class: 'row' }, el('b', {}, opts.title || `Labels for ${a.site || 'this video'}${a.id ? ' #' + a.id : ''}`), el('span', { style: { flex: '1' } }),
          a.url ? el('button', { class: 'btn ghost small', onclick: () => api.openExternal(a.url) }, 'Open the post') : null),
        el('p', { class: 'hint' }, opts.main
          ? 'What identifies the video you scripted to: its character(s) and anything else worth saying. It shows under its picture in Finding the video (and in the versions, when there are other versions).'
          : 'Pick what tells this version apart: its character(s) and anything else that differs. The link reads like the line below, and the picture in Finding the video gets the same label.'),
        el('div', { class: 'k small' }, 'Characters'), charsBox,
        el('div', { class: 'row' }, charIn, el('button', { class: 'btn ghost small', title: 'Adds the character here (and to this post\'s other versions)', onclick: addChar }, 'Add character')),
        el('div', { class: 'k small' }, 'Differences'), genBox,
        el('div', { class: 'row' }, custom,
          el('button', { class: 'btn ghost small', title: 'Uses it here and keeps it on the list for next time (Enter)', onclick: () => addCustom(true) }, 'Add to the list'),
          el('button', { class: 'btn ghost small', title: 'Uses it only on this one; it isn\'t kept on the list (Shift+Enter)', onclick: () => addCustom(false) }, 'Just this once')),
        el('div', { class: 'muted small' }, opts.main ? 'Shows as:' : 'Link text:'), preview,
        el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => { close(); if (opts.onSkip) opts.onSkip(); } }, opts.skip ? 'Skip' : 'Cancel'),
          el('button', { class: 'btn ghost', onclick: () => { chosen.clear(); done(); } }, 'No labels'),
          el('button', { class: 'btn primary', onclick: done }, 'Use these'))));
    document.body.appendChild(box);
    for (const c of [...chosen]) if (!cleanLabel(c)) chosen.delete(c);
    renderChars(); renderGen(); upd();
    // its characters: the ones its own tags name (read now if they weren't yet), this post's, and the ones typed in
    const known = a.url && S.post.altInfo && S.post.altInfo[a.url] && S.post.altInfo[a.url].norm;
    if (known) chars = known.characters || [];
    else if (a.url) { const inf = await readSourceInfo(a.url).catch(() => null); chars = (inf && inf.characters) || []; }
    tagsRead = true;
    if (!document.body.contains(box)) return;
    renderChars(); renderGen();
  }
  // labels for every new version without any, one after another (Skip moves on)
  function labelNewVersions(list, then) {
    const todo = list.filter((a) => a.variant && !(a.labels && a.labels.length));
    const next = () => {
      const a = todo.shift();
      if (!a) { if (then) then(); return; }
      openAltLabels(a, (labels) => { a.labels = labels; renderAltSources(); refreshAll(); next(); }, { skip: true, onSkip: next });
    };
    next();
  }
  // the logo files those links show (uploaded with the topic)
  // the links whose site logos the topic can show (the main video's too, for the version columns)
  const altLogoList = () => [...(S.post.altSources || []), ...(S.source.url ? [{ url: S.source.url }] : []), ...((S.versions && S.versions.items) || []).filter((x) => x.include && x.url)];
  function altLogoUploads(list) {
    const out = [];
    for (const a of list || []) { const hit = Sites.fromUrl(a.url, settings.sites); const lg = hit && logoOf(hit.siteId); if (lg && !out.some((x) => x.path === lg.path)) out.push({ placeholder: mediaSrc(logoName(hit.siteId)), path: lg.path }); }
    return out;
  }

  // Length and speed: every funscript with its own length, actions and speeds,
  // its version's note, and its speed line (one group per version)
  function speedRows() {
    const vers = scriptVersions();
    const graphs = S.media.speedGraphs || [];
    const list = speedGraphList();
    const many = vers.length > 1;
    return vers.map((g) => ({
      heading: many ? g.label || 'Standard' : '',
      note: g.note,
      files: g.files.map((f) => {
        const st = F.stats((parsedCache.get(f.path) || {}).actions || []);
        const it = list.find((x) => x.file === f.name);
        const gr = it && graphs.find((x) => x.name === it.name);
        return { axisLabel: g.files.length > 1 ? F.AXIS_LABEL[f.axis] || f.axis : '', name: f.name,
          duration: U.fmtTime(st.durationSec), actions: st.actions, avgSpeed: st.avgSpeed + ' u/s', maxSpeed: st.maxSpeed + ' u/s',
          graph: gr ? { name: String(gr.title || gr.name).replace(/[[\]|]/g, ' ').trim(), src: mediaSrc(gr.name), w: gr.w, h: gr.h } : null };
      })
    }));
  }
  // ---- the download in an EroScripts topic: a button that links to the file, and the file's name in
  // big bold text, centered, so it stands out between the video links and the Patreon line.
  // The button is an animated WebP (like the preview clips): the arrow slowly cycles through colors
  // and waves roll through the right half of the blue. Made once and kept in the app's data folder
  // (buttons\), the same file for every post, so EroScripts gets each one once and reuses it.
  // Its size is the size it shows at, so EroScripts never makes a still, smaller copy of it.
  const DL_BTN = { big: { w: 440, h: 84 }, small: { w: 288, h: 68 }, open: { w: 210, h: 56 } }; // open: a collection video's "click to open"
  const DL_ANIM = { fps: 12, frames: 48 }; // a 4 s loop
  const DL_ARROW = ['#3572EF', '#FF3E9A', '#FFB020', '#22C55E']; // the arrow's colors, in turn
  const dlBtnCache = new Map(); // name -> { dataUrl, path, w, h }
  const dlBtnWrites = new Map(); // name -> making its file (posting waits for these)
  const strHash = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  // t: 0..1 through the loop
  function arrowColor(t) {
    const n = DL_ARROW.length, x = (((t % 1) + 1) % 1) * n, i = Math.floor(x), f = x - i;
    const k = f < 0.55 ? 0 : (1 - Math.cos(((f - 0.55) / 0.45) * Math.PI)) / 2; // rest on each color, then ease to the next
    const A = hexRgb(DL_ARROW[i % n]), B = hexRgb(DL_ARROW[(i + 1) % n]);
    return A.map((v, j) => Math.round(v + (B[j] - v) * k));
  }
  // the button's colors: the beach blues, or a muted violet that goes with them (collections alternate the two)
  const BTN_PAL = {
    blue: { g0: '#3ABEF9', g1: '#3572EF', wave: 'rgba(16,48,160,0.36)', edge: 'rgba(16,40,110,0.55)', shadow: 'rgba(10,30,90,0.45)' },
    violet: { g0: '#9C8DF0', g1: '#6550C4', wave: 'rgba(44,30,128,0.36)', edge: 'rgba(42,28,110,0.55)', shadow: 'rgba(30,18,90,0.45)' }
  };
  function drawDlButton(c, title, sub, t = 0, pal = BTN_PAL.blue) {
    const W = c.width, H = c.height, g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const r = H / 2;
    const pill = (ctx) => { ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(W - r, 0); ctx.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(r, H); ctx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); };
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, pal.g0); grad.addColorStop(1, pal.g1);
    pill(g); g.fillStyle = grad; g.fill();
    // waves rolling through the right half (a whole number of wavelengths per loop, so it loops cleanly)
    const wv = document.createElement('canvas'); wv.width = W; wv.height = H;
    const w = wv.getContext('2d');
    const waves = [
      { y: 0.42, amp: 0.07, len: W / 3, speed: 1, fill: 'rgba(255,255,255,0.26)' },
      { y: 0.58, amp: 0.08, len: W / 4, speed: -1, fill: pal.wave },
      { y: 0.72, amp: 0.06, len: W / 5, speed: 2, fill: 'rgba(255,255,255,0.20)' }
    ];
    for (const v of waves) {
      w.beginPath(); w.moveTo(0, H);
      for (let x = 0; x <= W; x += 2) w.lineTo(x, H * v.y + H * v.amp * Math.sin(2 * Math.PI * (x / v.len - t * v.speed * (W / v.len) / Math.round(W / v.len))));
      w.lineTo(W, H); w.closePath(); w.fillStyle = v.fill; w.fill();
    }
    // only the right half: fade them in from the middle
    w.globalCompositeOperation = 'destination-in';
    const mask = w.createLinearGradient(W * 0.42, 0, W * 0.66, 0);
    mask.addColorStop(0, 'rgba(0,0,0,0)'); mask.addColorStop(1, 'rgba(0,0,0,1)');
    w.fillStyle = mask; w.fillRect(0, 0, W, H);
    g.save(); pill(g); g.clip(); g.drawImage(wv, 0, 0); g.restore();
    // a soft light along the top, and a thin edge so it reads on white and on dark
    const shine = g.createLinearGradient(0, 0, 0, H);
    shine.addColorStop(0, 'rgba(255,255,255,0.28)'); shine.addColorStop(0.5, 'rgba(255,255,255,0.04)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    pill(g); g.fillStyle = shine; g.fill();
    // the arrow in a white circle, cycling through colors, with a glow of the same color. The glow stays
    // inside the button (clipped), so no color shows past its edge
    const [cr0, cg0, cb0] = arrowColor(t);
    const col = `rgb(${cr0},${cg0},${cb0})`;
    const cx = r, cy = r, cr = H * 0.33;
    g.save();
    pill(g); g.clip();
    g.shadowColor = `rgba(${cr0},${cg0},${cb0},0.9)`; g.shadowBlur = H * 0.11; // fades out before the button's edge
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.restore();
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.lineWidth = Math.max(1.5, H * 0.03); g.strokeStyle = col; g.stroke();
    g.strokeStyle = col; g.lineWidth = H * 0.085; g.lineCap = 'round'; g.lineJoin = 'round';
    const bob = Math.sin(t * Math.PI * 2 * 4) * H * 0.025; // a small nudge down, once a second
    g.beginPath(); g.moveTo(cx, cy - cr * 0.52 + bob); g.lineTo(cx, cy + cr * 0.42 + bob); g.stroke();
    g.beginPath(); g.moveTo(cx - cr * 0.42, cy + cr * 0.02 + bob); g.lineTo(cx, cy + cr * 0.46 + bob); g.lineTo(cx + cr * 0.42, cy + cr * 0.02 + bob); g.stroke();
    // the edge last, over everything, the same in every frame
    g.lineCap = 'butt'; g.lineJoin = 'miter';
    g.lineWidth = Math.max(1.5, H * 0.025); g.strokeStyle = pal.edge; pill(g); g.stroke();
    // the words
    const x = H * 0.98, room = W - x - r * 0.75;
    const fit = (txt, px, weight) => { let size = px; do { g.font = `${weight} ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`; if (g.measureText(txt).width <= room) break; size -= 1; } while (size > 8); return size; };
    g.fillStyle = '#ffffff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.shadowColor = pal.shadow; g.shadowBlur = H * 0.05; g.shadowOffsetY = H * 0.015;
    if (sub) {
      const ts = fit(title, Math.round(H * 0.31), 800);
      g.fillText(title, x, H * 0.50);
      fit(sub, Math.round(H * 0.20), 600);
      g.fillStyle = 'rgba(255,255,255,0.94)';
      g.fillText(sub, x, H * 0.50 + ts * 0.22 + H * 0.2);
    } else {
      const ts = fit(title, Math.round(H * 0.34), 800);
      g.fillText(title, x, H / 2 + ts * 0.36);
    }
    g.shadowColor = 'transparent';
  }
  // ---- the paid button: a storm. Dark blue-gray with clouds drifting through, lightning flashing in the
  // background now and then, and a red lock in the white circle, bobbing up and down. Loops every 4 s.
  const STORM_BOLTS = [{ t0: 0.10, x: 0.60, seed: 3 }, { t0: 0.46, x: 0.86, seed: 11 }, { t0: 0.78, x: 0.72, seed: 7 }];
  const seeded = (n) => { let x = n * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; };
  // how bright a bolt is dt after it strikes: a flash, a flicker, a second flash, then it fades
  const boltLevel = (dt) => (dt < 0 ? 0 : dt < 0.021 ? 1 : dt < 0.042 ? 0.25 : dt < 0.063 ? 0.85 : dt < 0.13 ? 0.6 * (1 - (dt - 0.063) / 0.067) : 0);
  function drawStormButton(c, title, sub, t = 0) {
    const W = c.width, H = c.height, g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const r = H / 2;
    const pill = (ctx) => { ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(W - r, 0); ctx.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(r, H); ctx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); };
    g.save(); pill(g); g.clip();
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#34465E'); grad.addColorStop(0.55, '#243246'); grad.addColorStop(1, '#161F2C');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // clouds drifting left to right, one button width per loop (so it loops cleanly)
    const rnd = seeded(5);
    for (let i = 0; i < 7; i++) {
      const x0 = rnd() * W, y = H * (0.15 + rnd() * 0.7), rad = H * (0.45 + rnd() * 0.5), a = 0.10 + rnd() * 0.10;
      for (const off of [0, -W]) {
        const x = ((x0 + t * W) % W) + off;
        const cg = g.createRadialGradient(x, y, 0, x, y, rad);
        cg.addColorStop(0, `rgba(150,170,200,${a})`); cg.addColorStop(1, 'rgba(150,170,200,0)');
        g.fillStyle = cg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    // lightning
    let flash = 0;
    for (const b of STORM_BOLTS) {
      const lv = boltLevel(t - b.t0);
      if (!lv) continue;
      flash = Math.max(flash, lv);
      const R = seeded(b.seed), pts = [];
      let x = W * b.x, y = -H * 0.05;
      while (y < H * 1.05) { pts.push([x, y]); y += H * (0.12 + R() * 0.14); x += (R() - 0.5) * H * 0.45; }
      const branch = pts[Math.floor(pts.length / 2)];
      g.save();
      g.globalAlpha = lv; g.lineCap = 'round'; g.lineJoin = 'round';
      g.shadowColor = 'rgba(170,205,255,1)'; g.shadowBlur = H * 0.25;
      g.strokeStyle = 'rgba(255,255,235,1)'; g.lineWidth = H * 0.045;
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
      if (branch) { g.lineWidth = H * 0.02; g.beginPath(); g.moveTo(branch[0], branch[1]); g.lineTo(branch[0] + H * 0.3 * (R() < 0.5 ? -1 : 1), branch[1] + H * 0.28); g.lineTo(branch[0] + H * 0.38 * (R() < 0.5 ? -1 : 1), branch[1] + H * 0.45); g.stroke(); }
      g.restore();
    }
    // the whole sky lights up a little with each flash
    if (flash) { g.fillStyle = `rgba(190,210,255,${0.3 * flash})`; g.fillRect(0, 0, W, H); }
    // a soft light along the top
    const shine = g.createLinearGradient(0, 0, 0, H);
    shine.addColorStop(0, 'rgba(255,255,255,0.14)'); shine.addColorStop(0.5, 'rgba(255,255,255,0.02)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine; g.fillRect(0, 0, W, H);
    // the red lock in a white circle, bobbing up and down (once a second), with a red glow inside the button
    const cx = r, cy = r, cr = H * 0.33;
    g.shadowColor = 'rgba(229,57,53,0.85)'; g.shadowBlur = H * 0.11;
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.shadowColor = 'transparent';
    g.restore();
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.lineWidth = Math.max(1.5, H * 0.03); g.strokeStyle = '#E53935'; g.stroke();
    const bob = Math.sin(t * Math.PI * 2 * 4) * H * 0.06;
    const bw = cr * 0.95, bh = cr * 0.72, bx = cx - bw / 2, by = cy - bh * 0.18 + bob;
    g.lineWidth = H * 0.06; g.strokeStyle = '#E53935'; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, by, bw * 0.3, Math.PI, 0); g.lineTo(cx + bw * 0.3, by + bh * 0.1); g.moveTo(cx - bw * 0.3, by); g.lineTo(cx - bw * 0.3, by + bh * 0.1); g.stroke();
    const rr = bh * 0.18;
    g.beginPath(); g.moveTo(bx + rr, by); g.lineTo(bx + bw - rr, by); g.quadraticCurveTo(bx + bw, by, bx + bw, by + rr); g.lineTo(bx + bw, by + bh - rr); g.quadraticCurveTo(bx + bw, by + bh, bx + bw - rr, by + bh); g.lineTo(bx + rr, by + bh); g.quadraticCurveTo(bx, by + bh, bx, by + bh - rr); g.lineTo(bx, by + rr); g.quadraticCurveTo(bx, by, bx + rr, by); g.closePath();
    g.fillStyle = '#E53935'; g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, by + bh * 0.42, bh * 0.13, 0, Math.PI * 2); g.fill(); g.fillRect(cx - bh * 0.05, by + bh * 0.42, bh * 0.1, bh * 0.3);
    // the edge
    g.lineCap = 'butt'; g.lineWidth = Math.max(1.5, H * 0.025); g.strokeStyle = 'rgba(0,0,0,0.55)'; pill(g); g.stroke();
    // the words
    const x = H * 0.98, room = W - x - r * 0.75;
    const fit = (txt, px, weight) => { let size = px; do { g.font = `${weight} ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`; if (g.measureText(txt).width <= room) break; size -= 1; } while (size > 8); return size; };
    g.fillStyle = '#ffffff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = H * 0.06; g.shadowOffsetY = H * 0.015;
    if (sub) {
      const ts = fit(title, Math.round(H * 0.31), 800);
      g.fillText(title, x, H * 0.50);
      fit(sub, Math.round(H * 0.20), 600);
      g.fillStyle = 'rgba(225,232,245,0.95)';
      g.fillText(sub, x, H * 0.50 + ts * 0.22 + H * 0.2);
    } else {
      const ts = fit(title, Math.round(H * 0.34), 800);
      g.fillText(title, x, H / 2 + ts * 0.36);
    }
    g.shadowColor = 'transparent';
  }
  // ---- the paid button for a Patreon tier: the tier's badge color and its Patreon picture effect as the
  // background (breeze, ripple, swell, riptide, waterspout, hurricane: calm to stormy, like the tiers), with the
  // same red lock bobbing in the white circle. style 'tier:<effect>:<#color>'. Loops every 4 s.
  const mixHex = (a, b, k, hex) => { const A = hexRgb(a), B = hexRgb(b), v = A.map((x, i) => Math.round(x + (B[i] - x) * k)); return hex ? '#' + v.map((x) => x.toString(16).padStart(2, '0')).join('') : `rgb(${v.join(',')})`; };
  const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${a})`;
  const TIER_FX = {
    // a gentle waver: thin lines drifting
    breeze(g, W, H, t, col) {
      g.lineWidth = H * 0.025; g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const y0 = H * (0.18 + i * 0.16);
        g.strokeStyle = rgba(col, 0.22 + 0.06 * (i % 2));
        g.beginPath();
        for (let x = 0; x <= W; x += 3) { const y = y0 + H * 0.05 * Math.sin(2 * Math.PI * (x / (W / 2) - t + i * 0.2)); x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
    },
    // rings spreading out from a few points
    ripple(g, W, H, t, col) {
      const centers = [[0.58, 0.32, 0], [0.86, 0.7, 0.35], [0.72, 1.02, 0.7], [0.97, 0.15, 0.5]];
      for (const [cx, cy, ph] of centers) {
        for (let k = 0; k < 3; k++) {
          const f = (t + ph + k / 3) % 1, rr = f * H * 1.15;
          g.strokeStyle = rgba(col, 0.7 * (1 - f)); g.lineWidth = H * 0.035 * (1 - f * 0.6);
          g.beginPath(); g.ellipse(W * cx, H * cy, rr * 1.6, rr * 0.8, 0, 0, Math.PI * 2); g.stroke();
        }
      }
    },
    // big, slow waves heaving through
    swell(g, W, H, t, col) {
      const layers = [{ y: 0.38, amp: 0.15, len: W * 0.8, n: 1, a: 0.30 }, { y: 0.58, amp: 0.13, len: W * 0.6, n: -1, a: 0.24 }, { y: 0.78, amp: 0.10, len: W * 0.45, n: 2, a: 0.30 }];
      for (const v of layers) {
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 3) g.lineTo(x, H * v.y + H * v.amp * Math.sin(2 * Math.PI * (x / v.len - t * v.n)));
        g.lineTo(W, H); g.closePath(); g.fillStyle = rgba(col, v.a); g.fill();
      }
    },
    // a strong current: streaks racing one way through a band
    riptide(g, W, H, t, col) {
      const R = seeded(17);
      g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const y = H * (0.12 + R() * 0.8), len = H * (0.5 + R() * 1.1), P = W + len, k = 1 + Math.floor(R() * 3), x0 = R() * P;
        const x = ((x0 + t * P * k) % P) - len;
        const y2 = y + H * 0.04 * Math.sin(2 * Math.PI * (t * k + i / 7));
        const gr = g.createLinearGradient(x, 0, x + len, 0);
        gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, 0.85));
        g.strokeStyle = gr; g.lineWidth = H * (0.025 + R() * 0.035);
        g.beginPath(); g.moveTo(x, y2); g.lineTo(x + len, y2); g.stroke();
      }
    },
    // a funnel spinning as it sways under the cloud
    waterspout(g, W, H, t, col) {
      const R = seeded(23);
      for (let i = 0; i < 6; i++) {
        const x0 = R() * W, rad = H * (0.4 + R() * 0.4);
        for (const off of [0, -W]) {
          const x = ((x0 + t * W) % W) + off, cg = g.createRadialGradient(x, 0, 0, x, 0, rad);
          cg.addColorStop(0, rgba(col, 0.28)); cg.addColorStop(1, rgba(col, 0));
          g.fillStyle = cg; g.fillRect(x - rad, -rad, rad * 2, rad * 2);
        }
      }
      const cx0 = W * (0.76 + 0.08 * Math.sin(2 * Math.PI * t));
      for (let y = 0; y < H; y += 2) {
        const k = y / H, hw = H * (0.34 * (1 - k) + 0.05), cx = cx0 + H * 0.18 * Math.sin(Math.PI * k + 2 * Math.PI * t) * k;
        const band = 0.5 + 0.5 * Math.sin(2 * Math.PI * (k * 3 - t * 6));
        g.fillStyle = rgba(col, 0.24 + 0.4 * band); g.fillRect(cx - hw, y, hw * 2, 2.2);
      }
      const bx = cx0 + H * 0.18 * Math.sin(Math.PI + 2 * Math.PI * t);
      for (let k = 0; k < 3; k++) {
        const f = (t * 2 + k / 3) % 1;
        g.strokeStyle = rgba(col, 0.6 * (1 - f)); g.lineWidth = H * 0.025;
        g.beginPath(); g.ellipse(bx, H * 0.97, H * (0.1 + f * 0.6), H * (0.04 + f * 0.12), 0, 0, Math.PI * 2); g.stroke();
      }
    },
    // spiral bands winding into an eye, turning once a loop, with lightning now and then
    hurricane(g, W, H, t, col) {
      const ex = W * 0.8, ey = H * 0.5;
      g.lineCap = 'round';
      for (let a = 0; a < 3; a++) {
        for (let s0 = 0; s0 < 2; s0++) {
          g.strokeStyle = rgba(col, s0 ? 0.22 : 0.4); g.lineWidth = H * (s0 ? 0.16 : 0.07);
          g.beginPath();
          for (let th = 0; th <= Math.PI * 3.2; th += 0.08) {
            const rr = H * 0.1 * Math.exp(0.32 * th), ang = th + a * (2 * Math.PI / 3) - 2 * Math.PI * t;
            const x = ex + rr * Math.cos(ang) * 1.5, y = ey + rr * Math.sin(ang);
            th ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
      }
      g.fillStyle = 'rgba(8,12,22,0.55)'; g.beginPath(); g.ellipse(ex, ey, H * 0.12, H * 0.09, 0, 0, Math.PI * 2); g.fill();
      let flash = 0;
      for (const b of STORM_BOLTS) {
        const lv = boltLevel(t - b.t0);
        if (!lv) continue;
        flash = Math.max(flash, lv);
        const R = seeded(b.seed), pts = [];
        let x = W * (0.8 + (b.seed % 3) * 0.07), y = -H * 0.05; // on the right, clear of the words
        while (y < H * 1.05) { pts.push([x, y]); y += H * (0.12 + R() * 0.14); x += (R() - 0.5) * H * 0.3; }
        g.save(); g.globalAlpha = lv; g.shadowColor = 'rgba(200,220,255,1)'; g.shadowBlur = H * 0.22;
        g.strokeStyle = 'rgba(255,255,240,1)'; g.lineWidth = H * 0.04;
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke(); g.restore();
      }
      if (flash) { g.fillStyle = `rgba(210,220,255,${0.25 * flash})`; g.fillRect(0, 0, W, H); }
    }
  };
  function drawTierButton(c, title, sub, t, effect, color) {
    const W = c.width, H = c.height, g = c.getContext('2d');
    const col = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#3ABEF9';
    const fx = TIER_FX[effect] || TIER_FX.swell;
    g.clearRect(0, 0, W, H);
    const r = H / 2;
    const pill = (ctx) => { ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(W - r, 0); ctx.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(r, H); ctx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); };
    g.save(); pill(g); g.clip();
    // the tier's color, deep enough for white words (stormier tiers darker)
    const dark = effect === 'hurricane' || effect === 'waterspout' ? 0.72 : 0.6;
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, mixHex(col, '#0B1220', dark - 0.2)); grad.addColorStop(0.55, mixHex(col, '#0B1220', dark)); grad.addColorStop(1, mixHex(col, '#0B1220', dark + 0.14));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // the effect on its own layer, soft behind the words and full on the right
    const fl = document.createElement('canvas'); fl.width = W; fl.height = H;
    const f = fl.getContext('2d');
    fx(f, W, H, t, mixHex(col, '#ffffff', 0.25, true));
    f.globalCompositeOperation = 'destination-in';
    const mask = f.createLinearGradient(W * 0.2, 0, W * 0.72, 0);
    mask.addColorStop(0, 'rgba(0,0,0,0.35)'); mask.addColorStop(1, 'rgba(0,0,0,1)');
    f.fillStyle = mask; f.fillRect(0, 0, W, H);
    g.drawImage(fl, 0, 0);
    const shine = g.createLinearGradient(0, 0, 0, H);
    shine.addColorStop(0, 'rgba(255,255,255,0.16)'); shine.addColorStop(0.5, 'rgba(255,255,255,0.02)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine; g.fillRect(0, 0, W, H);
    // the red lock in a white circle, bobbing (once a second), with a red glow inside the button
    const cx = r, cy = r, cr = H * 0.33;
    g.shadowColor = 'rgba(229,57,53,0.85)'; g.shadowBlur = H * 0.11;
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.shadowColor = 'transparent';
    g.restore();
    g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.lineWidth = Math.max(1.5, H * 0.03); g.strokeStyle = '#E53935'; g.stroke();
    const bob = Math.sin(t * Math.PI * 2 * 4) * H * 0.06;
    const bw = cr * 0.95, bh = cr * 0.72, bx = cx - bw / 2, by = cy - bh * 0.18 + bob;
    g.lineWidth = H * 0.06; g.strokeStyle = '#E53935'; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, by, bw * 0.3, Math.PI, 0); g.lineTo(cx + bw * 0.3, by + bh * 0.1); g.moveTo(cx - bw * 0.3, by); g.lineTo(cx - bw * 0.3, by + bh * 0.1); g.stroke();
    const rr = bh * 0.18;
    g.beginPath(); g.moveTo(bx + rr, by); g.lineTo(bx + bw - rr, by); g.quadraticCurveTo(bx + bw, by, bx + bw, by + rr); g.lineTo(bx + bw, by + bh - rr); g.quadraticCurveTo(bx + bw, by + bh, bx + bw - rr, by + bh); g.lineTo(bx + rr, by + bh); g.quadraticCurveTo(bx, by + bh, bx, by + bh - rr); g.lineTo(bx, by + rr); g.quadraticCurveTo(bx, by, bx + rr, by); g.closePath();
    g.fillStyle = '#E53935'; g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, by + bh * 0.42, bh * 0.13, 0, Math.PI * 2); g.fill(); g.fillRect(cx - bh * 0.05, by + bh * 0.42, bh * 0.1, bh * 0.3);
    // the edge in the tier's color, so it reads on white and on dark
    g.lineCap = 'butt'; g.lineWidth = Math.max(2, H * 0.035); g.strokeStyle = mixHex(col, '#000000', 0.15); pill(g); g.stroke();
    // the words; the tier's name in its color
    const x = H * 0.98, room = W - x - r * 0.75;
    const fit = (txt, px, weight) => { let size = px; do { g.font = `${weight} ${size}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`; if (g.measureText(txt).width <= room) break; size -= 1; } while (size > 8); return size; };
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = H * 0.06; g.shadowOffsetY = H * 0.015;
    g.fillStyle = '#ffffff';
    if (sub) {
      const ts = fit(title, Math.round(H * 0.31), 800);
      g.fillText(title, x, H * 0.50);
      const fs = fit(sub, Math.round(H * 0.20), 700);
      const y = H * 0.50 + ts * 0.22 + H * 0.2;
      const at = sub.indexOf(' · '), head = at > 0 ? sub.slice(0, at) : sub, rest = at > 0 ? sub.slice(at) : '';
      g.font = `700 ${fs}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
      g.fillStyle = mixHex(col, '#ffffff', 0.45); g.fillText(head, x, y);
      if (rest) { g.fillStyle = 'rgba(225,232,245,0.95)'; g.fillText(rest, x + g.measureText(head).width, y); }
    } else {
      const ts = fit(title, Math.round(H * 0.34), 800);
      g.fillText(title, x, H / 2 + ts * 0.36);
    }
    g.shadowColor = 'transparent';
  }
  const drawButtonStyle = (style) => (/^tier:/.test(style || '') ? (c, a, b, t) => drawTierButton(c, a, b, t, style.split(':')[1], style.split(':')[2]) : style === 'storm' ? drawStormButton : style === 'violet' ? (c, a, b, t) => drawDlButton(c, a, b, t, BTN_PAL.violet) : drawDlButton);
  // boxH: the picture is that tall, with the button in its middle (see-through above and below), so next to a
  // picture of that height the button sits halfway down it
  // boxW: that wide, with the button at its right edge (see-through on the left), so the buttons line up at the right
  function buttonDrawer(style, z, boxH, boxW) {
    const fn = drawButtonStyle(style);
    if ((!boxH || boxH <= z.h) && (!boxW || boxW <= z.w)) return fn;
    const inner = document.createElement('canvas');
    inner.width = z.w; inner.height = z.h;
    return (c, title, sub, t) => {
      fn(inner, title, sub, t);
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(inner, c.width - z.w, Math.round((c.height - z.h) / 2));
    };
  }
  let dlBtnRefresh = 0;
  // makes the animated file (or, if ffmpeg can't, a still PNG beside it)
  async function makeDlButton(name, title, sub, size, style, boxH, boxW) {
    const b = dlBtnCache.get(name), z = DL_BTN[size] || DL_BTN.big;
    if (!b.path) return;
    try {
      if (!(await api.exists(b.path))) {
        const c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
        const draw = buttonDrawer(style, z, boxH, boxW);
        const id = await api.encodeBegin();
        for (let f = 0; f < DL_ANIM.frames; f++) {
          draw(c, title, sub, f / DL_ANIM.frames);
          await api.encodeFrame(id, f + 1, await U.canvasToBuffer(c, 'image/png'), 'png');
        }
        const res = await api.encodeFinish(id, { fps: DL_ANIM.fps, format: 'webp', outPath: b.path, quality: 80, webpAnim: true, ffmpeg: settings.ffmpegPath });
        if (!res || !res.ok) throw new Error((res && res.error) || 'ffmpeg failed');
      }
      // the preview shows the moving one now
      if (S && S.uploads) S.uploads[name] = U.mediaUrl(b.path);
      b.live = U.mediaUrl(b.path);
    } catch (err) {
      const png = b.path.replace(/\.webp$/, '.png');
      const bin = atob(b.dataUrl.split(',')[1]);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      await api.writeBinary(png, buf.buffer).catch(() => null);
      b.path = png;
    }
    clearTimeout(dlBtnRefresh);
    dlBtnRefresh = setTimeout(() => { try { refreshAll(); } catch { /* not ready */ } }, 200);
  }
  // -> { name, path, src, w, h }
  // style: '' (the free download, blue waves), 'violet' (the same in violet) or 'storm' (paid).
  // boxH: make the picture that tall with the button in the middle (collections: as tall as the video's picture)
  function dlButton(title, sub, size, style = '', boxH = 0, boxW = 0) {
    const z = DL_BTN[size] || DL_BTN.big;
    const H = boxH && boxH > z.h ? Math.round(boxH) : z.h;
    const Wd = boxW && boxW > z.w ? Math.round(boxW) : z.w;
    const name = `dl-btn-${strHash(`${size}|${title}|${sub}|anim6${style ? '|' + style + '1' : ''}${H !== z.h ? '|h' + H : ''}${Wd !== z.w ? '|w' + Wd : ''}`)}.webp`;
    let b = dlBtnCache.get(name);
    if (!b) {
      const c = document.createElement('canvas');
      c.width = Wd; c.height = H;
      buttonDrawer(style, z, H, Wd)(c, title, sub || '', style === 'storm' || /^tier:hurricane/.test(style) ? 0.105 : 0.3); // the still (preview) shows a flash
      b = { dataUrl: c.toDataURL('image/png'), path: appInfo.userData ? U.join(appInfo.userData, 'buttons', name) : '', w: Wd, h: H };
      dlBtnCache.set(name, b);
      dlBtnWrites.set(name, makeDlButton(name, title, sub || '', size, style, H, Wd).catch(() => null));
    }
    if (S && S.uploads) S.uploads[name] = b.live || b.dataUrl;
    return { name, path: b.path, src: mediaSrc(name), w: b.w, h: b.h };
  }
  const dlButtonsReady = () => Promise.all([...dlBtnWrites.values()]);
  // a collection video's "click to open" button: i = the video's place (every other one violet), cover = its
  // picture's size { w, h }: the button is as tall (halfway down it) and ends at Settings › btnEdge from the left
  function collectionOpenBtn(i, paid, cover) {
    const z = DL_BTN.open;
    const edge = Number((settings.collection || {}).btnEdge) || 660;
    // at most a post's width (690): a wider picture gets a still, smaller copy on EroScripts
    const boxW = cover && cover.w ? Math.min(690, Math.max(z.w, edge - cover.w - 4)) : 0;
    const b = dlButton('CLICK TO OPEN', paid ? 'previews and details inside' : 'the funscript is inside', 'open', i % 2 ? 'violet' : '', cover ? cover.h : 0, boxW);
    return { name: b.name, path: b.path, src: b.src, w: b.w, h: b.h, alt: paid ? 'Click to open: previews and details inside' : 'Click to open: the funscript is inside' };
  }
  // the Edit tab: puts the button in every video section header of a posted collection (or redoes it).
  // -> { raw, n, buttons: [{ name, path }] } or null when it has no video sections
  function addCollectionOpenBtns(raw, paid) {
    raw = String(raw || '');
    let i = 0;
    const buttons = [];
    const out = raw.replace(/<summary>([\s\S]*?)<\/summary>/g, (m, inner) => {
      const clean = inner.replace(/\s*<img\b[^>]*\balt="Click to open[^"]*"[^>]*>/gi, '');
      const cov = /<img\b[^>]*>/i.exec(clean);
      const num = (re) => { const x = cov && re.exec(cov[0]); return x ? Number(x[1]) : 0; };
      const cover = cov ? { w: num(/\bwidth="(\d+)"/i), h: num(/\bheight="(\d+)"/i) } : null;
      const b = collectionOpenBtn(i++, paid, cover && cover.w ? cover : null);
      if (!buttons.some((x) => x.name === b.name)) buttons.push({ name: b.name, path: b.path });
      return `<summary>${clean} <img src="${b.src}" alt="${b.alt}" width="${b.w}" height="${b.h}"></summary>`;
    });
    return i ? { raw: out, n: i, buttons } : null;
  }
  // how many of a collection's video sections have no "click to open" button
  const collectionMissingBtns = (raw) => [...String(raw || '').matchAll(/<summary>([\s\S]*?)<\/summary>/g)].filter((m) => !/alt="Click to open/i.test(m[1])).length;
  // the button files a text uses: [{ name, path }]
  const dlButtonsIn = (md) => U.uniq([...String(md || '').matchAll(/upload:\/\/pending\/(dl-btn-[a-z0-9]+\.(?:webp|png))/g)].map((x) => x[1])).map((n) => ({ name: n, path: (dlBtnCache.get(n) || {}).path || '' }));
  const dlButtonUploads = () => [...dlBtnCache.entries()].filter(([, b]) => b.path).map(([n, b]) => ({ placeholder: mediaSrc(n), path: b.path }));
  // paid: the storm button. With MegaNavy it opens the download page (until the page exists, while posting,
  // the Patreon link; the topic gets the page's link with the Patreon link at the end), and the Patreon post is
  // a small line under it. Without MegaNavy the button opens the Patreon post.
  // the post's Patreon tier, for its button: { name, effect, color } (the color is its badge's in the Patreon step)
  function tierLook(t) {
    if (!t || t.free) return null;
    const i = tierList().indexOf(t);
    return { name: t.name, effect: t.effect || 'swell', color: TIER_COLORS[(i < 0 ? 0 : i) % TIER_COLORS.length] };
  }
  function postTierLook() {
    if (S.post.mode !== 'paid') return null;
    const t = currentTier();
    return tierLook(t && !t.free ? t : tierList().find((x) => !x.free && x.name === S.post.tierName));
  }
  // the paid button: the post's tier look (or the storm when it has no tier), to the download site or Patreon
  // where: 'ps' (Paidscripts.fun), true (a MegaNavy download page) or false (the Patreon post)
  function paidButtonMd(look, where, many, href) {
    const it = many ? 'THEM' : 'IT';
    const title = where === 'ps' ? `GET ${it} ON PAIDSCRIPTS` : where ? `GET ${it} ON THE DOWNLOAD PAGE` : `GET ${it} ON PATREON`;
    const who = look ? `${look.name} tier & up` : 'patrons only';
    const b = dlButton(title, where ? `${who} · sign in with Patreon` : who, 'big', look ? `tier:${look.effect}:${look.color}` : 'storm');
    const alt = `${where === 'ps' ? 'Get it on Paidscripts.fun' : where ? 'Get it on the download page' : 'Get it on Patreon'}${look ? `: ${look.name} tier and up` : ''}`.replace(/[[\]|]/g, '');
    return `[![${alt}|${b.w}x${b.h}](${b.src})](${href})`;
  }
  function paidGetMdFor(ptUrl, opts = {}) {
    const ps = !mnOn() && psOnPage() && !S.collection;
    const onPage = mnOn() || ps;
    const href = mnOn() ? S.post.gateUrl || (liveBuild ? ptUrl : PENDING.gate) : ps ? psLinkOr(liveBuild ? ptUrl : PENDING.ps) : ptUrl;
    const img = paidButtonMd(postTierLook(), ps ? 'ps' : onPage, !!opts.many, href);
    return onPage && ptUrl ? `${img}\n[size=3]Or get ${opts.many ? 'them' : 'it'} from the [Patreon post](${ptUrl})[/size]` : img;
  }
  // the Edit tab: a posted paid topic's button, made in its tier's look (the tier from its "Included in the
  // <tier> tier" line). -> { raw, tier, buttons } or null (no paid button, unknown tier, or it has it already)
  const PAID_BTN_RE = /\[!\[(Get it on (AIRscripts|Patreon|Paidscripts\.fun|the download page))([^|\]]*)\|\d+x\d+\]\([^)\s]+\)\]\((https?:\/\/[^)\s]+|upload:\/\/[^)\s]+)\)/;
  function paidTierOf(raw) {
    const m = /Included in the (.+?) tier\b/.exec(String(raw || ''));
    const name = m ? m[1].replace(/\*+/g, '').trim().toLowerCase() : '';
    return name ? tierList().find((x) => !x.free && String(x.name).toLowerCase() === name) || null : null;
  }
  function tierButtonFix(raw) {
    raw = String(raw || '');
    const m = PAID_BTN_RE.exec(raw);
    const look = m ? tierLook(paidTierOf(raw)) : null;
    if (!m || !look) return null;
    const md = paidButtonMd(look, m[2] === 'Paidscripts.fun' ? 'ps' : m[2] === 'AIRscripts' || m[2] === 'the download page', /<summary>/.test(raw) || /GET THEM/.test(raw), m[4]);
    const alt = /^\[!\[([^|]*)\|/.exec(md)[1];
    let out = raw, mds = [];
    if (`${m[1]}${m[3]}` !== alt) { out = out.replace(m[0], md); mds.push(md); }
    // a paid collection's Download all (.zip) button: the same tier look (its picture is swapped, the link stays)
    const z = /\[center\]\[!\[Download all (\d*) ?funscripts? \(\.zip\)([^|\]]*)\|\d+x\d+\]\([^)\s]+\)\]\((https?:\/\/[^)\s]+\/zip)\)\n\[size=2\]\[[^\]]*\]\([^)\s]+\)\[\/size\]\[\/center\]/.exec(out);
    if (z && z[2] !== ` · ${String(look.name).replace(/[[\]|]/g, '')} tier`) {
      const zmd = zipMdFor(z[3].replace(/\/zip$/, ''), true, Number(z[1]) || 0, look);
      out = out.replace(z[0], zmd); mds.push(zmd);
    }
    if (!mds.length) return null;
    return { raw: out, tier: look.name, buttons: mds.flatMap((x) => dlButtonsIn(x)) };
  }
  // "Download Funscript" or "Download Funscripts", by how many files can be downloaded
  const dlHeading = (groups) => ((groups || []).flatMap((g) => g.files || []).filter((f) => !f.locked && f.src).length > 1 ? 'Download Funscripts' : 'Download Funscript');
  // the link text (brackets would end the link early)
  const dlText = (t) => String(t || '').replace(/: free, quick download(?: on AIRscripts)? \(no sign-in\)$/, '').replace(/\[/g, '(').replace(/\]/g, ')').replace(/\|/g, ' ');
  // groups: [{ label, note, files: [{ name, src, axis, locked, lockText }] }]; opts: { page (the files open the the download site
  // page), small (collections: smaller buttons) }
  function downloadMdFor(groups, opts = {}) {
    const all = (groups || []).flatMap((g) => g.files || []);
    const open = all.filter((f) => !f.locked && f.src);
    const img = (b, alt, href) => `[![${dlText(alt)}|${b.w}x${b.h}](${b.src})](${href})`;
    const locked = (f) => `[size=2]:lock: ${dlText(f.file || f.name)} (${f.lockText || 'paid'})[/size]`;
    const out = [];
    if (opts.page && open.length) {
      // every file opens the same download page: one button, the file names under it
      const b = dlButton('FREE DOWNLOAD', 'no sign-in, one click', opts.small ? 'small' : 'big');
      const lines = [img(b, 'Free download', open[0].src)];
      for (const g of groups) {
        const fs = (g.files || []).filter((f) => !f.locked && f.src);
        if (!fs.length) continue;
        lines.push(`[size=3]${g.label && groups.length > 1 ? `**${dlText(g.label)}:** ` : ''}${fs.map((f) => `[${dlText(f.file || f.name)}](${f.src})`).join(' · ')}[/size]`);
        if (g.note) lines.push(`[size=2]${g.note}[/size]`);
      }
      all.filter((f) => f.locked).forEach((f) => lines.push(locked(f)));
      out.push('[center]' + lines.join('\n') + '[/center]');
      return out.join('\n');
    }
    // Attached files: EroScripts turns every link to an attached .funscript into its own download card (name,
    // heatmap, speeds), and drops anything inside the link, so a button linking the file never showed (0.43).
    // The button is a picture on its own above the cards, pointing at them; each file link is on its own line.
    if (!open.length) return all.filter((f) => f.locked).map(locked).join('\n');
    const many = open.length > 1;
    const b = opts.small ? dlButton('DOWNLOAD', many ? 'click a file below' : 'click the file below', 'small')
      : dlButton(many ? 'DOWNLOAD THE FUNSCRIPTS' : 'DOWNLOAD THE FUNSCRIPT', many ? 'free · click a file below' : 'free · click the file below', 'big');
    out.push(`[center]![${many ? 'Download the funscripts' : 'Download the funscript'}|${b.w}x${b.h}](${b.src})[/center]`);
    for (const g of groups || []) {
      const fs = (g.files || []).filter((f) => !f.locked && f.src);
      const lines = [];
      if (g.label) lines.push(`**${dlText(g.label)}**`);
      if (g.note) lines.push(`[size=2]${g.note}[/size]`);
      for (const f of fs) lines.push(`[${dlText(f.file || f.name)}](${f.src})`);
      (g.files || []).filter((f) => f.locked).forEach((f) => lines.push(locked(f)));
      if (lines.length) out.push(lines.join('\n'));
    }
    return out.join('\n\n');
  }
  // A topic's download section, either layout: the older "Script files" (one link per line) or the newer
  // "Download Funscript(s)" (centered buttons, then the names). -> { at, color, title, start, end, groups, page } or null.
  // page: some file links the download page (or the library) instead of an attached file.
  function readDownloadSection(raw) {
    raw = String(raw || '');
    const head = /^### \[color=(#[0-9a-fA-F]{3,8})\](Script files|Download Funscripts?|Download)\[\/color\][ \t]*$/m.exec(raw);
    if (!head) return null;
    const start = head.index + head[0].length + 1;
    const lines = raw.slice(start).split('\n');
    const groups = [];
    let g = null, used = 0, page = false;
    const cur = () => (g || (g = { label: '', note: '', files: [] }, groups.push(g), g));
    const strip = (t) => t.replace(/\[\/?center\]/g, '').trim().replace(/^\[size=\d\]/, '').replace(/\[\/size\]$/, '').trim();
    const BTN = /^(\[!\[[^\]]*\]\([^)\s]*\)\]\([^)\s]*\)\s*)+$/; // 0.43: buttons linking the file (EroScripts hid them)
    const PIC = /^!\[[^\]]*\]\(upload:\/\/[^)\s]*\)$/; // 0.44.1: the button on its own
    let linkedBtn = false;
    const FILE = /\[([^\]\n]*?\.funscript)(?:\|attachment|: free, quick download on AIRscripts \(no sign-in\))?\]\((\S+?)\)/gi;
    for (const ln of lines) {
      const t0 = ln.trim();
      if (!t0) { used++; continue; }
      if (/^#{1,6}\s/.test(t0) || /Also posted on Patreon/.test(t0)) break;
      const small = /^(\[center\])?\[size=2\]/.test(t0);
      const t = strip(t0);
      let m;
      if (!t || PIC.test(t)) { used++; continue; }
      if (BTN.test(t)) { linkedBtn = true; used++; continue; }
      if ((m = /^:lock: (.+?) \(([^)]*)\)$/.exec(t))) { cur().files.push({ file: m[1], name: m[1], locked: true, lockText: m[2] }); used++; continue; }
      if ((m = /^\*\*([^*[\]\n]+)\*\*$/.exec(t))) { g = { label: m[1], note: '', files: [] }; groups.push(g); used++; continue; }
      const found = [...t.matchAll(FILE)];
      if (found.length) {
        const lab = /^\*\*([^*\n]+):\*\* /.exec(t);
        if (lab) { g = { label: lab[1], note: '', files: [] }; groups.push(g); }
        for (const f of found) {
          const file = dlText(f[1]);
          if (!/^upload:\/\//.test(f[2])) page = true;
          cur().files.push({ file, name: file, src: f[2], axis: AIR.Funscript.AXIS_LABEL[AIR.Funscript.axisFromName(file)] || '' });
        }
        used++; continue;
      }
      if (small && g && !g.files.length && !g.note) { g.note = t; used++; continue; }
      break;
    }
    // trailing blank lines stay with what comes next
    while (used > 0 && !lines[used - 1].trim()) used--;
    const gs = groups.filter((x) => x.files.length);
    if (!gs.some((x) => x.files.some((f) => !f.locked))) return null;
    return { at: head.index, color: head[1], title: head[2], start, end: start + lines.slice(0, used).join('\n').length, groups: gs, page, linkedBtn };
  }
  // puts a section back in the new layout (Patreon line small too)
  function writeDownloadSection(raw, r, groups) {
    const md = downloadMdFor(groups, {});
    let out = raw.slice(0, r.at) + `### [color=${r.color}]${dlHeading(groups)}[/color]\n` + md + raw.slice(r.end);
    out = out.replace(/^Also posted on Patreon: (\[[^\n]*\]\([^)\s]+\))[ \t]*$/m, '[size=2]Also posted on Patreon: $1[/size]');
    return { raw: out, md };
  }
  // the Edit tab: an older topic's "Script files" list (all attached) in the new layout. -> { raw, files, buttons } or null
  function upgradeDownloadSection(raw) {
    raw = String(raw || '');
    const r = readDownloadSection(raw);
    if (!r || r.page || !(r.title === 'Script files' || r.linkedBtn)) return null;
    const w = writeDownloadSection(raw, r, r.groups);
    return { raw: w.raw, files: r.groups.flatMap((x) => x.files).filter((f) => !f.locked).length, buttons: dlButtonsIn(w.md), hidden: !!r.linkedBtn };
  }
  // the names of the files a topic links the download page for instead of attaching them
  function pageLinkedFiles(raw) {
    const r = readDownloadSection(raw);
    return r && r.page ? U.uniq(r.groups.flatMap((x) => x.files).filter((f) => !f.locked && !/^upload:\/\//.test(f.src)).map((f) => f.file)) : [];
  }
  // the Edit tab: attaches those files (new layout). paths: { lowercase file name: local path }.
  // -> { raw, uploads: [{ name, path }], buttons, missing: [names] } or null
  function attachDownloadSection(raw, paths) {
    raw = String(raw || '');
    const r = readDownloadSection(raw);
    if (!r || !r.page) return null;
    const uploads = [], missing = [];
    const groups = r.groups.map((x) => ({ ...x, files: x.files.map((f) => {
      if (f.locked || /^upload:\/\//.test(f.src)) return f;
      const p = paths[String(f.file).toLowerCase()];
      if (!p) { missing.push(f.file); return f; }
      const name = U.basename(p);
      if (!uploads.some((u) => u.name === name)) uploads.push({ name, path: p });
      return { ...f, src: mediaSrc(name) };
    }) }));
    if (missing.length) return { missing: U.uniq(missing) };
    const w = writeDownloadSection(raw, r, groups);
    return { raw: w.raw, uploads, buttons: dlButtonsIn(w.md), missing: [] };
  }
  // the funscripts a posted topic was made from (its post folder's draft), for the Edit tab
  async function funscriptsForTopic(topicId, record) {
    const found = await findPostDraft(topicId, record).catch(() => null);
    const list = (found && found.draft && found.draft.files && found.draft.files.funscripts) || [];
    const out = [];
    for (const p of list) if (p && (await api.exists(p))) out.push(p);
    return out;
  }

  function buildContext(titles, tagInfo) {
    const on = (g) => Tags.onList(S.chips, g);
    const site = getSite(S.source.siteId);
    const axes = axisNames();
    const st = S.stats || { actions: 0, avgSpeed: 0, maxSpeed: 0 };
    const labels = settings.deviceLabels || {};
    const devices = (tagInfo.final || []).filter((t) => AIR.ES_REQUIRED_GROUPS.Devices.includes(t) || COMMON_DEVICES.includes(t)).map((t) => labels[t] || t);
    const paid = S.post.mode === 'paid';
    const m = S.media;
    return {
      title: titles.es, patreonTitle: titles.pt, patreonTitleMd: mdEsc(titles.pt), mode: S.post.mode, paid, free: !paid,
      artists: on('artists').join(', '), characters: on('characters').join(', '), series: on('series').join(', '), activities: on('activities').join(', '),
      videoTitle: S.meta.title, release: S.meta.release, originalArtistUrl: S.meta.originalArtistUrl,
      hasVideoInfo: !!(S.meta.title || S.meta.release || on('artists').length || on('characters').length || on('series').length || on('activities').length),
      sourceSite: site ? site.name : 'Source', sourceUrl: S.source.url, sourceId: S.source.id,
      sourcePattern: site && S.source.id && U.stripExt((S.files.funscripts.find((f) => f.primary) || S.files.funscripts[0] || {}).name || '').includes(String(S.source.id)) ? site.urlTemplate.replace('{id}', S.source.id).replace(/^https?:\/\//, '') : '',
      scriptFile: (S.files.funscripts.find((f) => f.primary) || S.files.funscripts[0] || {}).name || '',
      duration: U.fmtTime(S.durationSec), actions: st.actions, avgSpeed: st.avgSpeed + ' u/s', maxSpeed: st.maxSpeed + ' u/s',
      axes: axes.map((a) => F.AXIS_LABEL[a]).join(' · '), multiAxis: axes.length > 1,
      devices: devices.join(', '), notes: S.post.notes.trim(), creator: settings.creator, tool: settings.tool,
      ...previewLayout(postPreviews().map((p, i) => ({ name: (p.rendered ? U.stripExt(p.name) : `preview ${i + 1} (not rendered yet)`) + (p.set ? ` (${p.set.replace(/[|\[\]]/g, ' ')})` : ''), src: mediaSrc(p.name), w: p.w, h: p.h }))),
      // with columns and version pictures, the other uploads are under the pictures instead
      mainLabelText: mdEsc(altLabelText({ labels: S.post.mainLabels })),
      altSourcesMd: altLayout() === 'columns' && variantPicsMd() ? '' : altBlockMd(dedupeAlts(S.post.altSources || [])),
      esRecs: (S.post.esRecs || []).map((r) => ({ url: r.url, title: r.title })),
      sourceThumb: S.source.url && m.sourceThumb ? { src: mediaSrc(m.sourceThumb.name), w: m.sourceThumb.w, h: m.sourceThumb.h } : null,
      lengthNote: lengthNote(),
      timelapse: timelapseVar(),
      speedRows: speedRows(),
      // pictures of the other versions (outfits / characters) take the place of the plain version frames
      variantPicsMd: variantPicsMd(),
      versionFrames: variantPicsMd() ? [] : versionFrames(), versionCount: versionFrames().length,
      thumb: m.thumb ? { name: 'thumbnail', src: mediaSrc(m.thumb.name), w: m.thumb.w, h: m.thumb.h } : null,
      speedGraphs: (m.speedGraphs || []).map((g) => ({ name: String(g.title || g.name).replace(/[[\]|]/g, ' ').trim(), src: mediaSrc(g.name), w: g.w, h: g.h })),
      patreonImage: S.patreon.mediaType !== 'none' && m.patreonImage ? { name: U.stripExt(m.patreonImage.name), src: mediaSrc(m.patreonImage.name) } : null,
      // free stroke, paid axes: a paid file never gets a download link in the topic (and isn't uploaded)
      scripts: S.files.funscripts.filter((f) => !fileLocked(f)).map((f) => ({ name: dlName(f.name), src: dlSrc(mediaSrc(f.name)) })),
      scriptGroups: scriptVersions().map((g) => ({ label: g.label, note: g.note, speed: g.speed.label, files: g.files.map((f) => (fileLocked(f)
        ? { name: f.name, src: '', axis: F.AXIS_LABEL[f.axis], locked: true, lockTier: (tierById(fileTierId(f)) || { name: fileTierId(f) }).name, lockText: lockText(tierById(fileTierId(f)) || { name: fileTierId(f) }) }
        : { name: dlName(f.name), file: f.name, src: dlSrc(mediaSrc(f.name)), axis: F.AXIS_LABEL[f.axis] })) })),
      // the download block (free): the buttons and the file names, big and centered, under "Download Funscript(s)"
      ...(() => {
        const groups = scriptVersions().map((g) => ({ label: g.label, note: g.note, files: g.files.map((f) => (fileLocked(f)
          ? { name: f.name, file: f.name, src: '', locked: true, lockText: lockText(tierById(fileTierId(f)) || { name: fileTierId(f) }) }
          : { name: f.name, file: f.name, src: dlSrc(mediaSrc(f.name)), axis: F.AXIS_LABEL[f.axis] })) }));
        return { downloadMd: paid ? '' : downloadMdFor(groups, { page: esLinksPage() }), downloadHeading: dlHeading(groups) };
      })(),
      split: splitOn(), splitMd: splitMd(false), splitPtMd: splitMd(true),
      versionNotes: scriptVersions().filter((g) => g.note).map((g) => ({ label: g.label, note: g.note })),
      versionsText: scriptVersions().length > 1 ? scriptVersions().map((g) => g.label).join(' · ') : '',
      // live posting never sends a placeholder: until the Patreon post exists a
      // paid topic links to the Patreon page, and a free one leaves the line out
      patreonPostUrl: S.post.patreonPostUrl || (liveBuild ? (paid ? settings.patreonHomeUrl || '' : '') : PENDING.patreon),
      paidGetMd: paid ? paidGetMdFor(S.post.patreonPostUrl || (liveBuild ? settings.patreonHomeUrl || '' : PENDING.patreon), { many: !!S.collection }) : '',
      esTopicUrl: S.post.esTopicUrl || PENDING.es,
      // With MegaNavy on, a paid post only ever links its download page (made while posting,
      // so until then it's a placeholder); the raw MEGA link is never used.
      // Paidscripts Posts: without MegaNavy, a paid post's download is its Paidscripts.fun page (each patron gets their own marked copy there)
      megaUrl: paidOnPage() ? S.post.gateUrl || PENDING.gate : psOnPage() ? psLinkOr(PENDING.ps) : S.post.megaUrl || PENDING.mega,
      downloadLabel: paidOnPage() ? 'Download page (sign in with Patreon)' : psOnPage() ? 'Download on Paidscripts.fun (sign in with Patreon)' : 'Funscript files (Mega)',
      gateUrl: paidOnPage() ? S.post.gateUrl || PENDING.gate : psOnPage() ? psLinkOr(PENDING.ps) : '', // for templates that use {{#if gateUrl}}
      tierName: S.post.tierName, price: S.post.price, patreonHomeUrl: settings.patreonHomeUrl,
      tidesIcon: mediaSrc(TIDES_ICON),
      ...(() => {
        const L = settings.library || {}, pic = libraryPic(false);
        const url = L.on && L.url ? L.url : '';
        // the large picture at 480 wide, a square (or near square) one at 256
        const lw = pic && pic.w / pic.h < 1.3 ? 256 : 480;
        return { library: pic ? { src: mediaSrc(pic.name), w: lw, h: Math.round(lw * pic.h / pic.w) } : null,
          libraryUrl: url, libraryHost: url.replace(/^https?:\/\//, '').replace(/\/$/, ''), libraryName: String(L.name || '').trim() || 'My script library' };
      })(),
      freeGateUrl: !paid && S.post.gateUrl ? S.post.gateUrl : !paid && /^https:\/\//.test(S.post.psUrl || '') ? S.post.psUrl : '',
      commissions: !!(settings.commissions && settings.commissions.on && settings.commissions.url), discord: (settings.commissions && settings.commissions.discord) || '',
      commissionsText: String((settings.commissions && settings.commissions.text) || '').trim() || 'I take script commissions. Details, pricing and whether I\'m open:',
      commissionsIcon: commissionsIcon(),
      // Locked (.funlock) paid post: the "Locked script" row and {{lockedMd}} (a template's ready-made version)
      locked: postLocked(), lockedDays: lockDays(), funlockIcon: { src: mediaSrc(FUNLOCK_ICON), w: 28, h: 34 },
      lockedMd: postLocked() ? lockedMdText() : '',
      discordAvatar: mediaSrc(DISCORD_AVATAR),
      // the commissions page (Settings › Commissions) and the small AIR icon in front of the line
      airIcon: mediaSrc(AIR_ICON),
      commissionsUrl: (settings.commissions && settings.commissions.url) || '',
      commissionsHost: ((settings.commissions && settings.commissions.url) || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
      ...(() => { const R = recommendRecords(); const rec = R.recent.map(recItem); return { recentPosts: rec, recentPostsMd: recentPostsMd(rec), badgeRecsMd: badgeRecsMd(R) }; })(),
      // the theme, sub-badges and stroke style at the top of both posts
      badgesMd: badgesMd(), badgesPtMd: badgesMd()
    };
  }

  // the parts of the Patreon text (and the other sites' text) you can leave out, and what each one blanks
  const TEXT_PARTS = [
    { key: 'picture', label: 'Picture at the top', off: { patreonImage: null } },
    { key: 'badges', label: 'Badges', off: { badgesPtMd: '' } },
    { key: 'artists', label: 'Artist', off: { artists: '', artistsAll: '' } },
    { key: 'characters', label: 'Characters', off: { characters: '' } },
    { key: 'series', label: 'Series', off: { series: '' } },
    { key: 'length', label: 'Length and axes', off: { noLength: true } },
    { key: 'devices', label: 'Tested with (devices)', off: { devices: '' } },
    { key: 'notes', label: 'Your notes', off: { notes: '' } },
    { key: 'esLink', label: 'Link to the EroScripts topic', off: { noEsLink: true } },
    { key: 'alsoOn', label: '"Also on" links (other sites)', off: { postLinksPtMd: '' } },
    { key: 'library', label: 'Library line', off: { libraryUrl: '' } },
    { key: 'commissions', label: 'Commissions line', off: { commissions: false } },
    { key: 'thanks', label: '"Thank you for the support!"', off: { noThanks: true } },
    { key: 'tags', label: 'Tags (the post\'s tags on the site)', off: {} }
  ];
  // which column a build is for: the Patreon text, or another site's (buildFor(site id))
  const textDest = () => (linksSelf === 'patreon' || linksSelf === 'eroscripts' || linksSelf === 'paidscripts' ? 'patreon' : 'other');
  const partOn = (key, dest = textDest()) => (((settings.textParts || {})[dest] || {})[key]) !== false;
  function partsCtx(ctx) {
    const out = { ...ctx };
    for (const p of TEXT_PARTS) if (!partOn(p.key)) Object.assign(out, p.off);
    return out;
  }
  function buildPosts() {
    const titles = computeTitles();
    const tagInfo = Tags.computeEsTags(esTagState(), settings);
    // a collection (several videos in one post) has its own templates
    const coll = !!S.collection;
    const ctx = coll ? collectionContext(titles, tagInfo) : buildContext(titles, tagInfo);
    Object.assign(ctx, postLinksCtx());
    if (settings.design && settings.design.on && !coll) ctx.blk = DZ.customCtx(settings.design, dzImages()); // your own blocks' settings ({{cfg.x}})
    const esTpl = coll && S.collection.batch ? settings.esBatchTemplate || AIR.DEFAULTS.esBatchTemplate : coll ? settings.esCollectionTemplate || AIR.DEFAULTS.esCollectionTemplate : designTemplate() || settings.esTemplate;
    const esMarkdown = themeRecolor(AIR.tidyMarkdown(AIR.renderTemplate(esTpl, ctx)));
    const ptMarkdown = themeRecolor(AIR.tidyMarkdown(AIR.renderTemplate(coll ? settings.patreonCollectionTemplate || AIR.DEFAULTS.patreonCollectionTemplate : settings.patreonTemplate, partsCtx(ctx))));
    const ptHtml = MD.toPatreonHtml(ptMarkdown, (s) => (s.startsWith('upload://') ? '' : s));
    // plain-text copy for Patreon: its editor doesn't read BBCode color/size tags
    const ptPlain = ptMarkdown.replace(/\[\/?(?:color|size)(?:=[^\]]*)?\]/g, '')
      .replace(/^[ \t]*!\[[^\]]*\]\(upload:\/\/[^)]*\)[ \t]*\n?/gm, ''); // pictures go in by hand on Patreon
    const ptTags = partOn('tags') ? U.uniq([...Tags.onList(S.chips, 'series'), ...Tags.onList(S.chips, 'characters'), ...Tags.onList(S.chips, 'artists'), 'funscript', axisNames().length > 1 ? 'multi-axis' : null]).slice(0, 12) : [];
    return { titles, tagInfo, ctx, esMarkdown, ptMarkdown, ptPlain, ptHtml, ptTags };
  }

  // ===========================================================================
  // Refresh everything that depends on state
  // ===========================================================================
  // ---- the post's links in the top bar: open the EroScripts topic, the Patreon post and the
  // download page once they exist (click opens it in your browser, right-click copies the link)
  function renderPostLinks() {
    const host = $('#postLinks');
    if (!host) return;
    const links = [
      ['EroScripts', (S.post.esTopicUrl || '').trim(), 'es'],
      ['Patreon', (S.post.patreonPostUrl || '').trim(), 'pt'],
      ['Download page', (S.post.gateUrl || '').trim(), 'mn'],
      ['Paidscripts.fun', (S.post.psUrl || '').trim(), 'ps'],
      ...otherSitesList().map((o) => [o.name, ((S.post.siteLinks || {})[o.id] || '').trim(), 'other'])
    ].filter(([, url]) => /^https?:\/\//i.test(url));
    const key = links.map((l) => l[1]).join('|');
    if (host.dataset.key === key) return;
    host.dataset.key = key;
    host.innerHTML = '';
    host.classList.toggle('hidden', !links.length);
    if (!links.length) return;
    host.appendChild(el('span', { class: 'post-links-label' }, 'This post:'));
    for (const [name, url, cls] of links) {
      const a = el('button', { class: 'post-link ' + cls, title: `${url}\nClick to open it in your browser, right-click to copy the link`, onclick: () => api.openExternal(url) }, name + ' ↗');
      a.addEventListener('contextmenu', (e) => { e.preventDefault(); api.copy(url); U.toast(`${name} link copied`, 'ok'); });
      host.appendChild(a);
    }
  }
  function refreshAll() {
    renderPostLinks();
    renderOpenDl();
    renderBadges();
    renderBadgeManage();
    setTimeout(renderNeeds, 0);
    renderRemakeBar();
    renderStart();
    renderSplitToggle(); renderLockedToggle();
    renderCollection();
    renderChips();
    renderEsRecs();
    refreshTimelapseBox();
    const b = buildPosts();
    const blocked = [];

    // titles
    const t = b.titles;
    if (document.activeElement !== $('#esTitle')) $('#esTitle').value = t.es;
    if (document.activeElement !== $('#ptTitle')) $('#ptTitle').value = t.pt;
    $('#esTitleCount').textContent = `${t.es.length}/255${S.post.titleOverride.es != null ? ' · edited' : ''}`;
    $('#ptTitleCount').textContent = t.same ? `${t.pt.length} · same as EroScripts` : `${t.pt.length}${S.post.titleOverride.patreon != null ? ' · edited' : ''}`;
    $('#sameTitle').checked = !!t.same;

    renderTagsCard(b.tagInfo);
    renderEsPreview(b, blocked);
    renderPtPreview(b, blocked);
    renderChecklist(b, blocked);
    renderClipList();
  }

  function renderTagsCard(info) {
    const rg = $('#requiredGroups');
    rg.innerHTML = '';
    for (const [name, tag] of Object.entries(info.groups)) rg.appendChild(el('span', { class: 'req ' + (tag ? 'ok' : 'miss'), title: tag ? 'Satisfied by ' + tag : 'EroScripts needs one tag from this group' }, name + (tag ? ': ' + tag : ': missing')));
    $('#tagCount').textContent = `${info.final.length}/${settings.maxEsTags}`;
    // devices
    const dc = $('#deviceChips');
    dc.innerHTML = '';
    U.uniq([...COMMON_DEVICES, ...S.post.devices]).forEach((d) => {
      const on = S.post.devices.includes(d);
      dc.appendChild(el('span', { class: 'chip plain' + (on ? ' on' : ''), onclick: () => { S.post.devices = on ? S.post.devices.filter((x) => x !== d) : [...S.post.devices, d]; refreshAll(); } }, (settings.deviceLabels || {})[d] || d));
    });
    const sexAuto = Tags.inferSexuality(new Set([...Tags.GROUPS.flatMap((g) => (S.chips[g] || []).map((c) => U.norm(c.text))), ...S.rawTerms.map(U.norm)]));
    $('#sexSel').options[0].textContent = 'auto (' + sexAuto + ')';
    // final tags
    const host = $('#esTagChips');
    host.innerHTML = '';
    const reqAll = Object.values(AIR.ES_REQUIRED_GROUPS).flat();
    info.final.forEach((tag) => {
      const manual = S.post.esTagsExtra.includes(tag) && !info.auto.includes(tag);
      host.appendChild(el('span', { class: 'chip plain on' + (reqAll.includes(tag) ? ' req' : '') + (manual ? ' manual' : ''), title: manual ? 'Added by you' : 'Picked: ' + (info.why[tag] || '') }, tag,
        el('button', { class: 'x', title: 'Remove tag', onclick: () => {
          if (manual) S.post.esTagsExtra = S.post.esTagsExtra.filter((x) => x !== tag);
          else { S.post.esTagsRemoved.push(tag); S.post.esTagsExtra = S.post.esTagsExtra.filter((x) => x !== tag); }
          refreshAll();
        } }, '×')));
    });
    (S.post.esTagsRemoved || []).filter((t) => info.auto.includes(t)).forEach((tag) => {
      host.appendChild(el('span', { class: 'chip plain', title: 'Removed. Click to restore.', onclick: () => { S.post.esTagsRemoved = S.post.esTagsRemoved.filter((x) => x !== tag); refreshAll(); } }, '+ ' + tag));
    });
    // suggestions
    const sg = $('#tagSuggest');
    sg.innerHTML = '';
    if (info.suggestions.length) {
      sg.appendChild(el('div', { class: 'gh' }, 'Maybe (click to add)', el('span', { class: 'muted' }, 'hover for why')));
      const row = el('div', { class: 'chips' });
      info.suggestions.forEach((x) => row.appendChild(el('span', { class: 'chip plain suggest', title: x.why, onclick: () => addEsTag(x.tag) }, '+ ' + x.tag)));
      sg.appendChild(row);
    }
    $('#esTagSource').textContent = `${(AIR.ES_ALL_TAGS || []).length} EroScripts tags known (list from ${(AIR.ES_TAGS && AIR.ES_TAGS.fetched) || '?'})`;
  }

  function addEsTag(t) {
    t = U.slug(t);
    if (!t) return;
    S.post.esTagsRemoved = S.post.esTagsRemoved.filter((x) => x !== t);
    if (!S.post.esTagsExtra.includes(t)) S.post.esTagsExtra.push(t);
    refreshAll();
  }
  function removeEsTag(t, info) {
    if (info.auto.includes(t)) { if (!S.post.esTagsRemoved.includes(t)) S.post.esTagsRemoved.push(t); }
    S.post.esTagsExtra = S.post.esTagsExtra.filter((x) => x !== t);
    refreshAll();
  }

  // Every EroScripts tag, grouped, searchable; click to add or remove.
  function openTagBrowser() {
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('wide');
    const close = () => { box.classList.remove('wide'); $('#modal').classList.add('hidden'); };
    const search = el('input', { placeholder: 'Search tags…', style: { width: '100%' } });
    const list = el('div', { class: 'tag-browser' });
    const T = AIR.ES_TAGS || { tags: {}, groups: {} };
    const draw = () => {
      const info = Tags.computeEsTags(esTagState(), settings);
      const q = search.value.trim().toLowerCase();
      list.innerHTML = '';
      const byGroup = {};
      for (const tag of AIR.ES_ALL_TAGS || []) {
        const d = T.tags[tag] || {};
        if (q && !tag.includes(q) && !(d.desc || '').toLowerCase().includes(q)) continue;
        const g = d.group || (DEVICE_LIKE.has(tag) ? 'Other devices and toys' : Tags.NOT_CONTENT.has(tag) ? 'Software and forum' : 'Content');
        (byGroup[g] = byGroup[g] || []).push(tag);
      }
      const order = ['Devices', 'Display', 'Length', 'Script type', 'Sexuality', 'VR', 'Axis', 'Threesome', 'Content', 'Other devices and toys', 'Software and forum', 'Archive Type', 'Commissions'];
      Object.keys(byGroup).sort((a, b) => order.indexOf(a) - order.indexOf(b)).forEach((g) => {
        const req = (AIR.ES_TAGS.requiredGroups || []).includes(g);
        list.appendChild(el('div', { class: 'gh' }, g, req ? el('span', { class: 'req ' + (info.groups[g] ? 'ok' : 'miss') }, 'required') : null));
        const row = el('div', { class: 'chips' });
        byGroup[g].sort((a, b) => ((T.tags[b] || {}).count || 0) - ((T.tags[a] || {}).count || 0) || a.localeCompare(b)).forEach((tag) => {
          const on = info.final.includes(tag);
          const d = T.tags[tag] || {};
          row.appendChild(el('span', { class: 'chip plain' + (on ? ' on' : ''), title: (d.desc ? d.desc + ' ' : '') + (d.count ? `(${d.count} topics)` : ''),
            onclick: () => { on ? removeEsTag(tag, info) : addEsTag(tag); draw(); } }, tag));
        });
        list.appendChild(row);
      });
    };
    search.addEventListener('input', draw);
    box.appendChild(el('h2', {}, 'All EroScripts tags'));
    box.appendChild(search);
    box.appendChild(list);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn primary', onclick: close }, 'Done')));
    $('#modal').classList.remove('hidden');
    draw();
    setTimeout(() => search.focus(), 50);
  }

  // Fresh tag list from EroScripts (read-only, uses your EroScripts login).
  async function refreshEsTags() {
    $('#esTagSource').textContent = 'Fetching the tag list from EroScripts…';
    const [t, g] = await Promise.all([api.remoteGet('eroscripts', '/tags.json'), api.remoteGet('eroscripts', '/tag_groups/filter/search.json?limit=200')]);
    if (!t.ok || !t.json || !Array.isArray(t.json.tags)) { U.toast('Could not read the tag list. Log in to EroScripts on the Accounts tab first.', 'err', 7000); refreshAll(); return; }
    const snap = { fetched: new Date().toISOString().slice(0, 10), source: 'discuss.eroscripts.com', requiredGroups: (AIR.ES_TAGS && AIR.ES_TAGS.requiredGroups) || [], groups: {}, tags: {} };
    for (const x of t.json.tags) snap.tags[x.name || x.id] = { count: x.count || 0, desc: (x.description || '').replace(/<[^>]+>/g, ' ').slice(0, 160) };
    for (const c of (t.json.extras && t.json.extras.categories) || []) for (const x of c.tags || []) if (!snap.tags[x.name]) snap.tags[x.name] = { count: x.count || 0, desc: '' };
    const groups = (g.ok && g.json && g.json.results) || [];
    for (const grp of groups) {
      const name = grp.name === 'vr' ? 'VR' : grp.name;
      snap.groups[name] = grp.tags.map((x) => x.name);
      for (const x of grp.tags) { snap.tags[x.name] = snap.tags[x.name] || { count: 0, desc: '' }; snap.tags[x.name].group = name; }
    }
    if (!groups.length) snap.groups = (AIR.ES_TAGS && AIR.ES_TAGS.groups) || {};
    settings.esTagsCache = snap;
    AIR.applyEsTags(snap);
    await persistSettings();
    fillStaticSelects();
    U.toast(`Tag list updated: ${Object.keys(snap.tags).length} tags`, 'ok');
    refreshAll();
  }

  function renderEsPreview(b, blocked) {
    const cat = settings.esCategories[S.post.mode];
    const color = S.post.mode === 'paid' ? '#ffb547' : '#3ccf91';
    const html = MD.render(b.esMarkdown, resolveSrc);
    $('#esPreview').innerHTML = `
      <div class="es-meta">
        <h1 class="es-title">${esc(b.titles.es || 'Untitled')}</h1>
        <span class="es-cat"><i style="background:#e45735"></i>Scripts</span><span class="es-cat"><i style="background:${color}"></i>${esc(cat.name.split('›').pop().trim())}</span>
        <div class="es-tags">${b.tagInfo.final.map((t) => `<span class="es-tag">${esc(t)}</span>`).join('')}</div>
      </div>
      <div class="es-post"><div class="es-avatar">${esc((settings.creator || 'You').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'YOU')}</div><div><div class="es-user">${esc(settings.creator || 'You')}</div><div class="es-body">${html}</div></div></div>`;
    $('#esRaw').value = b.esMarkdown;
  }

  function renderPtPreview(b, blocked) {
    const paid = S.post.mode === 'paid';
    const img = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.uploads[S.media.patreonImage.name] : '';
    const media = S.patreon.mediaType === 'none' ? '' : `<div class="pt-media">${img ? `<img src="${esc(img)}">` : '<div class="empty">Patreon image not exported yet (step 7)</div>'}</div>`;
    $('#ptPreview').innerHTML = `
      ${media}
      <div class="pt-inner">
        <span class="pt-lock ${paid ? 'paid' : 'public'}">${paid ? '🔒 ' + esc(S.post.tierName || 'Paid members') + ' only' : '🌐 Public'}</span>
        <div class="pt-title">${esc(b.titles.pt || 'Untitled')}</div>
        <div class="pt-date">Draft · ${new Date().toLocaleDateString()}</div>
        <div class="pt-body">${MD.render(b.ptMarkdown, resolveSrc)}</div>
        <div class="pt-tags">${b.ptTags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
      </div>`;
    $('#ptRaw').value = b.ptMarkdown;
    ccMark($('#ptPreview'), contentCheck(b).pt);
  }

  // ===========================================================================
  // Content check: words Patreon flags, highlighted before posting
  // ===========================================================================
  // Two parts:
  // * The tags (the video's own tags at its source, shown or not, and the post's EroScripts tags): which
  //   ones need you to confirm everyone is an adult is set by the Paidscripts.fun admins (its tag rules,
  //   read with the site's tags and kept here). Until the site has sent its rules once, a starting list is used.
  // * The Patreon text: a built-in list of words about minors stops the Patreon part until you confirm,
  //   and the other words (Settings › Content check) are highlighted in the Patreon preview and listed
  //   in the checklist, to change where they come from or leave as they are.
  const CC_BLOCK = ['loli', 'lolicon', 'shota', 'shotacon', 'underage', 'preteen', 'toddler', 'infant'];
  const ccList = (a) => U.uniq((a || []).map((w) => String(w).toLowerCase().trim()).filter(Boolean));
  // the site's tag rules (Settings › Paidscripts.fun keeps the last ones it sent)
  const siteRules = () => { const r = (settings.paidscripts || {}).tagRules; return r && Array.isArray(r.confirm) ? r : null; };
  const confirmTerms = () => { const r = siteRules(); return r ? ccList(r.confirm.map((x) => (x && typeof x === 'object' ? x.term : x))) : ccList(CC_BLOCK); };
  const confirmNote = (term) => { const r = siteRules(); const x = r && r.confirm.find((c) => c && typeof c === 'object' && String(c.term || '').toLowerCase() === term); return (x && String(x.note || '').trim()) || ''; };
  const ccWords = () => { const c = settings.contentCheck || {}; return { block: ccList(CC_BLOCK), review: ccList([...(c.review || []), ...(c.block || [])]) }; };
  // reads the site's tag rules (with its tags); quiet when the site can't be reached (the last rules stay)
  // "A new Paidscripts Posts is out" bar: the site says the newest version; "Later" hides it until the next one.
  const newer = (a, b) => { const p = (v) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  async function checkForNewVersion() {
    const r = await api.paidscriptsLatest(psConn()).catch(() => null);
    const L = r && r.ok && r.posts;
    if (!L || !newer(L.version, r.mine) || settings.skipVersion === L.version) return;
    const bar = document.createElement('div');
    bar.id = 'updBar';
    bar.style.cssText = 'display:flex;gap:10px;align-items:center;padding:8px 14px;background:var(--panel2);border-bottom:1px solid var(--line);font-size:13px';
    bar.innerHTML = `<b>Paidscripts Posts ${U.esc(L.version)} is out</b><span style="color:var(--muted);flex:1">${U.esc(L.note || 'Your posts and settings stay as they are when you update.')}</span><button class="btn small primary" id="updGet">Get it</button><button class="btn small ghost" id="updLater">Later</button>`;
    document.querySelector('header.topbar').after(bar);
    bar.querySelector('#updGet').onclick = () => api.openExternal(L.download || 'https://paidscripts.fun/tools/posts');
    bar.querySelector('#updLater').onclick = () => { settings.skipVersion = L.version; persistSettings().catch(() => {}); bar.remove(); };
  }

  async function refreshTagRules() {
    const P = settings.paidscripts || {};
    if (!P.on || !psReady()) return false;
    const m = await api.paidscriptsMeta(psConn()).catch(() => null);
    if (!m || !m.ok || !m.tagRules || !Array.isArray(m.tagRules.confirm)) return false;
    const R = m.tagRules;
    P.tagRules = { confirm: R.confirm.map((x) => (x && typeof x === 'object' ? { term: String(x.term || '').trim(), note: String(x.note || '').trim() } : { term: String(x || '').trim(), note: '' })).filter((x) => x.term),
      instructions: String(R.instructions || '').trim(), updatedAt: R.updated_at || '', fetchedAt: new Date().toISOString() };
    settings.paidscripts = P;
    persistSettings().catch(() => {});
    refreshAll();
    return true;
  }
  const ccPat = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s_-]+/g, '[\\s_-]+');
  const ccRe = (w, flags = 'i') => new RegExp(`(^|[^a-z0-9])(${ccPat(w)})((?:e?s)?)(?=$|[^a-z0-9])`, flags);
  function ccFind(text) {
    const t = String(text || '');
    const W = ccWords();
    const out = [];
    for (const level of ['block', 'review']) for (const w of W[level]) if (!out.some((h) => h.word === w) && ccRe(w).test(t)) out.push({ word: w, level });
    return out;
  }
  // where a word comes from, so it can be changed there
  function ccWhere(word, b) {
    const re = ccRe(word);
    const at = [];
    const names = { artists: 'Artist', characters: 'Characters', series: 'Series', activities: 'Activities', tags: 'Other tags' };
    for (const g of Tags.GROUPS) if ((S.chips[g] || []).some((c) => c.on && re.test(c.text))) at.push(`${names[g] || g} (step 3)`);
    if (re.test(S.meta.title || '')) at.push('Video title (step 3)');
    if (b && (re.test(b.titles.pt || '') || re.test(b.titles.es || ''))) at.push('the title (step 4)');
    if (re.test(S.post.notes || '')) at.push('Notes (step 8)');
    if (S.collection) S.collection.items.forEach((it, i) => { if (re.test(it.label || it.auto || '')) at.push(`video ${i + 1}'s name`); });
    return U.uniq(at);
  }
  // the video's own tags from its source (every one of them, shown in the post or not)
  function ccSourceHits(b) {
    const terms = [];
    const addChips = (chips) => { for (const g of Tags.GROUPS) for (const c of (chips || {})[g] || []) terms.push(c.text); };
    if (S.collection) for (const it of S.collection.items) { addChips(it.chips); terms.push(...(it.rawTerms || [])); }
    else { addChips(S.chips); terms.push(...(S.rawTerms || [])); }
    if (b && b.tagInfo) terms.push(...(b.tagInfo.final || [])); // the EroScripts tags too
    const hits = [];
    const words = confirmTerms();
    for (const term of U.uniq(terms.map((x) => String(x || '')))) for (const w of words) if (ccRe(w).test(term)) hits.push({ word: w, term });
    return hits;
  }
  // Site tags are set by users and are sometimes wrong (an adult character drawn small gets "loli"), so
  // a minors word stops the post only until you confirm everyone in it is an adult. The confirmation is
  // saved with the post (S.post.ageConfirmed) for exactly those words; a new one asks again.
  function contentCheck(b) {
    const pt = ccFind([b.titles.pt, b.ptMarkdown, (b.ptTags || []).join(' ')].join('\n'));
    const src = ccSourceHits(b);
    const terms = U.uniq([...src.map((h) => String(h.term).toLowerCase()), ...pt.filter((h) => h.level === 'block').map((h) => h.word)]).sort();
    const conf = (S.post.ageConfirmed && S.post.ageConfirmed.terms) || [];
    const confirmed = terms.length > 0 && terms.every((t) => conf.includes(t));
    return { pt, src, terms, confirmed, blocked: terms.length > 0 && !confirmed };
  }
  async function ccConfirm() {
    const c = contentCheck(buildPosts());
    if (!c.terms.length) return;
    const R = siteRules();
    const notes = U.uniq(c.src.map((h) => confirmNote(h.word)).filter(Boolean));
    const ok = await confirmBox('Everyone in it is an adult?',
      `This ${S.collection ? 'collection' : 'video'} is tagged ${c.terms.map((t) => `"${t}"`).join(', ')}${c.src.length ? ' at its source' : ''}. Tags on these sites are set by users and are sometimes wrong, for example on a canonically adult character drawn small. Only confirm if every character in it is an adult. Your confirmation is saved with this post (for these tags only).` +
        (R && R.instructions ? `\n\nFrom the Paidscripts.fun admins: ${R.instructions}` : '') + (notes.length ? `\n\n${notes.join('\n')}` : ''),
      'Yes, they\'re all adults', 'Cancel');
    if (!ok) return;
    S.post.ageConfirmed = { terms: c.terms, at: new Date().toISOString() };
    if (S.outputDir) saveDraft().catch(() => {});
    refreshAll();
  }
  const ccBlockedText = (c) => (c.src.length
    ? `the video is tagged ${U.uniq(c.src.map((h) => `"${h.term}"`)).join(', ')} at its source`
    : `the post says ${U.uniq([...c.pt].filter((h) => h.level === 'block').map((h) => `"${h.word}"`)).join(', ')}`);
  function ccChecks(add, b) {
    const c = contentCheck(b);
    if (!siteRules() && (settings.paidscripts || {}).on) add('warn', 'The tag rules haven\'t come from Paidscripts.fun yet, so the starting list is used: Settings › Paidscripts.fun › Test connection reads them');
    if (c.blocked) add('bad', `Stopped: ${ccBlockedText(c)}. If that tag is wrong (an adult character drawn small, for example), confirm that everyone in it is an adult to post.`, { label: 'They\'re all adults: confirm…', fn: ccConfirm });
    else if (c.confirmed) add('warn', `You confirmed everyone in it is an adult, though it's tagged ${c.terms.map((t) => `"${t}"`).join(', ')}.${c.pt.some((h) => h.level === 'block') ? ' The word is in the Patreon text (red in its preview): Patreon may flag it, so change or remove it where it comes from.' : ''}`, { label: 'Undo', fn: () => { S.post.ageConfirmed = null; refreshAll(); } });
    const rev = c.pt.filter((h) => h.level === 'review');
    if (rev.length) add('warn', `Patreon may flag: ${rev.map((h) => { const w = ccWhere(h.word, b); return `"${h.word}"${w.length ? ` (in ${w.join(', ')})` : ''}`; }).join(', ')}. They're highlighted in the Patreon preview: change or remove them where they come from if they don't belong, or leave them.`);
    else if (!c.blocked) add('ok', 'Patreon text: no flagged words');
  }
  // refuses to post or copy a blocked post (true = stop)
  function ccGuard(b) {
    const c = contentCheck(b || buildPosts());
    if (!c.blocked) return false;
    U.toast(`Stopped: ${ccBlockedText(c)}. If that tag is wrong, confirm in the checklist (step 10) that everyone in it is an adult.`, 'err', 9000);
    return true;
  }
  // highlights the flagged words in a rendered preview
  function ccMark(root, hits) {
    if (!root || !hits || !hits.length) return;
    const words = hits.map((h) => h.word).sort((a, b) => b.length - a.length);
    const re = new RegExp(`(^|[^a-z0-9])(${words.map(ccPat).join('|')})((?:e?s)?)(?=$|[^a-z0-9])`, 'gi');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('mark, textarea, script, style')) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const str = n.nodeValue;
      re.lastIndex = 0;
      if (!re.test(str)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(str))) {
        const start = m.index + m[1].length, word = m[2] + m[3];
        const h = hits.find((x) => ccRe(x.word).test(' ' + m[2] + ' ')) || { level: 'review', word: m[2] };
        frag.append(str.slice(last, start));
        frag.append(el('mark', { class: 'cc-' + h.level, title: h.level === 'block' ? 'Tagged as involving minors: if that\'s wrong, confirm in the checklist that everyone is an adult; Patreon may still flag the word' : 'Patreon may flag this word: change or remove it where it comes from, or leave it' }, word));
        last = start + word.length;
        re.lastIndex = last;
      }
      frag.append(str.slice(last));
      n.replaceWith(frag);
    }
  }

  function checks(b, blocked) {
    if (S.collection) return collChecks(b);
    const out = [];
    const add = (cls, txt, action) => out.push({ cls, txt, action });
    add(S.files.video ? 'ok' : 'warn', S.files.video ? 'Video loaded' : 'No video loaded');
    add(S.files.funscripts.length ? 'ok' : 'bad', S.files.funscripts.length ? `${S.files.funscripts.length} funscript file(s)` : 'No funscript loaded');
    add(S.source.status === 'ok' ? 'ok' : 'warn', S.source.status === 'ok' ? 'Source info fetched' : 'Source info not fetched yet');
    const tl = b.titles.es.length;
    add(tl >= 10 && tl <= 255 ? 'ok' : 'bad', `EroScripts title length ${tl} (10 to 255)`);
    const miss = Object.entries(b.tagInfo.groups).filter(([, v]) => !v).map(([k]) => k);
    add(miss.length ? 'bad' : 'ok', miss.length ? 'Missing required tag group(s): ' + miss.join(', ') : 'All 6 required tag groups covered');
    const pv = postPreviews();
    const notYet = pv.filter((p) => !p.rendered).length;
    if (!pv.length) add('warn', 'No preview clips in the post');
    else add(notYet ? 'bad' : 'ok', notYet ? `${notYet} of ${pv.length} preview clip(s) not rendered yet (Render selected media)` : `${pv.length} preview clip(s) rendered`);
    const sgs = S.media.speedGraphs || [];
    if (sgs.length) add(sgs.every((g) => g.path) ? 'ok' : 'warn', sgs.every((g) => g.path) ? `${sgs.length} speed line image(s) saved` : 'Speed line images are saved when you render the media');
    add(S.media.thumb ? 'ok' : 'warn', S.media.thumb ? 'Animated thumbnail rendered' : 'No thumbnail rendered');
    if (timelapseOn()) add(S.media.timelapse && S.media.timelapse.path ? 'ok' : 'warn', S.media.timelapse && S.media.timelapse.path ? 'Editing timelapse rendered' : 'The editing timelapse from Funscript Tides is rendered with the media (step 6)');
    const big = [...pv, S.media.thumb].filter((m) => m && m.size > 8 * 1048576);
    if (big.length) add('bad', 'Over the 8 MB upload limit: ' + big.map((m) => m.name).join(', '));
    if (S.patreon.mediaType !== 'none') add(S.media.patreonImage ? 'ok' : 'warn', S.media.patreonImage ? 'Patreon image ready' : 'Patreon image not exported (step 7: Export Patreon image)');
    // looked for other scripts and other uploads (needed before a new topic; picking none is fine)
    const must = (S.post.esTopicUrl || '').trim() ? 'warn' : 'bad';
    const nr = (S.post.esRecs || []).length, na = (S.post.altSources || []).length;
    add(recsDone() ? 'ok' : must, recsDone() ? (nr ? `${nr} other script${nr === 1 ? '' : 's'} on EroScripts linked` : 'Looked for other scripts on EroScripts') : 'Look for other scripts of this video on EroScripts (step 8), even if you link none', recsDone() ? null : { label: 'Find on EroScripts…', fn: openRecsFinder });
    if (S.source.url) add(altsDone() ? 'ok' : must, altsDone() ? (na ? `${na} other upload${na === 1 ? '' : 's'} of the video linked` : 'Looked for other uploads of the video') : 'Look at the other uploads of the video (step 9), even if you link none', altsDone() ? null : { label: 'Other uploads…', fn: openAltFinder });
    if (settings.meganavy && settings.meganavy.on && !meganavyReady()) add('bad', meganavyNotReadyText());
    psChecks(add, b);
    if (piHosting()) add('ok', `${S.files.funscripts.length} funscript file(s) go to the download site (the Pi); MEGA keeps a backup copy if MEGAcmd works`);
    else if (S.post.mode !== 'paid' && settings.meganavy && settings.meganavy.on) add('ok', 'Also goes on the download site for free members (library)');
    else if (S.post.mode === 'paid') add('ok', S.post.megaUrl ? 'Mega link set by hand' : `Mega link comes from the upload to ${(settings.mega && settings.mega.root) || '/'}/<title>`);
    if ((settings.alwaysEsTags || []).includes('ai-assisted') && !b.tagInfo.final.includes('ai-assisted')) add('warn', 'ai-assisted tag removed (it is in your always-used tags)');
    ccChecks(add, b);
    if (splitOn()) {
      const gs = splitGroups();
      const free = S.files.funscripts.filter((f) => !fileLocked(f));
      add(free.length ? 'ok' : 'bad', free.length ? `Free in the topic: ${splitWhat(free)} (${free.length} file${free.length === 1 ? '' : 's'})` : 'Free stroke, paid axes: no file is free (set one to Free in step 1)');
      if (gs.length) add('ok', 'Locked on the download page: ' + gs.map((g) => `${splitWhat(g.files)} for ${g.tier.free ? g.tier.name + ' (free followers)' : g.tier.name + '+'}`).join(' · '));
      else add('warn', 'Free stroke, paid axes is on but every file is free');
      if (!(settings.meganavy && settings.meganavy.on)) add('bad', 'The paid axes go only to the download page: turn MegaNavy on (Settings › MegaNavy)');
    }
    add('warn', 'Cross-links fill in during posting (topic ↔ Patreon post)');
    return out;
  }
  // "Show it as updated" (UPDATE! in patrons' library) with a note: the controls, used here and in Post…
  function pageUpdateControls(on = true) {
    const mark = el('input', { type: 'checkbox', checked: on });
    const note = el('input', { placeholder: 'What changed (optional), e.g. Fixed the page layout', style: { flex: '1' }, maxlength: '200' });
    const row = el('div', { class: 'mn-mark' },
      el('label', { class: 'inline' }, mark, 'Show it as updated in the library (UPDATE!, at the top until patrons open it)'),
      el('div', { class: 'row' }, note));
    mark.addEventListener('change', () => { note.disabled = !mark.checked; });
    return { row, get: () => ({ mark: mark.checked, note: mark.checked ? note.value.trim() : '' }) };
  }
  function askPageUpdate(text) {
    return new Promise((resolve) => {
      const box = $('#modalBox');
      box.innerHTML = '';
      const c = pageUpdateControls(true);
      const close = (v) => { $('#modal').classList.add('hidden'); resolve(v); };
      box.appendChild(el('h2', {}, 'Update the download page'));
      box.appendChild(el('p', {}, text));
      box.appendChild(c.row);
      box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => close(null) }, 'Cancel'), el('button', { class: 'btn primary', onclick: () => close(c.get()) }, 'Update the page')));
      $('#modal').classList.remove('hidden');
    });
  }
  // the download page of a post that's already up: sent again on its own (nothing else is posted)
  // ---- updating posts that are already up (a collection with videos added, a fixed post): the EroScripts
  // topic is edited in place (title, category, tags, text; new pictures and funscripts are uploaded), the
  // download page is sent again, and the Patreon post's edit is walked through (Patreon can't be edited
  // by apps). Nothing new is made.
  // the pictures / files the topic text points at that aren't made yet (they'd stop the edit)
  function missingUploads(md) {
    const have = new Set(uploadList().map((u) => u.placeholder));
    return U.uniq([...String(md || '').matchAll(/upload:\/\/pending\/[^)\s"]+/g)].map((m) => m[0]).filter((ph) => !have.has(ph))).map((ph) => decodeURIComponent(ph.slice(17)));
  }
  async function esPostOf() {
    let post = S.post.esPost;
    const tm = /\/t\/(?:[^/]+\/)?(\d+)/.exec(S.post.esTopicUrl || '');
    if ((!post || !post.postId) && tm) {
      const r = await api.remoteGet('eroscripts', `/t/${tm[1]}.json`);
      const p0 = r && r.json && r.json.post_stream && r.json.post_stream.posts && r.json.post_stream.posts[0];
      if (p0) post = S.post.esPost = { topicId: Number(tm[1]), postId: p0.id };
    }
    return post && post.postId ? post : null;
  }
  function openUpdatePosts() {
    const hasEs = !!(S.post.esTopicUrl || '').trim(), hasPt = !!(S.post.patreonPostUrl || '').trim();
    const mnOn = !!(settings.meganavy && settings.meganavy.on);
    if (!hasEs && !hasPt) { U.toast('This post isn\'t up yet: use Post…', 'warn'); return; }
    const b = buildLive();
    const missing = missingUploads(b.esMarkdown);
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.remove('pt-wide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('pt-wide'); patreonNavSink = null; refreshAll(); };
    const esChk = el('input', { type: 'checkbox', checked: hasEs, disabled: !hasEs });
    const mnChk = el('input', { type: 'checkbox', checked: hasEs && mnOn, disabled: !hasEs || !mnOn });
    const ptChk = el('input', { type: 'checkbox', checked: hasPt, disabled: !hasPt });
    const mark = pageUpdateControls(true);
    const markWrap = el('div', { class: mnChk.checked ? '' : 'hidden' }, mark.row);
    const what = S.collection ? `the collection "${S.collection.name}" (${S.collection.items.length} videos)` : 'this post';
    box.appendChild(el('h2', {}, 'Update the live posts'));
    box.appendChild(el('p', { class: 'hint' }, `Sends ${what} as the Builder has it now to the posts that are already up. Nothing new is made: the topic is edited in place.`));
    box.appendChild(el('div', { class: 'col' },
      el('label', { class: 'inline' }, esChk, el('b', {}, 'EroScripts topic'), hasEs ? ` (${S.post.esTopicUrl}): title, category, tags and text; new pictures and funscripts are uploaded` : ': none yet (step 8)'),
      el('label', { class: 'inline' }, mnChk, el('b', {}, 'download page'), !mnOn ? ': MegaNavy is off (Settings › MegaNavy)' : hasEs ? ': sent again with every video, file and picture' : ': needs the EroScripts topic'),
      markWrap,
      el('label', { class: 'inline' }, ptChk, el('b', {}, 'Patreon post'), hasPt ? ': opens it in Patreon\'s editor with the new title and text to paste (Patreon can\'t be edited by apps)' : ': none yet (step 8)')));
    if (missing.length) box.appendChild(el('div', { class: 'banner danger' }, `Not made yet, so the topic can't be updated: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}. Render the previews and pictures first (for a collection: Edit the video, render, then Save to the collection).`));
    const input = el('input', { placeholder: 'Type EDIT to confirm', style: { width: '100%', fontSize: '15px', textAlign: 'center' } });
    const go = el('button', { class: 'btn primary', disabled: true }, 'Update');
    const sync = () => {
      markWrap.classList.toggle('hidden', !mnChk.checked);
      go.disabled = input.value.trim().toUpperCase() !== 'EDIT' || !(esChk.checked || mnChk.checked || ptChk.checked) || (esChk.checked && missing.length > 0);
    };
    input.addEventListener('input', sync);
    [esChk, mnChk, ptChk].forEach((c) => c.addEventListener('change', sync));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) go.click(); });
    box.appendChild(input);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), go));
    $('#modal').classList.remove('hidden');
    setTimeout(() => input.focus(), 50);
    go.addEventListener('click', async () => {
      if (appInfo.postingLocked) { U.toast('Posting is locked', 'warn'); return; }
      const doEs = esChk.checked, doMn = mnChk.checked, doPt = ptChk.checked, mn = mark.get();
      box.innerHTML = '';
      box.appendChild(el('h2', {}, 'Updating the live posts'));
      const logBox = el('div', { class: 'post-log' });
      const extra = el('div', {});
      const actions = el('div', { class: 'modal-actions' }, el('span', { class: 'muted small' }, 'Working… keep the app open.'));
      box.appendChild(logBox); box.appendChild(extra); box.appendChild(actions);
      const log = (t, cls = '') => { logBox.appendChild(el('div', { class: 'post-log-line ' + cls }, t)); logBox.scrollTop = logBox.scrollHeight; };
      postLogSink = log;
      const closeBtn = () => { actions.innerHTML = ''; actions.appendChild(el('button', { class: 'btn primary', onclick: close }, 'Close')); };
      try {
        if (doEs) {
          const post = await esPostOf();
          if (!post) log('Couldn\'t find the EroScripts topic (are you logged in on the Accounts tab?). It wasn\'t changed.', 'bad');
          else {
            const bl = buildLive();
            await dlButtonsReady();
            const r = await api.esEdit({ topicId: post.topicId, postId: post.postId, title: bl.titles.es, categoryId: settings.esCategories[S.post.mode].id, tags: bl.tagInfo.final, raw: bl.esMarkdown, uploads: uploadList(), editReason: S.collection ? 'Videos added / updated with Paidscripts Posts' : 'Updated with Paidscripts Posts' });
            if (r && r.ok) { S.post.esUploads = { ...(S.post.esUploads || {}), ...(r.uploads || {}) }; if (S.media.thumb) S.media.thumb.repost = false; log('EroScripts topic updated.', 'ok'); await recordPost(r.uploads).catch(() => {}); }
            else log('EroScripts topic not changed: ' + ((r && r.error) || 'the edit failed'), 'bad');
          }
        }
        if (doMn) {
          const ok = await meganavyStep(log, null, mn).catch((err) => { log('download page: ' + err.message, 'bad'); return false; });
          if (ok) log('download page updated.', 'ok');
        }
        if (S.outputDir) await saveDraft().catch(() => {});
        renderPostLinks();
        if (doPt) {
          patreonUpdateGuide(extra);
          box.classList.add('pt-wide');
          log('Patreon: paste the new title and text into the post (below), then Update it there.', 'warn');
        } else log('Done.', 'ok');
      } catch (err) { log('Stopped: ' + err.message, 'bad'); }
      postLogSink = null;
      closeBtn();
    });
  }
  // the Patreon post's edit, by hand: its editor, the new title and text, the picture, the audience, the tags
  function patreonUpdateGuide(host) {
    const b = buildLive();
    const img = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.media.patreonImage.path : null;
    const copied = (what) => U.toast(what + ' copied', 'ok');
    const step = (text, ...btns) => el('li', {}, el('span', {}, text), ...btns.filter(Boolean).map((x) => el('span', { class: 'pt-guide-btn' }, x)));
    const editUrl = S.post.patreonPostUrl.replace(/\/?(\?.*)?$/, '') + '/edit';
    host.appendChild(el('div', { class: 'pt-guide' },
      el('h3', {}, 'Patreon post (you update it)'),
      el('ol', {},
        step('Open the post in Patreon\'s editor.', el('button', { class: 'btn', onclick: async () => { const r = await api.patreonOpen(editUrl); if (r && r.ok === false) U.toast(r.error, 'err', 6000); } }, 'Open the post\'s editor')),
        step('Title: select it in the editor and paste over it.', el('button', { class: 'btn ghost', onclick: () => { api.copy(b.titles.pt); copied('Title'); } }, 'Copy title')),
        step('Text: select all of the post\'s text (click in it, Ctrl+A) and paste over it.', el('button', { class: 'btn ghost', onclick: () => { api.copy(b.ptPlain, b.ptHtml); copied('Text'); } }, 'Copy text')),
        img ? step('Picture: if it changed, delete the old one and drag this one in.', el('button', { class: 'btn ghost', onclick: () => api.showItem(img) }, 'Show picture')) : null,
        step(S.post.mode === 'paid' ? `Audience: Paid access, ${S.post.tierName || 'the tier'} and up.` : 'Audience: Free access (public).', ptAudienceBadges()),
        !b.ptTags.length ? null : step('Tags, if they changed (More settings): click in Patreon\'s tag box, then', el('button', { class: 'btn ghost', onclick: async () => { const r = await api.patreonTypeTags(b.ptTags); if (!r || !r.ok) U.toast((r && r.error) || 'Could not type the tags', 'err', 6000); } }, 'Type the tags into Patreon')),
        step('Click Update in Patreon. The post keeps its link, so the topic and the page don\'t need changing.'))));
  }
  async function updateLibraryPage() {
    const mn = settings.meganavy || {};
    if (!mn.on) { U.toast('the download site is switched off (Settings › MegaNavy)', 'warn', 6000); return; }
    if (!(S.post.esTopicUrl || '').trim()) { U.toast('This needs the EroScripts topic link (step 8): the page is found by it', 'warn', 6000); return; }
    if (!S.files.funscripts.length) { U.toast('No funscripts loaded for this post', 'warn'); return; }
    const what = S.collection ? `the collection "${S.collection.name}" (${S.collection.items.length} videos)` : 'this post';
    const mn2 = await askPageUpdate(`Sends ${what} to MegaNavy again, so its download page is made over with what's here now: title, tier, funscripts, video sources, pictures${S.collection ? ' and each video\'s card' : ''}. The EroScripts topic and the Patreon post aren't touched.`);
    if (!mn2) return;
    const box = $('#modalBox');
    box.innerHTML = '';
    const logBox = el('div', { class: 'post-log' });
    const actions = el('div', { class: 'modal-actions' }, el('span', { class: 'muted small' }, 'Working… keep the app open.'));
    box.appendChild(el('h2', {}, 'Updating the download page'));
    box.appendChild(logBox);
    box.appendChild(actions);
    $('#modal').classList.remove('hidden');
    const log = (t, cls = '') => { logBox.appendChild(el('div', { class: 'post-log-line ' + cls }, t)); logBox.scrollTop = logBox.scrollHeight; };
    let ok = false;
    try {
      const zipBefore = collZipOn(); // (already allowed: the topic has it)
      ok = await meganavyStep(log, null, mn2);
      // a collection whose page now allows it (paid, or open) gets the Download all (.zip) button in its topic
      if (ok && S.collection && collZipOn() && !zipBefore && (S.post.esTopicUrl || '').trim()) {
        const zr = await editEsTopic(log, () => {}, 'Added the Download all (.zip) button');
        log(zr && zr.ok ? 'EroScripts topic: the Download all (.zip) button is in.' : 'Couldn\'t put the Download all (.zip) button in the topic: ' + ((zr && zr.error) || 'the edit failed') + ' (the Edit tab adds it).', zr && zr.ok ? 'ok' : 'warn');
      } else if (ok && S.collection && S.post.mode !== 'paid' && !collZipOn()) log('No Download all (.zip) button: the page needs a Patreon sign-in, and a free topic\'s download mustn\'t (set Download on the download site to Open in step 2, then update the page again).', 'warn');
      await syncEsDownload(log);
    } catch (err) { log('Stopped: ' + err.message, 'bad'); }
    if (ok) {
      log('Done. Open the page to check it.', 'ok');
      if (S.post.gateUrl) actions.before(el('p', {}, el('a', { href: '#', onclick: (e) => { e.preventDefault(); api.openExternal(S.post.gateUrl); } }, S.post.gateUrl)));
      if (S.outputDir) await saveDraft().catch(() => {});
    } else log('The page wasn\'t updated. Check Settings › MegaNavy › Test connection and try again.', 'bad');
    actions.innerHTML = '';
    actions.appendChild(el('button', { class: 'btn primary', onclick: () => { $('#modal').classList.add('hidden'); refreshAll(); } }, 'Close'));
  }
  function renderChecklist(b, blocked) {
    const up = $('#btnUpdatePage');
    if (up) up.classList.toggle('hidden', !(settings.meganavy && settings.meganavy.on) || !(S.post.esTopicUrl || '').trim());
    const ul = $('#btnUpdatePosts');
    if (ul) ul.classList.toggle('hidden', !((S.post.esTopicUrl || '').trim() || (S.post.patreonPostUrl || '').trim()));
    const host = $('#checklist');
    host.innerHTML = '';
    checks(b, blocked).forEach((c) => host.appendChild(el('div', { class: c.cls }, c.txt,
      c.action ? el('button', { class: 'btn small cc-act', onclick: c.action.fn }, c.action.label) : null)));
  }
  const guardBlocked = () => false; // content checks were removed: what gets posted is your call

  // ===========================================================================
  // Player
  // ===========================================================================
  let playerTime = 0, playing = false, loopRange = null, rafId = 0;

  function playerLayout() {
    const v = $('#mainVideo');
    const kind = clipKind();
    return { kind, L: R.layoutSize(kind, v, { height: 300, showGraph: true, strokerWidthRatio: settings.clip.strokerWidthRatio, overlay: S.overlay }) };
  }
  // preview clip layout: device over the video (default), beside it, or alone
  function clipKind() {
    if (!S.files.video) return 'sr6only';
    return settings.clip.device === 'side' ? 'side' : 'overlay';
  }
  function toonOpts() { return { ...(settings.toon || {}) }; }
  function deviceLabel() {
    const ax = axisNames();
    const name = settings.clip.stroker === 'sr6' ? 'SR6' : 'Stroker';
    return ax.length > 1 ? `${name} · ${ax.map((a) => F.AXIS_LABEL[a]).join(' ')}` : name;
  }

  // ---- device view (preset, sliders, drag on the player) ----
  function syncViewControls() {
    const v = S.view;
    $('#viewYaw').value = Math.round(v.yaw); $('#viewElev').value = Math.round(v.elev);
    $('#viewRoll').value = Math.round(v.roll || 0); $('#viewZoom').value = Math.round((v.zoom || 1) * 100);
    $('#viewText').textContent = `turn ${Math.round(v.yaw)}°, tilt ${Math.round(v.elev)}°, spin ${Math.round(v.roll || 0)}°, zoom ${Math.round((v.zoom || 1) * 100)}%`;
    const hit = Object.entries(AIR.SR6.VIEWS).find(([, p]) => Math.abs(p.yaw - v.yaw) < 0.5 && Math.abs(p.elev - v.elev) < 0.5 && Math.abs((p.roll || 0) - (v.roll || 0)) < 0.5);
    $('#viewPreset').value = hit ? hit[0] : 'custom';
  }
  function setView(v) {
    const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
    S.view = { yaw: wrap(v.yaw), elev: U.clamp(v.elev, -89, 89), roll: wrap(v.roll || 0), zoom: U.clamp(v.zoom || 1, 0.5, 3) };
    syncViewControls();
    drawPlayer();
  }
  function bindViewControls() {
    const sel = $('#viewPreset');
    sel.innerHTML = '';
    Object.entries(AIR.SR6.VIEWS).forEach(([k, p]) => sel.appendChild(el('option', { value: k }, p.label)));
    sel.appendChild(el('option', { value: 'custom' }, 'Custom (free rotate)'));
    sel.addEventListener('change', () => { const p = AIR.SR6.VIEWS[sel.value]; if (p) setView({ ...p, zoom: S.view.zoom }); });
    const slide = () => setView({ yaw: Number($('#viewYaw').value), elev: Number($('#viewElev').value), roll: Number($('#viewRoll').value), zoom: Number($('#viewZoom').value) / 100 });
    ['#viewYaw', '#viewElev', '#viewRoll', '#viewZoom'].forEach((id) => $(id).addEventListener('input', slide));
    $('#btnViewReset').addEventListener('click', () => setView({ ...settings.sr6View }));
    $('#btnViewDefault').addEventListener('click', async () => { settings.sr6View = { ...S.view }; settings.overlay = { ...S.overlay }; await persistSettings(); U.toast('Saved the device view and spot as the default', 'ok'); });
    // Mouse on the device in the player. Over the video: drag moves it (or
    // rotates, with the Rotate toggle or Alt), Shift+drag spins, wheel zooms,
    // Ctrl+wheel resizes. Beside the video: drag rotates.
    const c = $('#playerCanvas');
    let drag = null;
    const toCanvas = (e) => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height }; };
    const inDevice = (e) => {
      const { kind, L } = playerLayout();
      const p = toCanvas(e);
      if (kind === 'overlay') { const b = L.box; return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
      return p.x >= L.vw && p.y <= L.vh;
    };
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    // the AIR logo (or the name tag when the logo is off): move, resize and turn it on the picture
    // (handled before the device)
    AIR.Gizmo.bind(c, () => {
      if (!S.wm) return [];
      const { kind, L } = playerLayout();
      if (wmOpts('clip').on && AIR.Watermark.ready()) return [wmTarget('clip', kind === 'sr6only' ? L.W : L.vw, L.vh)];
      if (kind === 'overlay' && settings.creator) return [tagTarget(c.getContext('2d'), L.vw, L.vh)];
      return [];
    }, drawPlayer);
    c.addEventListener('mousedown', (e) => {
      if (!inDevice(e)) return;
      const overlay = playerLayout().kind === 'overlay';
      let mode = e.shiftKey || e.button === 2 ? 'spin' : 'rotate';
      if (overlay && mode === 'rotate') mode = (mouseMode === 'move') !== e.altKey ? 'move' : 'rotate';
      drag = { x: e.clientX, y: e.clientY, v: { ...S.view }, o: { ...S.overlay }, mode };
      c.style.cursor = mode === 'move' ? 'grabbing' : 'crosshair';
      e.preventDefault();
    });
    c.addEventListener('mousemove', (e) => {
      if (drag) return;
      const overlay = playerLayout().kind === 'overlay';
      c.style.cursor = inDevice(e) ? (overlay && (mouseMode === 'move') !== e.altKey ? 'grab' : 'crosshair') : '';
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.mode === 'move') {
        const r = c.getBoundingClientRect();
        const { L } = playerLayout();
        const sx = c.width / r.width, sy = c.height / r.height;
        S.overlay = { ...drag.o, x: U.clamp(drag.o.x + (dx * sx) / L.vw, 0, 1), y: U.clamp(drag.o.y + (dy * sy) / L.vh, 0, 1) };
        drawPlayer();
      } else if (drag.mode === 'spin') setView({ ...drag.v, roll: drag.v.roll + dx * 0.4 });
      else setView({ ...drag.v, yaw: drag.v.yaw - dx * 0.4, elev: drag.v.elev + dy * 0.3 });
    });
    window.addEventListener('mouseup', () => { if (drag) { drag = null; c.style.cursor = ''; syncOverlayControls(); } });
    c.addEventListener('wheel', (e) => {
      if (!inDevice(e)) return;
      e.preventDefault();
      const k = e.deltaY < 0 ? 1.06 : 1 / 1.06;
      if (e.ctrlKey && playerLayout().kind === 'overlay') { setOverlay({ size: (S.overlay.size || 0.85) * k }); return; }
      setView({ ...S.view, zoom: (S.view.zoom || 1) * k });
    }, { passive: false });
    c.addEventListener('dblclick', (e) => { if (inDevice(e)) setView({ ...settings.sr6View }); });
    $$('#mouseMode button').forEach((b) => b.addEventListener('click', () => { mouseMode = b.dataset.v; syncOverlayControls(); }));
    $('#overlaySize').addEventListener('input', () => setOverlay({ size: Number($('#overlaySize').value) / 100 }));
    $('#btnOverlayReset').addEventListener('click', () => setOverlay({ ...settings.overlay }));
    syncViewControls();
    syncOverlayControls();
  }
  let mouseMode = 'move';
  function setOverlay(o) {
    S.overlay = { ...S.overlay, ...o };
    S.overlay.size = U.clamp(S.overlay.size || 0.85, 0.25, 1.2);
    syncOverlayControls();
    drawPlayer();
  }
  function syncOverlayControls() {
    if (!$('#overlaySize') || !S.overlay) return;
    const over = clipKind() === 'overlay';
    $('.overlay-row').classList.toggle('disabled', !over);
    $('#overlaySize').value = Math.round((S.overlay.size || 0.85) * 100);
    $$('#mouseMode button').forEach((b) => b.classList.toggle('active', b.dataset.v === mouseMode));
    $('#mouseHelp').textContent = over
      ? (mouseMode === 'move'
        ? 'Drag the device in the player to move it out of the action, Alt+drag to rotate, Shift+drag to spin, wheel to zoom, Ctrl+wheel to resize, double-click to reset the view.'
        : 'Drag the device in the player to rotate it, Alt+drag to move it, Shift+drag to spin, wheel to zoom, Ctrl+wheel to resize, double-click to reset the view.')
      : 'Drag the device in the player to rotate it, Shift+drag to spin, wheel to zoom, double-click to reset.';
    $('#mouseHelp').textContent += ' The logo (or your name tag when it\'s off): drag it to move, drag a corner to resize, drag the round handle to turn it (Shift: 15° steps), double-click to level it.';
  }

  function drawPlayer() {
    syncPlayerLayout();
    const c = $('#playerCanvas');
    const v = $('#mainVideo');
    const { kind, L } = playerLayout();
    if (c.width !== L.W || c.height !== L.H) { c.width = L.W; c.height = L.H; }
    const t = S.files.video ? v.currentTime || 0 : playerTime;
    R.drawComposite(c.getContext('2d'), kind, v, viewAxes(), t, L, { stroker: settings.clip.stroker, view: S.view, label: deviceLabel(), watermark: settings.creator, toon: toonOpts(), twistMarker: settings.clip.twistMarker || 'auto', depth: settings.clip.depthGauge || 'all', editBox: AIR.Gizmo.hsFor(c), wm: wmOpts('clip'), tagPos: S.wm && S.wm.tag });
    $('#timeLabel').textContent = U.fmtTime(t, true);
    drawTimeline();
    if (S.durationSec && document.activeElement !== $('#scrub')) $('#scrub').value = Math.round((t / S.durationSec) * 1000);
  }
  function tick(ts) {
    if (!playing) return;
    const v = $('#mainVideo');
    if (loopRange && !S.clips.includes(loopRange)) stopLoop(); // the clip was removed (or another video loaded)
    if (!S.files.video) {
      if (!tick.last) tick.last = ts;
      playerTime += (ts - tick.last) / 1000;
      tick.last = ts;
      if (loopRange && playerTime >= loopRange.end) playerTime = loopRange.start;
      if (playerTime > S.durationSec) playerTime = 0;
    } else if (loopRange && (v.currentTime >= loopRange.end || v.currentTime < loopRange.start - 0.3)) {
      v.currentTime = loopRange.start;
    }
    drawPlayer();
    rafId = requestAnimationFrame(tick);
  }
  function togglePlay(force) {
    const v = $('#mainVideo');
    playing = typeof force === 'boolean' ? force : !playing;
    $('#btnPlay').textContent = playing ? '❚❚' : '▶';
    tick.last = 0;
    if (playing) { if (S.files.video) v.play().catch(() => {}); cancelAnimationFrame(rafId); rafId = requestAnimationFrame(tick); }
    else { v.pause(); cancelAnimationFrame(rafId); drawPlayer(); }
  }
  // plays a clip over and over (the clip itself, so trimming or moving it changes the loop as it plays),
  // to see whether the preview loops nicely before rendering it
  function playClip(c) {
    loopRange = c;
    const v = $('#mainVideo');
    if (S.files.video) v.currentTime = c.start; else playerTime = c.start;
    togglePlay(true);
    showLoop();
  }
  function stopLoop() { loopRange = null; showLoop(); }
  function showLoop() {
    const n = $('#loopNote');
    if (!n) return;
    const i = loopRange ? S.clips.indexOf(loopRange) : -1;
    n.classList.toggle('hidden', i < 0);
    n.innerHTML = '';
    if (i < 0) return;
    n.appendChild(el('span', {}, `Looping clip #${i + 1} (${(loopRange.end - loopRange.start).toFixed(1)} s)`));
    n.appendChild(el('button', { class: 'link', title: 'Stop looping (keeps playing)', onclick: stopLoop }, '×'));
  }

  // ===========================================================================
  // Clips
  // ===========================================================================
  let clipSeq = 1;
  const TIDES_ENOUGH = 3; // this many Tides preview spots = no extra suggestions
  function findClips(replaceAuto) {
    if (!S.axes.stroke && !Object.keys(S.axes).length) { S.clips = []; return; }
    const len = settings.clip.seconds;
    const mk = [];
    Object.values(S.axes).forEach((ax) => F.markers(ax.metadata, len).forEach((m) => { if (!mk.some((x) => Math.abs(x.start - m.start) < 0.05)) mk.push(m); }));
    // 3 or more preview spots picked in Funscript Tides: use only those
    const tidesCount = mk.filter((m) => m.source === 'tides').length;
    // the app's own suggestions never sit on top of a marked spot
    const autos = tidesCount >= TIDES_ENOUGH ? [] : F.findHighAction(S.axes, S.durationSec, len, settings.clip.count + mk.length * 2)
      .filter((a) => !mk.some((m) => a.start < m.end && a.end > m.start)).slice(0, settings.clip.count);
    const keep = replaceAuto ? S.clips.filter((c) => c.source !== 'auto') : [];
    const existingStarts = new Set(keep.map((c) => Math.round(c.start * 10)));
    const fresh = [...mk, ...autos].filter((c) => !existingStarts.has(Math.round(c.start * 10)))
      .map((c) => ({ ...c, id: clipSeq++, include: true, isThumb: false, end: Math.min(c.end, S.durationSec || c.end) }));
    S.clips = [...keep, ...fresh].sort((a, b) => a.start - b.start);
    if (!S.clips.some((c) => c.isThumb) && S.clips.length) {
      const best = S.clips.find((c) => c.source !== 'auto') || S.clips.slice().sort((a, b) => (b.score || 0) - (a.score || 0))[0];
      best.isThumb = true;
    }
    $('#markerNote').textContent = tidesCount >= TIDES_ENOUGH
      ? `${tidesCount} preview spots from Funscript Tides (purple), so no extra suggestions were added`
      : mk.length ? `${mk.length} marker(s) from Funscript Tides / chapters (Tides spots are purple, the app's suggestions blue)` : 'Tip: mark clips in Funscript Tides (metadata.previewClips) and they show up here';
    clipThumbsDirty = true;
    if (replaceAuto) refreshAll();
  }
  function addClipAtPlayhead() {
    const v = $('#mainVideo');
    const t = S.files.video ? v.currentTime : playerTime;
    const len = settings.clip.seconds;
    S.clips.push({ id: clipSeq++, start: Math.max(0, t), end: Math.min(S.durationSec || t + len, t + len), score: null, source: 'manual', include: true, isThumb: !S.clips.length });
    S.clips.sort((a, b) => a.start - b.start);
    clipThumbsDirty = true;
    refreshAll();
  }

  let thumbVideo = null, clipThumbsDirty = true, thumbBusy = false;
  const clipThumbCache = new Map();
  async function makeClipThumbs() {
    if (thumbBusy || !S.files.video) return;
    thumbBusy = true;
    try {
      if (!thumbVideo || thumbVideo._path !== S.files.video) {
        if (thumbVideo) thumbVideo.remove();
        thumbVideo = await R.loadVideo(S.files.video);
        thumbVideo._path = S.files.video;
      }
      let made = 0;
      for (const c of S.clips) {
        const key = S.files.video + '|' + (c.start + c.end) / 2;
        if (clipThumbCache.has(key)) continue;
        made++;
        await R.seek(thumbVideo, (c.start + c.end) / 2);
        const cv = document.createElement('canvas');
        cv.width = 192; cv.height = 108;
        const s = Math.max(192 / thumbVideo.videoWidth, 108 / thumbVideo.videoHeight);
        cv.getContext('2d').drawImage(thumbVideo, (192 - thumbVideo.videoWidth * s) / 2, (108 - thumbVideo.videoHeight * s) / 2, thumbVideo.videoWidth * s, thumbVideo.videoHeight * s);
        clipThumbCache.set(key, cv.toDataURL('image/jpeg', 0.7));
        const img = $(`#clipimg-${c.id}`);
        if (img) img.src = clipThumbCache.get(key);
        $$(`.order-img-${c.id}`).forEach((i) => { if (!i.dataset.rendered) i.src = clipThumbCache.get(key); });
      }
      // clips not rendered yet show these stills in the post previews
      if (made && S.clips.some((c) => c.include && !c.rendered)) setTimeout(refreshAll, 0);
    } catch { /* thumbnails are optional */ } finally { thumbBusy = false; }
  }

  // ---- clip timeline (the script with the clips on it) ----
  let timeline = null;
  function playerNow() { const v = $('#mainVideo'); return S.files.video ? v.currentTime || 0 : playerTime; }
  function clipEdited(c) {
    c.rendered = null; // its file no longer matches: render again
    if (c.source === 'auto') c.source = 'adjusted';
    S.clips.sort((a, b) => a.start - b.start);
    clipThumbsDirty = true;
    refreshAll();
  }
  function bindTimeline() {
    const c = $('#clipTimeline');
    timeline = AIR.ClipTimeline.create({
      canvas: c,
      getState: () => ({
        duration: S.durationSec || 0,
        lanes: (() => { const ax = viewAxes(); return F.AXIS_ORDER.filter((a) => ax[a]).map((a) => ({ label: F.AXIS_LABEL[a] || a, actions: ax[a].actions || [] })); })(),
        clips: S.clips, selId: S.selClip, time: playerNow()
      }),
      tagOf: (cl) => clipSetLabel(cl),
      onSelect: (cl) => { S.selClip = cl.id; renderClipList(); drawPlayer(); },
      // a click on a clip loops it in the player
      onPick: (cl) => playClip(cl),
      onChange: (cl) => { clipEdited(cl); if (loopRange === cl) { const v = $('#mainVideo'); if (S.files.video) v.currentTime = cl.start; else playerTime = cl.start; showLoop(); } },
      onSeek: (t) => {
        loopRange = null; showLoop();
        if (S.files.video) $('#mainVideo').currentTime = Math.max(0, t); else playerTime = Math.max(0, t);
        setTimeout(drawPlayer, 60);
      },
      onAdd: (t) => {
        const len = settings.clip.seconds || 6, dur = S.durationSec || t + len;
        const start = Math.max(0, Math.min(dur - len, t - len / 2));
        const cl = { id: clipSeq++, start, end: Math.min(dur, start + len), score: null, source: 'manual', include: true, isThumb: !S.clips.length };
        S.clips.push(cl);
        S.selClip = cl.id;
        clipEdited(cl);
      },
      onDelete: (cl) => {
        S.clips = S.clips.filter((x) => x !== cl);
        if (cl.isThumb && S.clips.length) S.clips[0].isThumb = true;
        if (S.selClip === cl.id) S.selClip = null;
        refreshAll();
      },
      onPlay: (cl) => playClip(cl)
    });
  }
  function drawTimeline() {
    if (!timeline) return;
    const c = $('#clipTimeline');
    const n = Math.max(1, axisNames().length);
    const h = 32 + Math.max(1, n) * (n > 2 ? 30 : 42);
    if (c.style.height !== h + 'px') c.style.height = h + 'px';
    timeline.draw();
  }

  function renderClipList() {
    const host = $('#clipList');
    host.innerHTML = '';
    loadThumbFrame(false);
    { const h = $('#clipSetHint'); if (h) h.classList.toggle('hidden', scriptVersions().length < 2 || !S.clips.length); }
    setLayoutNote();
    if (!S.clips.length) { host.appendChild(el('div', { class: 'muted small' }, 'Load a funscript to find clips.')); return; }
    S.clips.forEach((c, idx) => {
      const key = S.files.video + '|' + (c.start + c.end) / 2;
      const img = el('img', { id: 'clipimg-' + c.id, src: clipThumbCache.get(key) || '' });
      const sIn = el('input', { value: U.fmtTime(c.start, true), title: 'Start' });
      const eIn = el('input', { value: U.fmtTime(c.end, true), title: 'End' });
      const upd = () => { const s = U.parseTime(sIn.value), e = U.parseTime(eIn.value); if (isFinite(s) && isFinite(e) && e > s) { c.start = s; c.end = e; c.rendered = null; clipThumbsDirty = true; refreshAll(); } };
      sIn.addEventListener('change', upd); eIn.addEventListener('change', upd);
      const badges = el('div', { class: 'badges' },
        el('span', { class: 'badge' + (c.source === 'tides' ? ' tides' : ' topics') }, c.source === 'auto' ? 'auto' : c.source === 'tides' ? 'Tides' : c.source),
        c.score != null ? el('span', { class: 'badge' }, `${c.score} u/s`) : null,
        c.label ? el('span', { class: 'badge' }, c.label) : null,
        c.rendered ? el('span', { class: 'badge ' + (c.rendered.size > 8 * 1048576 ? 'big' : 'done'), title: c.rendered.path }, `${c.rendered.format} · ${U.fmtBytes(c.rendered.size)}`) : null);
      const inc = el('input', { type: 'checkbox', checked: c.include, title: 'Use in post' });
      inc.addEventListener('change', () => { c.include = inc.checked; refreshAll(); });
      const th = el('input', { type: 'radio', name: 'thumbclip', checked: c.isThumb, title: 'Use for the topic thumbnail' });
      th.addEventListener('change', () => { S.clips.forEach((x) => { x.isThumb = x === c; }); refreshAll(); });
      // which set of funscripts this preview shows (only with two or more sets)
      const vers = scriptVersions();
      let setPick = null;
      if (vers.length > 1) {
        const cur = clipVer(c) == null ? vers[0].key : c.ver;
        setPick = el('select', { class: 'clip-set', title: 'The set of funscripts this preview shows (e.g. the person on the left or on the right). Pick another set to render this preview with it.' },
          ...vers.map((g) => el('option', { value: g.key, selected: g.key === cur, title: g.label || '' }, setName(g))));
        setPick.addEventListener('change', () => { c.ver = setPick.value; c.rendered = null; S.selClip = c.id; refreshAll(); drawPlayer(); });
      }
      host.appendChild(el('div', { class: 'clip' + (c.source === 'tides' ? ' from-tides' : '') + (c.include ? '' : ' off') + (c.id === S.selClip ? ' sel' : ''), onclick: (ev) => { if (ev.target.closest('input,button,label,select')) return; S.selClip = c.id; renderClipList(); drawPlayer(); } }, img,
        el('div', { class: 'meta' }, el('div', { class: 'times' }, el('b', {}, '#' + (idx + 1)), sIn, '→', eIn,
          el('button', { class: 'btn small', onclick: () => playClip(c), title: 'Play in the player above' }, '▶')), badges,
          setPick ? el('div', { class: 'clip-set-row small' }, el('span', { class: 'muted' }, 'Set'), setPick,
            el('button', { class: 'btn ghost tiny', title: 'Add a copy of this clip that uses the next set, so this moment gets a preview for each set', onclick: () => clipForOtherSet(c) }, '+ other set')) : null),
        el('div', { class: 'acts' },
          el('label', { class: 'inline small' }, inc, 'post'),
          el('label', { class: 'inline small' }, th, 'thumb'),
          el('button', { class: 'btn ghost small', onclick: () => { S.clips = S.clips.filter((x) => x !== c); refreshAll(); } }, 'remove'))));
    });
    renderClipOrder();
    if (clipThumbsDirty) { clipThumbsDirty = false; makeClipThumbs(); }
    drawTimeline();
  }
  // ---- the order the previews go in the post: drag the pictures ----
  function renderClipOrder() {
    const host = $('#clipOrder');
    if (!host) return;
    host.innerHTML = '';
    const list = postClips();
    if (list.length < 2) { host.classList.add('hidden'); return; }
    host.classList.remove('hidden');
    const featured = (settings.clip.postLayout || 'featured') === 'featured';
    const custom = list.some((c) => c.pos != null);
    host.appendChild(el('div', { class: 'row small' }, el('b', {}, 'Order in the post'),
      el('span', { class: 'muted' }, featured ? 'drag a picture to move it; the first one is shown large' : 'drag a picture to move it'),
      el('span', { style: { flex: '1' } }),
      custom ? el('button', { class: 'btn ghost small', title: 'Back to the order they have in the video', onclick: () => { S.clips.forEach((c) => { delete c.pos; }); refreshAll(); } }, 'Timeline order') : null));
    const strip = el('div', { class: 'clip-order' });
    let dragId = null;
    const move = (fromId, toId, after) => {
      const ids = list.map((c) => c.id).filter((id) => id !== fromId);
      let at = ids.indexOf(toId);
      if (at < 0) at = ids.length; else if (after) at++;
      ids.splice(at, 0, fromId);
      ids.forEach((id, i) => { const c = S.clips.find((x) => x.id === id); if (c) c.pos = i; });
      refreshAll();
    };
    list.forEach((c, i) => {
      const idx = S.clips.indexOf(c) + 1;
      const still = clipThumbCache.get(S.files.video + '|' + (c.start + c.end) / 2) || '';
      const src = c.rendered && c.rendered.path ? U.mediaUrl(c.rendered.path) + '?v=' + (c.rendered.size || 0) : still;
      const img = el('img', { class: 'order-img-' + c.id, src, draggable: 'false', alt: '' });
      if (c.rendered && c.rendered.path) img.dataset.rendered = '1';
      const item = el('div', { class: 'clip-order-item' + (i === 0 && featured ? ' big' : ''), draggable: 'true', title: `Clip #${idx} (${U.fmtTime(c.start)} to ${U.fmtTime(c.end)})` },
        img, el('div', { class: 'small' }, el('b', {}, String(i + 1)), el('span', { class: 'muted' }, ` · clip #${idx} · ${U.fmtTime(c.start)}${clipSetLabel(c) ? ' · ' + clipSetLabel(c) : ''}`), i === 0 && featured ? el('span', { class: 'badge done' }, 'large') : null),
        el('div', { class: 'clip-order-btns' },
          el('button', { class: 'btn ghost tiny', title: 'Earlier in the post', disabled: i === 0, onclick: () => move(c.id, list[i - 1].id, false) }, '◀'),
          el('button', { class: 'btn ghost tiny', title: 'Make it the first (large) one', disabled: i === 0, onclick: () => move(c.id, list[0].id, false) }, 'First'),
          el('button', { class: 'btn ghost tiny', title: 'Later in the post', disabled: i === list.length - 1, onclick: () => move(c.id, list[i + 1].id, true) }, '▶')));
      item.addEventListener('dragstart', (e) => { dragId = c.id; item.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(c.id)); });
      item.addEventListener('dragend', () => { dragId = null; item.classList.remove('dragging'); strip.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after')); });
      item.addEventListener('dragover', (e) => {
        if (dragId == null || dragId === c.id) return;
        e.preventDefault();
        const r = item.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
        item.classList.toggle('drop-after', after); item.classList.toggle('drop-before', !after);
      });
      item.addEventListener('dragleave', () => item.classList.remove('drop-before', 'drop-after'));
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = dragId != null ? dragId : Number(e.dataTransfer.getData('text/plain'));
        const r = item.getBoundingClientRect();
        if (from != null && from !== c.id) move(from, c.id, e.clientX > r.left + r.width / 2);
      });
      strip.appendChild(item);
    });
    host.appendChild(strip);
  }

  // ===========================================================================
  // Rendering media
  // ===========================================================================
  let renderJob = null;
  // A render key: everything that goes into the file (times, set, script actions, look, sizes,
  // format). A preview whose key is the same as its file's is kept as it is, so after fixing one
  // clip only that one renders again (the others only change their number when the order changed).
  const axesSig = (axes) => strHash(Object.entries(axes || {}).map(([n, a]) => n + ':' + ((a && a.actions) || []).map((x) => x.at + ',' + x.pos).join(';')).join('|'));
  const jobSig = (job) => {
    const { axes, cancel, onProgress, outPath, ffmpeg, ...rest } = job;
    let json = '';
    try { json = JSON.stringify(rest); } catch { json = String(Math.random()); }
    return strHash(json) + '.' + axesSig(axes) + '.' + U.ext(outPath || '');
  };
  // opts.all: render every preview again
  async function renderMedia(opts = {}) {
    if (guardBlocked()) return;
    if (!Object.keys(S.axes).length) { U.toast('Load a funscript first', 'warn'); return; }
    const all = !!(opts && opts.all === true);
    const sel = postClips(); // file numbers follow the order in the post
    const thumbClip = S.clips.find((c) => c.isThumb) || sel[0];
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) { U.toast('ffmpeg not found. Set its path in Settings (or run "npm install" so the bundled copy is downloaded).', 'err', 7000); return; }
    renderJob = { cancelled: false };
    const prog = $('#renderProgress'), bar = prog.firstElementChild;
    prog.classList.remove('hidden'); $('#btnCancelRender').classList.remove('hidden'); $('#btnRender').disabled = true; $('#btnRenderAll').disabled = true;
    const cs = settings.clip;
    const common = { videoPath: S.files.video, axes: S.axes, ffmpeg: settings.ffmpegPath, cancel: renderJob };
    const label = deviceLabel();
    const jobFor = (c, name) => {
      useSetLayout(setKeyOf(c));
      return { ...common, axes: clipAxes(c), start: c.start, end: c.end, kind: clipKind(), fps: cs.fps, format: cs.format, quality: cs.quality,
        outPath: U.join(S.outputDir, name), opts: { height: cs.height, showGraph: cs.showGraph, strokerWidthRatio: cs.strokerWidthRatio, stroker: cs.stroker, label, watermark: settings.creator, view: S.view, overlay: S.overlay, toon: toonOpts(), twistMarker: settings.clip.twistMarker || 'auto', depth: settings.clip.depthGauge || 'all', wm: wmOpts('clip'), tagPos: S.wm && S.wm.tag } };
    };
    try {
      // which previews can stay: same key and the file is still there
      const plan = [];
      let n = 1;
      for (const c of sel) {
        const name = `preview_${n}.${cs.format}`;
        const job = jobFor(c, name);
        const sig = jobSig(job);
        const old = c.rendered;
        const keep = !all && old && old.path && old.sig === sig && (await api.exists(old.path));
        plan.push({ c, name, job, sig, keep: keep ? old : null });
        n++;
      }
      // a kept preview that moves to another number: its bytes are read now, before a new render takes its old name
      for (const x of plan) {
        if (x.keep && U.basename(x.keep.path) !== x.name) {
          x.bytes = await api.readBinary(x.keep.path);
          if (!x.bytes) x.keep = null;
        }
      }
      const todo = plan.filter((x) => !x.keep);
      const thumbSame = !all && thumbClip && thumbIsCurrent(thumbClip);
      const sr6 = S.patreon.mediaType === 'sr6' && (thumbClip || sel[0]);
      const tlOld = S.media.timelapse;
      const tlTodo = timelapseOn() && (all || !tlOld || !tlOld.path || tlOld.sig !== S.timelapse.sig || !(await api.exists(tlOld.path)));
      const steps = todo.length + (thumbClip && !thumbSame ? 1 : 0) + 1 + (sr6 ? 1 : 0) + (tlTodo ? 1 : 0);
      let done = 0;
      const setP = (f) => { bar.style.width = Math.round(((done + f) / Math.max(1, steps)) * 100) + '%'; };
      S.media.previews = [];
      S.clips.forEach((c) => { if (!plan.some((x) => x.c === c)) c.rendered = null; }); // not in the post: its file number is gone
      // until its file is (re)written under its number, a clip has none (so a cancel never leaves one pointing at another's file)
      for (const x of plan) if (!x.keep || x.bytes) x.c.rendered = null;
      const writeKept = async () => {
        for (const x of plan) {
          if (!x.keep || !x.bytes || x.written) continue;
          const w = await api.writeBinary(U.join(S.outputDir, x.name), x.bytes);
          x.c.rendered = { ...x.keep, path: w.path, size: w.size || x.keep.size, sig: x.sig };
          S.uploads[x.name] = U.mediaUrl(w.path) + '?v=' + Date.now();
          x.written = true;
        }
      };
      renderJob.writeKept = writeKept;
      let k = 1;
      for (const x of plan) {
        if (x.keep) continue;
        $('#renderNote').textContent = `Rendering preview ${x.name.match(/\d+/)[0]} (${k} of ${todo.length}${plan.length > todo.length ? `; ${plan.length - todo.length} unchanged kept` : ''})…`;
        x.job = jobFor(x.c, x.name); // its set's layout again (another clip's may be live now)
        const r = await R.renderClip({ ...x.job, onProgress: setP });
        x.c.rendered = { ...r, sig: x.sig };
        done++; k++;
      }
      // the kept ones under their (new) numbers
      await writeKept();
      for (const x of plan) if (x.keep && !x.bytes) x.c.rendered = { ...x.keep, sig: x.sig };
      for (const x of plan) {
        S.media.previews.push({ ...x.c.rendered, name: x.name });
        if (!x.keep) S.uploads[x.name] = U.mediaUrl(x.c.rendered.path) + '?v=' + Date.now();
        else if (!S.uploads[x.name]) S.uploads[x.name] = U.mediaUrl(x.c.rendered.path) + '?v=' + Date.now();
      }
      if (thumbClip && !thumbSame) {
        $('#renderNote').textContent = 'Rendering topic thumbnail…';
        useSetLayout(setKeyOf(thumbClip));
        await renderThumb(thumbClip, { ...common, axes: clipAxes(thumbClip), onProgress: setP });
        drawThumbCrop();
        done++;
      }
      $('#renderNote').textContent = 'Saving speed lines…';
      await makeSpeedGraphs(true);
      if (!S.media.sourceThumb && S.source.url) await makeSourceThumb(false);
      done++;
      if (sr6) {
        const c = thumbClip || sel[0];
        const name = 'patreon_sr6.gif';
        useSetLayout(setKeyOf(c));
        const job = { ...common, axes: clipAxes(c), start: c.start, end: c.end, kind: 'sr6only', fps: Math.min(cs.fps, 15), format: 'gif', quality: 70,
          outPath: U.join(S.outputDir, name), opts: { height: 320, showGraph: true, stroker: cs.stroker, label, watermark: settings.creator, view: S.view, toon: toonOpts(), twistMarker: settings.clip.twistMarker || 'auto', depth: settings.clip.depthGauge || 'all', wm: wmOpts('patreon') } };
        const sig = jobSig(job);
        const old = S.media.patreonImage;
        if (all || !old || old.sig !== sig || old.name !== name || !(await api.exists(old.path))) {
          $('#renderNote').textContent = 'Rendering Patreon SR6 animation…';
          const r = await R.renderClip({ ...job, onProgress: setP });
          S.media.patreonImage = { ...r, name, sig };
          S.uploads[name] = U.mediaUrl(r.path) + '?v=' + Date.now();
        }
        done++;
      }
      if (tlTodo) {
        $('#renderNote').textContent = 'Rendering the editing timelapse…';
        await renderTimelapse(setP);
        done++;
      }
      setP(0);
      if (S.remake) Object.assign(S.remake.made, { previews: sel.length > 0, thumb: S.remake.made.thumb || !!thumbClip, patreon: S.remake.made.patreon || S.patreon.mediaType === 'sr6' });
      const kept = plan.length - todo.length;
      const what = kept ? `${todo.length ? `Rendered ${todo.length} preview${todo.length === 1 ? '' : 's'}; ` : 'No preview changed; '}kept ${kept} unchanged (Render all again redoes every one). ` : '';
      $('#renderNote').textContent = what + (S.remake ? 'Done. Use "Send to the Edit tab" at the top when they look right.' : 'Done. Files are in the post folder.');
      U.toast(kept ? `Media rendered (${todo.length} new, ${kept} kept)` : 'Media rendered', 'ok');
    } catch (err) {
      // the unchanged previews still go under their numbers
      if (renderJob && renderJob.writeKept) await renderJob.writeKept().catch(() => null);
      $('#renderNote').textContent = err.message === 'Cancelled' ? 'Cancelled.' : 'Render failed: ' + err.message;
      if (err.message !== 'Cancelled') U.toast('Render failed: ' + err.message, 'err', 8000);
    } finally {
      renderJob = null;
      prog.classList.add('hidden'); bar.style.width = '0'; $('#btnCancelRender').classList.add('hidden'); $('#btnRender').disabled = false; $('#btnRenderAll').disabled = false;
      drawPlayer(); // back to the player's set
      refreshAll();
    }
  }

  // ===========================================================================
  // Patreon blur editor
  // ===========================================================================
  let blurVideo = null;
  const rawFrame = document.createElement('canvas');  // the video frame as it is
  const frameCanvas = document.createElement('canvas'); // the frame in the Patreon picture's shape
  const rawFrame2 = document.createElement('canvas'); // the second frame (two pictures, split)
  // two pictures in the Patreon picture (e.g. two moments that show different characters), split by a line
  // or a soft blend you can turn and move: { on, frame (0..1 of the video), angle, pos, gap, edge, blend, b: { x, y, zoom } }
  const ptTwo = () => { const t = S.patreon.two || {}; return { on: false, frame: null, angle: 0, pos: 0.5, gap: 3, edge: 'line', blend: 12, ...t, b: { x: 0.5, y: 0.5, zoom: 1, ...(t.b || {}) } }; };
  const ptTwoOn = () => !!(ptTwo().on && rawFrame2.width);

  // ---- Patreon picture shape: vertical videos become landscape ----
  const ASPECTS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1 };
  function ptShape() {
    const s = { aspect: 'auto', fit: 'blurfill', x: 0.5, y: 0.5, zoom: 1, ...(S.patreon.shape || {}) };
    let aspect = s.aspect;
    if (aspect === 'auto') aspect = rawFrame.height > rawFrame.width * 1.05 ? '16:9' : 'original';
    return { ...s, resolved: aspect };
  }
  function buildPatreonFrame() {
    if (!rawFrame.width) { frameCanvas.width = 0; return; }
    const s = ptShape();
    const ratio = ASPECTS[s.resolved];
    if (ptTwoOn()) {
      // the two frames, each framed in its part (the first with Fill / Zoom / the pan sliders, the second with its own)
      const W = ratio ? 1280 : rawFrame.width, H = ratio ? Math.round(1280 / ratio) : rawFrame.height;
      frameCanvas.width = W; frameCanvas.height = H;
      const ctx = frameCanvas.getContext('2d');
      ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, W, H);
      const t = ptTwo(), k = 200 / 640; // (the line and blend widths are set for the 640 px editor)
      R.drawSplit(ctx, { src: rawFrame, w: rawFrame.width, h: rawFrame.height }, { src: rawFrame2, w: rawFrame2.width, h: rawFrame2.height }, W, H,
        { on: true, angle: t.angle, pos: t.pos, gap: t.gap * k, edge: t.edge, blend: t.blend * k, style: 'straight' },
        { fit: s.fit, x: s.x, y: s.y, zoom: s.zoom }, { fit: s.fit, ...t.b }, 0);
    } else if (!ratio) {
      frameCanvas.width = rawFrame.width; frameCanvas.height = rawFrame.height;
      frameCanvas.getContext('2d').drawImage(rawFrame, 0, 0);
    } else {
      const W = 1280, H = Math.round(W / ratio);
      frameCanvas.width = W; frameCanvas.height = H;
      const ctx = frameCanvas.getContext('2d');
      ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, W, H);
      R.drawFramed(ctx, rawFrame, rawFrame.width, rawFrame.height, W, H, s);
    }
    syncPtShapeControls();
  }
  function syncPtShapeControls() {
    if (!$('#ptShape')) return;
    const s = ptShape();
    $('#ptShape').value = s.aspect;
    $('#ptFit').value = s.fit;
    $('#ptZoom').value = Math.round((s.zoom || 1) * 100);
    $('#ptPanX').value = Math.round(s.x * 100);
    $('#ptPanY').value = Math.round(s.y * 100);
    const reshaped = s.resolved !== 'original';
    $$('.pt-shape-more').forEach((e) => e.classList.toggle('hidden', !reshaped && !ptTwoOn()));
    syncPtTwoControls();
    $('#ptShapeNote').textContent = rawFrame.width ? `${frameCanvas.width}×${frameCanvas.height}${s.aspect === 'auto' && reshaped ? ' (vertical video, made landscape)' : ''}` : '';
  }
  function syncPtTwoControls() {
    if (!$('#ptTwoOn')) return;
    const t = ptTwo();
    $('#ptTwoOn').checked = !!t.on;
    $('#ptTwoCtl').classList.toggle('hidden', !t.on);
    $('#ptFrame2').value = Math.round((t.frame == null ? 0 : t.frame) * 1000);
    $('#ptTwoAngle').value = Math.round(t.angle); $('#ptTwoAngleV').textContent = `${Math.round(t.angle)}°`;
    $('#ptTwoPos').value = Math.round(t.pos * 100);
    $('#ptTwoBlend').checked = t.edge === 'blend';
    $('#ptTwoBlendRow').classList.toggle('hidden', t.edge !== 'blend');
    $('#ptTwoGapRow').classList.toggle('hidden', t.edge === 'blend');
    $('#ptTwoBlendW').value = t.blend; $('#ptTwoGap').value = t.gap;
    $('#ptTwoZoom').value = Math.round(t.b.zoom * 100); $('#ptTwoX').value = Math.round(t.b.x * 100); $('#ptTwoY').value = Math.round(t.b.y * 100);
    $('#ptFirstNote').classList.toggle('hidden', !t.on);
  }
  // regrab: a frame changed (seek the video again); else only the layout
  function ptTwoChanged(patch, regrab) {
    const t = ptTwo();
    S.patreon.two = { ...t, ...patch, b: { ...t.b, ...(patch.b || {}) } };
    S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage; // needs exporting again
    if (regrab) { grabBlurFrame(); return; }
    buildPatreonFrame(); drawBlurEditor(); refreshAll();
  }
  function ptShapeChanged(patch) {
    S.patreon.shape = { ...ptShape(), ...patch };
    delete S.patreon.shape.resolved;
    buildPatreonFrame();
    S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage; // needs exporting again
    drawBlurEditor(); refreshAll();
  }

  // ---- EroScripts thumbnail framing ----
  let thumbVideoEl = null, thumbVideoFor = '', thumbAt = -1;
  const thumbFrame = document.createElement('canvas');
  const thumbFrame2 = document.createElement('canvas'); // the second clip (a thumbnail with two clips)
  let thumbAt2 = -1, thumbActive = 'a'; // which part the Zoom slider moves
  const thumbCrop = () => ({ fit: 'cover', x: 0.5, y: 0.5, zoom: 1, ...(S.thumbCrop || {}) });
  // two clips in the thumbnail: { on, clip (the second clip's id), angle, pos, gap, b: { x, y, zoom } }
  const thumbSplit = () => { const sp = thumbCrop().split || {}; return { on: false, clip: null, angle: 0, pos: 0.5, gap: 3, style: 'straight', amp: 4, wavelen: 40, ripple: 16, edge: 'line', blend: 12, ...sp, b: { x: 0.5, y: 0.5, zoom: 1, ...(sp.b || {}) } }; };
  const thumbClip1 = () => S.clips.find((x) => x.isThumb) || S.clips.find((x) => x.include);
  // the second clip: the one picked, else the next clip in the post after the ★ one
  function thumbClip2() {
    const sp = thumbSplit(), c1 = thumbClip1();
    const picked = sp.clip != null ? S.clips.find((x) => x.id === sp.clip) : null;
    if (picked) return picked;
    const order = postClips().length ? postClips() : S.clips;
    return order.find((x) => x !== c1) || S.clips.find((x) => x !== c1) || null;
  }
  const splitOnNow = () => { const sp = thumbSplit(); return !!(sp.on && thumbClip2() && S.files.video); };
  // The thumbnail's own timing: each clip's window can be shifted (offA, split.offB, in seconds) without
  // moving the clip itself, e.g. to get two clips moving in step. -> { c1, a, len, c2, b, lenB } or null
  function thumbWin() {
    const c1 = thumbClip1();
    if (!c1) return null;
    const tc = settings.thumb || {}, dur = S.durationSec > 0 ? S.durationSec : Infinity;
    const len = Math.max(0.2, Math.min(c1.end, c1.start + (tc.seconds || 3)) - c1.start);
    const a = U.clamp(c1.start + (Number(thumbCrop().offA) || 0), 0, Math.max(0, dur - len));
    const c2 = splitOnNow() ? thumbClip2() : null;
    const lenB = c2 ? Math.max(0.2, c2.end - c2.start) : 0;
    const b = c2 ? U.clamp(c2.start + (Number(thumbSplit().offB) || 0), 0, Math.max(0, dur - lenB)) : 0;
    return { c1, a, len, c2, b, lenB };
  }
  async function loadThumbFrame(force) {
    const c = thumbClip1();
    const box = $('#thumbCropBox');
    if (!box) return;
    box.classList.toggle('hidden', !S.files.video || !c);
    if (!S.files.video || !c) return;
    const w = thumbWin();
    const at = w.a + Math.min(1, w.len / 2);
    const c2 = w.c2;
    const at2 = c2 ? w.b + Math.min(1, w.lenB / 2) : -1;
    if (!force && thumbVideoFor === S.files.video && Math.abs(thumbAt - at) < 0.01 && thumbFrame.width && (!c2 || (Math.abs(thumbAt2 - at2) < 0.01 && thumbFrame2.width))) { renderThumbSplitCtl(); return; }
    try {
      if (thumbVideoFor !== S.files.video) { if (thumbVideoEl) thumbVideoEl.remove(); thumbVideoEl = await R.loadVideo(S.files.video); thumbVideoFor = S.files.video; thumbAt2 = -1; }
      thumbAt = at;
      await R.seek(thumbVideoEl, at);
      thumbFrame.width = thumbVideoEl.videoWidth; thumbFrame.height = thumbVideoEl.videoHeight;
      thumbFrame.getContext('2d').drawImage(thumbVideoEl, 0, 0);
      if (c2) {
        thumbAt2 = at2;
        await R.seek(thumbVideoEl, at2);
        thumbFrame2.width = thumbVideoEl.videoWidth; thumbFrame2.height = thumbVideoEl.videoHeight;
        thumbFrame2.getContext('2d').drawImage(thumbVideoEl, 0, 0);
      }
      drawThumbCrop();
    } catch (err) { $('#thumbCropNote').textContent = 'Could not load the frame: ' + err.message; }
  }
  // the two-clip controls: on/off, the second clip, the line's turn, place and width
  function renderThumbSplitCtl() {
    const sp = thumbSplit(), on = $('#thumbSplitOn');
    if (!on) return;
    on.checked = !!sp.on;
    $('#thumbSplitCtl').classList.toggle('hidden', !sp.on);
    const sel = $('#thumbClip2'), c1 = thumbClip1(), c2 = thumbClip2();
    const order = [...postClips(), ...S.clips.filter((x) => !x.include)];
    const opts = order.map((c, i) => `${c.id}|${c.include ? '#' + (postClips().indexOf(c) + 1) : 'not in the post'} · ${U.fmtTime(c.start)} to ${U.fmtTime(c.end)}${c === c1 ? ' (★, also the first part)' : ''}`);
    const key = opts.join('\n');
    if (sel.dataset.key !== key) { sel.innerHTML = ''; for (const o of opts) { const at = o.indexOf('|'); sel.appendChild(el('option', { value: o.slice(0, at) }, o.slice(at + 1))); } sel.dataset.key = key; }
    sel.value = c2 ? String(c2.id) : '';
    $('#thumbSplitAngle').value = Math.round(sp.angle);
    $('#thumbSplitAngleV').textContent = `${Math.round(sp.angle)}°`;
    $('#thumbSplitPos').value = Math.round(sp.pos * 100);
    $('#thumbSplitGap').value = sp.gap;
    $('#thumbBlendOn').checked = sp.edge === 'blend';
    $('#thumbBlendRow').classList.toggle('hidden', sp.edge !== 'blend');
    $('#thumbGapRow').classList.toggle('hidden', sp.edge === 'blend');
    $('#thumbBlendW').value = sp.blend;
    $('#thumbWaveOn').checked = sp.style === 'wave';
    $('#thumbWaveCtl').classList.toggle('hidden', sp.style !== 'wave');
    $('#thumbWaveAmp').value = sp.amp; $('#thumbWaveLen').value = sp.wavelen; $('#thumbWaveRipple').value = sp.ripple;
    $('#thumbActive').textContent = sp.on ? (thumbActive === 'b' ? 'Zoom: second part' : 'Zoom: first part') : '';
  }
  function thumbSplitChanged(patch, reload) {
    const sp = thumbSplit();
    S.thumbCrop = { ...thumbCrop(), split: { ...sp, ...patch, b: { ...sp.b, ...(patch.b || {}) } } };
    if (reload) loadThumbFrame(true); else drawThumbCrop();
  }
  // a water-wave line moves in the editor as it will in the thumbnail (only while the box is on screen)
  let thumbPhase = 0, thumbWaveTimer = 0, thumbWaveLast = 0;
  function startThumbWave() {
    if (thumbWaveTimer) return;
    thumbWaveTimer = setInterval(() => {
      const cv = $('#thumbCropCanvas'), sp = thumbSplit();
      if (!cv || !splitOnNow() || sp.style !== 'wave') { clearInterval(thumbWaveTimer); thumbWaveTimer = 0; thumbPhase = 0; return; }
      const r = cv.getBoundingClientRect();
      if (thumbPlay || document.hidden || !r.width || r.bottom < 0 || r.top > innerHeight) { thumbWaveLast = 0; return; }
      const now = performance.now(), loop = (thumbCropForJob().split || {}).loop || 3;
      thumbPhase = (thumbPhase + (thumbWaveLast ? (now - thumbWaveLast) / 1000 : 0) / loop) % 1;
      thumbWaveLast = now;
      thumbWaveFrame = true;
      drawThumbCrop();
      thumbWaveFrame = false;
    }, 70);
  }
  let thumbWaveFrame = false; // a redraw for the moving wave only (the controls are left alone)
  // ---- the thumbnail playing in the editor, as it will look (both clips, the wave, the device, the logo) ----
  let thumbPlay = null; // { a, b (video players), raf, file }
  async function startThumbPlay() {
    if (thumbPlay || !S.files.video || !thumbWin()) return;
    const file = S.files.video;
    thumbPlay = { a: null, b: null, raf: 0, file, loading: true };
    const me = thumbPlay;
    renderThumbPlayBtn();
    try {
      me.a = await R.loadVideo(file);
      if (thumbPlay !== me) { me.a.remove(); return; }
      me.a.muted = true; me.a.loop = false;
      me.a.currentTime = thumbWin().a;
      me.a.play().catch(() => {});
    } catch (err) { stopThumbPlay(); U.toast('The preview could not play: ' + err.message, 'err'); return; }
    me.loading = false;
    renderThumbPlayBtn();
    const step = () => {
      if (thumbPlay !== me) return;
      const w = thumbWin(), cv = $('#thumbCropCanvas'), box = $('#thumbCropBox');
      if (!w || !cv || S.files.video !== me.file || box.classList.contains('hidden')) { stopThumbPlay(); return; }
      const r = cv.getBoundingClientRect();
      const seen = !document.hidden && r.width && r.bottom > 0 && r.top < innerHeight;
      const A = me.a;
      if (!seen) { if (!A.paused) A.pause(); if (me.b && !me.b.paused) me.b.pause(); me.raf = requestAnimationFrame(step); return; }
      // the first clip loops in its window; the second follows it, so both start together every loop
      if (me.restart || A.currentTime < w.a - 0.3 || A.currentTime >= w.a + w.len) { A.currentTime = w.a; me.restart = false; me.restartB = true; }
      if (A.paused) A.play().catch(() => {});
      const el = Math.max(0, A.currentTime - w.a);
      if (w.c2) {
        if (!me.b && !me.bLoading) {
          me.bLoading = true;
          R.loadVideo(me.file).then((v) => { if (thumbPlay !== me) { v.remove(); return; } v.muted = true; me.b = v; }).catch((e) => { me.bErr = e.message; }).finally(() => { me.bLoading = false; });
        }
        if (me.b) {
          const tB = w.b + (el % w.lenB);
          // put back in step only when it drifts (a seek in progress is left to finish)
          const drift = Math.abs(me.b.currentTime - tB);
          if (!me.b.seeking && (drift > 0.3 || (me.restartB && drift > 0.05))) { me.b.currentTime = tB; me.restartB = false; }
          if (me.b.paused) me.b.play().catch(() => {});
        }
      } else if (me.b && !me.b.paused) me.b.pause();
      thumbWaveFrame = true;
      drawThumbCrop();
      thumbWaveFrame = false;
      me.raf = requestAnimationFrame(step);
    };
    me.raf = requestAnimationFrame(step);
  }
  function stopThumbPlay() {
    const p = thumbPlay;
    thumbPlay = null;
    if (p) {
      cancelAnimationFrame(p.raf);
      for (const v of [p.a, p.b]) if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
    }
    renderThumbPlayBtn();
    drawThumbCrop();
  }
  function renderThumbPlayBtn() {
    const b = $('#btnThumbPlay');
    if (!b) return;
    b.textContent = thumbPlay ? (thumbPlay.loading ? 'Loading…' : '⏸ Stop preview') : '▶ Play preview';
    b.classList.toggle('on', !!thumbPlay);
  }
  // the handles on the split line: the dot in the middle moves it, the ring near its end turns it
  function drawSplitHandles(ctx, cv, g) {
    const hs = AIR.Gizmo.hsFor(cv), d = [-g.n[1], g.n[0]], R0 = Math.min(cv.width, cv.height) * 0.36;
    ctx.save();
    ctx.fillStyle = '#3ABEF9'; ctx.strokeStyle = '#08142a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(g.c[0], g.c[1], hs * 1.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(g.c[0] + d[0] * R0, g.c[1] + d[1] * R0, hs * 1.1, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#3ABEF9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  // the timing controls: where each clip's window starts (and how far it's shifted from its clip)
  function renderThumbTiming() {
    const w = thumbWin();
    if (!w || !$('#thumbOffAV')) return;
    const shift = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)} s`;
    $('#thumbOffAV').textContent = `${U.fmtTime(w.a, true)} (${shift(w.a - w.c1.start)})`;
    $('#thumbTimeB').classList.toggle('hidden', !w.c2);
    if (w.c2) $('#thumbOffBV').textContent = `${U.fmtTime(w.b, true)} (${shift(w.b - w.c2.start)})`;
  }
  function thumbShift(part, d) {
    if (part === 'b') {
      const v = d === 0 ? 0 : (Number(thumbSplit().offB) || 0) + d;
      const sp = thumbSplit();
      S.thumbCrop = { ...thumbCrop(), split: { ...sp, offB: Math.round(v * 1000) / 1000 } };
    } else {
      const v = d === 0 ? 0 : (Number(thumbCrop().offA) || 0) + d;
      S.thumbCrop = { ...thumbCrop(), offA: Math.round(v * 1000) / 1000 };
    }
    // kept within the video: the stored shift is what's really used
    const w = thumbWin();
    if (w) {
      S.thumbCrop.offA = Math.round((w.a - w.c1.start) * 1000) / 1000;
      if (w.c2) S.thumbCrop.split = { ...S.thumbCrop.split, offB: Math.round((w.b - w.c2.start) * 1000) / 1000 };
    }
    if (thumbPlay) { thumbPlay.restart = true; drawThumbCrop(); } else loadThumbFrame(true);
  }
  function drawThumbCrop() {
    const cv = $('#thumbCropCanvas');
    if (!cv) return;
    const tc = settings.thumb || { width: 200, height: 140 };
    const W = tc.width || 200, H = tc.height || 140;
    if (cv.width !== W * 2 || cv.height !== H * 2) { cv.width = W * 2; cv.height = H * 2; }
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, cv.width, cv.height);
    const sp = thumbSplit();
    const playing = thumbPlay && thumbPlay.a && thumbPlay.a.readyState >= 2;
    if (playing) {
      // exactly what the render draws, at the player's time (both clips, the wave, the device, the logo)
      const w = thumbWin(), A = thumbPlay.a;
      const job = thumbJob(w.c1, { axes: clipAxes(w.c1) });
      // the second clip's player (its still frame until that's ready)
      const B = !w.c2 ? null : thumbPlay.b && thumbPlay.b.readyState >= 2 ? thumbPlay.b : thumbFrame2.width ? thumbFrame2 : null;
      R.drawComposite(ctx, 'thumb', A, job.axes, A.currentTime, { W: cv.width, H: cv.height }, B ? { ...job.opts, video2: B } : job.opts);
      if (splitOnNow()) drawSplitHandles(ctx, cv, R.splitGeom(cv.width, cv.height, sp));
    } else if (splitOnNow() && thumbFrame.width && thumbFrame2.width) {
      const g = R.drawSplit(ctx, { src: thumbFrame, w: thumbFrame.width, h: thumbFrame.height }, { src: thumbFrame2, w: thumbFrame2.width, h: thumbFrame2.height }, cv.width, cv.height, sp, thumbCrop(), { fit: thumbCrop().fit, ...sp.b }, thumbPhase);
      if (sp.style === 'wave') startThumbWave();
      drawSplitHandles(ctx, cv, g);
    } else if (thumbFrame.width) R.drawFramed(ctx, thumbFrame, thumbFrame.width, thumbFrame.height, cv.width, cv.height, thumbCrop());
    const wo = S.wm ? wmOpts('thumb') : null;
    if (wo && wo.on && playing) {
      // the logo is in the picture already: only its handles
      const r = AIR.Watermark.box ? AIR.Watermark.box(cv.width, cv.height, wo.pos, wo.variant) : null;
      if (r) AIR.Gizmo.draw(ctx, r, { hs: AIR.Gizmo.hsFor(cv) });
    } else if (wo && wo.on) {
      const r = AIR.Watermark.draw(ctx, cv.width, cv.height, wo.pos, wo.variant, 0, wo.opacity);
      if (r) AIR.Gizmo.draw(ctx, r, { hs: AIR.Gizmo.hsFor(cv) });
    }
    if (thumbWaveFrame) return;
    renderThumbSplitCtl();
    renderThumbTiming();
    renderThumbPlayBtn();
    const t = thumbCrop();
    $('#thumbFit').value = t.fit;
    $('#thumbZoom').value = Math.round((splitOnNow() && thumbActive === 'b' ? sp.b.zoom : t.zoom) * 100);
    if ($('#wmThumbOn') && S.wm) $('#wmThumbOn').checked = !!S.wm.thumb.on;
    const stale = S.media.thumb && S.media.thumb.crop !== thumbKey();
    $('#thumbCropNote').textContent = stale ? 'Changed: click Update thumbnail (or render again) to use it' : '';
  }
  // what the thumbnail was made with (its framing and logo), to tell when it needs making again
  const thumbKey = () => JSON.stringify({ ...thumbCropForJob(), wm: S.wm && S.wm.thumb && S.wm.thumb.on ? [S.wm.variant, S.wm.thumb] : null });
  function thumbCropChanged(patch) {
    S.thumbCrop = { ...thumbCrop(), ...patch };
    drawThumbCrop();
  }
  async function renderThumbOnly() {
    if (guardBlocked()) return;
    const c = S.clips.find((x) => x.isThumb) || S.clips.find((x) => x.include);
    if (!c || !S.outputDir) { U.toast('Pick a ★ clip first', 'warn'); return; }
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) { U.toast('ffmpeg not found (Settings)', 'err', 6000); return; }
    $('#btnThumbRender').disabled = true;
    $('#thumbCropNote').textContent = 'Rendering the thumbnail…';
    useSetLayout(setKeyOf(c));
    try { await renderThumb(c, { videoPath: S.files.video, axes: clipAxes(c), ffmpeg: settings.ffmpegPath }); drawPlayer(); if (S.remake) S.remake.made.thumb = true; drawThumbCrop(); U.toast('Thumbnail updated', 'ok'); refreshAll(); }
    catch (err) { $('#thumbCropNote').textContent = 'Failed: ' + err.message; }
    finally { $('#btnThumbRender').disabled = false; }
  }
  function thumbCropForJob() {
    const t = thumbCrop();
    if (!splitOnNow()) { const { split, ...rest } = t; return rest; }
    const w = thumbWin(), c2 = w.c2, tc = settings.thumb || {};
    // the wave's loop: the thumbnail's own length in whole frames, so its last frame flows into the first
    const fps = tc.fps || 12;
    const sp = thumbSplit();
    const wave = sp.style === 'wave' ? { t0: w.a, loop: Math.max(1, Math.round(w.len * fps)) / fps } : { style: 'straight', amp: undefined, wavelen: undefined, ripple: undefined };
    return { ...t, split: { ...sp, ...wave, clip: c2.id, start2: w.b, len2: w.lenB } };
  }
  function thumbJob(thumbClip, common) {
    const tc = settings.thumb;
    const name = `thumbnail.${tc.format}`;
    const w = thumbClip === thumbClip1() ? thumbWin() : null;
    const start = w ? w.a : thumbClip.start, end = w ? w.a + w.len : Math.min(thumbClip.end, thumbClip.start + tc.seconds);
    return { ...common, start, end, kind: S.files.video ? 'thumb' : 'sr6only', fps: tc.fps, format: tc.format, quality: 65,
      outPath: U.join(S.outputDir, name), opts: { width: tc.width, height: tc.height, thumbStroker: !!tc.withStroker, thumbCrop: thumbCropForJob(), stroker: settings.clip.stroker, view: S.view, toon: toonOpts(), twistMarker: settings.clip.twistMarker || 'auto', depth: settings.clip.depthGauge || 'all', wm: S.wm ? wmOpts('thumb') : null } };
  }
  // the topic thumbnail on disk still matches its clip and look (checked in that clip's set layout)
  function thumbIsCurrent(thumbClip) {
    const t = S.media.thumb;
    if (!t || !t.sig || !t.path) return false;
    useSetLayout(setKeyOf(thumbClip));
    return t.sig === jobSig(thumbJob(thumbClip, { videoPath: S.files.video, axes: clipAxes(thumbClip), ffmpeg: settings.ffmpegPath }));
  }
  async function renderThumb(thumbClip, common) {
    const name = `thumbnail.${settings.thumb.format}`;
    const job = thumbJob(thumbClip, common);
    const r = await R.renderClip(job);
    S.media.thumb = { ...r, name, crop: thumbKey(), sig: jobSig(job) };
    S.uploads[name] = U.mediaUrl(r.path) + '?v=' + Date.now();
  }
  function bindThumbCrop() {
    const cv = $('#thumbCropCanvas');
    let dragT = null;
    // the AIR logo on the thumbnail: move, resize and turn it on the picture (before the framing drag)
    AIR.Gizmo.bind(cv, () => (S.wm && wmOpts('thumb').on && AIR.Watermark.ready() ? [wmTarget('thumb', cv.width, cv.height, drawThumbCrop)] : []), drawThumbCrop);
    $('#wmThumbOn').addEventListener('change', () => { if (!S.wm) return; S.wm.thumb.on = $('#wmThumbOn').checked; drawThumbCrop(); });
    // a point on the canvas in its own pixels
    const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
    // with two clips: what's under the pointer ('move' the line, 'turn' it, or part 'a' / 'b'), and that part's box
    const splitHit = (p) => {
      if (!splitOnNow() || !thumbFrame2.width) return { what: 'a' };
      const sp = thumbSplit(), g = R.splitGeom(cv.width, cv.height, sp);
      const hs = AIR.Gizmo.hsFor(cv), d = [-g.n[1], g.n[0]], R0 = Math.min(cv.width, cv.height) * 0.36;
      const near = (q, k) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= hs * k;
      if (near([g.c[0] + d[0] * R0, g.c[1] + d[1] * R0], 2)) return { what: 'turn', g };
      const waveH = sp.style === 'wave' ? (Number(sp.amp) || 0) * (cv.width / 200) : 0;
      if (near(g.c, 2) || Math.abs(g.side(p)) <= hs * 0.9 + waveH) return { what: 'move', g };
      const part = g.side(p) <= 0 ? 'a' : 'b';
      const pts = part === 'a' ? g.a : g.b;
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      return { what: part, box: { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } };
    };
    cv.addEventListener('mousedown', (e) => {
      const p = at(e), hit = splitHit(p), t = thumbCrop(), sp = thumbSplit();
      if (hit.what === 'a' || hit.what === 'b') thumbActive = hit.what;
      const crop = hit.what === 'b' ? sp.b : t;
      dragT = { sx: e.clientX, sy: e.clientY, x: crop.x, y: crop.y, hit, angle: sp.angle };
      renderThumbSplitCtl();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragT || !thumbFrame.width) return;
      const r = cv.getBoundingClientRect();
      const hit = dragT.hit;
      if (hit.what === 'move' || hit.what === 'turn') {
        const p = at(e), g = hit.g, W = cv.width, H = cv.height;
        if (hit.what === 'move') {
          // the line goes through the pointer (it keeps its turn)
          const ext = Math.abs(W * g.n[0]) + Math.abs(H * g.n[1]);
          const off = (p[0] - W / 2) * g.n[0] + (p[1] - H / 2) * g.n[1];
          thumbSplitChanged({ pos: U.clamp(off / ext + 0.5, 0.1, 0.9) });
        } else {
          // the line turns about its middle to point at the pointer (Shift: 15° steps); the parts keep their sides
          let deg = (Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) * 180) / Math.PI - 90;
          while (deg - dragT.angle > 90) deg -= 180;
          while (deg - dragT.angle < -90) deg += 180;
          if (e.shiftKey) deg = Math.round(deg / 15) * 15;
          thumbSplitChanged({ angle: U.clamp(Math.round(deg), -90, 90) });
        }
        return;
      }
      const isB = hit.what === 'b';
      const f = isB ? thumbFrame2 : thumbFrame;
      const sp = thumbSplit(), t = thumbCrop(), crop = isB ? sp.b : t;
      // the room it moves in: the whole thumbnail, or (two clips) its part's box, in screen pixels
      const bw = hit.box ? hit.box.w * (r.width / cv.width) : r.width, bh = hit.box ? hit.box.h * (r.height / cv.height) : r.height;
      // how far the picture can travel: its overflow (crop) or the gap (blurred sides)
      const s = t.fit === 'blurfill' ? Math.min(bw / f.width, bh / f.height) * crop.zoom : Math.max(bw / f.width, bh / f.height) * crop.zoom;
      const spanX = bw - f.width * s, spanY = bh - f.height * s;
      const nx = Math.abs(spanX) > 1 ? dragT.x + (e.clientX - dragT.sx) / spanX : 0.5;
      const ny = Math.abs(spanY) > 1 ? dragT.y + (e.clientY - dragT.sy) / spanY : 0.5;
      if (isB) thumbSplitChanged({ b: { x: U.clamp(nx, 0, 1), y: U.clamp(ny, 0, 1) } });
      else thumbCropChanged({ x: U.clamp(nx, 0, 1), y: U.clamp(ny, 0, 1) });
    });
    window.addEventListener('mouseup', () => { dragT = null; });
    cv.addEventListener('mousemove', (e) => {
      if (dragT) return;
      const w = splitHit(at(e)).what;
      cv.style.cursor = w === 'turn' ? 'grab' : w === 'move' ? (Math.abs(thumbSplit().angle) > 45 ? 'ns-resize' : 'ew-resize') : 'move';
    });
    const zoomPart = (part, z) => (part === 'b' && splitOnNow() ? thumbSplitChanged({ b: { zoom: U.clamp(z, 1, 3) } }) : thumbCropChanged({ zoom: U.clamp(z, 1, 3) }));
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const h = splitHit(at(e)).what, part = h === 'b' ? 'b' : 'a';
      thumbActive = part;
      zoomPart(part, (part === 'b' ? thumbSplit().b.zoom : thumbCrop().zoom) * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
    }, { passive: false });
    $('#thumbFit').addEventListener('change', () => thumbCropChanged({ fit: $('#thumbFit').value }));
    $('#thumbZoom').addEventListener('input', () => zoomPart(thumbActive, Number($('#thumbZoom').value) / 100));
    $('#btnThumbReset').addEventListener('click', () => { thumbCropChanged({ x: 0.5, y: 0.5, zoom: 1 }); if (thumbCrop().split) thumbSplitChanged({ b: { x: 0.5, y: 0.5, zoom: 1 } }); });
    // two clips
    $('#thumbSplitOn').addEventListener('change', () => {
      const on = $('#thumbSplitOn').checked;
      if (on && S.clips.length < 2) { $('#thumbSplitOn').checked = false; U.toast('Add a second clip first (step 6): the thumbnail shows two clips side by side', 'warn', 6000); return; }
      thumbActive = 'a';
      thumbSplitChanged({ on }, true);
    });
    $('#thumbClip2').addEventListener('change', () => thumbSplitChanged({ clip: Number($('#thumbClip2').value) || $('#thumbClip2').value }, true));
    $('#thumbSplitAngle').addEventListener('input', () => thumbSplitChanged({ angle: Number($('#thumbSplitAngle').value) }));
    $('#thumbSplitPos').addEventListener('input', () => thumbSplitChanged({ pos: Number($('#thumbSplitPos').value) / 100 }));
    $('#thumbSplitGap').addEventListener('input', () => thumbSplitChanged({ gap: Number($('#thumbSplitGap').value) }));
    $('#thumbBlendOn').addEventListener('change', () => thumbSplitChanged({ edge: $('#thumbBlendOn').checked ? 'blend' : 'line' }));
    $('#thumbBlendW').addEventListener('input', () => thumbSplitChanged({ blend: Number($('#thumbBlendW').value) }));
    $('#thumbWaveOn').addEventListener('change', () => thumbSplitChanged({ style: $('#thumbWaveOn').checked ? 'wave' : 'straight' }));
    $('#thumbWaveAmp').addEventListener('input', () => thumbSplitChanged({ amp: Number($('#thumbWaveAmp').value) }));
    $('#thumbWaveLen').addEventListener('input', () => thumbSplitChanged({ wavelen: Number($('#thumbWaveLen').value) }));
    $('#thumbWaveRipple').addEventListener('input', () => thumbSplitChanged({ ripple: Number($('#thumbWaveRipple').value) }));
    $('#btnThumbSide').addEventListener('click', () => thumbSplitChanged({ angle: 0, pos: 0.5 }));
    $('#btnThumbStack').addEventListener('click', () => thumbSplitChanged({ angle: 90, pos: 0.5 }));
    $('#btnThumbSwap').addEventListener('click', () => {
      // the parts swap clips: the ★ clip becomes the second one and the other the ★
      const c1 = thumbClip1(), c2 = thumbClip2();
      if (!c1 || !c2 || c1 === c2) return;
      S.clips.forEach((x) => { x.isThumb = x === c2; });
      const t = thumbCrop(), sp = thumbSplit();
      S.thumbCrop = { ...t, x: sp.b.x, y: sp.b.y, zoom: sp.b.zoom, offA: Number(sp.offB) || 0, split: { ...sp, clip: c1.id, offB: Number(t.offA) || 0, b: { x: t.x, y: t.y, zoom: t.zoom } } };
      refreshAll(); loadThumbFrame(true);
    });
    $('#btnThumbRender').addEventListener('click', renderThumbOnly);
    $('#btnThumbPlay').addEventListener('click', () => (thumbPlay ? stopThumbPlay() : startThumbPlay()));
    for (const b of $$('#thumbCropBox [data-shift]')) b.addEventListener('click', () => thumbShift(b.dataset.part, Number(b.dataset.shift)));
    // Patreon shape controls (step 7)
    $('#ptShape').addEventListener('change', () => ptShapeChanged({ aspect: $('#ptShape').value }));
    $('#ptFit').addEventListener('change', () => ptShapeChanged({ fit: $('#ptFit').value }));
    $('#ptZoom').addEventListener('input', () => ptShapeChanged({ zoom: Number($('#ptZoom').value) / 100 }));
    $('#ptPanX').addEventListener('input', () => ptShapeChanged({ x: Number($('#ptPanX').value) / 100 }));
    $('#ptPanY').addEventListener('input', () => ptShapeChanged({ y: Number($('#ptPanY').value) / 100 }));
    // two pictures
    $('#ptTwoOn').addEventListener('change', () => ptTwoChanged({ on: $('#ptTwoOn').checked }, true));
    $('#ptFrame2').addEventListener('change', () => ptTwoChanged({ frame: Number($('#ptFrame2').value) / 1000 }, true));
    $('#btnFrame2FromPlayer').addEventListener('click', () => { const v = $('#mainVideo'); ptTwoChanged({ frame: (v.currentTime || 0) / (S.durationSec || 1) }, true); });
    $('#btnPtSide').addEventListener('click', () => ptTwoChanged({ angle: 0, pos: 0.5 }));
    $('#btnPtStack').addEventListener('click', () => ptTwoChanged({ angle: 90, pos: 0.5 }));
    $('#btnPtSwap').addEventListener('click', () => {
      const t = ptTwo(), sh = ptShape();
      S.patreon.shape = { ...sh, x: t.b.x, y: t.b.y, zoom: t.b.zoom }; delete S.patreon.shape.resolved;
      const f1 = S.patreon.frame;
      S.patreon.frame = t.frame; $('#blurFrame').value = Math.round(S.patreon.frame * 1000);
      ptTwoChanged({ frame: f1, b: { x: sh.x, y: sh.y, zoom: sh.zoom } }, true);
    });
    $('#ptTwoAngle').addEventListener('input', () => ptTwoChanged({ angle: Number($('#ptTwoAngle').value) }));
    $('#ptTwoPos').addEventListener('input', () => ptTwoChanged({ pos: Number($('#ptTwoPos').value) / 100 }));
    $('#ptTwoBlend').addEventListener('change', () => ptTwoChanged({ edge: $('#ptTwoBlend').checked ? 'blend' : 'line' }));
    $('#ptTwoBlendW').addEventListener('input', () => ptTwoChanged({ blend: Number($('#ptTwoBlendW').value) }));
    $('#ptTwoGap').addEventListener('input', () => ptTwoChanged({ gap: Number($('#ptTwoGap').value) }));
    $('#ptTwoZoom').addEventListener('input', () => ptTwoChanged({ b: { zoom: Number($('#ptTwoZoom').value) / 100 } }));
    $('#ptTwoX').addEventListener('input', () => ptTwoChanged({ b: { x: Number($('#ptTwoX').value) / 100 } }));
    $('#ptTwoY').addEventListener('input', () => ptTwoChanged({ b: { y: Number($('#ptTwoY').value) / 100 } }));
  }
  let drag = null, selHead = -1;

  function blurOpts(maxWidth) {
    const P = S.patreon;
    return { mode: P.mode, blur: P.blur, feather: P.feather, maxWidth, safe: P.safe, safePos: P.safePos,
      safeText: P.safeText || settings.patreonSafe.text, safeSub: P.safeSub != null && P.safeSub !== '' ? P.safeSub : settings.patreonSafe.sub };
  }

  async function blurEditorLoadVideo() {
    if (blurVideo) { blurVideo.remove(); blurVideo = null; }
    frameCanvas.width = 0; rawFrame.width = 0;
    if (!S.files.video) { drawBlurEditor(); return; }
    try {
      blurVideo = await R.loadVideo(S.files.video);
      if (!S.patreon.frame && S.clips[0]) S.patreon.frame = S.clips[0].start / (S.durationSec || 1);
      const best = S.clips.find((c) => c.isThumb);
      if (best) S.patreon.frame = ((best.start + best.end) / 2) / (S.durationSec || 1);
      $('#blurFrame').value = Math.round(S.patreon.frame * 1000);
      await grabBlurFrame();
    } catch (err) { U.toast('Blur editor: ' + err.message, 'err'); }
  }
  async function grabBlurFrame() {
    if (!blurVideo) return;
    await R.seek(blurVideo, S.patreon.frame * (S.durationSec || 0));
    rawFrame.width = blurVideo.videoWidth; rawFrame.height = blurVideo.videoHeight;
    rawFrame.getContext('2d').drawImage(blurVideo, 0, 0);
    const t = ptTwo();
    if (t.on) {
      // the second picture: its own moment (by default the middle of another clip, else a bit later)
      if (t.frame == null) {
        const c1 = S.clips.find((c) => c.isThumb), other = S.clips.find((c) => c !== c1);
        S.patreon.two = { ...t, frame: other ? ((other.start + other.end) / 2) / (S.durationSec || 1) : Math.min(0.95, (S.patreon.frame || 0) + 0.25) };
      }
      await R.seek(blurVideo, ptTwo().frame * (S.durationSec || 0));
      rawFrame2.width = blurVideo.videoWidth; rawFrame2.height = blurVideo.videoHeight;
      rawFrame2.getContext('2d').drawImage(blurVideo, 0, 0);
    } else rawFrame2.width = 0;
    buildPatreonFrame();
    drawBlurEditor();
  }
  function drawBlurEditor() {
    const c = $('#blurCanvas');
    const ctx = c.getContext('2d');
    if (!frameCanvas.width) {
      stopWindPreview();
      c.width = 640; c.height = 200;
      ctx.fillStyle = '#07080c'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#8a93a8'; ctx.font = '14px Segoe UI'; ctx.textAlign = 'center';
      ctx.fillText(S.files.video ? 'Loading frame…' : 'Load a video to make a blurred Patreon image', c.width / 2, c.height / 2);
      return;
    }
    const W = 640, H = Math.round(640 * frameCanvas.height / frameCanvas.width);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const wind = S.patreon.wind || {};
    if ($('#blurShowResult').checked && wind.on) {
      // animated preview: the layers are built once, the loop only redraws the wind
      const effect = wind.effect || 'breeze';
      windPreview = { L: R.blurLayers(frameCanvas, frameCanvas.width, frameCanvas.height, S.patreon.heads, blurOpts(W)), effect, wp: AIR.Effects.params(effect, wind.seed, { path: wind.path }), strength: (wind.strength || 50) / 50, seconds: wind.seconds || 4 };
      paintWindPreview(performance.now());
      startWindPreview();
      return;
    }
    stopWindPreview();
    if ($('#blurShowResult').checked) {
      const out = R.composeBlur(frameCanvas, frameCanvas.width, frameCanvas.height, S.patreon.heads, blurOpts(W));
      ctx.drawImage(out, 0, 0, W, H);
    } else ctx.drawImage(frameCanvas, 0, 0, W, H);
    drawSafeGizmo(ctx, W, H);
    drawPtWatermark(ctx, W, H, 0);
    drawHeadOvals(ctx, W, H);
  }
  // ---- AIR watermark ----
  function newWatermark(advance) {
    const w = settings.watermark || {};
    const variant = AIR.Watermark.resolve(w.style, w.counter);
    if (advance && (w.style || 'rotate') === 'rotate') { w.counter = (w.counter || 0) + 1; persistSettings(); }
    const th = { x: 0.8, y: 0.2, size: 0.32, opacity: 0.9, ...(w.thumb || {}) };
    return { variant, clip: { on: w.on !== false, ...(w.clip || {}) }, patreon: { on: w.on !== false, ...(w.patreon || {}) }, thumb: { ...th, on: th.on === true }, tag: { ...(w.tag || {}) } };
  }
  function wmOpts(surface) {
    const p = (S.wm && S.wm[surface]) || {};
    return { on: !!S.wm && p.on !== false, variant: S.wm ? S.wm.variant : 'original', pos: p, opacity: p.opacity == null ? 0.85 : p.opacity, period: (settings.watermark && settings.watermark.period) || 4 };
  }
  function drawPtWatermark(ctx, W, H, t) {
    const o = wmOpts('patreon');
    if (!o.on || S.patreon.mediaType !== 'blur') return;
    const r = AIR.Watermark.draw(ctx, W, H, o.pos, o.variant, t, o.opacity);
    if (r) AIR.Gizmo.draw(ctx, r, { hs: AIR.Gizmo.hsFor($('#blurCanvas')) });
  }
  // on-picture handles (gizmo.js) for the logo on each picture and the name tag
  const WM_SIZE = { clip: 0.16, patreon: 0.15, thumb: 0.32 };
  function wmTarget(surface, W, H, end) {
    return {
      box: () => { const o = wmOpts(surface); return o.on ? AIR.Watermark.box(W, H, o.pos, o.variant) : null; },
      get: () => ({ x: 0.88, y: 0.14, angle: 0, ...S.wm[surface], size: S.wm[surface].size || WM_SIZE[surface] }),
      set: (p) => { S.wm[surface] = { ...S.wm[surface], x: p.x, y: p.y, size: p.size, angle: p.angle || 0 }; },
      area: () => ({ W, H }), min: 0.04, max: surface === 'thumb' ? 0.95 : 0.7,
      end: end || (() => wmChanged(surface === 'patreon'))
    };
  }
  function tagTarget(ctx, vw, vh) {
    const box = () => R.tagBox(ctx, settings.creator, vw, vh, S.wm.tag);
    return {
      box,
      get: () => { const b = box(); return { size: 1, angle: 0, ...S.wm.tag, x: b.cx / vw, y: b.cy / vh }; },
      set: (p) => { S.wm.tag = { x: p.x, y: p.y, size: p.size, angle: p.angle || 0 }; },
      area: () => ({ W: vw, H: vh }), min: 0.5, max: 5,
      end: () => drawPlayer()
    };
  }
  function wmHit(surface, px, py, W, H) {
    const o = wmOpts(surface);
    if (!o.on) return false;
    const b = AIR.Watermark.box(W, H, o.pos, o.variant);
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  }
  function syncWmControls() {
    if (!S.wm || !$('#wmVariant')) return;
    const sel = $('#wmVariant');
    if (!sel.options.length) AIR.Watermark.VARIANTS.forEach((v) => sel.appendChild(el('option', { value: v.id }, v.label)));
    sel.value = S.wm.variant;
    $('#wmRotate').checked = ((settings.watermark && settings.watermark.style) || 'rotate') === 'rotate';
    $('#wmClipOn').checked = S.wm.clip.on !== false;
    $('#wmClipSize').value = Math.round((S.wm.clip.size || 0.16) * 100);
    $('#wmClipOpacity').value = Math.round((S.wm.clip.opacity == null ? 0.85 : S.wm.clip.opacity) * 100);
    $('#wmPtOn').checked = S.wm.patreon.on !== false;
    $('#wmPtSize').value = Math.round((S.wm.patreon.size || 0.15) * 100);
    $('#wmPtOpacity').value = Math.round((S.wm.patreon.opacity == null ? 0.85 : S.wm.patreon.opacity) * 100);
  }
  function wmChanged(patreon) {
    if (patreon) S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage; // needs exporting again
    syncWmControls(); drawPlayer(); drawBlurEditor(); refreshAll();
  }
  function bindWmControls() {
    $('#wmVariant').addEventListener('change', () => { S.wm.variant = $('#wmVariant').value; if (!$('#wmRotate').checked) { settings.watermark.style = S.wm.variant; persistSettings(); } wmChanged(true); });
    $('#wmRotate').addEventListener('change', () => { settings.watermark.style = $('#wmRotate').checked ? 'rotate' : S.wm.variant; persistSettings(); });
    $('#wmClipOn').addEventListener('change', () => { S.wm.clip.on = $('#wmClipOn').checked; wmChanged(false); });
    $('#wmClipSize').addEventListener('input', () => { S.wm.clip.size = Number($('#wmClipSize').value) / 100; wmChanged(false); });
    $('#wmClipOpacity').addEventListener('input', () => { S.wm.clip.opacity = Number($('#wmClipOpacity').value) / 100; wmChanged(false); });
    $('#wmPtOn').addEventListener('change', () => { S.wm.patreon.on = $('#wmPtOn').checked; wmChanged(true); });
    $('#wmPtSize').addEventListener('input', () => { S.wm.patreon.size = Number($('#wmPtSize').value) / 100; wmChanged(true); });
    $('#wmPtOpacity').addEventListener('input', () => { S.wm.patreon.opacity = Number($('#wmPtOpacity').value) / 100; wmChanged(true); });
    $('#btnWmDefault').addEventListener('click', async () => {
      const { on: c1, ...clip } = S.wm.clip; const { on: c2, ...patreon } = S.wm.patreon;
      settings.watermark = { ...settings.watermark, clip, patreon, thumb: { ...(S.wm.thumb || {}) }, tag: { ...(S.wm.tag || {}) }, on: c1 !== false };
      await persistSettings();
      U.toast('Saved the watermark spots, sizes and opacity as the default', 'ok');
    });
    syncWmControls();
  }

  const safeNoteArgs = () => { const o = blurOpts(0); return [o.safeText || 'Previews on the EroScripts post', o.safeSub || '']; };
  function safeNoteTarget(W, H) {
    const box = () => R.safeNoteBox(W, H, ...safeNoteArgs(), S.patreon.safePos);
    return {
      box,
      get: () => ({ x: 0.5, y: 0.5, size: 1, angle: 0, ...(S.patreon.safePos || {}) }),
      set: (p) => { S.patreon.safePos = { x: p.x, y: p.y, size: p.size, angle: p.angle || 0 }; },
      area: () => ({ W, H }), min: 0.4, max: 3,
      end: () => { S.media.patreonImage = null; drawBlurEditor(); refreshAll(); } // needs exporting again
    };
  }
  function drawSafeGizmo(ctx, W, H) {
    if (!S.patreon.safe || S.patreon.mediaType !== 'blur' || !$('#blurShowResult').checked) return;
    AIR.Gizmo.draw(ctx, R.safeNoteBox(W, H, ...safeNoteArgs(), S.patreon.safePos), { hs: AIR.Gizmo.hsFor($('#blurCanvas')) });
  }
  function drawHeadOvals(ctx, W, H) {
    if (S.patreon.safe) return; // the whole picture is blurred: no ovals
    S.patreon.heads.forEach((h, i) => {
      ctx.save();
      ctx.strokeStyle = i === selHead ? '#3ABEF9' : 'rgba(255,255,255,0.85)';
      ctx.setLineDash(i === selHead ? [] : [6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(h.cx * W, h.cy * H, h.rx * W, h.ry * H, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = i === selHead ? '#3ABEF9' : '#fff';
      ctx.beginPath(); ctx.arc((h.cx + h.rx * 0.7071) * W, (h.cy + h.ry * 0.7071) * H, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
  }
  // ---- wind preview loop (about 24 fps, only while the wind is on) ----
  let windPreview = null, windRaf = 0, windLast = 0;
  function paintWindPreview(now) {
    if (!windPreview) return;
    const c = $('#blurCanvas'), ctx = c.getContext('2d');
    const t = ((now / 1000) % windPreview.seconds) / windPreview.seconds;
    AIR.Effects.frame(ctx, windPreview.L, windPreview.effect, windPreview.wp, t, windPreview.strength);
    drawSafeGizmo(ctx, c.width, c.height);
    drawPtWatermark(ctx, c.width, c.height, t);
    drawHeadOvals(ctx, c.width, c.height);
  }
  function startWindPreview() {
    if (windRaf) return;
    const loop = (now) => {
      windRaf = requestAnimationFrame(loop);
      if (now - windLast < 40) return;
      if (!$('#blurCanvas').offsetParent) return; // card hidden or another tab open
      windLast = now;
      paintWindPreview(now);
    };
    windRaf = requestAnimationFrame(loop);
  }
  function stopWindPreview() { if (windRaf) cancelAnimationFrame(windRaf); windRaf = 0; windPreview = null; }
  function syncWindControls() {
    const w = S.patreon.wind || (S.patreon.wind = newWind());
    if (!w.effect) w.effect = 'breeze';
    const sel = $('#fxSelect');
    if (!sel.options.length) {
      sel.appendChild(el('option', { value: 'none' }, 'Off (still image)'));
      AIR.Effects.LIST.forEach((f) => sel.appendChild(el('option', { value: f.id }, `${f.label}: ${f.hint}`)));
    }
    sel.value = w.on ? w.effect : 'none';
    $('#fxPathWrap').classList.toggle('hidden', !(w.on && w.effect === 'waterspout'));
    $('#fxPath').value = w.path || 'edge';
    $('#windStrength').value = w.strength || 50;
    $('#windSeconds').value = w.seconds || 4;
    $('.wind-box').classList.toggle('off', !w.on);
    $('#windNote').textContent = w.on ? `look #${(w.seed >>> 0).toString(36)}` : 'off: saved as a still JPG';
    const tier = currentTier();
    $('#fxSelect').title = tier ? `${tier.name} tier default: ${(AIR.Effects.LIST.find((f) => f.id === tier.effect) || {}).label || 'none'}` : '';
  }
  function windChanged() {
    S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage; // needs exporting again
    syncWindControls(); drawBlurEditor(); refreshAll();
  }

  function bindBlurEditor() {
    const c = $('#blurCanvas');
    c.tabIndex = 0;
    const pos = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
    const W = () => c.width, H = () => c.height;
    c.addEventListener('mousedown', (e) => {
      if (!frameCanvas.width) return;
      const p = pos(e);
      // resize handle?
      for (let i = S.patreon.heads.length - 1; i >= 0; i--) {
        const h = S.patreon.heads[i];
        const hx = h.cx + h.rx * 0.7071, hy = h.cy + h.ry * 0.7071;
        if (Math.hypot((p.x - hx) * W(), (p.y - hy) * H()) < 10) { selHead = i; drag = { mode: 'resize', i }; drawBlurEditor(); return; }
      }
      for (let i = S.patreon.heads.length - 1; i >= 0; i--) {
        const h = S.patreon.heads[i];
        if (((p.x - h.cx) / h.rx) ** 2 + ((p.y - h.cy) / h.ry) ** 2 <= 1) { selHead = i; drag = { mode: 'move', i, ox: p.x - h.cx, oy: p.y - h.cy }; drawBlurEditor(); return; }
      }
      S.patreon.heads.push({ cx: p.x, cy: p.y, rx: 0.01, ry: 0.01 });
      selHead = S.patreon.heads.length - 1;
      drag = { mode: 'new', i: selHead, sx: p.x, sy: p.y };
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const p = pos(e);
      const h = S.patreon.heads[drag.i];
      if (!h) return;
      if (drag.mode === 'move') { h.cx = U.clamp(p.x - drag.ox, 0, 1); h.cy = U.clamp(p.y - drag.oy, 0, 1); }
      else if (drag.mode === 'new') { h.cx = (drag.sx + p.x) / 2; h.cy = (drag.sy + p.y) / 2; h.rx = Math.max(0.01, Math.abs(p.x - drag.sx) / 2); h.ry = Math.max(0.01, Math.abs(p.y - drag.sy) / 2); }
      else if (drag.mode === 'resize') { h.rx = Math.max(0.01, Math.abs(p.x - h.cx) / 0.7071); h.ry = Math.max(0.01, Math.abs(p.y - h.cy) / 0.7071); }
      drawBlurEditor();
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      const h = S.patreon.heads[drag.i];
      if (drag.mode === 'new' && h && h.rx < 0.02 && h.ry < 0.02) { S.patreon.heads.splice(drag.i, 1); selHead = -1; }
      drag = null;
      S.media.patreonImage = S.patreon.mediaType === 'blur' ? null : S.media.patreonImage;
      drawBlurEditor();
      refreshAll();
    });
    // the logo and the Patreon-safe note: move, resize and turn them on the picture
    AIR.Gizmo.bind(c, () => {
      if (!frameCanvas.width || S.patreon.mediaType !== 'blur' || !S.wm) return [];
      const out = [];
      if (S.patreon.safe && $('#blurShowResult').checked) out.push(safeNoteTarget(W(), H()));
      if (wmOpts('patreon').on && AIR.Watermark.ready()) out.push(wmTarget('patreon', W(), H()));
      return out;
    }, () => { if (!windPreview) drawBlurEditor(); else paintWindPreview(performance.now()); });
    c.addEventListener('keydown', (e) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selHead >= 0) { S.patreon.heads.splice(selHead, 1); selHead = -1; drawBlurEditor(); }
    });
    $('#blurFrame').addEventListener('change', () => { S.patreon.frame = $('#blurFrame').value / 1000; grabBlurFrame(); });
    $('#btnFrameFromPlayer').addEventListener('click', () => { const v = $('#mainVideo'); S.patreon.frame = (v.currentTime || 0) / (S.durationSec || 1); $('#blurFrame').value = Math.round(S.patreon.frame * 1000); grabBlurFrame(); });
    $('#btnClearHeads').addEventListener('click', () => { S.patreon.heads = []; selHead = -1; drawBlurEditor(); });
    $('#blurMode').addEventListener('change', () => { S.patreon.mode = $('#blurMode').value; drawBlurEditor(); });
    $('#blurStrength').addEventListener('input', () => { S.patreon.blur = Number($('#blurStrength').value); drawBlurEditor(); });
    $('#blurFeather').addEventListener('input', () => { S.patreon.feather = Number($('#blurFeather').value) / 100; drawBlurEditor(); });
    $('#blurShowResult').addEventListener('change', drawBlurEditor);
    $('#ptSafe').addEventListener('change', () => {
      S.patreon.safe = $('#ptSafe').checked;
      $('#ptSafeFields').classList.toggle('hidden', !S.patreon.safe);
      S.media.patreonImage = null; // needs exporting again
      drawBlurEditor(); refreshAll();
    });
    $('#fxSelect').addEventListener('change', () => {
      const v = $('#fxSelect').value;
      S.patreon.wind.on = v !== 'none';
      if (v !== 'none' && S.patreon.wind.effect !== v) { S.patreon.wind.effect = v; S.patreon.wind.seconds = fxSeconds(v); }
      windChanged();
    });
    $('#windStrength').addEventListener('input', () => { S.patreon.wind.strength = Number($('#windStrength').value); windChanged(); });
    $('#windSeconds').addEventListener('change', () => { S.patreon.wind.seconds = U.clamp(Number($('#windSeconds').value) || 4, 2, 10); windChanged(); });
    $('#fxPath').addEventListener('change', () => { S.patreon.wind.path = $('#fxPath').value; windChanged(); });
    $('#btnWindNew').addEventListener('click', () => { S.patreon.wind.seed = (Math.random() * 4294967296) >>> 0; windChanged(); });
    $('#ptSafeText').addEventListener('input', () => { S.patreon.safeText = $('#ptSafeText').value; drawBlurEditor(); });
    $('#ptSafeSub').addEventListener('input', () => { S.patreon.safeSub = $('#ptSafeSub').value; drawBlurEditor(); });
  }
  async function exportPatreonImage() {
    if (guardBlocked()) return;
    if (S.patreon.mediaType === 'sr6') { U.toast('The SR6 animation is made by "Render selected media" in step 6', 'info'); return; }
    if (S.patreon.mediaType === 'none') return;
    if (!frameCanvas.width) { U.toast('No frame loaded', 'warn'); return; }
    if (!S.patreon.heads.length && !S.patreon.safe) {
      const ok = await confirmBox('No head ovals', 'Nothing is marked as a head, so the whole image will be blurred. Continue?', 'Blur everything', 'Cancel');
      if (!ok) return;
    }
    const wind = S.patreon.wind || {};
    const fxName = (AIR.Effects.LIST.find((f) => f.id === wind.effect) || { label: 'effect' }).label;
    if (wind.on) {
      const ff = await api.encodeCheck(settings.ffmpegPath);
      if (!ff.ok) { U.toast('ffmpeg not found, so the animated GIF can\'t be made. Set its path in Settings or set the effect to Off.', 'err', 7000); return; }
      $('#ptImgNote').textContent = `Rendering the ${fxName} GIF…`;
      try {
        const pi = settings.patreonImage;
        const r = await AIR.Effects.renderGif({ src: frameCanvas, sw: frameCanvas.width, sh: frameCanvas.height, heads: S.patreon.heads, opts: blurOpts(pi.gifWidth || 900), fx: wind, fps: pi.gifFps || 12, wm: wmOpts('patreon'),
          outPath: U.join(S.outputDir, 'patreon.gif'), ffmpeg: settings.ffmpegPath, onProgress: (f) => { $('#ptImgNote').textContent = `Rendering the ${fxName} GIF… ${Math.round(f * 100)}%`; } });
        S.media.patreonImage = { path: r.path, size: r.size, w: r.w, h: r.h, name: 'patreon.gif', format: 'gif' };
        if (S.remake) S.remake.made.patreon = true;
        S.uploads['patreon.gif'] = U.mediaUrl(r.path) + '?v=' + Date.now();
        $('#ptImgNote').textContent = `Saved patreon.gif: ${fxName} (${r.w}×${r.h}, ${r.frames} frames, ${U.fmtBytes(r.size)})`;
        refreshAll();
      } catch (err) { $('#ptImgNote').textContent = 'Animated GIF failed: ' + err.message; U.toast('Animated GIF failed: ' + err.message, 'err', 8000); }
      return;
    }
    const out = R.composeBlur(frameCanvas, frameCanvas.width, frameCanvas.height, S.patreon.heads, blurOpts(settings.patreonImage.maxWidth));
    const wmP = wmOpts('patreon');
    if (wmP.on) AIR.Watermark.draw(out.getContext('2d'), out.width, out.height, wmP.pos, wmP.variant, 0, wmP.opacity);
    const buf = await U.canvasToBuffer(out, 'image/jpeg', 0.9);
    const p = U.join(S.outputDir, 'patreon.jpg');
    const r = await api.writeBinary(p, buf);
    S.media.patreonImage = { path: r.path, size: r.size, w: out.width, h: out.height, name: 'patreon.jpg' };
    if (S.remake) S.remake.made.patreon = true;
    S.uploads['patreon.jpg'] = U.mediaUrl(r.path) + '?v=' + Date.now();
    $('#ptImgNote').textContent = `Saved patreon.jpg (${out.width}×${out.height}, ${U.fmtBytes(r.size)})`;
    refreshAll();
  }

  // ===========================================================================
  // Notes: emoji, pictures and GIFs
  // ===========================================================================
  const NOTE_EMOJI = [
    ['Faces', '😀 😁 😂 🤣 😅 😉 😊 😍 😘 😜 🤪 😏 😈 🥵 🥴 😳 🫣 🤭 😇 🤓 😎 🥳 😬 🙃 😱 💀 👀 🫠 🤤 😴'],
    ['Hands', '👍 👌 🤙 👏 🙌 🙏 💪 ✌️ 🤞 👉 👇 🫶 🤝 👋'],
    ['Hearts', '❤️ 🧡 💛 💚 💙 💜 🖤 💖 💕 💞 💘 💦 💋'],
    ['Fun', '🔥 ✨ 🎉 🎊 🎁 🏆 ⭐ 🌊 🌪️ 🌈 ⚡ 💯 🚀 🎮 🕹️ 🎧 🍑 🍆 🍒 🍌 🍿 ☕ 🍺 🥂'],
    ['Holidays', '🎃 👻 🦇 🕸️ 🍂 🦃 🥧 🎄 🎅 ❄️ ☃️ 🎆 🍾 💝 ☘️ 🐣 🐰 🇺🇸 🎇']
  ];
  function insertAtCursor(ta, text, ownLine) {
    const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
    const before = ta.value.slice(0, a), after = ta.value.slice(b);
    if (ownLine) { if (before && !before.endsWith('\n')) text = '\n' + text; if (!after.startsWith('\n')) text += '\n'; }
    ta.value = before + text + after;
    ta.selectionStart = ta.selectionEnd = a + text.length;
    ta.dispatchEvent(new Event('input'));
    ta.focus();
  }
  // a picture or GIF from your computer: copied into the post folder, uploaded with the topic
  async function addNotePicture(data, ext, label) {
    if (!S.outputDir) { U.toast('Load the video first (the picture is kept in its post folder)', 'warn'); return; }
    ext = String(ext || 'png').toLowerCase().replace(/^\./, '').replace('jpeg', 'jpg');
    if (!['png', 'jpg', 'gif', 'webp'].includes(ext)) { U.toast('Use a PNG, JPG, GIF or WebP picture', 'warn'); return; }
    const name = `note_${Date.now().toString(36)}.${ext}`;
    const w = await api.writeBinary(U.join(S.outputDir, 'notes', name), data);
    const img = await loadImg(U.mediaUrl(w.path)).catch(() => null);
    if (!img) { U.toast('That file didn\'t open as a picture', 'err'); return; }
    const k = Math.min(1, 360 / img.naturalWidth, 360 / img.naturalHeight);
    const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
    S.post.noteImages = [...(S.post.noteImages || []), { name, path: w.path, w: W, h: H }];
    S.uploads[name] = U.mediaUrl(w.path);
    const alt = String(label || 'picture').replace(/\.[a-z0-9]+$/i, '').replace(/[[\]|]/g, ' ').trim() || 'picture';
    insertAtCursor($('#notes'), `![${alt}|${W}x${H}](${mediaSrc(name)})`, true);
  }
  async function addNoteFile(path) {
    const data = await api.readBinary(path);
    if (!data) { U.toast('Could not read ' + U.basename(path), 'err'); return; }
    await addNotePicture(data, U.ext(path), U.basename(path));
  }
  function bindNotes() {
    const ta = $('#notes');
    let pop = null;
    const closePop = () => { if (pop) { pop.remove(); pop = null; } };
    const openPop = (anchor, content) => {
      closePop();
      pop = el('div', { class: 'notes-pop' }, content);
      pop.dataset.kind = anchor.textContent;
      anchor.parentElement.appendChild(pop);
      setTimeout(() => document.addEventListener('mousedown', function off(e) { if (pop && !pop.contains(e.target) && e.target !== anchor) { closePop(); document.removeEventListener('mousedown', off); } }), 0);
    };
    const emojiBtn = el('button', { class: 'btn ghost small', title: 'Emoji (they show on EroScripts and Patreon)' }, '😀 Emoji');
    emojiBtn.addEventListener('click', () => {
      if (pop && pop.dataset.kind === emojiBtn.textContent) { closePop(); return; }
      openPop(emojiBtn, el('div', {}, ...NOTE_EMOJI.map(([g, list]) => el('div', { class: 'notes-emoji-group' }, el('div', { class: 'muted small' }, g),
        el('div', { class: 'notes-emoji' }, ...list.split(' ').map((e) => el('button', { title: e, onclick: () => insertAtCursor(ta, e) }, e)))))));
    });
    const picBtn = el('button', { class: 'btn ghost small', title: 'A picture or GIF from your computer (you can also drag one onto the notes, or paste one)' }, '🖼️ Picture / GIF…');
    picBtn.addEventListener('click', async () => {
      closePop();
      const p = await api.openFiles({ title: 'Picture or GIF for the notes', filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] });
      for (const f of p || []) await addNoteFile(f);
    });
    const linkBtn = el('button', { class: 'btn ghost small', title: 'A GIF or picture from a link (e.g. a GIF\'s "copy image address" from Giphy or Tenor)' }, '🔗 GIF from a link…');
    linkBtn.addEventListener('click', () => {
      if (pop && pop.dataset.kind === linkBtn.textContent) { closePop(); return; }
      const inp = el('input', { placeholder: 'https://…/something.gif', style: { flex: '1' } });
      const go = () => {
        const u = inp.value.trim();
        if (!/^https:\/\/\S+$/i.test(u)) { U.toast('Paste the GIF\'s own address (https://…)', 'warn'); return; }
        insertAtCursor(ta, `![GIF](${u})`, true);
        closePop();
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      openPop(linkBtn, el('div', { class: 'row' }, inp, el('button', { class: 'btn small', onclick: go }, 'Insert')));
      setTimeout(() => inp.focus(), 20);
    });
    ta.parentElement.after(el('div', { class: 'notes-tools' }, emojiBtn, picBtn, linkBtn,
      el('span', { class: 'muted small' }, 'Pictures from your computer go up with the EroScripts topic; on Patreon, add them in its editor.')));
    // drag a picture onto the notes, or paste one
    ta.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); ta.classList.add('drop-on'); } });
    ta.addEventListener('dragleave', () => ta.classList.remove('drop-on'));
    ta.addEventListener('drop', async (e) => {
      const files = [...(e.dataTransfer.files || [])];
      if (!files.length) return;
      e.preventDefault(); e.stopPropagation();
      ta.classList.remove('drop-on');
      for (const f of files) { const p = api.pathForFile(f); if (p) await addNoteFile(p); else await addNotePicture(await f.arrayBuffer(), (f.type.split('/')[1] || 'png'), f.name); }
    });
    ta.addEventListener('paste', async (e) => {
      const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
      if (!files.length) return;
      e.preventDefault();
      for (const f of files) await addNotePicture(await f.arrayBuffer(), f.type.split('/')[1] || 'png', f.name || 'picture');
    });
  }

  // ===========================================================================
  // Remaking a live post's previews (from the Edit tab)
  // ===========================================================================
  const topicIdOf = (url) => { const m = /\/t\/(?:[^/?#]+\/)?(\d+)/.exec(url || ''); return m ? m[1] : null; };
  // the post folder's draft for an EroScripts topic: the one the library record names, else
  // a search of the post folders (Settings › Post folders go in, and the project folders beside it)
  async function findPostDraft(topicId, record) {
    const read = async (p) => { try { return JSON.parse(await api.readText(p)); } catch { return null; } };
    const matches = (d) => d && d.post && topicIdOf(d.post.esTopicUrl) === String(topicId);
    if (record && record.outputDir) {
      const p = U.join(record.outputDir, 'draft.json');
      if (await api.exists(p)) { const d = await read(p); if (d && (matches(d) || !(d.post && d.post.esTopicUrl))) return { path: p, draft: d }; }
    }
    const tpl = settings.outputFolderName || '{name}_post';
    const at = tpl.indexOf('{name}'), pre = at < 0 ? '' : tpl.slice(0, at), post = at < 0 ? '_post' : tpl.slice(at + 6);
    const isPost = (n) => n.startsWith(pre) && n.endsWith(post) && n.length > pre.length + post.length;
    const root = (settings.postFolderRoot || '').trim();
    const dirs = [];
    const listDirs = async (d) => { try { return (await api.listDir(d)).filter((e) => e.dir).map((e) => U.join(d, e.name)); } catch { return []; } };
    if (root) {
      dirs.push(...(await listDirs(root)));
      const parent = U.dirname(root);
      if (parent && !samePath(parent, root)) for (const sub of await listDirs(parent)) if (!samePath(sub, root)) dirs.push(...(await listDirs(sub)));
    }
    if (S.outputDir) dirs.push(...(await listDirs(U.dirname(S.outputDir))));
    const seen = new Set();
    for (const d of dirs) {
      const k = normPath(d);
      if (seen.has(k) || !isPost(U.basename(d))) continue;
      seen.add(k);
      const p = U.join(d, 'draft.json');
      if (!(await api.exists(p))) continue;
      const dr = await read(p);
      if (matches(dr)) return { path: p, draft: dr };
    }
    return null;
  }
  // the video a draft was made from: saved in it (newer drafts), else looked for by the post folder's
  // name in the project folders (Free, Paid, Other, Working, …)
  async function findDraftVideo(found) {
    const f = found.draft && found.draft.files;
    if (f && f.video && (await api.exists(f.video))) return f.video;
    const tpl = settings.outputFolderName || '{name}_post';
    const at = tpl.indexOf('{name}');
    const folder = U.basename(U.dirname(found.path));
    const base = at < 0 ? folder.replace(/_post$/, '') : folder.slice(at, folder.length - (tpl.length - at - 6));
    if (!base) return null;
    const stripRes = (b) => b.replace(/-(2160|1440|1080|720|480|360|240)p?$/i, '');
    const root = (settings.postFolderRoot || '').trim();
    const places = [U.dirname(U.dirname(found.path))];
    if (root) { const parent = U.dirname(root); try { for (const e of await api.listDir(parent)) if (e.dir) places.push(U.join(parent, e.name)); } catch { /* not there */ } }
    for (const d of U.uniq(places)) {
      let names = [];
      try { names = (await api.listDir(d)).filter((e) => !e.dir).map((e) => e.name); } catch { continue; }
      const hit = names.find((n) => isVideo(n) && (U.stripExt(n) === base || stripRes(U.stripExt(n)) === base));
      if (hit) return U.join(d, hit);
    }
    return null;
  }
  // opens the post's video and draft here, in "remake" mode (a bar at the top sends the new files back)
  async function remakeForEdit(post) {
    const tid = topicIdOf(post.esUrl) || post.topicId;
    if (!tid) { U.toast('Load the EroScripts topic in the Edit tab first', 'warn'); return false; }
    U.toast('Looking for this post\'s draft and video…', 'info', 4000);
    const found = await findPostDraft(tid, post.record);
    let video = found ? await findDraftVideo(found) : null;
    if (!video) {
      const ok = await confirmBox(found ? 'Video not found' : 'No draft found',
        found ? `Found the post's draft (${U.basename(U.dirname(found.path))}) but not its video. Pick the video (its funscripts next to it come along).`
          : 'No saved draft for this post was found in the post folders, so the clips, view and logo start from the defaults. Pick the video (its funscripts next to it come along).',
        'Pick the video…', 'Cancel');
      if (!ok) return false;
      const p = await api.openFiles({ title: 'The video for this post', filters: [{ name: 'Video', extensions: VIDEO_EXT }] });
      video = p && p[0];
      if (!video) return false;
    }
    const prev = S.files.video && !samePath(S.files.video, video) ? { video: S.files.video, name: U.basename(S.files.video) } : (S.remake && S.remake.prev) || null;
    if (S.files.video && S.outputDir && !S.remake) await saveDraft().catch(() => {});
    $$('.tab').find((t) => t.dataset.tab === 'builder').click();
    await loadPaths([video], { draftPath: found ? found.path : null });
    if (!found) { S.post.esTopicUrl = post.esUrl; syncInputsFromState(); }
    S.remake = { topicId: tid, esUrl: post.esUrl, title: post.title || '', prev, made: { previews: false, thumb: false, patreon: false, sourcePic: false }, sent: false };
    refreshAll();
    $('#tab-builder .col-controls').scrollTop = 0;
    $('#card-clips').scrollIntoView({ block: 'start' });
    return true;
  }
  // The Edit tab: a topic that's up on EroScripts but has no (working) Patreon post or download page.
  // Opens its collection (or post draft) in the Builder, ties it to the topic, then goes through posting with
  // EroScripts unticked: the page is made (or updated), the Patreon post is made by hand as usual, and its link
  // goes into the topic. post: { esUrl, topicId, postId, cat, record, collection }
  async function collectionForTopic(tid, record) {
    const read = async (p) => { try { return JSON.parse(await api.readText(p)); } catch { return null; } };
    const isIt = (d) => d && d.collection && d.post && topicIdOf(d.post.esTopicUrl) === String(tid);
    if (record && record.outputDir) {
      const p = U.join(record.outputDir, COLL_FILE);
      if (await api.exists(p)) { const d = await read(p); if (d && d.collection && (isIt(d) || !(d.post && d.post.esTopicUrl))) return p; }
    }
    for (const c of await findCollections()) if (isIt(await read(c.path))) return c.path;
    return null;
  }
  async function finishPostForEdit(post) {
    const tid = topicIdOf(post.esUrl) || post.topicId;
    if (!tid) { U.toast('Load the EroScripts topic in the Edit tab first', 'warn'); return false; }
    if (settings.meganavy && settings.meganavy.on && !meganavyReady()) { U.toast(meganavyNotReadyText(), 'err', 9000); return false; }
    U.toast(post.collection ? 'Looking for this topic\'s collection…' : 'Looking for this post\'s draft and video…', 'info', 4000);
    if (post.collection) {
      let p = await collectionForTopic(tid, post.record);
      if (!p) p = await chooseCollection('Which collection is this topic?', `No collection in the post folders says it's topic ${tid}. Pick it (its collection.json), and it's tied to this topic.`, false);
      if (!p || p === 'new') return false;
      if (S.files.video && S.outputDir && !S.collection && !S.remake) await saveDraft().catch(() => {});
      else if (S.collection) await saveCollection(true).catch(() => {});
      if (!(await openCollection(p))) return false;
    } else {
      const found = await findPostDraft(tid, post.record);
      let video = found ? await findDraftVideo(found) : null;
      if (!video) {
        if (!(await confirmBox(found ? 'Video not found' : 'No draft found', found ? `Found the post's draft (${U.basename(U.dirname(found.path))}) but not its video. Pick the video.` : 'No saved draft for this post was found in the post folders. Pick the video (its funscripts next to it come along).', 'Pick the video…', 'Cancel'))) return false;
        const pk = await api.openFiles({ title: 'The video for this post', filters: [{ name: 'Video', extensions: VIDEO_EXT }] });
        video = pk && pk[0];
        if (!video) return false;
      }
      if (S.files.video && S.outputDir && !S.collection && !S.remake) await saveDraft().catch(() => {});
      $$('.tab').find((t) => t.dataset.tab === 'builder').click();
      await loadPaths([video], { draftPath: found ? found.path : null });
    }
    // tied to the topic as it is on EroScripts (its link, post, and paid or free by its category)
    const paidCat = String(post.cat) === String((settings.esCategories.paid || {}).id);
    if (post.cat != null && (S.post.mode === 'paid') !== paidCat) {
      setMode(paidCat ? 'paid' : 'free');
      autoTier(true);
    }
    if (topicIdOf(S.post.esTopicUrl) !== String(tid)) { S.post.esUploads = {}; S.post.esPost = null; }
    S.post.esTopicUrl = post.esUrl;
    S.post.esPost = { topicId: Number(tid), postId: post.postId || (S.post.esPost && S.post.esPost.postId) || null };
    const oldPt = (S.post.patreonPostUrl || '').trim();
    if (oldPt && !(await confirmBox('Make a new Patreon post?', `This post already has a Patreon link (${oldPt}). Going on makes a new Patreon post and puts its link in the topic instead (delete the old post in Patreon if it shouldn't stay).`, 'Make a new one', 'Cancel'))) { syncInputsFromState(); refreshAll(); return false; }
    S.post.patreonPostUrl = '';
    syncInputsFromState();
    refreshAll();
    if (S.collection) await saveCollection(true).catch(() => {});
    else await saveDraft().catch(() => {});
    const ok = await confirmBox('Finish posting', `${S.collection ? `Collection "${S.collection.name}"` : `"${buildLive().titles.es}"`} is open in the Builder and tied to EroScripts topic ${tid} (${S.post.mode}). Next: its download page is made (or updated), then the Patreon post steps, and at the end the Patreon link goes into the topic.`, 'Go on', 'Cancel');
    if (!ok) return false;
    $('#modal').classList.remove('hidden');
    await dlButtonsReady();
    await runLive(false, true, true, {});
    return true;
  }
  // ---- the Edit tab's other uploads marked as other versions: their pictures at the same moment as the
  // video's, made here (the post's draft and video, the picture editor), then the topic's Finding the video
  // section is made again with them and sent back. post: { esUrl, topicId, title, record, alts }
  async function versionPicsForEdit(post) {
    const tid = topicIdOf(post.esUrl) || post.topicId;
    if (!tid) { U.toast('Load the EroScripts topic in the Edit tab first', 'warn'); return false; }
    if (!(await remakeForEdit({ esUrl: post.esUrl, topicId: tid, title: post.title, record: post.record }))) return false;
    // the topic's other uploads (labels and the other-version mark from the Edit tab), keeping what the draft
    // knows about them (how far each one is shifted, its picture's on/off)
    const draft = S.post.altSources || [];
    const fromEdit = (post.alts || []).map((a) => {
      const d = draft.find((x) => altKey(x) === altKey(a)) || {};
      return { ...d, site: a.site || d.site, url: a.url, id: a.id || d.id || '', labels: (a.labels || []).slice(), variant: !!a.variant };
    });
    // versions the draft has that the Edit tab doesn't list (a topic with version pictures lists only this video's uploads)
    const kept = draft.filter((d) => d.variant && !fromEdit.some((a) => altKey(a) === altKey(d)));
    S.post.altSources = dedupeAlts([...fromEdit, ...kept]);
    S.remake.versions = true;
    renderAltSources();
    refreshAll();
    const n = variantsList().length;
    if (!n) { U.toast('None of the uploads is marked as another version (tick "other version" in the Edit tab)', 'warn', 7000); return false; }
    if (!S.source.url) { U.toast('This post has no source link, so there\'s no "Finding the video" picture to match', 'warn', 7000); return false; }
    await openSourcePicEditor();
    return true;
  }
  // the topic's "Finding the video" part as the Builder makes it now (between its heading and the note about video files)
  function findingSectionMd() {
    const md = buildPosts().esMarkdown;
    const h = md.indexOf('Finding the video');
    if (h < 0) return null;
    const a = md.indexOf('\n', h) + 1;
    const note = md.indexOf('[size=2][color=#A7E6FF]I share funscripts only', a);
    const next = md.indexOf('\n### ', a);
    const b = note >= 0 && (next < 0 || note < next) ? note : next < 0 ? md.length : next + 1;
    return md.slice(a, b);
  }
  async function sendVersionsToEdit() {
    const r = S.remake;
    if (!r || !AIR.Edit || !AIR.Edit.useVersions) return;
    const md = findingSectionMd();
    if (md == null) { U.toast('The topic template has no "Finding the video" section', 'warn'); return; }
    const used = new Set([...md.matchAll(/upload:\/\/pending\/[^)\s]+/g)].map((x) => x[0]));
    const uploads = uploadList().filter((u) => used.has(u.placeholder)).map((u) => ({ name: u.placeholder.replace('upload://pending/', ''), path: u.path }));
    await saveDraft().catch(() => {});
    $$('.tab').find((t) => t.dataset.tab === 'edit').click();
    // for the download page too: the versions with their pictures (this video first), sent when the Edit tab saves
    const mnVersions = meganavyVersions();
    const ok = await AIR.Edit.useVersions({ topicId: r.topicId, esUrl: r.esUrl, md, uploads, versions: variantsList().length, mnVersions, alts: dedupeAlts(S.post.altSources || []).map((a) => ({ site: a.site, url: a.url, id: a.id, labels: a.labels || [], variant: !!a.variant })) });
    if (ok) { r.sent = true; refreshAll(); }
  }
  function renderRemakeBar() {
    const bar = $('#remakeBar');
    if (!bar) return;
    const r = S.remake;
    bar.classList.toggle('hidden', !r);
    if (!r) return;
    bar.innerHTML = '';
    const made = [r.made.previews ? 'previews' : '', r.made.thumb ? 'thumbnail' : '', r.made.sourcePic ? 'video picture' : '', r.made.patreon ? 'Patreon picture' : ''].filter(Boolean);
    bar.appendChild(el('div', { class: 'remake-title' }, el('b', {}, 'Remaking the previews for the live post: '), r.title || ('topic ' + r.topicId)));
    if (r.versions) bar.appendChild(el('div', { class: 'muted small' }, r.sent ? 'The new Finding the video (with the version pictures) is in the Edit tab. Save there to put it in the topic, or change the pictures here and Use this picture again.'
      : 'Making the pictures of the other versions at the same moment as this video\'s (Edit picture…). Slide a version if its upload starts earlier or later; Use this picture sends the new Finding the video to the Edit tab.'));
    else bar.appendChild(el('div', { class: 'muted small' }, r.sent ? 'Sent to the Edit tab. Save there to put them in the topic, or render again and send again.'
      : 'This post\'s clips, view and logo are loaded, with the current SR6 model. Change anything you like, then Render selected media (step 6), or Update thumbnail for just the thumbnail, Edit picture… (step 9) for the "Finding the video" picture, or Export Patreon image (step 7).'));
    bar.appendChild(el('div', { class: 'row' },
      el('button', { class: 'btn primary small', disabled: !made.length, onclick: sendRemakeToEdit, title: made.length ? '' : 'Render first' }, made.length ? `Send to the Edit tab (${made.join(', ')})` : 'Send to the Edit tab (render first)'),
      r.versions ? el('button', { class: 'btn small', title: 'Opens Edit picture… again; Use this picture sends the new Finding the video to the Edit tab', onclick: openSourcePicEditor }, 'Edit the version pictures…') : null,
      el('button', { class: 'btn ghost small', onclick: () => { S.remake = null; refreshAll(); } }, 'Stop remaking'),
      r.prev ? el('button', { class: 'btn ghost small', title: r.prev.video, onclick: async () => { const p = r.prev.video; if (S.outputDir) await saveDraft().catch(() => {}); S.remake = null; await loadPaths([p]); } }, 'Back to ' + r.prev.name) : null));
  }
  async function sendRemakeToEdit() {
    const r = S.remake;
    if (!r || !AIR.Edit) return;
    const previews = r.made.previews ? postPreviews() : [];
    if (previews.some((p) => !p.rendered)) { U.toast('Some clips in the post aren\'t rendered yet: Render selected media first', 'warn', 6000); return; }
    const m = {
      topicId: r.topicId, esUrl: r.esUrl,
      previews: previews.map((p) => ({ name: p.name, w: p.w, h: p.h, path: p.path })),
      previewMd: previews.length ? previewMarkdown(previews) : '',
      thumb: r.made.thumb && S.media.thumb ? { name: S.media.thumb.name, w: S.media.thumb.w, h: S.media.thumb.h, path: S.media.thumb.path } : null,
      patreonImage: r.made.patreon && S.media.patreonImage ? { name: S.media.patreonImage.name, path: S.media.patreonImage.path } : null,
      sourcePic: r.made.sourcePic && S.media.sourceThumb ? { name: S.media.sourceThumb.name, w: S.media.sourceThumb.w, h: S.media.sourceThumb.h, path: S.media.sourceThumb.path } : null
    };
    await saveDraft().catch(() => {});
    $$('.tab').find((t) => t.dataset.tab === 'edit').click();
    const ok = await AIR.Edit.useMedia(m);
    if (ok) { r.sent = true; refreshAll(); }
  }
  // the topic's preview block for these files, from the EroScripts template (Preview section)
  function previewMarkdown(previews) {
    const cut = (tpl) => { const a = String(tpl || '').indexOf('{{#if previewMain}}'), b = a < 0 ? -1 : tpl.indexOf('{{#unless previews}}', a); return a >= 0 && b > a ? tpl.slice(a, b) : ''; };
    const snip = cut(settings.esTemplate) || cut(AIR.DEFAULTS.esTemplate);
    const list = previews.map((p) => ({ name: p.name, w: p.w, h: p.h, src: mediaSrc(p.name) }));
    return AIR.renderTemplate(snip, previewLayout(list)).replace(/\n{3,}/g, '\n\n').trim();
  }

  // ===========================================================================
  // Collections: one post with several videos (a character, a series, a theme)
  // ===========================================================================
  // A collection is its own document in the Builder (S.collection), saved as collection.json in its
  // own folder. Each video is made the usual way (its own post folder, draft, previews and "Finding
  // the video" picture), then added: what its section needs is kept in the collection (its post
  // text pieces, files and pictures), so the collection post is built from those. Each video gets
  // an expandable section whose header is its cover picture (one of its previews), so the pictures
  // sit at the top of the post, one per video, all the same size, and a click opens that video.
  const COLL_FILE = 'collection.json';
  const COLL_MAX_PREVIEWS = 3;
  const isCollFile = (p) => U.basename(p || '').toLowerCase() === COLL_FILE;
  // a video's own files are uploaded as v<n>-<name>, so two videos' files never clash
  const collName = (i, name) => `v${i + 1}-${name}`;
  const collSafe = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  // the parts of a video's post that belong to its section (the rest is the collection's own)
  const COLL_CTX_KEYS = ['videoTitle', 'release', 'originalArtistUrl', 'artists', 'characters', 'series', 'activities', 'hasVideoInfo',
    'sourceSite', 'sourceUrl', 'sourceId', 'sourcePattern', 'scriptFile', 'duration', 'actions', 'avgSpeed', 'maxSpeed', 'axes', 'multiAxis',
    'altSourcesMd', 'mainLabelText', 'sourceThumb', 'lengthNote', 'speedRows', 'variantPicsMd', 'versionFrames', 'versionCount', 'scriptGroups', 'versionNotes', 'versionsText'];
  const blankCollection = (name) => ({ name: name || '', items: [], badge: true, ptFrom: '' });
  let collSaveTimer = 0;

  function promptBox(title, text, value = '', yes = 'OK', no = 'Cancel') {
    return new Promise((resolve) => {
      const box = $('#modalBox');
      box.innerHTML = '';
      const inp = el('input', { value, style: { width: '100%' } });
      const close = (v) => { $('#modal').classList.add('hidden'); resolve(v); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') close(inp.value.trim()); if (e.key === 'Escape') close(null); });
      box.appendChild(el('h2', {}, title));
      if (text) box.appendChild(el('p', {}, text));
      box.appendChild(inp);
      box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => close(null) }, no), el('button', { class: 'btn primary', onclick: () => close(inp.value.trim()) }, yes)));
      $('#modal').classList.remove('hidden');
      setTimeout(() => inp.focus(), 50);
    });
  }

  // ---- a video's section, taken while the video is open in the Builder ----
  function collAutoLabel() {
    const t = titleCtx();
    return tidyTitle(`${t.characters}${t.series ? ` (${t.series})` : ''}${t.titleActivities ? ` - ${t.titleActivities}` : ''}`)
      || S.meta.title || U.stripExt(U.basename(S.files.video || '')) || 'Video';
  }
  function memberSnapshot(old) {
    const titles = computeTitles();
    const tagInfo = Tags.computeEsTags(esTagState(), settings);
    const ctx = buildContext(titles, tagInfo);
    const keep = {};
    for (const k of COLL_CTX_KEYS) keep[k] = ctx[k] === undefined ? '' : U.deepClone(ctx[k]);
    keep.notes = (S.post.notes || '').trim();
    // speed lines only when they're saved in the post folder
    const graphs = (S.media.speedGraphs || []).filter((g) => g.path && !g.temp);
    keep.speedRows = (keep.speedRows || []).map((r) => ({ ...r, files: (r.files || []).map((f) => ({ ...f, graph: f.graph && graphs.some((g) => mediaSrc(g.name) === f.graph.src) ? f.graph : null })) }));
    const clips = postClips();
    const previews = postPreviews().filter((p) => p.rendered).slice(0, COLL_MAX_PREVIEWS).map((p) => {
      const c = clips.find((x) => x.rendered && x.rendered.path === p.path) || {};
      return { name: p.name, path: p.path, w: p.w, h: p.h, size: p.size, start: c.start, end: c.end };
    });
    const own = [];
    const addU = (name, path) => { if (name && path && !own.some((x) => x.name === name)) own.push({ name, path }); };
    previews.forEach((p) => addU(p.name, p.path));
    if (S.source.url && S.media.sourceThumb) addU(S.media.sourceThumb.name, S.media.sourceThumb.path);
    (variantPicsMd() ? variantPicUploads() : versionFrames()).forEach((x) => addU(x.name, x.path));
    graphs.forEach((g) => addU(g.name, g.path));
    (S.post.noteImages || []).filter((n) => (S.post.notes || '').includes(mediaSrc(n.name))).forEach((n) => addU(n.name, n.path));
    return {
      key: (old && old.key) || 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      label: old ? old.label || '' : '', auto: collAutoLabel(),
      folder: S.outputDir, draft: U.join(S.outputDir, 'draft.json'), video: S.files.video || '',
      scriptPaths: S.files.funscripts.map((f) => f.path),
      durationSec: S.durationSec || 0, axes: axisNames(),
      // free stroke, paid axes: each file's tier ('free', the followers tier or a paid one) goes along
      scripts: S.files.funscripts.map((f) => ({ name: f.name, path: f.path, axis: f.axis, variant: '', end: f.end || 0, maxSpeed: f.maxSpeed || 0, tier: splitOn() ? fileTierId(f) : 'free' })),
      previews, cover: old && old.cover < previews.length ? old.cover : 0,
      thumbCrop: S.thumbCrop || null,
      uploads: own, logos: altLogoUploads(altLogoList()),
      ctx: keep,
      chips: U.deepClone(S.chips), rawTerms: (S.rawTerms || []).slice(),
      post: { devices: (S.post.devices || []).slice(), display: S.post.display, vr: S.post.vr, scriptType: S.post.scriptType, sexuality: S.post.sexuality },
      mn: meganavySources(),
      patreonImage: S.patreon.mediaType !== 'none' && S.media.patreonImage && S.media.patreonImage.path ? { name: S.media.patreonImage.name, path: S.media.patreonImage.path } : null,
      updatedAt: new Date().toISOString()
    };
  }
  // what a video needs before it goes in: rendered previews (the first is its picture at the top) and its scripts
  async function memberReady(batch) {
    if (!S.files.funscripts.length) { U.toast('Load this video\'s funscript first', 'warn'); return false; }
    // a batch video keeps its own row (its animated preview): only what you changed here goes back
    if (batch) {
      if (!(S.patreon.mediaType !== 'none' && S.media.patreonImage && S.media.patreonImage.path)
        && !(await confirmBox('No Patreon picture', 'This video has no exported Patreon picture yet (step 7, Export Patreon image). Save it to the batch anyway (its source and tags still go back)?', 'Save anyway', 'Cancel'))) return false;
      return true;
    }
    const pv = postPreviews();
    const done = pv.filter((p) => p.rendered);
    if (!done.length) { U.toast('Render this video\'s preview clips first (step 6, 1 to 3 clips): the first one is its picture at the top of the collection post', 'warn', 8000); return false; }
    if (done.length > COLL_MAX_PREVIEWS && !(await confirmBox('More than 3 previews', `This video has ${done.length} rendered previews. A collection shows up to 3 per video: the first 3 in the post order (step 6) go in.`, 'Use the first 3', 'Cancel'))) return false;
    if (done.length < pv.length && !(await confirmBox('Some previews aren\'t rendered', `${pv.length - done.length} of the clips in the post aren't rendered yet, so they're left out. Render selected media (step 6) to include them.`, 'Go on without them', 'Cancel'))) return false;
    // the speed lines go in the section too: saved now if they never were
    if ((S.media.speedGraphs || []).some((g) => g.temp || !g.path) && S.outputDir) { try { await makeSpeedGraphs(true); } catch { /* left out */ } }
    return true;
  }

  // ---- the collection document ----
  // the collection's own state from its videos (files, length, axes, the details chips)
  function collSync() {
    const C = S.collection;
    if (!C) return;
    const items = C.items;
    S.files.video = null;
    S.files.funscripts = items.flatMap((it, i) => (it.scripts || []).map((f) => ({ ...f, variant: '', member: i, auto: { axis: f.axis, variant: '' } })));
    S.axes = {};
    for (const it of items) for (const a of it.axes || []) S.axes[a] = { actions: [], path: '' };
    S.durationSec = items.reduce((s, it) => s + (it.durationSec || 0), 0);
    S.videoInfo = { duration: S.durationSec, width: 0, height: 0 };
    S.stats = null;
    S.clips = [];
    S.media.speedGraphs = [];
    // details: every video's chips that are on; what you click here (on, ★) is kept
    const prev = {};
    for (const g of Tags.GROUPS) for (const c of S.chips[g] || []) prev[g + '|' + U.norm(c.text)] = c;
    const chips = {};
    for (const g of Tags.GROUPS) {
      chips[g] = [];
      for (const it of items) for (const c of ((it.chips || {})[g] || []).filter((x) => x.on)) {
        if (chips[g].some((x) => U.norm(x.text) === U.norm(c.text))) continue;
        const p = prev[g + '|' + U.norm(c.text)];
        chips[g].push({ ...c, on: p ? !!p.on : true, star: p ? !!p.star : false });
      }
    }
    S.chips = chips;
    S.rawTerms = U.uniq(items.flatMap((it) => it.rawTerms || []));
    items.forEach((it, i) => { for (const u of it.uploads || []) S.uploads[collName(i, u.name)] = U.mediaUrl(u.path); });
    collPickPt(C.ptFrom, true);
  }
  // the Patreon picture: one of the videos' exported Patreon pictures (or none)
  function collPickPt(key, quiet) {
    const C = S.collection;
    if (!C) return;
    // a slideshow or all of them together (made from the videos' pictures)
    if (C.ptMode === 'slides' || C.ptMode === 'grid') {
      const m = C.ptMade && C.ptMade.mode === C.ptMode ? C.ptMade : null;
      if (m && m.path) {
        S.media.patreonImage = { name: m.name, path: m.path, size: m.size, w: m.w, h: m.h, format: 'gif' };
        S.uploads[m.name] = U.mediaUrl(m.path) + '?v=' + (m.at || 0);
        S.patreon.mediaType = 'member';
      } else { S.media.patreonImage = null; S.patreon.mediaType = 'none'; }
      if (!quiet) { collSaveSoon(); refreshAll(); }
      return;
    }
    const withPic = C.items.filter((it) => it.patreonImage && it.patreonImage.path);
    let it = key === 'none' ? null : C.items.find((x) => x.key === key && x.patreonImage && x.patreonImage.path);
    if (!it && key !== 'none') it = withPic[0] || null;
    C.ptFrom = it ? it.key : key === 'none' ? 'none' : '';
    if (it) {
      const name = 'patreon_' + U.basename(it.patreonImage.path);
      S.media.patreonImage = { name, path: it.patreonImage.path };
      S.uploads[name] = U.mediaUrl(it.patreonImage.path);
      S.patreon.mediaType = 'member';
    } else { S.media.patreonImage = null; S.patreon.mediaType = 'none'; }
    if (!quiet) { collSaveSoon(); refreshAll(); }
  }
  function startCollectionState(name, folder) {
    stopBgAlt();
    const prev = S;
    S = blankState();
    S.view = prev.view || { ...settings.sr6View };
    S.overlay = prev.overlay || { ...settings.overlay };
    S.wm = newWatermark(false);
    const pp = prev.post || {};
    S.post = { ...blankState().post, devices: (pp.devices || settings.defaultDevices || []).slice(), display: pp.display || settings.defaultDisplay, vr: pp.vr || settings.defaultVr, scriptType: pp.scriptType || settings.defaultScriptType, mode: pp.mode || 'free', tierAuto: true };
    S.collection = blankCollection(name);
    S.outputDir = folder;
    S.patreon.mediaType = 'none';
    if (playing) togglePlay(false);
    const v = $('#mainVideo');
    v.removeAttribute('src'); try { v.load(); } catch { /* nothing loaded */ }
  }
  async function saveCollection(quiet) {
    const C = S.collection;
    if (!C || !S.outputDir) return null;
    clearTimeout(collSaveTimer);
    const data = {
      kind: 'collection', savedAt: new Date().toISOString(), version: appInfo.version,
      collection: C, meta: S.meta, chips: S.chips, post: S.post,
      media: { thumb: S.media.thumb }, wm: S.wm
    };
    const p = await api.writeText(U.join(S.outputDir, COLL_FILE), JSON.stringify(data, null, 2));
    if (!quiet) U.toast('Collection saved: ' + U.basename(S.outputDir), 'ok');
    return p;
  }
  function collSaveSoon() { clearTimeout(collSaveTimer); collSaveTimer = setTimeout(() => saveCollection(true).catch(() => {}), 700); }
  async function openCollection(p) {
    let d;
    try { d = JSON.parse(await api.readText(p)); } catch (err) { U.toast('The collection could not be read: ' + err.message, 'err'); return false; }
    if (!d || !d.collection) { U.toast('That file isn\'t a collection', 'warn'); return false; }
    startCollectionState(d.collection.name, U.dirname(p));
    S.collection = { ...blankCollection(), ...d.collection };
    S.meta = { ...S.meta, ...(d.meta || {}) };
    S.chips = d.chips || S.chips;
    S.post = { ...S.post, ...(d.post || {}), titleOverride: { es: null, patreon: null, ...((d.post && d.post.titleOverride) || {}) } };
    if (d.wm) S.wm = { ...S.wm, ...d.wm, thumb: { ...S.wm.thumb, ...(d.wm.thumb || {}) } };
    const th = d.media && d.media.thumb;
    if (th && th.path && (await api.exists(th.path))) { S.media.thumb = th; S.uploads[th.name] = U.mediaUrl(th.path) + '?v=' + Date.now(); }
    // files that are gone (a moved or deleted post folder) are flagged in the checklist
    for (const it of S.collection.items) {
      it.missing = [];
      for (const f of [...(it.uploads || []), ...(it.scripts || [])]) if (!(await api.exists(f.path))) it.missing.push(f.name);
    }
    collSync();
    $$('.tab').find((t) => t.dataset.tab === 'builder').click();
    syncInputsFromState();
    autoTier(true);
    renderCollList();
    refreshAll();
    $('#tab-builder .col-controls').scrollTop = 0;
    if (S.collection.batch) batchResume();
    return true;
  }
  // every collection in the post folders' place (and next to the open post's folder)
  async function findCollections() {
    const dirs = [];
    const root = (settings.postFolderRoot || '').trim();
    const listDirs = async (d) => { try { return (await api.listDir(d)).filter((e) => e.dir).map((e) => U.join(d, e.name)); } catch { return []; } };
    if (root) dirs.push(...(await listDirs(root)));
    if (S.outputDir) dirs.push(...(await listDirs(U.dirname(S.outputDir))));
    const out = [];
    const seen = new Set();
    for (const d of dirs) {
      const k = normPath(d);
      if (seen.has(k)) continue;
      seen.add(k);
      const p = U.join(d, COLL_FILE);
      if (!(await api.exists(p))) continue;
      try { const j = JSON.parse(await api.readText(p)); out.push({ path: p, name: (j.collection && j.collection.name) || U.basename(d), count: ((j.collection && j.collection.items) || []).length, posted: !!(j.post && j.post.esTopicUrl), savedAt: j.savedAt || '' }); } catch { /* not readable */ }
    }
    return out.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }
  // picks a collection: resolves with its collection.json, 'new' or null
  function chooseCollection(title, text, allowNew) {
    return new Promise((resolve) => {
      const box = $('#modalBox');
      box.innerHTML = '';
      const close = (v) => { $('#modal').classList.add('hidden'); resolve(v); };
      box.appendChild(el('h2', {}, title));
      if (text) box.appendChild(el('p', { class: 'hint' }, text));
      const list = el('div', { class: 'coll-choose' }, el('div', { class: 'muted small' }, 'Looking for collections…'));
      box.appendChild(list);
      box.appendChild(el('div', { class: 'modal-actions' },
        el('button', { class: 'btn ghost', onclick: () => close(null) }, 'Cancel'),
        el('button', { class: 'btn ghost', onclick: async () => { const p = await api.openFiles({ title: 'A collection (collection.json)', filters: [{ name: 'Collection', extensions: ['json'] }] }); if (p && p[0]) close(p[0]); } }, 'Browse…'),
        allowNew ? el('button', { class: 'btn primary', onclick: () => close('new') }, 'New collection…') : null));
      $('#modal').classList.remove('hidden');
      findCollections().then((found) => {
        list.innerHTML = '';
        if (!found.length) list.appendChild(el('div', { class: 'muted small' }, 'No collections found in the post folders yet.'));
        for (const c of found) list.appendChild(el('button', { class: 'coll-choice', onclick: () => close(c.path) },
          el('b', {}, c.name), el('span', { class: 'muted small' }, ` ${c.count} video${c.count === 1 ? '' : 's'}${c.posted ? ' · posted' : ''}`)));
      });
    });
  }
  async function newCollection() {
    const name = await promptBox('New collection', 'Several videos in one post, each in its own section. Give it a name (its theme: a character, a series, an artist…). It goes in the title and the folder name.', '', 'Make it');
    if (name == null) return null;
    let root = (settings.postFolderRoot || '').trim() || (S.outputDir && !S.collection ? U.dirname(S.outputDir) : S.outputDir ? U.dirname(S.outputDir) : '');
    if (!root) { root = await api.chooseFolder(); if (!root) return null; }
    const folder = U.join(root, postFolderName(collSafe(name || 'New') + ' collection'));
    const file = U.join(folder, COLL_FILE);
    if (await api.exists(file)) {
      if (!(await confirmBox('That collection exists', `There's already a collection in ${U.basename(folder)}. Open it?`, 'Open it', 'Cancel'))) return null;
      return file;
    }
    if (S.collection) await saveCollection(true).catch(() => {});
    else if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
    startCollectionState(name, folder);
    await saveCollection(true);
    return file;
  }
  async function openCollectionPicker() {
    const p = await chooseCollection('Open a collection', 'Collections are kept in the post folders (each in its own folder, as collection.json).', true);
    if (!p) return;
    if (p === 'new') { const f = await newCollection(); if (f) await openCollection(f); return; }
    if (S.collection) await saveCollection(true).catch(() => {});
    else if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
    await openCollection(p);
  }

  // ---- videos in and out ----
  // puts the open video into the collection (new, or in place of its older copy)
  async function collWriteItem(collPath) {
    let d;
    try { d = JSON.parse(await api.readText(collPath)); } catch (err) { U.toast('The collection could not be read: ' + err.message, 'err'); return null; }
    const items = (d.collection && d.collection.items) || [];
    const key = S.inColl && S.inColl.key;
    const at = items.findIndex((x) => (key && x.key === key) || (x.folder && samePath(x.folder, S.outputDir)));
    let snap = memberSnapshot(at >= 0 ? items[at] : null);
    if (at >= 0 && items[at].batch) snap = batchMerge(items[at], snap);
    if (at >= 0) items[at] = snap; else items.push(snap);
    d.collection = { ...blankCollection(), ...(d.collection || {}), items };
    d.savedAt = new Date().toISOString();
    await api.writeText(collPath, JSON.stringify(d, null, 2));
    return { snap, isNew: at < 0, name: d.collection.name };
  }
  async function collCommit() {
    const ic = S.inColl;
    if (!ic || !(await memberReady(ic.batch))) return;
    await saveDraft().catch(() => {});
    const r = await collWriteItem(ic.path);
    if (!r) return;
    U.toast(`${r.isNew ? 'Added to' : 'Updated in'} the collection: ${r.snap.label || r.snap.auto}`, 'ok', 5000);
    if ((ic.queue || []).length) { await collNext(ic); return; }
    await openCollection(ic.path);
  }
  async function collBack() {
    const ic = S.inColl;
    if (!ic) return;
    if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
    await openCollection(ic.path);
  }
  // the video open in the Builder (not in a collection yet) goes into one
  async function addOpenVideoToCollection() {
    if (!S.files.video || !S.outputDir) { U.toast('Load a video first', 'warn'); return; }
    if (!(await memberReady())) return;
    let p = await chooseCollection('Add this video to a collection', 'Pick the collection for this video, or make a new one. Its previews, scripts, sources and "Finding the video" picture go into its own section.', true);
    if (!p) return;
    await saveDraft().catch(() => {});
    if (p === 'new') {
      const name = await promptBox('New collection', 'A name for the collection (its theme: a character, a series, an artist…).', titleCtx().series || titleCtx().characters || '', 'Make it');
      if (name == null) return;
      let root = (settings.postFolderRoot || '').trim() || U.dirname(S.outputDir);
      const folder = U.join(root, postFolderName(collSafe(name || 'New') + ' collection'));
      p = U.join(folder, COLL_FILE);
      if (!(await api.exists(p))) await api.writeText(p, JSON.stringify({ kind: 'collection', savedAt: new Date().toISOString(), version: appInfo.version, collection: blankCollection(name), post: { mode: S.post.mode, devices: S.post.devices, display: S.post.display, vr: S.post.vr, scriptType: S.post.scriptType, tierAuto: true } }, null, 2));
    }
    S.inColl = { path: p, key: null, name: '' };
    const r = await collWriteItem(p);
    if (!r) { S.inColl = null; return; }
    await openCollection(p);
    U.toast(`Added to the collection: ${r.snap.label || r.snap.auto}`, 'ok', 5000);
  }
  async function collAddPaths(paths) {
    const C = S.collection;
    if (!C || !paths || !paths.length) return;
    if (paths.some(isCollFile)) { await openCollection(paths.find(isCollFile)); return; }
    if (!paths.some((p) => isVideo(p) || isFun(p))) { U.toast('Drop a video and/or .funscript file', 'warn'); return; }
    if (C.batch) { await batchAddPaths(paths); return; }
    await saveCollection(true);
    // several videos: the first opens now, the rest wait their turn (each one set up, then added)
    const vids = U.uniq(paths.filter(isVideo));
    await collOpenMember({ path: U.join(S.outputDir, COLL_FILE), name: C.name }, vids.length > 1 ? [vids[0]] : paths, vids.slice(1), vids.length, 0);
  }
  // opens one video for the collection; queue: the videos still to come after it
  async function collOpenMember(ic, paths, queue, total, done) {
    await loadPaths(paths, { single: true });
    if (S.collection || (!S.files.video && !S.files.funscripts.length)) return false;
    // already in it: this is an edit of that one
    let key = null;
    try { const d = JSON.parse(await api.readText(ic.path)); const same = ((d.collection && d.collection.items) || []).find((x) => x.folder && samePath(x.folder, S.outputDir)); key = same ? same.key : null; } catch { /* new */ }
    S.inColl = { path: ic.path, name: ic.name, key, queue: queue || [], total: total || 1, done: done || 0 };
    refreshAll();
    $('#tab-builder .col-controls').scrollTop = 0;
    return true;
  }
  // after one video is added (or skipped): the next one in line, or back to the collection
  async function collNext(ic) {
    const q = (ic.queue || []).slice();
    while (q.length) {
      const next = q.shift();
      if (!(await api.exists(next))) { U.toast('Not found, skipped: ' + U.basename(next), 'warn', 5000); continue; }
      if (await collOpenMember(ic, [next], q, ic.total, (ic.done || 0) + 1)) return;
    }
    await openCollection(ic.path);
  }
  async function collSkip() {
    const ic = S.inColl;
    if (!ic) return;
    if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
    await collNext(ic);
  }
  async function collAddVideo() {
    const p = await api.openFiles();
    if (p && p.length) await collAddPaths(p);
  }
  async function collEdit(key) {
    const C = S.collection;
    const it = C && C.items.find((x) => x.key === key);
    if (!it) return;
    let video = it.video;
    if (!video || !(await api.exists(video))) {
      const ok = await confirmBox('Video not found', `The video for "${it.label || it.auto}" isn't at ${video || '(not saved)'} any more. Pick it (its funscripts next to it come along).`, 'Pick the video…', 'Cancel');
      if (!ok) return;
      const p = await api.openFiles({ title: 'The video for ' + (it.label || it.auto), filters: [{ name: 'Video', extensions: VIDEO_EXT }] });
      video = p && p[0];
      if (!video) return;
    }
    await saveCollection(true);
    const ic = { path: U.join(S.outputDir, COLL_FILE), name: C.name, key, batch: !!C.batch };
    const scripts = [];
    for (const f of it.scriptPaths || []) if (await api.exists(f)) scripts.push(f);
    await loadPaths([video, ...scripts], { draftPath: it.draft });
    S.inColl = ic;
    refreshAll();
    $('#tab-builder .col-controls').scrollTop = 0;
  }
  async function collRemove(key) {
    const C = S.collection;
    const i = C ? C.items.findIndex((x) => x.key === key) : -1;
    if (i < 0) return;
    const it = C.items[i];
    if (!(await confirmBox('Take this video out?', `"${it.label || it.auto}" leaves the collection. Its own post folder and draft stay as they are.`, 'Take it out', 'Cancel'))) return;
    C.items.splice(i, 1);
    collChanged(true);
  }
  function collMove(i, by) {
    const C = S.collection;
    const j = i + by;
    if (!C || j < 0 || j >= C.items.length) return;
    const [x] = C.items.splice(i, 1);
    C.items.splice(j, 0, x);
    collChanged(true);
  }
  function collChanged(rerender) {
    collSync();
    if (rerender) renderCollList();
    refreshAll();
    collSaveSoon();
  }
  // what the thumbnail was made from (the videos, their order and their cover clips)
  const collThumbKey = () => JSON.stringify((S.collection ? (S.collection.batch ? batchThumbItems() : S.collection.items) : []).map((it) => { const p = (it.previews || [])[it.cover || 0] || {}; return [it.key, p.start, p.end, it.video, it.batch ? it.made || '' : ''].concat(S.collection.batch ? [S.collection.items.indexOf(it)] : []); }).concat([S.collection && S.collection.badge !== false]).concat(S.collection && S.collection.batch ? [batchThumbOpts()] : []));

  // ---- the collection card ----
  function renderCollection() {
    const C = S.collection;
    const on = !!C;
    $('#card-collection').classList.toggle('hidden', !on);
    $('#card-files').classList.toggle('hidden', on);
    $('#card-clips').classList.toggle('hidden', on);
    $('#card-details').classList.toggle('coll-mode', on);
    $('#card-patreon').classList.toggle('coll-mode', on);
    $('#btnAddToColl').classList.toggle('hidden', on || !S.files.video || !!S.inColl);
    $('#card-finding').classList.toggle('hidden', on || (!S.files.video && !S.files.funscripts.length));
    if (!on) renderFindAuto();
    renderCollBar();
    if (!on) return;
    // a batch collection: its own words
    const card = $('#card-collection'), batch = !!C.batch;
    card.classList.toggle('batch', batch);
    $('#collHead').textContent = batch ? 'Batch collection' : 'Collection';
    $('#collHint').textContent = batch ? COLL_HINT_BATCH : COLL_HINT;
    $('#btnCollAdd').textContent = batch ? '+ Add files…' : '+ Add a video…';
    $('#collThumbWhat').textContent = batch ? 'the videos\' previews a page at a time, with dots for the pages, for the topic list' : 'every video\'s picture together, animated, for the topic list';
    renderBatchThumbOpts();
    if (document.activeElement !== $('#collName')) $('#collName').value = C.name || '';
    $('#collCount').textContent = `${C.items.length} video${C.items.length === 1 ? '' : 's'}`;
    $('#collBadge').checked = C.badge !== false;
    const th = S.media.thumb;
    const img = $('#collThumbImg');
    img.classList.toggle('hidden', !th);
    if (th && img.dataset.src !== S.uploads[th.name]) { img.src = S.uploads[th.name] || ''; img.dataset.src = S.uploads[th.name] || ''; }
    const stale = th && th.made !== collThumbKey();
    $('#btnCollThumbTopic').classList.toggle('hidden', !(th && th.repost && (S.post.esTopicUrl || '').trim()));
    if (!collThumbBusy) $('#collThumbNote').textContent = !C.items.length ? 'Add videos first' : !th ? 'Not made yet' : stale ? 'The videos or their pictures changed: make it again' : 'Up to date' + (C.batch && th.pages ? ` (${th.pages} page${th.pages === 1 ? '' : 's'}, ${U.fmtBytes(th.size || 0)})` : '');
    renderCollPt();
  }
  function renderCollPt() {
    const C = S.collection;
    const host = $('#ptCollPick');
    if (!C || !host) return;
    if (host.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && host.dataset.mode === (C.ptMode || 'one')) return;
    host.innerHTML = '';
    host.dataset.mode = C.ptMode || 'one';
    const mode = C.ptMode || 'one';
    const seg = el('div', { class: 'segmented' }, ...[['one', 'One video\'s picture'], ['slides', 'Slideshow of all'], ['grid', 'All together']].map(([v, t]) =>
      el('button', { class: mode === v ? 'active' : '', onclick: () => { C.ptMode = v; collPickPt(C.ptFrom, false); } }, t)));
    host.appendChild(seg);
    if (mode !== 'one') { renderCollPtMade(host); return; }
    const sel = el('select', {});
    sel.appendChild(el('option', { value: 'none' }, 'No picture'));
    C.items.forEach((it, i) => sel.appendChild(el('option', { value: it.key, disabled: !(it.patreonImage && it.patreonImage.path) }, `${i + 1}. ${it.label || it.auto}${it.patreonImage ? '' : ' (no Patreon picture exported)'}`)));
    sel.value = C.ptFrom && C.ptFrom !== '' ? C.ptFrom : 'none';
    sel.addEventListener('change', () => collPickPt(sel.value));
    host.appendChild(el('p', { class: 'hint' }, C.batch ? 'A video\'s own Patreon picture, with its blur and head ovals: click Edit on a video in the batch (step 1), Export Patreon image in its step 7, then Save to the collection. Make one or a few, then pick one here (or Slideshow / All together). This picture is also the one on the download page.'
      : 'The videos\' own Patreon pictures (made in each video\'s step 7: Edit it, Export Patreon image, then Save to the collection). This picture is also the one on the download page.'));
    host.appendChild(el('label', { class: 'inline' }, 'Patreon picture from ', sel));
    const pic = S.media.patreonImage;
    if (pic && S.uploads[pic.name]) host.appendChild(el('img', { class: 'coll-pt-img', src: S.uploads[pic.name] }));
  }
  function renderCollList() {
    const C = S.collection;
    const host = $('#collList');
    if (!host) return;
    host.innerHTML = '';
    if (!C) return;
    if (C.batch) { renderBatchList(host); renderCollection(); return; }
    if (!C.items.length) host.appendChild(el('div', { class: 'coll-empty muted small' }, 'No videos yet. Add a video… (or drop one here), set it up like any post (source, other uploads, labels, the "Finding the video" picture, 1 to 3 preview clips rendered in step 6), then Add to the collection.'));
    C.items.forEach((it, i) => {
      const pv = it.previews || [];
      const ci = Math.min(Math.max(0, it.cover || 0), Math.max(0, pv.length - 1));
      const label = el('input', { class: 'coll-label', value: it.label || '', placeholder: it.auto || `Video ${i + 1}`, title: 'The section\'s name in the post (blank: ' + (it.auto || 'automatic') + ')' });
      label.addEventListener('input', () => { it.label = label.value.trim(); refreshAll(); collSaveSoon(); });
      const picks = pv.map((p, k) => el('img', { class: 'coll-pick' + (k === ci ? ' on' : ''), src: U.mediaUrl(p.path), title: k === ci ? 'Its picture at the top of the post' : 'Use this preview as its picture at the top', onclick: () => { it.cover = k; collChanged(true); } }));
      const c = it.ctx || {};
      const lockedOnes = (it.scripts || []).filter((f) => f.tier && f.tier !== 'free');
      const bits = [U.fmtTime(it.durationSec || 0), `${(it.scripts || []).length} script${(it.scripts || []).length === 1 ? '' : 's'}`,
        lockedOnes.length ? `🔒 ${lockedOnes.map((f) => `${F.AXIS_LABEL[f.axis] || f.axis}: ${(tierById(f.tier) || { name: f.tier }).name}`).join(', ')}${S.post.mode === 'paid' ? ' (the collection is paid, so all of it is)' : ''}` : '', `${pv.length} preview${pv.length === 1 ? '' : 's'}`, c.sourceSite && c.sourceUrl ? c.sourceSite : 'no source link', c.altSourcesMd ? 'also on other sites' : ''].filter(Boolean);
      host.appendChild(el('div', { class: 'coll-item' + ((it.missing || []).length ? ' missing' : '') },
        el('div', { class: 'coll-move' },
          el('button', { class: 'btn ghost tiny', disabled: i === 0, title: 'Up', onclick: () => collMove(i, -1) }, '▲'),
          el('span', { class: 'coll-num' }, String(i + 1)),
          el('button', { class: 'btn ghost tiny', disabled: i === C.items.length - 1, title: 'Down', onclick: () => collMove(i, 1) }, '▼')),
        pv[ci] ? el('img', { class: 'coll-cover', src: U.mediaUrl(pv[ci].path) }) : el('div', { class: 'coll-cover empty' }, 'no preview'),
        el('div', { class: 'coll-body' }, label,
          el('div', { class: 'muted small' }, bits.join(' · ')),
          (it.missing || []).length ? el('div', { class: 'bad small' }, 'Missing: ' + it.missing.join(', ')) : null,
          pv.length > 1 ? el('div', { class: 'coll-picks' }, el('span', { class: 'muted small' }, 'Its picture:'), picks) : null),
        el('div', { class: 'coll-actions' },
          el('button', { class: 'btn small', onclick: () => collEdit(it.key), title: 'Open it in the Builder to change anything (previews, source, labels, picture), then Save to the collection' }, 'Edit'),
          el('button', { class: 'btn ghost small', onclick: () => collRemove(it.key), title: 'Take it out of the collection' }, '×'))));
    });
    renderCollection();
  }
  function renderCollBar() {
    const bar = $('#collBar');
    if (!bar) return;
    const ic = S.inColl;
    bar.classList.toggle('hidden', !ic);
    if (!ic) return;
    bar.innerHTML = '';
    const n = postPreviews().filter((p) => p.rendered).length;
    const left = (ic.queue || []).length;
    const of = ic.total > 1 ? ` (video ${(ic.done || 0) + 1} of ${ic.total}${left ? `, ${left} more after this one` : ', the last one'})` : '';
    bar.appendChild(el('div', { class: 'remake-title' }, el('b', {}, ic.key ? 'Editing a video of the collection: ' : 'New video for the collection: '), (ic.name || U.basename(U.dirname(ic.path))) + of));
    if (ic.batch) bar.appendChild(el('div', { class: 'muted small' }, 'A video of a batch collection: make its Patreon picture here (step 7, Export Patreon image), or fix its source, then Save to the collection. Its row keeps its own animated preview; its Patreon picture can then be the post\'s (step 7 of the collection).'));
    else bar.appendChild(el('div', { class: 'muted small' }, 'Set it up like any post: the source and other uploads (with their labels), the "Finding the video" picture (step 9), its details and notes, and 1 to 3 preview clips rendered in step 6 (the first is its picture at the top of the collection post; the rest show when its section opens). Its title, tags and Post button are its own and aren\'t used by the collection.'));
    bar.appendChild(el('div', { class: 'row' },
      ic.batch ? el('button', { class: 'btn primary small', onclick: collCommit }, 'Save to the collection')
        : el('button', { class: 'btn primary small', onclick: collCommit, title: n ? '' : 'Render its preview clips first (step 6)' }, `${ic.key ? 'Save to the collection' : 'Add to the collection'} (${n} preview${n === 1 ? '' : 's'} rendered)`),
      left ? el('button', { class: 'btn ghost small', onclick: collSkip, title: 'Leave this one out for now (its draft is saved) and go to the next video' }, 'Skip this one') : null,
      el('button', { class: 'btn ghost small', onclick: collBack, title: left ? 'Its draft is saved; the videos still waiting are dropped (add them again later)' : 'Its draft is saved; the collection keeps what it had' }, 'Back to the collection')));
  }

  // ---- the post ----
  // a section's pictures all show at the same size (fitted in one box)
  function coverSize(p) {
    const cw = (settings.collection && settings.collection.coverWidth) || 480, ch = Math.round(cw * 9 / 16);
    const k = Math.min(cw / (p.w || cw), ch / (p.h || ch));
    return { w: Math.round((p.w || cw) * k), h: Math.round((p.h || ch) * k) };
  }
  function collItemCtx(it, i) {
    const map = {};
    for (const u of it.uploads || []) map[mediaSrc(u.name)] = mediaSrc(collName(i, u.name));
    for (const f of it.scripts || []) map[mediaSrc(f.name)] = mediaSrc(collName(i, f.name));
    const swap = (s) => s.replace(/upload:\/\/pending\/[\w.!~*'%-]+/g, (m) => map[m] || m);
    const walk = (v) => (typeof v === 'string' ? swap(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
    const c = walk(it.ctx || {});
    const label = it.label || it.auto || `Video ${i + 1}`;
    const pv = (it.previews || []).map((p) => ({ name: U.stripExt(p.name).replace(/[[\]|]/g, ' '), src: mediaSrc(collName(i, p.name)), w: p.w, h: p.h }));
    const ci = Math.min(Math.max(0, it.cover || 0), Math.max(0, pv.length - 1));
    const more = pv.filter((_, k) => k !== ci);
    // free stroke, paid axes: the collection's free files are downloads here, the locked ones only listed
    const groups = (c.scriptGroups || []).map((g) => ({ ...g, files: (g.files || []).map((x) => {
      const raw = x.file || dlText(x.name);
      const f = (it.scripts || []).find((y) => y.name === raw || y.name === x.name);
      const t = splitOn() && f && f.tier && f.tier !== 'free' ? tierById(f.tier) || { name: f.tier } : null;
      return t ? { ...x, file: raw, src: '', locked: true, lockTier: t.name, lockText: lockText(t) } : { ...x, file: raw, name: dlName(raw), src: dlSrc(x.src), locked: false };
    }) }));
    const box = (settings.collection && settings.collection.coverWidth) || 480;
    const fit = (p) => { const k = Math.min(1, (box * 0.62) / (p.w || 1)); return { ...p, w: Math.round(p.w * k), h: Math.round(p.h * k) }; };
    return {
      ...c, notes: c.notes || '',
      label, labelHtml: esc(label), labelMd: mdEsc(label), number: i + 1,
      cover: pv[ci] ? { ...pv[ci], ...coverSize(pv[ci]) } : null,
      // next to the picture, before the section is opened: a button saying the funscript is inside
      openBtn: collectionOpenBtn(i, S.post.mode === 'paid', pv[ci] ? coverSize(pv[ci]) : null),
      morePreviews: more.length > 1 ? more.map(fit) : [], morePreview: more.length === 1 ? more[0] : null,
      scriptNames: (it.scripts || []).map((f) => f.name).join(', '), scriptCount: (it.scripts || []).length,
      ...batchItemCtx(it, i, c, pv[ci]),
      // free stroke, paid axes: the collection's free files are downloads here, the locked ones only listed
      scriptGroups: groups,
      downloadMd: S.post.mode === 'paid' ? '' : downloadMdFor(groups, { page: esLinksPage(), small: true }), downloadHeading: dlHeading(groups)
    };
  }
  // ---- a collection's "Download all (.zip)": every funscript in one .zip from its download page (<page>/zip).
  // Paid: always (patrons sign in with Patreon, then the .zip starts). Free: only when the page is open
  // (MegaNavy said public_download), since a free post's download mustn't ask for a sign-in on EroScripts.
  // look: the paid button's tier look (default: this post's tier; the Edit tab passes the topic's)
  function zipMdFor(gate, paid, n, look) {
    const url = String(gate || '').trim().replace(/\/+$/, '') + '/zip';
    const label = `Download all ${n ? n + ' ' : ''}funscript${n === 1 ? '' : 's'} (.zip)`;
    const tl = paid ? (look === undefined ? postTierLook() : look) : null;
    const b = dlButton(n ? `DOWNLOAD ALL ${n} FUNSCRIPTS` : 'DOWNLOAD ALL FUNSCRIPTS', paid ? (tl ? `${tl.name} tier & up · .zip, sign in with Patreon` : '.zip · patrons, sign in with Patreon') : '.zip · free, no sign-in', 'big', tl ? `tier:${tl.effect}:${tl.color}` : paid ? 'storm' : '');
    return `[center][![${label}${tl ? ` · ${String(tl.name).replace(/[[\]|]/g, '')} tier` : ''}|${b.w}x${b.h}](${b.src})](${url})\n[size=2][${label}](${url})[/size][/center]`;
  }
  const collZipOn = () => !!(S.collection && (S.post.gateUrl || '').trim() && (S.post.mode === 'paid' || S.post.publicDownload === true));
  // the Edit tab: a posted collection's page link and whether it's open, from its collection.json
  async function collectionZipInfo(record) {
    try {
      const p = record && record.outputDir ? U.join(record.outputDir, COLL_FILE) : '';
      if (!p || !(await api.exists(p))) return null;
      const d = JSON.parse(await api.readText(p));
      const items = (d.collection && d.collection.items) || [];
      return { gateUrl: (d.post && d.post.gateUrl) || '', open: !!(d.post && d.post.publicDownload === true), paid: (d.post && d.post.mode) === 'paid',
        count: items.reduce((n, it) => n + ((it.scripts || []).length || 0), 0) };
    } catch { return null; }
  }
  function collectionContext(titles, tagInfo) {
    const base = buildContext(titles, tagInfo);
    for (const k of COLL_CTX_KEYS.concat(['previews', 'previewMain', 'previewRows', 'previewGrid', 'esRecs', 'speedGraphs', 'scripts'])) delete base[k];
    const C = S.collection;
    const items = C.items.map(collItemCtx);
    const on = (g) => Tags.onList(S.chips, g).join(', ');
    return {
      ...base, collection: true, batch: !!C.batch, name: C.name, items, count: items.length, countText: `${items.length} script${items.length === 1 ? '' : 's'}`,
      totalLength: U.fmtTime(S.durationSec || 0), scriptCount: S.files.funscripts.length,
      characters: on('characters'), series: on('series'), artistsAll: on('artists'), activitiesAll: on('activities'),
      multiAxisAny: axisNames().length > 1, axesAll: axisNames().map((a) => F.AXIS_LABEL[a]).join(' · '),
      zipMd: collZipOn() ? zipMdFor(S.post.gateUrl, S.post.mode === 'paid', S.files.funscripts.length) : '',
      // a batch: the names lists stay short (the first ones, then how many more)
      ...(C.batch ? (() => { const cap = (g) => { const l = Tags.onList(S.chips, g); return l.length > 12 ? `${l.slice(0, 12).join(', ')} and ${l.length - 12} more` : l.join(', '); };
        return { characters: cap('characters'), series: cap('series'), artistsAll: cap('artists') }; })() : {})
    };
  }
  function collUploadList() {
    const list = [];
    const add = (placeholder, path, extra) => { if (path && !list.some((x) => x.placeholder === placeholder)) list.push({ placeholder, path, ...(extra || {}) }); };
    const m = S.media;
    if (m.thumb && m.thumb.path) add(mediaSrc(m.thumb.name), m.thumb.path, { size: m.thumb.size });
    add(mediaSrc(TIDES_ICON), U.join(appInfo.assetsDir, TIDES_ICON));
    for (const n of S.post.noteImages || []) if (n.path && (S.post.notes || '').includes(mediaSrc(n.name))) add(mediaSrc(n.name), n.path);
    if (settings.commissions && settings.commissions.on) { add(mediaSrc(AIR_ICON), U.join(appInfo.assetsDir, AIR_ICON)); if (settings.commissions.icon) add(mediaSrc(U.basename(settings.commissions.icon)), settings.commissions.icon); }
    for (const u of designUploads()) add(u.placeholder, u.path);
    recommendRecords().all.filter((r) => !r.thumbUpload && r.thumbPath).forEach((r) => add(mediaSrc(recentName(r)), r.thumbPath, { libraryId: r.id }));
    S.collection.items.forEach((it, i) => {
      for (const u of it.uploads || []) add(mediaSrc(collName(i, u.name)), u.path);
      // (a free collection with locked files: those never go up to EroScripts)
      if (S.post.mode === 'free') for (const f of it.scripts || []) if (!(splitOn() && f.tier && f.tier !== 'free')) add(mediaSrc(collName(i, f.name)), freeFile(f.path));
      for (const u of it.logos || []) if (!list.some((x) => x.path === u.path)) list.push(u);
    });
    const lib = S.post.libraryPic ? libraryPic(false) : null;
    if (lib) add(mediaSrc(lib.name), lib.path);
    for (const u of dlButtonUploads()) add(u.placeholder, u.path);
    return list;
  }
  // every video's sources for the download page, each labelled with its video
  function collMeganavySources(C = S.collection) {
    const out = [];
    C.items.forEach((it, i) => {
      const name = it.label || it.auto || `Video ${i + 1}`;
      for (const s of it.mn || []) {
        if (out.some((x) => x.url === s.url)) continue;
        out.push({ ...s, primary: out.length === 0 && !!s.primary, label: s.label ? `${name}: ${s.label}` : name });
      }
    });
    return out;
  }
  // The Edit tab: a posted collection's other uploads, each tied to one of its videos (video: its number), go
  // into its collection.json (each video's sources, and a regular one's "Also on" in its section, with the
  // site logos), and into the collection open in the Builder if it's this one. -> what its the download site
  // page needs ({ items, sources }), or null without a collection.json
  async function collectionWithAlts(record, alts) {
    const p = record && record.outputDir ? U.join(record.outputDir, COLL_FILE) : '';
    if (!p || !(await api.exists(p))) return null;
    let d;
    try { d = JSON.parse(await api.readText(p)); } catch { return null; }
    const C = d && d.collection;
    if (!C || !Array.isArray(C.items)) return null;
    const apply = (items) => items.forEach((it, i) => {
      const mine = (alts || []).filter((a) => Number(a.video) === i + 1);
      const keep = (it.mn || []).filter((x) => x && x.primary);
      it.mn = [...keep, ...meganavySourcesFor(null, mine).filter((x) => !keep.some((k) => k.url === x.url))];
      if (!it.batch) { it.ctx = { ...(it.ctx || {}), altSourcesMd: mine.length ? altBlockMd(mine) : '' }; it.logos = altLogoUploads(mine); }
    });
    apply(C.items);
    d.savedAt = new Date().toISOString();
    await api.writeText(p, JSON.stringify(d, null, 2));
    if (S.collection && S.outputDir && samePath(S.outputDir, record.outputDir) && S.collection.items.length === C.items.length) { apply(S.collection.items); collSync(); refreshAll(); }
    return { items: meganavyCollection(C).items, sources: collMeganavySources(C), count: C.items.length };
  }
  function collChecks(b) {
    const out = [];
    const add = (cls, txt, action) => out.push({ cls, txt, action });
    const C = S.collection;
    const n = C.items.length;
    add(n >= 2 ? 'ok' : n ? 'warn' : 'bad', n ? `${n} video${n === 1 ? '' : 's'} in the collection` : 'No videos in the collection yet (Add a video…)');
    if (C.batch) batchChecks(add, b);
    if (S.post.mode !== 'paid' && settings.meganavy && settings.meganavy.on && openDlNow() !== 'open' && !collZipOn())
      add('warn', 'No Download all (.zip) button in the topic: a free post\'s .zip needs the download page open (no sign-in). Set Download on the download site to Open (step 2).');
    else C.items.forEach((it, i) => {
      const lab = `${i + 1}. ${it.label || it.auto}`;
      if (!(it.previews || []).length) add('bad', `${lab}: no rendered preview (Edit it, render step 6, Save to the collection)`);
      if (!(it.scripts || []).length) add('bad', `${lab}: no funscript`);
      if (!(it.ctx && it.ctx.sourceUrl)) add('warn', `${lab}: no source link (Finding the video)`);
      if ((it.missing || []).length) add('bad', `${lab}: files not found: ${it.missing.join(', ')}`);
    });
    const tl = b.titles.es.length;
    add(tl >= 10 && tl <= 255 ? 'ok' : 'bad', `EroScripts title length ${tl} (10 to 255)`);
    const miss = Object.entries(b.tagInfo.groups).filter(([, v]) => !v).map(([k]) => k);
    add(miss.length ? 'bad' : 'ok', miss.length ? 'Missing required tag group(s): ' + miss.join(', ') : 'All 6 required tag groups covered');
    const th = S.media.thumb;
    if (th && th.repost && (S.post.esTopicUrl || '').trim()) add('warn', 'The topic still has the old thumbnail: Put it in the topic (step 1, next to Make the thumbnail)');
    if (th && th.w > (settings.thumb && settings.thumb.width || 200)) add('warn', `The thumbnail is ${th.w} × ${th.h}: EroScripts shows one that big still (its first picture) in topic lists. Make the thumbnail again (${(settings.thumb && settings.thumb.width) || 200} × ${(settings.thumb && settings.thumb.height) || 140}, animated there too)`);
    add(th ? (th.made !== collThumbKey() ? 'warn' : 'ok') : 'warn', !th ? 'No thumbnail yet (Make the thumbnail, step 1)' : th.made !== collThumbKey() ? 'The thumbnail is out of date (the videos or their pictures changed)' : 'Thumbnail made from the videos\' pictures');
    const names = S.files.funscripts.map((f) => f.name.toLowerCase());
    const dup = U.uniq(names.filter((x, k) => names.indexOf(x) !== k));
    if (dup.length) add('warn', 'Two videos have funscripts with the same name (' + dup.join(', ') + '): rename one, since the download page and MEGA keep one folder');
    const big = C.items.flatMap((it) => (it.previews || []).filter((p) => p.size > 8 * 1048576).map((p) => p.name)).concat(th && th.size > 8 * 1048576 ? [th.name] : []);
    if (big.length) add('bad', 'Over the 8 MB upload limit: ' + big.join(', '));
    if ((C.ptMode === 'slides' || C.ptMode === 'grid') && C.ptMade && C.ptMade.mode === C.ptMode && C.ptMade.key !== collPtKey()) add('warn', 'The Patreon picture is out of date (the videos or their pictures changed): make it again in step 7');
    ccChecks(add, b);
    if (splitOn()) {
      const gs = splitGroups();
      add('ok', 'Free stroke, paid axes: ' + gs.map((g) => `${splitWhat(g.files)} for ${g.tier.free ? g.tier.name + ' (free followers)' : g.tier.name + '+'}`).join(' · ') + ' (locked on the download page, not in the topic)');
      if (!(settings.meganavy && settings.meganavy.on)) add('bad', 'The locked files go only to the download page: turn MegaNavy on (Settings › MegaNavy)');
    } else if (S.post.mode === 'paid' && C.items.some((it) => (it.scripts || []).some((f) => f.tier && f.tier !== 'free'))) add('warn', 'Some videos have free stroke, paid axes, but the collection is paid, so every file is for its tier');
    add(S.media.patreonImage ? 'ok' : 'warn', S.media.patreonImage ? (C.ptMode === 'slides' ? 'Patreon picture: a slideshow of the videos\' pictures' : C.ptMode === 'grid' ? 'Patreon picture: all the videos\' pictures together' : 'Patreon picture picked') : 'No Patreon picture (step 7)');
    if (settings.meganavy && settings.meganavy.on && !meganavyReady()) add('bad', meganavyNotReadyText());
    psChecks(add, b);
    if (piHosting()) add('ok', `${S.files.funscripts.length} funscript file(s) go to the download site (the Pi); MEGA keeps a backup copy if MEGAcmd works`);
    else if (S.post.mode !== 'paid' && settings.meganavy && settings.meganavy.on) add('ok', 'Also goes on the download site for free members (library)');
    if ((settings.alwaysEsTags || []).includes('ai-assisted') && !b.tagInfo.final.includes('ai-assisted')) add('warn', 'ai-assisted tag removed (it is in your always-used tags)');
    add('warn', 'Cross-links fill in during posting (topic ↔ Patreon post)');
    return out;
  }

  // ---- the thumbnail: every video's cover clip together, animated ----
  let collThumbBusy = false;
  // where each video goes: 2 side by side, 3 as one large and two small, then rows
  function collCells(n, W, H) {
    const g = Math.max(2, Math.round(Math.min(W, H) / 90));
    const out = [];
    const row = (y, h, count) => {
      const w = (W - g * (count - 1)) / count;
      for (let k = 0; k < count; k++) { const x0 = Math.round(k * (w + g)), x1 = k === count - 1 ? W : Math.round(k * (w + g) + w); out.push({ x: x0, y: Math.round(y), w: x1 - x0, h: Math.round(h) }); }
    };
    if (n <= 2) row(0, H, Math.max(1, n));
    else if (n === 3) {
      const w = Math.round((W - g) / 2), h = Math.round((H - g) / 2);
      out.push({ x: 0, y: 0, w, h: H }, { x: w + g, y: 0, w: W - w - g, h }, { x: w + g, y: h + g, w: W - w - g, h: H - h - g });
    } else {
      const rows = n <= 8 ? 2 : n <= 15 ? 3 : 4;
      const per = [];
      for (let r = 0; r < rows; r++) per.push(Math.floor(n / rows) + (r < n % rows ? 1 : 0));
      const rh = (H - g * (rows - 1)) / rows;
      per.forEach((c, r) => row(r * (rh + g), r === rows - 1 ? H - Math.round(r * (rh + g)) : rh, c));
    }
    return out;
  }
  // -> how much of the width it takes (from the right edge); div: its size (the height / div)
  function drawCollBadge(ctx, W, H, text, top, div = 9) {
    const fs = Math.max(11, Math.round(H / div));
    ctx.save();
    ctx.font = `800 ${fs}px "Segoe UI", system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    const pw = Math.round(fs * 0.6), ph = Math.round(fs * 0.35);
    const bw = tw + pw * 2, bh = fs + ph * 2;
    const x = W - bw - Math.round(fs * 0.4), y = top ? Math.round(fs * 0.4) : H - bh - Math.round(fs * 0.4);
    ctx.fillStyle = 'rgba(8,20,42,0.82)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, bh / 2); else ctx.rect(x, y, bw, bh);
    ctx.fill();
    ctx.lineWidth = Math.max(1, fs / 10); ctx.strokeStyle = '#3ABEF9'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + pw, y + bh / 2 + 1);
    ctx.restore();
    return bw + Math.round(fs * 0.4);
  }
  // A thumbnail made again after posting: the topic still has the old one, until Put it in the topic (or a whole
  // topic update) uploads it. The old upload's link is forgotten, so an update can't put the old one back.
  function thumbRemade(name) {
    if (!(S.post.esTopicUrl || '').trim() || !S.media.thumb) return;
    S.media.thumb.repost = true;
    if (S.post.esUploads) delete S.post.esUploads[mediaSrc(name)];
  }
  // Only the thumbnail picture changes in the live topic (the rest stays exactly as it is now, edits made
  // elsewhere included); EroScripts then makes its topic list picture from it again.
  async function putThumbInTopic() {
    const th = S.media.thumb;
    if (!th || !th.path) { U.toast('Make the thumbnail first', 'warn'); return; }
    const tm = /\/t\/(?:[^/]+\/)?(\d+)/.exec(S.post.esTopicUrl || '');
    if (!tm) { U.toast('This needs the EroScripts topic link (step 8)', 'warn', 6000); return; }
    const box = $('#modalBox');
    box.innerHTML = '';
    const logBox = el('div', { class: 'post-log' });
    const actions = el('div', { class: 'modal-actions' }, el('span', { class: 'muted small' }, 'Working…'));
    box.append(el('h2', {}, 'New thumbnail for the topic'), logBox, actions);
    $('#modal').classList.remove('hidden');
    const log = (t, cls = '') => { logBox.appendChild(el('div', { class: 'post-log-line ' + cls }, t)); };
    const done = () => { actions.innerHTML = ''; actions.appendChild(el('button', { class: 'btn primary', onclick: () => { $('#modal').classList.add('hidden'); refreshAll(); } }, 'Close')); };
    try {
      let post = S.post.esPost;
      if (!post || !post.postId) {
        const r = await api.remoteGet('eroscripts', `/t/${tm[1]}.json`);
        const p0 = r && r.json && r.json.post_stream && r.json.post_stream.posts && r.json.post_stream.posts[0];
        if (p0) post = S.post.esPost = { topicId: Number(tm[1]), postId: p0.id };
      }
      const r0 = post && post.postId ? await api.remoteGet('eroscripts', `/posts/${post.postId}.json`) : null;
      const live = r0 && r0.json && r0.json.raw;
      if (!live) { log('Couldn\'t read the topic from EroScripts (log in on the Accounts tab).', 'bad'); done(); return; }
      const ph = mediaSrc(th.name), pic = `![${th.name}|${th.w}x${th.h}](${ph})`;
      const RE = /!\[thumbnail\.(?:webp|gif|png|jpe?g)\|\d+x\d+\]\([^)\s]+\)/;
      const had = RE.test(live);
      const raw = had ? live.replace(RE, pic) : `[details="Thumbnail"]\n${pic}\n[/details]\n` + live;
      log(`${had ? 'Swapping the thumbnail in' : 'Putting the thumbnail at the top of'} the topic (${th.w} × ${th.h}, ${U.fmtBytes(th.size || 0)}); nothing else changes.`);
      const r = await api.esEdit({ postId: post.postId, raw, editReason: 'New thumbnail', uploads: [{ placeholder: ph, path: th.path }] });
      if (!r || !r.ok) { log('EroScripts: ' + ((r && r.error) || 'the edit failed'), 'bad'); done(); return; }
      th.repost = false;
      S.post.esUploads = { ...(S.post.esUploads || {}), ...(r.uploads || {}) };
      if (S.collection) await saveCollection(true).catch(() => {}); else if (S.outputDir) await saveDraft().catch(() => {});
      log('Done. EroScripts makes the topic list and portfolio picture from it again (give it a minute, then reload the list).', 'ok');
    } catch (err) { log('Stopped: ' + err.message, 'bad'); }
    done();
  }
  async function makeCollThumb() {
    const C = S.collection;
    if (!C || !C.items.length || collThumbBusy) { if (C && !C.items.length) U.toast('Add videos first', 'warn'); return; }
    if (C.batch) { await makeBatchThumb(); return; }
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) { U.toast('ffmpeg not found (Settings)', 'err', 6000); return; }
    const tc = settings.thumb || { width: 200, height: 140, seconds: 3, fps: 12, format: 'webp' };
    // the size of a single post's thumbnail (200 × 140): EroScripts shrinks a bigger one for its topic lists and
    // portfolios, and a shrunk thumbnail is only its first picture (it showed still there at 400 × 280)
    const W = tc.width || 200, H = tc.height || 140;
    const fps = tc.fps || 12, n = Math.max(1, Math.round((tc.seconds || 3) * fps));
    const thumbItems = C.batch ? batchThumbItems() : C.items;
    if (!thumbItems.length) { U.toast('Tick Thumbnail on a few videos with a preview first', 'warn'); return; }
    const cells = collCells(thumbItems.length, W, H);
    const note = $('#collThumbNote'), btn = $('#btnCollThumb');
    collThumbBusy = true; btn.disabled = true;
    const vids = [];
    try {
      note.textContent = 'Loading the videos…';
      for (const it of thumbItems) {
        if (!it.video || !(await api.exists(it.video))) throw new Error(`the video for "${it.label || it.auto}" isn't at ${it.video || '(not saved)'} (Edit it to find it)`);
        const p = (it.previews || [])[it.cover || 0] || (it.previews || [])[0] || {};
        const v = await R.loadVideo(it.video);
        const start = p.start != null ? p.start : Math.max(0, (v.duration || 0) / 2 - 1.5);
        const end = p.end != null ? p.end : start + 3;
        vids.push({ v, start, len: Math.max(0.5, end - start), crop: { ...(it.thumbCrop || {}), fit: 'cover' } });
      }
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      const cellCv = cells.map((r) => { const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; return c; });
      const wo = S.wm ? wmOpts('thumb') : null;
      const id = await api.encodeBegin();
      for (let f = 0; f < n; f++) {
        ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, W, H);
        for (let k = 0; k < vids.length; k++) {
          const x = vids[k], r = cells[k];
          await R.seek(x.v, x.start + ((f / fps) % x.len));
          const cc = cellCv[k].getContext('2d');
          cc.fillStyle = '#000'; cc.fillRect(0, 0, r.w, r.h);
          R.drawFramed(cc, x.v, x.v.videoWidth, x.v.videoHeight, r.w, r.h, x.crop);
          ctx.drawImage(cellCv[k], r.x, r.y);
        }
        if (C.badge !== false) drawCollBadge(ctx, W, H, `${C.items.length} SCRIPTS`);
        if (wo && wo.on) AIR.Watermark.draw(ctx, W, H, wo.pos, wo.variant, f / fps, wo.opacity);
        await api.encodeFrame(id, f, await U.canvasToBuffer(canvas, 'image/jpeg', 0.92), 'jpg');
        note.textContent = `Making the thumbnail… ${Math.round(((f + 1) / n) * 100)}%`;
      }
      const format = tc.format || 'webp';
      const name = `thumbnail.${format}`;
      const res = await api.encodeFinish(id, { fps, format, outPath: U.join(S.outputDir, name), quality: 65, ffmpeg: settings.ffmpegPath });
      if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
      S.media.thumb = { path: res.outPath, size: res.size, w: W, h: H, format, name, made: collThumbKey() };
      S.uploads[name] = U.mediaUrl(res.outPath) + '?v=' + Date.now();
      thumbRemade(name);
      collThumbBusy = false;
      await saveCollection(true);
      U.toast('Thumbnail made', 'ok');
    } catch (err) {
      U.toast('Thumbnail: ' + err.message, 'err', 8000);
    } finally {
      collThumbBusy = false; btn.disabled = false;
      for (const x of vids) { try { x.v.removeAttribute('src'); x.v.load(); x.v.remove(); } catch { /* gone */ } }
      refreshAll();
    }
  }
  // ---- the collection's Patreon picture made from every video's Patreon picture (with its blur, head
  // ovals and animation): a slideshow that goes through them, or all of them together, playing ----
  const PT_SLIDE_SECS = [['auto', 'each one\'s own loop'], ['2', '2 s'], ['3', '3 s'], ['4', '4 s'], ['5', '5 s'], ['6', '6 s']];
  const collPtOpts = () => ({ secs: 'auto', fade: true, dots: true, ...((S.collection && S.collection.ptOpts) || {}) });
  // what the made picture was made from (to tell when it needs making again)
  const collPtKey = () => JSON.stringify([S.collection.ptMode, collPtOpts(), S.collection.items.filter((it) => it.patreonImage && it.patreonImage.path).map((it) => [it.key, it.patreonImage.path, it.updatedAt])]);
  function renderCollPtMade(host) {
    const C = S.collection;
    const o = collPtOpts();
    const withPic = C.items.filter((it) => it.patreonImage && it.patreonImage.path);
    const without = C.items.filter((it) => !(it.patreonImage && it.patreonImage.path));
    const setOpt = (k, v) => { C.ptOpts = { ...collPtOpts(), [k]: v }; collSaveSoon(); refreshAll(); };
    host.appendChild(el('p', { class: 'hint' }, C.ptMode === 'slides'
      ? 'One animated GIF that goes through every video\'s Patreon picture in the collection\'s order, each with its own blur, head ovals and effect. It\'s the Patreon post\'s picture and the one on the download page.'
      : 'One animated GIF with every video\'s Patreon picture side by side, all playing, each with its own blur, head ovals and effect. It\'s the Patreon post\'s picture and the one on the download page.'));
    if (C.ptMode === 'slides') {
      const secs = el('select', {}, ...PT_SLIDE_SECS.map(([v, t]) => el('option', { value: v }, t)));
      secs.value = String(o.secs);
      secs.addEventListener('change', () => setOpt('secs', secs.value));
      const fade = el('input', { type: 'checkbox', checked: o.fade !== false });
      fade.addEventListener('change', () => setOpt('fade', fade.checked));
      const dots = el('input', { type: 'checkbox', checked: o.dots !== false });
      dots.addEventListener('change', () => setOpt('dots', dots.checked));
      host.appendChild(el('div', { class: 'row wrap small' }, el('label', { class: 'inline' }, 'Each picture shows for ', secs),
        el('label', { class: 'inline' }, fade, 'Fade between them'), el('label', { class: 'inline' }, dots, 'Dots showing which one')));
    }
    if (without.length) host.appendChild(el('div', { class: 'small warn-text' }, `Left out until they have one (Edit it, step 7 Export Patreon image, Save to the collection): ${without.map((it) => `${C.items.indexOf(it) + 1}. ${it.label || it.auto}`).join(', ')}`));
    const m = C.ptMade && C.ptMade.mode === C.ptMode ? C.ptMade : null;
    const stale = m && m.key !== collPtKey();
    const note = el('span', { class: 'muted small', id: 'collPtNote' }, collPtBusy ? collPtBusy : !withPic.length ? 'No video has a Patreon picture yet' : !m ? 'Not made yet' : stale ? 'The videos or their pictures changed: make it again' : `${m.w}×${m.h}, ${m.frames} frames, ${U.fmtBytes(m.size || 0)}`);
    host.appendChild(el('div', { class: 'row' }, el('button', { class: 'btn small', disabled: !withPic.length || !!collPtBusy, onclick: makeCollPt }, C.ptMode === 'slides' ? 'Make the slideshow' : 'Make the picture'), note));
    const pic = S.media.patreonImage;
    if (pic && S.uploads[pic.name]) host.appendChild(el('img', { class: 'coll-pt-img', src: S.uploads[pic.name] }));
  }
  // a GIF (or a still) read frame by frame
  async function openPic(path) {
    const data = await api.readBinary(path);
    if (!data) throw new Error('can\'t read ' + U.basename(path));
    const ext = U.ext(path);
    const type = ext === 'gif' ? 'image/gif' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const dec = new ImageDecoder({ data, type });
    await dec.tracks.ready;
    await dec.completed.catch(() => {});
    const n = Math.max(1, (dec.tracks.selectedTrack && dec.tracks.selectedTrack.frameCount) || 1);
    const starts = [];
    let total = 0, w = 0, h = 0;
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      w = image.displayWidth; h = image.displayHeight;
      starts.push(total);
      total += n > 1 ? Math.max(0.02, (image.duration || 83333) / 1e6) : 0;
      image.close();
    }
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return { dec, n, starts, total: total || 1, w, h, cv, at: -1 };
  }
  // the picture's frame at time t (looping), drawn into its own canvas
  async function picAt(p, t) {
    let i = 0;
    if (p.n > 1) { const tt = ((t % p.total) + p.total) % p.total; while (i + 1 < p.n && p.starts[i + 1] <= tt) i++; }
    if (i !== p.at) {
      const { image } = await p.dec.decode({ frameIndex: i });
      const c = p.cv.getContext('2d');
      c.clearRect(0, 0, p.w, p.h);
      c.drawImage(image, 0, 0, p.w, p.h);
      image.close();
      p.at = i;
    }
    return p.cv;
  }
  let collPtBusy = '';
  async function makeCollPt() {
    const C = S.collection;
    if (!C || collPtBusy) return;
    const items = C.items.filter((it) => it.patreonImage && it.patreonImage.path);
    if (!items.length) { U.toast('No video has a Patreon picture yet', 'warn'); return; }
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) { U.toast('ffmpeg not found (Settings)', 'err', 6000); return; }
    const mode = C.ptMode, o = collPtOpts();
    const pi = settings.patreonImage || {};
    const fps = pi.gifFps || 12;
    const say = (t) => { collPtBusy = t; const n = $('#collPtNote'); if (n) n.textContent = t; };
    const pics = [];
    say('Reading the pictures…');
    refreshAll();
    try {
      for (const it of items) {
        if (!(await api.exists(it.patreonImage.path))) throw new Error(`the Patreon picture of "${it.label || it.auto}" isn't there any more (Edit it and export it again)`);
        pics.push(await openPic(it.patreonImage.path));
      }
      const first = pics[0];
      const W = Math.round(Math.min(pi.gifWidth || 800, mode === 'grid' ? 960 : 900) / 2) * 2;
      // all together: whole pictures in rows (nothing cropped, so the head ovals stay in), the last row centred
      const cols = pics.length <= 2 ? pics.length : pics.length <= 4 ? 2 : pics.length <= 9 ? 3 : 4;
      const rows = Math.ceil(pics.length / cols);
      const gap = mode === 'grid' && pics.length > 1 ? 6 : 0;
      const cellW = Math.floor((W - gap * (cols - 1)) / cols), cellH = Math.round(cellW * first.h / first.w);
      const H = Math.round((mode === 'grid' ? rows * cellH + gap * (rows - 1) : W * first.h / first.w) / 2) * 2;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      let frames = 0;
      const id = await api.encodeBegin();
      if (mode === 'slides') {
        // each picture for its own loop (at least 2 s) or the chosen seconds; a short fade into the next
        const durs = pics.map((p) => (o.secs === 'auto' ? Math.max(2, Math.min(8, p.total)) : Number(o.secs) || 3));
        const fade = o.fade !== false && pics.length > 1 ? Math.min(0.5, Math.min(...durs) / 4) : 0;
        const total = durs.reduce((a, b) => a + b, 0);
        const n = Math.max(1, Math.round(total * fps));
        const draw = async (k, t, alpha) => {
          const p = pics[k];
          await picAt(p, t);
          ctx.save(); ctx.globalAlpha = alpha;
          ctx.fillStyle = '#000'; if (alpha === 1) ctx.fillRect(0, 0, W, H);
          R.drawFramed(ctx, p.cv, p.w, p.h, W, H, { fit: 'blurfill' });
          ctx.restore();
        };
        for (let f = 0; f < n; f++) {
          let T = f / fps, k = 0;
          while (k < pics.length - 1 && T >= durs[k]) { T -= durs[k]; k++; }
          // the picture starts at its own time `fade` in, so the fade-in part isn't played twice
          await draw(k, T + (k > 0 || fade ? fade : 0), 1);
          if (fade && T > durs[k] - fade) await draw((k + 1) % pics.length, T - (durs[k] - fade), (T - (durs[k] - fade)) / fade);
          if (o.dots !== false && pics.length > 1) {
            const r = Math.max(3, Math.round(H / 90)), gap = r * 3.2, y = H - r * 3;
            let x = W / 2 - ((pics.length - 1) * gap) / 2;
            for (let d = 0; d < pics.length; d++, x += gap) {
              ctx.beginPath(); ctx.arc(x, y, d === k ? r * 1.25 : r, 0, Math.PI * 2);
              ctx.fillStyle = d === k ? '#ffffff' : 'rgba(255,255,255,0.45)'; ctx.fill();
              ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
            }
          }
          await api.encodeFrame(id, f, await U.canvasToBuffer(canvas, 'image/jpeg', 0.92), 'jpg');
          frames++;
          if (f % 6 === 0) say(`Making the slideshow… ${Math.round(((f + 1) / n) * 100)}%`);
        }
      } else {
        // all of them together, each playing its own loop (the longest sets the length)
        const cells = pics.map((_, k) => {
          const r = Math.floor(k / cols), inRow = Math.min(cols, pics.length - r * cols), c = k - r * cols;
          const x0 = Math.round((W - (inRow * cellW + (inRow - 1) * gap)) / 2);
          return { x: x0 + c * (cellW + gap), y: r * (cellH + gap), w: cellW, h: cellH };
        });
        const cellCv = cells.map((r) => { const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; return c; });
        const total = Math.min(8, Math.max(...pics.map((p) => (p.n > 1 ? p.total : 0)), 2));
        const n = Math.max(1, Math.round(total * fps));
        for (let f = 0; f < n; f++) {
          ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, W, H);
          for (let k = 0; k < pics.length; k++) {
            const p = pics[k], r = cells[k];
            await picAt(p, f / fps);
            const cc = cellCv[k].getContext('2d');
            cc.fillStyle = '#000'; cc.fillRect(0, 0, r.w, r.h);
            R.drawFramed(cc, p.cv, p.w, p.h, r.w, r.h, { fit: Math.abs(p.h / p.w - r.h / r.w) < 0.02 ? 'cover' : 'blurfill' });
            ctx.drawImage(cellCv[k], r.x, r.y);
          }
          await api.encodeFrame(id, f, await U.canvasToBuffer(canvas, 'image/jpeg', 0.92), 'jpg');
          frames++;
          if (f % 6 === 0) say(`Making the picture… ${Math.round(((f + 1) / n) * 100)}%`);
        }
      }
      say('Saving the GIF…');
      const name = mode === 'slides' ? 'patreon_slideshow.gif' : 'patreon_all.gif';
      const res = await api.encodeFinish(id, { fps, format: 'gif', gifPalette: 'full', outPath: U.join(S.outputDir, name), ffmpeg: settings.ffmpegPath });
      if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
      C.ptMade = { mode, name, path: res.outPath, size: res.size, w: W, h: H, frames, key: collPtKey(), at: Date.now() };
      collPtBusy = '';
      collPickPt(C.ptFrom, true);
      await saveCollection(true);
      U.toast(`Patreon picture made (${U.fmtBytes(res.size)})`, 'ok');
    } catch (err) {
      U.toast('Patreon picture: ' + err.message, 'err', 8000);
    } finally {
      collPtBusy = '';
      for (const p of pics) { try { p.dec.close(); } catch { /* closed */ } }
      refreshAll();
    }
  }
  function bindCollection() {
    $('#btnCollNew').addEventListener('click', async () => { const f = await newCollection(); if (f) await openCollection(f); });
    $('#btnBatchNew').addEventListener('click', async () => {
      const p = await api.openFiles({ title: 'The videos (their funscripts next to them come along) or funscripts for the batch' });
      if (p && p.length) await createBatchCollection(p);
    });
    $('#btnCollOpen').addEventListener('click', openCollectionPicker);
    $('#btnCollOpenOther').addEventListener('click', openCollectionPicker);
    $('#btnCollAdd').addEventListener('click', collAddVideo);
    $('#btnCollSave').addEventListener('click', () => saveCollection(false));
    $('#btnCollClose').addEventListener('click', async () => {
      await saveCollection(true).catch(() => {});
      startCollectionState('', '');
      S.collection = null;
      syncInputsFromState(); renderCollList(); refreshAll();
    });
    $('#btnAddToColl').addEventListener('click', addOpenVideoToCollection);
    $('#btnCollThumb').addEventListener('click', makeCollThumb);
    $('#btnCollThumbTopic').addEventListener('click', putThumbInTopic);
    $('#collBadge').addEventListener('change', () => { if (S.collection) { S.collection.badge = $('#collBadge').checked; refreshAll(); collSaveSoon(); } });
    $('#collName').addEventListener('input', () => { if (S.collection) { S.collection.name = $('#collName').value; refreshAll(); collSaveSoon(); } });
    const card = $('#card-collection');
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('over'); });
    card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('over'); });
    card.addEventListener('drop', (e) => {
      e.preventDefault(); card.classList.remove('over');
      const paths = Array.from(e.dataTransfer.files || []).map((f) => api.pathForFile(f)).filter(Boolean);
      if (paths.length) collAddPaths(paths);
    });
  }


  // ===========================================================================
  // Batch collections: many videos in one post (50 or more), made without setting each one up.
  // Each video is a compact row in the topic: an animated preview from its video (the part you pick,
  // else its busiest part), a title from its tags, its length and axes, a link to its post and its
  // funscripts, with a line between rows. Its post is found from the file name (as when you load a
  // video) and its tags read in the background, one page at a time per site; the previews are made
  // one after another meanwhile. The thumbnail is made from the videos ticked Thumbnail, and the
  // Patreon picture from one (or a few) videos' own Patreon pictures (Edit, step 7). Posting,
  // MegaNavy and the .zip work as for any collection.
  // ===========================================================================
  const COLL_HINT = 'Several videos in one post. Each video gets its own section: its picture sits at the top of the post (all the same size), and clicking it opens that video\'s previews, length and speed, where to find it and its scripts. The title, tags, notes and Patreon post below are the collection\'s.';
  const COLL_HINT_BATCH = 'Many videos in one post, each a compact row: its animated preview, a title from its tags, a link to its post and its funscripts. Each video\'s post is found from its file name and its tags are read in the background while the previews are made. Part… picks which part of the video its preview shows; Edit opens it in the Builder (for its Patreon picture, or to fix its source).';
  const BATCH_OPTS = { secs: 4, box: 320, fps: 12 };
  const batchOpts = () => ({ ...BATCH_OPTS, ...((S.collection && S.collection.batchOpts) || {}) });
  const natCmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  const batchActs = new Map(); // key -> the stroke script's actions (for its busiest part)
  const batchStatus = new Map(); // key -> what's happening to it now (shown in its row)
  let batchRun = null; // the background work for the open batch: { C, dir, stop, kick }

  // the post's row for a video (also for a regular video put in a batch)
  function batchItemCtx(it, i, c, cover) {
    const o = batchOpts();
    const pv = cover || null;
    const k = pv ? Math.min(1, o.box / (pv.w || o.box), (o.box * 0.75) / (pv.h || o.box)) : 1;
    const files = (it.scripts || []).map((f) => {
      const t = splitOn() && f.tier && f.tier !== 'free' ? tierById(f.tier) || { name: f.tier } : null;
      return { name: f.name, src: dlSrc(mediaSrc(collName(i, f.name))), locked: !!t, lockText: t ? lockText(t) : '' };
    });
    const paid = S.post.mode === 'paid';
    const filesMd = paid ? `[size=2]In the download: ${files.map((f) => dlText(f.name)).join(', ')}[/size]`
      : files.map((f) => (f.locked ? `[size=2]:lock: ${dlText(f.name)} (${f.lockText || 'paid'})[/size]` : `[${dlText(f.name)}](${f.src})`)).join('\n');
    const site = c.sourceSite || '';
    return {
      batchPic: pv ? { src: pv.src, w: Math.round((pv.w || o.box) * k), h: Math.round((pv.h || o.box) * k) } : null,
      picAlt: String(it.label || it.auto || `Video ${i + 1}`).replace(/[[\]|]/g, ' ').trim(),
      sourceLinkMd: [c.sourceUrl ? `[Watch it on ${mdEsc(site || 'its site')}](${c.sourceUrl})` : '', batchAlsoMd(it)].filter(Boolean).join(' · '),
      batchFilesMd: filesMd,
      duration: c.duration || U.fmtTime(it.durationSec || 0),
      multiAxis: c.multiAxis != null && c.multiAxis !== '' ? c.multiAxis : (it.axes || []).length > 1,
      axes: c.axes || (it.axes || []).map((a) => F.AXIS_LABEL[a] || a).join(' · ')
    };
  }

  // a batch row's other uploads: "Also on: [Sankaku Complex](…), [Iwara - Nude](…)" (its sources besides its post)
  function batchAlsoMd(it) {
    const c = it.ctx || {};
    const alts = (it.mn || []).filter((x) => x && x.url && !x.primary && x.url !== c.sourceUrl);
    return alts.length ? 'Also on: ' + alts.map((x) => `[${mdEsc(x.site || 'link')}${x.label ? ' - ' + mdEsc(x.label) : ''}](${x.url})`).join(', ') : '';
  }

  // ---- the selected files as videos with their funscripts ----
  // A funscript goes with the video in its folder whose name it starts with (the longest such name, so
  // "Scene 2.funscript" goes with "Scene 2.mp4", not "Scene.mp4"). A funscript picked without its video
  // finds it in its folder; one with no video at all is a row on its own (no preview).
  async function batchGroup(paths) {
    const dirs = new Map();
    const names = async (d) => {
      if (!dirs.has(d)) { let n = []; try { n = (await api.listDir(d)).filter((e) => !e.dir).map((e) => e.name); } catch { /* unreadable */ } dirs.set(d, n); }
      return dirs.get(d);
    };
    paths = (paths || []).filter((p) => !batchSkip(p));
    const vids = [];
    for (const p of paths) if (isVideo(p) && !vids.some((v) => samePath(v, p))) vids.push(p);
    for (const f of paths.filter(isFun)) {
      // its video, when it's next to it and wasn't selected
      const base = F.baseName(U.basename(f)).toLowerCase(), dir = U.dirname(f);
      const vn = (await names(dir)).find((n) => isVideo(n) && U.stripExt(n).toLowerCase() === base);
      if (vn && !vids.some((v) => samePath(v, U.join(dir, vn)))) vids.push(U.join(dir, vn));
    }
    const groups = vids.map((v) => ({ video: v, dir: U.dirname(v), base: U.stripExt(U.basename(v)), scripts: [] }));
    const owner = (dir, name) => {
      let best = null;
      for (const g of groups) if (samePath(g.dir, dir) && F.matchesBase(name, g.base) && (!best || g.base.length > best.base.length)) best = g;
      return best;
    };
    for (const d of U.uniq(groups.map((g) => g.dir))) {
      for (const n of await names(d)) {
        if (!isFun(n) || batchSkip(n)) continue;
        const g = owner(d, n);
        if (g) g.scripts.push(U.join(d, n));
      }
    }
    for (const f of paths.filter(isFun)) {
      if (groups.some((g) => g.scripts.some((s) => samePath(s, f)))) continue;
      const base = F.baseName(U.basename(f));
      const same = groups.find((g) => !g.video && g.base.toLowerCase() === base.toLowerCase() && samePath(g.dir, U.dirname(f)));
      if (same) same.scripts.push(f); else groups.push({ video: '', dir: U.dirname(f), base, scripts: [f] });
    }
    return groups.sort((a, b) => natCmp(a.base, b.base));
  }
  // a row from a video and its funscripts (what the files say; its post and tags come next)
  async function batchItem(g) {
    const scripts = [];
    for (const p of g.scripts) {
      try {
        const parsed = F.parse(await api.readText(p));
        const { axis } = F.describeFile(p, g.base);
        const st = F.stats(parsed.actions);
        const acts = parsed.actions || [];
        scripts.push({ name: U.basename(p), path: p, axis, variant: '', end: acts.length ? acts[acts.length - 1].at / 1000 : 0, maxSpeed: st.maxSpeed, tier: 'free', _acts: axis === 'stroke' ? acts : null });
      } catch { /* not a funscript we can read: left out */ }
    }
    if (!scripts.length) return null;
    scripts.sort((a, b) => F.AXIS_ORDER.indexOf(a.axis) - F.AXIS_ORDER.indexOf(b.axis) || natCmp(a.name, b.name));
    const key = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const stroke = scripts.find((f) => f._acts);
    if (stroke) batchActs.set(key, stroke._acts);
    scripts.forEach((f) => delete f._acts);
    const axes = F.AXIS_ORDER.filter((a) => scripts.some((f) => f.axis === a));
    const dur = Math.max(0, ...scripts.map((f) => f.end || 0));
    const file = g.video || scripts[0].path;
    return {
      key, batch: true, label: '', auto: titleFromFile(file) || g.base || 'Video',
      folder: '', draft: '', video: g.video || '', scriptPaths: scripts.map((f) => f.path), scripts,
      durationSec: dur, axes, previews: [], cover: 0, clip: null, uploads: [], logos: [],
      ctx: { duration: U.fmtTime(dur), multiAxis: axes.length > 1, axes: axes.map((a) => F.AXIS_LABEL[a] || a).join(' · ') },
      chips: {}, rawTerms: [], post: {}, mn: [], patreonImage: null, still: null,
      tags: 'todo', feature: false, updatedAt: new Date().toISOString()
    };
  }

  // ---- making one ----
  let batchInbox = null; // right-click files while the name box is open (they join it)
  let batchLast = null; // { C, at }: the batch a right-click just made (files a moment later join it)
  // From the right-click: when Explorer's selection couldn't be read (Windows passes only the file you clicked),
  // its folder's videos and funscripts are offered instead, so selecting them all still works
  const batchSkip = (n) => /\.timelapse\./i.test(U.basename(n)); // Tides' editing timelapse (and anything named like it)
  async function batchFolderFiles(dir) {
    let names = [];
    try { names = (await api.listDir(dir)).filter((e) => !e.dir).map((e) => e.name); } catch { /* unreadable */ }
    return names.filter((n) => (isVideo(n) || isFun(n)) && !batchSkip(n)).map((n) => U.join(dir, n));
  }
  async function batchFromRightClick(files, info = {}) {
    let paths = (files || []).filter((p) => !batchSkip(p));
    if (!info.selection && !info.folder && paths.length && paths.length <= Math.max(1, (info.clicked || []).length)) {
      const dirs = U.uniq(paths.map((p) => U.dirname(p)));
      if (dirs.length === 1) {
        const all = await batchFolderFiles(dirs[0]);
        const vids = all.filter(isVideo).length;
        if (vids > paths.filter(isVideo).length && await confirmBox('Use the whole folder?', `Windows passed only the file you right-clicked (${U.basename(paths[0])}), and the rest of what you selected couldn't be read from Explorer. Make the batch from every video in its folder (${vids} videos, with their funscripts)?`, 'The whole folder', 'Just this one')) paths = all;
      }
    }
    batchIncoming(paths);
  }
  function batchIncoming(paths) {
    if (!paths || !paths.length) return;
    if (batchInbox) { batchInbox.paths.push(...paths); return; }
    // (a straggler of the same right-click, a few seconds late: it joins; a new right-click makes a new batch)
    if (batchLast && S.collection && S.collection === batchLast.C && Date.now() - batchLast.at < 8000) { batchLast.at = Date.now(); batchAddPaths(paths); return; }
    batchInbox = { paths: paths.slice() };
    createBatchCollection(null).catch((err) => U.toast('Batch collection: ' + err.message, 'err', 8000)).finally(() => { batchInbox = null; });
  }
  // paths: the files (null: the right-click inbox, which can still grow while the name is asked)
  async function createBatchCollection(paths) {
    const files = () => (paths || (batchInbox ? batchInbox.paths : []));
    let groups = await batchGroup(files());
    const withScripts = groups.filter((g) => g.scripts.length).length;
    if (!withScripts) { U.toast('None of those has a funscript (a video\'s funscripts must be next to it, with its name)', 'warn', 8000); return null; }
    const folders = U.uniq(groups.map((g) => U.basename(g.dir)).filter(Boolean));
    const n0 = files().length;
    const name = await promptBox('New batch collection', `${withScripts} video${withScripts === 1 ? '' : 's'} with funscripts. A batch collection is one post with a compact row per video: an animated preview from the video, a title from its tags, a link to its post and its funscripts. Name it (it goes in the title and the folder name).`, folders.length === 1 ? folders[0] : '', 'Make it');
    if (name == null) return null;
    if (files().length !== n0) groups = await batchGroup(files()); // more came while you named it
    let root = (settings.postFolderRoot || '').trim() || (S.outputDir ? U.dirname(S.outputDir) : '');
    if (!root) { root = await api.chooseFolder(); if (!root) return null; }
    const folder = U.join(root, postFolderName(collSafe(name || 'Batch') + ' collection'));
    const file = U.join(folder, COLL_FILE);
    if (await api.exists(file)) {
      if (!(await confirmBox('That collection exists', `There's already a collection in ${U.basename(folder)}. Add these to it?`, 'Add them', 'Cancel'))) return null;
      if (S.collection) await saveCollection(true).catch(() => {}); else if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
      await openCollection(file);
      if (S.collection) { if (!S.collection.batch) { U.toast('That one is a regular collection: its videos are set up one by one', 'warn', 7000); return null; } await batchAddPaths(files()); batchLast = { C: S.collection, at: Date.now() }; }
      return file;
    }
    if (S.collection) await saveCollection(true).catch(() => {});
    else if (S.files.video && S.outputDir) await saveDraft().catch(() => {});
    startCollectionState(name, folder);
    const C = S.collection;
    C.batch = true;
    C.batchOpts = { ...BATCH_OPTS };
    for (const g of groups) { const it = g.scripts.length ? await batchItem(g) : null; if (it) C.items.push(it); }
    C.items.slice(0, 4).forEach((it) => { if (it.video) it.feature = true; });
    await saveCollection(true);
    await openCollection(file);
    batchLast = { C: S.collection, at: Date.now() };
    const skipped = groups.length - C.items.length;
    U.toast(`Batch collection: ${C.items.length} videos${skipped ? ` (${skipped} without a funscript left out)` : ''}. Their posts and previews are being read and made.`, 'ok', 7000);
    return file;
  }
  async function batchAddPaths(paths) {
    const C = S.collection;
    if (!C || !C.batch) return;
    const groups = await batchGroup(paths);
    let added = 0, had = 0, none = 0;
    for (const g of groups) {
      if (!g.scripts.length) { none++; continue; }
      if (C.items.some((it) => (g.video && it.video && samePath(it.video, g.video)) || (!g.video && (it.scriptPaths || []).some((p) => g.scripts.some((s) => samePath(s, p)))))) { had++; continue; }
      const it = await batchItem(g);
      if (it) { C.items.push(it); added++; }
    }
    collChanged(true);
    batchResume();
    U.toast(`${added} video${added === 1 ? '' : 's'} added${had ? `, ${had} already in it` : ''}${none ? `, ${none} without a funscript left out` : ''}`, added ? 'ok' : 'warn', 6000);
  }

  // ---- its post and tags ----
  async function readSourceFull(url) {
    const hit = Sites.fromUrl(url, settings.sites);
    if (!hit) return null;
    const site = hit.site;
    const method = fetchMethodFor(site);
    const apiUrl = site.apiUrlTemplate ? site.apiUrlTemplate.replace('{id}', encodeURIComponent(hit.id)) : null;
    let res = await api.scrape({ url, script: Sites.extractorFor(site, settings), apiUrl, method: method === 'api' ? 'api' : 'page', timeoutMs: 20000, showOnTimeout: false });
    if (res && res.ok && res.via === 'api' && emptyInfo(site, res.data)) res = await api.scrape({ url, script: Sites.extractorFor(site, settings), method: 'page', timeoutMs: 20000, showOnTimeout: false });
    if (!res || !res.ok) return { site, id: hit.id, error: (res && res.error) || 'no answer' };
    return { site, id: hit.id, raw: res.data, norm: Sites.normalize(site.id, res.data, settings) };
  }
  // a title from its tags: its characters (series) - what happens, like a post's title
  function batchLabel(chips, title) {
    const pick = (g) => Tags.starList(chips, g) || Tags.onList(chips, g);
    const ch = pick('characters').slice(0, 3).join(', '), se = pick('series')[0] || '';
    const acts = (Tags.starList(chips, 'activities') || Tags.onList(chips, 'activities').slice(0, 2)).join(', ');
    if (!ch && !se) return /^[\x20-\x7EÀ-ɏ]+$/.test(title || '') ? tidyTitle(title) : '';
    return tidyTitle(`${ch}${se ? ` (${se})` : ''}${acts ? ` - ${acts}` : ''}`);
  }
  function batchSetSource(it, site, id, url) {
    it.ctx = { ...it.ctx, sourceSite: site.name, sourceUrl: url, sourceId: id };
    it.mn = [{ site: site.name, siteId: site.id, url, primary: true, label: '' }];
  }
  async function batchReadTags(it) {
    const sites = (settings.sites || []).filter((x) => x.enabled !== false && x.urlTemplate);
    const file = it.video || (it.scriptPaths || [])[0] || '';
    let pick = null;
    if (it.ctx && it.ctx.sourceUrl) { const h = Sites.fromUrl(it.ctx.sourceUrl, settings.sites); if (h) pick = { site: h.site, id: h.id, url: it.ctx.sourceUrl }; }
    if (!pick) { const c = Sites.detect(file, sites)[0]; if (c) pick = { site: c.site, id: c.id, url: c.url }; }
    if (!pick) {
      // saved under its title (Rule34Video): its post found by the title
      const words = titleFromFile(file), base = U.stripExt(U.basename(file));
      if (!/\d{3,}/.test(base) && qcWords(words).length >= 2) {
        batchStatus.set(it.key, 'Searching for its post by its title…'); batchRowUpdate(it);
        const f = await siteTurn('https://rule34video.com/', () => qcFindByTitle(words, () => {}), 1500).catch(() => null);
        if (f && f.pick) { const h = Sites.fromUrl(f.pick.url, settings.sites); if (h) pick = { site: h.site, id: h.id, url: f.pick.url }; }
      }
    }
    if (!pick) { it.tags = 'nosite'; return; }
    batchSetSource(it, pick.site, pick.id, pick.url);
    batchStatus.set(it.key, `Reading its tags on ${pick.site.name}…`); batchRowUpdate(it);
    const r = await siteTurn(pick.url, () => readSourceFull(pick.url), 1500).catch((err) => ({ error: err.message }));
    if (!r || !r.norm) { it.tags = 'fail'; it.tagErr = (r && r.error) || 'no answer'; return; }
    it.chips = Tags.buildChips(r.norm, settings);
    it.studios = (r.norm.meta && r.norm.meta.studios) || [];
    const raw = r.raw || {}, terms = [];
    if (raw.typed) Object.values(raw.typed).forEach((l) => terms.push(...l));
    ['hashtags', 'genreTags', 'genres', 'tags', 'artists', 'characters', 'series', 'activities'].forEach((k) => Array.isArray(raw[k]) && terms.push(...raw[k]));
    it.rawTerms = U.uniq(terms);
    const on = (g) => Tags.onList(it.chips, g).join(', ');
    it.ctx = { ...it.ctx, videoTitle: r.norm.title || '', artists: on('artists'), characters: on('characters'), series: on('series'), activities: on('activities'),
      originalArtistUrl: (r.norm.meta && r.norm.meta.originalArtistUrl) || '', hasVideoInfo: true };
    it.auto = batchLabel(it.chips, r.norm.title) || it.auto;
    it.tags = 'ok'; delete it.tagErr;
  }

  // ---- its animated preview ----
  const batchMadeKey = (it) => { const o = batchOpts(); return JSON.stringify([it.clip ? [Math.round(it.clip.start * 100), it.clip.len] : null, o.secs, o.box, o.fps, it.video]); };
  const batchNeedsPreview = (it) => !!it.video && (!(it.previews || []).length || it.made !== batchMadeKey(it));
  // the busiest few seconds of its stroke script (else a third of the way in)
  async function batchAutoStart(it, dur, len) {
    let acts = batchActs.get(it.key);
    if (!acts) {
      const f = (it.scripts || []).find((x) => x.axis === 'stroke');
      if (f) { try { acts = F.parse(await api.readText(f.path)).actions; batchActs.set(it.key, acts); } catch { acts = null; } }
    }
    const hit = acts && acts.length > 2 ? F.findHighAction({ stroke: { actions: acts } }, dur, len, 1)[0] : null;
    return hit ? hit.start : Math.max(0, dur * 0.33);
  }
  async function batchRender(it, dir) {
    if (!it.video || !(await api.exists(it.video))) throw new Error('its video isn\'t there');
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) throw new Error('ffmpeg not found (Settings)');
    const o = batchOpts();
    const v = await R.loadVideo(it.video, 60000);
    try {
      const dur = v.duration || it.durationSec || 0;
      const len = Math.max(1, Math.min(it.clip && it.clip.len ? it.clip.len : o.secs, dur || o.secs));
      let start = it.clip && it.clip.start != null ? it.clip.start : await batchAutoStart(it, dur, len);
      start = U.clamp(start, 0, Math.max(0, dur - len));
      const vw = v.videoWidth || 16, vh = v.videoHeight || 9;
      // twice the size it shows at, so it stays sharp
      const k = Math.min((o.box * 2) / vw, (o.box * 1.5) / vh, 1);
      const W = Math.max(2, Math.round((vw * k) / 2) * 2), H = Math.max(2, Math.round((vh * k) / 2) * 2);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d');
      const wo = S.wm ? wmOpts('clip') : null;
      const fps = o.fps, n = Math.max(2, Math.round(len * fps));
      const id = await api.encodeBegin();
      for (let f = 0; f < n; f++) {
        await R.seek(v, start + f / fps);
        ctx.drawImage(v, 0, 0, W, H);
        if (wo && wo.on) AIR.Watermark.draw(ctx, W, H, wo.pos, wo.variant, f / fps, wo.opacity);
        await api.encodeFrame(id, f, await U.canvasToBuffer(cv, 'image/jpeg', 0.9), 'jpg');
        if (f % 6 === 0) { batchStatus.set(it.key, `Making its preview… ${Math.round(((f + 1) / n) * 100)}%`); batchRowUpdate(it); }
      }
      const name = `preview_${it.key}.webp`;
      const res = await api.encodeFinish(id, { fps, format: 'webp', outPath: U.join(dir, name), quality: 60, ffmpeg: settings.ffmpegPath });
      if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
      // a still from the middle of it, for its card on the download page
      await R.seek(v, start + len / 2);
      ctx.drawImage(v, 0, 0, W, H);
      const sname = `still_${it.key}.jpg`;
      const sw = await api.writeBinary(U.join(dir, sname), await U.canvasToBuffer(cv, 'image/jpeg', 0.88));
      it.durationSec = dur;
      it.ctx = { ...it.ctx, duration: U.fmtTime(dur) };
      it.clip = { start, len, auto: !(it.clip && it.clip.start != null) || !!(it.clip && it.clip.auto) };
      it.previews = [{ name, path: res.outPath, w: W, h: H, size: res.size, start, end: start + len }];
      it.uploads = [{ name, path: res.outPath }];
      it.still = { path: sw.path, w: W, h: H };
      it.made = batchMadeKey(it);
      it.updatedAt = new Date().toISOString();
      delete it.renderErr;
    } finally { try { v.removeAttribute('src'); v.load(); v.remove(); } catch { /* gone */ } }
  }

  // ---- the background work while the batch is open ----
  function batchResume() {
    const C = S.collection;
    if (!C || !C.batch || !S.outputDir) return;
    if (batchRun && batchRun.C === C) { batchRun.kick = true; return; }
    const run = batchRun = { C, dir: S.outputDir, stop: false, kick: false };
    const alive = () => !run.stop && S.collection === C;
    const tagLoop = async () => {
      for (;;) {
        if (!alive()) return;
        const todo = C.items.filter((it) => it.tags === 'todo' && !it.tagBusy).slice(0, 6);
        if (!todo.length) return;
        await Promise.all(todo.map(async (it) => {
          it.tagBusy = true;
          try { await batchReadTags(it); } catch (err) { it.tags = 'fail'; it.tagErr = err.message; } finally { delete it.tagBusy; batchStatus.delete(it.key); }
          if (S.collection === C) batchChanged(it);
        }));
      }
    };
    const previewLoop = async () => {
      for (;;) {
        if (!alive()) return;
        const it = C.items.find((x) => batchNeedsPreview(x) && !x.renderErr);
        if (!it) return;
        batchStatus.set(it.key, 'Making its preview…'); batchRowUpdate(it);
        try { await batchRender(it, run.dir); } catch (err) { it.renderErr = err.message; }
        batchStatus.delete(it.key);
        if (S.collection === C) batchChanged(it);
      }
    };
    Promise.all([tagLoop(), previewLoop()]).finally(() => {
      if (batchRun === run) batchRun = null;
      if (S.collection === C) { collSync(); renderCollList(); refreshAll(); collSaveSoon(); if (run.kick) batchResume(); }
    });
  }
  let batchSoonT = 0;
  function batchChanged(it) {
    batchRowUpdate(it);
    clearTimeout(batchSoonT);
    batchSoonT = setTimeout(() => { if (!S.collection || !S.collection.batch) return; collSync(); renderBatchHead(); renderCollection(); refreshAll(); collSaveSoon(); }, 500);
  }
  // a video's Patreon picture or fixed source, from the Builder (Edit): its row keeps its own preview
  function batchMerge(old, snap) {
    const out = { ...old, folder: snap.folder, draft: snap.draft, thumbCrop: snap.thumbCrop, updatedAt: snap.updatedAt, patreonImage: snap.patreonImage || old.patreonImage };
    const sc = snap.ctx || {};
    if (sc.sourceUrl) {
      out.ctx = { ...old.ctx, sourceUrl: sc.sourceUrl, sourceSite: sc.sourceSite, sourceId: sc.sourceId };
      for (const k of ['videoTitle', 'artists', 'characters', 'series', 'activities', 'originalArtistUrl']) if (sc[k]) out.ctx[k] = sc[k];
      if ((snap.mn || []).length) out.mn = snap.mn;
      if (snap.chips && Tags.GROUPS.some((g) => (snap.chips[g] || []).length)) { out.chips = snap.chips; out.rawTerms = snap.rawTerms; out.auto = snap.auto || old.auto; }
      out.tags = 'ok';
    }
    return out;
  }
  // the topic list thumbnail of a batch: every video with a preview (or only the ticked ones), a page of them
  // at a time, each page playing their previews, a short fade to the next page, with dots for the pages
  // (like the Patreon slideshow) and each video's number in its corner
  // marker: the pages shown as dots, a page count ("3 / 34"), none, or auto (dots up to 15 pages, then the count);
  // maxPages: 'all', 'auto' (at most 20, which keeps it under EroScripts' 8 MB) or at most that many pages (then
  // videos are picked evenly from the whole post); numbers: off unless you turn it on (each video's number in
  // its corner; 0.65.0's "nums" was on by itself, so it isn't read)
  const BATCH_AUTO_PAGES = 20;
  const batchThumbOpts = () => {
    const t = (S.collection && S.collection.thumbPages) || {};
    const o = { which: 'all', per: 'auto', secs: 2, marker: 'auto', maxPages: 'auto', ...t, numbers: t.numbers === true };
    if (!t.marker && t.dots === false) o.marker = 'none';
    return o;
  };
  // the pages: { per, pages: [[items]], total (videos it could show), sampled }
  function batchThumbPlan(items) {
    const o = batchThumbOpts(), per = batchPerPage(items);
    let list = items;
    const max = o.maxPages === 'auto' ? BATCH_AUTO_PAGES : Number(o.maxPages);
    const sampled = max > 0 && Math.ceil(items.length / per) > max;
    if (sampled) {
      const m = max * per;
      list = Array.from({ length: m }, (_, i) => items[Math.round((i * (items.length - 1)) / Math.max(1, m - 1))]).filter((x, i, a) => a.indexOf(x) === i);
    }
    const pages = [];
    for (let i = 0; i < list.length; i += per) pages.push(list.slice(i, i + per));
    return { per, pages, total: items.length, sampled, shown: list.length };
  }
  const batchMarker = (o, n) => (n < 2 || o.marker === 'none' ? 'none' : o.marker === 'dots' || o.marker === 'count' ? o.marker : n <= 15 ? 'dots' : 'count');
  const batchThumbItems = () => {
    const C = S.collection;
    if (!C) return [];
    const has = (it) => it.video && (it.previews || []).length && !batchNeedsPreview(it);
    if (batchThumbOpts().which === 'ticked') { const t = C.items.filter((it) => it.feature && has(it)); if (t.length) return t; }
    return C.items.filter(has);
  };
  const BATCH_GRIDS = { 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3] };
  // Auto: as many as stay easy to tell apart at the topic list's size (mostly upright videos: 6 a page, else 4)
  function batchAutoPer(items) {
    const up = items.filter((it) => { const p = (it.previews || [])[0]; return p && p.h > p.w * 1.1; }).length;
    return up > items.length / 2 ? 6 : 4;
  }
  function batchPerPage(items) {
    const o = batchThumbOpts();
    return BATCH_GRIDS[o.per] ? Number(o.per) : batchAutoPer(items);
  }
  async function makeBatchThumb() {
    const C = S.collection;
    const items = batchThumbItems();
    if (!items.length) { U.toast('No previews made yet', 'warn'); return; }
    const ff = await api.encodeCheck(settings.ffmpegPath);
    if (!ff.ok) { U.toast('ffmpeg not found (Settings)', 'err', 6000); return; }
    const tc = settings.thumb || { width: 200, height: 140, seconds: 3, fps: 12, format: 'webp' };
    const W = tc.width || 200, H = tc.height || 140, fps = tc.fps || 12; // (as above: bigger shows still in topic lists)
    const o = batchThumbOpts();
    const plan = batchThumbPlan(items), per = plan.per, [cols, rows] = BATCH_GRIDS[per], pages = plan.pages;
    const marker = batchMarker(o, pages.length);
    const secs = Math.max(1, Number(o.secs) || 2), fade = pages.length > 1 ? Math.min(0.4, secs / 4) : 0;
    const n = Math.max(2, Math.round(pages.length * secs * fps));
    const g = Math.max(2, Math.round(Math.min(W, H) / 90));
    const cw = (W - g * (cols - 1)) / cols, ch = (H - g * (rows - 1)) / rows;
    // a page's cells, filling the picture: a page with fewer (the last one) has fewer rows, and a row with
    // fewer is shared out between them, so nothing is left empty
    const cellsOf = (count) => {
      const ru = Math.max(1, Math.ceil(count / cols)), rh = (H - g * (ru - 1)) / ru;
      return Array.from({ length: count }, (_, k) => {
        const r = Math.floor(k / cols), inRow = Math.min(cols, count - r * cols), c = k - r * cols;
        const w = (W - g * (inRow - 1)) / inRow;
        const x0 = Math.round(c * (w + g)), x1 = c === inRow - 1 ? W : Math.round(c * (w + g) + w);
        const y0 = Math.round(r * (rh + g)), y1 = r === ru - 1 ? H : Math.round(r * (rh + g) + rh);
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      });
    };
    const note = $('#collThumbNote'), btn = $('#btnCollThumb');
    collThumbBusy = true; btn.disabled = true;
    const open = new Map(); // key -> its preview, decoded (the page on screen and the next one)
    const picOf = async (it) => { if (!open.has(it.key)) open.set(it.key, await openPic(it.previews[0].path)); return open.get(it.key); };
    const keepOnly = (keys) => { for (const [k, p] of open) if (!keys.has(k)) { try { p.dec.close(); } catch { /* closed */ } open.delete(k); } };
    try {
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      const fsN = Math.max(10, Math.round(Math.min(cw, ch) / 9));
      const drawPage = async (pi, t, alpha) => {
        const page = pages[pi], cells = cellsOf(page.length);
        ctx.save(); ctx.globalAlpha = alpha;
        ctx.fillStyle = '#08142a'; ctx.fillRect(0, 0, W, H);
        for (let k = 0; k < page.length; k++) {
          const it = page[k], r = cells[k], p = await picOf(it);
          const src = await picAt(p, t);
          // filled (cropped to its cell around the middle), so each one is as big as it can be
          const s = Math.max(r.w / p.w, r.h / p.h), sw = r.w / s, sh = r.h / s;
          ctx.drawImage(src, (p.w - sw) / 2, (p.h - sh) / 2, sw, sh, r.x, r.y, r.w, r.h);
          if (o.numbers) {
            const num = String(C.items.indexOf(it) + 1);
            ctx.font = `800 ${fsN}px "Segoe UI", system-ui, sans-serif`;
            const tw = ctx.measureText(num).width, pad = Math.round(fsN * 0.3);
            ctx.fillStyle = 'rgba(8,20,42,0.6)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(r.x + 3, r.y + 3, tw + pad * 2, fsN + pad, 4); else ctx.rect(r.x + 3, r.y + 3, tw + pad * 2, fsN + pad);
            ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
            ctx.fillText(num, r.x + 3 + pad, r.y + 3 + (fsN + pad) / 2 + 1);
          }
        }
        ctx.restore();
      };
      const wo = S.wm ? wmOpts('thumb') : null;
      const id = await api.encodeBegin();
      for (let f = 0; f < n; f++) {
        const T = f / fps, k = Math.min(pages.length - 1, Math.floor(T / secs)), t = T - k * secs;
        const nextK = (k + 1) % pages.length;
        keepOnly(new Set([...pages[k], ...(fade ? pages[nextK] : [])].map((it) => it.key)));
        // a page plays from `fade` in, the part it already played while fading in (the last page fades into
        // the first, so it loops without a jump)
        await drawPage(k, t + fade, 1);
        if (fade && t > secs - fade) await drawPage(nextK, t - (secs - fade), (t - (secs - fade)) / fade);
        const showK = fade && t > secs - fade / 2 ? nextK : k;
        const bw = C.badge !== false ? drawCollBadge(ctx, W, H, `${C.items.length} SCRIPTS`, false, pages.length > 1 ? 13 : 9) : 0;
        if (marker === 'count') {
          // many pages: "3 / 34" instead of a row of dots
          const fs = Math.max(11, Math.round(H / 15)), txt = `${showK + 1} / ${pages.length}`;
          ctx.save();
          ctx.font = `800 ${fs}px "Segoe UI", system-ui, sans-serif`;
          const tw = ctx.measureText(txt).width, pw = Math.round(fs * 0.55), bh = Math.round(fs * 1.5);
          let x = (W - tw) / 2 - pw;
          if (bw && x + tw + pw * 2 > W - bw - 6) x = Math.round(fs * 0.4);
          const y = H - bh - Math.round(fs * 0.4);
          ctx.fillStyle = 'rgba(8,20,42,0.75)';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, tw + pw * 2, bh, bh / 2); else ctx.rect(x, y, tw + pw * 2, bh);
          ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, x + pw, y + bh / 2 + 1);
          ctx.restore();
        }
        if (marker === 'dots') {
          const r = Math.max(3, Math.round(H / 80)), gap = r * 3.2, y = H - r * 2.6;
          let x = W / 2 - ((pages.length - 1) * gap) / 2;
          // too many to centre clear of the number of scripts: from the left
          if (bw && x + (pages.length - 1) * gap + r * 2 > W - bw - r * 2) x = r * 3;
          for (let d = 0; d < pages.length; d++, x += gap) {
            ctx.beginPath(); ctx.arc(x, y, d === showK ? r * 1.3 : r, 0, Math.PI * 2);
            ctx.fillStyle = d === showK ? '#ffffff' : 'rgba(255,255,255,0.5)'; ctx.fill();
            ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
          }
        }
        if (wo && wo.on) AIR.Watermark.draw(ctx, W, H, wo.pos, wo.variant, T, wo.opacity);
        await api.encodeFrame(id, f, await U.canvasToBuffer(canvas, 'image/jpeg', 0.92), 'jpg');
        if (f % 6 === 0) note.textContent = `Making the thumbnail… page ${k + 1} of ${pages.length}, ${Math.round(((f + 1) / n) * 100)}%`;
      }
      const format = tc.format || 'webp';
      const name = `thumbnail.${format}`;
      const res = await api.encodeFinish(id, { fps, format, outPath: U.join(S.outputDir, name), quality: 65, ffmpeg: settings.ffmpegPath });
      if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
      S.media.thumb = { path: res.outPath, size: res.size, w: W, h: H, format, name, made: collThumbKey(), pages: pages.length, per };
      S.uploads[name] = U.mediaUrl(res.outPath) + '?v=' + Date.now();
      thumbRemade(name);
      collThumbBusy = false;
      await saveCollection(true);
      if (res.size > 8 * 1048576) U.toast(`Thumbnail made, but it's ${U.fmtBytes(res.size)}: over EroScripts' 8 MB upload limit. Set Pages to at most 20 (or 10), or each page shorter, and make it again.`, 'warn', 12000);
      else U.toast(`Thumbnail made: ${plan.shown} videos on ${pages.length} page${pages.length === 1 ? '' : 's'}${plan.sampled ? ` (picked evenly from all ${plan.total})` : ''} (${U.fmtBytes(res.size)})`, 'ok', 6000);
    } catch (err) {
      U.toast('Thumbnail: ' + err.message, 'err', 8000);
    } finally {
      collThumbBusy = false; btn.disabled = false;
      keepOnly(new Set());
      refreshAll();
    }
  }
  // the thumbnail's choices (a batch)
  function renderBatchThumbOpts() {
    const host = $('#batchThumbOpts');
    const C = S.collection;
    if (!host) return;
    host.classList.toggle('hidden', !(C && C.batch));
    if (!C || !C.batch || host.contains(document.activeElement)) return;
    host.innerHTML = '';
    const o = batchThumbOpts();
    const set = (k, v) => { C.thumbPages = { ...batchThumbOpts(), [k]: v }; collSaveSoon(); renderCollList(); refreshAll(); };
    const sel = (k, list, title) => { const s = el('select', { title }, ...list.map(([v, t]) => el('option', { value: v }, t))); s.value = String(o[k]); s.addEventListener('change', () => set(k, /^\d+(\.\d+)?$/.test(s.value) ? Number(s.value) : s.value)); return s; };
    const chk = (k, text, title) => { const c = el('input', { type: 'checkbox', checked: o[k] !== false }); c.addEventListener('change', () => set(k, c.checked)); return el('label', { class: 'inline small', title }, c, text); };
    const items = batchThumbItems(), withPv = items.length ? items : C.items.filter((it) => (it.previews || []).length);
    const auto = batchAutoPer(withPv), plan = batchThumbPlan(items), pages = Math.max(1, plan.pages.length);
    const mk = batchMarker(o, pages);
    host.append(
      el('div', { class: 'row small wrap' },
        el('label', { class: 'inline' }, 'Videos ', sel('which', [['all', 'All of them'], ['ticked', 'Only the ticked ones']], 'Which videos are in it: all with a preview, or only the ones ticked Thumbnail in the list')),
        el('label', { class: 'inline' }, 'A page ', sel('per', [['auto', `Auto (${auto})`], ['4', '4 (2 × 2)'], ['6', '6 (3 × 2)'], ['8', '8 (4 × 2)'], ['9', '9 (3 × 3)']], 'How many videos each page shows (Auto: as many as stay easy to tell apart at the topic list\'s size)')),
        el('label', { class: 'inline' }, 'Each page ', sel('secs', [['1.5', '1.5 s'], ['2', '2 s'], ['3', '3 s'], ['4', '4 s']], 'How long each page shows before it fades to the next'))),
      el('div', { class: 'row small wrap' },
        el('label', { class: 'inline' }, 'Pages ', sel('maxPages', [['auto', `Auto (at most ${BATCH_AUTO_PAGES})`], ['all', 'All'], ['30', 'At most 30'], ['20', 'At most 20'], ['10', 'At most 10']], 'With a lot of videos: at most this many pages, with videos picked evenly from the whole post (it keeps the thumbnail under EroScripts\' 8 MB; all of 200 videos is about 8 MB)')),
        el('label', { class: 'inline' }, 'Page marker ', sel('marker', [['auto', `Auto (${mk === 'count' ? 'page count' : mk === 'dots' ? 'dots' : 'none'})`], ['dots', 'Dots'], ['count', 'Page count (3 / 34)'], ['none', 'None']], 'Which page it\'s on: dots (up to about 15 pages), or a page count for many')),
        chk('numbers', 'Video numbers', 'Each video\'s number from the post in the corner of its picture (off: just the pictures)')),
      el('div', { class: 'muted small' }, `${plan.shown} video${plan.shown === 1 ? '' : 's'} on ${pages} page${pages === 1 ? '' : 's'}${plan.sampled ? `, picked evenly from all ${plan.total}` : ''} · ${U.fmtTime(pages * (Number(o.secs) || 2))} long`));
  }

  // ---- the list ----
  const batchRows = new Map(); // key -> its row
  function renderBatchHead() {
    const C = S.collection, host = $('#batchHead');
    if (!C || !host) return;
    const n = C.items.length;
    const tagged = C.items.filter((it) => it.tags === 'ok').length, pv = C.items.filter((it) => (it.previews || []).length && !batchNeedsPreview(it)).length;
    const busy = batchRun && batchRun.C === C;
    $('#batchProgress').textContent = `${n} videos · tags read for ${tagged} · previews made for ${pv}${busy ? ' · working…' : ''}`;
  }
  function renderBatchList(host) {
    const C = S.collection;
    batchRows.clear();
    const o = batchOpts();
    const setOpt = async (k, v) => {
      if (C.items.some((it) => (it.previews || []).length) && !(await confirmBox('Make every preview again?', 'Changing this makes every video\'s preview again (in the background).', 'Make them again', 'Cancel'))) { renderCollList(); return; }
      C.batchOpts = { ...batchOpts(), [k]: v };
      C.items.forEach((it) => { delete it.renderErr; });
      collChanged(true); batchResume();
    };
    const secs = el('select', { title: 'How long each video\'s animated preview is' }, ...[2, 3, 4, 5, 6, 8].map((x) => el('option', { value: x }, `${x} s`)));
    secs.value = String(o.secs);
    secs.addEventListener('change', () => setOpt('secs', Number(secs.value)));
    const size = el('select', { title: 'The size each preview shows at in the topic (it\'s made at twice that, so it stays sharp)' }, ...[[240, 'Small'], [320, 'Medium'], [400, 'Large']].map(([v, t]) => el('option', { value: v }, t)));
    size.value = String(o.box);
    size.addEventListener('change', () => setOpt('box', Number(size.value)));
    const fails = C.items.filter((it) => it.tags === 'fail' || it.tags === 'nosite');
    host.appendChild(el('div', { class: 'batch-head', id: 'batchHead' },
      el('div', { class: 'row small' }, el('b', { id: 'batchProgress' }, ''), el('span', { style: { flex: '1' } }),
        el('label', { class: 'inline' }, 'Preview ', secs), el('label', { class: 'inline' }, 'Size ', size)),
      el('div', { class: 'row small' },
        fails.length ? el('button', { class: 'btn ghost small', title: 'Find their posts and read their tags again', onclick: () => { fails.forEach((it) => { it.tags = 'todo'; }); collChanged(true); batchResume(); } }, `Read tags again (${fails.length} not found)`) : null,
        C.items.some((it) => it.renderErr) ? el('button', { class: 'btn ghost small', onclick: () => { C.items.forEach((it) => delete it.renderErr); collChanged(true); batchResume(); } }, 'Try the failed previews again') : null,
        el('span', { class: 'muted' }, batchThumbOpts().which === 'ticked' ? 'Thumbnail: tick the videos for the topic list thumbnail.' : 'The topic list thumbnail goes through all of them, a page at a time (step 1, Thumbnail).'))));
    const list = el('div', { class: 'batch-list' });
    C.items.forEach((it, i) => { const r = batchRowEl(it, i); batchRows.set(it.key, r); list.appendChild(r); });
    if (!C.items.length) list.appendChild(el('div', { class: 'coll-empty muted small' }, 'No videos yet: + Add files… (or drop videos and funscripts here).'));
    host.appendChild(list);
    renderBatchHead();
  }
  function batchRowUpdate(it) {
    const old = batchRows.get(it.key);
    const C = S.collection;
    if (!old || !old.isConnected || !C) return;
    const i = C.items.indexOf(it);
    if (i < 0) return;
    // the label being typed in stays as it is
    if (old.contains(document.activeElement)) { const st = old.querySelector('.batch-status'); if (st) st.textContent = batchStatusText(it); return; }
    const r = batchRowEl(it, i);
    old.replaceWith(r);
    batchRows.set(it.key, r);
    renderBatchHead();
  }
  function batchStatusText(it) {
    const now = batchStatus.get(it.key);
    if (now) return now;
    const bits = [];
    if (it.tags === 'todo') bits.push('waiting to read its tags');
    else if (it.tags === 'nosite') bits.push('no post found from its file name (Post link…)');
    else if (it.tags === 'fail') bits.push(`couldn't read its tags (${it.tagErr || 'no answer'}): its title is from the file name`);
    if (!it.video) bits.push('no video found next to its funscript, so no preview');
    else if (it.renderErr) bits.push('preview failed: ' + it.renderErr);
    else if (batchNeedsPreview(it)) bits.push('its preview is waiting');
    return bits.join(' · ');
  }
  function batchRowEl(it, i) {
    const C = S.collection;
    const pv = (it.previews || [])[0];
    const label = el('input', { class: 'coll-label', value: it.label || '', placeholder: it.auto || `Video ${i + 1}`, title: 'Its title in the post (blank: ' + (it.auto || 'from its tags') + ')' });
    label.addEventListener('input', () => { it.label = label.value.trim(); refreshAll(); collSaveSoon(); });
    const c = it.ctx || {};
    const feat = el('input', { type: 'checkbox', checked: !!it.feature, disabled: !it.video || batchThumbOpts().which !== 'ticked' });
    feat.addEventListener('change', () => { it.feature = feat.checked; refreshAll(); collSaveSoon(); });
    const bits = [U.fmtTime(it.durationSec || 0), (it.axes || []).map((a) => F.AXIS_LABEL[a] || a).join(' · '), `${(it.scripts || []).length} script${(it.scripts || []).length === 1 ? '' : 's'}`, it.patreonImage ? 'Patreon picture ✓' : ''].filter(Boolean);
    const src = c.sourceUrl ? el('a', { href: '#', title: c.sourceUrl, onclick: (e) => { e.preventDefault(); api.openExternal(c.sourceUrl); } }, `${c.sourceSite || 'post'}${c.sourceId ? ' #' + c.sourceId : ''}`) : el('span', { class: 'muted' }, 'no post link');
    return el('div', { class: 'batch-row' + ((it.missing || []).length ? ' missing' : '') },
      el('div', { class: 'coll-move' },
        el('button', { class: 'btn ghost tiny', disabled: i === 0, title: 'Up', onclick: () => collMove(i, -1) }, '▲'),
        el('span', { class: 'coll-num' }, String(i + 1)),
        el('button', { class: 'btn ghost tiny', disabled: i === C.items.length - 1, title: 'Down', onclick: () => collMove(i, 1) }, '▼')),
      pv ? el('img', { class: 'batch-pv', src: U.mediaUrl(pv.path) + '?v=' + encodeURIComponent(it.made || ''), title: 'Its preview in the post' }) : el('div', { class: 'batch-pv empty' }, it.video ? '…' : 'no video'),
      el('div', { class: 'coll-body' }, label,
        el('div', { class: 'muted small' }, bits.join(' · '), ' · ', src),
        el('div', { class: 'small batch-status' }, batchStatusText(it)),
        (it.missing || []).length ? el('div', { class: 'bad small' }, 'Missing: ' + it.missing.join(', ')) : null),
      el('div', { class: 'batch-actions' },
        batchThumbOpts().which === 'ticked' ? el('label', { class: 'inline tiny', title: it.video ? 'In the topic list thumbnail' : 'No video' }, feat, 'Thumbnail') : null,
        el('div', { class: 'row' },
          el('button', { class: 'btn ghost small', disabled: !it.video, title: 'Pick the part of the video its preview shows', onclick: () => batchClip(it) }, 'Part…'),
          el('button', { class: 'btn ghost small', title: 'The link to its post (when it wasn\'t found, or is the wrong one); its tags are read from it', onclick: () => batchPostLink(it) }, 'Post link…')),
        el('div', { class: 'row' },
          el('button', { class: 'btn ghost small', title: 'Open it in the Builder: make its Patreon picture (step 7) or fix anything, then Save to the collection', onclick: () => collEdit(it.key) }, 'Edit'),
          el('button', { class: 'btn ghost small', title: 'Take it out of the collection', onclick: () => collRemove(it.key) }, '×'))));
  }
  async function batchPostLink(it) {
    const url = await promptBox('Its post', `The link to the post of ${it.label || it.auto} (any of your source sites). Its tags are read from it.`, (it.ctx && it.ctx.sourceUrl) || '', 'Use it');
    if (url == null) return;
    if (!url) { it.ctx = { ...it.ctx, sourceUrl: '', sourceSite: '', sourceId: '' }; it.mn = []; it.tags = 'nosite'; collChanged(true); return; }
    const h = /^https?:\/\//i.test(url) ? Sites.fromUrl(url, settings.sites) : null;
    if (!h) { U.toast('That isn\'t a post link of one of your source sites (Settings › Source sites)', 'warn', 7000); return; }
    batchSetSource(it, h.site, h.id, url);
    it.tags = 'todo';
    collChanged(true);
    batchResume();
  }
  // which part of the video its preview shows
  function batchClip(it) {
    const o = batchOpts();
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('wide');
    const v = el('video', { class: 'batch-clip-video', src: U.mediaUrl(it.video), controls: true, muted: true, playsInline: true });
    let start = it.clip && it.clip.start != null ? it.clip.start : 0, len = (it.clip && it.clip.len) || o.secs, loop = false;
    const lenSel = el('select', {}, ...[2, 3, 4, 5, 6, 8].map((x) => el('option', { value: x }, `${x} s`)));
    lenSel.value = String(len);
    const info = el('span', { class: 'mono small' });
    const show = () => { info.textContent = `${U.fmtTime(start, true)} to ${U.fmtTime(start + len, true)}`; };
    const setStart = (t) => { const d = v.duration || 0; start = U.clamp(t, 0, Math.max(0, d - len)); show(); };
    lenSel.addEventListener('change', () => { len = Number(lenSel.value); setStart(start); });
    v.addEventListener('loadedmetadata', () => { setStart(start); v.currentTime = start; });
    v.addEventListener('timeupdate', () => { if (loop && (v.currentTime >= start + len || v.currentTime < start - 0.3)) v.currentTime = start; });
    const close = () => { loop = false; try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* gone */ } $('#modal').classList.add('hidden'); box.classList.remove('wide'); };
    box.append(el('h2', {}, `Its preview: ${it.label || it.auto}`),
      el('p', { class: 'hint' }, 'Go to where its preview should start (play, or drag the video\'s own timeline), then Start here. Play the part loops it. Its stroke script\'s busiest part is used until you pick one.'),
      v,
      el('div', { class: 'row' },
        el('button', { class: 'btn small', onclick: () => setStart(v.currentTime || 0) }, 'Start here'),
        el('label', { class: 'inline small' }, 'Length ', lenSel), info, el('span', { style: { flex: '1' } }),
        el('button', { class: 'btn ghost small', onclick: () => { loop = true; v.currentTime = start; v.play().catch(() => {}); } }, 'Play the part'),
        el('button', { class: 'btn ghost small', onclick: async () => { setStart(await batchAutoStart(it, v.duration || it.durationSec || 0, len)); v.currentTime = start; } }, 'Its busiest part')),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn ghost', onclick: close }, 'Cancel'),
        el('button', { class: 'btn primary', onclick: () => { it.clip = { start, len, auto: false }; delete it.renderErr; close(); batchChanged(it); batchResume(); } }, 'Use this part')));
    show();
    $('#modal').classList.remove('hidden');
  }
  function batchChecks(add, b) {
    const C = S.collection;
    const list = (xs) => xs.slice(0, 6).map((it) => `${C.items.indexOf(it) + 1}. ${it.label || it.auto}`).join(', ') + (xs.length > 6 ? ` and ${xs.length - 6} more` : '');
    const noVid = C.items.filter((it) => !it.video);
    const noPv = C.items.filter((it) => it.video && (!(it.previews || []).length || batchNeedsPreview(it)));
    const failed = noPv.filter((it) => it.renderErr);
    const noSrc = C.items.filter((it) => !(it.ctx && it.ctx.sourceUrl));
    const noTags = C.items.filter((it) => it.tags === 'fail');
    const waiting = C.items.filter((it) => it.tags === 'todo');
    const miss = C.items.filter((it) => (it.missing || []).length);
    add(noPv.length ? (failed.length ? 'bad' : 'warn') : 'ok', noPv.length ? (failed.length ? `Previews failed for ${list(failed)} (Try the failed previews again)` : `${noPv.length} preview${noPv.length === 1 ? '' : 's'} still being made`) : 'Every video has its animated preview');
    if (noVid.length) add('warn', `No video (so no preview) for ${list(noVid)}`);
    if (waiting.length) add('warn', `Still reading the tags of ${waiting.length} video${waiting.length === 1 ? '' : 's'}`);
    add(noSrc.length ? 'warn' : 'ok', noSrc.length ? `No post link for ${list(noSrc)} (Post link…)` : 'Every video links to its post');
    if (noTags.length) add('warn', `Tags couldn't be read for ${list(noTags)}: their titles are from the file names`);
    if (miss.length) add('bad', `Files not found for ${list(miss)}`);
    const len = (b.esMarkdown || '').length;
    if (len > 30000) add('warn', `The EroScripts post is ${len.toLocaleString()} characters: EroScripts may not take more than 32,000 in one post (split it into two batches)`);
  }

  // ===========================================================================
  // Drafts
  // ===========================================================================
  async function saveDraft() {
    if (S.collection) return saveCollection(false);
    if (!S.outputDir) { U.toast('Load files first', 'warn'); return; }
    const draft = {
      savedAt: new Date().toISOString(), version: appInfo.version,
      files: { video: S.files.video || null, funscripts: S.files.funscripts.map((f) => f.path) },
      source: { siteId: S.source.siteId, id: S.source.id, url: S.source.url, raw: S.source.raw, status: S.source.status, exactUrl: S.source.exactUrl || null },
      meta: S.meta, chips: S.chips, unknown: S.unknown, rawTerms: S.rawTerms, post: S.post,
      clips: S.clips.map(({ id, start, end, score, source, label, include, isThumb, rendered, pos, ver }) => ({ id, start, end, score, source, label, include, isThumb, rendered, pos, ver: ver == null ? null : ver })),
      setLayouts: setLayoutsForDraft(), liveSet: S.liveSet == null ? null : S.liveSet,
      media: S.media, patreon: S.patreon, view: S.view, overlay: S.overlay, wm: S.wm, thumbCrop: S.thumbCrop, srcPic: S.srcPic,
      versions: { items: (S.versions.items || []).map(({ id, url, thumb, kind, include, labels, offset, picInclude }) => ({ id, url, thumb, kind, include, labels, offset, picInclude })), time: S.versions.time, frames: S.versions.frames }
    };
    const p = await api.writeText(U.join(S.outputDir, 'draft.json'), JSON.stringify(draft, null, 2));
    U.toast('Draft saved: ' + U.basename(U.dirname(p)) + '/draft.json', 'ok');
  }
  async function loadDraft(p) {
    try {
      const d = JSON.parse(await api.readText(p));
      S.source = { ...S.source, ...d.source };
      S.meta = d.meta || S.meta; S.chips = d.chips || S.chips; S.unknown = d.unknown || []; S.rawTerms = d.rawTerms || [];
      S.post = { ...S.post, ...d.post, titleOverride: { es: null, patreon: null, ...(d.post && d.post.titleOverride) } };
      // funscripts added by hand, and the manager's changes
      const extra = [];
      for (const p of S.post.extraFiles || []) if (await api.exists(p)) extra.push(p);
      S.post.extraFiles = extra;
      await readFunscripts(extra);
      rebuildScripts();
      renderFileInfo();
      await makeSpeedGraphs(false);
      S.clips = (d.clips || []).map((c) => ({ ...c, id: clipSeq++ }));
      S.patreon = { ...S.patreon, ...d.patreon };
      S.thumbCrop = d.thumbCrop || null;
      S.srcPic = d.srcPic || null;
      buildPatreonFrame();
      if (d.view) { S.view = { ...S.view, ...d.view }; syncViewControls(); }
      if (d.overlay) { S.overlay = { ...S.overlay, ...d.overlay }; syncOverlayControls(); }
      if (d.wm) { S.wm = { ...S.wm, ...d.wm, clip: { ...S.wm.clip, ...(d.wm.clip || {}) }, patreon: { ...S.wm.patreon, ...(d.wm.patreon || {}) }, thumb: { ...S.wm.thumb, ...(d.wm.thumb || {}) }, tag: { ...S.wm.tag, ...(d.wm.tag || {}) } }; syncWmControls(); }
      // each set's device and logo spot (view, overlay and wm above are the live set's)
      S.setLayouts = d.setLayouts || {};
      S.liveSet = d.liveSet == null ? null : d.liveSet;
      S.versions = { ...blankVersions(), ...(d.versions || {}) };
      S.versions.frames = [];
      // (a post folder that has moved: its files are found in the draft's own folder)
      const here = U.dirname(p);
      const find = async (q) => {
        if (!q) return null;
        if (await api.exists(q)) return q;
        const alt = U.join(here, U.basename(q));
        return (await api.exists(alt)) ? alt : null;
      };
      for (const f of (d.versions && d.versions.frames) || []) {
        const fp = f && (await find(f.path));
        if (fp) { const g = { ...f, path: fp }; S.versions.frames.push(g); S.uploads[g.name] = U.mediaUrl(fp) + '?v=' + Date.now(); }
      }
      renderVersions();
      S.media = { previews: [], thumb: null, speedGraphs: S.media.speedGraphs || [], patreonImage: null, sourceThumb: null, timelapse: null };
      const relink = async (m) => { const q = m && (await find(m.path)); return q ? { ...m, path: q } : null; };
      for (const c of S.clips) {
        const ok = await relink(c.rendered);
        c.rendered = ok;
        if (ok) S.uploads[U.basename(ok.path)] = U.mediaUrl(ok.path) + '?v=' + Date.now();
      }
      // speed lines saved with the draft are reused when their labels still match
      const savedSg = (d.media && d.media.speedGraphs) || [];
      for (const g of S.media.speedGraphs) {
        const old = savedSg.find((x) => x.name === g.name && x.title === g.title);
        const ok = await relink(old);
        if (ok) { Object.assign(g, ok, { temp: false }); S.uploads[g.name] = U.mediaUrl(ok.path) + '?v=' + Date.now(); }
      }
      for (const n of S.post.noteImages || []) { const q = await find(n.path); if (q) { n.path = q; S.uploads[n.name] = U.mediaUrl(q); } }
      S.media.variantThumbs = [];
      for (const v of (d.media && d.media.variantThumbs) || []) { const ok = await relink(v); if (ok) { S.media.variantThumbs.push(ok); S.uploads[ok.name] = U.mediaUrl(ok.path) + '?v=' + Date.now(); } }
      for (const k of ['thumb', 'patreonImage', 'sourceThumb', 'timelapse']) {
        const ok = await relink(d.media && d.media[k]);
        if (ok) { S.media[k] = ok; S.uploads[ok.name] = U.mediaUrl(ok.path) + '?v=' + Date.now(); }
      }
      timelapsePreview(); // (the editing timelapse: rendered for this one, or its finished picture until it is)
      renderSourceBox(); updateSourceUrl(); syncInputsFromState();
      autoTier(true);
      if (S.source.status === 'ok') setFetchStatus('Loaded from draft', 'ok');
      // a draft without other uploads yet: searched in the background, as for a new video
      if (S.source.status === 'ok' && !(S.post.altSources || []).length) setTimeout(() => startBgAltSearch(), 0);
      clipThumbsDirty = true;
      refreshAll();
      grabBlurFrame();
      U.toast('Draft loaded', 'ok');
    } catch (err) { U.toast('Draft could not be loaded: ' + err.message, 'err'); refreshAll(); }
  }

  // ===========================================================================
  // Modals
  // ===========================================================================
  function confirmBox(title, text, yes = 'OK', no = 'Cancel') {
    return new Promise((resolve) => {
      const box = $('#modalBox');
      box.innerHTML = '';
      const close = (v) => { $('#modal').classList.add('hidden'); resolve(v); };
      box.appendChild(el('h2', {}, title));
      box.appendChild(el('p', {}, text));
      box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => close(false) }, no), el('button', { class: 'btn primary', onclick: () => close(true) }, yes)));
      $('#modal').classList.remove('hidden');
    });
  }

  function openPostModal() {
    if (guardBlocked()) return;
    const b = buildPosts();
    if (ccGuard(b)) return;
    const mode = S.post.mode;
    const word = mode.toUpperCase();
    const cat = settings.esCategories[mode];
    const hard = checks(b, []).filter((c) => c.cls === 'bad');
    const box = $('#modalBox');
    box.innerHTML = '';
    const input = el('input', { placeholder: `Type ${word} to confirm`, style: { width: '100%', fontSize: '15px', textAlign: 'center' } });
    const go = el('button', { class: 'btn primary', disabled: true }, appInfo.postingLocked ? 'Run dry run' : 'Post');
    const already = !!(S.post.esTopicUrl || '').trim();
    const esChk = el('input', { type: 'checkbox', checked: !already });
    const ptChk = el('input', { type: 'checkbox', checked: !(S.post.patreonPostUrl || '').trim() });
    // the download page: made with a new post, or sent again on its own to fix or update it
    const mnOn = !!(settings.meganavy && settings.meganavy.on);
    const mnChk = el('input', { type: 'checkbox', checked: mnOn });
    const pageThere = !!(S.post.gateUrl || already);
    const mark = pageUpdateControls(pageThere);
    const markWrap = el('div', { class: pageThere && mnOn ? '' : 'hidden' }, mark.row);
    // Paidscripts Posts: Paidscripts.fun and the other sites (each ticked one is posted in its own window, after Patreon)
    const psOn = psReady();
    const psChk = el('input', { type: 'checkbox', checked: psOn && !(S.post.psUrl || '').trim(), disabled: !psOn });
    const otherChks = otherSitesList().map((o) => ({ o, c: el('input', { type: 'checkbox', checked: !((S.post.siteLinks || {})[o.id]) }) }));
    const any = () => esChk.checked || ptChk.checked || (mnOn && mnChk.checked) || psChk.checked || otherChks.some((x) => x.c.checked);
    // with EroScripts unticked (the topic is up), what only a new topic needs (its previews, title, tags,
    // upload sizes, the look-arounds) doesn't stop the Patreon post or the download page
    const ES_ONLY = /preview|8 MB upload limit|title length|required tag group|thumbnail|Look for other scripts|Look at the other uploads|source link/i;
    const blocking = () => (esChk.checked ? hard : hard.filter((h) => !ES_ONLY.test(h.txt)));
    const hardBanner = el('div', { class: 'banner danger' });
    const sync = () => {
      const bl = blocking();
      go.disabled = input.value.trim().toUpperCase() !== word || !any() || (!appInfo.postingLocked && bl.length > 0);
      markWrap.classList.toggle('hidden', !(pageThere && mnOn && mnChk.checked));
      hardBanner.classList.toggle('hidden', !hard.length);
      hardBanner.textContent = !hard.length ? '' : bl.length ? 'Fix first: ' + bl.map((h) => h.txt).join(' · ') : `Only for a new EroScripts topic (not blocking with EroScripts unticked): ${hard.map((h) => h.txt).join(' · ')}`;
      hardBanner.className = 'banner ' + (bl.length ? 'danger' : 'warn') + (hard.length ? '' : ' hidden');
    };
    input.addEventListener('input', sync);
    [esChk, ptChk, mnChk, psChk, ...otherChks.map((x) => x.c)].forEach((c) => c.addEventListener('change', sync));
    const close = () => $('#modal').classList.add('hidden');
    box.appendChild(el('h2', {}, 'Confirm post type'));
    box.appendChild(el('div', { class: 'confirm-mode ' + mode }, `${word} SCRIPT`));
    box.appendChild(el('div', { class: 'confirm-dest' },
      el('span', { class: 'k' }, 'EroScripts'), el('span', {}, `${cat.name} (category ${cat.id})`),
      el('span', { class: 'k' }, 'Patreon'), el('span', {}, mode === 'paid' ? `Paid members only${S.post.tierName ? ' (' + S.post.tierName + ')' : ''}, includes the Mega link` : 'Public post'),
      el('span', { class: 'k' }, 'Topic title'), el('span', {}, b.titles.es),
      el('span', { class: 'k' }, 'Patreon title'), el('span', {}, b.titles.pt),
      el('span', { class: 'k' }, 'Tags'), el('span', {}, `${b.tagInfo.final.length}: ${b.tagInfo.final.join(', ')}`),
      el('span', { class: 'k' }, 'Mega'), el('span', {}, megaPlan(b) ? `${megaPlan(b).folder}  (${megaPlan(b).files.length} file(s)${mode === 'paid' ? ', share link goes in the Patreon post' : ', backup only'})` : 'not used'),
      el('span', { class: 'k' }, 'Paidscripts.fun'), el('span', {}, !psOn ? psNotReadyText() : S.post.psUrl ? 'already posted: ' + S.post.psUrl : mode === 'paid' ? `For your Patreon members (${S.post.tierName || 'its tier'} and up), each gets their own marked copy` : 'Free, each download is a marked copy'),
      el('span', { class: 'k' }, 'Order'), el('span', { class: 'muted' }, (megaPlan(b) ? '0) Mega upload  ' : '') + '1) Paidscripts.fun post  2) EroScripts topic  3) Patreon post (by hand)' + (otherChks.length ? `  4) ${otherChks.map((x) => x.o.name).join(', ')} (by hand)` : '') + '  then every link is added to the topic and the Paidscripts.fun post')));
    box.appendChild(hardBanner);
    const ccRev = contentCheck(b).pt.filter((h) => h.level === 'review');
    if (ccRev.length) box.appendChild(el('div', { class: 'banner warn' }, `Patreon may flag these words in its post: ${ccRev.map((h) => `"${h.word}"`).join(', ')} (highlighted in the Patreon preview). Cancel to change them, or post as it is.`));
    if (appInfo.postingLocked) box.appendChild(el('div', { class: 'banner warn' }, 'Posting is locked in this build. Confirming only saves a dry-run file with exactly what would be sent. Nothing leaves your computer.'));
    else box.appendChild(el('div', { class: 'banner danger' }, 'This posts for real: the EroScripts topic goes up with your login as soon as you confirm. The Patreon post is made by you in Patreon\'s own editor (the app opens it and copies the text).'));
    if (already) box.appendChild(el('div', { class: 'banner warn' }, `This video already has an EroScripts topic (${S.post.esTopicUrl}). EroScripts is unticked so it doesn't get a second one.`));
    box.appendChild(el('div', { class: 'row' }, el('label', { class: 'inline', title: psOn ? '' : psNotReadyText() }, psChk, 'Paidscripts.fun'), el('label', { class: 'inline' }, esChk, 'EroScripts'), el('label', { class: 'inline' }, ptChk, 'Patreon'),
      ...otherChks.map((x) => el('label', { class: 'inline', title: (S.post.siteLinks || {})[x.o.id] ? 'Already posted: ' + S.post.siteLinks[x.o.id] : '' }, x.c, x.o.name)),
      mnOn ? el('label', { class: 'inline', title: pageThere ? 'Sends the post to MegaNavy again: its page is made over with what\'s here now' : 'Makes the post\'s download page (after the EroScripts topic is up)' }, mnChk, pageThere ? 'download page (update it)' : 'download page') : null));
    if (mnOn) box.appendChild(markWrap);
    if (already && mnOn) box.appendChild(el('p', { class: 'hint' }, 'To only fix or refresh the download page, leave EroScripts and Patreon unticked.'));
    box.appendChild(input);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), go));
    sync();
    go.addEventListener('click', async () => {
      if (input.value.trim().toUpperCase() !== word) return;
      go.disabled = true;
      await dlButtonsReady();
      postPlan = { ps: psOn && psChk.checked, others: otherChks.filter((x) => x.c.checked).map((x) => x.o.id) };
      if (!appInfo.postingLocked) { runLive(esChk.checked, ptChk.checked, mnOn && mnChk.checked, mnOn && mnChk.checked && pageThere ? mark.get() : {}); return; }
      const payload = {
        target: [esChk.checked ? 'eroscripts' : null, ptChk.checked ? 'patreon' : null].filter(Boolean).join('+') || 'none',
        mode, createdAt: new Date().toISOString(), outputDir: S.outputDir,
        mega: megaPlan(b),
        eroscripts: esChk.checked ? { title: b.titles.es, category: cat, tags: b.tagInfo.final, raw: b.esMarkdown, uploads: uploadList() } : null,
        patreon: ptChk.checked ? { title: b.titles.pt, audience: mode === 'paid' ? 'paid' : 'public', tier: S.post.tierName, body: b.ptMarkdown, html: b.ptHtml, tags: b.ptTags, image: S.media.patreonImage ? S.media.patreonImage.path : null } : null
      };
      const res = await api.submitPost(payload);
      box.innerHTML = '';
      box.appendChild(el('h2', {}, res.locked ? 'Dry run complete' : 'Result'));
      box.appendChild(el('p', {}, res.message || ''));
      if (res.dryRunFile) box.appendChild(el('p', { class: 'mono small' }, res.dryRunFile));
      box.appendChild(el('div', { class: 'modal-actions' },
        res.dryRunFile ? el('button', { class: 'btn ghost', onclick: () => api.showItem(res.dryRunFile) }, 'Show file') : null,
        el('button', { class: 'btn primary', onclick: close }, 'Close')));
    });
    $('#modal').classList.remove('hidden');
    setTimeout(() => input.focus(), 50);
  }
  // ---------------------------------------------------------------------------
  // Live posting: 0) Mega  1) EroScripts topic  2) Patreon post (by hand in
  // Patreon's editor)  3) the Patreon link added to the topic.
  // ---------------------------------------------------------------------------
  let postLogSink = null, patreonNavSink = null;
  // a Patreon post link, cleaned: patreon.com/posts/<title>-<id> or
  // patreon.com/<creator>/posts/<title>-<id>, without ?utm_… tracking.
  // Returns '' for anything else (the editor, /new, /edit pages).
  function ptPostUrl(u) {
    const m = /^https?:\/\/(?:www\.)?patreon\.com\/(?:[^/?#]+\/)*posts\/(?!new(?:[/?#]|$))[^/?#]*?\d+(?=[/?#]|$)/i.exec(String(u || '').trim());
    if (!m) return '';
    const rest = String(u).trim().slice(m[0].length);
    return /^\/edit\b/.test(rest) ? '' : m[0].replace(/^http:/, 'https:');
  }
  function applyUploads(raw, map) {
    let out = raw;
    for (const [ph, short] of Object.entries(map || {})) out = out.split(ph).join(short);
    return out;
  }
  // keeps the post in the library (for "More scripts" in later topics) and
  // remembers which earlier thumbnails are now uploaded, so they're reused
  // the download page details go in the post's library record (Edit tab uses them)
  async function rememberPage(page) {
    const all = (await api.loadRecords()) || [];
    const rec = all.find((r) => r.esUrl === page.esUrl);
    if (!rec) return;
    rec.page = page;
    await api.saveRecords(all);
  }
  async function recordPost(uploads) {
    const esUrl = (S.post.esTopicUrl || '').trim();
    if (!esUrl) return;
    const b = buildLive();
    const all = (await api.loadRecords()) || [];
    if (uploads) for (const r of all) { const ph = mediaSrc(recentName(r)); if (!r.thumbUpload && uploads[ph]) r.thumbUpload = uploads[ph]; }
    let rec = all.find((r) => r.esUrl === esUrl);
    if (!rec && S.media.thumb && S.media.thumb.path) {
      const id = Date.now().toString(36);
      rec = { id, title: b.titles.es, mode: S.post.mode, esUrl, ptUrl: '', thumbPath: await api.libraryStoreThumb(S.media.thumb.path, id), postedAt: new Date().toISOString() };
      all.unshift(rec);
    }
    if (rec) {
      rec.title = b.titles.es || rec.title;
      rec.theme = S.post.theme || ''; rec.subs = (S.post.subBadges || []).slice(); rec.stroke = strokeStyleId() || null;
      rec.ptUrl = S.post.patreonPostUrl || rec.ptUrl || '';
      if (S.outputDir) rec.outputDir = S.outputDir; // the Edit tab finds the draft here to remake the previews
      if (S.post.esPost) { rec.esTopicId = S.post.esPost.topicId; rec.esPostId = S.post.esPost.postId; }
      if (uploads && S.media.thumb && uploads[mediaSrc(S.media.thumb.name)]) rec.thumbUpload = uploads[mediaSrc(S.media.thumb.name)];
    }
    await api.saveRecords(all);
    await reloadLibrary();
  }
  // doMn: make or update the download page; mn: { mark, note } shows it as updated in the library
  async function runLive(doEs, doPt, doMn = true, mn = {}) {
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.remove('pt-wide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('pt-wide'); postLogSink = null; patreonNavSink = null; refreshAll(); };
    box.appendChild(el('h2', {}, 'Posting'));
    const logBox = el('div', { class: 'post-log' });
    box.appendChild(logBox);
    const extra = el('div');
    box.appendChild(extra);
    const actions = el('div', { class: 'modal-actions' });
    box.appendChild(actions);
    const log = (t, cls = '') => { logBox.appendChild(el('div', { class: 'post-log-line ' + cls }, t)); logBox.scrollTop = logBox.scrollHeight; };
    const finish = (msg, cls) => {
      if (msg) log(msg, cls);
      postLogSink = null;
      actions.innerHTML = '';
      actions.appendChild(el('button', { class: 'btn primary', onclick: close }, 'Close'));
      if (S.outputDir) saveDraft().catch(() => {});
      renderPostLinks();
    };
    postLogSink = log;
    actions.appendChild(el('span', { class: 'muted small' }, 'Working… keep the app open.'));
    try {
      if (contentCheck(buildLive()).blocked) return finish('Stopped: ' + ccBlockedText(contentCheck(buildLive())) + '. If that tag is wrong, confirm in the checklist (step 10) that everyone in it is an adult, then post again.', 'bad');
      if (doPt && !doEs && !(S.post.esTopicUrl || '').trim()) return finish('The Patreon post links to the EroScripts topic, so post the topic first (or paste its link in step 8).', 'bad');
      let b = buildLive();
      const plan = megaPlan(b);
      // an open free topic has no funscript attached, so its page has to be made in the same run
      if (doEs && !doMn && linkUpfront()) { doMn = true; log('The topic\'s download is the download page (open download), so the page is made too.', 'warn'); }
      // a paid Patreon post needs its download page link, so the page is made first
      if (doPt && S.post.mode === 'paid' && !doMn && !S.post.gateUrl && settings.meganavy && settings.meganavy.on) { doMn = true; log('The paid Patreon post needs its download page link, so the page is made too.', 'warn'); }
      if (plan && (doEs || doPt) && !(S.post.mode === 'paid' && S.post.megaUrl)) {
        log(`Uploading ${plan.files.length} funscript file(s) to Mega${piHosting() ? ' (backup copy; patrons download from the Pi)' : ''}: ${plan.folder}`);
        const m = await api.megaUpload(plan);
        if (!m.ok && S.post.mode === 'paid' && !piHosting() && !psOnPage()) return finish('Mega upload failed: ' + m.error + ' Nothing was posted (the paid post needs the Mega link).', 'bad');
        if (!m.ok && S.post.mode === 'paid') log('MEGA backup copy skipped: ' + m.error + ` The funscripts still go to ${psOnPage() ? 'Paidscripts.fun' : 'the download site (the Pi)'}, so posting goes ahead.`, 'warn');
        else if (!m.ok) log('Mega backup skipped: ' + m.error + ' The free post goes ahead without it (Settings › Mega › untick "Also back up free scripts" to stop trying).', 'warn');
        else log('Mega folder link: ' + m.link, 'ok');
        if (m.ok && S.post.mode === 'paid') { S.post.megaUrl = m.link; $('#megaUrl').value = m.link; }
      }
      // Paidscripts Posts: the Paidscripts.fun post first, so the topic and the Patreon text can link to it
      if (postPlan.ps && !S.post.psUrl) {
        const ok = await psStep(log);
        if (!ok && (doEs || doPt || (postPlan.others || []).length)) {
          finish('Stopped before the other posts because the Paidscripts.fun post wasn\'t made (the reason is in the red line above). Fix it (Settings › Paidscripts.fun › Test connection), then Try again, or post the rest without it.', 'bad');
          actions.insertBefore(el('button', { class: 'btn ghost', onclick: () => { postPlan = { ...postPlan, ps: false }; runLive(doEs, doPt, doMn, mn); } }, 'Post the rest without it'), actions.firstChild);
          actions.insertBefore(el('button', { class: 'btn primary', onclick: () => runLive(doEs, doPt, doMn, mn) }, 'Try again'), actions.firstChild);
          return;
        }
      }
      if (doEs) {
        libraryPic(true); // this topic keeps its library picture; the next post gets the next one
        // an open free post: no funscript in the topic, its download is the page (a stand-in library link until it exists)
        S.post.esLinksPage = linkUpfront();
        S.post.esLinkInterim = S.post.esLinksPage && !(S.post.gateUrl || '').trim();
        b = buildLive();
        await dlButtonsReady();
        const r = await api.esCreate({ title: b.titles.es, category: settings.esCategories[S.post.mode], tags: b.tagInfo.final, raw: b.esMarkdown, uploads: uploadList() });
        if (!r.ok) return finish(r.error || 'EroScripts posting failed.', 'bad');
        S.post.esUploads = r.uploads || {};
        if (r.queued) return finish(r.message + ' Once it is approved, paste the topic link in step 8 and post again with only Patreon ticked.' + (S.post.esLinkInterim ? ' Until then its download links to the library; that post makes the page and puts its link in.' : ''), 'warn');
        S.post.esTopicUrl = r.topicUrl;
        S.post.esPost = { topicId: r.topicId, postId: r.postId };
        S.post.esLinksSig = esLinksSig(); // the links it went up with
        $('#esTopicUrl').value = r.topicUrl;
        log('EroScripts topic is up.', 'ok');
        extra.appendChild(el('p', {}, el('a', { href: '#', onclick: (e) => { e.preventDefault(); api.openExternal(r.topicUrl); } }, r.topicUrl)));
        await recordPost(r.uploads);
      }
      // every post, free or paid, gets its download page (free ones for free members)
      if (doMn && settings.meganavy && settings.meganavy.on && (S.post.esTopicUrl || '').trim()) {
        const zipBefore = collZipOn();
        const ok = await meganavyStep(log, plan, mn);
        if (ok && S.collection && !doPt && !zipBefore && collZipOn() && (S.post.esTopicUrl || '').trim()) {
          const zr = await editEsTopic(log, () => {}, 'Added the Download all (.zip) button');
          log(zr && zr.ok ? 'EroScripts topic: added the Download all (.zip) button.' : 'Couldn\'t add the Download all (.zip) button to the topic: ' + ((zr && zr.error) || 'the edit failed') + ' (Update the live posts… adds it).', zr && zr.ok ? 'ok' : 'warn');
        }
        await syncEsDownload(log);
        // the Patreon text needs the page link: stop here, with Try again (the topic is up, so only the page and Patreon are left)
        // the page failed: stop before Patreon with Try again (the topic is up, so only the page and Patreon are left).
        // A free post can go on without it, unless its Patreon text needs the page's link.
        if (!ok && doPt) {
          const needsPage = S.post.mode === 'paid' || buildLive().ptHtml.includes(PENDING.gate);
          finish(`Stopped before the Patreon step because the download page wasn't made (the reason is in the red line above). Fix it (Settings › MegaNavy › Test connection if it can't be reached), then Try again: the EroScripts topic is already up, so only the page and the Patreon post are left.${needsPage ? ' The Patreon post needs the page\'s link, so it waits for the page.' : ''}`, 'bad');
          actions.insertBefore(el('button', { class: 'btn primary', onclick: () => runLive(false, true, true, mn) }, 'Try again'), actions.firstChild);
          if (!needsPage) actions.insertBefore(el('button', { class: 'btn ghost', title: 'Make the Patreon post now; the page can be made later (Post with only the download page ticked)', onclick: () => { actions.innerHTML = ''; patreonStep(log, extra, actions, finish); } }, 'Patreon post without the page'), actions.firstChild);
          return;
        }
        if (!ok) log(`The download page wasn't made, so this ${S.post.mode} script isn't in the library yet. Once MegaNavy is reachable, post again with only Patreon ticked (it makes the page first).`, 'warn');
      }
      if (doMn && !doEs && !doPt && S.post.gateUrl) extra.appendChild(el('p', {}, el('a', { href: '#', onclick: (e) => { e.preventDefault(); api.openExternal(S.post.gateUrl); } }, S.post.gateUrl)));
      if (!doPt) return afterPatreon(log, extra, actions, finish);
      patreonStep(log, extra, actions, finish);
    } catch (err) {
      finish('Stopped: ' + err.message, 'bad');
    }
  }
  // The topic text as it may have been posted: as it is now (with the given post fields changed), then also
  // without the download page link (a page made after the topic: no .zip button, no page link yet)
  function asPostedVariants(change) {
    const out = [];
    const keep = {};
    const set = (o) => { for (const k of Object.keys(o)) { if (!(k in keep)) keep[k] = S.post[k]; S.post[k] = o[k]; } };
    try {
      set(change);
      out.push(buildLive().esMarkdown);
      if ((S.post.gateUrl || '').trim()) { set({ gateUrl: '', publicDownload: null }); out.push(buildLive().esMarkdown); }
    } finally { for (const k of Object.keys(keep)) S.post[k] = keep[k]; }
    return out;
  }
  // pending upload -> the live topic's upload link, by place: the first text whose uploads line up with the
  // topic's (same count and file types); a topic posted before the download buttons (0.43.0) has none
  function liveUploadMap(live, befores) {
    const b = [...String(live).matchAll(/upload:\/\/[^)\s]+/g)].map((x) => x[0]);
    const ext = (u) => (/\.(\w+)$/.exec(u) || [])[1] || '';
    const fits = (a, strict) => a.length === b.length && (!strict || a.every((x, i) => !x.startsWith('upload://pending/') || ext(x).toLowerCase() === ext(b[i]).toLowerCase()));
    for (const strict of [true, false]) {
      for (const before of befores) {
        let a = [...before.matchAll(/upload:\/\/[^)\s]+/g)].map((x) => x[0]);
        if (!fits(a, strict)) a = a.filter((x) => !/^upload:\/\/pending\/dl-btn-/.test(x));
        if (!fits(a, strict)) continue;
        const map = {};
        a.forEach((x, i) => { if (x.startsWith('upload://pending/')) map[x] = b[i]; });
        return map;
      }
    }
    return null;
  }
  // Puts the Patreon link into the EroScripts topic (rebuilds the topic text
  // with the link and saves it). Works later too, e.g. from step 8: the
  // topic's upload links come from this post's upload list, or are read back
  // from the live topic.
  async function addPatreonLinkToTopic(log) {
    const url = ptPostUrl(S.post.patreonPostUrl);
    if (!url) return { ok: false, error: 'No Patreon post link yet.' };
    const tm = /\/t\/(?:[^/]+\/)?(\d+)/.exec(S.post.esTopicUrl || '');
    let post = S.post.esPost;
    if ((!post || !post.postId) && tm) {
      log('Looking up the EroScripts topic');
      const r = await api.remoteGet('eroscripts', `/t/${tm[1]}.json`);
      const p0 = r && r.json && r.json.post_stream && r.json.post_stream.posts && r.json.post_stream.posts[0];
      if (p0) post = S.post.esPost = { topicId: Number(tm[1]), postId: p0.id };
    }
    if (!post || !post.postId) return { ok: false, error: 'No EroScripts topic for this video yet (step 8 needs its link).' };
    let map = S.post.esUploads && Object.keys(S.post.esUploads).length ? S.post.esUploads : null;
    if (!map) {
      log('Reading the topic as it is now');
      const r = await api.remoteGet('eroscripts', `/posts/${post.postId}.json`);
      const live = r && r.json && r.json.raw;
      if (!live) return { ok: false, error: 'Could not read the topic from EroScripts (are you logged in?).' };
      map = liveUploadMap(live, asPostedVariants({ patreonPostUrl: '' }));
      if (!map) return { ok: false, error: 'The topic has changed since it was posted, so the link wasn\'t added automatically. Add it in the Edit tab.' };
      S.post.esUploads = map;
    }
    log('Adding the Patreon link to the EroScripts topic');
    const raw = applyUploads(buildLive().esMarkdown, map);
    await dlButtonsReady();
    return api.esEdit({ postId: post.postId, raw, editReason: 'Added the Patreon link', uploads: uploadList() });
  }
  // rebuilds the topic after change() and saves it. The upload links come from this post's upload
  // list, or are read back from the live topic (matched with the text as it is before the change).
  async function editEsTopic(log, change, reason) {
    const tm = /\/t\/(?:[^/]+\/)?(\d+)/.exec(S.post.esTopicUrl || '');
    let post = S.post.esPost;
    if ((!post || !post.postId) && tm) {
      const r = await api.remoteGet('eroscripts', `/t/${tm[1]}.json`);
      const p0 = r && r.json && r.json.post_stream && r.json.post_stream.posts && r.json.post_stream.posts[0];
      if (p0) post = S.post.esPost = { topicId: Number(tm[1]), postId: p0.id };
    }
    if (!post || !post.postId) { change(); return { ok: false, error: 'No EroScripts topic link for this post.' }; }
    let map = S.post.esUploads && Object.keys(S.post.esUploads).length ? S.post.esUploads : null;
    if (!map) {
      const r = await api.remoteGet('eroscripts', `/posts/${post.postId}.json`);
      const live = r && r.json && r.json.raw;
      if (!live) { change(); return { ok: false, error: 'Could not read the topic from EroScripts (are you logged in?).' }; }
      map = liveUploadMap(live, asPostedVariants({}));
      if (!map) { change(); return { ok: false, error: 'The topic has changed since it was posted.' }; }
      S.post.esUploads = map;
    }
    change();
    // a thumbnail made again since: its new file goes up (not the old upload's link)
    const th = S.media.thumb;
    if (th && th.repost && map[mediaSrc(th.name)]) { map = { ...map }; delete map[mediaSrc(th.name)]; }
    const raw = applyUploads(buildLive().esMarkdown, map);
    await dlButtonsReady();
    // a file the topic never had (e.g. the funscript when it goes back to attached) is uploaded now
    const res = await api.esEdit({ postId: post.postId, raw, editReason: reason, uploads: uploadList() });
    if (res && res.ok) { if (th) th.repost = false; S.post.esUploads = { ...(S.post.esUploads || {}), ...(res.uploads || {}) }; }
    return res;
  }

  // The video's main source plus the other uploads ("Also on"), each with its
  // site's icon from Settings › Site logos, for the download page.
  function meganavySources() {
    if (S.collection) return collMeganavySources();
    return meganavySourcesFor(S.source.url ? { url: S.source.url, siteId: S.source.siteId } : null, S.post.altSources || []);
  }
  // main: { url, siteId } or null; alts: [{ site, url }] (also used by the Edit tab)
  function meganavySourcesFor(main, alts) {
    const out = [];
    const add = (siteId, siteName, url, primary, label) => {
      if (!url || out.some((x) => x.url === url)) return;
      const lg = siteId ? logoOf(siteId) : null;
      const o = { site: siteName || '', siteId: siteId || '', url, primary, logoPath: lg ? lg.path : '' };
      if (label) o.label = label; // another version's labels ("Heart of Hope Juno, Nude"), for the page to show
      out.push(o);
    };
    if (main && main.url) {
      const hit = main.siteId ? null : Sites.fromUrl(main.url, settings.sites);
      const siteId = main.siteId || (hit ? hit.siteId : '');
      const site = getSite(siteId);
      add(siteId, site ? site.name : main.site || '', main.url, true);
    }
    for (const a of alts || []) {
      const hit = Sites.fromUrl(a.url, settings.sites);
      add(hit ? hit.siteId : '', a.site || (hit && hit.site ? hit.site.name : ''), a.url, false, altLabelText(a));
    }
    return out;
  }

  // The same versions as Finding the video's picture table (this video first, then the other
  // outfits / characters), each with its picture, site and labels, for the download page.
  // An empty list clears versions an earlier post sent.
  function meganavyVersions() {
    const main = S.media.sourceThumb;
    const vt = (S.media.variantThumbs || []).filter((v) => v && v.path);
    if (!vt.length || !main || !main.path || !S.source.url) return [];
    const vl = variantsList();
    const site = getSite(S.source.siteId);
    const out = [{ url: S.source.url, site: site ? site.name : '', siteId: S.source.siteId || '',
      label: altLabelText({ labels: S.post.mainLabels }), main: true, imagePath: main.path }];
    const groups = altLayout() === 'columns' ? versionGroups() : [];
    for (const v of vt) {
      const x = vl.find((y) => y.key === v.key);
      if (!x) continue;
      // the picture picked for its version (the link dropped on it), so its links all show the same one
      const g = groups.find((y) => !y.main && y.thumb && y.links.some((l) => l.url === x.url));
      out.push({ url: x.url, site: x.site || '', siteId: x.siteId || '', label: altLabelText(x.ref), main: false, imagePath: g ? g.thumb.path : v.path });
    }
    return out.length > 1 ? out : [];
  }

  // A collection for the download page: every video with its picture (its "Finding the video"
  // picture, else its own Patreon picture), its details, sources and the funscripts that belong to it.
  // Funscripts keep their own names; two videos with the same file name get v1-/v2- in front.
  function meganavyCollection(C = S.collection) {
    const all = C.items.flatMap((it) => (it.scripts || []).map((f) => f.name));
    const dup = new Set(all.filter((n, i) => all.indexOf(n) !== i));
    const fileNames = {};
    const items = C.items.map((it, i) => {
      const files = (it.scripts || []).map((f) => { const n = dup.has(f.name) ? collName(i, f.name) : f.name; fileNames[f.path] = n; return n; });
      const st = (it.uploads || []).find((u) => /^source_thumb\./i.test(u.name || ''));
      // a batch video: a still frame from its preview's moment (the animated previews stay off the page)
      const still = !st && it.batch && it.still && it.still.path ? it.still.path : '';
      const pic = st ? st.path : still || (it.patreonImage && it.patreonImage.path) || '';
      const c = it.ctx || {};
      return { key: it.key, title: it.label || it.auto || c.videoTitle || `Video ${i + 1}`, videoTitle: c.videoTitle || '',
        characters: c.characters || '', series: c.series || '', artists: c.artists || '', activities: c.activities || '',
        durationSec: Math.round(it.durationSec || 0), axes: (it.axes || []).map((a) => F.AXIS_LABEL[a] || a).join(', '), files,
        sources: (it.mn || []).map((x) => ({ site: x.site || '', siteId: x.siteId || '', url: x.url, primary: !!x.primary, label: x.label || '' })),
        imagePath: pic, imageKind: st || still ? 'source' : pic ? 'post' : '' };
    });
    return { items, fileNames };
  }

  // makes (or updates) the download page for this post, free or paid. With
  // the Pi hosting the files, every funscript in the post is sent along with it.
  // o: { mark, note }: the page was sent again on purpose, so the library shows it as updated (UPDATE!)
  async function meganavyStep(log, plan, o = {}) {
    try { return await meganavyStepInner(log, plan, o); }
    catch (err) { log('download page: ' + (err && err.message ? err.message : String(err)), 'bad'); return false; }
  }
  async function meganavyStepInner(log, plan, o = {}) {
    const mn = settings.meganavy || {};
    const b = buildLive();
    const paid = S.post.mode === 'paid';
    const pi = meganavyMode() === 'files';
    const folder = (plan && plan.folder) || (megaPlan(b) || {}).folder || '';
    // the funscripts that go (a collection names them so two videos' files never clash)
    const collNames = S.collection ? meganavyCollection().fileNames : null;
    const nameOf = (f) => (collNames && collNames[f.path]) || U.basename(f.path);
    let sendList = S.files.funscripts.slice();
    // free stroke, paid axes: every file goes with its tier, so the page locks each one; a MegaNavy
    // that can't do that only gets the free files (the paid ones must never be handed out free)
    let fileTiers = null;
    if (splitOn()) {
      const feat = await api.meganavyFeatures({ url: mn.url, token: mn.token });
      if (feat.ok && (feat.features || []).includes('file_tiers')) {
        fileTiers = sendList.map((f) => { const id = fileTierId(f); const t = id === 'free' ? null : tierById(id);
          // access: public (in the EroScripts topic), followers (the free Patreon tier) or paid
          return { name: nameOf(f), axis: f.axis, version: f.variant || '', tier: t ? t.name : '', price: t ? (t.free ? 'Free' : t.price || '') : 'Free', free: !t || !!t.free, access: !t ? 'public' : t.free ? 'followers' : 'paid' }; });
      } else {
        sendList = sendList.filter((f) => !fileLocked(f));
        log(`MegaNavy can't lock files by tier yet (it needs the update with file_tiers${feat.ok ? '' : ': ' + (feat.error || 'no answer')}), so only the free files were sent. The paid axes (${splitGroups().map((g) => splitWhat(g.files)).join(', ')}) are NOT on the page: update MegaNavy, then Update the download page.`, 'bad');
      }
    }
    const files = sendList.map((f) => f.path);
    if (pi && !files.length) { log('MegaNavy: this post has no funscripts to send.', 'bad'); return false; }
    if (!pi && !S.post.megaUrl && !folder) { log('MegaNavy: no MEGA folder for this post.', 'bad'); return false; }
    if (!(S.post.esTopicUrl || '').trim()) { log('MegaNavy: the EroScripts topic link is needed first.', 'bad'); return false; }
    log(pi ? `Sending ${files.length} funscript file(s) to MegaNavy for the download page${paid ? '' : ' (free, for free members)'}: ${files.map((f) => U.basename(f)).join(', ')}` : 'Asking MegaNavy for the download page');
    const pic = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.media.patreonImage.path : '';
    // the MEGA folder goes along only if it was really made, so the page can be switched to MEGA later
    // (never with free stroke, paid axes: the folder holds the paid files too)
    const megaOk = !!S.post.megaUrl && !splitOn();
    // a collection: each video with its picture, details, sources and its own funscripts
    const coll = S.collection ? meganavyCollection() : null;
    const r = await api.meganavyCreate({ url: mn.url, token: mn.token, title: b.titles.pt || b.titles.es,
      fileNames: pi && coll ? sendList.map(nameOf) : null,
      // (a card lists only the files that were sent)
      collection: coll ? coll.items.map((it) => ({ ...it, files: (it.files || []).filter((n) => sendList.some((f) => nameOf(f) === n)) })) : undefined,
      // free posts go to the free tier (min_cents 0); paid ones by tier name, else price
      tier: paid ? S.post.tierName : '', price: paid ? S.post.price : 'Free', minCents: paid ? null : 0,
      mode: pi ? 'files' : 'mega', files: pi ? files : [],
      megaPath: pi && !megaOk ? '' : folder, megaLink: megaOk ? S.post.megaUrl : '', eroscriptsUrl: S.post.esTopicUrl, videoUrl: S.source.url || '', thumbnailPath: pic,
      sources: meganavySources(),
      // the other versions (outfits / characters) with their pictures, so patrons can pick one there too
      versions: meganavyVersions(),
      markUpdated: !!o.mark, updateNote: (o.note || '').trim(),
      fileTiers,
      // theme, sub-badges and stroke style, for the library's filters and colors
      badges: (() => { const bp = badgesPayload(); const any = !!(bp.theme || bp.subs.length || bp.stroke); return any ? bp : S.post.badgesSent ? {} : null; })(),
      // open download (free posts): 1 open, 0 sign-in, left out = MegaNavy's own setting
      public: !paid && openDlNow() === 'open' ? 1 : !paid && openDlNow() === 'closed' ? 0 : null,
      // for the patrons' library page (sortable and filterable there)
      durationSec: Math.round(S.durationSec || 0),
      axes: axisNames().map((a) => F.AXIS_LABEL[a]).join(', '),
      devices: ((b.tagInfo && b.tagInfo.final) || []).filter((t) => AIR.ES_REQUIRED_GROUPS.Devices.includes(t) || COMMON_DEVICES.includes(t)).map((t) => (settings.deviceLabels || {})[t] || t).join(', ') });
    if (!r.ok) { log('MegaNavy: ' + r.error + (coll ? ` (collection: ${coll.items.length} videos, ${files.length} funscript file(s))` : ''), 'bad'); return false; }
    S.post.gateUrl = r.url;
    { const bp = badgesPayload(); S.post.badgesSent = !!(bp.theme || bp.subs.length || bp.stroke); }
    if (r.public_download != null) {
      S.post.publicDownload = !paid && !!r.public_download;
      if (!paid) log(r.public_download ? 'Open download: anyone can download the free script from the page, no sign-in.' : 'The page needs a Patreon sign-in to download (not an open download).', 'ok');
    } else if (!paid && S.post.openDl !== 'auto') log('MegaNavy didn\'t answer about open downloads (it needs the update with public_download), so the EroScripts topic gets the funscript attached.', 'warn');
    if (paid) S.post.publicDownload = null;
    // what the page was made with, so the Edit tab can update it later without changing its tier
    await rememberPage({ title: b.titles.pt || b.titles.es, tier: paid ? S.post.tierName : '', price: paid ? S.post.price : 'Free', minCents: paid ? null : 0,
      mode: pi ? 'files' : 'mega', gateUrl: r.url, esUrl: S.post.esTopicUrl, megaFolder: megaOk ? folder : '' });
    if (fileTiers) {
      const gs = splitGroups();
      if (r.file_tiers != null) log(`Locked by tier on the page: ${gs.map((g) => `${splitWhat(g.files)} ${g.tier.free ? `for ${g.tier.name} (free)` : `for ${g.tier.name} and up`}`).join(' · ')}; the free files are open to everyone.`, 'ok');
      else log('MegaNavy didn\'t confirm the file tiers. Check the page before sharing it.', 'warn');
    }
    if (o.mark && r.marked_updated) log(`Shown as updated in the library (UPDATE!${(o.note || '').trim() ? ': ' + o.note.trim() : ''}): it's at the top of patrons' library until they open it.`, 'ok');
    else if (o.mark && r.updated) log('MegaNavy didn\'t mark it as updated (it needs the MegaNavy update with mark_updated, 2026-10-12). Meanwhile: dashboard › the drop › Update notice › Mark as updated.', 'warn');
    log(`download page ${r.updated ? 'updated' : 'made'}: ${r.url}${r.tier ? ` (${r.tier}${paid ? ' and up' : ''})` : ''}${r.sources > 1 ? `, ${r.sources} video sources` : ''}${!pi && r.mega_ready === false ? '. MegaNavy is still making the MEGA link' : ''}`, 'ok');
    if (pi) {
      const sent = r.filesSent || [];
      log(`On the Pi: ${sent.map((f) => `${f.name} (${U.fmtBytes(f.size)})`).join(', ')}${megaOk ? '. MEGA copy kept as a backup.' : ''}`, 'ok');
      // files sent last time that aren't in the post now stay on the page (MegaNavy only adds or replaces)
      const now = sent.map((f) => f.name);
      const gone = (S.post.piFiles || []).filter((n) => !now.includes(n));
      if (gone.length) log(`Still on the page from an earlier post: ${gone.join(', ')}. Remove them in the MegaNavy dashboard (Drops › this drop) if they shouldn't be there.`, 'warn');
      S.post.piFiles = now; // warned once; the dashboard is where they get removed
    }
    if (!pic) log('No Patreon picture, so the page has none (step 7).', 'warn');
    else if (r.thumbnail === false) log(`MegaNavy didn't keep the Patreon picture (${U.basename(pic)}), so the page has none. Check its size and type, then Update the download page.`, 'warn');
    return true;
  }

  // ===========================================================================
  // Paidscripts Posts: Paidscripts.fun and the other sites
  // ===========================================================================
  // Paidscripts.fun is set up: switched on, an address and a Post tool key
  function psReady() {
    const P = settings.paidscripts || {};
    return !!(P.on && /^https?:\/\//.test(String(P.url || '').trim()) && /^psk_[0-9a-f]{64}$/.test(String(P.key || '').trim()));
  }
  function psNotReadyText() {
    const P = settings.paidscripts || {};
    if (!P.on) return 'Paidscripts.fun is switched off (Settings › Paidscripts.fun)';
    if (!/^psk_[0-9a-f]{64}$/.test(String(P.key || '').trim())) return 'Paidscripts.fun has no Post tool key yet: make one on your scripter page on the site (Post tool key › Make a key) and paste it in Settings › Paidscripts.fun';
    return 'Paidscripts.fun has no address: Settings › Paidscripts.fun';
  }
  // the sample name and links a new install starts with: posts should not go out with them
  function placeholderList() {
    const out = [];
    const name = String(settings.creator || '').trim();
    if (!name || /^yourname$/i.test(name)) out.push('your name (Settings › General)');
    if (/patreon\.com\/yourname\/?$/i.test(String(settings.patreonHomeUrl || '').trim())) out.push('your Patreon page (Settings › General)');
    const C = settings.commissions || {}, L = settings.library || {};
    if (C.on && /example\.com/i.test(C.url || '')) out.push('your commissions link (Settings › Commissions)');
    if (L.on && /example\.com/i.test(L.url || '')) out.push('your library link (Settings › Library section)');
    return out;
  }
  function placeholderChecks(add) {
    const p = placeholderList();
    if (p.length) add('warn', 'Still the sample info: ' + p.join(', ') + '. Change it before you post.');
    if (S.collection) return;
    const gone = DZ.missingRequired(settings.design, { paid: S.post.mode === 'paid', locked: postLocked() });
    if (gone.length) add('bad', `The post needs ${gone.map((g) => g.name).join(', ')}: switch its row on in the Design tab, or add a block that replaces it`,
      { label: 'Open Design', fn: () => { const t = document.querySelector('.tab[data-tab="design"]'); if (t) t.click(); } });
    const need = DZ.customMissing(settings.design, dzImages(), S.post.mode === 'paid');
    if (need.length) add('bad', 'Fill in your own info in the Design tab first: ' + need.map((n) => `${n.block.name} › ${n.field.label}`).join(', '),
      { label: 'Open Design', fn: () => { const t = document.querySelector('.tab[data-tab="design"]'); if (t) t.click(); } });
  }
  function psChecks(add, b) {
    placeholderChecks(add);
    if (!(settings.paidscripts || {}).on) return;
    if (!psReady()) { add('warn', psNotReadyText()); return; }
    if (postLocked()) {
      const es = String((b && b.esMarkdown) || '');
      add('ok', `Locked (.funlock): patrons sign in to play it, ${lockDays()} offline days`);
      if (!/\.funlock/i.test(es)) add('warn', 'The topic doesn\'t say the script is locked: add the "Locked script" row in the Design tab (or {{lockedMd}} in your template)', { label: 'Open Design', fn: () => { const t = $('.tab[data-tab="design"]'); if (t) t.click(); } });
      if (!(S.media.speedGraphs || []).some((g) => g && g.name && es.includes(mediaSrc(g.name)))) add('warn', 'The topic shows no speed graph of the script, so people can\'t see it before they get it: turn on "Length and speed" (with Speed graphs) in the Design tab');
    }
    if (S.post.psUrl) add('ok', 'Already on Paidscripts.fun: ' + S.post.psUrl);
    else add('ok', `Goes on Paidscripts.fun (${S.post.mode === 'paid' ? `for your Patreon members, ${S.post.tierName || 'its tier'} and up` : 'free'}), with the censored Patreon picture`);
    if (S.patreon.mediaType === 'none' || !S.media.patreonImage) add('warn', 'Paidscripts.fun gets no picture until the Patreon picture is exported (step 7)');
    for (const o of otherSitesList()) add('ok', `${o.name}: you post it in its window, the app copies each part`);
  }
  // a paid post whose download (in the Patreon text) is its Paidscripts.fun page (and not an download page)
  const psOnPage = () => S.post.mode === 'paid' && psReady() && !(settings.meganavy && settings.meganavy.on);
  // the post's Paidscripts.fun link as the download in the Patreon text (in test mode an http://localhost
  // link, which only works on this PC); the stand-in until the post is made
  const psLinkOr = (stand) => (/^https?:\/\//i.test(S.post.psUrl || '') ? S.post.psUrl : stand);
  const otherSitesList = () => (Array.isArray(settings.otherSites) ? settings.otherSites : []).filter((o) => o && o.id && o.on !== false);
  let linksSelf = 'patreon'; // whose text is being built: its own link is left out of "Also on"
  // "Also on" links: Paidscripts.fun first, then Patreon (not in the topic: it has its own line there), then the other sites
  function postLinkList(self) {
    const out = [];
    const add = (id, name, url) => { if (id !== self && /^https:\/\//i.test(String(url || '').trim()) && !out.some((x) => x.url === url)) out.push({ id, site: name, url: String(url).trim() }); };
    // (test mode runs the site on http://localhost: that link shows in the app's top bar, but never goes in a post)
    add('paidscripts', 'Paidscripts.fun', S.post.psUrl);
    if (self !== 'eroscripts') add('patreon', 'Patreon', ptPostUrl(S.post.patreonPostUrl));
    for (const o of otherSitesList()) add(o.id, o.name, (S.post.siteLinks || {})[o.id]);
    return out;
  }
  function postLinksCtx() {
    const md = (list) => list.map((l) => `[${mdEsc(l.site)}](${l.url})`).join(' · ');
    const es = postLinkList('eroscripts');
    // the Patreon-style text already links the Paidscripts.fun post as its download: not twice
    const psInText = psOnPage() || (S.post.mode !== 'paid' && !S.post.gateUrl && /^https:\/\//.test(S.post.psUrl || ''));
    const pt = postLinkList(linksSelf).filter((l) => !(psInText && l.id === 'paidscripts'));
    return {
      postLinks: es,
      postLinksMd: es.length ? `[center][size=2]**Also on:** ${md(es)}[/size][/center]` : '',
      postLinksPtMd: pt.length ? `**Also on:** ${md(pt)}` : ''
    };
  }
  // the post's text for one of the other sites (its own link left out)
  function buildFor(siteId) {
    const keep = linksSelf;
    linksSelf = siteId;
    try { return buildLive(); } finally { linksSelf = keep; }
  }
  const psConn = () => { const P = settings.paidscripts || {}; return { url: String(P.url || '').trim(), key: String(P.key || '').trim() }; };
  // dollars in a tier's price ("$5/mo" -> 5)
  const tierDollars = (price) => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(price || '')); return m ? Number(m[1].replace(',', '.')) : 0; };
  // the videos for Paidscripts.fun: one per version of the script (stroke + its axes); a collection, one per video
  // the identifier tags read from the video's page (the ticked ones), for the site's filters:
  // [{ kind: series | character | artist | studio, value }]. A name the page marks as a studio goes as
  // studio; the rest of the artists go as artist (most source sites don't say more)
  function psIdentifiers(chips, studios) {
    const st = new Set((studios || []).map((x) => U.norm(x)));
    const out = [];
    const seen = new Set();
    for (const [g, kind0] of [['series', 'series'], ['characters', 'character'], ['artists', 'artist']]) {
      for (const t of Tags.onList(chips || {}, g)) {
        const kind = kind0 === 'artist' && st.has(U.norm(t)) ? 'studio' : kind0;
        const value = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 40).trim(); // the site keeps 40 characters
        const k = kind + '|' + value.toLowerCase();
        if (!value || seen.has(k)) continue;
        seen.add(k); out.push({ kind, value });
      }
    }
    return out.slice(0, 60);
  }
  function psItems(title) {
    const sources = (main, alts) => U.uniq([main, ...(alts || [])].filter((u) => /^https:\/\//i.test(u || '')));
    const pack = (files) => {
      const main = files.find((f) => f.axis === 'stroke') || files[0];
      return { main: main.path, axes: files.filter((f) => f !== main && f.axis !== 'stroke').map((f) => f.path) };
    };
    if (S.collection) {
      return S.collection.items.filter((it) => (it.scripts || []).length).map((it, i) => ({
        ...pack(it.scripts), title: it.label || it.auto || (it.ctx && it.ctx.videoTitle) || `Video ${i + 1}`,
        sources: sources('', (it.mn || []).map((x) => x.url)), identifiers: psIdentifiers(it.chips, it.studios) }));
    }
    const groups = scriptVersions();
    const src = sources(S.source.url, (S.post.altSources || []).map((a) => a.url));
    return groups.filter((g) => g.files.length).map((g) => ({ ...pack(g.files), title: groups.length > 1 && g.label ? `${title} (${g.label})` : title, sources: src }));
  }
  // the post's EroScripts tags that the site knows (matched by name)
  async function psTagIds(log, b) {
    const m = await api.paidscriptsMeta(psConn());
    if (!m.ok) { log('Paidscripts.fun: could not read its tags (' + m.error + '), so the post goes up without them', 'warn'); return []; }
    const want = new Set(((b.tagInfo && b.tagInfo.final) || []).map((t) => String(t).toLowerCase()));
    return (m.tags || []).filter((t) => !t.auto && (want.has(String(t.name || '').toLowerCase()) || want.has(String(t.id || '').toLowerCase()))).map((t) => t.id);
  }
  // makes the post on Paidscripts.fun (once: a post that's already there keeps its link)
  async function psStep(log) {
    try {
      if (S.post.psUrl) { log('Already on Paidscripts.fun: ' + S.post.psUrl, 'ok'); await psPublicStep(log); return true; }
      const P = settings.paidscripts || {};
      await refreshTagRules(); // the admins' latest tag rules, before the post goes anywhere
      if (contentCheck(buildLive()).blocked) { log('Stopped: ' + ccBlockedText(contentCheck(buildLive())) + '. Confirm in the checklist (step 10) if everyone in it is an adult.', 'bad'); return false; }
      const b = buildLive();
      const paid = S.post.mode === 'paid';
      const title = b.titles.pt || b.titles.es;
      const items = psItems(title);
      if (!items.length) { log('Paidscripts.fun: this post has no funscripts to send.', 'bad'); return false; }
      const pic = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.media.patreonImage.path : '';
      const dollars = paid ? tierDollars(S.post.price) : 0;
      const ppd = Number(P.pointsPerDollar) || 0;
      const desc = [S.post.notes.trim(), ...scriptVersions().filter((g) => g.note).map((g) => (g.label ? g.label + ': ' : '') + g.note)].filter(Boolean).join('\n\n');
      log(`Sending ${items.length === 1 ? 'the funscripts' : items.length + ' videos'} to Paidscripts.fun${paid ? ` (for your Patreon members, ${S.post.tierName || 'the tier'} and up${ppd && dollars ? `, or ${Math.round(dollars * ppd)} points` : ''})` : ' (free)'}`);
      const r = await api.paidscriptsCreate({ ...psConn(), title, description: desc, free: !paid,
        patreonCents: paid && dollars ? Math.round(dollars * 100) : '', pricePoints: paid && ppd && dollars ? Math.round(dollars * ppd) : '',
        published: P.publish !== false, locked: postLocked(), offlineDays: lockDays(),
        tags: await psTagIds(log, b), identifiers: S.collection ? [] : psIdentifiers(S.chips, S.meta.studios), eroscriptsUrl: (S.post.esTopicUrl || '').trim(),
        links: postLinkList('paidscripts').map(({ site, url }) => ({ site, url })), picturePath: pic, items,
        noResale: !paid && DZ.noResale(settings.design, false) });
      if (!r.ok) { log('Paidscripts.fun: ' + r.error, 'bad'); return false; }
      S.post.psId = r.id; S.post.psUrl = r.url;
      log('Paidscripts.fun post is up: ' + r.url, 'ok');
      await psPublicStep(log);
      if (!pic) log('No Patreon picture, so the Paidscripts.fun post has none (step 7, then add it on the site).', 'warn');
      if (/^http:\/\/(localhost|127\.)/i.test(r.url)) log('Test mode: the site runs on this PC (http://localhost), so its link is left out of the "Also on" lines. A paid Patreon text still uses it as the download, which only works on this PC. On the live site both are the real link.', 'warn');
      if (S.outputDir) saveDraft().catch(() => {});
      renderPostLinks();
      return true;
    } catch (err) { log('Paidscripts.fun: ' + (err && err.message ? err.message : String(err)), 'bad'); return false; }
  }
  // Free posts: the funscripts that go up to EroScripts are the post's public copy from Paidscripts.fun. It's the
  // same for everyone (nobody signs in), but it's marked to this post, so a pack that resells them points back here.
  async function psPublicStep(log) {
    if (S.post.mode !== 'free' || !S.post.psId) return;
    if (S.post.psPublic && S.post.psPublic.id === S.post.psId) return;
    const r = await api.paidscriptsPublicFiles({ ...psConn(), id: S.post.psId });
    if (!r.ok) { log('Couldn\'t get the public copy from Paidscripts.fun (' + r.error + '), so your own files go up to EroScripts.', 'warn'); return; }
    const names = {};
    const seen = {};
    for (const f of r.files || []) { const k = f.name.toLowerCase(); seen[k] = (seen[k] || 0) + 1; names[k] = f.path; }
    for (const k of Object.keys(seen)) if (seen[k] > 1) delete names[k]; // (two files with one name: keep your own for those)
    S.post.psPublic = { id: S.post.psId, names };
    const n = Object.keys(names).length;
    if (n) log(`The free funscripts on EroScripts are the public copy from Paidscripts.fun (${n === 1 ? '1 file' : n + ' files'}): the same for everyone, and if someone puts them in a pack to sell, Check a pack on the site shows they came from this post.`, 'ok');
  }
  // the file that goes up to EroScripts for one of your funscripts (the public copy when there is one)
  const freeFile = (p) => (S.post.psPublic && S.post.psPublic.id === S.post.psId && S.post.psPublic.names[U.basename(p).toLowerCase()]) || p;
  // after Patreon (or with Patreon unticked): each ticked other site in turn, then every link goes everywhere
  let siteNavSink = null;
  let postPlan = { ps: false, others: [] };
  async function afterPatreon(log, host, actions, finish) {
    const todo = otherSitesList().filter((o) => (postPlan.others || []).includes(o.id));
    const next = async (i) => {
      if (i < todo.length) return otherSiteStep(todo[i], log, host, actions, finish, () => next(i + 1));
      siteNavSink = null;
      await syncLinks(log);
      await recordPost();
      finish('Done.', 'ok');
    };
    return next(0);
  }
  // a link the site's window went to: the post's own page (not the editor, a dashboard or a login page)
  const sitePostLink = (u) => (/^https:\/\//i.test(u || '') && !/\/(new|edit|create|compose|manage|dashboard|login|signin|sign-in|settings)(\b|\/|\?|$)/i.test(u) ? u.replace(/[?#].*$/, '') : '');
  function otherSiteStep(site, log, host, actions, finish, next) {
    const b = buildFor(site.id);
    const img = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.media.patreonImage.path : null;
    const kind = site.text || 'rich';
    const urlIn = el('input', { placeholder: `${site.name} post link, e.g. https://…`, style: { width: '100%' }, value: (S.post.siteLinks || {})[site.id] || '' });
    const copied = (what) => U.toast(what + ' copied', 'ok');
    const todo = (bt) => { bt.classList.add('needs'); bt.addEventListener('click', () => { bt.classList.remove('needs'); bt.classList.add('pt-clicked'); }); return bt; };
    const step = (text, ...btns) => el('li', {}, el('span', {}, text), ...btns.filter(Boolean).map((x) => el('span', { class: 'pt-guide-btn' }, x)));
    const copyText = () => {
      if (kind === 'bbcode') { api.copy(applyUploads(b.esMarkdown, S.post.esUploads || {})); copied('Text (EroScripts style)'); }
      else if (kind === 'plain') { api.copy(b.ptPlain); copied('Text'); }
      else { api.copy(b.ptPlain, b.ptHtml); copied('Text'); }
    };
    const tags = b.ptTags || [];
    host.innerHTML = '';
    host.appendChild(el('div', { class: 'pt-guide' },
      el('h3', {}, `${site.name} (you publish it)`),
      el('p', { class: 'muted small' }, `The app opens ${site.name} in a window with its own login (log in there the first time) and copies each part for you to paste.`),
      el('ol', {},
        step('Open the editor. If it doesn\'t open on a new post, go to the page where you make one.', todo(el('button', { class: 'btn', onclick: async () => { const r = await api.siteOpen(site); if (r && r.ok === false) U.toast(r.error, 'err', 7000); } }, `Open ${site.name}`))),
        step('Title:', todo(el('button', { class: 'btn ghost', onclick: () => { api.copy(b.titles.pt || b.titles.es); copied('Title'); } }, 'Copy title'))),
        step('Text: paste it into the post.', todo(el('button', { class: 'btn ghost', onclick: copyText }, 'Copy text'))),
        img ? step('Picture (censored): drag it into the post.', todo(el('button', { class: 'btn ghost', onclick: () => api.showItem(img) }, 'Show picture'))) : null,
        S.post.mode === 'paid' ? step(`Price or audience: ${S.post.tierName || 'paid'}${S.post.price ? ' (' + S.post.price + ')' : ''}.`) : step('It\'s a free script: make it free or public there.'),
        tags.length && site.tags !== 'none' ? step('Tags: click in the site\'s tag box, then', el('button', { class: 'btn ghost', onclick: async () => { const r = await api.siteTypeTags(site.id, tags, site.tags); if (!r || !r.ok) U.toast((r && r.error) || 'Could not type the tags', 'err', 6000); } }, 'Type the tags'),
          el('div', { class: 'pt-tag-chips' }, el('span', { class: 'muted small' }, 'or copy one at a time: '), ...tags.map((t) => el('button', { class: 'chip-btn', onclick: () => { api.copy(t); copied(`"${t}"`); } }, t)))) : null,
        step('Publish. The post\'s link shows up below when the window goes to it (or paste it).')),
      urlIn));
    siteNavSink = (info) => {
      if (!info || info.site !== site.id || !info.url) return;
      const found = sitePostLink(info.url);
      if (found && found !== urlIn.value) urlIn.value = found;
    };
    actions.innerHTML = '';
    actions.appendChild(el('button', { class: 'btn ghost', onclick: () => { siteNavSink = null; log(`${site.name} skipped. Post again with only ${site.name} ticked to do it later.`, 'warn'); next(); } }, `Skip ${site.name}`));
    const done = el('button', { class: 'btn primary' }, 'Next');
    actions.appendChild(done);
    done.addEventListener('click', async () => {
      const url = urlIn.value.trim();
      if (!/^https:\/\//i.test(url)) { U.toast(`Paste the ${site.name} post's link (it starts with https://), or Skip`, 'warn', 6000); return; }
      done.disabled = true;
      siteNavSink = null;
      S.post.siteLinks = { ...(S.post.siteLinks || {}), [site.id]: url };
      log(`${site.name} post: ${url}`, 'ok');
      renderPostLinks();
      if (S.outputDir) saveDraft().catch(() => {});
      next();
    });
  }
  // the links the EroScripts topic has in it (its Patreon link and the "Also on" line), to edit it only when they change
  const esLinksSig = () => JSON.stringify([ptPostUrl(S.post.patreonPostUrl), postLinkList('eroscripts').map((l) => l.url)]);
  // every link everywhere: the EroScripts topic gets the Patreon link and the "Also on" line, the
  // Paidscripts.fun post its EroScripts link and the others
  async function syncLinks(log) {
    if ((S.post.esPost || S.post.esTopicUrl) && (ptPostUrl(S.post.patreonPostUrl) || postLinkList('eroscripts').length) && S.post.esLinksSig !== esLinksSig()) {
      log('Adding the links to the EroScripts topic');
      const r = await editEsTopic(log, () => {}, 'Added the links to the other sites');
      if (r && r.ok) S.post.esLinksSig = esLinksSig();
      log(r && r.ok ? 'EroScripts topic updated with the links.' : 'Could not edit the topic: ' + ((r && r.error) || 'the edit failed') + ' (the Edit tab can add them).', r && r.ok ? 'ok' : 'bad');
    }
    if (S.post.psId && psReady()) {
      const es = (S.post.esTopicUrl || '').trim();
      const r = await api.paidscriptsUpdate({ ...psConn(), id: S.post.psId, eroscriptsUrl: /^https:\/\/discuss\.eroscripts\.com\/t\//.test(es) ? es : '', links: postLinkList('paidscripts').map(({ site, url }) => ({ site, url })) });
      log(r.ok ? 'Paidscripts.fun post updated with the links.' : 'Could not update the Paidscripts.fun post: ' + r.error, r.ok ? 'ok' : 'bad');
    }
  }
  // your logo (Settings › Your logo): the watermark on previews and the Patreon picture; blank = the Paidscripts.fun logo
  const watermarkLogo = () => (settings.watermark && settings.watermark.logo) || U.join(appInfo.assetsDir, 'paidscripts-logo.png');
  // the logo on the 3D stroker's collar in previews
  const strokerLogo = () => (settings.strokerLogo) || U.join(appInfo.assetsDir, 'paidscripts-logo.png');
  // the small picture in front of the Commissions line (Settings › Commissions), at 20 px tall
  function commissionsIcon() {
    const p = settings.commissions && settings.commissions.icon;
    if (!p) return null;
    const n = U.basename(p);
    S.uploads[n] = U.mediaUrl(p);
    const r = Number(settings.commissions.iconRatio) || 1;
    return { src: mediaSrc(n), w: Math.max(8, Math.round(20 * r)), h: 20 };
  }
  // Settings › Your logo and Commissions: pictures dropped in (kept in the app's folder)
  function brandDrop(host, cur, onSet, hint) {
    if (!host) return;
    host.innerHTML = '';
    const box = el('div', { class: 'dz-drop' + (cur ? ' has' : ''), title: 'Drop a picture here, or click to pick one' },
      el('img', { src: U.mediaUrl(cur || U.join(appInfo.assetsDir, 'paidscripts-logo.png')), alt: '', style: { maxHeight: '70px', opacity: cur ? 1 : 0.5 } }),
      el('span', { class: 'muted small', style: { marginLeft: '8px' } }, cur ? U.basename(cur) : hint));
    const take = async (src) => {
      if (!src) return;
      const r = await api.designStoreImage(src);
      if (!r || !r.ok) { U.toast((r && r.error) || 'Could not keep that picture', 'err'); return; }
      const size = await new Promise((res) => { const im = new Image(); im.onload = () => res(im.naturalWidth / im.naturalHeight); im.onerror = () => res(1); im.src = U.mediaUrl(r.path); });
      await onSet(r.path, size);
      renderBrandSettings();
    };
    box.addEventListener('click', async () => { const f = await api.openFiles({ title: 'Pick a picture', filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] }); if (f && f[0]) take(f[0]); });
    box.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); box.classList.add('over'); } });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(api.pathForFile(f)); });
    host.appendChild(box);
    if (cur) host.appendChild(el('button', { class: 'btn ghost small', onclick: async () => { await onSet('', 1); renderBrandSettings(); } }, 'Remove'));
  }
  function renderBrandSettings() {
    const wm = settings.watermark = settings.watermark || {};
    brandDrop($('#logoDropWm'), wm.logo, async (p) => {
      wm.logo = p; await persistSettings();
      AIR.Watermark.init(U.mediaUrl(watermarkLogo())).then(() => { drawPlayer(); drawBlurEditor(); });
    }, 'Paidscripts.fun logo (drop yours here)');
    brandDrop($('#logoDropSr6'), settings.strokerLogo, async (p) => {
      settings.strokerLogo = p; await persistSettings();
      if (AIR.SR6 && AIR.SR6.setLogo) AIR.SR6.setLogo(U.mediaUrl(strokerLogo()));
      drawPlayer();
    }, 'Paidscripts.fun logo (drop yours here)');
    const cm = settings.commissions = settings.commissions || {};
    brandDrop($('#commIconDrop'), cm.icon, async (p, ratio) => { cm.icon = p; cm.iconRatio = ratio; await persistSettings(); refreshAll(); }, 'No icon (drop one here)');
    // MegaNavy is for scripters who run their own server: its settings only show once it's on
    const mn = !!(settings.meganavy && settings.meganavy.on);
    if ($('#meganavyCard')) $('#meganavyCard').classList.toggle('hidden', !mn);
    if ($('#badgePagesRow')) $('#badgePagesRow').classList.toggle('hidden', !mn);
  }
  // ===========================================================================
  // Design tab: the EroScripts post as rows (AIR.Design), each with its own settings,
  // dragged into order, with an example post next to it
  // ===========================================================================
  const DZ = AIR.Design;
  let dzOpen = null; // the row whose settings are showing
  let dzSample = true; // the example post (true) or the post loaded in the Builder
  let dzMode = 'free';
  let dzCache = { key: '', tpl: '' };
  let dzSaveTimer = null;
  const dzSave = () => { clearTimeout(dzSaveTimer); dzSaveTimer = setTimeout(() => persistSettings().catch(() => {}), 400); };
  // your pictures for the design, each as an upload placeholder (the preview shows the local file)
  function dzImages() {
    const out = {};
    for (const [id, im] of Object.entries((settings.design && settings.design.images) || {})) {
      if (!im || !im.path) continue;
      S.uploads[im.name] = U.mediaUrl(im.path);
      out[id] = { src: mediaSrc(im.name), w: im.w, h: im.h, label: im.label };
    }
    return out;
  }
  // the EroScripts template the design makes (single-video posts); null when the design is off
  function designTemplate() {
    const d = settings.design;
    if (!d || !d.on) return null;
    const imgs = dzImages();
    const key = JSON.stringify(d) + JSON.stringify(settings.customBlocks || []);
    if (dzCache.key !== key) dzCache = { key, tpl: DZ.compile(d, imgs) };
    return dzCache.tpl;
  }
  const designUploads = () => Object.values((settings.design && settings.design.images) || {}).filter((im) => im && im.path).map((im) => ({ placeholder: mediaSrc(im.name), path: im.path }));
  const dzAccent = () => (settings.design && settings.design.on && /^#[0-9a-f]{3,6}$/i.test(settings.design.accent || '') ? settings.design.accent : '#3ABEF9');

  // a picture dropped (or picked) for the design: copied into the app's own folder so it stays put
  async function dzAddImage(srcPath) {
    if (!srcPath || !/\.(png|jpe?g|gif|webp)$/i.test(srcPath)) { U.toast('Use a PNG, JPG, GIF or WebP picture', 'warn'); return null; }
    const r = await api.designStoreImage(srcPath);
    if (!r || !r.ok) { U.toast((r && r.error) || 'Could not keep that picture', 'err'); return null; }
    const size = await new Promise((res) => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res({ w: 400, h: 300 }); im.src = U.mediaUrl(r.path); });
    const id = 'i' + Date.now().toString(36);
    settings.design.images[id] = { path: r.path, name: r.name, label: U.stripExt(U.basename(srcPath)).slice(0, 40), ...size };
    return id;
  }
  // a drop box for a picture: drop one in, click to pick a file, or choose one you added before
  function dzImageField(value, onPick) {
    const imgs = settings.design.images || {};
    const cur = imgs[value];
    const box = el('div', { class: 'dz-drop' + (cur ? ' has' : ''), title: 'Drop a picture here, or click to pick one' },
      cur ? el('img', { src: U.mediaUrl(cur.path), alt: '' }) : el('span', { class: 'muted small' }, 'Drop a picture or GIF here, or click to pick one'));
    const take = async (p) => { const id = await dzAddImage(p); if (id) onPick(id); };
    box.addEventListener('click', async () => {
      const r = await api.openFiles({ title: 'Pick a picture', filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] });
      const p = Array.isArray(r) ? r[0] : r && r.filePaths ? r.filePaths[0] : null;
      if (p) take(p);
    });
    box.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); box.classList.add('over'); } });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); box.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(api.pathForFile(f)); });
    const ids = Object.keys(imgs);
    const pick = el('select', {}, el('option', { value: '' }, cur ? 'No picture' : '(or one you added before)'), ...ids.map((id) => el('option', { value: id, selected: id === value }, imgs[id].label || id)));
    pick.addEventListener('change', () => onPick(pick.value));
    return el('div', { class: 'dz-imgfield' }, box, ids.length ? pick : null);
  }
  // the settings of one row
  function dzFields(blk) {
    const def = DZ.blockDef(blk.type);
    const wrap = el('div', { class: 'dz-fields' });
    const changed = () => { dzSave(); renderDesignPreview(); dzRowSummary(blk); };
    for (const f of def.fields) {
      const v = f.setting && settings[f.setting] != null ? settings[f.setting] : blk.cfg[f.key];
      const set = (val) => { blk.cfg[f.key] = val; if (f.setting) settings[f.setting] = val; changed(); };
      let input;
      if (f.kind === 'check') {
        input = el('input', { type: 'checkbox', checked: !!v });
        input.addEventListener('change', () => set(input.checked));
        wrap.appendChild(el('label', { class: 'inline' }, input, f.label));
        continue;
      }
      if (f.kind === 'select') { input = el('select', {}, ...f.options.map(([val, t]) => el('option', { value: val }, t))); input.value = String(v == null ? f.options[0][0] : v); input.addEventListener('change', () => set(input.value)); }
      else if (f.kind === 'area') { input = el('textarea', { rows: 4 }, String(v || '')); input.addEventListener('input', () => set(input.value)); }
      else if (f.kind === 'number') { input = el('input', { type: 'number', min: f.min, max: f.max, value: v }); input.addEventListener('change', () => set(Math.max(f.min || 0, Math.min(f.max || 1e6, Number(input.value) || f.min || 0)))); }
      else if (f.kind === 'color') {
        const txt = el('input', { value: v || '', placeholder: 'blank', style: { width: '90px' } });
        const pick = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#3abef9' });
        pick.addEventListener('input', () => { txt.value = pick.value; set(pick.value); });
        txt.addEventListener('change', () => set(txt.value.trim()));
        input = el('span', { class: 'row' }, pick, txt, el('button', { class: 'btn ghost small', onclick: () => { txt.value = ''; set(''); } }, 'Clear'));
      } else if (f.kind === 'image') input = dzImageField(v, (id) => { set(id); renderDesign(); });
      else { input = el('input', { value: v || '', placeholder: f.required && f.def ? 'e.g. ' + String(f.def).slice(0, 80) : '' }); input.addEventListener('input', () => set(input.value)); }
      if (f.required && f.kind === 'area' && f.def && input.tagName === 'TEXTAREA') input.placeholder = 'e.g. ' + String(f.def).slice(0, 200);
      wrap.appendChild(el('label', { class: f.required ? 'dz-need' : '' }, f.label, f.required ? el('span', { class: 'dz-need-tag', title: 'The block\'s maker set this as must fill in: put your own here, or the post can\'t go out' }, ' must fill in') : null, input));
    }
    return wrap;
  }
  function dzRowSummary(blk) {
    const row = $(`#dzRows [data-id="${blk.id}"] .dz-sum`);
    if (row) row.textContent = dzSummary(blk);
  }
  function dzSummary(blk) {
    const c = blk.cfg || {};
    const bits = [];
    if (c.head) bits.push(`"${String(c.head).replace(/\{\{[^}]*\}\}/g, '…').slice(0, 40)}"`);
    if (c.text && blk.type !== 'commissions') bits.push(String(c.text).replace(/\s+/g, ' ').slice(0, 50));
    if (c.image && settings.design.images[c.image]) bits.push('🖼 ' + settings.design.images[c.image].label);
    if (c.show === 'free') bits.push('free posts only'); else if (c.show === 'paid') bits.push('paid posts only');
    const need = DZ.customMissing({ on: true, blocks: [blk] }, dzImages(), c.show === 'paid');
    if (need.length) bits.unshift('⚠ fill in: ' + need.map((n) => n.field.label).join(', '));
    return bits.join(' · ');
  }
  // drag and drop: rows move, and new rows come in from the list of blocks
  let dzDrag = null; // { id } a row being moved, or { type } a new block
  function dzDropIndex(e) {
    const rows = $$('#dzRows .dz-row');
    // (never above the Thumbnail row, which stays first)
    const first = rows.length && rows[0].classList.contains('pinned') ? 1 : 0;
    for (let i = first; i < rows.length; i++) { const r = rows[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) return i; }
    return rows.length;
  }
  function dzMarkDrop(i) {
    $$('#dzRows .dz-row').forEach((r, k) => { r.classList.toggle('drop-before', k === i); r.classList.toggle('drop-after', false); });
    const rows = $$('#dzRows .dz-row');
    if (i === rows.length && rows.length) rows[rows.length - 1].classList.add('drop-after');
  }
  // ---- Getting started: the setup steps, ticked off as they're done (top of the Builder) ----
  let gsEs = null; // EroScripts login: null = not checked yet
  function gsGo(tab, heading) {
    const t = $(`.tab[data-tab="${tab}"]`); if (t) t.click();
    if (!heading) return;
    setTimeout(() => {
      const h = $$(`#tab-${tab} h3`).find((x) => x.textContent.trim().startsWith(heading));
      if (h) { const c = h.closest('.card') || h; c.scrollIntoView({ block: 'start', behavior: 'smooth' }); c.classList.add('gs-flash'); setTimeout(() => c.classList.remove('gs-flash'), 1800); }
    }, 120);
  }
  function gsSteps() {
    const P = settings.paidscripts || {};
    const W = settings.watermark || {};
    return [
      { done: gsEs === true, need: true, text: 'Log in to EroScripts', sub: gsEs === null ? 'checking…' : gsEs ? '' : 'Accounts › EroScripts › Open login. Posts go up under this account.', btn: 'Open Accounts', go: () => gsGo('accounts') },
      { done: !!(P.on && psReady() && P.checkedOk), need: true, text: 'Connect Paidscripts.fun', sub: 'On the site: set up two-step sign-in (its Security page), then your scripter page › Post tool key › Make a key. Paste it in Settings › Paidscripts.fun, Save settings, then Test connection.', btn: 'Open the setting', go: () => gsGo('settings', 'Paidscripts.fun') },
      { done: !placeholderList().length, need: true, text: 'Put in your name and links', sub: placeholderList().length ? 'Still the sample: ' + placeholderList().join(', ') : '', btn: 'Open the setting', go: () => gsGo('settings', 'General') },
      { done: !!(W.logo || settings.strokerLogo), need: false, text: 'Your logo (optional)', sub: 'For the 3D stroker in the previews and the watermark. Without one, the Paidscripts.fun logo is used.', btn: 'Open the setting', go: () => gsGo('settings', 'Your logo') },
      { done: !!settings.designSeen, need: false, text: 'Lay out your EroScripts post (optional)', sub: 'The Design tab: drag the rows into the order you like, and pick what goes on Patreon.', btn: 'Open Design', go: () => gsGo('design') },
      { done: !!settings.patreonSeen, need: false, text: 'Log in to Patreon (optional)', sub: 'Only if you post on Patreon: Accounts › Patreon › Open login.', btn: 'Open Accounts', go: () => { settings.patreonSeen = true; persistSettings().catch(() => {}); gsGo('accounts'); } }
    ];
  }
  function renderStart() {
    const host = $('#card-start');
    if (!host) return;
    const steps = gsSteps();
    const need = steps.filter((s) => s.need), left = need.filter((s) => !s.done).length;
    // shown until the needed steps are done (or you hide it); Settings › General › Getting started brings it back
    const show = settings.startShown === true || (!settings.startHidden && left > 0);
    host.classList.toggle('hidden', !show);
    if (!show) return;
    host.innerHTML = '';
    host.appendChild(el('h3', {}, 'Getting started ', el('span', { class: 'muted small' }, left ? `${need.length - left} of ${need.length} done` : 'all set'),
      el('button', { class: 'btn ghost small gs-hide', title: 'Hide it (Settings › General › Getting started brings it back)', onclick: () => { settings.startHidden = true; settings.startShown = false; persistSettings().catch(() => {}); renderStart(); } }, 'Hide')));
    host.appendChild(el('ol', { class: 'gs-list' }, ...steps.map((s) => el('li', { class: s.done ? 'done' : '' },
      el('span', { class: 'gs-mark' }, s.done ? '✓' : ''),
      el('div', { class: 'gs-text' }, el('b', {}, s.text), s.sub && !s.done ? el('div', { class: 'muted small' }, s.sub) : null),
      s.done ? null : el('button', { class: 'btn ghost small', onclick: s.go }, s.btn)))));
    host.appendChild(el('p', { class: 'muted small' }, 'Then drop a video and its funscript(s) below to make your first post. The checklist at the end (step 10) shows anything that\'s still missing.'));
  }
  async function checkStart() {
    const r = await api.esWhoami().catch(() => null);
    gsEs = !!(r && r.ok);
    renderStart();
  }

  // ---- Sites to search: which sites the searches use by default (Settings › Sites to search) ----
  // find: "Search by keywords" for the video's own post (where its tags come from); alts: the other uploads search.
  // Missing = on. Any site can still be picked by hand in a search, and links can always be pasted.
  const siteSearchOn = (id, kind) => ((((settings.siteSearch || {})[kind]) || {})[id]) !== false;
  function renderSiteSearch() {
    const host = $('#siteSearchTable');
    if (!host) return;
    host.innerHTML = '';
    const ss = settings.siteSearch = settings.siteSearch || { find: {}, alts: {} };
    const sites = (settings.sites || []).filter((s) => s.enabled !== false && s.searchUrl && s.postPattern);
    const box = (kind, id) => {
      const c = el('input', { type: 'checkbox', checked: siteSearchOn(id, kind) });
      c.addEventListener('change', () => { ss[kind] = ss[kind] || {}; if (c.checked) delete ss[kind][id]; else ss[kind][id] = false; persistSettings().catch(() => {}); });
      return el('td', { class: 'c' }, c);
    };
    host.appendChild(el('table', { class: 'dz-parts' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Site'), el('th', { class: 'c' }, 'Find the video\'s post (tags)'), el('th', { class: 'c' }, 'Other uploads'))),
      el('tbody', {}, ...sites.map((s) => el('tr', {}, el('td', {}, s.name, el('span', { class: 'muted small' }, ' ' + (s.host || ''))), box('find', s.id), box('alts', s.id))))));
  }

  // ---- Request a site: a saved copy of a video page, so a tag reader can be made for it ----
  const SR_MAX = 15 * 1024 * 1024;
  async function openSiteRequest() {
    const box = $('#modalBox');
    box.innerHTML = '';
    const close = () => $('#modal').classList.add('hidden');
    const name = el('input', { placeholder: 'e.g. Example Videos', style: { width: '100%' } });
    const url = el('input', { placeholder: 'https://… a video page on that site', style: { width: '100%' }, value: (S.source && S.source.url) || $('#pasteUrl').value.trim() || '' });
    const why = el('select', {}, el('option', { value: 'new' }, 'The site isn\'t in the list'), el('option', { value: 'tags' }, 'It\'s in the list, but the tags don\'t come through'),
      el('option', { value: 'alts' }, 'The other uploads search doesn\'t look there (or finds nothing)'),
      el('option', { value: 'login' }, 'It needs a login to see the page'), el('option', { value: 'blocked' }, 'It\'s blocked where I live'));
    const notes = el('textarea', { rows: 3, placeholder: 'Anything that helps: where the tags are on the page, what\'s missing…', style: { width: '100%' } });
    let file = '';
    const fileNote = el('span', { class: 'muted small' }, 'No page picked yet');
    const take = async (p) => {
      if (!p) return;
      if (!/\.(html?|mhtml?)$/i.test(p)) { U.toast('Pick the saved page: a .html or .mhtml file', 'warn', 6000); return; }
      const st = await api.stat(p).catch(() => null);
      if (st && st.size > SR_MAX) { U.toast(`That page is ${(st.size / 1048576).toFixed(1)} MB. Save it as "Webpage, HTML only" (or single file .mhtml) to keep it under 15 MB.`, 'warn', 8000); return; }
      file = p; fileNote.textContent = U.basename(p) + (st ? ` (${(st.size / 1024).toFixed(0)} KB)` : ''); sync();
    };
    const drop = el('div', { class: 'dz-drop sr-drop' }, el('div', {}, el('b', {}, 'Drop the saved page here'), ' or ',
      el('button', { class: 'link', onclick: async () => { const f = await api.openFiles({ title: 'Pick the saved page', filters: [{ name: 'Saved web page', extensions: ['html', 'htm', 'mhtml', 'mht'] }] }); if (f && f[0]) take(f[0]); } }, 'browse')), fileNote);
    drop.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); drop.classList.add('over'); } });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(api.pathForFile(f)); });
    // optional: a saved search results page on that site, so the other uploads search can be made for it too
    let search = '';
    const searchNote = el('span', { class: 'muted small' }, 'Optional: a saved page of its search results (search for an artist or character there first)');
    const takeSearch = async (p) => {
      if (!p) return;
      if (!/\.(html?|mhtml?)$/i.test(p)) { U.toast('Pick the saved page: a .html or .mhtml file', 'warn', 6000); return; }
      const st = await api.stat(p).catch(() => null);
      if (st && st.size > SR_MAX) { U.toast(`That page is ${(st.size / 1048576).toFixed(1)} MB. Save it as "Webpage, HTML only" to keep it under 15 MB.`, 'warn', 8000); return; }
      search = p; searchNote.textContent = U.basename(p) + (st ? ` (${(st.size / 1024).toFixed(0)} KB)` : '');
    };
    const drop2 = el('div', { class: 'dz-drop sr-drop' }, el('div', {}, el('b', {}, 'Search results page'), ' (optional): drop it here or ',
      el('button', { class: 'link', onclick: async () => { const f = await api.openFiles({ title: 'Pick the saved search results page', filters: [{ name: 'Saved web page', extensions: ['html', 'htm', 'mhtml', 'mht'] }] }); if (f && f[0]) takeSearch(f[0]); } }, 'browse')), searchNote);
    drop2.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); drop2.classList.add('over'); } });
    drop2.addEventListener('dragleave', () => drop2.classList.remove('over'));
    drop2.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); drop2.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) takeSearch(api.pathForFile(f)); });
    const status = el('div', { class: 'status' });
    const send = el('button', { class: 'btn primary', disabled: true }, 'Send to Paidscripts.fun');
    const save = el('button', { class: 'btn ghost', disabled: true, title: 'Puts the page and a note in a folder, to send some other way' }, 'Save to a folder instead');
    const sync = () => { const ok = !!(name.value.trim() && file); send.disabled = !ok || !psReady(); save.disabled = !ok; };
    const req = () => ({ site: name.value.trim(), pageUrl: url.value.trim(), reason: why.value, notes: notes.value.trim(), pagePath: file, searchPath: search, app: appInfo.version || '' });
    send.addEventListener('click', async () => {
      send.disabled = true; status.className = 'status busy'; status.textContent = 'Sending…';
      const r = await api.paidscriptsSiteRequest({ ...psConn(), ...req() });
      if (r && r.ok) { status.className = 'status ok'; status.textContent = 'Sent. Thank you! The site\'s admins get it, and the site gets added in an update of Paidscripts Posts.'; send.textContent = 'Sent'; }
      else { status.className = 'status err'; status.textContent = 'Not sent: ' + ((r && r.error) || 'no answer') + '. You can save it to a folder instead.'; send.disabled = false; }
    });
    save.addEventListener('click', async () => {
      const r = await api.siteRequestSave(req());
      if (r && r.ok) { status.className = 'status ok'; status.textContent = 'Saved in ' + r.dir + '. Send that folder to the Paidscripts.fun admins.'; api.showItem(r.dir); }
      else { status.className = 'status err'; status.textContent = 'Not saved: ' + ((r && r.error) || 'unknown error'); }
    });
    [name, url, notes].forEach((x) => x.addEventListener('input', sync));
    box.appendChild(el('h2', {}, 'Request a site'));
    box.appendChild(el('p', { class: 'hint' }, 'For a site the app can\'t read the tags from or search for other uploads yet (not in the list, behind a login, or blocked where you live). Open one of its video pages in your browser, save it (Ctrl+S, "Webpage, HTML only" or "Webpage, Single File"), and add it here. For the other uploads search, also save a page of its search results. The admins use them to add the site to both.'));
    box.appendChild(el('p', { class: 'muted small' }, 'A page saved while you\'re logged in can show your name on that site. That\'s fine to send, but log out first if you\'d rather it didn\'t.'));
    box.appendChild(el('div', { class: 'col' },
      el('label', {}, 'Site name', name), el('label', {}, 'A video page on it', url), el('label', {}, 'What\'s wrong ', why),
      el('label', {}, 'Notes (optional)', notes), drop, drop2,
      psReady() ? null : el('div', { class: 'banner info' }, 'Paidscripts.fun isn\'t connected yet (Settings › Paidscripts.fun), so for now save it to a folder and send that.')));
    box.appendChild(status);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Close'), save, send));
    $('#modal').classList.remove('hidden');
    name.focus();
  }

  // ===========================================================================
  // My blocks: blocks you make yourself (your own template, settings and pictures), kept in
  // settings.customBlocks, saved as .psblock files to share, and shared on Paidscripts.fun
  // ===========================================================================
  const myBlocks = () => (Array.isArray(settings.customBlocks) ? settings.customBlocks : []);
  function setMyBlocks(list) {
    settings.customBlocks = list.map(DZ.cleanCustom).filter(Boolean);
    DZ.setCustom(settings.customBlocks);
    dzSave(); renderDesign(); refreshAll();
  }
  // the fields a block's template can use, as buttons that put them in
  const CB_POST = [
    ['Title', '{{title}}'], ['Artists', '{{artists}}'], ['Characters', '{{characters}}'], ['Series', '{{series}}'], ['Actions in it', '{{activities}}'],
    ['Video title', '{{videoTitle}}'], ['Release date', '{{release}}'], ['Your notes', '{{notes}}'], ['Devices', '{{devices}}'], ['Axes', '{{axes}}'],
    ['Length', '{{duration}}'], ['Actions', '{{actions}}'], ['Avg speed', '{{avgSpeed}}'], ['Peak speed', '{{maxSpeed}}'], ['Your name', '{{creator}}'],
    ['Tier', '{{tierName}}'], ['Price', '{{price}}'], ['Video link', '{{sourceUrl}}'], ['Video site', '{{sourceSite}}'], ['Patreon post link', '{{patreonPostUrl}}']
  ];
  const CB_SHAPES = [
    ['Heading', '#heading Your heading'], ['Only on paid posts', '{{#if paid}}\n…\n{{/if}}'], ['Only on free posts', '{{#unless paid}}\n…\n{{/unless}}'],
    ['If it has notes', '{{#if notes}}\n{{notes}}\n{{/if}}'], ['Preview pictures', '{{#each previews}}\n![{{name}}|{{w}}x{{h}}]({{src}})\n{{/each}}'],
    ['Thumbnail picture', '{{#if thumb}}\n![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})\n{{/if}}'],
    ['Accent color text', '[color={{look.accent}}]text[/color]'], ['Soft color text', '[color={{look.soft}}]text[/color]'],
    ['Centered', '[center]…[/center]'], ['Big text', '[size=5]…[/size]'], ['Small text', '[size=2]…[/size]'], ['Bold', '**…**'],
    ['Link', '[link text](https://…)'], ['Fold (click to open)', '[details="Click to open"]\n…\n[/details]'], ['Picture grid', '[grid]\n…\n[/grid]'], ['Line', '---']
  ];
  function openBlockMaker(existing) {
    const b = JSON.parse(JSON.stringify(existing || { name: '', icon: '🧩', desc: '', author: settings.creator && !/^yourname$/i.test(settings.creator) ? settings.creator : '', template: '#heading My section\n{{#if notes}}\n{{notes}}\n{{/if}}\n', fields: [] }));
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('xwide'); DZ.setCustom(myBlocks()); };
    const name = el('input', { value: b.name, maxlength: 60, placeholder: 'e.g. My socials', style: { flex: '1' } });
    const icon = el('input', { value: b.icon, maxlength: 8, style: { width: '60px', textAlign: 'center' }, title: 'An emoji for the block' });
    const desc = el('input', { value: b.desc, maxlength: 300, placeholder: 'What it shows (others see this when it\'s shared)', style: { width: '100%' } });
    const author = el('input', { value: b.author || '', maxlength: 60, placeholder: 'Made by', style: { width: '180px' } });
    const tpl = el('textarea', { rows: 14, class: 'mono', style: { width: '100%' }, spellcheck: 'false' }, b.template);
    const fieldsHost = el('div', { class: 'cb-fields' });
    // replaces a required part of the post (that row can then be taken out); it must carry the same info
    const repl = el('select', {}, el('option', { value: '' }, 'Doesn\'t replace a required row'),
      ...Object.entries(DZ.REQUIRED).map(([k, r]) => el('option', { value: k }, 'Replaces: ' + r.name)));
    repl.value = b.replaces || '';
    const replNote = el('div', { class: 'small' });
    const replHost = el('div', { class: 'cb-repl' }, el('div', { class: 'row' }, repl, el('span', { class: 'muted small' }, 'Required rows can\'t be taken out of a post, only replaced with a block that gives the same info.')), replNote);
    const renderRepl = () => {
      b.replaces = repl.value;
      replNote.innerHTML = '';
      if (!b.replaces) return;
      const miss = DZ.missingNeeds(b.replaces, tpl.value);
      replNote.appendChild(miss.length
        ? el('span', { class: 'warn-text' }, 'To replace it, the template needs: ', ...miss.map((v) => chip(`{{${v}}}`, v === 'locked' ? '{{#if locked}}\n…\n{{/if}}' : `{{${v}}}`)))
        : el('span', { class: 'ok-text' }, '✓ It has everything ' + DZ.REQUIRED[b.replaces].name + ' gives the post. Use it in place of that row.'));
    };
    repl.addEventListener('change', renderRepl);
    const chipsHost = el('div', { class: 'cb-chips' });
    const prev = el('div', { class: 'es-frame cb-prev' });
    const prevMode = el('select', {}, el('option', { value: 'free' }, 'As a free post'), el('option', { value: 'paid' }, 'As a paid post'));
    const insert = (text) => {
      const a = tpl.selectionStart, z = tpl.selectionEnd, v = tpl.value;
      const sel = v.slice(a, z);
      const t = sel && text.includes('…') ? text.replace('…', sel) : text;
      tpl.value = v.slice(0, a) + t + v.slice(z);
      tpl.focus(); tpl.selectionStart = tpl.selectionEnd = a + t.length;
      renderRepl(); sync();
    };
    const chip = (label, text, title) => el('button', { class: 'chip-btn', title: title || text, onclick: (e) => { e.preventDefault(); insert(text); } }, label);
    const renderChips = () => {
      chipsHost.innerHTML = '';
      chipsHost.append(el('div', { class: 'muted small' }, 'Post fields'), el('div', { class: 'row wrap' }, ...CB_POST.map(([l, t]) => chip(l, t))),
        el('div', { class: 'muted small' }, 'Shapes (select text first to wrap it)'), el('div', { class: 'row wrap' }, ...CB_SHAPES.map(([l, t]) => chip(l, t))));
      if (b.fields.length) chipsHost.append(el('div', { class: 'muted small' }, 'This block\'s settings'), el('div', { class: 'row wrap' }, ...b.fields.map((f) => chip(f.label, `{{cfg.${f.key}}}`, f.kind === 'image' ? 'Puts in the picture' : undefined))));
    };
    const renderFields = () => {
      fieldsHost.innerHTML = '';
      b.fields.forEach((f, i) => {
        const label = el('input', { value: f.label, placeholder: 'Label', style: { flex: '1' } });
        const key = el('input', { value: f.key, class: 'mono', style: { width: '110px' }, title: 'Its name in the template: {{cfg.name}}' });
        const kind = el('select', {}, ...DZ.KINDS.map((k) => el('option', { value: k }, { text: 'Text', area: 'Long text', color: 'Color', select: 'Choice', check: 'Tick box', number: 'Number', image: 'Picture' }[k])));
        kind.value = f.kind;
        let defIn;
        if (f.kind === 'check') { defIn = el('input', { type: 'checkbox', checked: !!f.def, title: 'Ticked to start with' }); defIn.addEventListener('change', () => { f.def = defIn.checked; sync(); }); }
        else if (f.kind === 'image') defIn = dzImageField(f.def, (id) => { f.def = id; renderFields(); sync(); });
        else if (f.kind === 'select') {
          defIn = el('select', {});
          const fill = () => {
            const ch = (f.options || []).filter((o) => o[0] !== '');
            defIn.innerHTML = '';
            for (const [v, l] of ch) defIn.appendChild(el('option', { value: v }, l));
            if (!ch.some((o) => o[0] === f.def)) f.def = ch.length ? ch[0][0] : '';
            defIn.value = f.def;
          };
          fill(); defIn._fill = fill;
          defIn.addEventListener('change', () => { f.def = defIn.value; sync(); });
        }
        else if (f.kind === 'color') { defIn = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(f.def || '') ? f.def : '#3abef9' }); defIn.addEventListener('input', () => { f.def = defIn.value; sync(); }); }
        else { defIn = el(f.kind === 'area' ? 'textarea' : 'input', { value: f.def == null ? '' : String(f.def), rows: 2, placeholder: 'Starting value', style: { flex: '1' } }, f.kind === 'area' ? String(f.def || '') : null); defIn.addEventListener('input', () => { f.def = f.kind === 'number' ? Number(defIn.value) || 0 : defIn.value; sync(); }); }
        const opts = f.kind === 'select' ? el('input', { value: (f.options || []).map((o) => o[1] === o[0] ? o[0] : `${o[0]}=${o[1]}`).join(', '), placeholder: 'Choices, comma separated (value=label)', style: { width: '100%' } }) : null;
        if (opts) opts.addEventListener('input', () => { f.options = opts.value.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [v, l] = x.split('='); return [v.trim(), (l || v).trim()]; }); sync(); });
        if (opts) opts.addEventListener('input', () => { if (defIn._fill) defIn._fill(); sync(); }); // the "Starts as" list shows the new choices
        label.addEventListener('input', () => { f.label = label.value; renderChips(); sync(); });
        key.addEventListener('change', () => { const k = key.value.trim().replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z]+/, ''); if (k && k !== 'show' && !b.fields.some((x, j) => j !== i && x.key === k)) f.key = k; key.value = f.key; renderChips(); sync(); });
        kind.addEventListener('change', () => { f.kind = kind.value; f.def = f.kind === 'check' ? false : f.kind === 'number' ? 0 : ''; if (f.kind === 'select' && !f.options) f.options = [['one', 'One'], ['two', 'Two']]; renderFields(); sync(); });
        fieldsHost.appendChild(el('div', { class: 'cb-field' }, el('div', { class: 'row' }, label, key, kind,
          el('button', { class: 'btn ghost small', title: 'Remove', onclick: () => { b.fields.splice(i, 1); renderFields(); renderChips(); sync(); } }, '✕')),
          DZ.NEEDABLE.includes(f.kind) ? el('label', { class: 'inline small', title: 'Each row starts empty, and the post can\'t go out until whoever uses the block fills it in (their own link, name, picture…)' },
            (() => { const c = el('input', { type: 'checkbox', checked: !!f.required }); c.addEventListener('change', () => { f.required = c.checked; renderFields(); sync(); }); return c; })(),
            'Must fill in (whoever uses the block has to put their own)') : null,
          el('div', { class: 'row' }, el('span', { class: 'muted small' }, f.required ? 'Example' : 'Starts as'), defIn), opts));
      });
      fieldsHost.appendChild(el('button', { class: 'btn ghost small', onclick: () => {
        let n = b.fields.length + 1; while (b.fields.some((x) => x.key === 'setting' + n)) n++;
        b.fields.push({ key: 'setting' + n, label: 'Setting ' + n, kind: 'text', def: '' }); renderFields(); renderChips(); sync();
      } }, '+ Add a setting'));
    };
    // the live example: this block alone, with the example post
    const sync = () => {
      b.name = name.value; b.icon = icon.value; b.desc = desc.value; b.author = author.value; b.template = tpl.value;
      const draft = DZ.cleanCustom({ ...b, id: b.id || 'cb_preview00' });
      DZ.setCustom([...myBlocks().filter((x) => x.id !== draft.id), draft]);
      const row = { id: 'cbprev', type: 'custom:' + draft.id, on: true, cfg: {} };
      const design = { ...settings.design, on: true, preview: true, blocks: [row] }; // (only this block: no required rows added)
      const imgs = dzImages();
      let html;
      try {
        const t = DZ.compile(design, imgs).replace(/^[\s\S]*?\{\{\/if\}\}\n\n/, ''); // (without the Thumbnail row compile always puts first)
        const ctx = { ...dzSampleCtx(prevMode.value === 'paid'), thumb: null, blk: DZ.customCtx(design, imgs, true) };
        html = MD.render(themeRecolor(AIR.tidyMarkdown(AIR.renderTemplate(t, ctx))), resolveSrc);
      } catch (err) { html = `<p class="muted">${esc(err.message)}</p>`; }
      prev.innerHTML = `<div class="es-body">${html}</div>`;
    };
    [name, icon, desc, author, tpl].forEach((x) => x.addEventListener('input', sync));
    tpl.addEventListener('input', renderRepl);
    prevMode.addEventListener('change', sync);
    const save = el('button', { class: 'btn primary' }, existing ? 'Save the block' : 'Add the block');
    save.addEventListener('click', () => {
      if (!name.value.trim()) { U.toast('Give the block a name', 'warn'); name.focus(); return; }
      if (b.replaces && DZ.missingNeeds(b.replaces, tpl.value).length) { U.toast(`To replace ${DZ.REQUIRED[b.replaces].name}, the template needs ${DZ.missingNeeds(b.replaces, tpl.value).map((v) => `{{${v}}}`).join(' and ')}`, 'warn', 8000); return; }
      sync();
      const clean = DZ.cleanCustom({ ...b, id: b.id || undefined });
      b.id = clean.id;
      setMyBlocks([...myBlocks().filter((x) => x.id !== clean.id), clean]);
      close();
      U.toast(existing ? 'Block saved' : 'Block added: it\'s under My blocks, drag it into your rows', 'ok', 6000);
    });
    box.appendChild(el('h2', {}, existing ? 'Change your block' : 'Make a block'));
    box.appendChild(el('p', { class: 'hint' }, 'Write the block\'s part of the post. Use the buttons to put in the post\'s own details (filled in for each post), shapes, and settings of your own that you set per row. EroScripts markdown and BBCode work ([center], [color], [size], [details], [grid], **bold**, links and pictures).'));
    box.appendChild(el('div', { class: 'cb-grid' },
      el('div', { class: 'col' },
        el('div', { class: 'row' }, icon, name, author), desc, replHost,
        el('label', {}, 'Template', tpl), chipsHost,
        el('h3', {}, 'Settings ', el('span', { class: 'muted small' }, 'changed per row in the Design tab; use them as {{cfg.name}}')), fieldsHost),
      el('div', { class: 'col' }, el('div', { class: 'row' }, el('b', {}, 'Example'), prevMode), prev)));
    box.appendChild(el('div', { class: 'modal-actions' },
      existing ? el('button', { class: 'btn ghost danger', onclick: async () => {
        if (!(await confirmBox('Delete this block?', 'It goes from My blocks, and its rows go from your design.', 'Delete', 'Cancel'))) return;
        settings.design.blocks = settings.design.blocks.filter((r) => r.type !== 'custom:' + existing.id);
        setMyBlocks(myBlocks().filter((x) => x.id !== existing.id));
        $('#modal').classList.add('hidden'); box.classList.remove('xwide');
      } }, 'Delete') : null,
      existing ? el('button', { class: 'btn ghost', onclick: () => exportBlock(existing) }, 'Save as a file…') : null,
      existing ? el('button', { class: 'btn ghost', onclick: () => shareBlock(existing) }, 'Share on Paidscripts.fun…') : null,
      el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), save));
    $('#modal').classList.remove('hidden');
    renderFields(); renderChips(); renderRepl(); sync();
    name.focus();
  }
  // a block as a file: the block, and its pictures inside it (so it works on any PC)
  async function blockFile(b) {
    const images = {};
    for (const f of b.fields) {
      if (f.kind !== 'image' || !f.def) continue;
      const im = (settings.design.images || {})[f.def];
      if (!im || !im.path) continue;
      const r = await api.designReadImage(im.path);
      if (r && r.ok) images[f.key] = { name: im.name, label: im.label || '', w: im.w, h: im.h, data: r.data };
    }
    return { kind: 'paidscripts-block', v: 1, block: DZ.cleanCustom(b), images };
  }
  async function exportBlock(b) {
    const file = await blockFile(b);
    const r = await api.saveTextAs({ title: 'Save the block', defaultName: (b.name || 'block').replace(/[^\w .-]+/g, ' ').trim() + '.psblock', filters: [{ name: 'Paidscripts Posts block', extensions: ['psblock'] }], text: JSON.stringify(file) });
    if (r && r.ok) U.toast('Saved: ' + r.path + '. Anyone can add it with Import a block.', 'ok', 7000);
  }
  // takes a block file (from a file or the site): its pictures are kept on this PC, and it joins My blocks
  async function addBlockFile(file, from) {
    if (!file || file.kind !== 'paidscripts-block' || !file.block) throw new Error('That isn\'t a Paidscripts Posts block');
    const b = DZ.cleanCustom(file.block);
    if (from) b.shared = String(from);
    for (const f of b.fields) {
      if (f.kind !== 'image') continue;
      const im = file.images && file.images[f.key];
      f.def = '';
      if (!im || typeof im.data !== 'string') continue;
      const r = await api.designStoreImageData({ name: im.name || f.key, data: im.data });
      if (!r || !r.ok) throw new Error((r && r.error) || 'A picture in it couldn\'t be kept');
      const id = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      settings.design.images[id] = { path: r.path, name: r.name, label: String(im.label || f.label).slice(0, 40), w: +im.w || 400, h: +im.h || 300 };
      f.def = id;
    }
    // the same block again (an update): it takes the old one's place
    const same = myBlocks().find((x) => x.id === b.id);
    setMyBlocks([...myBlocks().filter((x) => x.id !== b.id), b]);
    return { block: b, updated: !!same };
  }
  async function importBlock() {
    const f = await api.openFiles({ title: 'Pick a block file', filters: [{ name: 'Paidscripts Posts block', extensions: ['psblock', 'json'] }] });
    if (!f || !f[0]) return;
    try {
      const st = await api.stat(f[0]);
      if (st && st.size > 25 * 1024 * 1024) throw new Error('That file is too big for a block');
      const r = await addBlockFile(JSON.parse(await api.readText(f[0])));
      U.toast(`${r.updated ? 'Updated' : 'Added'} "${r.block.name}" under My blocks: drag it into your rows`, 'ok', 6000);
    } catch (err) { U.toast('Couldn\'t add it: ' + err.message, 'err', 7000); }
  }
  async function shareBlock(b) {
    if (!psReady()) { U.toast('Connect Paidscripts.fun first (Settings › Paidscripts.fun)', 'warn', 6000); return; }
    const file = await blockFile(b);
    const hasPics = Object.keys(file.images).length > 0;
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.remove('xwide');
    const conf = el('input', { type: 'checkbox' });
    const go = el('button', { class: 'btn primary', disabled: hasPics }, 'Share it');
    conf.addEventListener('change', () => { go.disabled = !conf.checked; });
    const status = el('div', { class: 'status' });
    box.appendChild(el('h2', {}, 'Share "' + b.name + '"'));
    box.appendChild(el('p', { class: 'hint' }, 'Other scripters can find it in Shared blocks and add it to their app. Your name shows as its maker' + (b.author ? ` (${b.author})` : '') + '. Sharing it again later updates it for anyone who adds it from then on.'));
    if (hasPics) box.appendChild(el('label', { class: 'inline' }, conf, 'The pictures in it show no nudity (the site never shows nudity)'));
    box.appendChild(status);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => $('#modal').classList.add('hidden') }, 'Close'), go));
    $('#modal').classList.remove('hidden');
    go.addEventListener('click', async () => {
      go.disabled = true; status.className = 'status busy'; status.textContent = 'Sharing…';
      const r = await api.paidscriptsBlockShare({ ...psConn(), file, picConfirm: hasPics && conf.checked });
      if (r && r.ok) {
        status.className = 'status ok';
        status.textContent = (r.waiting ? 'Shared. Others see it once an admin has checked its pictures.' : 'Shared. Thank you!') + (r.url ? ' ' + r.url : '');
        b.shared = String(r.id || '');
        setMyBlocks(myBlocks().map((x) => (x.id === b.id ? { ...x, shared: b.shared, version: r.version || x.version } : x)));
      } else { status.className = 'status err'; status.textContent = 'Not shared: ' + ((r && r.error) || 'no answer'); go.disabled = false; }
    });
  }
  async function openSharedBlocks() {
    if (!psReady()) { U.toast('Connect Paidscripts.fun first (Settings › Paidscripts.fun) to see the shared blocks', 'warn', 6000); return; }
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.add('xwide');
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('xwide'); };
    const q = el('input', { placeholder: 'Search the shared blocks', style: { flex: '1' } });
    const sort = el('select', {}, el('option', { value: 'popular' }, 'Most added'), el('option', { value: 'new' }, 'Newest'));
    const list = el('div', { class: 'cb-shared' });
    const status = el('div', { class: 'muted small' });
    const load = async () => {
      status.textContent = 'Loading…'; list.innerHTML = '';
      const r = await api.paidscriptsBlocksList({ ...psConn(), q: q.value.trim(), sort: sort.value });
      if (!r || !r.ok) { status.textContent = 'Couldn\'t load them: ' + ((r && r.error) || 'no answer'); return; }
      status.textContent = r.blocks.length ? '' : 'No blocks found.';
      for (const x of r.blocks) {
        const have = myBlocks().find((m) => m.shared === String(x.id) || m.id === x.uid);
        const add = el('button', { class: 'btn small' + (have ? ' ghost' : '') }, have ? (have.version < (x.version || 1) ? 'Update' : 'Add again') : 'Add');
        add.addEventListener('click', async () => {
          add.disabled = true; add.textContent = 'Adding…';
          const g = await api.paidscriptsBlockGet({ ...psConn(), id: x.id });
          try {
            if (!g || !g.ok) throw new Error((g && g.error) || 'no answer');
            const res = await addBlockFile(g.file, x.id);
            add.textContent = res.updated ? 'Updated' : 'Added';
            U.toast(`"${res.block.name}" is under My blocks: drag it into your rows`, 'ok', 6000);
          } catch (err) { add.disabled = false; add.textContent = 'Add'; U.toast('Couldn\'t add it: ' + err.message, 'err', 7000); }
        });
        list.appendChild(el('div', { class: 'cb-card' },
          el('div', { class: 'row' }, el('span', { class: 'dz-ic' }, String(x.icon || '🧩')), el('b', {}, String(x.name || 'Block')), el('span', { class: 'muted small' }, x.author ? 'by ' + x.author : ''), x.mine ? el('span', { class: 'muted small' }, '(yours)') : null, x.waiting_for_check ? el('span', { class: 'muted small' }, 'waiting for an admin to check its pictures') : null, DZ.REQUIRED[x.replaces] ? el('span', { class: 'dz-req' }, '🔒 replaces ' + DZ.REQUIRED[x.replaces].name) : null, el('span', { style: { flex: '1' } }), add),
          el('div', { class: 'muted small' }, String(x.desc || '')),
          el('div', { class: 'muted small' }, [x.downloads != null ? `${x.downloads} added` : '', x.version > 1 ? `version ${x.version}` : '', x.updated_at ? String(x.updated_at).slice(0, 10) : ''].filter(Boolean).join(' · '))));
      }
    };
    box.appendChild(el('h2', {}, 'Shared blocks'));
    box.appendChild(el('p', { class: 'hint' }, 'Blocks other scripters made and shared. Add one and it joins My blocks, where you can drag it into your rows and change it however you like.'));
    box.appendChild(el('div', { class: 'row' }, q, sort, el('button', { class: 'btn', onclick: load }, 'Search')));
    box.appendChild(status);
    box.appendChild(list);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Close')));
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(); });
    sort.addEventListener('change', load);
    $('#modal').classList.remove('hidden');
    load();
  }

  // the tag on a required row: the built-in one, or a block of your own standing in for it
  const REQUIRED_TAG = (blk, role) => (DZ.REQUIRED[blk.type] ? '🔒 required' : '🔒 replaces ' + DZ.REQUIRED[role].name);
  function renderTextParts() {
    const host = $('#dzParts');
    if (!host) return;
    host.innerHTML = '';
    const tp = settings.textParts = settings.textParts || { patreon: {}, other: {} };
    const box = (dest, key) => {
      const c = el('input', { type: 'checkbox', checked: partOn(key, dest), title: dest === 'patreon' ? 'In the Patreon text' : 'In the other sites\' text' });
      c.addEventListener('change', () => { tp[dest] = tp[dest] || {}; if (c.checked) delete tp[dest][key]; else tp[dest][key] = false; dzSave(); refreshAll(); });
      return el('td', { class: 'c' }, c);
    };
    host.appendChild(el('table', { class: 'dz-parts' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Part'), el('th', { class: 'c' }, 'Patreon'), el('th', { class: 'c' }, 'Other sites'))),
      el('tbody', {}, ...TEXT_PARTS.map((p) => el('tr', {}, el('td', {}, p.label), box('patreon', p.key), box('other', p.key))))));
  }
  function renderDesign() {
    const host = $('#tab-design');
    if (!host) return;
    renderTextParts();
    const D = settings.design = DZ.normalize(settings.design);
    // the look of the whole post
    $('#dzOn').checked = !!D.on;
    $('#dzAccent').value = D.accent; $('#dzAccentTxt').value = D.accent;
    $('#dzSoft').value = D.soft; $('#dzSoftTxt').value = D.soft;
    $('#dzHeadStyle').value = D.headStyle; $('#dzHeadAlign').value = D.headAlign;
    $('#dzOffNote').classList.toggle('hidden', !!D.on);
    // the blocks you can add
    const pal = $('#dzPalette');
    pal.innerHTML = '';
    for (const b of DZ.BLOCKS) {
      if (b.type === 'thumbnail') continue; // always there, as the first row
      const it = el('div', { class: 'dz-pal', draggable: 'true', title: b.desc + '\n\nDrag it into the rows, or click to add it at the end.' }, el('span', { class: 'dz-ic' }, b.icon), b.name);
      it.addEventListener('dragstart', (e) => { dzDrag = { type: b.type }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', b.type); });
      it.addEventListener('dragend', () => { dzDrag = null; dzMarkDrop(-1); });
      it.addEventListener('click', () => { const nb = DZ.newBlock(b.type); D.blocks.push(nb); dzOpen = nb.id; dzSave(); renderDesign(); });
      pal.appendChild(it);
    }
    // your own blocks
    const mine = $('#dzMine');
    if (mine) {
      mine.innerHTML = '';
      for (const cb of myBlocks()) {
        const type = 'custom:' + cb.id;
        const it = el('div', { class: 'dz-pal mine', draggable: 'true', title: (cb.desc || 'One of your own blocks') + (cb.author ? `\nBy ${cb.author}` : '') + '\n\nDrag it into the rows, or click to add it at the end.' },
          el('span', { class: 'dz-ic' }, cb.icon), cb.name,
          el('button', { class: 'link small', title: 'Change this block (its template, settings and pictures)', onclick: (e) => { e.stopPropagation(); openBlockMaker(cb); } }, '✎'));
        it.addEventListener('dragstart', (e) => { dzDrag = { type }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', type); });
        it.addEventListener('dragend', () => { dzDrag = null; dzMarkDrop(-1); });
        it.addEventListener('click', () => { const nb = DZ.newBlock(type); D.blocks.push(nb); dzOpen = nb.id; dzSave(); renderDesign(); });
        mine.appendChild(it);
      }
      if (!myBlocks().length) mine.appendChild(el('span', { class: 'muted small' }, 'None yet. Make one, or add one someone shared.'));
    }
    // the rows
    const list = $('#dzRows');
    list.innerHTML = '';
    if (!D.blocks.length) list.appendChild(el('p', { class: 'muted small' }, 'No rows yet: drag blocks in from the list above.'));
    D.blocks.forEach((blk, i) => {
      const def = DZ.blockDef(blk.type);
      const on = el('input', { type: 'checkbox', checked: blk.on, title: 'Ticked: in the post' });
      on.addEventListener('click', (e) => e.stopPropagation());
      on.addEventListener('change', () => { blk.on = on.checked; row.classList.toggle('off', !blk.on); dzSave(); renderDesignPreview(); });
      const btn = (t, title, fn) => el('button', { class: 'btn ghost small', title, onclick: (e) => { e.stopPropagation(); fn(); } }, t);
      const pinned = blk.type === 'thumbnail'; // always the first row: EroScripts' thumbnail is the post's first picture
      // a required part: it can't be taken out or switched off while it's the only row giving it
      const role = DZ.roleOf(blk);
      const sole = role && !DZ.providers(D.blocks, role, blk).length;
      const soleWhy = role ? `${DZ.REQUIRED[role].name} is required in every post. To take this row out, first add a block of your own that replaces it (Make a block › Replaces).` : '';
      if (sole && blk.on) { on.disabled = true; on.title = soleWhy; }
      const head = el('div', { class: 'dz-head' },
        pinned ? el('span', { class: 'dz-grip', title: 'Always the first row: EroScripts uses the post\'s first picture as the thumbnail' }, '📌') : el('span', { class: 'dz-grip', title: 'Drag to move' }, '⠿'),
        on, el('span', { class: 'dz-ic' }, def.icon), el('b', {}, def.name),
        role ? el('span', { class: 'dz-req', title: soleWhy }, REQUIRED_TAG(blk, role)) : null, el('span', { class: 'dz-sum muted small' }, pinned ? ['always first', dzSummary(blk)].filter(Boolean).join(' · ') : dzSummary(blk)),
        pinned ? el('span', { class: 'dz-btns' }) : el('span', { class: 'dz-btns' },
          btn('▲', 'Move up', () => { if (i > 1) { D.blocks.splice(i - 1, 0, D.blocks.splice(i, 1)[0]); dzSave(); renderDesign(); } }),
          btn('▼', 'Move down', () => { if (i < D.blocks.length - 1) { D.blocks.splice(i + 1, 0, D.blocks.splice(i, 1)[0]); dzSave(); renderDesign(); } }),
          btn('⧉', 'Duplicate', () => { const c = DZ.newBlock(blk.type, JSON.parse(JSON.stringify(blk.cfg))); D.blocks.splice(i + 1, 0, c); dzOpen = c.id; dzSave(); renderDesign(); }),
          sole ? el('button', { class: 'btn ghost small', disabled: true, title: soleWhy }, '🔒') : btn('✕', 'Remove', () => { D.blocks.splice(i, 1); dzSave(); renderDesign(); })));
      const row = el('div', { class: 'dz-row' + (blk.on ? '' : ' off') + (dzOpen === blk.id ? ' open' : '') + (pinned ? ' pinned' : ''), draggable: pinned ? 'false' : 'true', 'data-id': blk.id }, head);
      if (dzOpen === blk.id) row.appendChild(el('div', { class: 'dz-body' }, el('p', { class: 'hint' }, def.desc), dzFields(blk)));
      head.addEventListener('click', () => { dzOpen = dzOpen === blk.id ? null : blk.id; renderDesign(); });
      row.addEventListener('dragstart', (e) => {
        if (pinned || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); return; }
        dzDrag = { id: blk.id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', blk.id); row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => { dzDrag = null; row.classList.remove('dragging'); dzMarkDrop(-1); });
      list.appendChild(row);
    });
    renderDesignPreview();
  }
  function bindDesign() {
    const list = $('#dzRows');
    if (!list) return;
    list.addEventListener('dragover', (e) => { if (!dzDrag) return; e.preventDefault(); dzMarkDrop(dzDropIndex(e)); });
    list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) dzMarkDrop(-1); });
    list.addEventListener('drop', (e) => {
      if (!dzDrag) return;
      e.preventDefault();
      const D = settings.design;
      let at = dzDropIndex(e);
      if (dzDrag.type) { const nb = DZ.newBlock(dzDrag.type); D.blocks.splice(at, 0, nb); dzOpen = nb.id; }
      else {
        const from = D.blocks.findIndex((b) => b.id === dzDrag.id);
        if (from >= 0 && D.blocks[from].type !== 'thumbnail') { const [m] = D.blocks.splice(from, 1); if (from < at) at--; D.blocks.splice(at, 0, m); }
      }
      D.blocks = DZ.pinThumb(D.blocks);
      dzDrag = null; dzSave(); renderDesign();
    });
    const look = () => { dzSave(); renderDesign(); };
    $('#dzOn').addEventListener('change', () => { settings.design.on = $('#dzOn').checked; look(); refreshAll(); });
    for (const [pick, txt, key] of [['#dzAccent', '#dzAccentTxt', 'accent'], ['#dzSoft', '#dzSoftTxt', 'soft']]) {
      $(pick).addEventListener('input', () => { settings.design[key] = $(pick).value; $(txt).value = $(pick).value; dzSave(); renderDesignPreview(); });
      $(txt).addEventListener('change', () => { const v = $(txt).value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { settings.design[key] = v; look(); } });
    }
    $('#dzHeadStyle').addEventListener('change', () => { settings.design.headStyle = $('#dzHeadStyle').value; look(); });
    $('#dzHeadAlign').addEventListener('change', () => { settings.design.headAlign = $('#dzHeadAlign').value; look(); });
    $('#dzExample').addEventListener('change', () => { dzSample = $('#dzExample').value === 'sample'; renderDesignPreview(); });
    $('#dzMode').addEventListener('change', () => { dzMode = $('#dzMode').value; renderDesignPreview(); });
    $('#dzReset').addEventListener('click', async () => {
      if (!(await confirmBox('Start the design over?', 'Every row goes back to the starting design. Your pictures stay in the picture list.'))) return;
      const imgs = settings.design.images;
      settings.design = { ...DZ.defaultDesign(), images: imgs };
      dzOpen = null; look(); refreshAll();
    });
    $('#dzExport').addEventListener('click', () => {
      const d = JSON.parse(JSON.stringify(settings.design));
      api.copy(JSON.stringify({ paidscriptsPostsDesign: 1, ...d }, null, 1));
      U.toast('Design copied. Paste it in a text file to keep it, or send it to a friend (they use Import). Pictures only come along on this PC.', 'ok', 7000);
    });
    $('#dzImport').addEventListener('click', () => {
      const box = $('#modalBox');
      box.innerHTML = '';
      const ta = el('textarea', { rows: 12, class: 'mono', style: { width: '100%' }, placeholder: 'Paste a design here (from Export)' });
      const go = el('button', { class: 'btn primary' }, 'Use this design');
      box.appendChild(el('h2', {}, 'Import a design'));
      box.appendChild(ta);
      box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => $('#modal').classList.add('hidden') }, 'Cancel'), go));
      $('#modal').classList.remove('hidden');
      go.addEventListener('click', () => {
        let d;
        try { d = JSON.parse(ta.value); } catch { U.toast('That isn\'t a design (paste what Export copied)', 'warn'); return; }
        if (!d || !Array.isArray(d.blocks)) { U.toast('That isn\'t a design (paste what Export copied)', 'warn'); return; }
        delete d.paidscriptsPostsDesign;
        settings.design = DZ.normalize({ ...d, images: { ...(settings.design.images || {}), ...(d.images || {}) } });
        $('#modal').classList.add('hidden');
        dzOpen = null; look(); refreshAll();
      });
    });
    $('#dzCopyRaw').addEventListener('click', () => { api.copy($('#dzRaw').value); U.toast('Post text copied', 'ok'); });
  }
  // a stand-in picture for the example post
  const dzPic = (label, w, h, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${c}"/><text x="${w / 2}" y="${h / 2}" fill="#ffffff" font-family="Arial" font-size="${Math.round(h / 7)}" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`);
  function dzSampleCtx(paid) {
    const pv = (n, c) => ({ name: 'preview ' + n, src: dzPic('Preview ' + n, 400, 300, c), w: 400, h: 300 });
    const rec = [1, 2, 3].map((n) => `[![Earlier post ${n}|200x140](${dzPic('Earlier post ' + n, 200, 140, '#3d4a5c')})](#)`).join('\n');
    const C = settings.commissions || {};
    return {
      title: 'Your post title', paid, thumb: { name: 'thumbnail', src: dzPic('Thumbnail', 200, 140, '#455a64'), w: 200, h: 140 },
      previews: [pv(1, '#5c6bc0'), pv(2, '#26a69a'), pv(3, '#ef6c00'), pv(4, '#8e24aa')], previewGrid: true,
      hasVideoInfo: true, videoTitle: 'Example video', artists: 'Artist name', originalArtistUrl: '#', characters: 'Character', series: 'Series', activities: 'Riding', release: '2026-11-25',
      notes: 'Your notes from the Builder show here.', devices: 'SR6, The Handy', multiAxis: true, axes: 'Stroke · Twist · Roll',
      creator: settings.creator || 'YourName', tool: settings.tool || '',
      speedRows: [{ files: [{ axisLabel: 'Stroke', duration: '3:12', actions: 812, avgSpeed: '210', maxSpeed: '480', graph: { name: 'speed', src: dzPic('Speed graph', 690, 72, '#263238'), w: 690, h: 72 } }] }],
      sourceUrl: '#', sourceSite: 'Example site', sourceId: '12345', sourceThumb: { src: dzPic('Where to watch', 480, 270, '#37474f'), w: 480, h: 270 },
      downloadHeading: 'Download Funscript', downloadMd: '[center]**[⬇ Your script.funscript](#)**[/center]',
      paidGetMd: '**[Get it on Paidscripts.fun](#)** · **[Get it on Patreon](#)**', tierName: 'Gold', price: '$10/mo',
      patreonPostUrl: '#', patreonTitleMd: 'Your post title',
      // (the sample's paid post shows the Locked script row, so you can see it)
      locked: paid, lockedDays: lockDays(), funlockIcon: { src: mediaSrc(FUNLOCK_ICON), w: 28, h: 34 }, lockedMd: paid ? lockedMdText() : '',
      postLinks: [{ site: 'Paidscripts.fun', url: '#' }, { site: 'Patreon', url: '#' }],
      esRecs: [], recentPosts: [1, 2, 3], recentPostsMd: `[grid]\n${rec}\n[/grid]`,
      badgeRecsMd: '', badgesMd: '',
      commissionsUrl: C.url || 'https://example.com/commissions', commissionsHost: (C.url || 'https://example.com/commissions').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
      patreonHomeUrl: settings.patreonHomeUrl || 'https://www.patreon.com/'
    };
  }
  function renderDesignPreview() {
    const frame = $('#dzPreview');
    if (!frame || !$('#tab-design').classList.contains('active')) return;
    const D = settings.design;
    const loaded = !!(S.files && S.files.video) && !S.collection;
    $('#dzExample').querySelector('option[value="post"]').disabled = !loaded;
    if (!loaded) { dzSample = true; $('#dzExample').value = 'sample'; }
    $('#dzMode').classList.toggle('hidden', !dzSample); // the open post is free or paid as set in the Builder
    const tpl = designTemplate() || settings.esTemplate;
    let ctx, titles, tags;
    if (dzSample) { ctx = { ...dzSampleCtx(dzMode === 'paid'), ...dzImgCtx(), blk: DZ.customCtx(settings.design, dzImages(), true) }; titles = { es: ctx.title }; tags = ['example', 'tags']; }
    else { const b = buildPosts(); ctx = b.ctx; titles = b.titles; tags = b.tagInfo.final; }
    const md = themeRecolor(AIR.tidyMarkdown(AIR.renderTemplate(tpl, ctx)));
    const html = MD.render(md, resolveSrc);
    const who = settings.creator || 'You';
    frame.innerHTML = `
      <div class="es-meta"><h1 class="es-title">${esc(titles.es || 'Untitled')}</h1>
        <div class="es-tags">${tags.map((t) => `<span class="es-tag">${esc(t)}</span>`).join('')}</div></div>
      <div class="es-post"><div class="es-avatar">${esc(who.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'YOU')}</div><div><div class="es-user">${esc(who)}</div><div class="es-body">${html}</div></div></div>`;
    $('#dzRaw').value = md;
    $('#dzOffNote').classList.toggle('hidden', !!(D && D.on));
  }
  const dzImgCtx = () => ({});

  // ---- Profile updates: a short news post on your Paidscripts.fun profile, plus the same news on
  // Patreon and any other sites, in one go (the update gets every link at the end) ----
  const UPD_MAX_TITLE = 120, UPD_MAX_BODY = 4000;
  function updateDraft() {
    const d = settings.updateDraft = settings.updateDraft && typeof settings.updateDraft === 'object' ? settings.updateDraft : {};
    if (!d.audience) d.audience = 'public';
    return d;
  }
  // the update as Patreon (and the other sites) get it: the text, then where to read it on Paidscripts.fun
  function updateText(d, psUrl, selfId) {
    const links = [];
    if (selfId !== 'paidscripts' && /^https:\/\//i.test(psUrl || '')) links.push(`[Paidscripts.fun](${psUrl})`);
    for (const [id, l] of Object.entries(d.links || {})) if (id !== selfId && /^https:\/\//i.test(l.url || '')) links.push(`[${mdEsc(l.site)}](${l.url})`);
    const md = String(d.body || '').trim() + (links.length ? `\n\n**Also on:** ${links.join(' · ')}` : '');
    return { md, html: MD.toPatreonHtml(md, (s) => s), plain: md.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)') };
  }
  async function openNewUpdate() {
    const d = updateDraft();
    const box = $('#modalBox');
    box.innerHTML = '';
    box.classList.remove('pt-wide');
    const close = () => { $('#modal').classList.add('hidden'); patreonNavSink = null; siteNavSink = null; };
    const save = () => persistSettings().catch(() => {});
    const title = el('input', { value: d.title || '', maxlength: UPD_MAX_TITLE, placeholder: 'e.g. New multi-axis scripts this weekend', style: { width: '100%' } });
    const body = el('textarea', { rows: 9, maxlength: UPD_MAX_BODY, placeholder: 'What your followers should know. **bold**, *italic*, [a link](https://…) and "- " lists work.', style: { width: '100%' } }, d.body || '');
    const count = el('span', { class: 'muted small' });
    const ready = psReady();
    const psChk = el('input', { type: 'checkbox', checked: ready && d.ps !== false, disabled: !ready });
    const ptChk = el('input', { type: 'checkbox', checked: d.pt !== false });
    const aud = el('select', {}, el('option', { value: 'public' }, 'Public (everyone)'), el('option', { value: 'members' }, 'Members only'));
    aud.value = d.audience;
    const others = otherSitesList().map((o) => ({ o, chk: el('input', { type: 'checkbox', checked: (d.others || []).includes(o.id) }) }));
    // tie it to a script post: this post (when it's on Paidscripts.fun) or none
    const about = el('select', {}, el('option', { value: '' }, 'No script post'),
      S.post.psId ? el('option', { value: S.post.psId }, 'This post: ' + (buildLive().titles.pt || 'the current post').slice(0, 70)) : null);
    about.value = S.post.psId && d.scriptId === S.post.psId ? S.post.psId : '';
    const sync = () => {
      d.title = title.value; d.body = body.value; d.ps = psChk.checked; d.pt = ptChk.checked; d.audience = aud.value;
      d.others = others.filter((x) => x.chk.checked).map((x) => x.o.id); d.scriptId = about.value;
      count.textContent = `${body.value.length} / ${UPD_MAX_BODY}`;
      go.disabled = !title.value.trim() || !body.value.trim() || !(psChk.checked || ptChk.checked || d.others.length);
    };
    const go = el('button', { class: 'btn primary' }, 'Post the update');
    box.appendChild(el('h2', {}, 'Post an update'));
    box.appendChild(el('p', { class: 'hint' }, 'A short note for your followers: it shows on your Paidscripts.fun profile under Updates, and the same text goes on Patreon (and any other sites you tick), with links to each other.'));
    box.appendChild(el('div', { class: 'col' },
      el('label', {}, 'Title', title),
      el('label', {}, 'Text ', count, body),
      el('label', {}, 'About a script post ', el('span', { class: 'muted small' }, '(optional: the update links to it on the site)'), about),
      el('label', { class: 'inline' }, psChk, el('b', {}, 'Paidscripts.fun profile'), ready ? '' : ': ' + psNotReadyText()),
      el('label', { class: 'inline' }, ptChk, el('b', {}, 'Patreon post'), ': you publish it, the app copies each part. Audience ', aud),
      ...others.map((x) => el('label', { class: 'inline' }, x.chk, el('b', {}, x.o.name), ': you publish it, the app copies each part'))));
    const recent = el('div', { class: 'muted small' });
    box.appendChild(recent);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: () => { sync(); save(); close(); } }, 'Close'), go));
    [title, body].forEach((x) => x.addEventListener('input', sync));
    [psChk, ptChk, aud, about, ...others.map((x) => x.chk)].forEach((x) => x.addEventListener('change', () => { sync(); save(); }));
    title.addEventListener('change', save); body.addEventListener('change', save);
    sync();
    $('#modal').classList.remove('hidden');
    setTimeout(() => title.focus(), 50);
    if (ready) api.paidscriptsUpdatesList({ ...psConn(), limit: 5 }).then((r) => {
      if (!r || !r.ok || !r.updates.length) return;
      recent.appendChild(el('div', {}, 'Your last updates: '));
      for (const u of r.updates) recent.appendChild(el('div', {}, `${new Date(u.created_at * 1000).toLocaleDateString()}: `, u.url ? el('a', { href: '#', onclick: (e) => { e.preventDefault(); api.openExternal(u.url); } }, u.title) : u.title));
    }).catch(() => {});
    go.addEventListener('click', () => { sync(); save(); runUpdate(d); });
  }
  async function runUpdate(d) {
    if (appInfo.postingLocked) { U.toast('Posting is locked', 'warn'); return; }
    const box = $('#modalBox');
    box.innerHTML = '';
    box.appendChild(el('h2', {}, 'Posting the update'));
    const logBox = el('div', { class: 'post-log' });
    const host = el('div', {});
    const actions = el('div', { class: 'modal-actions' }, el('span', { class: 'muted small' }, 'Working… keep the app open.'));
    box.appendChild(logBox); box.appendChild(host); box.appendChild(actions);
    const log = (t, cls = '') => { logBox.appendChild(el('div', { class: 'post-log-line ' + cls }, t)); logBox.scrollTop = logBox.scrollHeight; };
    const close = () => { $('#modal').classList.add('hidden'); box.classList.remove('pt-wide'); patreonNavSink = null; siteNavSink = null; };
    const finish = (t, cls) => { log(t, cls); host.innerHTML = ''; actions.innerHTML = ''; actions.appendChild(el('button', { class: 'btn primary', onclick: close }, 'Close')); };
    const run = { id: '', url: '' };
    d.links = {};
    const conn = psConn();
    if (d.ps && psReady()) {
      log('Putting the update on your Paidscripts.fun profile');
      const r = await api.paidscriptsUpdateCreate({ ...conn, title: d.title, body: d.body, scriptId: d.scriptId || '', links: [], published: true });
      if (!r.ok) {
        log('Paidscripts.fun: ' + r.error, 'bad');
        actions.innerHTML = '';
        actions.appendChild(el('button', { class: 'btn ghost', onclick: close }, 'Stop'));
        actions.appendChild(el('button', { class: 'btn', onclick: () => runUpdate(d) }, 'Try again'));
        if (d.pt || (d.others || []).length) actions.appendChild(el('button', { class: 'btn primary', onclick: () => { d.ps = false; runUpdate(d); } }, 'Post the rest without it'));
        return;
      }
      run.id = r.id; run.url = r.url;
      log('Update is on your profile: ' + r.url, 'ok');
    }
    const sites = otherSitesList().filter((o) => (d.others || []).includes(o.id));
    const steps = [];
    if (d.pt) steps.push({ id: 'patreon', name: 'Patreon', open: () => api.patreonOpen(settings.patreonNewPostUrl || 'https://www.patreon.com/posts/new'), clean: ptPostUrl, kind: 'rich' });
    for (const o of sites) steps.push({ id: o.id, name: o.name, open: () => api.siteOpen(o), clean: sitePostLink, kind: o.text || 'rich' });
    const next = async (i) => {
      if (i < steps.length) return updateSiteStep(steps[i], d, run, log, host, actions, () => next(i + 1));
      patreonNavSink = null; siteNavSink = null;
      const links = Object.values(d.links || {}).filter((l) => /^https:\/\//i.test(l.url || ''));
      if (run.id && links.length) {
        const r = await api.paidscriptsUpdateEdit({ ...conn, id: run.id, links });
        log(r.ok ? 'Profile update now links to ' + links.map((l) => l.site).join(', ') + '.' : 'Could not add the links to the profile update: ' + r.error, r.ok ? 'ok' : 'bad');
      }
      settings.updatesPosted = [{ at: Date.now(), title: d.title, id: run.id, url: run.url, links }, ...(settings.updatesPosted || [])].slice(0, 30);
      settings.updateDraft = { audience: d.audience, ps: d.ps, pt: d.pt, others: d.others };
      await persistSettings().catch(() => {});
      finish('Done.', 'ok');
    };
    return next(0);
  }
  function updateSiteStep(site, d, run, log, host, actions, next) {
    const t = updateText(d, run.url, site.id);
    const urlIn = el('input', { placeholder: `${site.name} post link, e.g. https://…`, style: { width: '100%' } });
    const copied = (what) => U.toast(what + ' copied', 'ok');
    const todo = (bt) => { bt.classList.add('needs'); bt.addEventListener('click', () => { bt.classList.remove('needs'); bt.classList.add('pt-clicked'); }); return bt; };
    const step = (text, ...btns) => el('li', {}, el('span', {}, text), ...btns.filter(Boolean).map((x) => el('span', { class: 'pt-guide-btn' }, x)));
    const copyText = () => {
      if (site.kind === 'plain') api.copy(t.plain); else if (site.kind === 'bbcode') api.copy(t.md); else api.copy(t.plain, t.html);
      copied('Text');
    };
    host.innerHTML = '';
    host.appendChild(el('div', { class: 'pt-guide' },
      el('h3', {}, `${site.name} (you publish it)`),
      el('ol', {},
        step('Open the editor. If it doesn\'t open on a new post, go to the page where you make one.', todo(el('button', { class: 'btn', onclick: async () => { const r = await site.open(); if (r && r.ok === false) U.toast(r.error, 'err', 7000); } }, `Open ${site.name}`))),
        step('Title:', todo(el('button', { class: 'btn ghost', onclick: () => { api.copy(d.title.trim()); copied('Title'); } }, 'Copy title'))),
        step('Text: paste it into the post.', todo(el('button', { class: 'btn ghost', onclick: copyText }, 'Copy text'))),
        site.id === 'patreon' ? step(d.audience === 'members' ? 'Audience: your paid members.' : 'Audience: Free access (public), so followers and everyone can see it.') : null,
        step('Publish. The post\'s link shows up below by itself (or paste it).')),
      urlIn));
    const sink = (info) => { const found = info && info.url ? site.clean(info.url) : ''; if (found && found !== urlIn.value) urlIn.value = found; };
    if (site.id === 'patreon') patreonNavSink = sink;
    else siteNavSink = (info) => { if (info && info.site === site.id) sink(info); };
    actions.innerHTML = '';
    actions.appendChild(el('button', { class: 'btn ghost', onclick: () => { log(`${site.name} skipped.`, 'warn'); next(); } }, `Skip ${site.name}`));
    const done = el('button', { class: 'btn primary' }, 'Next');
    actions.appendChild(done);
    done.addEventListener('click', () => {
      const url = site.clean(urlIn.value.trim()) || (site.id !== 'patreon' && /^https:\/\//i.test(urlIn.value.trim()) ? urlIn.value.trim() : '');
      if (!url) { U.toast(`Paste the ${site.name} post's link (it starts with https://), or Skip`, 'warn', 6000); return; }
      done.disabled = true;
      d.links = { ...(d.links || {}), [site.id]: { site: site.name, url } };
      log(`${site.name} post: ${url}`, 'ok');
      next();
    });
  }
  // Settings › Paidscripts.fun (Test connection) and Settings › Other sites (the list)
  function renderOtherSites() {
    const host = $('#otherSitesList');
    if (!host) return;
    host.innerHTML = '';
    const list = settings.otherSites = Array.isArray(settings.otherSites) ? settings.otherSites : [];
    const save = () => persistSettings().then(() => renderPostLinks());
    if (!list.length) host.appendChild(el('p', { class: 'muted small' }, 'No other sites yet. Add one below.'));
    list.forEach((o, i) => {
      const inp = (key, ph, w) => { const x = el('input', { value: o[key] || '', placeholder: ph, style: { width: w } }); x.addEventListener('change', () => { o[key] = x.value.trim(); save(); }); return x; };
      const sel = (key, opts) => { const x = el('select', {}, ...opts.map(([v, t]) => el('option', { value: v }, t))); x.value = o[key] || opts[0][0]; x.addEventListener('change', () => { o[key] = x.value; save(); }); return x; };
      const on = el('input', { type: 'checkbox', checked: o.on !== false, title: 'Ticked: offered when you post' });
      on.addEventListener('change', () => { o.on = on.checked; save(); });
      host.appendChild(el('div', { class: 'row other-site' },
        on, inp('name', 'Name', '120px'), inp('newPostUrl', 'New post address (https://…)', '320px'),
        sel('text', [['rich', 'Text: formatted'], ['plain', 'Text: plain'], ['bbcode', 'Text: EroScripts style']]),
        sel('tags', [['enter', 'Tags: one by one'], ['comma', 'Tags: one line, commas'], ['none', 'No tags']]),
        el('button', { class: 'btn ghost small', title: 'Open it now (to log in the first time)', onclick: async () => { const r = await api.siteOpen(o); if (r && r.ok === false) U.toast(r.error, 'err', 7000); } }, 'Open'),
        el('button', { class: 'btn ghost small', onclick: () => { list.splice(i, 1); save(); renderOtherSites(); } }, 'Remove')));
    });
    const pick = el('select', {}, ...AIR.OTHER_SITE_PRESETS.map((p) => el('option', { value: p.id }, p.name)));
    host.appendChild(el('div', { class: 'row' }, pick, el('button', { class: 'btn ghost small', onclick: () => {
      const p = AIR.OTHER_SITE_PRESETS.find((x) => x.id === pick.value);
      let id = p.id, n = 2;
      while (list.some((x) => x.id === id)) id = p.id + '-' + n++;
      list.push({ ...p, id, on: true });
      save(); renderOtherSites();
    } }, 'Add site')));
  }
  function bindPostToolSettings() {
    const nu = $('#btnNewUpdate');
    if (nu) nu.addEventListener('click', openNewUpdate);
    const b = $('#btnPsCheck');
    if (b) b.addEventListener('click', async () => {
      $('#psStatus').textContent = 'Checking…';
      const r = await api.paidscriptsCheck({ url: $('[data-set="paidscripts.url"]').value.trim(), key: $('[data-set="paidscripts.key"]').value.trim() });
      $('#psStatus').textContent = r.ok ? `Connected to ${r.site}${r.mock ? ' (test mode)' : ''} as ${r.name}` : 'Not connected: ' + r.error;
      if (settings.paidscripts) { settings.paidscripts.checkedOk = !!r.ok; persistSettings().catch(() => {}); renderStart(); }
      if (r.ok) { const got = await refreshTagRules(); $('#psStatus').textContent += got ? ' · tag rules read' : ' · the site sent no tag rules yet (the starting list is used)'; }
    });
  }

  // Patreon audience, as badges: everyone (public) and each tier in order; the ones to pick in Patreon's
  // audience are lit (a paid post: its tier and every tier above it; a free post: public)
  const TIER_COLORS = ['#7FD8BE', '#A7E6FF', '#3ABEF9', '#3572EF', '#8E6CD8', '#E0457B', '#F2994A', '#F2C94C'];
  function ptAudienceBadges() {
    const paid = S.post.mode === 'paid';
    const tiers = tierList();
    const paidTiers = tiers.filter((t) => !t.free);
    const sel = paid ? (currentTier() && !currentTier().free ? currentTier() : paidTiers.find((t) => t.name === S.post.tierName) || null) : null;
    const from = sel ? paidTiers.indexOf(sel) : -1;
    const lit = (t) => paid && !t.free && from >= 0 && paidTiers.indexOf(t) >= from;
    const badge = (on, text, sub, color, extra) => {
      const b = el('span', { class: 'pt-tier' + (on ? ' on' : '') + (extra || ''), title: `${text}${sub ? ' (' + sub + ')' : ''}${on ? ': pick this in Patreon\'s audience' : ''}` },
        el('span', { class: 'pt-tier-mark' }, on ? '✓' : ''), el('b', {}, text));
      b.style.setProperty('--tc', color);
      const [r, g, bl] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
      b.style.setProperty('--tt', 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.5 ? '#0b1220' : '#ffffff'); // readable on its color
      return b;
    };
    const row = el('div', { class: 'pt-tiers' },
      badge(!paid, 'Public', 'everyone', '#3CCF91'),
      ...tiers.map((t, i) => badge(lit(t), t.name, t.price || '', TIER_COLORS[i % TIER_COLORS.length], t === sel ? ' start' : '')));
    const note = el('div', { class: 'muted small' }, paid
      ? (sel ? `Pick Paid access and tick the lit tiers (${sel.name} and up).` : 'Pick the post\'s tier in step 2 to see which tiers to tick.')
      : 'Pick Free access (public): no tiers to tick.');
    return el('div', { class: 'pt-tiers-wrap' }, row, note);
  }
  function patreonStep(log, host, actions, finish) {
    const b = buildLive();
    const paid = S.post.mode === 'paid';
    // a paid post never goes out without its download page link (and never with the raw MEGA link)
    if (b.ptHtml.includes(PENDING.ps)) return finish('The Paidscripts.fun post wasn\'t made, so the Patreon text has no download link yet. Check Settings › Paidscripts.fun › Test connection, then post again with Paidscripts.fun and Patreon ticked.', 'bad');
    if (b.ptHtml.includes(PENDING.gate)) return finish('The download page wasn\'t made, so the Patreon text has no download link yet. Check Settings › MegaNavy › Test connection, then post again with only Patreon ticked.', 'bad');
    const img = S.patreon.mediaType !== 'none' && S.media.patreonImage ? S.media.patreonImage.path : null;
    $('#modalBox').classList.add('pt-wide'); // room for the tier badges in one row
    const urlIn = el('input', { placeholder: 'Patreon post link (Share › Copy link), e.g. https://www.patreon.com/posts/…', style: { width: '100%' } });
    urlIn.addEventListener('change', () => { const c = ptPostUrl(urlIn.value); if (c) urlIn.value = c; });
    const copied = (what) => U.toast(what + ' copied', 'ok');
    const step = (n, text, ...btns) => el('li', {}, el('span', {}, text), ...btns.filter(Boolean).map((x) => el('span', { class: 'pt-guide-btn' }, x)));
    // the step buttons flash until they're clicked, so none gets missed (the picture especially); clicked ones get a check
    const todo = (bt) => {
      bt.classList.add('needs');
      bt.addEventListener('click', () => { bt.classList.remove('needs'); bt.classList.add('pt-clicked'); });
      return bt;
    };
    host.appendChild(el('div', { class: 'pt-guide' },
      el('h3', {}, 'Patreon post (you publish it)'),
      el('p', { class: 'muted small' }, 'Patreon has no way for apps to make posts, so the app opens Patreon\'s editor with your Patreon login and copies each part for you to paste.'),
      el('ol', {},
        step(1, 'Open the editor. If it doesn\'t open on a new post, click Create, then Post.', todo(el('button', { class: 'btn', onclick: async () => { const r = await api.patreonOpen(settings.patreonNewPostUrl || 'https://www.patreon.com/posts/new'); if (r && r.ok === false) U.toast(r.error, 'err', 6000); } }, 'Open Patreon editor'))),
        step(2, 'Title:', todo(el('button', { class: 'btn ghost', onclick: () => { api.copy(b.titles.pt); copied('Title'); } }, 'Copy title'))),
        step(3, 'Text: paste into the post body.', todo(el('button', { class: 'btn ghost', onclick: () => { api.copy(b.ptPlain, b.ptHtml); copied('Text'); } }, 'Copy text'))),
        img ? step(4, 'Picture: drag it into the post (an animated GIF has to be dragged, not pasted).', todo(el('button', { class: 'btn ghost', onclick: () => api.showItem(img) }, 'Show picture'))) : null,
        step(5, paid ? `Audience: Paid access, ${S.post.tierName || 'the tier'} and up.` : 'Audience: Free access (public), so followers and everyone can see it.', ptAudienceBadges()),
        !b.ptTags.length ? null : step(6, 'Tags (More settings): click in Patreon\'s tag box, then', el('button', { class: 'btn ghost', onclick: async () => { const r = await api.patreonTypeTags(b.ptTags); if (!r || !r.ok) U.toast((r && r.error) || 'Could not type the tags', 'err', 6000); } }, 'Type the tags into Patreon'),
          el('div', { class: 'pt-tag-chips' }, el('span', { class: 'muted small' }, 'or copy one at a time: '), ...b.ptTags.map((t) => el('button', { class: 'chip-btn', onclick: () => { api.copy(t); copied(`"${t}"`); } }, t)))),
        step(7, 'Publish. The new post\'s link shows up below by itself (or paste it).')),
      urlIn));
    patreonNavSink = (info) => {
      const found = info && info.url ? ptPostUrl(info.url) : '';
      if (found && found !== urlIn.value) { urlIn.value = found; log('Patreon post link found: ' + found, 'ok'); }
    };
    actions.innerHTML = '';
    const done = el('button', { class: 'btn primary' }, (postPlan.others || []).length ? 'Next' : S.post.esPost ? 'Finish: add the links to the topic' : 'Finish');
    actions.appendChild(el('button', { class: 'btn ghost', onclick: () => { patreonNavSink = null; log('Patreon skipped. You can post it later from here with only Patreon ticked.', 'warn'); afterPatreon(log, host, actions, finish); } }, 'Skip Patreon'));
    actions.appendChild(done);
    done.addEventListener('click', async () => {
      const url = ptPostUrl(urlIn.value);
      if (!url) { U.toast('That isn\'t a Patreon post link. Paste the link from the post\'s Share › Copy link (…patreon.com/…/posts/…)', 'warn', 6000); return; }
      urlIn.value = url;
      done.disabled = true;
      patreonNavSink = null;
      S.post.patreonPostUrl = url;
      $('#patreonPostUrl').value = url;
      renderPostLinks();
      // Paidscripts Posts: the other sites next, then every link (Patreon's too) goes in the topic and on Paidscripts.fun
      await afterPatreon(log, host, actions, finish);
      await checkPatreonAudience(log, actions);
    });
  }

  // Mega: <root>/<topic title>/ with the funscripts. Paid posts always; free
  // ones too when "back up free scripts" is on.
  // ---- library picture (rotates between posts, fixed once a topic is posted) ----
  // kind: 'thumb' (16:9, paid topics) or 'icon' (square, free topics). Your own pictures are used as they are.
  function libraryChoices(kind) {
    const L = settings.library || {};
    const icon = kind === 'icon';
    const builtIn = (AIR.LIBRARY_PICS || []).map((p) => ({ id: p.id, label: p.name, path: U.join(appInfo.assetsDir, 'library', p.id + (icon ? '-icon' : '') + '.jpg'),
      name: `library-${p.id}${icon ? '-icon' : ''}.jpg`, w: icon ? 512 : 1280, h: icon ? 512 : 720 }));
    const own = (L.own || []).map((o) => ({ id: o.path, label: U.basename(o.path), path: o.path, own: true, w: o.w || 1280, h: o.h || 720,
      name: `library-${U.slug(U.stripExt(U.basename(o.path))) || 'own'}.${U.ext(o.path) || 'png'}` }));
    return [...builtIn, ...own];
  }
  // free topics rotate through the square icons, paid topics through the large pictures (each on its own turn)
  const libraryKind = () => (S.post.libraryPic ? S.post.libraryKind || 'thumb' : S.post.mode === 'paid' ? 'thumb' : 'icon');
  const libraryTurnKey = (kind) => (kind === 'icon' ? 'nextFree' : 'next');
  function nextLibraryPic(use, kind) {
    const L = settings.library || {};
    return L.rotate === 'random' ? use[Math.floor(Math.random() * use.length)] : use[(L[libraryTurnKey(kind)] || 0) % use.length];
  }
  // commit = this topic is being posted now: keep its picture and move the rotation on
  function libraryPic(commit) {
    const L = settings.library || {};
    if (!L.on || !L.url) return null;
    const kind = libraryKind();
    const all = libraryChoices(kind);
    let pick = S.post.libraryPic ? all.find((c) => c.id === S.post.libraryPic) : null;
    // a topic posted before the library section existed stays as it was (edits add nothing)
    if (!pick && (S.post.esTopicUrl || '').trim() && !commit) return null;
    if (!pick) {
      const use = all.filter((c) => (L.use || []).includes(c.id));
      if (!use.length) return null;
      const peek = S.post.libraryPeek && S.post.libraryPeek.startsWith(kind + ':') ? S.post.libraryPeek.slice(kind.length + 1) : '';
      pick = use.find((c) => c.id === peek) || nextLibraryPic(use, kind);
      if (commit) {
        S.post.libraryPic = pick.id; S.post.libraryKind = kind; S.post.libraryPeek = '';
        L[libraryTurnKey(kind)] = (use.indexOf(pick) + 1) % use.length;
        persistSettings();
      } else S.post.libraryPeek = kind + ':' + pick.id;
    }
    S.uploads[pick.name] = U.mediaUrl(pick.path);
    return pick;
  }
  // Every post must get its download page, so posting is blocked until
  // MegaNavy is switched on and has its address and API token.
  function meganavyReady() {
    const mn = settings.meganavy || {};
    return !!(mn.on && String(mn.token || '').trim() && /^https?:\/\//.test(String(mn.url || '').trim()));
  }
  function meganavyNotReadyText() {
    const mn = settings.meganavy || {};
    if (!mn.on) return 'the download site is switched off: Settings › MegaNavy › tick "Make an download page for every post", paste the API token, Save, Test connection';
    if (!String(mn.token || '').trim()) return 'the download site has no API token: copy it from the MegaNavy dashboard (Settings › API) into Settings › MegaNavy, Save, Test connection';
    return 'the download site address is missing: Settings › MegaNavy (http://meganavy:8081)';
  }
  // after the Patreon post is published: MegaNavy checks its audience matches the script's tier
  async function checkPatreonAudience(log, actions) {
    const mn = settings.meganavy || {};
    if (!meganavyReady() || !S.post.patreonPostUrl) return;
    log('Checking the Patreon post\'s audience with MegaNavy');
    const r = await api.meganavyPostCheck({ url: mn.url, token: mn.token, patreonUrl: S.post.patreonPostUrl, eroscriptsUrl: S.post.esTopicUrl || '', gateUrl: S.post.gateUrl || '' });
    if (!r.ok && r.error) { log('Couldn\'t check the Patreon post: ' + r.error, 'warn'); return; }
    if (r.status === 'locked' || r.status === 'public-free') { log('Patreon post audience is right: ' + (r.status === 'locked' ? `only ${S.post.tierName || 'the paid tiers'} and up can see it.` : 'public, as a free script should be.'), 'ok'); return; }
    log((r.status === 'public' || r.status === 'cheaper' ? 'WRONG AUDIENCE: ' : '') + r.message, r.status === 'free-locked' ? 'warn' : 'bad');
    if (r.status === 'public' || r.status === 'cheaper') {
      U.toast('The Patreon post is open to the wrong audience. Fix it on Patreon now (Edit post › Audience).', 'err', 12000);
      if (actions) actions.prepend(el('button', { class: 'btn ghost', onclick: () => checkPatreonAudience(log, null) }, 'Check again'),
        el('button', { class: 'btn', onclick: async () => { const x = await api.patreonOpen(S.post.patreonPostUrl.replace(/\/?(\?.*)?$/, '') + '/edit'); if (x && x.ok === false) U.toast(x.error, 'err', 6000); } }, 'Open the post in Patreon\'s editor'));
    }
  }
  // a paid post whose download is its download page (MegaNavy on)
  const paidOnPage = () => S.post.mode === 'paid' && !!(settings.meganavy && settings.meganavy.on);
  // paid scripts handed out from the Pi by MegaNavy (the download site), not from a MEGA folder
  function piHosting() {
    const mn = settings.meganavy || {};
    return S.post.mode === 'paid' && !!mn.on && (mn.host || 'files') !== 'mega';
  }
  // how the download page hands out this post's scripts: free posts use the
  // Pi unless MEGA is chosen and the free MEGA backup really made a folder link
  function meganavyMode() {
    const mn = settings.meganavy || {};
    if (splitOn()) return 'files'; // the paid axes are locked file by file on the Pi; a MEGA folder link would give them all away
    if (S.post.mode === 'paid') return piHosting() ? 'files' : 'mega';
    return mn.host === 'mega' && S.post.megaUrl ? 'mega' : 'files';
  }
  // the MEGA folder a topic title goes in (the same name the posting used)
  function megaFolderFor(title) {
    const m = settings.mega || {};
    const name = String(title || 'Untitled').replace(/\[/g, '(').replace(/\]/g, ')').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    return `${(m.root || '/').replace(/\/+$/, '')}/${name}`;
  }
  function megaPlan(b) {
    const m = settings.mega || {};
    if (!S.files.funscripts.length || (S.post.mode !== 'paid' && !m.backupFree)) return null;
    return { dir: m.cmdDir || '', folder: megaFolderFor(b.titles.es), files: S.files.funscripts.map((f) => f.path), linkFor: S.post.mode === 'paid' ? 'patreon' : 'backup' };
  }

  function lockedMdText() {
    return `![.funlock|28x34](${mediaSrc(FUNLOCK_ICON)}) **Locked script (.funlock)**\n` +
      `[size=2]The download is a locked file. It plays in MultiFunPlayer with the Paidscripts plugin, or in other players through the Paidscripts Helper. Sign in once with your EroScripts account and it works offline for ${lockDays()} days at a time. The speed graphs above show the whole script.[/size]`;
  }
  function uploadList() {
    if (S.collection) return collUploadList();
    const list = [];
    const m = S.media;
    [...postPreviews(), m.thumb, ...(m.speedGraphs || []), S.source.url ? m.sourceThumb : null, timelapseOn() ? m.timelapse : null, ...(variantPicsMd() ? variantPicUploads() : versionFrames())].filter((x) => x && x.path).forEach((x) => list.push({ placeholder: mediaSrc(x.name), path: x.path, size: x.size }));
    list.push({ placeholder: mediaSrc(TIDES_ICON), path: U.join(appInfo.assetsDir, TIDES_ICON) });
    if (postLocked()) list.push({ placeholder: mediaSrc(FUNLOCK_ICON), path: U.join(appInfo.assetsDir, FUNLOCK_ICON) });
    // pictures and GIFs you put in the notes
    for (const n of S.post.noteImages || []) if (n.path && (S.post.notes || '').includes(mediaSrc(n.name))) list.push({ placeholder: mediaSrc(n.name), path: n.path });
    if (settings.commissions && settings.commissions.on) {
      list.push({ placeholder: mediaSrc(AIR_ICON), path: U.join(appInfo.assetsDir, AIR_ICON) });
      const ci = settings.commissions.icon;
      if (ci) list.push({ placeholder: mediaSrc(U.basename(ci)), path: ci });
    }
    // earlier posts' thumbnails that were never uploaded (once uploaded, their upload:// link is reused)
    recommendRecords().all.filter((r) => !r.thumbUpload && r.thumbPath).forEach((r) => list.push({ placeholder: mediaSrc(recentName(r)), path: r.thumbPath, libraryId: r.id }));
    if (S.post.mode === 'free') S.files.funscripts.filter((f) => !fileLocked(f)).forEach((f) => list.push({ placeholder: mediaSrc(f.name), path: freeFile(f.path) }));
    const lib = S.post.libraryPic ? libraryPic(false) : null;
    if (lib) list.push({ placeholder: mediaSrc(lib.name), path: lib.path });
    for (const u of altLogoUploads(altLogoList())) if (!list.some((x) => x.path === u.path)) list.push(u);
    for (const u of dlButtonUploads()) list.push(u); // the download buttons (only the ones in the text go up)
    for (const u of designUploads()) if (!list.some((x) => x.placeholder === u.placeholder)) list.push(u); // your pictures from the Design tab
    return list;
  }

  // ===========================================================================
  // Settings tab
  // ===========================================================================
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const setPath = (obj, path, v) => { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((a, k) => (a[k] = a[k] || {}), obj); o[last] = v; };

  function loadSettingsForm() {
    $$('[data-set]').forEach((inp) => {
      const v = getPath(settings, inp.dataset.set);
      if (inp.dataset.type === 'bool') inp.checked = !!v;
      else if (inp.dataset.type === 'json') inp.value = JSON.stringify(v, null, 2);
      else if (inp.dataset.type === 'list') inp.value = (v || []).join(', ');
      else inp.value = v == null ? '' : v;
    });
    $('#settingsNote').textContent = 'Saved to ' + appInfo.userData;
    renderSiteLogos();
    renderLibraryPics();
    renderOtherSites();
  }
  function bindSettings() {
    $('#btnSaveSettings').addEventListener('click', async () => {
      const next = U.deepClone(settings);
      for (const inp of $$('[data-set]')) {
        let v = inp.value;
        if (inp.dataset.type === 'bool') v = inp.checked;
        else if (inp.dataset.type === 'number') v = Number(v) || 0;
        else if (inp.dataset.type === 'json') {
          try { v = JSON.parse(v); } catch (err) { U.toast('Invalid JSON in ' + inp.dataset.set + ': ' + err.message, 'err', 7000); inp.focus(); return; }
        } else if (inp.dataset.type === 'list') v = v.split(',').map((s) => s.trim()).filter(Boolean);
        setPath(next, inp.dataset.set, v);
      }
      settings = mergeSettings(next);
      await persistSettings();
      api.adguardSet({ on: settings.adGuard.on, hosts: settings.adGuard.hosts });
      fillStaticSelects();
      if (!currentTier() || !!currentTier().free !== (S.post.mode !== 'paid')) applyTier(defaultTierFor(S.post.mode), true);
      else renderTierSelect();
      U.toast('Settings saved', 'ok');
      refreshAll();
    });
    if ($('#btnBadgePagesAll')) $('#btnBadgePagesAll').addEventListener('click', () => sendBadgePages());
    bindPostToolSettings();
    $$('[data-reset]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.reset;
      const inp = $(`[data-set="${k}"]`);
      const v = AIR.DEFAULTS[k];
      inp.value = typeof v === 'string' ? v : JSON.stringify(v, null, 2);
      U.toast('Reset in the form. Click Save settings to keep it.', 'info');
    }));
    $('#btnMegaCheck').addEventListener('click', async () => {
      $('#megaStatus').textContent = 'Checking…';
      const r = await api.megaCheck($('[data-set="mega.cmdDir"]').value.trim());
      $('#megaStatus').textContent = r.ok ? 'Logged in as ' + r.account : 'Not ready: ' + r.error;
    });
    $('#btnLibraryOwn').addEventListener('click', async () => {
      const p = await api.openFiles({ title: 'Pictures for the library section', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }] });
      if (!p.length) return;
      const L = settings.library = settings.library || {};
      L.own = L.own || []; L.use = L.use || [];
      for (const f of p) {
        if (L.own.some((o) => o.path === f)) continue;
        const dim = await new Promise((res) => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res({ w: 1280, h: 720 }); im.src = U.mediaUrl(f); });
        L.own.push({ path: f, ...dim });
        if (!L.use.includes(f)) L.use.push(f);
      }
      await persistSettings(); renderLibraryPics(); refreshAll();
    });
    $('#btnLogosAll').addEventListener('click', async () => {
      const missing = (settings.sites || []).filter((s) => !logoOf(s.id));
      let n = 0;
      for (const s of missing) { $('#logosNote').textContent = `Getting ${s.name}…`; if (await downloadLogo(s.id, true)) n++; renderSiteLogos(); }
      $('#logosNote').textContent = missing.length ? `Got ${n} of ${missing.length}${n < missing.length ? ' (for the rest, use Use my file…)' : ''}` : 'All sites have a logo';
      refreshAll();
    });
    $('#btnMeganavyCheck').addEventListener('click', async () => {
      $('#meganavyStatus').textContent = 'Checking…';
      const r = await api.meganavyCheck({ url: $('[data-set="meganavy.url"]').value.trim(), token: $('[data-set="meganavy.token"]').value.trim() });
      $('#meganavyStatus').textContent = r.ok
        ? (r.tiers && r.tiers.length ? 'Connected. Tiers: ' + r.tiers.map((t) => `${t.title} ($${(t.amount_cents / 100).toFixed(0)})`).join(', ') : 'Connected, but MegaNavy has no tiers yet (sync them in its Settings > Patreon)')
        : 'Not connected: ' + r.error;
    });
    $('#btnPostRoot').addEventListener('click', async () => {
      const d = await api.chooseFolder();
      if (d) { $('[data-set="postFolderRoot"]').value = d; U.toast('Click Save settings to keep it', 'info'); }
    });
    $('#btnCheckFfmpeg').addEventListener('click', async () => {
      const r = await api.encodeCheck($('[data-set="ffmpegPath"]').value.trim());
      $('#ffmpegStatus').textContent = r.ok ? `OK: ${r.version} (${r.bin})` : `Not found: ${r.error || r.bin}`;
    });
  }

  // ===========================================================================
  // Accounts tab
  // ===========================================================================
  // ===========================================================================
  // Accounts tab: every site you're logged into (EroScripts, Patreon, and
  // each source site the moment you log in to it), checkable at any time.
  // ===========================================================================
  let accounts = [];
  async function renderAccounts(check) {
    accounts = await api.accountsList();
    const host = $('#acctGrid');
    host.innerHTML = '';
    for (const a of accounts) {
      const st = el('div', { class: 'status', id: 'acct-st-' + a.id.replace(/[^a-z0-9]/gi, '_') }, a.lastLogin ? 'Last login seen ' + new Date(a.lastLogin).toLocaleString() : 'Not checked yet');
      const name = el('h3', {}, a.name, a.fixed ? null : el('span', { class: 'muted small' }, a.site));
      const card = el('div', { class: 'card acct' }, name,
        el('p', { class: 'muted small' }, a.id === 'eroscripts' ? 'Free → Scripts › Free Scripts (14). Paid → Scripts › Paid Scripts (15).' : a.id === 'patreon' ? 'Your Patreon (for the guided Patreon posts)' : 'Source site (tags and video info)'),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn', onclick: () => api.openLogin(a.partition, a.fixed ? undefined : a.url) }, a.fixed ? 'Open login' : 'Open site'),
          el('button', { class: 'btn ghost', onclick: () => checkAccount(a) }, 'Check'),
          el('button', { class: 'btn ghost', onclick: async () => { if (await confirmBox('Log out of ' + a.name + '?', 'Clears this site\'s saved login in this app. You can log in again any time.', 'Log out', 'Cancel')) { await api.accountLogout(a.id); checkAccount(a); } } }, 'Log out'),
          a.fixed ? null : el('button', { class: 'btn ghost', onclick: async () => { await api.accountRemove(a.id); renderAccounts(); } }, 'Remove')),
        st);
      host.appendChild(card);
      if (check) checkAccount(a);
    }
  }
  async function checkAccount(a) {
    const out = $('#acct-st-' + a.id.replace(/[^a-z0-9]/gi, '_'));
    if (!out) return;
    out.textContent = 'Checking…'; out.className = 'status busy';
    const r = await api.accountStatus(a.id);
    out.textContent = r.loggedIn
      ? 'Logged in' + (r.user ? ' as ' + r.user : '') + (r.detail ? ` (${r.detail})` : '') + (r.keptUntil ? ` · saved until ${r.keptUntil}` : '')
      : 'Not logged in' + (r.error ? ' (' + r.error + ')' : '');
    out.className = 'status ' + (r.loggedIn ? 'ok' : 'err');
  }
  function bindAccounts() {
    $('#btnSourceLogin').addEventListener('click', () => {
      const u = $('#sourceLoginUrl').value.trim();
      if (!/^https?:\/\//i.test(u)) { U.toast('Enter the site address, starting with https://', 'warn'); return; }
      api.openLogin('sources', u);
    });
    $('#btnCheckAll').addEventListener('click', () => accounts.forEach(checkAccount));
    api.onAccounts((kind, data) => {
      if (kind === 'added') U.toast(`Logged in to ${data.site}: added to Accounts`, 'ok', 5000);
      renderAccounts(false);
    });
    $$('.tab').forEach((b) => { if (b.dataset.tab === 'accounts') b.addEventListener('click', () => renderAccounts(true)); });
    renderAccounts(false);
  }

  window.addEventListener('DOMContentLoaded', () => { init().catch((err) => { console.error(err); U.toast('Startup error: ' + err.message, 'err', 10000); }); });
})(window.AIR);
