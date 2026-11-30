// Paidscripts Posts: what this copy of Funscript Topics adds.
//   * Paidscripts.fun: settings, and the "Also on" links block that goes in every post
//   * Other sites (Payhip, Ko-fi, Gumroad, anything): a list in Settings; each is posted by hand in a
//     window the app opens, like Patreon
// Loaded after defaults.js: it adds its settings to AIR.DEFAULTS and puts the links block in the
// built-in templates (and app.js puts it in saved templates the same way).
window.AIR = window.AIR || {};
(function (AIR) {
  const D = AIR.DEFAULTS;
  // Paidscripts.fun: the site address and your Post tool key (scripter page › Post tool key).
  // free posts are free there too; paid ones are for your Patreon members from the post's tier up,
  // and (pointsPerDollar > 0) can also be bought with points: tier dollars × pointsPerDollar.
  D.paidscripts = { on: true, url: 'https://paidscripts.fun', key: '', publish: true, locked: false, offlineDays: 30, pointsPerDollar: 0 };
  // text: 'rich' (the Patreon text, formatted), 'plain' (the Patreon text without formatting) or 'bbcode'
  // (the EroScripts topic text). tags: 'enter' (typed one by one, Enter after each), 'comma' (one line) or 'none'.
  D.otherSites = [];
  // (kept out of the settings, so an update's presets are always the ones offered)
  AIR.OTHER_SITE_PRESETS = [
    { id: 'kofi', name: 'Ko-fi', newPostUrl: 'https://ko-fi.com/manage', text: 'rich', tags: 'none' },
    { id: 'payhip', name: 'Payhip', newPostUrl: 'https://payhip.com/dashboard', text: 'rich', tags: 'comma' },
    { id: 'gumroad', name: 'Gumroad', newPostUrl: 'https://gumroad.com/products/new', text: 'rich', tags: 'enter' },
    { id: 'subscribestar', name: 'SubscribeStar', newPostUrl: 'https://www.subscribestar.com/', text: 'rich', tags: 'enter' },
    { id: 'fansly', name: 'Fansly', newPostUrl: 'https://fansly.com/', text: 'plain', tags: 'none' },
    { id: 'custom', name: 'Another site', newPostUrl: 'https://', text: 'rich', tags: 'none' }
  ];

  // The links block. postLinksMd goes in the EroScripts topic (Paidscripts.fun and the other sites;
  // Patreon already has its own line there), postLinksPtMd in the Patreon text and the other sites' text.
  const ES_BLOCK = '{{#if postLinksMd}}\n\n{{postLinksMd}}\n{{/if}}\n';
  const PT_BLOCK = '{{#if postLinksPtMd}}\n{{postLinksPtMd}}\n\n{{/if}}\n';
  // puts the block in a template that doesn't have it yet: an EroScripts one before "Other scripts for
  // this video" (or the library, commissions, the end); a Patreon one before the closing note (or the end)
  AIR.ensurePostLinks = function (t, kind) {
    if (typeof t !== 'string' || !t || t.includes(kind === 'pt' ? 'postLinksPtMd' : 'postLinksMd')) return t;
    const anchors = kind === 'pt'
      ? ['\n[color=#3572EF]I share funscripts only', '\n{{#if commissions}}', '\nMade with Funscript Tides']
      : ['{{#if esRecs}}', '{{#if library}}', '{{#if commissions}}', '\n[center]More scripts on'];
    for (const a of anchors) {
      const at = t.indexOf(a);
      if (at >= 0) { const cut = a.startsWith('\n') ? at + 1 : at; return t.slice(0, cut) + (kind === 'pt' ? PT_BLOCK : ES_BLOCK) + t.slice(cut); }
    }
    return t.replace(/\s*$/, '\n') + (kind === 'pt' ? PT_BLOCK : ES_BLOCK);
  };
  AIR.POST_LINK_TEMPLATES = { es: ['esTemplate', 'esCollectionTemplate', 'esBatchTemplate'], pt: ['patreonTemplate', 'patreonCollectionTemplate'] };
  for (const k of AIR.POST_LINK_TEMPLATES.es) D[k] = AIR.ensurePostLinks(D[k], 'es');
  for (const k of AIR.POST_LINK_TEMPLATES.pt) D[k] = AIR.ensurePostLinks(D[k], 'pt');
})(window.AIR);
