// The quick EroScripts check window (right-click a video › "Check for an EroScripts post").
// The main window does the work (it reads the video's post and searches EroScripts with your
// login) and sends each step here: busy, clear (no topic yet), posted, maybe, nosite or error.
(function () {
  const api = window.api;
  const $ = (s) => document.querySelector(s);
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : String(c));
    return n;
  };
  let last = null;

  const MARK = { clear: '✓', posted: '✕', maybe: '?', nosite: '?', error: '!', busy: '' };
  const TITLE = {
    clear: 'No post yet',
    posted: 'Already posted',
    maybe: 'Maybe posted',
    nosite: 'Which site is it from?',
    error: 'Couldn\'t check',
    busy: 'Checking…'
  };

  function render(d) {
    last = d;
    document.title = `${TITLE[d.state] || 'EroScripts check'} · ${d.name || ''}`;
    $('#file').textContent = d.name || '';
    $('#file').title = d.file || '';
    // the site and post ID (pick another and check again when it guessed wrong or couldn't tell)
    const src = $('#src');
    src.innerHTML = '';
    if (d.sites && d.sites.length) {
      const sel = el('select', { title: 'The site this video comes from' },
        el('option', { value: '' }, 'Pick the site…'),
        ...d.sites.map((s) => el('option', { value: s.id, selected: s.id === d.siteId }, s.name)));
      const id = el('input', { value: d.id || d.guessId || '', placeholder: 'post ID', title: 'The video\'s post ID on that site' });
      const go = el('button', { class: d.state === 'nosite' ? 'primary' : '', onclick: () => {
        if (!sel.value) { sel.focus(); return; }
        if (!id.value.trim()) { id.focus(); return; }
        api.qcRetry({ siteId: sel.value, id: id.value.trim() });
      } }, d.state === 'nosite' ? 'Check' : 'Check again');
      id.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
      src.append(el('span', { class: 'muted' }, 'Site'), sel, el('span', { class: 'muted' }, '#'), id, go);
      if ((d.cands || []).length > 1) src.append(el('span', { class: 'muted' }, ' also could be: '), ...d.cands.filter((c) => !(c.siteId === d.siteId && String(c.id) === String(d.id))).map((c) =>
        el('button', { title: 'Check it as this site\'s post', onclick: () => api.qcRetry({ siteId: c.siteId, id: c.id }) }, `${c.site} #${c.id}`)));
      if (d.url) src.append(el('button', { title: d.url, onclick: () => api.openExternal(d.url) }, 'Open the post ↗'));
    }
    // search by the title's words (a file saved under its title, e.g. from Rule34Video)
    const kw = $('#kw');
    kw.innerHTML = '';
    const words = el('input', { value: d.words || '', placeholder: 'words from the title…', title: 'Searched on Rule34Video for its post (then checked as usual), else on EroScripts as they are' });
    const kgo = el('button', { class: d.state === 'nosite' ? 'primary' : '', onclick: () => { if (!words.value.trim()) { words.focus(); return; } api.qcRetry({ words: words.value.trim() }); } }, 'Search by keywords');
    words.addEventListener('keydown', (e) => { if (e.key === 'Enter') kgo.click(); });
    kw.append(el('span', { class: 'muted' }, 'Keywords'), words, kgo);
    // the verdict
    $('#verdict').className = 'verdict ' + d.state;
    $('#mark').textContent = MARK[d.state] || '';
    $('#vt').textContent = TITLE[d.state] || '';
    $('#vs').textContent = d.text || '';
    $('#info').textContent = d.info || '';
    // the topics found
    const lists = $('#lists');
    lists.innerHTML = '';
    const topics = d.topics || [];
    const strong = topics.filter((t) => t.strong), weak = topics.filter((t) => !t.strong);
    const card = (t) => el('div', { class: 'topic' + (t.strong ? ' strong' : '') },
      t.thumb ? el('img', { src: t.thumb, alt: '', loading: 'lazy' }) : el('div', { class: 'noimg' }, 'no picture'),
      el('div', {},
        el('div', { class: 'tt' }, t.title, t.own ? el('span', { class: 'yours' }, 'yours') : null),
        el('div', { class: 'tm' }, [t.cat, t.author ? 'by ' + t.author : '', t.date].filter(Boolean).join(' · ')),
        el('div', { class: 'tm' }, 'matched: ' + (t.hits || []).join(', ')),
        el('div', { class: 'acts' },
          el('button', { onclick: () => api.openExternal(t.url) }, 'Open ↗'),
          el('button', { onclick: () => { api.copy(t.url); } }, 'Copy link'))));
    if (strong.length) { lists.append(el('div', { class: 'sect' }, strong.length === 1 ? 'Its topic' : 'Its topics')); lists.append(el('div', { class: 'topics' }, ...strong.map(card))); }
    if (weak.length) { lists.append(el('div', { class: 'sect' }, d.state === 'posted' ? 'Also found (open to check)' : 'Might be the same video (open to check)')); lists.append(el('div', { class: 'topics' }, ...weak.map(card))); }
  }

  api.onQcUpdate(render);
  $('#btnClose').addEventListener('click', () => window.close());
  $('#btnOpen').addEventListener('click', () => api.qcOpenInTopics());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
  api.qcLast().then((d) => { if (d && !last) render(d); });
})();
