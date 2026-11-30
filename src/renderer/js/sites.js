// Source-site detection from the file name, page extractors, and
// normalization of scraped data into one shape.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;

  // ---------------------------------------------------------------------------
  // Detection. Returns ranked candidates [{site, id, url, score, why}].
  // ---------------------------------------------------------------------------
  function detect(filePath, sites) {
    const base = U.stripExt(U.basename(filePath)).replace(/\.(roll|pitch|twist|surge|sway|valve|suck|vib|lube|stroke|L[0-2]|R[0-2]|V[0-1])$/i, '');
    const folders = U.dirname(filePath).toLowerCase().split(/[\\/]/);
    const out = [];
    for (const site of sites) {
      if (site.enabled === false) continue;
      let re;
      try { re = new RegExp(site.idPattern); } catch { continue; }
      const m = re.exec(base);
      if (!m) continue;
      const id = m[1] || m[0];
      let score = site.priority || 0;
      const why = ['file name matches ' + site.name + ' ID pattern'];
      const hint = (site.folderHints || []).find((h) => folders.some((f) => f.includes(String(h).toLowerCase())));
      if (hint) { score += 100; why.push('folder name contains "' + hint + '"'); }
      out.push({ siteId: site.id, site, id, url: site.urlTemplate.replace('{id}', encodeURIComponent(id)), score, why: why.join(', ') });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  // Parse a pasted URL back to a site + id (manual override).
  function fromUrl(url, sites) {
    try {
      const u = new URL(url);
      for (const site of sites) {
        if (!u.hostname.endsWith(site.host.replace(/^www\./, ''))) continue;
        const tpl = new URL(site.urlTemplate.replace('{id}', '__ID__'));
        let id = null;
        const qp = [...tpl.searchParams.entries()].find(([, v]) => v === '__ID__');
        if (qp) id = u.searchParams.get(qp[0]);
        else {
          const tplParts = tpl.pathname.split('/');
          const parts = u.pathname.split('/');
          const idx = tplParts.indexOf('__ID__');
          if (idx >= 0) id = parts[idx] || parts[parts.length - 1];
        }
        // a link to a post page (post/{id}) keeps only its path: extras like
        // "?&pr=5&d=1164929" are just how you got there, not part of the post
        const clean = qp ? url : u.origin + u.pathname;
        if (id) return { siteId: site.id, site, id, url: clean, score: 999, why: 'from pasted URL' };
      }
    } catch { /* not a URL */ }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Extractor scripts. They run inside the loaded page (read-only) and return
  // { ready: true, ... } once the data is on screen, or null to keep waiting.
  // ---------------------------------------------------------------------------
  // Finds the post's parent and child posts on the page (the same video in
  // other versions, e.g. different outfits): their IDs, links and preview
  // pictures. Read-only, runs inside the extractor.
  const RELATED_JS = `
      const here = (location.pathname.match(/\\/posts\\/(?:show\\/)?([A-Za-z0-9]+)/) || [])[1] || '';
      const related = [], seenRel = new Set();
      const addRel = (a, kind) => {
        const href = a.getAttribute('href') || '';
        const m = /\\/posts\\/(?:show\\/)?([A-Za-z0-9]+)(?:[\\/?#]|$)/.exec(href);
        if (!m || m[1] === here || seenRel.has(m[1])) return;
        seenRel.add(m[1]);
        const img = a.querySelector('img');
        related.push({ id: m[1], url: new URL(href, location.href).href, thumb: img ? (img.currentSrc || img.src || img.getAttribute('data-src') || '') : '', kind });
      };
      document.querySelectorAll('[id*="parent" i] a[href*="/posts/"], [class*="parent" i] a[href*="/posts/"]').forEach((a) => addRel(a, 'parent'));
      document.querySelectorAll('[id*="child" i] a[href*="/posts/"], [class*="child" i] a[href*="/posts/"]').forEach((a) => addRel(a, 'child'));
      document.querySelectorAll('#stats li, .status-notice, [class*="notice" i]').forEach((li) => {
        const kind = /child/i.test(li.textContent) ? 'child' : /parent/i.test(li.textContent) ? 'parent' : '';
        if (kind) li.querySelectorAll('a[href*="/posts/"]').forEach((a) => addRel(a, kind));
      });`;

  // Reads a post page's video address (for versions that aren't on disk).
  // Also finds videos a player hides: og:video, <source>/links to the file,
  // and KVS players' flashvars (Rule34Video).
  // The post page's video link. Some pages (Sankaku) add the player a moment after the page loads, so an
  // empty answer only comes for a picture post or after waiting; a "too many requests" page says so (why).
  const VIDEO_JS = `(() => {
      const W = window.__airVideo = window.__airVideo || { t0: performance.now() };
      const v = document.querySelector('video#image, #image-container video, #post-content video, video');
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const vs = v ? v.querySelector('source') : null;
      let src = v ? (v.currentSrc || v.src || (vs && (vs.src || vs.getAttribute('data-src'))) || v.getAttribute('data-src') || '') : '';
      if (!src) src = og('og:video') || og('og:video:url') || og('og:video:secure_url');
      if (!src) { const s = document.querySelector('source[src*=".mp4"], source[src*=".webm"], a[href*=".mp4"], a[href*=".webm"]'); if (s) src = s.src || s.href || ''; }
      if (!src && window.flashvars) { const f = window.flashvars; src = String(f.video_url || f.video_alt_url || '').replace(/^function\\/0\\//, ''); }
      if (src && !/^blob:/.test(src)) return { ready: true, video: new URL(src, location.href).href, ogImage: og('og:image'), duration: v ? v.duration || null : null };
      const waited = performance.now() - W.t0;
      const text = document.body ? document.body.innerText.slice(0, 600) : '';
      // a site that's slowing you down (Sankaku: "too many requests"): no point waiting
      if (/too many requests|rate.?limit|slow down|429/i.test(document.title + ' ' + text) && !v) return { ready: true, video: '', why: 'rate', ogImage: og('og:image') };
      // a picture post: its main picture and no player
      const pic = !v && document.querySelector('img#image, #image-container img, #post-content img#image');
      if (document.readyState === 'complete' && pic && waited > 2500) return { ready: true, video: '', why: 'picture', ogImage: og('og:image') };
      if (document.readyState === 'complete' && waited > 16000) return { ready: true, video: '', why: /log ?in|sign ?in/i.test(text) ? 'login' : 'none', ogImage: og('og:image') };
      return null;
    })()`;

  const EXTRACTORS = {
    sankaku: `(() => {
      const links = document.querySelectorAll('#tag-sidebar li[class*="tag-type-"] a.tag-link, li[class*="tag-type-"] > a.tag-link');
      if (!links.length) return null;
      const typed = {};
      links.forEach(a => {
        const li = a.closest('li');
        const m = /tag-type-([a-z_]+)/.exec(li ? li.className : '');
        const t = m ? m[1] : 'general';
        const txt = a.textContent.trim();
        if (!txt) return;
        typed[t] = typed[t] || [];
        if (!typed[t].includes(txt)) typed[t].push(txt);
      });
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const stats = document.getElementById('stats');
      ${RELATED_JS}
      return { ready: true, typed, statsText: stats ? stats.innerText : '', ogImage: og('og:image'), pageTitle: document.title, related };
    })()`,

    rule34xyz: `(() => {
      // The page carries the full post (every tag, typed) in its Angular state:
      // read that, so nothing on the page has to be clicked (clicks set off the ad scripts).
      const st = document.getElementById('ng-state');
      if (st) {
        try {
          const j = JSON.parse(st.textContent);
          const k = Object.keys(j).find(x => /^get:\\/api\\/v2\\/post\\/\\d+/.test(x));
          const ogm = document.querySelector('meta[property="og:image"]');
          if (k && j[k] && Array.isArray(j[k].tags)) return { ready: true, api: true, json: j[k], ogImage: ogm ? ogm.content : '' };
        } catch (e) { /* fall back to the chips */ }
      }
      const chips = document.querySelectorAll('[class*="chip--tag-"]');
      if (!chips.length) return null;
      const typed = {};
      chips.forEach(c => {
        const m = /chip--tag-([a-z_]+)/.exec(c.className);
        const t = m ? m[1] : 'general';
        const lab = c.querySelector('.label') || c;
        const txt = lab.textContent.trim();
        if (!txt) return;
        typed[t] = typed[t] || [];
        if (!typed[t].includes(txt)) typed[t].push(txt);
      });
      const kwEl = document.querySelector('meta[name="keywords"]');
      const all = kwEl ? kwEl.content.split(',').map(s => s.trim()).filter(Boolean) : [];
      const known = new Set([].concat(...Object.values(typed)));
      typed.general = Array.from(new Set([...(typed.general || []), ...all.filter(x => !known.has(x))]));
      const ext = Array.from(document.querySelectorAll('a[href^="http"]')).map(a => a.href).filter(h => !/rule34\\.xyz|r-34\\.xyz|b-cdn\\.net/.test(h));
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      return { ready: true, typed, externalLinks: ext.slice(0, 10), ogImage: og('og:image'), pageTitle: document.title, published: og('article:published_time') };
    })()`,

    // Rule34.xxx (Gelbooru-style): typed tags in the sidebar
    rule34xxx: `(() => {
      const lis = document.querySelectorAll('#tag-sidebar li[class*="tag-type-"], li[class*="tag-type-"]');
      if (!lis.length) return null;
      const typed = {};
      lis.forEach(li => {
        const m = /tag-type-([a-z]+)/.exec(li.className);
        const t = m ? m[1] : 'general';
        const links = Array.from(li.querySelectorAll('a')).filter(a => /[?&]tags=/.test(a.getAttribute('href') || ''));
        const a = links[links.length - 1];
        if (!a) return;
        const txt = a.textContent.trim();
        if (!txt || txt === '?') return;
        typed[t] = typed[t] || [];
        if (!typed[t].includes(txt)) typed[t].push(txt);
      });
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const v = document.querySelector('#gelcomVideoPlayer, video');
      const img = document.querySelector('#image');
      const stats = document.getElementById('stats');
      const ext = stats ? Array.from(stats.querySelectorAll('a[href^="http"]')).map(a => a.href).filter(h => !/rule34\\.xxx/.test(h)) : [];
      const posted = stats ? ((/Posted:\\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/.exec(stats.innerText) || [])[1] || '') : '';
      return { ready: true, typed, ogImage: og('og:image') || (v && v.getAttribute('poster')) || (img && img.src) || '', externalLinks: ext, published: posted, pageTitle: document.title };
    })()`,

    // Danbooru page (used when its data request fails): the tag list, each tag with its kind as tag-type-<n>
    danbooru: `(() => {
      const lis = document.querySelectorAll('#tag-list li[data-tag-name], #tag-list li[class*="tag-type-"]');
      if (!lis.length) return null;
      const KIND = { 0: 'general', 1: 'artist', 3: 'copyright', 4: 'character', 5: 'meta' };
      const typed = {};
      lis.forEach(li => {
        const m = /tag-type-(\\d+)/.exec(li.className);
        const t = m ? (KIND[m[1]] || 'general') : 'general';
        const a = li.querySelector('a.search-tag');
        const n = li.getAttribute('data-tag-name') || (a ? a.textContent.trim() : '');
        if (!n) return;
        typed[t] = typed[t] || [];
        if (!typed[t].includes(n)) typed[t].push(n);
      });
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const src = document.querySelector('#post-info-source a[href^="http"]');
      const time = document.querySelector('#post-info-date time');
      return { ready: true, typed, externalLinks: src ? [src.href] : [], published: time ? time.getAttribute('datetime') || '' : '', ogImage: og('og:image'), pageTitle: document.title };
    })()`,

    // e621 page (used when its data request fails): tag lists per category
    e621: `(() => {
      const lists = document.querySelectorAll('#tag-list ul[class*="-tag-list"], section#tag-list ul');
      if (!lists.length) return null;
      const typed = {};
      lists.forEach(ul => {
        const m = /([a-z]+)-tag-list/.exec(ul.className);
        const t = m ? m[1] : 'general';
        ul.querySelectorAll('a.search-tag, a[href*="/posts?tags="]').forEach(a => {
          const txt = a.textContent.trim();
          if (!txt) return;
          typed[t] = typed[t] || [];
          if (!typed[t].includes(txt)) typed[t].push(txt);
        });
      });
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      return { ready: true, typed, ogImage: og('og:image'), pageTitle: document.title };
    })()`,

    // Derpibooru page (used when its data request fails): each tag carries its kind
    derpibooru: `(() => {
      const els = document.querySelectorAll('.tag[data-tag-name], [data-tag-category][data-tag-name]');
      if (!els.length) return null;
      const tags = [], cats = {};
      els.forEach(e => { const n = e.getAttribute('data-tag-name'); if (!n || cats[n] !== undefined) return; tags.push(n); cats[n] = e.getAttribute('data-tag-category') || ''; });
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const desc = document.querySelector('.image-description__text, .image-description');
      const src = Array.from(document.querySelectorAll('.image_sources a[href^="http"], [class*="source"] a[href^="http"]')).map(a => a.href);
      return { ready: true, page: true, tags, cats, description: desc ? desc.innerText : '', sources: src, ogImage: og('og:image'), pageTitle: document.title };
    })()`,

    // Rule34Video (KVS tube): label columns (Artist, Categories, Uploaded by) and tag links
    rule34video: `(() => {
      const tagEls = document.querySelectorAll('a.tag_item');
      const cols = Array.from(document.querySelectorAll('.col'));
      if (!tagEls.length && !cols.some(c => /Artist|Categor/i.test(c.textContent))) return null;
      const typed = {};
      cols.forEach(c => {
        const lab = (c.querySelector('.label') || c).textContent.trim();
        const items = Array.from(c.querySelectorAll('.item, .name')).map(x => x.textContent.trim()).filter(Boolean);
        if (!items.length) return;
        if (/^\\s*Artist/i.test(lab)) typed.artist = items;
        else if (/^\\s*Categor/i.test(lab)) typed.category = items;
        else if (/^\\s*Uploaded/i.test(lab)) typed.uploader = items;
      });
      typed.general = Array.from(new Set(Array.from(tagEls).map(a => a.textContent.trim()).filter(Boolean)));
      const og = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      const h1 = document.querySelector('h1');
      const clock = document.querySelector('.icon-clock');
      const durTxt = clock && clock.parentElement ? clock.parentElement.textContent.trim() : '';
      const prev = (/preview_url:\\s*'([^']+)'/.exec(document.documentElement.innerHTML) || [])[1] || '';
      return { ready: true, typed, title: og('og:title') || (h1 ? h1.textContent.trim() : ''), ogImage: og('og:image') || prev, durationText: durTxt, pageTitle: document.title };
    })()`,

    hanime1: `(() => {
      const titleEl = document.querySelector('#shareBtn-title');
      if (!titleEl) return null;
      const clean = (s) => s.replace(/\\(\\d+\\)\\s*$/, '').trim();
      const tags = Array.from(document.querySelectorAll('.single-video-tag a')).map(a => clean(a.textContent)).filter(t => t && !/^(add|remove)$/i.test(t));
      const hashtags = tags.filter(t => t.startsWith('#')).map(t => t.replace(/^#\\s*/, ''));
      const genreTags = tags.filter(t => !t.startsWith('#'));
      const genres = Array.from(document.querySelectorAll('.video-details-wrapper a[href*="genre="]')).map(a => a.textContent.trim()).filter(Boolean);
      const artistEl = document.querySelector('#video-artist-name');
      const capEl = document.querySelector('.video-caption-text');
      const meta = (n) => { const e = document.querySelector('meta[property="' + n + '"]'); return e ? e.content : ''; };
      return { ready: true, title: titleEl.textContent.trim(), artist: artistEl ? artistEl.textContent.trim() : '', hashtags, genreTags,
        genres: Array.from(new Set(genres)), caption: capEl ? capEl.innerText : '', duration: Number(meta('og:video:duration')) || null, ogImage: meta('og:image') };
    })()`
  };

  function genericExtractor(sel) {
    const s = JSON.stringify(sel || {});
    return `(() => {
      const S = ${s};
      if (S.ready && !document.querySelector(S.ready)) return null;
      const pick = (q) => q ? Array.from(new Set(Array.from(document.querySelectorAll(q)).map(e => e.textContent.trim()).filter(Boolean))) : [];
      const kw = S.useMetaKeywords ? ((document.querySelector('meta[name="keywords"]') || {}).content || '').split(',').map(x => x.trim()).filter(Boolean) : [];
      const t = S.title ? document.querySelector(S.title) : null;
      return { ready: true, generic: true, title: t ? t.textContent.trim() : '', artists: pick(S.artists), characters: pick(S.characters), series: pick(S.series),
        activities: pick(S.activities), tags: Array.from(new Set(pick(S.tags).concat(kw))), pageTitle: document.title,
        ogImage: ((document.querySelector('meta[property="og:image"]') || {}).content || '') };
    })()`;
  }

  function extractorFor(site, settings) {
    if (EXTRACTORS[site.extractor]) return EXTRACTORS[site.extractor];
    return genericExtractor(site.selectors || settings.genericSelectors);
  }

  // ---------------------------------------------------------------------------
  // Normalize into:
  // { title, artists[], characters[], series[], activities[], tags[],
  //   unknown: [{raw, en, role}], meta: { release, originalArtistUrl, ... } }
  // ---------------------------------------------------------------------------
  function splitActivities(list, settings) {
    const acts = new Set((settings.activityTerms || []).map(U.norm));
    const a = [], t = [];
    for (const x of list) (acts.has(U.norm(x)) ? a : t).push(x);
    return { activities: a, tags: t };
  }

  // Rule34.xyz data (API or page state): tag type 1 general, 2 copyright,
  // 4 character, 8 artist, 16 and 32 meta.
  const R34_TYPES = { 1: 'general', 2: 'copyright', 4: 'character', 8: 'artist', 16: 'meta', 32: 'meta' };
  function fromR34Api(j) {
    const typed = {};
    const count = {};
    for (const t of j.tags || []) {
      if (['tagme', 'video', 'sound', 'animated'].includes(t.value)) continue;
      const k = R34_TYPES[t.type] || 'general';
      (typed[k] = typed[k] || []).push(t.value);
      count[t.value] = t.count || 0;
    }
    if (typed.general) typed.general.sort((a, b) => count[b] - count[a]);
    const sources = (j.data && j.data.sources) || [];
    return { typed, externalLinks: sources, published: j.posted || j.created || '', duration: j.duration || null };
  }

  const cap = (s) => (s && s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  function normalize(siteId, raw, settings) {
    const empty = { title: '', artists: [], characters: [], series: [], activities: [], tags: [], unknown: [], meta: {} };
    if (!raw) return empty;
    const site = (settings.sites || []).find((s) => s.id === siteId) || {};

    if (raw.generic) {
      const sp = splitActivities(raw.tags || [], settings);
      return { ...empty, title: raw.title || '', artists: raw.artists || [], characters: raw.characters || [], series: raw.series || [],
        activities: U.uniq([...(raw.activities || []), ...sp.activities]), tags: sp.tags };
    }

    if (site.extractor === 'sankaku') {
      const T = raw.typed || {};
      const skip = new Set(['automatic', 'meta', 'language', 'medium']);
      const known = new Set(['artist', 'studio', 'copyright', 'character', 'activity', 'pose']);
      const rest = [];
      for (const [k, v] of Object.entries(T)) if (!known.has(k) && !skip.has(k)) rest.push(...v);
      const sp = splitActivities(rest, settings);
      const res = /Original:\s*([0-9]+x[0-9]+)/.exec(raw.statsText || '');
      return { ...empty,
        artists: U.uniq([...(T.artist || []), ...(T.studio || [])]),
        series: T.copyright || [],
        characters: T.character || [],
        activities: U.uniq([...(T.activity || []), ...(T.pose || []), ...sp.activities]),
        tags: sp.tags,
        meta: { resolution: res ? res[1] : '', medium: T.medium || [], studios: T.studio || [] } };
    }

    if (site.extractor === 'rule34xyz') {
      if (raw.api && raw.json && Array.isArray(raw.json.tags)) raw = fromR34Api(raw.json);
      const T = raw.typed || {};
      const sp = splitActivities(T.general || [], settings);
      const src = (raw.externalLinks || []).find((h) => /x\.com|twitter\.com|patreon\.com|pixiv|fanbox|newgrounds|iwara|subscribestar/i.test(h)) || '';
      return { ...empty,
        artists: (T.artist || []).map(U.smartCase),
        series: (T.copyright || []).map(U.smartCase),
        characters: (T.character || []).map(U.smartCase),
        activities: sp.activities.map(cap),
        tags: [...sp.tags, ...(T.meta || [])].map(cap),
        meta: { originalArtistUrl: src, release: raw.published ? raw.published.slice(0, 10) : '' } };
    }

    // booru-style typed tags (Rule34.xxx page, e621 data or page)
    if (site.extractor === 'rule34xxx' || site.extractor === 'e621' || site.extractor === 'danbooru') {
      let T = raw.typed || {};
      let ext = raw.externalLinks || [];
      let published = raw.published || '';
      let duration = null;
      const p = raw.api && raw.json && (raw.json.post || raw.json);
      if (p && p.tags && !Array.isArray(p.tags)) { T = p.tags; ext = p.sources || []; published = p.created_at || ''; duration = p.duration || null; }
      // Danbooru data: tag_string_<kind> (space separated), source, media_asset.duration
      if (p && typeof p.tag_string_general === 'string') {
        const sp = (x) => String(x || '').split(/\s+/).filter(Boolean);
        T = { artist: sp(p.tag_string_artist), copyright: sp(p.tag_string_copyright), character: sp(p.tag_string_character), general: sp(p.tag_string_general), meta: sp(p.tag_string_meta) };
        ext = p.source ? [p.source] : []; published = p.created_at || ''; duration = (p.media_asset && p.media_asset.duration) || null;
      }
      const pretty = (s) => U.smartCase(String(s).replace(/_/g, ' ').replace(/\s*\((artist|character|copyright|series)\)$/i, ''));
      const skipArtist = /^(conditional dnp|sound warning|third-party edit|unknown artist|avoid posting|anonymous artist|epilepsy warning|animated|ai generated)$/i;
      const skipTag = /^(animated|video|sound|webm|mp4|has audio|tagme|3d|2d|high res|highres|absurd res|absurdres|hi res|long playtime|short playtime|music|loop)$/i;
      const artists = (T.artist || []).map((x) => String(x).replace(/_/g, ' ')).filter((x) => !skipArtist.test(x)).map(pretty);
      const general = [...(T.general || []), ...(T.species || [])].map((x) => String(x).replace(/_/g, ' ')).filter((x) => !skipTag.test(x));
      const sp = splitActivities(general, settings);
      const src = ext.find((h) => /x\.com|twitter\.com|patreon\.com|pixiv|fanbox|newgrounds|iwara|subscribestar|itch\.io/i.test(h)) || (site.extractor === 'danbooru' ? ext.find((h) => /^https?:\/\//.test(h)) || '' : '');
      return { ...empty,
        artists,
        series: (T.copyright || []).map(pretty),
        // Danbooru names a character after its series ("grace_ashcroft_(resident_evil)"): that part goes
        // when the series is already one of the post's copyright tags
        characters: (T.character || []).map((x) => {
          if (site.extractor !== 'danbooru') return pretty(x);
          const m = /^(.+?)_\(([^()]+)\)$/.exec(String(x));
          return pretty(m && (T.copyright || []).some((c) => String(c).toLowerCase() === m[2].toLowerCase()) ? m[1] : x);
        }),
        activities: sp.activities.map(cap),
        tags: sp.tags.map(cap),
        meta: { originalArtistUrl: src, release: published ? String(published).slice(0, 10) : '', durationSec: duration } };
    }

    // Derpibooru: tags by name, their kinds from the tag lookup (artist:, oc: are in the name)
    if (site.extractor === 'derpibooru') {
      const img = (raw.api && raw.json && raw.json.image) || {};
      const tags = raw.api ? img.tags || [] : raw.tags || [];
      const cats = (raw.api ? raw.json.tagCategories : raw.cats) || {};
      const desc = raw.api ? img.description || '' : raw.description || '';
      const artists = [], characters = [], series = ['My Little Pony'], general = [];
      const skip = /^(animated|video|sound|webm|mp4|gif|3d|2d|signature|watermark|high res|absurd res|hi res|tagme|loop|music|has audio|source needed|useless source url|edit|edited screencap|screencap|derpibooru import|imported from .+|alternate version|safe|suggestive|questionable|explicit|grimdark|semi-grimdark|grotesque|g[1-5]|g4\.5|ponified|cutie mark|the ass was fat|both cutie marks)$/i;
      for (const t0 of tags) {
        const t = String(t0), c = cats[t] || '';
        let m;
        if ((m = /^artist:(.+)$/i.exec(t))) { artists.push(m[1]); continue; }
        if ((m = /^oc:(.+)$/i.exec(t))) { characters.push(m[1]); continue; }
        if (/^[a-z ]+:/i.test(t)) continue; // editor:, commissioner:, prompter: and the like
        if (c === 'character') { characters.push(t); continue; }
        if (c === 'content-official') { if (/equestria girls/i.test(t)) series.push('Equestria Girls'); continue; }
        if (c === 'content-fanmade') { series.push(t); continue; }
        if (['rating', 'origin', 'error', 'spoiler'].includes(c)) continue;
        if (skip.test(t)) continue;
        general.push(t); // species too (pony, earth pony, human), like e621's
      }
      // the description's first line is the title when it's a heading or bold ("### **Applejack's Pigtails**")
      let title = '';
      const first = String(desc).split(/\r?\n/).map((x) => x.trim()).find(Boolean) || '';
      if (/^(#+\s|\*\*)/.test(first)) title = first.replace(/^#+\s*/, '').replace(/\*\*|__/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
      if (title.length > 90) title = '';
      const sp = splitActivities(general, settings);
      const ext = raw.api ? (img.source_urls || [img.source_url]).filter(Boolean) : raw.sources || [];
      const src = ext.find((h) => /x\.com|twitter\.com|patreon\.com|pixiv|fanbox|newgrounds|iwara|subscribestar|itch\.io|bsky\.app/i.test(h)) || ext[0] || '';
      return { ...empty,
        title,
        artists: U.uniq(artists.map(U.smartCase)),
        series: U.uniq(series),
        characters: U.uniq(characters.map(U.smartCase)),
        activities: sp.activities.map(cap),
        tags: U.uniq(sp.tags.map(cap)),
        meta: { originalArtistUrl: src, release: (img.first_seen_at || img.created_at || '').slice(0, 10), durationSec: img.duration || null } };
    }

    if (site.extractor === 'rule34video') {
      const T = raw.typed || {};
      const sp = splitActivities([...(T.general || []), ...(T.category || [])], settings);
      const ds = /((?:\d+:)?\d+:\d+)/.exec(raw.durationText || '');
      return { ...empty,
        title: String(raw.title || '').replace(/\s*[-|]\s*Rule34Video.*$/i, '').trim(),
        artists: (T.artist || []).map(U.smartCase),
        activities: sp.activities.map(cap),
        tags: U.uniq(sp.tags.map(cap)),
        meta: { durationSec: ds ? U.parseTime(ds[1]) : null } };
    }

    if (site.extractor === 'hanime1') {
      const dict = settings.hanimeDict || {};
      const out = { ...empty, artists: raw.artist ? [raw.artist] : [] };
      let title = raw.title || '';
      if (raw.artist) title = title.replace(new RegExp('^\\[' + raw.artist.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]\\s*'), '');
      out.title = title.trim();
      const route = (rawTag, defaultRole) => {
        const d = dict[rawTag];
        if (!d) { out.unknown.push({ raw: rawTag, en: '', role: defaultRole }); return; }
        if (d.role === 'skip') return;
        const label = d.en || rawTag;
        const bucket = { activity: 'activities', tag: 'tags', series: 'series', character: 'characters', artist: 'artists' }[d.role] || 'tags';
        if (!out[bucket].includes(label)) out[bucket].push(label);
      };
      (raw.hashtags || []).forEach((t) => route(t, 'series'));
      (raw.genres || []).forEach((t) => route(t, 'tag'));
      (raw.genreTags || []).forEach((t) => route(t, 'tag'));
      const cap = raw.caption || '';
      const rel = /Release[^:：]*[:：]\s*([0-9]{4}[\/.-][0-9]{1,2}[\/.-][0-9]{1,2})/i.exec(cap);
      const buy = /(https?:\/\/[^\s]*(patreon|fanbox|dlsite|fantia|gumroad|subscribestar|ci-en)[^\s]*)/i.exec(cap);
      out.meta = { release: rel ? rel[1].replace(/\//g, '-') : '', originalArtistUrl: buy ? buy[1] : '', durationSec: raw.duration, caption: cap };
      return out;
    }

    return empty;
  }

  // ---------------------------------------------------------------------------
  // Alternate sources: search the other sites for the same video.
  // ---------------------------------------------------------------------------
  // Page search: every link on the results page that matches the site's post
  // pattern, with its picture and text (alt / title often list the tags).
  // Search results: every link to a post, with its picture. Sites show the
  // picture in different ways (an <img>, often loaded only when scrolled to,
  // a <picture> with sources, a <video poster> for video posts, or a CSS
  // background), so all of them are read; the page is scrolled through once
  // first so pictures that load on view get loaded.
  function searchExtractor(pattern) {
    return `(() => {
      const P = new RegExp(${JSON.stringify(pattern)});
      const W = window.__airSearch = window.__airSearch || { t0: performance.now(), scrolled: false };
      if (!W.scrolled && document.body && document.readyState !== 'loading') {
        W.scrolled = true;
        const H = Math.max(document.body.scrollHeight, 2000);
        let y = 0;
        const step = () => { y += 700; window.scrollTo(0, y); if (y < H) setTimeout(step, 60); else setTimeout(() => window.scrollTo(0, 0), 200); };
        step();
        return null;
      }
      const bad = (u) => !u || /^data:|^about:|blank\\.|spacer|placeholder|lazy[-_]?load|loading\\.(gif|svg)|\\/1x1|pixel\\.(gif|png)/i.test(u);
      const abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return ''; } };
      const firstOf = (srcset) => String(srcset || '').split(',').map(x => x.trim().split(/\\s+/)[0]).filter(Boolean)[0] || '';
      const bgOf = (el) => { const m = /url\\(["']?([^"')]+)["']?\\)/.exec((el.getAttribute('style') || '') + ' ' + (getComputedStyle(el).backgroundImage || '')); return m ? m[1] : ''; };
      function picIn(root) {
        if (!root) return '';
        const c = [];
        root.querySelectorAll('img').forEach(img => {
          for (const k of ['data-original', 'data-src', 'data-lazy-src', 'data-lazy', 'data-webp', 'data-thumb', 'data-preview', 'data-url']) c.push(img.getAttribute(k));
          c.push(firstOf(img.getAttribute('data-srcset')), firstOf(img.getAttribute('srcset')), img.currentSrc, img.getAttribute('src'));
        });
        root.querySelectorAll('picture source').forEach(s => c.push(firstOf(s.getAttribute('srcset') || s.getAttribute('data-srcset'))));
        root.querySelectorAll('video').forEach(v => c.push(v.getAttribute('poster'), v.getAttribute('data-poster')));
        [root, ...root.querySelectorAll('[style], div, span, i')].slice(0, 40).forEach(el => c.push(bgOf(el), el.getAttribute && (el.getAttribute('data-thumb') || el.getAttribute('data-preview') || el.getAttribute('data-src'))));
        const u = c.find(x => !bad(x));
        return u ? abs(u) : '';
      }
      const seen = new Map();
      document.querySelectorAll('a[href]').forEach(a => {
        const m = P.exec(a.href);
        if (!m) return;
        const id = m[1];
        // the picture inside the link, else in the result's box around it
        let pic = picIn(a);
        if (!pic) { const box = a.closest('li, article, figure, .thumb, .item, .post, .box, [class*="thumb"], [class*="item"], [class*="post"]'); if (box && box.querySelectorAll('a[href]').length <= 4) pic = picIn(box); }
        const img = a.querySelector('img');
        const text = Array.from(new Set([a.getAttribute('title') || '', img ? (img.getAttribute('alt') || '') : '', img ? (img.getAttribute('title') || '') : '', a.textContent || ''].map(x => x.replace(/\\s+/g, ' ').trim()).filter(Boolean))).join(' ');
        // the video's length when the result shows it (a 0:40 badge on the picture, or a data attribute)
        const box2 = a.closest('li, article, figure, .thumb, .item, .post, .box, [class*="thumb"], [class*="item"], [class*="post"]');
        const scope = box2 && box2.querySelectorAll('a[href]').length <= 4 ? box2 : a;
        let dur = null;
        const da = scope.querySelector('[data-duration]');
        if (da && isFinite(Number(da.getAttribute('data-duration')))) dur = Number(da.getAttribute('data-duration'));
        if (!dur) {
          const dm = /(?:^|\\s|\\()((?:\\d{1,2}:)?\\d{1,2}:\\d{2})(?=$|\\s|\\))/.exec((scope.innerText || scope.textContent || '').replace(/\\s+/g, ' '));
          if (dm) { const v = dm[1].split(':').reduce((s, x) => s * 60 + Number(x), 0); if (v > 0 && v < 10800) dur = v; }
        }
        const old = seen.get(id);
        if (!old) seen.set(id, { id, url: a.href, thumb: pic, text, duration: dur || null });
        else { if (!old.thumb && pic) old.thumb = pic; if (text.length > old.text.length) old.text = text; if (!old.duration && dur) old.duration = dur; }
      });
      const items = Array.from(seen.values());
      const none = /no (posts|results|videos) found|nobody here|nothing found|0 results/i.test(document.body ? document.body.innerText : '');
      const waited = performance.now() - W.t0;
      if (!items.length && !none && (document.readyState !== 'complete' || waited < 7000)) return null;
      // a moment more while pictures that load on view arrive
      if (items.length && items.some(it => !it.thumb) && waited < 2500) return null;
      return { ready: true, items: items.slice(0, 60) };
    })()`;
  }
  // a post page's picture: its share picture (og:image / twitter:image), else the video's poster
  const POST_PICTURE_JS = `(() => {
    const meta = (k) => { const e = document.querySelector('meta[property="' + k + '"], meta[name="' + k + '"]'); return e ? e.content : ''; };
    const v = document.querySelector('video[poster]');
    const u = meta('og:image') || meta('twitter:image') || (v ? v.getAttribute('poster') : '') || (document.querySelector('link[rel="image_src"]') || {}).href || '';
    if (!u && document.readyState !== 'complete') return null;
    let abs = ''; try { abs = u ? new URL(u, location.href).href : ''; } catch (e) {}
    return { ready: true, picture: abs };
  })()`;
  const tagForm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '_');
  // the searches for one site, best first: [{ url, label }]
  function searchQueries(site, info) {
    if (!site.searchUrl) return [];
    const artists = (info.artists || []).slice(0, 1), chars = (info.characters || []).slice(0, 2), series = (info.series || []).slice(0, 1);
    const titleWords = String(info.title || '').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/\s+/).filter((w) => w.length > 2).slice(0, 5);
    // Derpibooru: comma-separated tags with spaces, artists as artist:<name>, only animated posts
    if (site.searchKind === 'derpi') {
      const dq = (a, c) => [...a.map((x) => 'artist:' + x), ...c, 'animated'].map((x) => String(x).toLowerCase().replace(/_/g, ' ').trim()).filter(Boolean).join(',');
      const qs = [];
      if (artists.length && chars.length) qs.push({ q: dq(artists, chars.slice(0, 1)), label: [...artists, chars[0]].join(' + ') });
      if (artists.length) qs.push({ q: dq(artists, []), label: artists.join(' + ') });
      if (!artists.length && chars.length) qs.push({ q: dq([], chars), label: chars.join(' + ') });
      return qs.slice(0, 2).map((x) => ({ url: site.searchUrl.replace('{q}', encodeURIComponent(x.q)), label: x.label }));
    }
    const sets = [];
    if (site.searchKind === 'tags') {
      if (artists.length && chars.length) sets.push([...artists, ...chars.slice(0, 1)]);
      if (artists.length) sets.push(artists);
      if (!artists.length && chars.length) sets.push(chars);
      if (!artists.length && !chars.length && series.length) sets.push(series);
    } else {
      if (titleWords.length) sets.push(titleWords);
      if (artists.length && chars.length) sets.push([...artists, ...chars.slice(0, 1)]);
      else if (artists.length) sets.push(artists);
    }
    const out = [], seen = new Set();
    for (const s of sets) {
      const tags = s.map(tagForm).filter(Boolean).slice(0, site.maxTags || 99);
      const words = s.join(' ').trim();
      if (!tags.length) continue;
      const url = site.searchUrl
        .replace('{tags1}', encodeURIComponent(tags[0]))
        .replace('{tags}', tags.map(encodeURIComponent).join('+'))
        .replace('{qdash}', encodeURIComponent(words.toLowerCase().replace(/\s+/g, '-')))
        .replace('{q}', encodeURIComponent(words));
      if (seen.has(url)) continue;
      seen.add(url);
      out.push({ url, label: s.join(' + ') });
    }
    return out.slice(0, 2);
  }
  // a search for these words on one site (null when it can't search by words)
  // Tag sites: each word is a tag, or commas between tags that have spaces ("grace ashcroft, zonkpunch").
  // Word sites (Rule34Video, Hanime1) get the words as typed. Derpibooru: tags with spaces, animated only.
  function searchUrlFor(site, words) {
    if (!site.searchUrl || !String(words || '').trim()) return null;
    const raw = String(words).trim();
    const parts = raw.includes(',') ? raw.split(',').map((x) => x.trim()).filter(Boolean) : null;
    const w = raw.replace(/\s*,\s*/g, ' ').trim();
    if (site.searchKind === 'derpi') return site.searchUrl.replace('{q}', encodeURIComponent([...(parts || w.split(/\s+/)), 'animated'].map((x) => x.toLowerCase().replace(/_/g, ' ')).join(',')));
    const tags = (parts || w.split(/\s+/)).map(tagForm).slice(0, site.maxTags || 99); // Danbooru: 2 tags for visitors
    return site.searchUrl
      .replace('{tags1}', encodeURIComponent(parts ? tags[0] : tagForm(w)))
      .replace('{tags}', tags.map(encodeURIComponent).join('+'))
      .replace('{qdash}', encodeURIComponent(w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')))
      .replace('{q}', encodeURIComponent(w));
  }
  // e621 search data -> items
  function itemsFromE621(json) {
    const posts = (json && json.posts) || [];
    // e621 leaves the picture links out of some posts for visitors who aren't logged in, but
    // keeps the file's md5, and the preview picture is always at a path made from it
    const fromMd5 = (p) => { const m = p.file && p.file.md5; return m ? `https://static1.e621.net/data/preview/${m.slice(0, 2)}/${m.slice(2, 4)}/${m}.jpg` : ''; };
    const fileOf = (p) => { const f = p.file || {}; if (!/^(webm|mp4)$/.test(f.ext || '')) return ''; return f.url || (f.md5 ? `https://static1.e621.net/data/${f.md5.slice(0, 2)}/${f.md5.slice(2, 4)}/${f.md5}.${f.ext}` : ''); };
    return posts.map((p) => ({ id: String(p.id), url: 'https://e621.net/posts/' + p.id, thumb: (p.preview && p.preview.url) || (p.sample && p.sample.url) || fromMd5(p) || '', video: fileOf(p),
      text: Object.values(p.tags || {}).flat().join(' '), duration: p.duration || null }));
  }
  // Derpibooru search data -> items (a video's picture is its rendered.png)
  function itemsFromDerpi(json) {
    return ((json && json.images) || []).filter((p) => /\.(webm|mp4)$/i.test(((p.representations || {}).full) || '') || /^video\//.test(p.mime_type || '')).map((p) => {
      const rep = p.representations || {};
      const vid = /\.(webm|mp4)$/i.test(rep.full || '');
      return { id: String(p.id), url: 'https://derpibooru.org/images/' + p.id, thumb: vid ? String(rep.thumb || '').replace(/[^/]+$/, 'rendered.png') : rep.thumb || '',
        video: vid ? rep.small || rep.full || '' : '', text: (p.tags || []).join(' '), duration: p.duration || null };
    });
  }
  // a search API's answer -> items
  // Danbooru search data (a list of posts) -> the videos in it
  function itemsFromDanbooru(json) {
    return (Array.isArray(json) ? json : []).filter((p) => p && /^(mp4|webm)$/i.test(p.file_ext || '')).map((p) => {
      const vars = (p.media_asset && p.media_asset.variants) || [];
      const pic = vars.find((v) => v.type === '360x360') || vars.find((v) => v.type === '180x180');
      return { id: String(p.id), url: 'https://danbooru.donmai.us/posts/' + p.id, thumb: (pic && pic.url) || p.preview_file_url || '', video: p.file_url || '',
        text: p.tag_string || '', duration: (p.media_asset && p.media_asset.duration) || null };
    });
  }
  const itemsFromApi = (json) => (Array.isArray(json) ? itemsFromDanbooru(json) : json && Array.isArray(json.images) ? itemsFromDerpi(json) : itemsFromE621(json));
  // how well a result matches: shared words with what we know about the video
  function scoreItem(item, info, durationSec) {
    const norm = (s) => String(s || '').toLowerCase().replace(/[_\-]+/g, ' ');
    const text = ' ' + norm(item.text) + ' ';
    let score = 0;
    const has = (term) => { const t = norm(term).trim(); return t.length > 1 && text.includes(t); };
    (info.artists || []).forEach((a) => { if (has(a)) score += 30; });
    (info.characters || []).forEach((c) => { if (has(c)) score += 15; });
    (info.series || []).forEach((c) => { if (has(c)) score += 8; });
    const tw = String(info.title || '').toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    if (tw.length) score += Math.round(25 * tw.filter((w) => text.includes(w)).length / tw.length);
    if (item.duration && durationSec) {
      const d = Math.abs(item.duration - durationSec);
      score += d < 1.5 ? 40 : d < 5 ? 15 : -20;
    }
    if (/\b(video|animated|webm|mp4)\b/.test(text)) score += 3;
    return score;
  }

  AIR.Sites = { detect, fromUrl, extractorFor, normalize, EXTRACTORS, VIDEO_JS, POST_PICTURE_JS, searchExtractor, searchQueries, searchUrlFor, itemsFromE621, itemsFromDerpi, itemsFromDanbooru, itemsFromApi, scoreItem };
})(window.AIR);
