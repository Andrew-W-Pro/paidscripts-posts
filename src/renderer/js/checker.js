// Checker tab: paste a video's link to see whether it already has topics on
// EroScripts (yours and other scripters'), and find other uploads of the video
// (the same picker as the Builder and Edit tabs), say to pick a different main source.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;
  const { $, el } = U;
  const api = window.api;
  const B = () => AIR.Builder;

  let C = { url: '', hit: null, video: '', duration: 0, alts: [], running: 0, local: null, cands: [] };
  const settings = () => B().getSettings();
  const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  const info = () => ({ title: $('#chkTitle').value.trim(), artists: list($('#chkArtists').value), characters: list($('#chkChars').value), series: [] });
  function status(msg, kind) { const s = $('#chkStatus'); s.textContent = msg || ''; s.className = 'status ' + (kind || ''); }
  function siteOf(url) {
    const hit = AIR.Sites.fromUrl(url, settings().sites || []);
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
    return { hit, site: hit ? hit.site.name : host, id: hit ? hit.id : '', siteId: hit ? hit.siteId : '' };
  }

  // ---------------------------------------------------------------- the video
  // opts.local: a video file of yours this link was found from (its name is the post ID)
  async function check(url, opts = {}) {
    url = String(url || $('#chkUrl').value || '').trim();
    C.local = opts.local || null;
    if (!opts.local) { C.cands = []; renderCands(); }
    if (!/^https?:\/\//i.test(url)) { status('Paste the link to the video\'s post (https://…).', 'err'); return; }
    $('#chkUrl').value = url;
    const run = ++C.running;
    const s = siteOf(url);
    C = { ...C, url, hit: s.hit, video: '', duration: 0, alts: C.url === url ? C.alts : [] };
    $('#chkTitle').value = ''; $('#chkArtists').value = ''; $('#chkChars').value = '';
    renderVideo(null, null, s);
    renderAlts();
    if (!s.hit) status(`${s.site || 'That site'} isn't one of your sites (Settings › Source sites), so its tags can't be read. Type the title, artists or characters below, then search.`, 'err');
    else status(`Reading ${s.site} #${s.id}…`, 'busy');
    const [inf, pic] = await Promise.all([
      s.hit ? B().readSourceInfo(url).catch(() => null) : null,
      api.postPicture(url).then((r) => (r && r.ok ? r.picture : '')).catch(() => '')
    ]);
    if (run !== C.running) return;
    if (inf) {
      $('#chkTitle').value = inf.title || '';
      $('#chkArtists').value = (inf.artists || []).join(', ');
      $('#chkChars').value = (inf.characters || []).join(', ');
    }
    renderVideo(pic, null, s);
    if (s.hit) status(inf ? `Read ${s.site} #${s.id}${inf.artists.length || inf.characters.length ? '' : ' (no artist or character tags found: add them below if you know them)'}.` : `Couldn't read ${s.site} #${s.id} (the site may need you to log in under Accounts). Type what you know below.`, inf ? 'ok' : 'err');
    $('#chkWords').value = queries().join('; ');
    searchEs();
    // the video itself (for its length, the other-uploads search and Compare)
    B().postVideo(url).then((v) => { if (run === C.running && v) { C.video = v; renderVideo(pic, v, s); } }).catch(() => {});
  }
  function renderVideo(pic, video, s) {
    const host = $('#chkVideo');
    host.innerHTML = '';
    if (!C.url) { host.appendChild(el('div', { class: 'muted small' }, 'Paste a link above and click Check.')); return; }
    let media;
    if (C.local || video) {
      media = el('video', { src: C.local ? U.mediaUrl(C.local) : U.remoteUrl(video, C.url), controls: true, muted: true, preload: 'metadata' });
      media.muted = true;
      media.addEventListener('loadedmetadata', () => { C.duration = media.duration || 0; lenNote.textContent = C.duration ? U.fmtTime(C.duration) + ' long' : ''; });
    } else media = pic ? el('img', { src: U.remoteUrl(pic, C.url), alt: '' }) : el('div', { class: 'alt-noimg' }, 'reading…');
    const lenNote = el('span', { class: 'muted small' }, C.duration ? U.fmtTime(C.duration) + ' long' : '');
    host.appendChild(el('div', { class: 'chk-video' }, media,
      el('div', { class: 'chk-video-meta' },
        el('div', {}, el('b', {}, s.site || 'Unknown site'), s.id ? el('span', { class: 'muted' }, ` #${s.id}`) : null),
        C.local ? el('div', { class: 'muted small ellipsis', title: C.local }, 'Playing your file: ' + U.basename(C.local)) : null,
        lenNote,
        el('a', { href: '#', class: 'small mono ellipsis', title: C.url, onclick: (e) => { e.preventDefault(); api.openExternal(C.url); } }, C.url),
        el('div', { class: 'row small' },
          el('button', { class: 'btn ghost small', onclick: () => api.openExternal(C.url) }, 'Open the post'),
          s.hit ? el('button', { class: 'btn ghost small', title: 'Make this the main source of the video loaded in the Builder', onclick: () => useInBuilder(C.url) }, 'Use as the Builder\'s source') : null))));
  }
  function useInBuilder(url) {
    const S = B().getState();
    if (!S.files.video && !S.files.funscripts.length) { U.toast('Load the video in the Builder first, then use this', 'warn', 5000); return; }
    [...document.querySelectorAll('.tab')].find((t) => t.dataset.tab === 'builder').click();
    $('#pasteUrl').value = url;
    $('#btnUseUrl').click();
  }

  // ---------------------------------------------------------------- EroScripts topics
  // the video's post IDs (this one and the other uploads), its title, artist + character
  function queries() {
    const q = [];
    if (C.hit && C.hit.id) q.push(String(C.hit.id));
    for (const a of C.alts) if (a.id) q.push(String(a.id));
    const i = info();
    if (i.title) q.push(i.title);
    const art = i.artists[0], ch = i.characters[0];
    if (art && ch) q.push(`${art} ${ch}`); else if (ch || art) q.push(ch || art);
    return U.uniq(q.map((x) => String(x).trim()).filter((x) => x.length >= 3)).slice(0, 8);
  }
  async function searchEs() {
    const qs = $('#chkWords').value.split(';').map((x) => x.trim()).filter((x) => x.length >= 3);
    const host = $('#chkResults'), verdict = $('#chkVerdict');
    host.innerHTML = '';
    if (!qs.length) { verdict.className = 'chk-verdict'; verdict.textContent = 'Nothing to search for yet: check a link, or type words to search (3 letters or more, separate searches with ;).'; return; }
    const btn = $('#btnChkSearch');
    btn.disabled = true;
    verdict.className = 'chk-verdict busy';
    try {
      const { list, failed, cats } = await B().searchEsTopics(qs, { includeOwn: true, onStatus: (t) => { verdict.textContent = t; } });
      const own = list.filter((x) => x.own).length, others = list.length - own;
      if (!list.length) {
        verdict.className = 'chk-verdict ' + (failed ? 'bad' : 'ok');
        verdict.textContent = failed ? `Couldn't search EroScripts (${failed}). Log in on the Accounts tab.` : 'No EroScripts topics found for this video. Nobody seems to have scripted it yet (open the results of a few more searches to be sure).';
        return;
      }
      verdict.className = 'chk-verdict ' + (others ? 'warn' : 'ok');
      verdict.textContent = `${list.length} topic${list.length === 1 ? '' : 's'} found: ${others} by other scripters${own ? `, ${own} yours` : ''}. The ones matching the most searches are first; open them to check it's the same video.`;
      for (const { t, hits, author, own: mine } of list) {
        const url = B().esTopicUrlOf(t);
        const thumb = t.image_url || (t.thumbnails && t.thumbnails[0] && t.thumbnails[0].url) || '';
        const cat = cats[t.category_id] || '';
        host.appendChild(el('div', { class: 'alt-item' + (mine ? ' mine' : '') },
          thumb ? el('img', { src: B().esImg(thumb), loading: 'lazy' }) : el('div', { class: 'alt-noimg' }, 'no picture'),
          el('div', { class: 'alt-meta' },
            el('div', { class: 'alt-text small' }, el('b', {}, t.title || t.fancy_title || 'Topic ' + t.id), mine ? el('span', { class: 'badge done' }, 'yours') : null),
            el('div', { class: 'muted small' }, [cat, author ? 'by ' + author : '', t.created_at ? String(t.created_at).slice(0, 10) : ''].filter(Boolean).join(' · ')),
            (t.tags || []).length ? el('div', { class: 'muted small ellipsis' }, (t.tags || []).map((x) => (typeof x === 'string' ? x : x.name)).slice(0, 8).join(', ')) : null,
            el('div', { class: 'muted small' }, `matched: ${hits.join(', ')}`),
            el('div', { class: 'row small' },
              el('button', { class: 'btn ghost small', onclick: () => api.openExternal(url) }, 'Open'),
              el('button', { class: 'btn ghost small', title: 'Copy the topic link', onclick: () => { api.copy(url); U.toast('Link copied', 'ok'); } }, 'Copy link')))));
      }
    } finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- other uploads
  function findAlts() {
    if (!C.url) { U.toast('Check a video link first', 'warn'); return; }
    const i = info();
    if (!i.artists.length && !i.characters.length && !i.title) { U.toast('Add the title, an artist or a character first: the search uses them', 'warn', 6000); return; }
    const s = siteOf(C.url);
    B().findAltSources({ info: i, duration: C.duration || 0, current: C.alts, main: { siteId: s.siteId, id: s.id, url: C.url },
      compareMain: async () => {
        if (C.local) return { src: U.mediaUrl(C.local), label: 'Your file (' + U.basename(C.local) + ')' };
        const v = C.video || (await B().postVideo(C.url).catch(() => ''));
        return v ? { src: U.remoteUrl(v, C.url), label: `${s.site} #${s.id}` } : null;
      },
      onDone: (picked) => {
        C.alts = picked.map((a) => ({ site: a.site || siteOf(a.url).site, url: a.url, id: a.id || siteOf(a.url).id }));
        renderAlts();
        // the other uploads' IDs are searched on EroScripts too
        const q = U.uniq([...$('#chkWords').value.split(';').map((x) => x.trim()).filter(Boolean), ...C.alts.map((a) => String(a.id || '')).filter((x) => x.length >= 3)]);
        $('#chkWords').value = q.join('; ');
        if (C.alts.length) searchEs();
      } });
  }
  function addAlt() {
    const u = $('#chkAltUrl').value.trim();
    if (!/^https?:\/\//i.test(u)) { U.toast('Paste a link to another upload (https://…)', 'warn'); return; }
    const s = siteOf(u);
    const k = B().altKey({ url: u, id: s.id });
    if (C.alts.some((a) => a.url === u || B().altKey(a) === k) || u === C.url || B().altKey({ url: C.url }) === k) { $('#chkAltUrl').value = ''; U.toast('That video is already in the list', 'info'); return; }
    C.alts.push({ site: s.site, url: u, id: s.id });
    $('#chkAltUrl').value = '';
    renderAlts();
  }
  function renderAlts() {
    const host = $('#chkAltList');
    host.innerHTML = '';
    $('#chkAltCount').textContent = C.alts.length ? String(C.alts.length) : '';
    if (!C.alts.length) { host.appendChild(el('span', { class: 'muted small' }, C.url ? 'None picked yet.' : 'Check a video link first.')); return; }
    C.alts.forEach((a, i) => host.appendChild(el('div', { class: 'chk-alt' },
      el('a', { href: '#', title: a.url, onclick: (e) => { e.preventDefault(); api.openExternal(a.url); } }, `${a.site}${a.id ? ' #' + a.id : ''}`),
      el('span', { class: 'muted small mono ellipsis' }, a.url),
      el('div', { class: 'row small' },
        el('button', { class: 'btn ghost tiny', title: 'Check this upload instead (it becomes the main one here; the current one moves to this list)', onclick: () => makeMain(i) }, 'Make it the main'),
        siteOf(a.url).hit ? el('button', { class: 'btn ghost tiny', title: 'Make this the main source of the video loaded in the Builder', onclick: () => useInBuilder(a.url) }, 'Use in the Builder') : null,
        el('button', { class: 'btn ghost tiny', onclick: () => { api.copy(a.url); U.toast('Link copied', 'ok'); } }, 'Copy'),
        el('button', { class: 'link', title: 'Remove', onclick: () => { C.alts.splice(i, 1); renderAlts(); } }, '×')))));
  }
  // swap: the picked upload is checked as the main video, the old main joins the other uploads
  function makeMain(i) {
    const a = C.alts[i];
    const old = siteOf(C.url);
    const rest = C.alts.filter((_, k) => k !== i);
    if (C.url) rest.unshift({ site: old.site, url: C.url, id: old.id });
    C.alts = rest;
    C.url = a.url; // keeps the list (check() resets it only for a new link)
    check(a.url, C.local ? { local: C.local } : {}); // your file (if any) is still the same video
  }

  // ---------------------------------------------------------------- a video file of yours
  // its name is the post ID (as for the Builder): the site it most likely comes from is checked,
  // the other sites with the same ID pattern are offered as buttons
  const VIDEO_EXT = ['mp4', 'webm', 'mkv', 'mov', 'm4v'];
  async function pickFile() {
    const p = await api.openFiles({ title: 'A video (its file name is the post ID)', filters: [{ name: 'Video', extensions: VIDEO_EXT }] });
    if (p && p[0]) checkFile(p[0]);
  }
  function checkFile(path) {
    const cands = AIR.Sites.detect(path, settings().sites || []).slice(0, 5);
    C.cands = cands.map((c) => ({ url: c.url, site: c.site.name, id: c.id, why: c.why }));
    C.local = path;
    if (!cands.length) {
      C.cands = [];
      renderCands(path);
      status(`${U.basename(path)}: its name doesn't match any of your sites' post ID patterns (Settings › Source sites). Paste the post's link instead.`, 'err');
      return;
    }
    C.url = '';
    check(cands[0].url, { local: path }); // (sets C.url right away)
    renderCands(path);
  }
  function renderCands(path) {
    const host = $('#chkCands');
    if (!host) return;
    host.innerHTML = '';
    if (!path && !C.cands.length) return;
    host.appendChild(el('span', { class: 'muted small' }, `${U.basename(path || C.local || '')}${C.cands.length > 1 ? ' could be:' : C.cands.length ? ' is:' : ''}`));
    C.cands.forEach((c) => host.appendChild(el('button', { class: 'btn small' + (c.url === C.url ? ' primary' : ' ghost'), title: c.why, onclick: () => { const lp = C.local || path; C.url = ''; check(c.url, { local: lp }); renderCands(lp); } }, `${c.site} #${c.id}`)));
  }

  function init() {
    $('#btnChkCheck').addEventListener('click', () => { C.url = ''; check(); });
    $('#chkUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { C.url = ''; check(); } });
    $('#btnChkFile').addEventListener('click', pickFile);
    // drop a video on the card
    const card = $('#chkUrl').closest('.card');
    card.addEventListener('dragover', (e) => { if ([...(e.dataTransfer.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); card.classList.add('drop-on'); } });
    card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('drop-on'); });
    card.addEventListener('drop', (e) => {
      card.classList.remove('drop-on');
      const f = [...(e.dataTransfer.files || [])][0];
      if (!f) return;
      e.preventDefault(); e.stopPropagation();
      const p = api.pathForFile(f);
      if (p && VIDEO_EXT.includes(U.ext(p))) checkFile(p); else U.toast('Drop a video file (its name is the post ID)', 'warn');
    });
    $('#btnChkSearch').addEventListener('click', searchEs);
    $('#chkWords').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchEs(); });
    $('#btnChkWordsReset').addEventListener('click', () => { $('#chkWords').value = queries().join('; '); searchEs(); });
    $('#btnChkAltFind').addEventListener('click', findAlts);
    $('#btnChkAltAdd').addEventListener('click', addAlt);
    $('#chkAltUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') addAlt(); });
    renderVideo(null, null, {});
    renderAlts();
  }

  AIR.Checker = { init, check, checkFile };
})(window.AIR);
