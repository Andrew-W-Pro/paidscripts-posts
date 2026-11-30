// Edit tab: load an existing EroScripts topic and Patreon post (read-only),
// change them, and save. Saving is a dry run while posting is locked.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;
  const { $, el, esc } = U;
  const api = window.api;

  const blank = () => ({
    es: { topicId: null, postId: null, title: '', cat: 14, tags: [], raw: '' },
    pt: { postId: null, title: '', aud: 'public', html: '', url: '' },
    original: null,
    alts: [], altsOrig: [], // other uploads of the video ("Also on:" line); in a collection each has video: its number
    coll: null, // a collection topic's videos: [{ n, label, kind: 'details' | 'row' }]
    recs: [], // other EroScripts topics recommended under "Other scripts for this video"
    added: [], // funscripts added here: { path, name, label, note, axis, stats, actions, graph:{path,name,w,h}, es:[snippets], pt:[snippets], saved }
    uploads: {}, // name -> local file, for upload://pending/<name> (preview, and the upload on save)
    drops: [], page: null, record: null,
    badges: { theme: '', subs: [], stroke: null }, badgesOrig: null, // theme, sub-badges, stroke style (Badges card)
    media: null // new previews / thumbnail / Patreon picture from the Builder: { before (topic text before), names, previews, thumb, patreonImage }
  });
  let E = blank();
  let records = [];

  const esTopicId = (url) => { const m = /\/t\/(?:[^/?#]+\/)?(\d+)/.exec(url || ''); return m ? m[1] : null; };
  const ptPostId = (url) => { const m = /\/posts\/(?:[^/?#]*?-)?(\d+)(?:[/?#]|$)/.exec(url || ''); return m ? m[1] : null; };
  const MEGA_RE = /https:\/\/mega\.nz\/[^\s"'<>)]+/;

  // [[color=#X]text[/color]](url) -> the colored text, and the links on one plain line under the badges;
  // **[[color=#X]see every ...[/color]](url)** -> **[see every ...](url)**
  function fixBadgeLinks(raw) {
    let n = 0;
    const links = [];
    let out = String(raw || '').replace(/\*\*\[\[color=(#[0-9a-fA-F]{3,8})\]([^\n]*?)\[\/color\]\]\((https?:\/\/[^)\s]+)\)\*\*/g, (m, c, t, u) => { n++; return `**[${t}](${u})**`; });
    let first = -1;
    out = out.replace(/\[\[color=(#[0-9a-fA-F]{3,8})\]([^\n]*?)\[\/color\]\]\((https?:\/\/[^)\s]+)\)/g, (m, c, t, u, at) => {
      n++;
      if (first < 0) first = at;
      const plain = t.replace(/\*\*/g, '').trim();
      const name = /^(.*?), .*?((?:\s\S+)?)$/.exec(plain);
      links.push(`[${name && name[2] && /\p{Extended_Pictographic}/u.test(name[2]) ? name[1] + name[2] : plain}](${u})`);
      return `[color=${c}]${t}[/color]`;
    });
    if (links.length) {
      const line = `[size=2]See them all in my library: ${links.join(' · ')}[/size]`;
      const old = '[size=2]Click a badge to see all of its scripts[/size]';
      if (out.includes(old)) out = out.replace(old, line);
      else {
        const end = out.indexOf('[/center]', first);
        out = end >= 0 ? out.slice(0, end) + '\n' + line + out.slice(end) : out;
      }
    }
    return { raw: out, n };
  }
  function status(msg, kind) { const s = $('#editStatus'); s.textContent = msg; s.className = 'status ' + (kind || ''); }

  async function loadRecords() {
    records = ((await api.loadRecords()) || []).map((r, i) => (r.id ? r : { ...r, id: 'r' + Date.now().toString(36) + i }));
    renderLibrary();
    const sel = $('#editRecords');
    sel.innerHTML = '';
    sel.appendChild(el('option', { value: '' }, records.length ? `Posted items (${records.length})` : 'Posted items (none yet)'));
    records.forEach((r, i) => sel.appendChild(el('option', { value: String(i) }, `${r.title || 'Untitled'}${r.postedAt ? ' · ' + r.postedAt.slice(0, 10) : ''}`)));
    renderRecSearch();
  }
  // ---- searching the posted items: every word typed (any order) in its title, date, free / paid,
  // badges or links; newest first, click one (or Enter for the first) to open it
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function recText(r) {
    const page = r.page || {};
    return fold([r.title, r.postedAt ? r.postedAt.slice(0, 10) : '', r.mode, r.mode === 'paid' ? 'patreon tier' : '', page.tier, page.title, r.theme, (r.subs || []).join(' '), r.stroke,
      r.esUrl, r.ptUrl, page.gateUrl, r.outputDir ? r.outputDir.split(/[\\/]/).pop() : '', /collection/i.test(r.title || '') ? 'collection' : ''].filter(Boolean).join(' '));
  }
  function recMatches(q) {
    const words = fold(q).split(/[\s,]+/).filter(Boolean);
    if (!words.length) return [];
    return records.map((r, i) => ({ r, i })).filter(({ r }) => { const t = recText(r); return words.every((w) => t.includes(w)); })
      .sort((a, b) => String(b.r.postedAt || '').localeCompare(String(a.r.postedAt || '')));
  }
  function openRecord(i) {
    const r = records[i];
    if (!r) return;
    $('#editRecords').value = String(i);
    $('#editEsUrl').value = r.esUrl || ''; $('#editPtUrl').value = r.ptUrl || '';
    $('#editRecSearch').value = '';
    $('#editRecResults').classList.add('hidden');
    loadCurrent();
  }
  function renderRecSearch() {
    const inp = $('#editRecSearch'), host = $('#editRecResults');
    if (!inp || !host) return;
    host.innerHTML = '';
    const q = inp.value.trim();
    host.classList.toggle('hidden', !q);
    if (!q) return;
    const hits = recMatches(q);
    if (!hits.length) { host.appendChild(el('div', { class: 'muted small rec-none' }, `No post matches "${q}"`)); return; }
    host.appendChild(el('div', { class: 'muted small rec-count' }, `${hits.length} post${hits.length === 1 ? '' : 's'}${hits.length > 40 ? ' (the newest 40)' : ''}`));
    hits.slice(0, 40).forEach(({ r, i }, k) => host.appendChild(el('button', { class: 'rec-hit' + (k === 0 ? ' first' : ''), title: r.esUrl || r.ptUrl || '', onclick: () => openRecord(i) },
      r.thumbPath ? el('img', { src: U.mediaUrl(r.thumbPath), alt: '', loading: 'lazy' }) : el('span', { class: 'rec-noimg' }),
      el('span', { class: 'rec-title' }, r.title || 'Untitled'),
      el('span', { class: 'rec-meta' }, [r.postedAt ? r.postedAt.slice(0, 10) : '', r.mode === 'paid' ? 'paid' : r.mode === 'free' ? 'free' : ''].filter(Boolean).join(' · ')))));
  }

  async function loadCurrent() {
    const esUrl = $('#editEsUrl').value.trim(), ptUrl = $('#editPtUrl').value.trim();
    const tid = esTopicId(esUrl), pid = ptPostId(ptUrl);
    if (!tid && !pid) { status('Paste at least one link (EroScripts topic or Patreon post).', 'err'); return; }
    E = blank();
    const notes = [];
    status('Loading…', 'busy');
    await loadRecords(); // the list may have changed since the tab opened (a new post, a page made)
    if (tid) {
      const t = await api.remoteGet('eroscripts', `/t/${tid}.json`);
      if (t.ok && t.json) {
        const first = (t.json.post_stream && t.json.post_stream.posts && t.json.post_stream.posts[0]) || {};
        E.es = { topicId: tid, postId: first.id || null, title: t.json.title || '', cat: t.json.category_id || 14,
          tags: (t.json.tags || []).map((x) => (typeof x === 'string' ? x : x.name)).filter(Boolean), raw: '' };
        if (first.id) {
          const p = await api.remoteGet('eroscripts', `/posts/${first.id}.json`);
          if (p.ok && p.json) E.es.raw = p.json.raw || '';
        }
        notes.push(`EroScripts topic ${tid} loaded`);
      } else notes.push(`EroScripts: could not load (${t.status || t.error || 'error'}). Log in on the Accounts tab.`);
    }
    if (pid) {
      const r = await api.remoteGet('patreon', `/api/posts/${pid}?fields%5Bpost%5D=title,content,is_public,url`);
      const a = r.ok && r.json && r.json.data && r.json.data.attributes;
      if (a) {
        E.pt = { postId: pid, title: a.title || '', aud: a.is_public ? 'public' : 'paid', html: a.content || '', url: a.url || ptUrl };
        notes.push(`Patreon post ${pid} loaded`);
      } else notes.push(`Patreon: could not load (${r.status || r.error || 'error'}). Log in on the Accounts tab.`);
    }
    E.original = JSON.parse(JSON.stringify({ es: E.es, pt: E.pt }));
    // Topics 0.40.0 put [color] tags inside badge links, which EroScripts shows as raw text: fixed here
    // (save to update the topic)
    const fx = fixBadgeLinks(E.es.raw);
    if (fx.n) { E.es.raw = fx.raw; notes.push(`fixed ${fx.n} badge link${fx.n === 1 ? '' : 's'} EroScripts showed as raw text: Save to update the topic`); }
    if (E.pt.html && /\[\[color=/.test(E.pt.html)) notes.push('the Patreon post has raw badge text too: use Copy from the Builder tab for it');
    E.coll = collVideos(E.es.raw);
    E.alts = parseAlts(E.es.raw); E.altsOrig = E.alts.map((a) => ({ ...a, labels: (a.labels || []).slice() }));
    loadRecs();
    E.record = records.find((r) => (tid && esTopicId(r.esUrl) === tid) || (pid && ptPostId(r.ptUrl) === pid)) || null;
    // its badges: the post library's, else the ones the topic shows
    {
      const B = AIR.Builder, rec = E.record;
      const seen = B && B.badgesInTopic ? B.badgesInTopic(E.es.raw) : { theme: '', subs: [], stroke: null };
      E.badges = rec && (rec.theme || (rec.subs || []).length || rec.stroke) ? { theme: rec.theme || '', subs: (rec.subs || []).slice(), stroke: rec.stroke || seen.stroke || null } : seen;
      E.badgesOrig = JSON.parse(JSON.stringify(E.badges));
    }
    fillFields();
    renderAlts(); renderAdded(); renderEditMedia(); renderEditBadges(); renderFinish();
    const fix = renderDlFix();
    const cm = renderCollFix();
    if (E.es.topicId && E.es.raw && !E.pt.postId && !(E.record && E.record.ptUrl)) notes.push('no Patreon post is tied to this topic: Make the Patreon post and download page… (above) makes its page and walks you through the Patreon post');
    const tierFix = renderTierFix();
    if (tierFix) notes.push(`its Patreon button isn't the ${tierFix} tier's yet: Use the ${tierFix} tier's button (under the post text) swaps it`);
    if (renderZipFix()) notes.push('it\'s a collection without a Download all (.zip) button: Add the Download all (.zip) button (under the post text) puts it in');
    if (cm) notes.push(`${cm} of its videos ${cm === 1 ? 'has' : 'have'} no "click to open" button: Add the click-to-open buttons (under the post text) puts them in`);
    if (fix === 'attach') notes.push('its download links the download page instead of having the funscript attached: Attach the funscript (under the post text) fixes it');
    else if (fix === 'layout') notes.push('its Download button is missing or it uses the older layout: Make the download easier to spot (under the post text) fixes it');
    status(notes.join(' · '), notes.some((n) => /could not/.test(n)) ? 'err' : 'ok');
    loadPages();
  }

  // ---------------------------------------------------------------- the download (older topics)
  // A topic made before 0.43.0 lists its files under "Script files", one plain link per line, easy to miss
  // between the video links and the Patreon line. The new layout: a "Download" heading, a button picture
  // that links to the file, the file name in big bold text. Same links, so the download counts stay.
  // -> 'attach' (the download links the download page: the funscript should be attached), 'layout'
  // (older plain list) or '' (nothing to fix)
  function renderDlFix() {
    const B = AIR.Builder, btn = $('#btnEditDlBox'), att = $('#btnEditAttach'), note = $('#editDlNote');
    if (!btn) return '';
    const free = E.original && E.es.raw && String(E.es.cat) !== '15' && B && B.upgradeDownloadSection;
    const linked = free && B.pageLinkedFiles ? B.pageLinkedFiles(E.es.raw) : [];
    const r = free && !linked.length ? B.upgradeDownloadSection(E.es.raw) : null;
    const kind = linked.length ? 'attach' : r ? 'layout' : '';
    att.classList.toggle('hidden', kind !== 'attach');
    btn.classList.toggle('hidden', kind !== 'layout');
    note.classList.toggle('hidden', !kind);
    if (kind === 'attach') note.textContent = `This free topic's download (${linked.join(', ')}) links the download page instead of having the funscript attached. Attach the funscript puts the file in the topic with the big Download button (it looks in the post's folder, or asks you for it); save to update the topic.`;
    else if (kind === 'layout') note.textContent = r.hidden
      ? 'This topic\'s Download button doesn\'t show on EroScripts (it was inside the file link, and EroScripts swaps that link for its file card). The button puts the Download picture above the file instead; save to update the topic.'
      : `This topic's download (${r.files} file${r.files === 1 ? '' : 's'} under Script files) is in the older layout, plain links that are easy to miss. The button rewrites it with a big Download button picture; save to update the topic.`;
    return kind;
  }
  // a posted collection: its video sections get the CLICK TO OPEN button next to their pictures
  function renderCollFix() {
    const B = AIR.Builder, add = $('#btnEditCollBtns'), redo = $('#btnEditCollBtnsRedo');
    if (!add || !B || !B.collectionMissingBtns) return 0;
    const raw = E.original ? E.es.raw || '' : '';
    const sections = (raw.match(/<summary>/g) || []).length;
    const missing = sections ? B.collectionMissingBtns(raw) : 0;
    add.classList.toggle('hidden', !missing);
    redo.classList.toggle('hidden', !sections || !!missing);
    return missing;
  }
  // a posted paid topic: its button to the download site / Patreon in its tier's look (color and effect)
  function renderTierFix() {
    const B = AIR.Builder, btn = $('#btnEditTierBtn');
    if (!btn || !B || !B.tierButtonFix) return '';
    const r = E.original && E.es.raw ? B.tierButtonFix(E.es.raw) : null;
    btn.classList.toggle('hidden', !r);
    if (r) btn.textContent = `Use the ${r.tier} tier's button`;
    return r ? r.tier : '';
  }
  async function useTierButton() {
    const B = AIR.Builder;
    const r = B.tierButtonFix(E.es.raw);
    if (!r) { renderTierFix(); return; }
    status(`Making the ${r.tier} tier's button…`, '');
    await B.dlButtonsReady();
    for (const b of r.buttons) if (b.path) E.uploads[b.name] = b.path;
    E.es.raw = r.raw;
    $('#editEsBody').value = r.raw;
    refresh(); renderTierFix();
    status(`The button is now the ${r.tier} tier's (see the preview). Save to update the topic.`, 'ok');
  }
  // a posted collection: the Download all (.zip) button (its page's .zip) under the count line
  function renderZipFix() {
    const btn = $('#btnEditZip');
    if (!btn || !AIR.Builder || !AIR.Builder.zipMdFor) return false;
    const raw = E.original ? E.es.raw || '' : '';
    const show = (/<summary>/.test(raw) || BATCH_RE.test(raw)) && !/\/zip\)/.test(raw);
    btn.classList.toggle('hidden', !show);
    return show;
  }
  async function addZip() {
    const B = AIR.Builder;
    const paid = String(E.es.cat) === '15';
    const info = (await B.collectionZipInfo(E.record)) || {};
    const gate = info.gateUrl || (E.page && E.page.url) || '';
    if (!gate) { status('This needs the collection\'s download page: pick it under download page below, then click again.', 'err'); return; }
    if (!paid && !info.open && !(await B.confirmBox('Is the page open?', `A free post's download on EroScripts mustn't ask for a sign-in, and the .zip only skips it when the download page is open (Download on the download site: Open). ${info.gateUrl ? 'Its draft doesn\'t say MegaNavy opened it.' : 'Topics can\'t tell from here.'} Add the button anyway?`, 'It\'s open: add it', 'Cancel'))) return;
    const n = info.count || U.uniq([...String(E.es.raw).matchAll(/\[([^\]\n]*?\.funscript)[^\]]*\]\(upload:/gi)].map((m) => m[1].toLowerCase())).length;
    const md = B.zipMdFor(gate, paid, n, paid && B.tierLook ? B.tierLook(B.paidTierOf(E.es.raw)) : undefined);
    let raw = E.es.raw;
    const line = /^\[center\]\*\*[^\n]*\*\* in one post[^\n]*\[\/center\][ \t]*$/m.exec(raw);
    const videos = /^### \[color=[^\]]+\]The videos/m.exec(raw);
    if (line) raw = raw.slice(0, line.index + line[0].length) + '\n' + md + raw.slice(line.index + line[0].length);
    else if (videos) raw = raw.slice(0, videos.index) + md + '\n\n' + raw.slice(videos.index);
    else raw = md + '\n\n' + raw;
    await B.dlButtonsReady();
    for (const b of B.dlButtonsIn(md)) if (b.path) E.uploads[b.name] = b.path;
    E.es.raw = raw;
    $('#editEsBody').value = raw;
    refresh(); renderZipFix();
    status(`Added the Download all (.zip) button${n ? ` (${n} funscripts)` : ''}, linking ${gate.replace(/\/+$/, '')}/zip (see the preview). Save to update the topic.`, 'ok');
  }
  async function addCollBtns() {
    const B = AIR.Builder;
    const r = B.addCollectionOpenBtns(E.es.raw, String(E.es.cat) === '15');
    if (!r) { renderCollFix(); return; }
    await B.dlButtonsReady();
    for (const b of r.buttons) if (b.path) E.uploads[b.name] = b.path;
    E.es.raw = r.raw;
    $('#editEsBody').value = r.raw;
    refresh(); renderCollFix();
    status(`Put a CLICK TO OPEN button next to the picture of all ${r.n} videos (see the preview). Save to update the topic.`, 'ok');
  }
  async function upgradeDownload() {
    const B = AIR.Builder;
    const r = B.upgradeDownloadSection(E.es.raw);
    if (!r) { renderDlFix(); return; }
    await B.dlButtonsReady();
    for (const b of r.buttons) if (b.path) E.uploads[b.name] = b.path;
    E.es.raw = r.raw;
    $('#editEsBody').value = r.raw;
    refresh(); renderDlFix();
    status('The download now has a button and the file name in big text (see the preview). Save to update the topic.', 'ok');
  }
  // the topic's download links the download page: attach the funscript(s) instead
  async function attachDownload() {
    const B = AIR.Builder;
    const names = B.pageLinkedFiles(E.es.raw);
    if (!names.length) { renderDlFix(); return; }
    const btn = $('#btnEditAttach');
    btn.disabled = true;
    try {
      status('Looking for the funscript in the post\'s folder…', 'busy');
      const paths = {};
      for (const p of await B.funscriptsForTopic(E.es.topicId, E.record)) paths[U.basename(p).toLowerCase()] = p;
      let left = names.filter((n) => !paths[n.toLowerCase()]);
      if (left.length) {
        const picked = await api.openFiles({ title: `Pick ${left.length === 1 ? left[0] : 'the funscripts: ' + left.join(', ')}`, filters: [{ name: 'Funscript', extensions: ['funscript'] }] });
        for (const p of picked || []) paths[U.basename(p).toLowerCase()] = p;
        // one file missing and one picked: that's it, whatever it's called
        if (left.length === 1 && (picked || []).length === 1 && !paths[left[0].toLowerCase()]) paths[left[0].toLowerCase()] = picked[0];
        left = names.filter((n) => !paths[n.toLowerCase()]);
      }
      if (left.length) { status(`Not attached: couldn't find ${left.join(', ')}. Click Attach the funscript again and pick ${left.length === 1 ? 'it' : 'them'}.`, 'err'); return; }
      const r = B.attachDownloadSection(E.es.raw, paths);
      if (!r || !r.raw) { status('Couldn\'t change the download section.', 'err'); return; }
      await B.dlButtonsReady();
      for (const u of r.uploads) E.uploads[u.name] = u.path;
      for (const b of r.buttons) if (b.path) E.uploads[b.name] = b.path;
      E.es.raw = r.raw;
      $('#editEsBody').value = r.raw;
      refresh(); renderDlFix();
      status(`Attached ${r.uploads.map((u) => u.name).join(', ')} with the Download button (see the preview). Save to upload ${r.uploads.length === 1 ? 'it' : 'them'} and update the topic.`, 'ok');
    } finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- other scripts for this video
  const REC_HEAD = '### [color=#3ABEF9]Other scripts for this video[/color]';
  const recSection = (raw) => {
    const a = raw.indexOf(REC_HEAD);
    if (a < 0) return null;
    let b = raw.indexOf('\n### ', a + REC_HEAD.length);
    const c = raw.indexOf('\n[center]More scripts on', a);
    if (c >= 0 && (b < 0 || c < b)) b = c;
    return { a, b: b < 0 ? raw.length : b + 1 };
  };
  async function loadRecs() {
    const s = recSection(E.es.raw || '');
    const urls = s ? U.uniq([...E.es.raw.slice(s.a, s.b).matchAll(/^\s*(https:\/\/discuss\.eroscripts\.com\/t\/\S+)\s*$/gm)].map((m) => m[1])) : [];
    E.recs = urls.map((url) => ({ url, title: '' }));
    renderRecs();
    // titles and pictures for the list and the preview cards
    for (const r of E.recs) {
      const id = esTopicId(r.url);
      const t = id ? await api.remoteGet('eroscripts', `/t/${id}.json`) : null;
      const j = (t && t.json) || {};
      r.title = j.title || r.url; r.thumb = j.image_url || ''; r.author = (j.details && j.details.created_by && j.details.created_by.username) || '';
      if (AIR.Builder) AIR.Builder.registerOnebox(r);
    }
    renderRecs(); refresh();
  }
  function writeRecs() {
    let raw = E.es.raw || '';
    const md = E.recs.length ? `${REC_HEAD}\n[size=2]Other scripters have made scripts for this video too, if you'd like to compare or want a different feel:[/size]\n\n${E.recs.map((r) => r.url).join('\n\n')}\n\n` : '';
    const s = recSection(raw);
    if (s) raw = raw.slice(0, s.a) + md + raw.slice(s.b);
    else if (md) {
      let at = -1;
      for (const k of ['### [color=#3ABEF9]library', '### [color=#3ABEF9]Commissions', '**Commissions:**', '[center]More scripts on', '### [color=#3ABEF9]More of my']) { at = raw.indexOf(k); if (at >= 0) { at = raw.lastIndexOf('\n', at) + 1; break; } }
      raw = at >= 0 ? raw.slice(0, at) + md + raw.slice(at) : raw.replace(/\n*$/, '\n\n') + md;
    }
    E.es.raw = raw.replace(/\n{3,}/g, '\n\n');
    $('#editEsBody').value = E.es.raw;
    refresh();
  }
  function renderRecs() {
    const host = $('#editRecList');
    host.innerHTML = '';
    E.recs.forEach((r, i) => host.appendChild(el('span', { class: 'alt-chip' },
      el('a', { href: '#', title: r.url, onclick: (e) => { e.preventDefault(); api.openExternal(r.url); } }, (r.title || r.url).slice(0, 60) + (r.author ? ` (${r.author})` : '')),
      el('button', { class: 'link', title: 'Remove', onclick: () => { E.recs.splice(i, 1); renderRecs(); writeRecs(); } }, '×'))));
    if (!E.recs.length) host.appendChild(el('span', { class: 'muted small' }, E.es.raw ? 'None in this topic yet.' : 'Load a topic first.'));
    $('#editRecCount').textContent = E.recs.length ? String(E.recs.length) : '';
  }
  // what to search for: the video's post IDs, its title, artist and character (from the topic title)
  function recQueries() {
    const q = [];
    const main = mainSource(E.es.raw);
    if (main) { const s = siteOfUrl(main.url); if (s.id) q.push(String(s.id)); }
    for (const a of E.alts) if (a.id) q.push(String(a.id));
    const t = E.es.title || '';
    const vid = (/\|\s*(.+)$/.exec(t) || [])[1];
    if (vid) q.push(vid.trim());
    const art = ((/^\[([^\]]+)\]/.exec(t) || [])[1] || '').split(',')[0].trim();
    const ch = ((/^(?:\[[^\]]*\]\s*)?([^(\-|]+)/.exec(t) || [])[1] || '').split(',')[0].trim();
    if (art && ch) q.push(`${art} ${ch}`); else if (ch || art) q.push(ch || art);
    return U.uniq(q.filter((x) => x.length >= 3)).slice(0, 6);
  }
  function findRecs() {
    if (!E.es.raw) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    AIR.Builder.findEsTopics({ queries: recQueries(), current: E.recs, exclude: [E.es.topicId].filter(Boolean),
      onDone: (list) => { E.recs = list; list.forEach((r) => AIR.Builder.registerOnebox(r)); renderRecs(); writeRecs(); } });
  }

  // ---------------------------------------------------------------- other uploads ("Also on:")
  const ALSO_RE = /^\[center\]\[size=2\]Also on: .*\[\/size\]\[\/center\][ \t]*$/m;
  // 0.51.0: "Also on:" over columns per site (a table), and, with version pictures, the sites each
  // version is on in a table under its picture (the first one is the scripted video's)
  const ALSO_COLS_RE = /^\[center\]\[size=2\]Also on:\[\/size\]\[\/center\][ \t]*\n\n(?:\|[^\n]*\|[ \t]*(?:\n|$))+/m;
  const VER_INTRO = 'This video comes in more than one version';
  // the "Also on" piece in the text, whichever way it looks
  function findAlso(raw) {
    const m = ALSO_COLS_RE.exec(raw || '') || ALSO_RE.exec(raw || '');
    return m ? { index: m.index, text: m[0], cols: m[0].includes('\n') } : null;
  }
  // the scripted version's table of sites (only in the new version layout: no pictures in its cells)
  function mainVerTable(raw) {
    const at = (raw || '').indexOf(VER_INTRO);
    if (at < 0) return null;
    const sub = raw.slice(at);
    const m = /^(?:\|[^\n]*\|[ \t]*(?:\n|$))+/m.exec(sub);
    if (!m || /\[!\[/.test(m[0])) return null;
    const before = sub.slice(0, m.index);
    const pics = [...before.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)];
    return { index: at + m.index, text: m[0], mainUrl: pics.length ? pics[pics.length - 1][1] : '' };
  }
  // the links in a table of sites, with labels from their text ("Open" / "Link 2" have none)
  function tableLinks(md) {
    return [...md.matchAll(/(?<!!)\[((?:\\.|[^\]\\])*)\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => {
      const text = x[1].replace(/\\([[\]|*_])/g, '$1').trim();
      return { text: /^(Open|Link \d+)$/i.test(text) ? '' : text, url: x[2] };
    });
  }
  function siteOfUrl(url) {
    const settings = AIR.Builder ? AIR.Builder.getSettings() : { sites: [] };
    const hit = AIR.Sites.fromUrl(url, settings.sites || []);
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
    return { site: hit ? hit.site.name : host, id: hit ? hit.id : '', siteId: hit ? hit.siteId : '', url: hit ? hit.url : url };
  }
  // ---------------------------------------------------------------- a collection: each other upload is of one video
  // A collection topic has a section per video (<details>, "<b>3. Name</b>" in its summary) or, a batch, a row
  // per video ("**3. Name** · 0:40 · [Watch it on …](…) · Also on: […](…), […](…)").
  const BATCH_RE = /^### \[color=[^\]]+\]The videos\[\/color\][ \t]*\n\[size=2\]Each one: its preview/m;
  const unHtml = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  function collVideos(raw) {
    raw = raw || '';
    const out = [];
    if (/<summary>/.test(raw)) for (const m of raw.matchAll(/<summary><b>(\d+)\. ([^<]*)<\/b>/g)) out.push({ n: Number(m[1]), label: unHtml(m[2]).trim(), kind: 'details' });
    else if (BATCH_RE.test(raw)) for (const m of raw.matchAll(/^\*\*(\d+)\. (.+?)\*\* · /gm)) out.push({ n: Number(m[1]), label: m[2].replace(/\\([[\]*_])/g, '$1').trim(), kind: 'row' });
    return out.length ? out : null;
  }
  // where video n is in the text: a section { start, end, text } (<details> … </details>) or its row's line
  function collPart(raw, v) {
    if (v.kind === 'details') {
      for (const m of raw.matchAll(/<details>[ \t]*\n<summary><b>(\d+)\. [\s\S]*?<\/details>/g)) if (Number(m[1]) === v.n) return { start: m.index, end: m.index + m[0].length, text: m[0] };
      return null;
    }
    const m = new RegExp(`^\\*\\*${v.n}\\. .*$`, 'm').exec(raw);
    return m ? { start: m.index, end: m.index + m[0].length, text: m[0] } : null;
  }
  const ROW_ALSO = / · Also on: (.*)$/;
  const altFromLink = (text, url) => {
    const s = siteOfUrl(url);
    const at = text.indexOf(' - ');
    const labels = at >= 0 ? text.slice(at + 3).split(',').map((x) => x.replace(/\\([[\]*_])/g, '$1').trim()).filter(Boolean) : [];
    return { site: s.site, url, id: s.id, ...(labels.length ? { labels } : {}) };
  };
  function parseCollAlts(raw) {
    const out = [];
    for (const v of E.coll || []) {
      const part = collPart(raw, v);
      if (!part) continue;
      let list = [];
      if (v.kind === 'row') {
        const m = ROW_ALSO.exec(part.text);
        if (m) list = [...m[1].matchAll(/\[((?:\\.|[^\]\\])*)\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => altFromLink(x[1], x[2]));
      } else list = parseAlsoIn(part.text);
      for (const a of list) if (!out.some((x) => x.url === a.url)) out.push({ ...a, video: v.n });
    }
    return out;
  }
  // its other uploads into video n's section or row (an empty list takes them out)
  function writeCollAlts() {
    const B = AIR.Builder;
    let raw = E.es.raw || '';
    for (const v of E.coll || []) {
      const part = collPart(raw, v);
      if (!part) continue;
      const mine = E.alts.filter((a) => a.video === v.n);
      let text = part.text;
      if (v.kind === 'row') {
        text = text.replace(ROW_ALSO, '');
        if (mine.length) text += ' · Also on: ' + mine.map((a) => `[${String(a.site || 'link').replace(/[[\]]/g, '')}${(a.labels || []).length ? ' - ' + a.labels.join(', ').replace(/[[\]]/g, '') : ''}](${a.url})`).join(', ');
      } else {
        const md = mine.length ? B.altBlockMd(mine) : '';
        const ANY = new RegExp(`(?:${ALSO_COLS_RE.source}|${ALSO_RE.source})`, 'm');
        // (in place: what follows it, the blank line under a table too, stays as it was)
        if (ANY.test(text)) text = md ? text.replace(ANY, (m) => md.replace(/\n+$/, '') + (m.endsWith('\n') || /\|[ \t]*\n*$/.test(md) ? '\n' : '')) : text.replace(new RegExp(ANY.source + '\\n?', 'm'), '');
        else if (md) {
          // under its "Finding the video" part, before its download (or the end of the section)
          const f = text.indexOf('Finding the video');
          let at = f < 0 ? -1 : text.indexOf('\n[color=#3ABEF9]**', f + 20);
          if (at < 0) at = text.lastIndexOf('\n</details>');
          if (at >= 0) text = text.slice(0, at + 1).replace(/\n*$/, '\n') + md.replace(/\n*$/, '\n') + '\n' + text.slice(at + 1);
        }
      }
      raw = raw.slice(0, part.start) + text + raw.slice(part.end);
    }
    E.es.raw = raw;
    $('#editEsBody').value = raw;
    refresh();
  }
  // the "Also on" piece of one video (a single topic, or a collection's section)
  function parseAlsoIn(raw) {
    const found = findAlso(raw);
    if (!found) return [];
    if (found.cols) return tableLinks(found.text).map((l) => { const s = siteOfUrl(l.url); const labels = l.text ? l.text.split(',').map((x) => x.trim()).filter(Boolean) : []; return { site: s.site, url: l.url, id: s.id, ...(labels.length ? { labels } : {}) }; });
    const seen = new Set();
    return [...found.text.matchAll(/\[(?:!\[[^\]]*\]\([^)]*\)\s*)?([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)].filter((x) => !seen.has(x[2]) && seen.add(x[2])).map((x) => altFromLink(x[1], x[2]));
  }
  function parseAlts(raw) {
    if (collVideos(raw)) { E.coll = collVideos(raw); return parseCollAlts(raw); }
    const found = findAlso(raw);
    if (!found || found.cols) {
      const t = found ? null : mainVerTable(raw);
      if (!found && !t) return [];
      const seen0 = new Set();
      const list0 = tableLinks(found ? found.text : t.text).filter((l) => (!t || l.url !== t.mainUrl) && !seen0.has(l.url) && seen0.add(l.url)).map((l) => {
        const s = siteOfUrl(l.url);
        const labels = l.text ? l.text.split(',').map((x) => x.trim()).filter(Boolean) : [];
        return { site: s.site, url: l.url, id: s.id, ...(labels.length ? { labels } : {}) };
      });
      return AIR.Builder && AIR.Builder.dedupeAlts ? AIR.Builder.dedupeAlts(list0) : list0;
    }
    const m = [found.text];
    // each link, with the labels in its text ("[logo] Sankaku Complex - Heart of Hope Juno, Nude")
    const links = [...m[0].matchAll(/\[(?:!\[[^\]]*\]\([^)]*\)\s*)?([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => ({ text: x[1], url: x[2] }));
    const seen = new Set();
    const list = links.filter((l) => !seen.has(l.url) && seen.add(l.url)).map((l) => {
      const s = siteOfUrl(l.url);
      const at = l.text.indexOf(' - ');
      const labels = at >= 0 ? l.text.slice(at + 3).split(',').map((x) => x.replace(/\\([[\]*_])/g, '$1').trim()).filter(Boolean) : [];
      return { site: s.site, url: l.url, id: s.id, ...(labels.length ? { labels } : {}) };
    });
    return AIR.Builder && AIR.Builder.dedupeAlts ? AIR.Builder.dedupeAlts(list) : list;
  }
  // the main video link: the first link in "Finding the video" that isn't one of the other uploads
  function mainSource(raw) {
    const at = (raw || '').indexOf('Finding the video');
    if (at < 0) return null;
    const end = raw.indexOf('\n### ', at);
    const sect = raw.slice(at, end < 0 ? undefined : end);
    const urls = [...sect.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => x[1]).filter((u) => !E.alts.some((a) => a.url === u) && !/eroscripts\.com|airscripts\.fun/.test(u));
    return urls.length ? { url: urls[0], siteId: siteOfUrl(urls[0]).siteId } : null;
  }
  // rewrites the "Also on:" line in the topic text (or puts it in under the video picture)
  function writeAlts() {
    const B = AIR.Builder;
    if (!B) return;
    if (E.coll) { writeCollAlts(); return; }
    let raw = E.es.raw || '';
    // a topic with version pictures in columns: this video's other uploads are in the first table
    const ver = findAlso(raw) ? null : mainVerTable(raw);
    if (ver && ver.mainUrl && B.siteColumnsMd) {
      raw = raw.slice(0, ver.index) + B.siteColumnsMd([{ url: ver.mainUrl }, ...E.alts.filter((x) => !x.variant)]) + '\n' + raw.slice(ver.index + ver.text.length); // (other versions have their own tables)
      E.es.raw = raw;
      $('#editEsBody').value = raw;
      refresh();
      return;
    }
    const md = E.alts.length ? (B.altBlockMd ? B.altBlockMd(E.alts) : `[center][size=2]Also on: ${B.altLinksMd(E.alts)}[/size][/center]`) : '';
    const ANY = new RegExp(`(?:${ALSO_COLS_RE.source}|${ALSO_RE.source})`, 'm');
    // a line that sits below the notes (older topics) is taken out and put back under the picture
    const NOTES = ['[size=2]The file name is', "The script's file name is the video's post ID", '[size=2][color=#A7E6FF]I share funscripts only', '[size=2][color=#A7E6FF]The video comes from', "[size=2][color=#A7E6FF]You're encouraged"];
    const m0 = ANY.exec(raw);
    if (m0 && md) {
      const f0 = raw.lastIndexOf('Finding the video', m0.index);
      const firstNote = f0 < 0 ? -1 : Math.min(...NOTES.map((k) => raw.indexOf(k, f0)).filter((i) => i >= 0 && i < m0.index).concat([Infinity]));
      if (firstNote !== Infinity && firstNote >= 0) raw = raw.replace(new RegExp(ANY.source + '\\n?', 'm'), '');
    }
    if (ANY.test(raw)) raw = md ? raw.replace(ANY, md) : raw.replace(new RegExp(ANY.source + '\\n?', 'm'), '');
    else if (md) {
      const f = raw.indexOf('Finding the video');
      const next = f < 0 ? -1 : raw.indexOf('\n### ', f);
      const end = f < 0 ? -1 : next < 0 ? raw.length : next + 1;
      const sect = f < 0 ? '' : raw.slice(f, end);
      // right under the video's picture: above the first note in the section (old or new wording)
      let at = -1;
      for (const k of NOTES) {
        const i = sect.indexOf(k);
        if (i >= 0 && (at < 0 || f + i < at)) at = f + i;
      }
      if (at >= 0) raw = raw.slice(0, at) + md + '\n' + raw.slice(at);
      else if (end >= 0) raw = raw.slice(0, end).replace(/\n*$/, '\n') + md + '\n\n' + raw.slice(end);
      else raw = raw.replace(/\n*$/, '\n\n') + md + '\n';
    }
    E.es.raw = raw;
    $('#editEsBody').value = raw;
    refresh();
  }
  const vidName = (n) => { const v = (E.coll || []).find((x) => x.n === n); return v ? `${v.n}. ${v.label}` : `video ${n}`; };
  function renderAltVideo() {
    const row = $('#editAltVideoRow'), sel = $('#editAltVideo');
    if (!row || !sel) return;
    row.classList.toggle('hidden', !E.coll);
    if (!E.coll) return;
    const was = sel.value;
    sel.innerHTML = '';
    sel.appendChild(el('option', { value: '' }, `Pick the video (${E.coll.length})…`));
    for (const v of E.coll) { const n = E.alts.filter((a) => a.video === v.n).length; sel.appendChild(el('option', { value: String(v.n) }, `${v.n}. ${v.label}${n ? ` (${n} other upload${n === 1 ? '' : 's'})` : ''}`)); }
    sel.value = was && E.coll.some((v) => String(v.n) === was) ? was : '';
  }
  function renderAlts() {
    const host = $('#editAltList');
    host.innerHTML = '';
    renderAltVideo();
    // a collection: each one says which video it's of (and can be moved to another)
    const vidPick = (a) => {
      if (!E.coll) return null;
      const s = el('select', { class: 'tiny', title: 'The video this upload is of' }, ...E.coll.map((v) => el('option', { value: String(v.n) }, `${v.n}. ${v.label}`.slice(0, 60))));
      s.value = String(a.video || '');
      s.addEventListener('change', () => { a.video = Number(s.value); renderAlts(); writeAlts(); });
      return s;
    };
    const order = E.coll ? E.alts.slice().sort((x, y) => (x.video || 0) - (y.video || 0)) : E.alts;
    order.forEach((a) => host.appendChild(el('span', { class: 'alt-chip' + (a.variant ? ' variant' : '') },
      vidPick(a),
      el('a', { href: '#', title: a.url, onclick: (e) => { e.preventDefault(); api.openExternal(a.url); } }, `${a.site}${a.id ? ' #' + a.id : ''}`),
      (a.labels || []).length ? el('span', { class: 'alt-chip-labels' }, a.labels.join(', ')) : null,
      E.coll ? null : (() => {
        const v = el('input', { type: 'checkbox', checked: !!a.variant, title: 'Another outfit or character: it gets its own picture in Finding the video, at the same moment as this video\'s (Make the version pictures…)' });
        v.addEventListener('change', () => { a.variant = v.checked; renderAlts(); if (a.variant && !(a.labels || []).length) AIR.Builder.openAltLabels(a, (labels) => { a.labels = labels; renderAlts(); writeAlts(); }); });
        return el('label', { class: 'inline tiny', title: v.title }, v, 'other version');
      })(),
      el('button', { class: 'link', title: 'Labels: its characters and what differs, shown in its link text', onclick: () => AIR.Builder.openAltLabels(a, (labels) => { a.labels = labels; renderAlts(); writeAlts(); }) }, (a.labels || []).length ? 'edit labels' : 'labels…'),
      el('button', { class: 'link', title: 'Remove', onclick: () => { E.alts.splice(E.alts.indexOf(a), 1); renderAlts(); writeAlts(); } }, '×'))));
    if (!E.alts.length) host.appendChild(el('span', { class: 'muted small' }, E.es.raw ? 'None in this topic yet.' : 'Load a topic first.'));
    $('#editAltCount').textContent = E.alts.length ? String(E.alts.length) : '';
    // other versions get their picture made in the Builder, at the same moment as this video's
    const vb = $('#btnEditVerPics'), nv = E.coll ? 0 : E.alts.filter((a) => a.variant).length;
    if (vb) {
      vb.classList.toggle('hidden', !nv);
      vb.textContent = `Make the version pictures (${nv})…`;
      vb.classList.toggle('needs', nv > 0 && !(E.verPics && E.verPics.done));
    }
  }
  // the other uploads read again from the text keep their other-version mark
  function reparseAlts() {
    const prev = E.alts;
    E.coll = collVideos(E.es.raw);
    E.alts = parseAlts(E.es.raw).map((a) => { const p = prev.find((x) => x.url === a.url); return p && p.variant ? { ...a, variant: true } : a; });
    renderAlts();
  }
  async function makeVersionPics() {
    if (!E.es.topicId) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    if (/<summary>/.test(E.es.raw || '')) { U.toast('A collection\'s videos get their version pictures in each video\'s own post', 'warn', 7000); return; }
    const esUrl = $('#editEsUrl').value.trim() || `https://discuss.eroscripts.com/t/${E.es.topicId}`;
    const btn = $('#btnEditVerPics');
    btn.disabled = true;
    try { await AIR.Builder.versionPicsForEdit({ esUrl, topicId: E.es.topicId, title: E.es.title, record: E.record, alts: E.alts }); }
    catch (err) { U.toast('Could not open it in the Builder: ' + err.message, 'err', 7000); }
    finally { btn.disabled = false; }
  }
  // the Builder's new Finding the video (the video's picture, the versions' pictures and the other uploads)
  // goes in place of the topic's. m: { topicId, esUrl, md, uploads: [{ name, path }], versions, alts }
  async function useVersions(m) {
    if (m.topicId && String(E.es.topicId) !== String(m.topicId)) {
      $('#editEsUrl').value = m.esUrl || '';
      await loadCurrent();
      if (String(E.es.topicId) !== String(m.topicId)) { U.toast('The topic couldn\'t be loaded here, so the pictures weren\'t put in', 'err', 7000); return false; }
    }
    if (E.verPics) { E.es.raw = E.verPics.before; for (const n of E.verPics.names) delete E.uploads[n]; } // sent again: from the text before
    const raw = E.es.raw || '';
    const h = raw.indexOf('Finding the video');
    if (h < 0) { U.toast('This topic has no "Finding the video" section to put them in', 'err', 7000); return false; }
    const a = raw.indexOf('\n', h) + 1;
    const note = raw.indexOf('[size=2][color=#A7E6FF]I share funscripts only', a);
    const next = raw.indexOf('\n### ', a);
    const b = note >= 0 && (next < 0 || note < next) ? note : next < 0 ? raw.length : next + 1;
    const before = raw;
    E.es.raw = raw.slice(0, a) + (/\|\s*$/.test(m.md) ? m.md.replace(/\n*$/, '\n\n') : m.md.replace(/\n*$/, '\n')) + raw.slice(b); // (a table ends with a blank line)
    for (const u of m.uploads) E.uploads[u.name] = u.path;
    E.verPics = { before, names: m.uploads.map((u) => u.name), done: true, mnVersions: m.mnVersions || [], mnSent: false };
    $('#editEsBody').value = E.es.raw;
    // the uploads as the Builder has them (with their other-version marks)
    E.alts = (m.alts || []).filter((x) => !x.variant || E.es.raw.includes(x.url)).map((x) => ({ ...x }));
    const parsed = parseAlts(E.es.raw);
    if (parsed.length) E.alts = [...E.alts.filter((x) => x.variant), ...parsed.filter((p) => !E.alts.some((x) => x.variant && x.url === p.url))];
    renderAlts(); refresh();
    status(`New Finding the video from the Builder: this video's picture and ${m.versions} other version${m.versions === 1 ? '' : 's'} at the same moment. Check the preview on the right, then Save changes (step 4).`, 'ok');
    return true;
  }
  // the video's tags for the search: read from its main source post (like the Builder), else from the topic title
  // a collection's video n: its post link (its row's "Watch it on", or the first link in its "Finding the video")
  function collMainSource(n) {
    const v = (E.coll || []).find((x) => x.n === n);
    const part = v ? collPart(E.es.raw || '', v) : null;
    if (!part) return null;
    const own = (u) => !E.alts.some((a) => a.url === u) && !/eroscripts\.com|airscripts\.fun/.test(u);
    let txt = part.text;
    if (v.kind === 'row') txt = txt.replace(ROW_ALSO, '');
    else { const f = txt.indexOf('Finding the video'); txt = f >= 0 ? txt.slice(f) : ''; }
    const u = [...txt.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => x[1]).find(own);
    return u ? { url: u, siteId: siteOfUrl(u).siteId } : null;
  }
  async function altSearchInfo(video) {
    const main = video ? collMainSource(video) : mainSource(E.es.raw);
    if (video) {
      // a collection's video: its post's tags, else its name ("Juno (Overwatch) - Dance")
      let info = main && AIR.Builder ? await AIR.Builder.readSourceInfo(main.url) : null;
      if (!info || (!info.artists.length && !info.characters.length && !info.title)) {
        const name = vidName(video).replace(/^\d+\.\s*/, ''), head = name.split(/\s+-\s+/)[0];
        info = { artists: [], characters: head.replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim()).filter(Boolean), series: [...head.matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim()), title: name };
      }
      return { info, main, duration: 0 };
    }
    let info = main && AIR.Builder ? await AIR.Builder.readSourceInfo(main.url) : null;
    const t = E.es.title || '';
    const art = ((/^\[([^\]]+)\]/.exec(t) || [])[1] || '').split(',').map((x) => x.trim()).filter(Boolean);
    const head = t.replace(/^\[[^\]]*\]\s*/, '').split(/\s+-\s+|\s*\|\s*/)[0] || '';
    const chars = head.replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim()).filter(Boolean);
    const series = [...head.matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim());
    const vid = ((/\|\s*(.+)$/.exec(t) || [])[1] || '').trim();
    if (!info || (!info.artists.length && !info.characters.length && !info.title)) info = { artists: art, characters: chars, series, title: vid };
    const m = /Length and speed\[\/color\]\s*\n[\s\S]*?\*\*(\d+:\d{2}(?::\d{2})?)\*\*/.exec(E.es.raw || '');
    return { info, main, duration: m ? U.parseTime(m[1]) : 0 };
  }
  async function findAlts() {
    if (!E.es.raw) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    const btn = $('#btnEditAltFind');
    const video = E.coll ? Number($('#editAltVideo').value) || 0 : 0;
    if (E.coll && !video) { U.toast('Pick which video of the collection to search for (Video, above)', 'warn', 6000); $('#editAltVideo').focus(); return; }
    btn.disabled = true; btn.textContent = 'Reading the video post…';
    try {
      const { info, main, duration } = await altSearchInfo(video);
      if (!info.artists.length && !info.characters.length && !info.title) { U.toast('Couldn\'t tell the artist or characters from this topic. Paste links instead.', 'warn', 6000); return; }
      const ms = main ? siteOfUrl(main.url) : null;
      // Compare plays the topic's main source video next to the found one
      const compareMain = async () => { if (!main) return null; const v = await AIR.Builder.postVideo(main.url); return v ? { src: U.remoteUrl(v, main.url), label: `Main source: ${ms.site} #${ms.id}` } : null; };
      AIR.Builder.findAltSources({ info, duration, compareMain, current: video ? E.alts.filter((a) => a.video === video) : E.alts, main: ms ? { siteId: ms.siteId, id: ms.id, url: main.url } : {},
        onDone: async (list) => {
          const found = AIR.Builder.dedupeAlts(list.map((a) => ({ site: a.site, url: a.url, id: a.id, ...(a.labels && a.labels.length ? { labels: a.labels } : {}), ...(video ? { video } : {}) })));
          // a collection: only this video's change (the others keep theirs)
          E.alts = video ? [...E.alts.filter((a) => a.video !== video && !found.some((f) => f.url === a.url)), ...found] : found;
          renderAlts(); writeAlts();
          const ids = U.uniq(E.alts.map((a) => siteOfUrl(a.url).siteId).filter(Boolean));
          if (ids.length) { await AIR.Builder.ensureLogos(ids); writeAlts(); }
        } });
    } finally { btn.disabled = false; btn.textContent = 'Find other uploads…'; }
  }
  async function addAlt() {
    const url = $('#editAltUrl').value.trim();
    if (!/^https?:\/\//.test(url)) { U.toast('Paste a full link (https://…)', 'warn'); return; }
    if (!E.es.raw) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    const s = siteOfUrl(url);
    const video = E.coll ? Number($('#editAltVideo').value) || 0 : 0;
    if (E.coll && !video) { U.toast('Pick which video of the collection this upload is of (Video, above the link)', 'warn', 6000); $('#editAltVideo').focus(); return; }
    const had = E.alts.find((a) => a.url === s.url || AIR.Builder.altKey(a) === AIR.Builder.altKey(s));
    if (had) { U.toast(E.coll ? `That upload is already there, with ${vidName(had.video)}` : 'That video is already there', 'warn', 6000); return; }
    E.alts.push({ site: s.site, url: s.url, id: s.id, ...(video ? { video } : {}) });
    $('#editAltUrl').value = '';
    renderAlts(); writeAlts();
    // the site's logo, if it isn't saved yet (then the line is written again with it)
    if (s.siteId && AIR.Builder) { await AIR.Builder.ensureLogos([s.siteId]); writeAlts(); }
  }

  // ---------------------------------------------------------------- preview images and thumbnail
  // ![preview_1.webp|480x300](upload://…) and ![thumbnail.webp|200x140](upload://…) in the topic
  const imgRe = (stem) => new RegExp(`!\\[(${stem}[^|\\]]*)\\|(\\d+)x(\\d+)([^\\]]*)\\]\\(([^)\\s]+)\\)`, 'g');
  const PREV = 'preview_\\d+', THUMB = 'thumbnail';
  // the "Finding the video" picture: [![Site post 123|320x180](upload://…)](https://site/post/123)
  const SRC_PIC_RE = /\[!\[([^\]|]*\bpost\b[^\]|]*)\|(\d+)x(\d+)([^\]]*)\]\(([^)\s]+)\)\]\(/;
  function mediaInRaw(raw) {
    const all = (stem) => [...String(raw || '').matchAll(imgRe(stem))].map((m) => ({ name: m[1], w: Number(m[2]), h: Number(m[3]), src: m[5] }));
    const sp = SRC_PIC_RE.exec(String(raw || ''));
    return { previews: all(PREV), thumb: all(THUMB)[0] || null, sourcePic: sp ? { name: sp[1], w: Number(sp[2]), h: Number(sp[3]), src: sp[5] } : null };
  }
  // a topic that's up without a (working) Patreon post or download page: finish it from the Builder
  function renderFinish() {
    const row = $('#editFinishRow'), btn = $('#btnEditFinish');
    if (!row) return;
    const on = !!(E.es.topicId && E.es.raw);
    row.classList.toggle('hidden', !on);
    const noPt = on && !E.pt.postId && !($('#editPtUrl').value || '').trim() && !(E.record && E.record.ptUrl);
    btn.classList.toggle('needs', noPt);
    btn.textContent = noPt ? 'Make the Patreon post and download page…' : 'Make the Patreon post and download page again…';
  }
  async function finishPost() {
    if (!E.es.topicId) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    const esUrl = $('#editEsUrl').value.trim() || `https://discuss.eroscripts.com/t/${E.es.topicId}`;
    const btn = $('#btnEditFinish');
    btn.disabled = true;
    try {
      await AIR.Builder.finishPostForEdit({ esUrl, topicId: E.es.topicId, postId: E.es.postId, cat: E.es.cat, record: E.record,
        collection: /<summary>/.test(E.es.raw || '') || !!(E.record && E.record.collection) });
    } catch (err) { U.toast('Could not finish it in the Builder: ' + err.message, 'err', 8000); }
    finally { btn.disabled = false; }
  }
  // opens the post's video and draft in the Builder to make them again
  async function remake() {
    if (!E.es.topicId) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    const esUrl = $('#editEsUrl').value.trim() || `https://discuss.eroscripts.com/t/${E.es.topicId}`;
    const btn = $('#btnEditRemake');
    btn.disabled = true;
    try { await AIR.Builder.remakeForEdit({ esUrl, topicId: E.es.topicId, title: E.es.title, record: E.record }); }
    catch (err) { U.toast('Could not open it in the Builder: ' + err.message, 'err', 7000); }
    finally { btn.disabled = false; }
  }
  // the Builder sends the new files: they go in the topic text in place of the old ones
  // m: { topicId, esUrl, previews: [{ name, w, h, path }], previewMd, thumb, patreonImage }
  async function useMedia(m) {
    const B = AIR.Builder;
    if (m.topicId && String(E.es.topicId) !== String(m.topicId)) {
      $('#editEsUrl').value = m.esUrl || '';
      const rec = records.find((r) => esTopicId(r.esUrl) === String(m.topicId));
      $('#editPtUrl').value = rec ? rec.ptUrl || '' : '';
      await loadCurrent();
      if (String(E.es.topicId) !== String(m.topicId)) { U.toast('The topic couldn\'t be loaded here, so the new files weren\'t put in', 'err', 7000); return false; }
    }
    if (E.media) { E.es.raw = E.media.before; for (const n of E.media.names) delete E.uploads[n]; } // sent again: start from the text before the last ones
    const before = E.es.raw;
    let raw = before;
    const cur = mediaInRaw(raw);
    const names = [];
    if (m.previews && m.previews.length) {
      if (cur.previews.length === m.previews.length) {
        let i = 0;
        raw = raw.replace(imgRe(PREV), (all, name, w, h, rest) => { const n = m.previews[i++]; return `![${n.name}|${n.w}x${n.h}${rest}](${B.mediaSrc(n.name)})`; });
      } else if (cur.previews.length) {
        // a different number of clips: the preview block is written again (your layout setting)
        const lines = raw.split('\n');
        const isPrev = (l) => /!\[preview_\d+/.test(l);
        let a = lines.findIndex(isPrev), b = lines.length - 1 - lines.slice().reverse().findIndex(isPrev);
        if (a > 0 && /^\s*\[grid\]\s*$/.test(lines[a - 1])) a--;
        if (b < lines.length - 1 && /^\s*\[\/grid\]\s*$/.test(lines[b + 1])) b++;
        lines.splice(a, b - a + 1, m.previewMd);
        raw = lines.join('\n');
      } else {
        const h = raw.indexOf('### [color=#3ABEF9]Preview[/color]');
        const e = h < 0 ? -1 : raw.indexOf('\n', h);
        raw = e >= 0 ? raw.slice(0, e + 1) + m.previewMd + '\n' + raw.slice(e + 1) : m.previewMd + '\n\n' + raw;
      }
      m.previews.forEach((n) => { E.uploads[n.name] = n.path; names.push(n.name); });
    }
    if (m.thumb) {
      const n = m.thumb;
      const line = (rest = '') => `![${n.name}|${n.w}x${n.h}${rest}](${B.mediaSrc(n.name)})`;
      raw = cur.thumb ? raw.replace(imgRe(THUMB), (all, name, w, h, rest) => line(rest)) : `[details="Thumbnail"]\n${line()}\n[/details]\n` + raw;
      E.uploads[n.name] = n.path; names.push(n.name);
    }
    let sourcePic = null;
    if (m.sourcePic && cur.sourcePic) {
      const n = m.sourcePic;
      raw = raw.replace(SRC_PIC_RE, (all, alt, w, h, rest) => `[![${alt}|${n.w}x${n.h}${rest}](${B.mediaSrc(n.name)})](`);
      E.uploads[n.name] = n.path; names.push(n.name); sourcePic = n;
    } else if (m.sourcePic) U.toast('The topic has no "Finding the video" picture to swap, so the new one was left out', 'warn', 6000);
    E.media = { before, names, previews: m.previews || [], thumb: m.thumb || null, patreonImage: m.patreonImage || null, sourcePic };
    E.es.raw = raw;
    $('#editEsBody').value = raw;
    renderEditMedia(); refresh();
    const what = [E.media.previews.length ? `${E.media.previews.length} preview${E.media.previews.length === 1 ? '' : 's'}` : '', E.media.thumb ? 'the thumbnail' : '', E.media.sourcePic ? 'the video picture' : '', E.media.patreonImage ? 'the Patreon picture' : ''].filter(Boolean).join(', ');
    status(`New ${what} from the Builder. Check the preview on the right, then Save changes (step 4).`, 'ok');
    $('#editMediaCard').scrollIntoView({ block: 'start', behavior: 'smooth' });
    return true;
  }
  function undoMedia() {
    if (!E.media) return;
    E.es.raw = E.media.before;
    for (const n of E.media.names) delete E.uploads[n];
    E.media = null;
    $('#editEsBody').value = E.es.raw;
    renderEditMedia(); refresh();
  }
  function renderEditMedia() {
    const host = $('#editMediaList');
    if (!host) return;
    host.innerHTML = '';
    $('#btnEditMediaUndo').classList.toggle('hidden', !E.media);
    if (!E.es.raw) { host.appendChild(el('span', { class: 'muted small' }, 'Load a topic first.')); $('#editMediaCount').textContent = ''; return; }
    const B = AIR.Builder;
    const cur = mediaInRaw(E.media ? E.media.before : E.es.raw);
    const pic = (src, label, title) => el('figure', { class: 'edit-media-pic', title: title || label }, el('img', { src, alt: '', loading: 'lazy' }), el('figcaption', {}, label));
    const row = (head, items) => el('div', { class: 'edit-media-row' }, el('div', { class: 'k small' }, head), el('div', { class: 'edit-media-pics' }, ...items));
    const nowItems = [...(cur.thumb ? [pic(B.resolveSrc(cur.thumb.src), 'thumbnail', cur.thumb.name)] : []), ...cur.previews.map((p, i) => pic(B.resolveSrc(p.src), '#' + (i + 1), p.name)),
      ...(cur.sourcePic ? [pic(B.resolveSrc(cur.sourcePic.src), 'video picture', cur.sourcePic.name)] : [])];
    host.appendChild(row(E.media ? 'Before' : 'In the topic now', nowItems.length ? nowItems : [el('span', { class: 'muted small' }, 'No preview images found in the text.')]));
    if (E.media) {
      const items = [...(E.media.thumb ? [pic(U.mediaUrl(E.media.thumb.path) + '?v=' + Date.now(), 'thumbnail', E.media.thumb.path)] : []),
        ...E.media.previews.map((p, i) => pic(U.mediaUrl(p.path) + '?v=' + Date.now(), '#' + (i + 1), p.path)),
        ...(E.media.sourcePic ? [pic(U.mediaUrl(E.media.sourcePic.path) + '?v=' + Date.now(), 'video picture', E.media.sourcePic.path)] : []),
        ...(E.media.patreonImage ? [pic(U.mediaUrl(E.media.patreonImage.path) + '?v=' + Date.now(), 'Patreon', E.media.patreonImage.path)] : [])];
      host.appendChild(row('New (uploaded when you save)', items));
    }
    $('#editMediaCount').textContent = E.media ? 'new' : String(cur.previews.length + (cur.thumb ? 1 : 0));
  }

  // ---------------------------------------------------------------- "More of my scripts" pictures
  // the [grid] of earlier posts' pictures becomes a table, so EroScripts' click counts don't push
  // the pictures out of line (the counts stay)
  function lineUpRecent() {
    const raw = E.es.raw || '';
    const h = raw.search(/### \[color=#3ABEF9\]More of my/);
    if (h < 0) { U.toast('No "More of my scripts" section in this topic', 'warn'); return; }
    let end = raw.indexOf('\n### ', h + 5);
    for (const k of ['\n[center]More scripts on', '\n### ']) { const i = raw.indexOf(k, h + 5); if (i >= 0 && (end < 0 || i < end)) end = i; }
    if (end < 0) end = raw.length;
    // linked pictures, in a grid or in a table made before (where the size's | is written \|)
    const PIC = /\[!\[([^\]|\\]*)\\?\|(\d+)x(\d+)[^\]]*\]\(([^)\s]+)\)\]\(([^)\s]+)\)/g;
    const picsIn = (t) => [...t.matchAll(PIC)].map((m) => ({ alt: m[1], w: Number(m[2]), h: Number(m[3]), src: m[4], url: m[5] }));
    let a = raw.indexOf('[grid]', h), b = a < 0 ? -1 : raw.indexOf('[/grid]', a);
    let items = [];
    if (a >= 0 && b > a && a < end) { items = picsIn(raw.slice(a, b)); b += 7; }
    else {
      // a table: its lines (each starting with |) inside the section
      const sect = raw.slice(h, end);
      const m = /(^\|.*\n?)+/m.exec(sect.slice(sect.indexOf('\n') + 1));
      if (m) { a = h + sect.indexOf('\n') + 1 + m.index; b = a + m[0].replace(/\n$/, '').length; items = picsIn(raw.slice(a, b)); }
    }
    if (!items.length) { U.toast('No linked pictures found in that section', 'warn'); return; }
    const table = AIR.Builder.recentTable(items);
    if (raw.slice(a, b) === table) { U.toast('Those pictures are already lined up', 'info'); return; }
    const before = raw.slice(0, a).replace(/\n*$/, '\n\n'), after = raw.slice(b).replace(/^\n*/, '\n\n');
    E.es.raw = before + table + after;
    $('#editEsBody').value = E.es.raw;
    refresh();
    U.toast(`Lined up ${items.length} picture${items.length === 1 ? '' : 's'}: check the preview, then Save changes`, 'ok', 5000);
  }

  // ---------------------------------------------------------------- added scripts
  const FS = () => AIR.Funscript;
  const slugify = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'script';
  async function addScripts() {
    if (!E.es.raw) { U.toast('Load the EroScripts topic first', 'warn'); return; }
    const p = await api.openFiles({ title: 'Funscripts to add to this post', filters: [{ name: 'Funscript', extensions: ['funscript'] }] });
    for (const path of p || []) {
      if (E.added.some((f) => f.path === path)) continue;
      try {
        const parsed = FS().parse(await api.readText(path));
        const d = FS().describeFile(path, '');
        const name = U.basename(path);
        const stem = U.stripExt(name);
        const label = d.axis !== 'stroke' ? FS().AXIS_LABEL[d.axis] || d.axis : (/\(([^)]+)\)/.exec(stem) || [])[1] || d.variant || stem;
        const f = { path, name, label, note: '', axis: d.axis, actions: parsed.actions, stats: FS().stats(parsed.actions), es: [], pt: [], saved: false };
        await makeGraph(f);
        E.added.push(f);
        E.uploads[name] = path;
      } catch (err) { U.toast('Could not read ' + U.basename(path) + ': ' + err.message, 'err'); }
    }
    renderAdded(); applyAdded();
  }
  // its speed line (the Builder's look), saved in the settings folder
  async function makeGraph(f) {
    const B = AIR.Builder;
    const settings = B.getSettings(), info = B.getAppInfo();
    const sg = settings.speedGraph || { width: 690, height: 64 };
    const dur = f.actions.length ? f.actions[f.actions.length - 1].at / 1000 : 60;
    const smoothSec = Math.min(4, Math.max(0.5, dur / 150));
    const top = Math.max(0, ...AIR.Gfx.speedProfile(f.actions, dur, 400, smoothSec));
    if (f.graph && f.graph.name) delete E.uploads[f.graph.name];
    const name = `speed_added_${slugify(U.stripExt(f.name))}_${slugify(f.label)}.png`;
    const out = U.join(info.userData, 'edit-media', String(E.es.topicId || 'topic'), name);
    const r = await AIR.Render.exportSpeedLine(f.actions, dur, out, sg.width, sg.height,
      { title: `${FS().AXIS_LABEL[f.axis] || f.axis} · ${f.label}`, file: f.name, tint: 3 + E.added.indexOf(f) + (E.added.includes(f) ? 0 : E.added.length), scaleMax: Math.max(60, top * 1.08), smoothSec });
    f.graph = { path: r.path, name, w: r.w, h: r.h };
    E.uploads[name] = r.path;
  }
  // the text each added script puts in the topic and the Patreon post
  function snippets(f) {
    const B = AIR.Builder;
    const st = f.stats;
    const free = String(E.es.cat) !== '15';
    const ax = f.axis !== 'stroke' ? `${FS().AXIS_LABEL[f.axis] || f.axis} · ` : '';
    const label = String(f.label || f.name).replace(/[[\]]/g, '');
    const speed = `**${label}**${f.note ? ': ' + f.note : ''}\n${ax}**${U.fmtTime(st.durationSec)}** · ${st.actions} actions · avg ${st.avgSpeed} u/s · peak ${st.maxSpeed} u/s\n![${label} speed line|${f.graph.w}x${f.graph.h}](${B.mediaSrc(f.graph.name)})\n`;
    const dl = free
      // the file link becomes EroScripts' file card; the Download picture above the files already points at it
      ? `**${label}**\n${f.note ? `[size=2]${f.note}[/size]\n` : ''}[${f.name}](${B.mediaSrc(f.name)})\n`
      : `[size=2]**${label}:** ${f.note || 'also included'}[/size]\n`;
    if (B.dlButtonsIn) for (const b of B.dlButtonsIn(dl)) if (b.path) E.uploads[b.name] = b.path;
    const pt = `<p><strong>${U.esc(label)}:</strong> ${U.esc(f.note || 'also included')}</p>`;
    return { speed, dl, pt };
  }
  // puts each added script's text in (or swaps its old text for the new after a name or note change)
  function applyAdded() {
    let raw = E.es.raw || '', html = E.pt.html || '';
    const sectEnd = (head) => { const a = raw.indexOf(head); if (a < 0) return -1; const b = raw.indexOf('\n### ', a + head.length); return b < 0 ? raw.length : b + 1; };
    for (const f of E.added) {
      if (f.saved) continue;
      const s = snippets(f);
      const [oldSpeed, oldDl] = f.es;
      // the speed block: at the end of Length and speed
      if (oldSpeed && raw.includes(oldSpeed)) raw = raw.replace(oldSpeed, s.speed);
      else {
        let at = sectEnd('Length and speed[/color]');
        if (at >= 0) {
          const ln = raw.indexOf('\nThe script files run from', raw.indexOf('Length and speed[/color]'));
          if (ln >= 0 && ln < at) at = ln + 1;
          raw = raw.slice(0, at).replace(/\n*$/, '\n\n') + s.speed + '\n' + raw.slice(at);
        }
      }
      // the download part: the file under Script files (free), a line under Get the script (paid)
      if (oldDl && raw.includes(oldDl)) raw = raw.replace(oldDl, s.dl);
      else if (String(E.es.cat) !== '15') {
        const head = ['Script files[/color]', 'Download Funscripts[/color]', 'Download Funscript[/color]', 'Download[/color]'].find((h) => raw.includes(h)) || 'Script files[/color]';
        let at = sectEnd(head);
        const ps = raw.slice(raw.indexOf(head)).search(/\n(\[size=2\])?Also posted on Patreon:/);
        if (raw.indexOf(head) >= 0 && ps >= 0 && (at < 0 || raw.indexOf(head) + ps < at)) at = raw.indexOf(head) + ps + 1;
        if (at >= 0) raw = raw.slice(0, at).replace(/\n*$/, '\n\n') + s.dl + '\n' + raw.slice(at);
      } else {
        const g = raw.indexOf('Get the script[/color]');
        const c = g >= 0 ? raw.indexOf('[/center]', g) : -1;
        if (c >= 0) raw = raw.slice(0, c) + s.dl + raw.slice(c);
      }
      f.es = [s.speed, s.dl];
      // Patreon: one line above the note about the video
      if (E.pt.postId || html) {
        if (f.pt[0] && html.includes(f.pt[0])) html = html.replace(f.pt[0], s.pt);
        else {
          const v = html.search(/<p[^>]*>(?:(?!<\/p>)[\s\S])*?The video comes from/);
          html = v >= 0 ? html.slice(0, v) + s.pt + html.slice(v) : html + s.pt;
        }
        f.pt = [s.pt];
      }
    }
    E.es.raw = raw; E.pt.html = html;
    $('#editEsBody').value = raw; $('#editPtBody').value = html;
    refresh();
  }
  function removeAdded(f) {
    let raw = E.es.raw, html = E.pt.html;
    for (const t of f.es) if (t) raw = raw.replace(t + '\n', '').replace(t, '');
    for (const t of f.pt) if (t) html = html.replace(t, '');
    E.es.raw = raw.replace(/\n{3,}/g, '\n\n'); E.pt.html = html;
    delete E.uploads[f.name]; if (f.graph) delete E.uploads[f.graph.name];
    E.added = E.added.filter((x) => x !== f);
    $('#editEsBody').value = E.es.raw; $('#editPtBody').value = html;
    renderAdded(); refresh();
  }
  function renderAdded() {
    const host = $('#editAddList');
    host.innerHTML = '';
    for (const f of E.added) {
      const label = el('input', { value: f.label, placeholder: 'Name in the post, e.g. PLAPS 600', disabled: f.saved });
      const note = el('input', { value: f.note, placeholder: 'Note, e.g. "For the upload with the 20 s intro"', disabled: f.saved });
      label.addEventListener('change', async () => { f.label = label.value.trim() || f.name; await makeGraph(f); applyAdded(); renderAdded(); });
      note.addEventListener('input', () => { f.note = note.value.trim(); applyAdded(); });
      host.appendChild(el('div', { class: 'edit-add' + (f.saved ? ' posted' : '') },
        el('div', { class: 'head' }, el('span', { class: 'mono ellipsis', title: f.path }, f.name),
          el('span', { class: 'muted small' }, `${U.fmtTime(f.stats.durationSec)} · peak ${f.stats.maxSpeed} u/s${f.saved ? ' · saved' : ''}`),
          f.saved ? null : el('button', { class: 'btn ghost tiny', title: 'Take it out again', onclick: () => removeAdded(f) }, '×')),
        el('div', { class: 'grid2' }, el('label', {}, 'Name', label), el('label', {}, 'Note', note)),
        f.graph ? el('img', { src: U.mediaUrl(f.graph.path) + '?v=' + Date.now(), alt: '' }) : null));
    }
    const n = E.added.filter((f) => !f.saved).length;
    $('#editAddCount').textContent = n ? `${n} to upload` : '';
  }

  // ---------------------------------------------------------------- badges (theme, sub-badges, stroke style)
  const badgesChanged = () => !!E.badgesOrig && JSON.stringify(E.badges) !== JSON.stringify(E.badgesOrig);
  function setBadges(next) {
    const B = AIR.Builder;
    const prev = E.badges.theme;
    E.badges = next;
    if (E.es.raw && B && B.applyBadgesToTopic) { E.es.raw = B.applyBadgesToTopic(E.es.raw, next, prev); $('#editEsBody').value = E.es.raw; }
    renderEditBadges(); refresh(); renderPageNote();
  }
  // the page's badges (MegaNavy lists them) as ids, and whether they differ from this post's
  function postBadgeIds() {
    const p = AIR.Builder.badgesPayloadFor(E.badges);
    return { theme: p.theme ? p.theme.id : '', subs: p.subs.map((x) => x.id), stroke: p.stroke ? p.stroke.id : '' };
  }
  function pageBadgesOff() {
    if (!E.page || !E.page.badges || !E.badgesOrig || !AIR.Builder) return false;
    const a = E.page.badges, b = postBadgeIds();
    return (a.theme || '') !== b.theme || (a.stroke || '') !== b.stroke || (a.subs || []).join(',') !== b.subs.join(',');
  }
  // only the badges, to the picked page (its files, title and tier stay; no UPDATE! mark)
  async function sendPageBadges() {
    const B = AIR.Builder, d = E.page;
    if (!d) return;
    const mn = B.getSettings().meganavy;
    const bp = B.badgesPayloadFor(E.badges);
    const btn = $('#btnEditPageBadges');
    if (btn) btn.disabled = true;
    const r = await api.meganavyDropBadges({ url: mn.url, token: mn.token, id: d.id, badges: bp.theme || bp.subs.length || bp.stroke ? bp : {} });
    if (!r.ok) { status('the download site: ' + r.error, 'bad'); if (btn) btn.disabled = false; return; }
    d.badges = r.ids || postBadgeIds();
    status(r.badges ? 'download page: badges set. Its badge pages show it now.' : 'download page: badges taken off.', 'ok');
    renderPageNote();
  }
  function renderEditBadges() {
    const host = $('#editBadges');
    const B = AIR.Builder;
    if (!host || !B || !B.themeList) return;
    host.innerHTML = '';
    if (!E.original) { host.appendChild(el('div', { class: 'muted small' }, 'Load a post first.')); return; }
    const b = E.badges;
    const sel = el('select', {}, el('option', { value: '' }, 'No theme'), ...B.themeList().map((t) => el('option', { value: t.id, selected: b.theme === t.id }, B.themeLabel(t))));
    sel.addEventListener('change', () => setBadges({ ...b, theme: sel.value }));
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Theme'), sel));
    const on = new Set(b.subs || []);
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Sub-badges'), el('span', { class: 'muted small' }, 'click to add or remove')));
    host.appendChild(el('div', { class: 'badge-chips' }, ...B.subList().map((x) => el('button', { class: 'badge-chip' + (on.has(x.id) ? ' on' : ''), style: { '--bc': x.color },
      onclick: () => { const list = (b.subs || []).filter((id) => id !== x.id); if (!on.has(x.id)) list.push(x.id); setBadges({ ...b, subs: list }); } }, B.subLabel(x)))));
    const st = b.stroke || 'none';
    host.appendChild(el('div', { class: 'badge-row' }, el('b', {}, 'Strokes'),
      el('div', { class: 'segmented small' }, ...[['full', `${B.STROKE_STYLES.full.emoji} Full strokes`], ['accurate', `${B.STROKE_STYLES.accurate.emoji} Motion-accurate`], ['none', 'No badge']].map(([v, txt]) =>
        el('button', { class: st === v ? 'active' : '', onclick: () => setBadges({ ...b, stroke: v === 'none' ? null : v }) }, txt)))));
    host.appendChild(el('div', { class: 'muted small' }, badgesChanged()
      ? `Saving puts them in the topic (under its title, the headings in the theme's color), on the download page${E.page ? '' : ' (pick the page below)'} and in the post library.`
      : 'The topic shows these now. Change them and save to update the topic, the download page and the post library.'));
  }

  // ---------------------------------------------------------------- the download page
  async function loadPages() {
    const B = AIR.Builder;
    const sel = $('#editPage');
    sel.innerHTML = '';
    E.drops = []; E.page = null;
    if (!B || !B.meganavyReady()) { sel.appendChild(el('option', { value: '' }, 'MegaNavy isn\'t set up (Settings › MegaNavy)')); $('#editPageNote').textContent = ''; return; }
    const mn = B.getSettings().meganavy;
    const r = await api.meganavyDrops({ url: mn.url, token: mn.token });
    if (!r.ok) { sel.appendChild(el('option', { value: '' }, 'Couldn\'t reach MegaNavy')); $('#editPageNote').textContent = r.error; return; }
    E.drops = r.drops || [];
    const rec = E.record && E.record.page;
    const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const titles = [rec && rec.title, E.pt.title, E.es.title, E.record && E.record.title].filter(Boolean).map(norm);
    const match = (rec && rec.gateUrl && E.drops.find((d) => d.url === rec.gateUrl)) || E.drops.find((d) => titles.includes(norm(d.title)));
    sel.appendChild(el('option', { value: '' }, 'Don\'t update a page'));
    E.drops.forEach((d, i) => sel.appendChild(el('option', { value: String(i), selected: d === match }, `${d.title} · ${d.min_cents ? '$' + (d.min_cents / 100).toFixed(0) + ' and up' : 'free'} · ${d.mode === 'mega' ? 'MEGA' : 'Pi'}`)));
    pickPage();
  }
  function pickPage() {
    const v = $('#editPage').value;
    E.page = v === '' ? null : E.drops[Number(v)] || null;
    renderPageNote();
  }
  function renderPageNote() {
    const note = $('#editPageNote');
    if (!note) return;
    note.textContent = E.page ? `${E.page.url} (page ${E.page.id}; its EroScripts link: ${pageEsUrl() || 'none'})` : ((E.drops || []).length ? 'No page picked: saving won\'t touch the download site.' : '');
    if (pageBadgesOff()) {
      note.appendChild(el('div', { class: 'warn' }, 'The page\'s badges differ from this post\'s. Save sends them, or ',
        el('button', { class: 'btn ghost small', id: 'btnEditPageBadges', title: 'Only the badges: the page, its files and the topic stay as they are', onclick: sendPageBadges }, 'Send the badges to the page')));
    }
  }
  // the EroScripts link the page was made with (MegaNavy finds the page by it)
  function pageEsUrl() {
    const rec = E.record;
    if (rec && rec.page && rec.page.esUrl) return rec.page.esUrl;
    if (rec && rec.esUrl && esTopicId(rec.esUrl) === String(E.es.topicId)) return rec.esUrl;
    const v = $('#editEsUrl').value.trim().replace(/[?#].*$/, '');
    const m = /^(https:\/\/discuss\.eroscripts\.com\/t\/[^/]+\/\d+)/.exec(v);
    return m ? m[1] : v;
  }
  // sends the video sources and the added scripts to the page (its title, tier and mode stay)
  // versions: the other versions with their pictures ([] would clear them; left out, the page keeps its own)
  async function updatePage(log, files, altsChanged, withBadges, versions) {
    const B = AIR.Builder;
    if (!E.page) { if (B.meganavyReady()) log('the download site: no page picked, so it wasn\'t updated.', 'warn'); return; }
    const mn = B.getSettings().meganavy;
    const d = E.page;
    const onPi = d.mode !== 'mega';
    log(`Updating the download page${altsChanged ? ' (video sources)' : ''}${versions ? ` (${versions.length - 1} other version picture${versions.length === 2 ? '' : 's'})` : ''}${withBadges ? ' (badges)' : ''}${files.length && onPi ? `, adding ${files.map((f) => f.name).join(', ')}` : ''}`);
    // badges: the new set, or {} to take them off the page
    const bp = withBadges ? B.badgesPayloadFor(E.badges) : null;
    const badges = bp ? (bp.theme || bp.subs.length || bp.stroke ? bp : {}) : undefined;
    // a collection: each video's card has its own sources, so the whole collection goes (from its collection.json);
    // without one, the page's sources are left as they are
    let sources = B.meganavySourcesFor(mainSource(E.es.raw), E.alts), collection;
    if (E.coll) {
      sources = undefined;
      if (altsChanged) {
        const doc = B.collectionWithAlts ? await B.collectionWithAlts(E.record, E.alts).catch(() => null) : null;
        if (doc && doc.count === E.coll.length) { sources = doc.sources; collection = doc.items; log(`Each video's other uploads are in its card on the page (and in the collection's file: ${doc.count} videos).`); }
        else log(doc ? `The collection's file has ${doc.count} videos and the topic ${E.coll.length}, so the page's video cards weren't changed (only the topic).` : 'The collection\'s file (collection.json in its post folder) wasn\'t found, so the page\'s video cards weren\'t changed (only the topic).', 'warn');
      }
    }
    const r = await api.meganavyCreate({ url: mn.url, token: mn.token, dropId: d.id, title: d.title, minCents: d.min_cents, tier: '', price: '', mode: d.mode,
      eroscriptsUrl: pageEsUrl(), sources, collection, files: onPi ? files.map((f) => f.path) : [], badges, versions });
    if (!r.ok) { log('the download site: ' + r.error, 'bad'); return; }
    if (r.updated && withBadges && r.badges != null) d.badges = postBadgeIds();
    if (r.updated && versions && E.verPics) E.verPics.mnSent = true;
    if (!r.updated) log(`the download site made a NEW page (${r.url}) instead of updating ${d.url}: the EroScripts link didn't match the one it was made with. Delete the new one in the MegaNavy dashboard and add the files there.`, 'bad');
    else log(`download page updated: ${r.url}${r.sources ? `, ${r.sources} video source${r.sources > 1 ? 's' : ''}` : ''}${versions ? (r.versions != null ? `, ${Math.max(0, r.versions - 1)} other version picture${r.versions === 2 ? '' : 's'} (Pick your version)` : ' (this MegaNavy doesn\'t take version pictures: Update MegaNavy)') : ''}${withBadges ? (r.badges != null ? (r.badges ? ', badges set' : ', badges taken off') : ' (this MegaNavy doesn\'t know badges yet: Update MegaNavy)') : ''}`, withBadges && r.badges == null ? 'warn' : 'ok');
  }
  // a copy of the added scripts in the post's MEGA folder (when MEGA is in use)
  async function megaCopy(log, files) {
    const B = AIR.Builder;
    const st = B.getSettings();
    const paid = String(E.es.cat) === '15';
    const rec = E.record && E.record.page;
    const pageOnMega = E.page && E.page.mode === 'mega';
    if (!pageOnMega && !(paid || (st.mega && st.mega.backupFree))) return;
    const folder = (rec && rec.megaFolder) || B.megaFolderFor(E.es.title);
    log(`Copying ${files.length} script(s) to the MEGA folder ${folder}`);
    const m = await api.megaUpload({ dir: (st.mega && st.mega.cmdDir) || '', folder, files: files.map((f) => f.path), linkFor: 'backup' });
    if (!m.ok) log('MEGA copy skipped: ' + m.error + (pageOnMega ? ' The page hands out the MEGA folder, so add the files there by hand.' : ''), pageOnMega ? 'bad' : 'warn');
    else log('In the MEGA folder too.', 'ok');
  }


  function fromBuilder() {
    const B = AIR.Builder;
    if (!B) return;
    // as it's really posted (no PENDING-… stand-ins), with the files it points at, so saving uploads them
    const b = B.buildLive ? B.buildLive() : B.buildPosts();
    for (const u of B.uploadList ? B.uploadList() : []) if (u && u.placeholder && u.path && u.placeholder.startsWith('upload://pending/')) E.uploads[decodeURIComponent(u.placeholder.slice(17))] = u.path;
    const missing = B.missingUploads ? B.missingUploads(b.esMarkdown) : [];
    const S = B.getState();
    const settings = B.getSettings();
    if (!E.original) E.original = JSON.parse(JSON.stringify({ es: E.es, pt: E.pt }));
    E.es.title = b.titles.es;
    E.es.cat = settings.esCategories[S.post.mode].id;
    E.es.tags = b.tagInfo.final.slice();
    E.es.raw = b.esMarkdown;
    if (B.currentBadges) { E.badges = B.currentBadges(); if (!E.badgesOrig) E.badgesOrig = { theme: '', subs: [], stroke: null }; renderEditBadges(); }
    E.pt.title = b.titles.pt;
    E.pt.aud = S.post.mode === 'paid' ? 'paid' : 'public';
    E.pt.html = b.ptHtml;
    if (!E.es.topicId && !E.pt.postId) E.original = JSON.parse(JSON.stringify({ es: E.es, pt: E.pt })); // nothing live loaded: this is the starting point
    fillFields();
    reparseAlts();
    if (missing.length) status(`Copied from the Builder tab, but these aren't made yet, so saving would stop: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}. Render them in the Builder, then copy again.`, 'err');
    else status('Copied from the Builder tab. Saving uploads the new pictures and files it points at.', 'ok');
  }

  function fillFields() {
    $('#editEsTitle').value = E.es.title;
    $('#editEsCat').value = String(E.es.cat);
    $('#editEsBody').value = E.es.raw;
    $('#editPtTitle').value = E.pt.title;
    $('#editPtAud').value = E.pt.aud;
    $('#editPtBody').value = E.pt.html;
    const m = MEGA_RE.exec(E.pt.html || '');
    $('#editMegaOld').value = m ? m[0] : '';
    refresh();
  }

  function renderTags() {
    const host = $('#editEsTags');
    host.innerHTML = '';
    const req = AIR.ES_REQUIRED_GROUPS || {};
    E.es.tags.forEach((t) => host.appendChild(el('span', { class: 'chip plain on' + (Object.values(req).flat().includes(t) ? ' req' : '') }, t,
      el('button', { class: 'x', title: 'Remove', onclick: () => { E.es.tags = E.es.tags.filter((x) => x !== t); refresh(); } }, '×'))));
    const missing = Object.entries(req).filter(([, list]) => !E.es.tags.some((t) => list.includes(t))).map(([g]) => g);
    $('#editEsCount').textContent = `${E.es.tags.length} tags${missing.length ? ' · missing: ' + missing.join(', ') : ''}`;
  }

  function changes() {
    const o = E.original;
    const out = [];
    if (!o) return out;
    // lines added or taken out (moved lines don't count)
    const lines = (a, b) => {
      const count = (t) => { const m = new Map(); for (const l of String(t || '').split('\n')) m.set(l, (m.get(l) || 0) + 1); return m; };
      const A = count(a), Bv = count(b);
      let n = 0;
      for (const [l, c] of Bv) n += Math.max(0, c - (A.get(l) || 0));
      for (const [l, c] of A) n += Math.max(0, c - (Bv.get(l) || 0));
      return n;
    };
    {
      if (o.es.title !== E.es.title) out.push('EroScripts title changed');
      if (String(o.es.cat) !== String(E.es.cat)) out.push(`EroScripts category ${o.es.cat} → ${E.es.cat}`);
      const add = E.es.tags.filter((t) => !o.es.tags.includes(t)), rem = o.es.tags.filter((t) => !E.es.tags.includes(t));
      if (add.length || rem.length) out.push(`Tags: ${add.length ? '+' + add.join(' +') : ''}${rem.length ? ' -' + rem.join(' -') : ''}`);
      const n = lines(o.es.raw, E.es.raw);
      if (n) out.push(`EroScripts post: ${n} line(s) changed`);
    }
    {
      const add = E.alts.filter((a) => !E.altsOrig.some((x) => x.url === a.url)), rem = E.altsOrig.filter((a) => !E.alts.some((x) => x.url === a.url));
      if (add.length || rem.length) out.push(`Other uploads: ${add.map((a) => '+' + a.site).join(' ')}${rem.length ? ' ' + rem.map((a) => '-' + a.site).join(' ') : ''}`);
      const nf = E.added.filter((f) => !f.saved);
      if (nf.length) out.push(`Added scripts: ${nf.map((f) => f.name).join(', ')}`);
      if (badgesChanged()) {
        const B = AIR.Builder, b = E.badges;
        const t = B.themeList().find((x) => x.id === b.theme);
        const names = [t ? t.name : '', ...B.subList().filter((x) => (b.subs || []).includes(x.id)).map((x) => x.name), b.stroke ? B.STROKE_STYLES[b.stroke].name : ''].filter(Boolean);
        out.push(`Badges: ${names.length ? names.join(', ') : 'none'} (topic, download page, post library)`);
      }
      if (E.media) out.push(`New media: ${[E.media.previews.length ? E.media.previews.length + ' preview(s)' : '', E.media.thumb ? 'thumbnail' : '', E.media.sourcePic ? 'video picture' : '', E.media.patreonImage ? 'Patreon picture (swapped by hand)' : ''].filter(Boolean).join(', ')}`);
    }
    {
      if (o.pt.title !== E.pt.title) out.push('Patreon title changed');
      if (o.pt.aud !== E.pt.aud) out.push(`Patreon audience ${o.pt.aud} → ${E.pt.aud}`);
      const n = lines(o.pt.html, E.pt.html);
      if (n) out.push(`Patreon post: ${n} line(s) changed`);
    }
    return out;
  }

  function refresh() {
    renderTags();
    // previews
    const resolve = (src) => {
      if (src.startsWith('upload://pending/')) { const n = decodeURIComponent(src.slice(17)); return E.uploads[n] ? U.mediaUrl(E.uploads[n]) : AIR.Builder ? AIR.Builder.resolveSrc(src) : ''; }
      // files already on EroScripts: read with your EroScripts login
      if (src.startsWith('upload://')) return AIR.Builder ? AIR.Builder.resolveSrc(src) : U.esUploadUrl(src);
      return src;
    };
    const html = AIR.Markdown.render(E.es.raw || '', resolve);
    const paid = String(E.es.cat) === '15';
    $('#editEsPreview').innerHTML = `
      <div class="es-meta">
        <h1 class="es-title">${esc(E.es.title || 'Untitled')}</h1>
        <span class="es-cat"><i style="background:#e45735"></i>Scripts</span><span class="es-cat"><i style="background:${paid ? '#ffb547' : '#3ccf91'}"></i>${paid ? 'Paid Scripts' : 'Free Scripts'}</span>
        <div class="es-tags">${E.es.tags.map((t) => `<span class="es-tag">${esc(t)}</span>`).join('')}</div>
      </div>
      <div class="es-post"><div class="es-avatar">${U.esc(String((AIR.Builder && AIR.Builder.getSettings && AIR.Builder.getSettings().creator) || 'You').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'YOU')}</div><div><div class="es-body">${html || '<p class="muted">Load a topic or copy from the Builder tab.</p>'}</div></div></div>`;
    const body = /<\w+[^>]*>/.test(E.pt.html || '') ? E.pt.html : AIR.Markdown.render(E.pt.html || '', (s) => s);
    $('#editPtPreview').innerHTML = `
      <div class="pt-inner">
        <span class="pt-lock ${E.pt.aud === 'paid' ? 'paid' : 'public'}">${E.pt.aud === 'paid' ? '🔒 Paid members only' : '🌐 Public'}</span>
        <div class="pt-title">${esc(E.pt.title || 'Untitled')}</div>
        <div class="pt-body">${body || '<p style="color:#777">Load a Patreon post or copy from the Builder tab.</p>'}</div>
      </div>`;
    const ch = changes();
    const host = $('#editChanges');
    host.innerHTML = '';
    if (!E.original) host.appendChild(el('div', { class: 'warn' }, 'Nothing loaded yet'));
    else if (!ch.length) host.appendChild(el('div', { class: 'ok' }, 'No changes'));
    ch.forEach((c) => host.appendChild(el('div', { class: 'warn diff-line' }, c)));
  }

  // the Patreon post changed here? (title, audience or text); if not, its editor isn't opened
  function ptChanged() {
    const o = E.original && E.original.pt;
    if (!o || !E.pt.postId) return false;
    const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    return norm(o.title) !== norm(E.pt.title) || o.aud !== E.pt.aud || norm(o.html) !== norm(E.pt.html);
  }
  async function saveLive(box, close) {
    const ptDirty = ptChanged();
    const media = E.media;
    const ptPic = media && media.patreonImage;
    box.innerHTML = '';
    box.appendChild(el('h2', {}, 'Saving changes'));
    const out = el('div', { class: 'post-log' });
    box.appendChild(out);
    const log = (t, cls = '') => out.appendChild(el('div', { class: 'post-log-line ' + cls }, t));
    const actions = el('div', { class: 'modal-actions' });
    box.appendChild(actions);
    const unsent = E.added.filter((f) => !f.saved);
    const labOf = (a) => (a.labels || []).join(', ');
    const altsChanged = E.alts.length !== E.altsOrig.length || E.alts.some((a) => !E.altsOrig.some((x) => x.url === a.url && labOf(x) === labOf(a) && (x.video || 0) === (a.video || 0)));
    let esOk = !E.es.topicId;
    if (E.es.topicId && AIR.Builder.dlButtonsReady) await AIR.Builder.dlButtonsReady();
    if (E.es.topicId) {
      // new files in the text (added scripts, their speed lines, site logos) are uploaded first
      if (AIR.Builder.dlButtonsReady) await AIR.Builder.dlButtonsReady();
      const uploads = [...Object.entries(E.uploads).map(([n, p]) => ({ placeholder: AIR.Builder.mediaSrc(n), path: p })), ...AIR.Builder.altLogoUploads(E.alts)];
      const r = await api.esEdit({ topicId: E.es.topicId, postId: E.es.postId, title: E.es.title, categoryId: Number(E.es.cat), tags: E.es.tags, raw: E.es.raw, uploads, editReason: 'Updated with Paidscripts Posts' });
      if (r.ok) {
        // the text now has the real upload links, so it's the new starting point
        if (r.raw) { E.es.raw = r.raw; $('#editEsBody').value = r.raw; }
        if (E.verPics) { E.verPics.before = E.es.raw; E.verPics.names = []; } // (pictures sent again later start from the saved text)
        for (const f of E.added) { f.es = f.es.map((x) => { let y = x; for (const [ph, short] of Object.entries(r.uploads || {})) y = y.split(ph).join(short); return y; }); }
        E.uploads = {};
        log('EroScripts topic saved.', 'ok');
        esOk = true;
        if (media) {
          log(`New pictures in the topic: ${[media.previews.length ? media.previews.length + ' preview(s)' : '', media.thumb ? 'thumbnail' : '', media.sourcePic ? 'video picture' : ''].filter(Boolean).join(', ') || 'none'}.`, 'ok');
          // the post library shows the new thumbnail under "More scripts" in later posts
          if (media.thumb && E.record) {
            try {
              const rec = records.find((x) => x.id === E.record.id) || E.record;
              const old = rec.thumbPath;
              rec.thumbPath = await api.libraryStoreThumb(media.thumb.path, rec.id + '_' + Date.now().toString(36));
              rec.thumbUpload = (r.uploads || {})[AIR.Builder.mediaSrc(media.thumb.name)] || null;
              if (old && old !== rec.thumbPath) await api.libraryRemoveThumb(old).catch(() => {});
              await saveLibrary();
              log('Post library: thumbnail updated.', 'ok');
            } catch (err) { log('Post library thumbnail not updated: ' + err.message, 'warn'); }
          }
          E.media = null;
          renderEditMedia();
        }
      } else log('EroScripts: ' + r.error, 'bad');
    }
    // badges go along when they changed here, or when the page's differ from the post's
    const bChanged = badgesChanged() || pageBadgesOff();
    // new version pictures go to the download page as well (its "Pick your version" buttons)
    const versChanged = !!(E.verPics && E.verPics.mnVersions && E.verPics.mnVersions.length && !E.verPics.mnSent);
    if (esOk && (altsChanged || unsent.length || bChanged || versChanged)) await updatePage(log, unsent, altsChanged || versChanged, bChanged, versChanged ? E.verPics.mnVersions : undefined);
    // the post library keeps them (for the "More …" sections of later posts)
    if (esOk && bChanged) {
      const rec = E.record && (records.find((x) => x.id === E.record.id) || E.record);
      if (rec) { rec.theme = E.badges.theme || ''; rec.subs = (E.badges.subs || []).slice(); rec.stroke = E.badges.stroke || null; await saveLibrary(); log('Post library: badges saved.', 'ok'); }
      else log('Post library: this post isn\'t in it, so its badges are only in the topic and on the page (Save links to list adds it).', 'warn');
    }
    if (esOk && unsent.length) await megaCopy(log, unsent);
    if (esOk) {
      unsent.forEach((f) => { f.saved = true; });
      E.altsOrig = E.alts.map((a) => ({ ...a, labels: (a.labels || []).slice() }));
      E.badgesOrig = JSON.parse(JSON.stringify(E.badges));
      E.original = JSON.parse(JSON.stringify({ es: E.es, pt: E.pt }));
      renderEditBadges(); renderPageNote();
      renderAdded();
    }
    if (E.pt.postId && !ptDirty && !ptPic) log('Patreon post: nothing changed in it, so it was left as it is.', 'ok');
    if (E.pt.postId && (ptDirty || ptPic)) {
      if (ptDirty) api.copy(E.pt.html.replace(/<[^>]+>/g, ''), E.pt.html);
      const r = await api.patreonOpen(`https://www.patreon.com/posts/${encodeURIComponent(E.pt.postId)}/edit`);
      if (r && r.ok === false) log('Patreon: ' + r.error, 'bad');
      else if (ptDirty) log('Patreon: the post\'s editor is open and the new text is on the clipboard. Select the old text, paste, and save it there.', 'warn');
      else log('Patreon: the post\'s editor is open (its text is unchanged).', 'warn');
      if (ptPic) {
        log(`Patreon picture: remove the old picture in the editor and drag in the new one, ${ptPic.path}, then save.`, 'warn');
        actions.appendChild(el('button', { class: 'btn ghost', onclick: () => api.showItem(ptPic.path) }, 'Show the new picture'));
      }
      if (ptDirty) {
        actions.appendChild(el('button', { class: 'btn ghost', onclick: () => api.copy(E.pt.title) }, 'Copy title'));
        actions.appendChild(el('button', { class: 'btn ghost', onclick: () => api.copy(E.pt.html.replace(/<[^>]+>/g, ''), E.pt.html) }, 'Copy text again'));
      }
    }
    actions.appendChild(el('button', { class: 'btn primary', onclick: () => { close(); refresh(); } }, 'Close'));
  }

  function save() {
    const ch = changes();
    const B = AIR.Builder;
    const appInfo = B ? B.getAppInfo() : { postingLocked: true };
    const box = $('#modalBox');
    box.innerHTML = '';
    const input = el('input', { placeholder: 'Type EDIT to confirm', style: { width: '100%', fontSize: '15px', textAlign: 'center' } });
    const go = el('button', { class: 'btn primary', disabled: true }, appInfo.postingLocked ? 'Run dry run' : 'Save changes');
    input.addEventListener('input', () => { go.disabled = input.value.trim().toUpperCase() !== 'EDIT'; });
    const close = () => $('#modal').classList.add('hidden');
    box.appendChild(el('h2', {}, 'Save changes to live posts'));
    box.appendChild(el('div', { class: 'confirm-dest' },
      el('span', { class: 'k' }, 'EroScripts'), el('span', {}, E.es.topicId ? `topic ${E.es.topicId} (post ${E.es.postId || '?'})` : 'not loaded: skipped'),
      el('span', { class: 'k' }, 'Patreon'), el('span', {}, E.pt.postId ? (ptChanged() ? `post ${E.pt.postId} (its editor opens for you to paste the new text${E.media && E.media.patreonImage ? ' and swap the picture' : ''})` : E.media && E.media.patreonImage ? `post ${E.pt.postId} (its editor opens for you to swap the picture)` : `post ${E.pt.postId}: no changes, left as it is`) : 'not loaded: skipped'),
      el('span', { class: 'k' }, 'Changes'), el('span', {}, ch.length ? ch.join(' · ') : 'none')));
    if (appInfo.postingLocked) box.appendChild(el('div', { class: 'banner warn' }, 'Posting is locked in this build. Confirming only saves a dry-run file with exactly what would be sent.'));
    else box.appendChild(el('div', { class: 'banner danger' }, 'This changes the live EroScripts topic. For Patreon, the app opens the post\'s editor and copies the new text for you to paste and save.'));
    box.appendChild(input);
    box.appendChild(el('div', { class: 'modal-actions' }, el('button', { class: 'btn ghost', onclick: close }, 'Cancel'), go));
    go.addEventListener('click', async () => {
      go.disabled = true;
      if (!appInfo.postingLocked) { saveLive(box, close); return; }
      const payload = {
        action: 'edit', createdAt: new Date().toISOString(),
        target: [E.es.topicId ? 'eroscripts' : null, E.pt.postId ? 'patreon' : null].filter(Boolean).join('+') || 'none',
        outputDir: null,
        eroscripts: E.es.topicId ? { topicId: E.es.topicId, postId: E.es.postId, title: E.es.title, categoryId: Number(E.es.cat), tags: E.es.tags, raw: E.es.raw, editReason: 'Updated with Paidscripts Posts' } : null,
        patreon: E.pt.postId ? { postId: E.pt.postId, title: E.pt.title, audience: E.pt.aud, html: E.pt.html } : null,
        changes: ch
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

  async function rememberLinks() {
    const esUrl = $('#editEsUrl').value.trim(), ptUrl = $('#editPtUrl').value.trim();
    if (!esUrl && !ptUrl) return;
    const title = E.es.title || E.pt.title || esUrl || ptUrl;
    records = records.filter((r) => !(r.esUrl === esUrl && r.ptUrl === ptUrl));
    records.unshift({ id: Date.now().toString(36), title, esUrl, ptUrl, mode: String(E.es.cat) === '15' ? 'paid' : 'free', postedAt: new Date().toISOString() });
    await saveLibrary();
    U.toast('Saved to the posted items list', 'ok');
  }

  async function saveLibrary() {
    await api.saveRecords(records);
    await loadRecords();
    if (AIR.Builder && AIR.Builder.reloadLibrary) AIR.Builder.reloadLibrary();
  }

  function renderLibrary() {
    const host = $('#libList');
    if (!host) return;
    host.innerHTML = '';
    $('#libCount').textContent = records.length ? `${records.filter((r) => r.mode === 'free').length} free · ${records.filter((r) => r.mode === 'paid').length} paid` : '';
    if (!records.length) { host.appendChild(el('div', { class: 'muted small' }, 'Empty. Use "Add to post library" in the Builder once a topic is up, or "Save links to list" here.')); return; }
    records.forEach((r) => {
      const mode = el('select', {}, el('option', { value: 'free', selected: r.mode === 'free' }, 'Free'), el('option', { value: 'paid', selected: r.mode === 'paid' }, 'Paid'));
      mode.addEventListener('change', async () => { r.mode = mode.value; await saveLibrary(); });
      const img = el('img', { src: r.thumbPath ? U.mediaUrl(r.thumbPath) : '', alt: '' });
      host.appendChild(el('div', { class: 'lib-item' }, img,
        el('div', {}, el('div', { class: 't', title: r.title }, r.title || 'Untitled'),
          el('div', { class: 'small muted' }, r.postedAt ? new Date(r.postedAt).toLocaleDateString() : '', ' · ',
            r.esUrl ? el('a', { href: '#', onclick: (e) => { e.preventDefault(); api.openExternal(r.esUrl); } }, 'topic') : 'no topic link'),
          el('div', { class: 'row' }, mode,
            AIR.Builder && AIR.Builder.editRecordBadges ? el('button', { class: 'btn ghost small', title: 'Its theme and sub-badges: later posts with the same ones show it in their "More …" sections', onclick: () => AIR.Builder.editRecordBadges(r, async () => { await saveLibrary(); }) }, 'Badges…') : null),
          AIR.Builder && AIR.Builder.recordBadgeText && AIR.Builder.recordBadgeText(r) ? el('div', { class: 'small muted' }, AIR.Builder.recordBadgeText(r)) : null),
        el('div', { class: 'acts' },
          el('button', { class: 'btn ghost small', onclick: async () => {
            const p = await api.openFiles({ title: 'Pick a thumbnail', filters: [{ name: 'Images', extensions: ['webp', 'gif', 'png', 'jpg', 'jpeg'] }] });
            if (!p.length) return;
            r.thumbPath = await api.libraryStoreThumb(p[0], r.id + '_' + Date.now().toString(36));
            r.thumbUpload = null;
            await saveLibrary();
          } }, 'Thumbnail…'),
          el('button', { class: 'btn ghost small', onclick: () => { $('#editEsUrl').value = r.esUrl || ''; $('#editPtUrl').value = r.ptUrl || ''; loadCurrent(); } }, 'Edit'),
          el('button', { class: 'btn ghost small', onclick: async () => {
            if (AIR.Builder && !(await AIR.Builder.confirmBox('Remove from library?', `"${r.title}" stops showing in new posts. The post itself is not touched.`, 'Remove', 'Cancel'))) return;
            if (r.thumbPath) await api.libraryRemoveThumb(r.thumbPath);
            records = records.filter((x) => x !== r);
            await saveLibrary();
          } }, 'Remove'))));
    });
  }

  function init() {
    const bind = (id, fn) => $(id).addEventListener('input', () => { fn($(id).value); refresh(); });
    bind('#editEsTitle', (v) => { E.es.title = v; });
    bind('#editEsBody', (v) => { E.es.raw = v; });
    $('#editEsBody').addEventListener('change', reparseAlts);
    bind('#editPtTitle', (v) => { E.pt.title = v; });
    bind('#editPtBody', (v) => { E.pt.html = v; });
    $('#editEsCat').addEventListener('change', (e) => { E.es.cat = Number(e.target.value); refresh(); });
    $('#editPtAud').addEventListener('change', (e) => { E.pt.aud = e.target.value; refresh(); });
    const addTag = () => { const t = U.slug($('#editAddTag').value); $('#editAddTag').value = ''; if (t && !E.es.tags.includes(t)) { E.es.tags.push(t); refresh(); } };
    $('#btnEditAddTag').addEventListener('click', addTag);
    $('#editAddTag').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTag(); });
    $('#btnEditLoad').addEventListener('click', loadCurrent);
    $('#btnEditFromBuilder').addEventListener('click', fromBuilder);
    $('#btnEditSave').addEventListener('click', save);
    $('#btnEditAltAdd').addEventListener('click', addAlt);
    $('#btnEditAltFind').addEventListener('click', findAlts);
    $('#btnEditFindRecs').addEventListener('click', findRecs);
    $('#editAltUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') addAlt(); });
    $('#btnEditAddScripts').addEventListener('click', addScripts);
    $('#btnEditRemake').addEventListener('click', remake);
    $('#btnEditVerPics').addEventListener('click', makeVersionPics);
    $('#btnEditFinish').addEventListener('click', finishPost);
    $('#btnEditRecentTable').addEventListener('click', lineUpRecent);
    $('#btnEditDlBox').addEventListener('click', upgradeDownload);
    $('#btnEditAttach').addEventListener('click', attachDownload);
    $('#btnEditCollBtns').addEventListener('click', addCollBtns);
    $('#btnEditZip').addEventListener('click', addZip);
    $('#btnEditTierBtn').addEventListener('click', useTierButton);
    $('#btnEditCollBtnsRedo').addEventListener('click', addCollBtns);
    $('#editEsBody').addEventListener('change', () => { renderDlFix(); renderCollFix(); renderZipFix(); renderTierFix(); });
    $('#btnEditMediaUndo').addEventListener('click', undoMedia);
    $('#editPage').addEventListener('change', pickPage);
    $('#btnEditPageReload').addEventListener('click', loadPages);
    // posts made before their download page: swap the raw MEGA link (and its label) for the page
    $('#btnEditUsePage').addEventListener('click', () => {
      if (!E.page) { U.toast('Pick the post\'s download page above first', 'warn'); return; }
      const re = new RegExp(MEGA_RE.source, 'g');
      const n = (E.pt.html.match(re) || []).length + (E.es.raw.match(re) || []).length;
      if (!n) { U.toast('No MEGA link in the Patreon text or the topic', 'warn'); return; }
      const swap = (t) => t.replace(re, E.page.url).split('Funscript files (Mega)').join('Download page (sign in with Patreon)');
      E.pt.html = swap(E.pt.html); E.es.raw = swap(E.es.raw);
      $('#editPtBody').value = E.pt.html; $('#editEsBody').value = E.es.raw;
      $('#editMegaOld').value = '';
      refresh();
      U.toast(`Replaced ${n} MEGA link(s) with ${E.page.url}`, 'ok');
    });
    $('#btnEditMegaSwap').addEventListener('click', () => {
      const a = $('#editMegaOld').value.trim(), b = $('#editMegaNew').value.trim();
      if (!a || !b) { U.toast('Fill in both Mega links', 'warn'); return; }
      const n = (E.pt.html.split(a).length - 1) + (E.es.raw.split(a).length - 1);
      if (!n) { U.toast('That link is not in either post', 'warn'); return; }
      E.pt.html = E.pt.html.split(a).join(b);
      E.es.raw = E.es.raw.split(a).join(b);
      $('#editPtBody').value = E.pt.html; $('#editEsBody').value = E.es.raw;
      $('#editMegaOld').value = b; $('#editMegaNew').value = '';
      refresh();
      U.toast(`Replaced ${n} time(s)`, 'ok');
    });
    const rs = $('#editRecSearch');
    rs.addEventListener('input', renderRecSearch);
    rs.addEventListener('focus', renderRecSearch);
    rs.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { rs.value = ''; renderRecSearch(); }
      if (e.key === 'Enter') { const h = recMatches(rs.value)[0]; if (h) openRecord(h.i); }
    });
    $('#btnEditOpenRecord').addEventListener('click', () => {
      const r = records[Number($('#editRecords').value)];
      if (!r) return;
      $('#editEsUrl').value = r.esUrl || ''; $('#editPtUrl').value = r.ptUrl || '';
      loadCurrent();
    });
    const remember = el('button', { class: 'btn ghost small', title: 'Keep these links in the Posted items list', onclick: rememberLinks }, 'Save links to list');
    $('#btnEditFromBuilder').after(remember);
    loadRecords();
    refresh();
  }

  AIR.Edit = { init, esTopicId, ptPostId, useMedia, useVersions };
})(window.AIR);
