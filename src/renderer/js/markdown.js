// Small Discourse-flavoured markdown + BBCode renderer for the live previews.
// Covers what the templates use: headings, lists, quotes, hr, bold/italic,
// links, images with |WxH, [details], [center], [size], [color], [grid], tables, emoji.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;
  const EMOJI = {
    framed_picture: '🖼️', information_source: 'ℹ️', memo: '📝', clock1: '🕐', fire: '🔥', movie_camera: '🎥', file_folder: '📁',
    open_file_folder: '📂', lock: '🔒', unlock: '🔓', heart: '❤️', arrow_right: '➡️', arrow_down: '⬇️', down_arrow: '⬇️', star: '⭐',
    warning: '⚠️', hot_face: '🥵', notebook_with_decorative_cover: '📔', '+1': '👍', sweat_smile: '😅', sparkles: '✨', link: '🔗',
    robot: '🤖', joystick: '🕹️', video_camera: '📹', gift: '🎁', tada: '🎉', eyes: '👀', point_right: '👉', check_mark: '✔️', white_check_mark: '✅', speech_balloon: '💬'
  };

  // resolve(src) lets the caller map placeholder upload URLs to local files.
  function inline(text, resolve) {
    let s = U.esc(String(text).replace(/\\\[/g, '\u0002').replace(/\\\]/g, '\u0003'));
    // images: ![alt|WxH, 50%](src)
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => {
      const parts = alt.split('|');
      let style = '';
      const dim = parts[1] && /(\d+)x(\d+)(?:,\s*(\d+)%)?/.exec(parts[1]);
      if (dim) { const pct = dim[3] ? Number(dim[3]) / 100 : 1; style = `width:${Math.round(dim[1] * pct)}px;max-width:100%;`; }
      const real = resolve ? resolve(src.replace(/&amp;/g, '&')) : src;
      return `<img class="md-img" alt="${parts[0]}" src="${U.esc(real || '')}" style="${style}" data-src="${src}">`;
    });
    // links (also wraps images)
    s = s.replace(/\[((?:<img[^>]*>|[^\]])+)\]\(\s*([^)\s]+)\s*\)/g, (m, label, href) => {
      const pending = /\{\{|^$/.test(href) || /PENDING|pending/.test(href);
      const attach = /\|attachment$/.test(label);
      if (attach) label = '📎 ' + label.replace(/\|attachment$/, '');
      if (!/^(https?:|upload:|mailto:|#|\{\{)/i.test(href)) href = '#'; // only web, upload and mail links
      return `<a href="${href}" class="${pending ? 'pending-link' : ''}${attach ? ' attachment' : ''}" target="_blank" rel="noopener">${label}</a>`;
    });
    // bare urls on their own
    s = s.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener" class="onebox">$2</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,!?])/g, '$1<em>$2</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/:([a-z0-9_+]+):/g, (m, n) => (EMOJI[n] ? `<span class="emoji">${EMOJI[n]}</span>` : m));
    // inline bbcode
    s = s.replace(/\[b\]([\s\S]*?)\[\/b\]/g, '<strong>$1</strong>').replace(/\[i\]([\s\S]*?)\[\/i\]/g, '<em>$1</em>')
      .replace(/\[u\]([\s\S]*?)\[\/u\]/g, '<u>$1</u>').replace(/\[s\]([\s\S]*?)\[\/s\]/g, '<s>$1</s>');
    return s.replace(/\u0002/g, '[').replace(/\u0003/g, ']');
  }

  function sizeStyle(n) {
    n = Number(n);
    if (n > 7) return `font-size:${n}%`;
    const map = { 1: 0.65, 2: 0.8, 3: 1, 4: 1.2, 5: 1.5, 6: 1.9, 7: 2.4 };
    return `font-size:${map[n] || 1}em`;
  }

  // Block-level BBCode is converted to marker lines first, then markdown
  // blocks are rendered, then markers become HTML.
  function render(src, resolve) {
    let text = String(src || '').replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
    text = text
      .replace(/\[details="?([^"\]]*)"?\]/g, '\n\u0001DETAILS_OPEN:$1\u0001\n')
      .replace(/\[\/details\]/g, '\n\u0001DETAILS_CLOSE\u0001\n')
      .replace(/\[center\]/g, '\n\u0001CENTER_OPEN\u0001\n').replace(/\[\/center\]/g, '\n\u0001CENTER_CLOSE\u0001\n')
      .replace(/\[grid\]/g, '\n\u0001GRID_OPEN\u0001\n').replace(/\[\/grid\]/g, '\n\u0001GRID_CLOSE\u0001\n');
    const lines = text.split('\n');
    const out = [];
    let para = [], list = null, quote = [], gridAt = -1;
    const flushPara = () => { if (para.length) { out.push('<p>' + para.map((l) => inlineSpans(l, resolve)).join('<br>') + '</p>'); para = []; } };
    const flushList = () => { if (list) { out.push(`<${list.type}>` + list.items.map((i) => '<li>' + inlineSpans(i, resolve) + '</li>').join('') + `</${list.type}>`); list = null; } };
    const flushQuote = () => { if (quote.length) { out.push('<blockquote>' + quote.map((l) => inlineSpans(l, resolve)).join('<br>') + '</blockquote>'); quote = []; } };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); };
    // markdown tables (| a | b |, a |---| line, then rows); \| is a | inside a cell (image sizes)
    const isSep = (l) => /\|/.test(l) && /-/.test(l) && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l);
    const cells = (l) => {
      let t = l.trim();
      if (t.startsWith('|')) t = t.slice(1);
      if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
      return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
    };
    for (let li = 0; li < lines.length; li++) {
      const raw = lines[li];
      const line = raw.replace(/\s+$/, '');
      if (/^\s*\|/.test(line) && li + 1 < lines.length && isSep(lines[li + 1])) {
        flushAll();
        const head = cells(line);
        const al = cells(lines[li + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
        const rows = [];
        li += 2;
        while (li < lines.length && /^\s*\|/.test(lines[li])) { rows.push(cells(lines[li])); li++; }
        li--;
        const cell = (tag, c, i) => `<${tag}${al[i] ? ` style="text-align:${al[i]}"` : ''}>${inlineSpans(c || '', resolve)}</${tag}>`;
        out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${head.map((c, i) => cell('th', c, i)).join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + head.map((_, i) => cell('td', r[i], i)).join('') + '</tr>').join('')}</tbody></table></div>`);
        continue;
      }
      let m;
      // HTML sections (collection posts): <details>, a <summary> line with bold text, line breaks and one picture, </details>
      if (/^\s*<details(\s+open)?>\s*$/i.test(line)) { flushAll(); out.push(`<details class="md-details md-html"${/open/i.test(line) ? ' open' : ''}>`); continue; }
      if (/^\s*<\/details>\s*$/i.test(line)) { flushAll(); out.push('</details>'); continue; }
      if ((m = /^\s*<summary>(.*)<\/summary>\s*$/i.exec(line))) { flushAll(); out.push(`<summary>${summaryHtml(m[1], resolve)}</summary>`); continue; }
      if ((m = /^\u0001([A-Z_]+)(?::(.*))?\u0001$/.exec(line))) {
        flushAll();
        const k = m[1];
        if (k === 'DETAILS_OPEN') out.push(`<details class="md-details"><summary>${U.esc(m[2] || 'Details')}</summary>`);
        else if (k === 'DETAILS_CLOSE') out.push('</details>');
        else if (k === 'CENTER_OPEN') out.push('<div class="md-center">');
        else if (k === 'GRID_OPEN') { gridAt = out.length; out.push('<div class="md-grid">'); }
        else if (k === 'GRID_CLOSE' && gridAt >= 0) {
          // Discourse picks the column count from the number of images
          const n = (out.slice(gridAt).join('').match(/<img /g) || []).length;
          const cols = n <= 1 ? 1 : n === 2 || n === 4 ? 2 : 3;
          out[gridAt] = `<div class="md-grid cols-${cols}">`;
          gridAt = -1;
          out.push('</div>');
        } else out.push('</div>');
        continue;
      }
      if (!line.trim()) { flushAll(); continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { flushAll(); out.push(`<h${m[1].length}>${inlineSpans(m[2], resolve)}</h${m[1].length}>`); continue; }
      if (/^\s*(-{3,}|_{3,}|\*{3,})\s*$/.test(line)) { flushAll(); out.push('<hr>'); continue; }
      if ((m = /^\s*[*-]\s+(.*)$/.exec(line))) { flushPara(); flushQuote(); if (!list || list.type !== 'ul') { flushList(); list = { type: 'ul', items: [] }; } list.items.push(m[1]); continue; }
      if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { flushPara(); flushQuote(); if (!list || list.type !== 'ol') { flushList(); list = { type: 'ol', items: [] }; } list.items.push(m[1]); continue; }
      if ((m = /^>\s?(.*)$/.exec(line))) { flushPara(); flushList(); quote.push(m[1]); continue; }
      // an EroScripts topic link alone on its line: EroScripts shows it as a card (onebox)
      const ob = /^\s*(https:\/\/discuss\.eroscripts\.com\/t\/\S+)\s*$/.exec(line);
      if (ob && AIR.oneboxes && AIR.oneboxes[ob[1]]) {
        flushAll();
        const o = AIR.oneboxes[ob[1]];
        out.push(`<aside class="md-onebox"><a href="${U.esc(ob[1])}" target="_blank" rel="noopener">${o.thumb ? `<img src="${U.esc(o.thumb)}" alt="">` : ''}<div><div class="ob-site">discuss.eroscripts.com</div><div class="ob-title">${U.esc(o.title)}</div><div class="ob-meta">${U.esc([o.cat, o.author].filter(Boolean).join(' · '))}</div></div></a></aside>`);
        continue;
      }
      flushList(); flushQuote();
      para.push(line);
    }
    flushAll();
    return out.join('\n');
  }

  // the few tags a section header uses (EroScripts shows the rest as text): <b>, <i>, <br>, <img src width height>
  function summaryHtml(src, resolve) {
    const attr = (tag, name) => { const m = new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i').exec(tag); return m ? m[1] : ''; };
    const unesc = (t) => String(t).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    return String(src).split(/(<[^>]+>)/).map((part) => {
      if (!part.startsWith('<')) return U.esc(unesc(part));
      if (/^<\/?(b|i|strong|em)>$/i.test(part)) return part.toLowerCase();
      if (/^<br\s*\/?>$/i.test(part)) return '<br>';
      if (/^<img\s/i.test(part)) {
        const s0 = unesc(attr(part, 'src')), w = Number(attr(part, 'width')) || 0;
        const real = resolve ? resolve(s0) : s0;
        return `<img class="md-img" alt="${U.esc(unesc(attr(part, 'alt')))}" src="${U.esc(real || '')}" data-src="${U.esc(s0)}" style="${w ? `width:${w}px;` : ''}max-width:100%;display:inline-block;vertical-align:bottom;margin:6px 0 0 0">`;
      }
      return U.esc(part);
    }).join('');
  }

  // inline + [size]/[color] spans (may span words within a line)
  function inlineSpans(line, resolve) {
    let s = inline(line, resolve);
    for (let i = 0; i < 4; i++) {
      s = s.replace(/\[size=([0-9]+)\]([\s\S]*?)\[\/size\]/g, (m, n, inner) => `<span style="${sizeStyle(n)}">${inner}</span>`)
        .replace(/\[color=([#a-zA-Z0-9]+)\]([\s\S]*?)\[\/color\]/g, (m, c, inner) => `<span style="color:${c}">${inner}</span>`);
    }
    return s;
  }

  // Patreon-style HTML for clipboard (rich text paste into Patreon's editor).
  // Pictures that live only in this app (upload:// links) are left out: on
  // Patreon they'd paste as a broken picture with its name. The Patreon
  // picture is added in Patreon's editor instead.
  function toPatreonHtml(md, resolve) {
    return render(md, resolve).replace(/class="[^"]*"/g, '').replace(/ data-src="[^"]*"/g, '')
      .replace(/<a\b[^>]*>\s*(<img\b[^>]*\bsrc=""[^>]*>)\s*<\/a>/g, '$1')
      .replace(/<img\b[^>]*\bsrc=""[^>]*>/g, '')
      .replace(/<p>\s*(<br\s*\/?>\s*)*<\/p>/g, '');
  }

  AIR.Markdown = { render, toPatreonHtml, EMOJI };
})(window.AIR);
