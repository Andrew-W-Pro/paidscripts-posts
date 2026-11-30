// Design tab: the EroScripts post as rows you drag into order. Each row is a block with its own
// settings; the rows are turned into the post template ({{...}} values filled in by the Builder).
window.AIR = window.AIR || {};
(function (AIR) {
  const ACCENT = '#3ABEF9', SOFT = '#A7E6FF';

  // a few helpers for the text the blocks make
  const clean = (s) => String(s == null ? '' : s).replace(/\r/g, '');
  const oneLine = (s) => clean(s).replace(/\n+/g, ' ').trim();
  const colorOk = (c) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || '').trim());
  const sizeOk = (n, d) => { const v = Math.round(Number(n)); return v >= 1 && v <= 7 ? v : d; };

  // the heading of a block, in the design's heading style
  function heading(text, G, cfg) {
    const t = oneLine(text);
    if (!t) return '';
    const col = colorOk(cfg && cfg.headColor) ? cfg.headColor : G.accent;
    const align = (cfg && cfg.headAlign) || G.headAlign;
    if (align === 'center') {
      const sz = G.headStyle === 'bold' ? 3 : G.headStyle === 'h2' || G.headStyle === 'big' ? 5 : 4;
      return `[center]${sz !== 3 ? `[size=${sz}]` : ''}[color=${col}]**${t}**[/color]${sz !== 3 ? '[/size]' : ''}[/center]`;
    }
    if (G.headStyle === 'big') return `[size=5][color=${col}]**${t}**[/color][/size]`;
    if (G.headStyle === 'bold') return `[color=${col}]**${t}**[/color]`;
    if (G.headStyle === 'h2') return `## [color=${col}]${t}[/color]`;
    return `### [color=${col}]${t}[/color]`;
  }
  // a paragraph: alignment, size and color
  function para(text, o = {}) {
    let s = clean(text).trim();
    if (!s) return '';
    if (colorOk(o.color)) s = `[color=${o.color}]${s}[/color]`;
    if (o.size && Number(o.size) !== 3) s = `[size=${sizeOk(o.size, 3)}]${s}[/size]`;
    if (o.align === 'center') s = `[center]${s}[/center]`;
    else if (o.align === 'right') s = `[right]${s}[/right]`;
    return s;
  }
  const imgName = (img) => String((img && img.label) || 'picture').replace(/[[\]|]/g, ' ').trim() || 'picture';
  // one of your pictures (dropped in the Design tab): uploaded with the post
  function picture(img, o = {}) {
    if (!img || !img.src) return '';
    const w = Math.max(16, Math.round(Number(o.width) || img.w || 400));
    const h = img.w && img.h ? Math.round(w * img.h / img.w) : w;
    let s = `![${imgName(img)}|${w}x${h}](${img.src})`;
    if (/^https?:\/\//i.test(String(o.link || '').trim()) || /^\{\{\w+\}\}$/.test(String(o.link || '').trim())) s = `[${s}](${String(o.link).trim()})`;
    if (o.align === 'center') s = `[center]${s}[/center]`;
    else if (o.align === 'right') s = `[right]${s}[/right]`;
    return s;
  }

  const ALIGN = [['left', 'Left'], ['center', 'Center'], ['right', 'Right']];
  const SHOW = [['always', 'Every post'], ['free', 'Free posts only'], ['paid', 'Paid posts only']];
  const SIZES = [['2', 'Small'], ['3', 'Normal'], ['4', 'Large'], ['5', 'Larger'], ['6', 'Huge']];

  // Blocks. fields: what you can change (key, label, kind: text | area | color | select | check | number | image).
  // make(cfg, G, images) returns that block's part of the template.
  const BLOCKS = [
    { type: 'thumbnail', name: 'Thumbnail', icon: '🖼️', desc: 'The small picture EroScripts shows in topic lists. EroScripts uses the post\'s first picture for it, so this row always stays at the top. Hidden in a fold by default.',
      def: { hidden: true },
      fields: [{ key: 'hidden', label: 'Keep it folded away ("Thumbnail" fold)', kind: 'check' }],
      make: (c) => c.hidden
        ? '{{#if thumb}}\n[details="Thumbnail"]\n![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})\n[/details]\n{{/if}}'
        : '{{#if thumb}}\n[center]![{{thumb.name}}|{{thumb.w}}x{{thumb.h}}]({{thumb.src}})[/center]\n{{/if}}' },
    { type: 'title', name: 'Title', icon: '🔤', desc: 'The post\'s title, big and colored.',
      def: { size: '5', align: 'center', color: '', before: '', after: '' },
      fields: [{ key: 'size', label: 'Size', kind: 'select', options: SIZES }, { key: 'align', label: 'Align', kind: 'select', options: ALIGN },
        { key: 'color', label: 'Color (blank = accent)', kind: 'color' }, { key: 'before', label: 'Text before (an emoji, say)', kind: 'text' }, { key: 'after', label: 'Text after', kind: 'text' }],
      make: (c, G) => para(`[size=${sizeOk(c.size, 5)}][color=${colorOk(c.color) ? c.color : G.accent}]**${oneLine(c.before) ? oneLine(c.before) + ' ' : ''}{{title}}${oneLine(c.after) ? ' ' + oneLine(c.after) : ''}**[/color][/size]`, { align: c.align }) },
    { type: 'badges', name: 'Badges', icon: '🏷️', desc: 'The theme, sub-badges and stroke style you picked in the Builder (step 4).',
      def: {}, fields: [],
      make: () => '{{#if badgesMd}}\n{{badgesMd}}\n{{/if}}' },
    { type: 'previews', name: 'Preview images', icon: '🎞️', desc: 'Your rendered preview clips (step 6).',
      def: { head: 'Preview', layout: 'auto', empty: 'Preview clips coming soon' },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'layout', label: 'Layout', kind: 'select', options: [['auto', 'As set in the Builder (big one on top, then rows)'], ['grid', 'Grid'], ['stack', 'One under the other']] },
        { key: 'empty', label: 'Text when there are no previews', kind: 'text' }],
      make: (c, G) => {
        const grid = '[grid]\n{{#each previews}}\n![{{name}}|{{w}}x{{h}}]({{src}})\n{{/each}}\n[/grid]';
        const stack = '{{#each previews}}\n[center]![{{name}}|{{w}}x{{h}}]({{src}})[/center]\n{{/each}}';
        const auto = '{{#if previewMain}}\n[center]![{{previewMain.name}}|{{previewMain.w}}x{{previewMain.h}}]({{previewMain.src}})[/center]\n{{#each previewRows}}\n{{#if single}}\n[center]![{{item.name}}|{{item.w}}x{{item.h}}, 60%]({{item.src}})[/center]\n{{else}}\n[grid]\n{{#each items}}\n![{{name}}|{{w}}x{{h}}]({{src}})\n{{/each}}\n[/grid]\n{{/if}}\n{{/each}}\n{{else}}\n{{#if previewGrid}}\n' + grid + '\n{{else}}\n' + stack + '\n{{/if}}\n{{/if}}';
        return [heading(c.head, G, c), c.layout === 'grid' ? grid : c.layout === 'stack' ? stack : auto,
          oneLine(c.empty) ? `{{#unless previews}}\n[center]*${oneLine(c.empty)}*[/center]\n{{/unless}}` : ''].filter(Boolean).join('\n');
      } },
    { type: 'video', name: 'About the video', icon: '🎬', desc: 'Title, artist, characters, series, action and release date (only the ones you filled in).',
      def: { head: 'About the video', vtitle: true, artist: true, characters: true, series: true, action: true, released: true },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'vtitle', label: 'Video title', kind: 'check' }, { key: 'artist', label: 'Artist (and their support link)', kind: 'check' },
        { key: 'characters', label: 'Characters', kind: 'check' }, { key: 'series', label: 'Series', kind: 'check' }, { key: 'action', label: 'Action', kind: 'check' }, { key: 'released', label: 'Release date', kind: 'check' }],
      make: (c, G) => {
        const rows = [];
        if (c.vtitle) rows.push('{{#if videoTitle}}\n* **Title:** {{videoTitle}}\n{{/if}}');
        if (c.artist) rows.push('{{#if artists}}\n* **Artist:** {{artists}}{{#if originalArtistUrl}} ([support the artist]({{originalArtistUrl}})){{/if}}\n{{/if}}');
        if (c.characters) rows.push('{{#if characters}}\n* **Character(s):** {{characters}}\n{{/if}}');
        if (c.series) rows.push('{{#if series}}\n* **Series:** {{series}}\n{{/if}}');
        if (c.action) rows.push('{{#if activities}}\n* **Action:** {{activities}}\n{{/if}}');
        if (c.released) rows.push('{{#if release}}\n* **Released:** {{release}}\n{{/if}}');
        if (!rows.length) return '';
        return `{{#if hasVideoInfo}}\n${heading(c.head, G, c)}\n${rows.join('\n')}\n{{/if}}`;
      } },
    { type: 'notes', name: 'Notes', icon: '📝', desc: 'Your notes from the Builder, the devices you tested with, the axes and who made it.',
      def: { head: 'Notes', devices: true, axes: true, made: true, madeText: '', icon: '' },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'devices', label: 'Tested with (devices)', kind: 'check' }, { key: 'axes', label: 'Axes (multi-axis scripts)', kind: 'check' },
        { key: 'made', label: '"Made with / by" line', kind: 'check' }, { key: 'madeText', label: 'That line\'s text (blank = "Made with your scripting tool by your name")', kind: 'text' },
        { key: 'icon', label: 'Small icon in front of that line', kind: 'image' }],
      make: (c, G, I) => {
        const out = [heading(c.head, G, c), '{{#if notes}}\n{{notes}}\n\n{{/if}}'];
        if (c.devices) out.push('{{#if devices}}\n* **Tested with:** {{devices}}\n{{/if}}');
        if (c.axes) out.push('{{#if multiAxis}}\n* **Axes:** {{axes}}\n{{/if}}');
        if (c.made) {
          const ic = I[c.icon] ? `![${imgName(I[c.icon])}|20x20](${I[c.icon].src}) ` : '';
          out.push(oneLine(c.madeText) ? `* ${ic}${oneLine(c.madeText)}`
            : `{{#if tool}}\n* ${ic}Made with **{{tool}}**{{#if creator}} by **{{creator}}**{{/if}}\n{{else}}\n{{#if creator}}\n* ${ic}Scripted by **{{creator}}**\n{{/if}}\n{{/if}}`);
        }
        return out.join('\n');
      } },
    { type: 'speed', name: 'Length and speed', icon: '📈', desc: 'Length, actions and speed of each funscript, with its speed graph.',
      def: { head: 'Length and speed', graphs: true, timelapse: true },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'graphs', label: 'Speed graphs', kind: 'check' }, { key: 'timelapse', label: 'Editing timelapse (when there is one)', kind: 'check' }],
      make: (c, G) => [heading(c.head, G, c),
        '{{#each speedRows}}\n{{#if heading}}\n**{{heading}}**{{#if note}}: {{note}}{{/if}}\n{{else}}\n{{#if note}}\n{{note}}\n{{/if}}\n{{/if}}\n{{#each files}}\n{{#if axisLabel}}{{axisLabel}} · {{/if}}**{{duration}}** · {{actions}} actions · avg {{avgSpeed}} · peak {{maxSpeed}}\n' +
          (c.graphs ? '{{#if graph}}\n![{{graph.name}}|{{graph.w}}x{{graph.h}}]({{graph.src}})\n{{/if}}\n' : '') + '{{/each}}\n\n{{/each}}\n{{#if lengthNote}}\n{{lengthNote}}\n{{/if}}',
        c.timelapse ? '{{#if timelapse}}\n**From first draft to finished** · {{timelapse.editsText}}\n![{{timelapse.name}}|{{timelapse.w}}x{{timelapse.h}}]({{timelapse.src}})\n{{/if}}' : ''].filter(Boolean).join('\n') },
    { type: 'source', name: 'Finding the video', icon: '🔗', desc: 'Where to watch the video: its picture linking to the post, and the other uploads.',
      def: { head: 'Finding the video', note: '', noteColor: '', noteSize: '2' },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'note', label: 'Note under it (blank = none)', kind: 'area' },
        { key: 'noteColor', label: 'Note color (blank = soft accent)', kind: 'color' }, { key: 'noteSize', label: 'Note size', kind: 'select', options: SIZES }],
      make: (c, G) => [heading(c.head, G, c),
        '{{#if sourceUrl}}\n{{#if variantPicsMd}}\n{{variantPicsMd}}\n{{else}}\n{{#if versionFrames}}\n[grid]\n{{#each versionFrames}}\n[![{{alt}}|{{w}}x{{h}}]({{src}})]({{url}})\n{{/each}}\n[/grid]\n[center][size=2]This video is posted in {{versionCount}} versions; the script fits all of them. Click a picture to open that version\'s post.[/size][/center]\n{{else}}\n{{#if sourceThumb}}\n[center][![{{sourceSite}} post {{sourceId}}|{{sourceThumb.w}}x{{sourceThumb.h}}]({{sourceThumb.src}})]({{sourceUrl}})\n{{#if mainLabelText}}**{{mainLabelText}}**\n{{/if}}[size=2]Click the picture to open the post on {{sourceSite}}[/size][/center]\n{{else}}\n**[Open the video on {{sourceSite}} (post {{sourceId}})]({{sourceUrl}})**{{#if mainLabelText}} · {{mainLabelText}}{{/if}}\n{{/if}}\n{{/if}}\n{{/if}}\n{{/if}}\n{{#if altSourcesMd}}\n{{altSourcesMd}}\n{{/if}}',
        ...clean(c.note).split('\n').map((l) => para(l, { color: colorOk(c.noteColor) ? c.noteColor : G.soft, size: c.noteSize }))].filter(Boolean).join('\n') },
    { type: 'locked', name: 'Locked script', icon: '🔒', desc: 'Only on paid posts that are Locked (.funlock): says the download is a locked file, how to play it and how long it works offline. Put it above the downloads, under Length and speed, so people see the script first.',
      def: { head: '', icon: true, title: 'Locked script (.funlock)', text: 'The download is a locked file. It plays in MultiFunPlayer with the Paidscripts plugin, or in other players through the Paidscripts Helper. Sign in once with your EroScripts account and it works offline for {{lockedDays}} days at a time. The speed graphs above show the whole script.', align: 'left', size: '2' },
      fields: [{ key: 'head', label: 'Heading (optional)', kind: 'text' }, { key: 'icon', label: 'The .funlock logo in front', kind: 'check' }, { key: 'title', label: 'Bold line', kind: 'text' },
        { key: 'text', label: 'Text ({{lockedDays}} = the offline days)', kind: 'area' }, { key: 'align', label: 'Align', kind: 'select', options: ALIGN }, { key: 'size', label: 'Text size', kind: 'select', options: SIZES }],
      make: (c, G) => {
        const top = [c.icon ? '![.funlock|{{funlockIcon.w}}x{{funlockIcon.h}}]({{funlockIcon.src}})' : '', oneLine(c.title) ? `**${oneLine(c.title)}**` : ''].filter(Boolean).join(' ');
        const body = [heading(c.head, G, c), para(top, { align: c.align }), para(c.text, { align: c.align, size: c.size })].filter(Boolean).join('\n');
        return body ? `{{#if locked}}\n${body}\n{{/if}}` : '';
      } },
    { type: 'downloads', name: 'Funscript downloads', icon: '⬇️', desc: 'Free posts: the funscript download buttons. Paid posts: where to get it (your Patreon or Paidscripts.fun) and the tier.',
      def: { headFree: '', headPaid: 'Get the script', tier: true, versions: true, patreonLine: true },
      fields: [{ key: 'headFree', label: 'Heading on free posts (blank = "Download Funscript(s)")', kind: 'text' }, { key: 'headPaid', label: 'Heading on paid posts', kind: 'text' },
        { key: 'tier', label: 'Paid: "Included in the … tier and up"', kind: 'check' }, { key: 'versions', label: 'Paid: versions and their notes', kind: 'check' },
        { key: 'patreonLine', label: 'Free: "Also posted on Patreon" line', kind: 'check' }],
      make: (c, G) => {
        const headFree = oneLine(c.headFree) ? heading(c.headFree, G, c) : heading('{{downloadHeading}}', G, c);
        const paid = [heading(c.headPaid || 'Get the script', G, c), '[center]{{paidGetMd}}',
          c.tier ? '{{#if tierName}}\n[size=2]Included in the {{tierName}} tier{{#if price}} ({{price}}){{/if}} and up[/size]\n{{/if}}' : '',
          c.versions ? '{{#if versionsText}}\n[size=2]Versions included: {{versionsText}}[/size]\n{{/if}}\n{{#each versionNotes}}\n[size=2]{{#if label}}**{{label}}:** {{/if}}{{note}}[/size]\n{{/each}}' : '', '[/center]'].filter(Boolean).join('\n');
        const free = [headFree, '{{downloadMd}}\n', '{{#if splitMd}}\n{{splitMd}}\n\n{{/if}}',
          c.patreonLine ? '{{#if patreonPostUrl}}\n[size=2]Also posted on Patreon: [{{patreonTitleMd}}]({{patreonPostUrl}})[/size]\n{{/if}}' : ''].filter(Boolean).join('\n');
        return `{{#if paid}}\n${paid}\n{{else}}\n${free}\n{{/if}}`;
      } },
    { type: 'alsoOn', name: 'Also on (other sites)', icon: '🌐', desc: 'Links to this post on Paidscripts.fun, Patreon and your other sites, filled in as they go up.',
      def: { label: 'Also on:' },
      fields: [{ key: 'label', label: 'Text in front of the links', kind: 'text' }],
      make: (c) => `{{#if postLinks}}\n[center][size=2]**${oneLine(c.label) || 'Also on:'}** {{#each postLinks}}[{{site}}]({{url}}){{#unless @last}} · {{/unless}}{{/each}}[/size][/center]\n{{/if}}` },
    { type: 'otherScripts', name: 'Other scripts for this video', icon: '🤝', desc: 'Other scripters\' EroScripts topics for the same video (found by the Builder).',
      def: { head: 'Other scripts for this video', intro: 'Other scripters have made scripts for this video too, if you\'d like to compare or want a different feel:' },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'intro', label: 'Text under the heading', kind: 'area' }],
      make: (c, G) => `{{#if esRecs}}\n${[heading(c.head, G, c), para(c.intro, { size: 2 })].filter(Boolean).join('\n')}\n{{#each esRecs}}\n\n{{url}}\n{{/each}}\n{{/if}}` },
    { type: 'recent', name: 'Recent videos', icon: '🕘', desc: 'Pictures of your latest posts (free posts show free ones, paid posts paid ones), each linking to its topic.',
      def: { head: 'More of my {{#if paid}}paid{{else}}free{{/if}} scripts', intro: 'Check out my earlier funscripts here on EroScripts: click a picture to open that post.', count: 6, layout: 'table' },
      fields: [{ key: 'head', label: 'Heading', kind: 'text' }, { key: 'intro', label: 'Text under the heading', kind: 'area' },
        { key: 'count', label: 'How many posts', kind: 'number', min: 1, max: 24, setting: 'recentCount' },
        { key: 'layout', label: 'Layout', kind: 'select', options: [['table', 'Table (rows stay lined up)'], ['grid', 'EroScripts picture grid']], setting: 'recentLayout' }],
      make: (c, G) => `{{#if recentPosts}}\n${[heading(c.head, G, c), para(c.intro)].filter(Boolean).join('\n')}\n{{recentPostsMd}}\n{{/if}}` },
    { type: 'badgeRecs', name: 'More with these badges', icon: '🎖️', desc: 'Earlier posts with the same theme or sub-badges.',
      def: {}, fields: [],
      make: () => '{{#if badgeRecsMd}}\n{{badgeRecsMd}}\n{{/if}}' },
    { type: 'text', name: 'Text', icon: '✏️', desc: 'Your own text. **bold**, *italic*, [links](https://…), lists and EroScripts BBCode work, and {{title}}-style values from the post.',
      def: { head: '', text: '', align: 'left', size: '3', color: '' },
      fields: [{ key: 'head', label: 'Heading (optional)', kind: 'text' }, { key: 'text', label: 'Text', kind: 'area' }, { key: 'align', label: 'Align', kind: 'select', options: ALIGN },
        { key: 'size', label: 'Size', kind: 'select', options: SIZES }, { key: 'color', label: 'Color (blank = normal)', kind: 'color' }],
      make: (c, G) => [heading(c.head, G, c), para(c.text, c)].filter(Boolean).join('\n') },
    { type: 'image', name: 'Picture', icon: '🏞️', desc: 'A picture or GIF of your own (drop it in), with an optional link. Uploaded with the post.',
      def: { head: '', image: '', width: 480, align: 'center', link: '', caption: '' },
      fields: [{ key: 'head', label: 'Heading (optional)', kind: 'text' }, { key: 'image', label: 'Picture', kind: 'image' }, { key: 'width', label: 'Width in the post (pixels)', kind: 'number', min: 16, max: 1200 },
        { key: 'align', label: 'Align', kind: 'select', options: ALIGN }, { key: 'link', label: 'Link when clicked (https://…, optional)', kind: 'text' }, { key: 'caption', label: 'Caption (optional)', kind: 'text' }],
      make: (c, G, I) => [heading(c.head, G, c), picture(I[c.image], c), para(c.caption, { align: c.align, size: 2 })].filter(Boolean).join('\n') },
    { type: 'banner', name: 'Link banner', icon: '📣', desc: 'A picture, a line of text and a link together: your library, Discord, Paidscripts.fun profile, store…',
      def: { head: '', image: '', width: 480, link: '', text: '', small: '' },
      fields: [{ key: 'head', label: 'Heading (optional)', kind: 'text' }, { key: 'image', label: 'Picture', kind: 'image' }, { key: 'width', label: 'Picture width (pixels)', kind: 'number', min: 16, max: 1200 },
        { key: 'link', label: 'Link (https://…)', kind: 'text' }, { key: 'text', label: 'Text (bold)', kind: 'text' }, { key: 'small', label: 'Small text under it', kind: 'area' }],
      make: (c, G, I) => {
        const link = String(c.link || '').trim();
        const txt = oneLine(c.text) ? (/^https?:\/\//i.test(link) ? `**[${oneLine(c.text)}](${link})**` : `**${oneLine(c.text)}**`) : '';
        const inner = [picture(I[c.image], { width: c.width, link }), txt, para(c.small, { size: 2 })].filter(Boolean).join('\n');
        return [heading(c.head, G, c), inner ? `[center]${inner}[/center]` : ''].filter(Boolean).join('\n');
      } },
    { type: 'commissions', name: 'Commissions', icon: '💼', desc: 'A line saying you take commissions, with a link (from Settings › Commissions, or your own here).',
      def: { icon: '', text: 'I take script commissions. Details, pricing and whether I\'m open:', link: '' },
      fields: [{ key: 'icon', label: 'Small icon in front (optional)', kind: 'image' }, { key: 'text', label: 'Text', kind: 'text' }, { key: 'link', label: 'Link (blank = Settings › Commissions page)', kind: 'text' }],
      make: (c, G, I) => {
        const ic = I[c.icon] ? `![${imgName(I[c.icon])}|${Math.round(20 * (I[c.icon].w || 1) / (I[c.icon].h || 1))}x20](${I[c.icon].src}) ` : '';
        const link = String(c.link || '').trim();
        const l = /^https?:\/\//i.test(link) ? `[${link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}](${link})` : '{{#if commissionsUrl}}[{{commissionsHost}}]({{commissionsUrl}}){{/if}}';
        return `${ic}**Commissions:** ${oneLine(c.text)} ${l}`;
      } },
    { type: 'support', name: 'Support line', icon: '❤️', desc: 'A short centered line linking to your Patreon (or anywhere).',
      def: { text: 'More scripts on', linkText: 'my Patreon', link: '' },
      fields: [{ key: 'text', label: 'Text', kind: 'text' }, { key: 'linkText', label: 'Link text', kind: 'text' }, { key: 'link', label: 'Link (blank = your Patreon page from Settings)', kind: 'text' }],
      make: (c) => {
        const link = String(c.link || '').trim();
        const lt = oneLine(c.linkText) || 'here';
        return /^https?:\/\//i.test(link) ? `[center]${oneLine(c.text)} [${lt}](${link})[/center]` : `{{#if patreonHomeUrl}}\n[center]${oneLine(c.text)} [${lt}]({{patreonHomeUrl}})[/center]\n{{/if}}`;
      } },
    { type: 'noResale', name: 'Not for resale', icon: '📄', desc: 'A short line saying your free scripts are free to use, not for resale. With it in your design, Paidscripts.fun also writes "Free to use, not for resale" into the files themselves.',
      def: { text: 'Free to use, not for resale. Please link to this post instead of sharing the files in packs.' },
      fields: [{ key: 'text', label: 'Text', kind: 'text' }],
      make: (c) => (oneLine(c.text) ? `[center][size=2]**${oneLine(c.text)}**[/size][/center]` : '') },
    { type: 'divider', name: 'Divider', icon: '➖', desc: 'A line across the post, or just some space.',
      def: { style: 'line' },
      fields: [{ key: 'style', label: 'Style', kind: 'select', options: [['line', 'Line'], ['space', 'Empty space']] }],
      make: (c) => (c.style === 'space' ? '&nbsp;' : '---') }
  ];
  BLOCKS.forEach((b) => { b.fields = [...b.fields, { key: 'show', label: 'Show on', kind: 'select', options: SHOW }]; b.def = { ...b.def, show: 'always' }; });
  BLOCKS.find((b) => b.type === 'noResale').def.show = 'free'; // (it's about free scripts)
  // ---- your own blocks (Design tab › My blocks): a template of your own, with settings and pictures ----
  // A custom block is { id: 'cb_…', name, icon, desc, author, version, template, fields: [{ key, label, kind, options, def }] }.
  // In its template: every post field ({{title}}, {{#if paid}}…, {{#each previews}}…), {{cfg.<key>}} for its own
  // settings (a picture setting gives the whole picture), {{look.accent}} / {{look.soft}} for the design's
  // colors, and a line "#heading Some text" for a heading in the design's heading style.
  const KINDS = ['text', 'area', 'color', 'select', 'check', 'number', 'image'];
  // the parts every post must have. Their rows can't be removed or switched off, only replaced by a
  // block of your own that says it replaces one and carries the same info (needs: the post fields
  // its template must use). locked only matters on Locked posts.
  const REQUIRED = {
    title: { name: 'Title', needs: ['title'] },
    source: { name: 'Finding the video', needs: ['sourceUrl'] },
    locked: { name: 'Locked script', needs: ['locked', 'lockedDays'] },
    downloads: { name: 'Funscript downloads', needs: ['downloadMd', 'paidGetMd'] }
  };
  const usesVar = (t, v) => new RegExp('\\{\\{\\s*(?:#if|#unless|#each)?\\s*' + v + '(?![A-Za-z0-9_])').test(String(t || ''));
  const missingNeeds = (role, template) => ((REQUIRED[role] || {}).needs || []).filter((v) => !usesVar(template, v));
  const NEEDABLE = ['text', 'area', 'color', 'number', 'image']; // the kinds that can be "must fill in"
  const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
  let CUSTOM = [];
  function cleanCustom(b) {
    if (!b || typeof b !== 'object') return null;
    const id = /^cb_[a-z0-9]{6,32}$/.test(String(b.id || '')) ? b.id : 'cb_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const fields = (Array.isArray(b.fields) ? b.fields : []).slice(0, 30).map((f) => {
      if (!f || !/^[a-z][a-z0-9_]{0,30}$/i.test(String(f.key || '')) || f.key === 'show' || !KINDS.includes(f.kind)) return null;
      const o = { key: f.key, label: cut(oneLine(f.label) || f.key, 80), kind: f.kind };
      if (f.kind === 'select') {
        o.options = (Array.isArray(f.options) ? f.options : []).slice(0, 40).map((x) => (Array.isArray(x) ? [cut(x[0], 60), cut(x[1] == null ? x[0] : x[1], 60)] : [cut(x, 60), cut(x, 60)])).filter((x) => x[0] !== '');
        if (!o.options.length) o.options = [['', '(none)']];
      }
      if (f.kind === 'number') { o.min = Number.isFinite(+f.min) ? +f.min : 0; o.max = Number.isFinite(+f.max) ? +f.max : 100000; }
      o.def = f.kind === 'check' ? !!f.def : f.kind === 'number' ? (Number.isFinite(+f.def) ? +f.def : 0) : cut(f.def, 4000);
      if (f.kind === 'select' && !o.options.some((x) => x[0] === o.def)) o.def = o.options[0][0]; // starts on the first choice
      // must fill in: each row starts empty and posting stops until it's filled; def is then only the example
      if (f.required && NEEDABLE.includes(f.kind)) o.required = true;
      return o;
    }).filter(Boolean).filter((f, i, a) => a.findIndex((x) => x.key === f.key) === i);
    const template = cut(clean(b.template), 20000);
    // replaces a required row only when its template carries the same info
    const replaces = REQUIRED[b.replaces] && !missingNeeds(b.replaces, template).length ? b.replaces : '';
    return { id, name: cut(oneLine(b.name) || 'My block', 60), icon: cut(oneLine(b.icon) || '🧩', 8), desc: cut(clean(b.desc), 300),
      author: cut(oneLine(b.author), 60), version: Math.max(1, Math.round(+b.version || 1)), shared: b.shared ? cut(b.shared, 40) : '',
      template, fields, ...(replaces ? { replaces } : {}) };
  }
  function customDef(b) {
    const def = { show: 'always' };
    for (const f of b.fields) def[f.key] = f.required ? '' : f.def;
    return { type: 'custom:' + b.id, custom: b, replaces: b.replaces || '', name: b.name, icon: b.icon, desc: b.desc || 'One of your own blocks.',
      def, fields: [...b.fields.map((f) => ({ ...f })), { key: 'show', label: 'Show on', kind: 'select', options: SHOW }],
      make: (c, G, I, row) => {
        let t = clean(b.template);
        t = t.replace(/^#heading[ \t]+(.+)$/gm, (m, x) => heading(x, G, {}));
        t = t.replace(/\{\{\s*look\.accent\s*\}\}/g, G.accent).replace(/\{\{\s*look\.soft\s*\}\}/g, G.soft);
        // its settings: {{cfg.x}} reads this row's value (filled in with the post's own values)
        const rid = String((row && row.id) || 'x').replace(/[^A-Za-z0-9_]/g, '');
        return t.replace(/\{\{(\s*(?:#if|#unless|#each)?\s*)cfg\./g, `{{$1blk.${rid}.`);
      } };
  }
  // the required part a row gives the post ('' for none)
  const roleOf = (r) => { if (!r) return ''; if (REQUIRED[r.type]) return r.type; const d = blockDef(r.type); return (d && d.replaces) || ''; };
  // the rows that give the post this required part (switched on)
  const providers = (blocks, role, except) => (blocks || []).filter((r) => r && r !== except && r.on !== false && roleOf(r) === role);
  // the required parts this post has no row for. opts: { paid, locked }
  function missingRequired(design, opts) {
    const o = opts || {};
    const out = [];
    if (!design || !design.on) return out;
    for (const role of Object.keys(REQUIRED)) {
      if (role === 'locked' && !(o.paid && o.locked)) continue;
      const ok = providers(design.blocks, role).some((r) => { const s = (r.cfg && r.cfg.show) || 'always'; return !(s === 'free' && o.paid) && !(s === 'paid' && !o.paid); });
      if (!ok) out.push({ role, name: REQUIRED[role].name });
    }
    return out;
  }
  function setCustom(list) { CUSTOM = (Array.isArray(list) ? list : []).map(cleanCustom).filter(Boolean).map(customDef); }
  const blockDef = (type) => BLOCKS.find((b) => b.type === type) || CUSTOM.find((b) => b.type === type);
  // the must-fill-in settings still empty in the rows that go in this post: [{ row, block, field }]
  function customMissing(design, images, paid) {
    const out = [];
    if (!design || !design.on) return out;
    for (const r of (Array.isArray(design.blocks) ? design.blocks : [])) {
      const d = r && r.on !== false && blockDef(r.type);
      if (!d || !d.custom) continue;
      const show = (r.cfg && r.cfg.show) || 'always';
      if ((show === 'free' && paid) || (show === 'paid' && !paid)) continue;
      for (const f of d.custom.fields) {
        if (!f.required) continue;
        const x = r.cfg ? r.cfg[f.key] : '';
        const empty = f.kind === 'image' ? !(x && (images || {})[x]) : f.kind === 'number' ? (x === '' || x == null) : !String(x == null ? '' : x).trim();
        if (empty) out.push({ row: r, block: d.custom, field: f });
      }
    }
    return out;
  }
  // the values the custom rows' {{cfg.x}} read, for the post's text: { <row id>: { key: value } }
  // sample: the example post (a must-fill-in setting still empty shows its example)
  function customCtx(design, images, sample) {
    const out = {};
    for (const r of (design && Array.isArray(design.blocks) ? design.blocks : [])) {
      const d = r && blockDef(r.type);
      if (!d || !d.custom) continue;
      const rid = String(r.id || 'x').replace(/[^A-Za-z0-9_]/g, '');
      const v = {};
      for (const f of d.custom.fields) {
        let x = r.cfg && r.cfg[f.key] !== undefined ? r.cfg[f.key] : f.required ? '' : f.def;
        if (f.required && sample && (x === '' || x == null)) x = f.def;
        v[f.key] = f.kind === 'image' ? picture((images || {})[x], {}) : f.kind === 'check' ? !!x : x;
      }
      out[rid] = v;
    }
    return out;
  }

  let seq = 0;
  const newId = () => 'b' + Date.now().toString(36) + (seq++).toString(36);
  function newBlock(type, cfg) { const d = blockDef(type); return { id: newId(), type, on: true, cfg: { ...U0(d.def), ...(cfg || {}) } }; }
  function U0(o) { return JSON.parse(JSON.stringify(o || {})); }

  // the starting design: the same post as before, without any one scripter's own sections
  function defaultDesign() {
    return {
      on: true, rev: 3, accent: ACCENT, soft: SOFT, headStyle: 'h3', headAlign: 'left', images: {},
      blocks: ['thumbnail', 'title', 'badges', 'previews', 'video', 'notes', 'speed', 'source', 'locked', 'downloads', 'alsoOn', 'otherScripts', 'commissions', 'support', 'badgeRecs', 'recent']
        .map((t) => (t === 'commissions' ? { ...newBlock(t), on: false } : newBlock(t)))
    };
  }
  // a saved design made whole again (new settings in a block get their starting values)
  function normalize(d) {
    const base = defaultDesign();
    if (!d || typeof d !== 'object' || !Array.isArray(d.blocks)) return base;
    const out = { ...base, ...d, images: { ...(d.images || {}) } };
    if ((d.rev || 0) < 2 && !d.blocks.some((b) => b && b.type === 'locked')) {
      const at = d.blocks.findIndex((b) => b && b.type === 'downloads');
      d = { ...d, blocks: [...d.blocks] };
      d.blocks.splice(at < 0 ? d.blocks.length : at, 0, newBlock('locked'));
    }
    // (rev 3: the old "I share funscripts only" note is taken out of the Finding the video row; a note of your own stays)
    if ((d.rev || 0) < 3) d = { ...d, blocks: d.blocks.map((b) => (b && b.type === 'source' && b.cfg && /^I share funscripts only, never video files\./.test(String(b.cfg.note || '')) ? { ...b, cfg: { ...b.cfg, note: '' } } : b)) };
    out.rev = 3;
    out.blocks = (d.preview ? (x) => x : keepRequired)(pinThumb(d.blocks.filter((b) => b && blockDef(b.type)).map((b) => ({ id: b.id || newId(), type: b.type, on: b.on !== false, cfg: { ...U0(blockDef(b.type).def), ...(b.cfg || {}) } }))));
    return out;
  }
  // EroScripts makes the post's first picture the topic's thumbnail, so there is always exactly one
  // Thumbnail row and it is always the first row (it can be switched off, never moved or removed)
  // a required part with no row switched on gets its own row back, on (where it sits in a new design)
  function keepRequired(blocks) {
    const order = ['thumbnail', 'title', 'badges', 'previews', 'video', 'notes', 'speed', 'source', 'locked', 'downloads'];
    let out = blocks;
    for (const role of Object.keys(REQUIRED)) {
      if (providers(out, role).length) continue;
      const own = out.find((r) => r.type === role);
      if (own) { out = out.map((r) => (r === own ? { ...r, on: true } : r)); continue; }
      const nb = newBlock(role);
      const before = order.slice(0, order.indexOf(role));
      let at = 0;
      out.forEach((r, k) => { if (before.includes(r.type)) at = k + 1; });
      out = [...out.slice(0, at), nb, ...out.slice(at)];
    }
    return out;
  }
  function pinThumb(blocks) {
    const t = blocks.find((b) => b.type === 'thumbnail') || newBlock('thumbnail');
    return [t, ...blocks.filter((b) => b.type !== 'thumbnail')];
  }
  // the template the rows make. images: { id: { src, w, h, label } } (src = the upload placeholder)
  function compile(design, images) {
    const D = normalize(design);
    const G = { accent: colorOk(D.accent) ? D.accent : ACCENT, soft: colorOk(D.soft) ? D.soft : SOFT, headStyle: D.headStyle, headAlign: D.headAlign };
    const parts = [];
    for (const b of D.blocks) {
      if (!b.on) continue;
      let s = '';
      try { s = String(blockDef(b.type).make(b.cfg, G, images || {}, b) || '').trim(); } catch { s = ''; }
      if (!s) continue;
      if (b.cfg.show === 'free') s = `{{#unless paid}}\n${s}\n{{/unless}}`;
      else if (b.cfg.show === 'paid') s = `{{#if paid}}\n${s}\n{{/if}}`;
      parts.push(s);
    }
    return parts.join('\n\n') + '\n';
  }

  // the design has a Not for resale row that shows on this kind of post
  function noResale(design, paid) {
    if (!design || !design.on || !Array.isArray(design.blocks)) return false;
    return design.blocks.some((b) => b && b.on && b.type === 'noResale' && (() => { const sh = (b.cfg && b.cfg.show) || 'always'; return !(sh === 'free' && paid) && !(sh === 'paid' && !paid); })());
  }

  AIR.Design = { BLOCKS, blockDef, newBlock, defaultDesign, normalize, pinThumb, compile, ACCENT, SOFT, KINDS, cleanCustom, setCustom, customCtx, customMissing, NEEDABLE, REQUIRED, missingNeeds, roleOf, providers, missingRequired, noResale, custom: () => CUSTOM };
})(window.AIR);
