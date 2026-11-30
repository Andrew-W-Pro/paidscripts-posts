// Tag chips, EroScripts tag recommendations and title helpers.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;
  const GROUPS = ['artists', 'characters', 'series', 'activities', 'tags'];

  // Activities/tags start switched on only when they are known sex acts or map
  // to an EroScripts tag, so posts are not flooded with "blush", "bed", etc.
  function buildChips(norm, settings) {
    const chips = {};
    const acts = new Set(((settings && settings.activityTerms) || []).map(U.norm));
    const map = (settings && settings.esTagMap) || {};
    const hd = Object.values((settings && settings.hanimeDict) || {});
    const all = new Set(AIR.ES_ALL_TAGS || []);
    const known = (t) => { const n = U.norm(t); return acts.has(n) || !!map[n] || all.has(U.slug(t)) || hd.some((d) => d.es && U.norm(d.en) === n); };
    for (const g of GROUPS) {
      const list = U.uniq(norm[g] || []);
      const smart = settings && (g === 'activities' || g === 'tags');
      chips[g] = list.map((text, i) => ({ text, on: smart ? known(text) : true, star: false, _i: i }));
    }
    if (chips.artists[0]) chips.artists[0].star = true;
    chips.characters.slice(0, 2).forEach((c) => { c.star = true; });
    if (chips.series.length) {
      chips.series[chips.series.length - 1].star = true;
      // several copyrights (company, franchise, game): keep only the preferred one on
      if (chips.series.length > 1) chips.series.forEach((c) => { c.on = c.star; });
    }
    return chips;
  }

  const onList = (chips, g) => (chips[g] || []).filter((c) => c.on).map((c) => c.text);
  const starList = (chips, g) => {
    const on = (chips[g] || []).filter((c) => c.on);
    const s = on.filter((c) => c.star).map((c) => c.text);
    return s.length ? s : null;
  };

  function lengthTag(sec) {
    const m = (sec || 0) / 60;
    if (!m) return null;
    if (m < 2) return 'len-0-2';
    if (m < 5) return 'len-2-5';
    if (m < 10) return 'len-5-10';
    if (m < 25) return 'len-10-25';
    if (m < 60) return 'len-25-60';
    return 'len-60-plus';
  }

  function inferSexuality(allTerms) {
    const has = (...w) => w.some((x) => allTerms.has(x));
    const solo = has('solo', 'solo female', 'solo male', 'solo focus');
    if (has('futanari', 'futa', 'dickgirl', '扶他')) return solo ? 'solo-futa' : 'futanari';
    if (has('yuri', 'lesbian', '百合', '2girls only')) return 'lesbian';
    if (has('yaoi', 'gay', 'bara', 'male only')) return 'gay';
    const male = has('1boy', '2boys', 'male', 'penis', 'hetero', 'straight', 'blowjob', 'fellatio', 'paizuri', 'creampie', '口交', '內射', '乳交');
    const female = has('1girl', '2girls', 'female', 'breasts', 'pussy', 'hetero', 'straight');
    if (solo && female && !male) return 'solo-female';
    if (solo && male && !female) return 'solo-male';
    return 'straight';
  }

  // Tags that describe software, devices or forum topics: never suggested
  // from video content.
  const NOT_CONTENT = new Set(['software', 'software-tutorial', 'game', 'machine', 'toy', 'scripts', 'scripting', 'scripting-tutorial',
    'toy-tutorial', 'forum-tutorial', 'poll', 'event', 'review', 'recommendations', 'recommended', 'linux', 'mac', 'ios', 'android', 'mobile',
    'store', 'marketplace', 'play', 'organize', 'create', 'v3_0_2', 'v1_0_2', 'v1_0_0', 'group', 'work', 'dev', 'sale', 'effects',
    'extension', 'plugin', 'modding', 'guide', 'problems', 'template', 'hosting', 'collections', 'sponsored', 'dead-link', 'lost-video',
    'lostfile', 'lost-script', 'lost-media', 'cant-find', 'battery-problems', 'challenge', 'free', 'free-script', 'paid-script',
    'paid-mod', 'patreon', 'stash', 'syncbot', 'intiface', 'edi', 'xtoys', 'mfp', 'heresphere', 'deovr', 'videoplayer', 'vfs',
    'scriptor-tools', 'openfunscripter', 'fungen', 'funscriptflow', 'lua', 'restim', 'mirabot', 'built-in', 'commissions-open',
    'commission-work', 'you-choose-i-script', 'sequence', 'loop', 'mount', 'vesa', 'gamepad', 'haptics', 'overclocked', 'animate',
    'ai', 'ai-script', 'ai-art', 'ai-upscale', 'fast', 'slow', 'meme', 'subtitles', 'music', 'endurance-training', 'multi-device']);

  function tagGroup(tag) {
    const T = AIR.ES_TAGS || {};
    return T.tags && T.tags[tag] ? T.tags[tag].group || '' : '';
  }

  // ---------------------------------------------------------------------------
  // EroScripts tags.
  //   auto:        picked for you (required groups, axes, always-on tags,
  //                selected chips that map to a tag for sure)
  //   suggestions: maybe right, so they're offered, not added
  // ---------------------------------------------------------------------------
  function computeEsTags(state, settings) {
    const auto = [];
    const why = {};
    const add = (t, reason) => { if (t && !auto.includes(t)) { auto.push(t); why[t] = reason; } };
    const post = state.post;
    const allTags = new Set(AIR.ES_ALL_TAGS || []);

    (post.devices || []).forEach((d) => add(d, 'device you tested with'));
    add(post.display || settings.defaultDisplay, 'display');
    add(post.vr || settings.defaultVr, 'VR or not');
    // length tags are for the script's length (EroScripts' required tagging);
    // len-multiple when the files run to clearly different lengths
    const ends = ((state.files && state.files.funscripts) || []).map((f) => f.end || 0).filter((e) => e > 0);
    const longest = ends.length ? Math.max(...ends) : 0, shortest = ends.length ? Math.min(...ends) : 0;
    if (ends.length > 1 && longest - shortest > Math.max(30, longest * 0.1)) add('len-multiple', 'the script files have different lengths');
    else add(lengthTag(longest || state.durationSec), longest ? 'script length' : 'video length');
    add(post.scriptType || settings.defaultScriptType, 'script type');

    const allRaw = new Set();
    const chips = state.chips || {};
    for (const g of GROUPS) (chips[g] || []).forEach((c) => allRaw.add(U.norm(c.text)));
    (state.rawTerms || []).forEach((t) => allRaw.add(U.norm(t)));
    add(post.sexuality || inferSexuality(allRaw), 'sexuality');

    // free stroke, paid axes: only the free files are in the topic, so only their axes are tagged
    // (the paid axes are on the download page, not here: no multi-axis tag for them)
    const free = Array.isArray(state.esFreeAxes) ? state.esFreeAxes : null;
    const axes = free || (Array.isArray(state.axes) ? state.axes : Object.keys(state.axes || {}));
    add('stroke', 'axis');
    axes.filter((a) => a !== 'stroke').forEach((a) => add(a, 'axis file loaded'));
    add(axes.filter((a) => a !== 'stroke').length ? 'multi-axis' : 'single-axis', free ? 'axis count (free files in the topic; the paid axes are only on the download page)' : 'axis count');
    (settings.alwaysEsTags || []).forEach((t) => add(t, 'always on (Funscript Tides)'));

    const map = settings.esTagMap || {};
    const hdict = settings.hanimeDict || {};
    const sure = (text) => {
      const n = U.norm(text);
      if (map[n]) return map[n];
      for (const d of Object.values(hdict)) if (d.es && U.norm(d.en) === n) return d.es;
      const sl = U.slug(text);
      if (allTags.has(sl) && !NOT_CONTENT.has(sl)) return sl;
      return null;
    };
    for (const g of ['activities', 'tags', 'characters', 'series']) {
      for (const c of chips[g] || []) if (c.on) { const t = sure(c.text); if (t) add(t, `from "${c.text}"`); }
    }
    const site = (settings.sites || []).find((s) => s.id === (state.source || {}).siteId);
    ((site && site.defaultEsTags) || []).forEach((t) => add(t, 'source site'));

    const removed = new Set(post.esTagsRemoved || []);
    let final = auto.filter((t) => !removed.has(t));
    (post.esTagsExtra || []).forEach((t) => { if (!final.includes(t)) final.push(t); });
    final = final.slice(0, settings.maxEsTags || 30);

    const groups = {};
    for (const [name, list] of Object.entries(AIR.ES_REQUIRED_GROUPS || {})) groups[name] = final.find((t) => list.includes(t)) || null;

    const suggestions = suggest(state, settings, new Set([...final, ...removed]), sure);
    return { auto, final, groups, why, suggestions };
  }

  // Possible tags: from chips you switched off, near matches (plurals, words
  // inside a longer tag), and a few rules of thumb. Each has a reason.
  function suggest(state, settings, exclude, sure) {
    const allTags = AIR.ES_ALL_TAGS || [];
    const content = allTags.filter((t) => !NOT_CONTENT.has(t) && !['Devices', 'Display', 'Length', 'Script type', 'VR', 'Axis', 'Archive Type', 'Commissions'].includes(tagGroup(t)));
    const out = new Map();
    const offer = (tag, reason, score) => {
      if (!tag || exclude.has(tag) || !allTags.includes(tag)) return;
      const cur = out.get(tag);
      if (!cur || cur.score < score) out.set(tag, { tag, why: reason, score });
    };
    const chips = state.chips || {};
    const terms = [];
    for (const g of GROUPS) for (const c of chips[g] || []) terms.push({ text: c.text, on: c.on, g });
    (state.rawTerms || []).forEach((t) => terms.push({ text: t, on: false, g: 'raw' }));

    for (const { text, on, g } of terms) {
      const t = sure(text);
      if (t && !on) offer(t, `"${text}" is on the source page but switched off`, 70);
      const sl = U.slug(text);
      if (!sl) continue;
      // plurals / singulars
      for (const v of [sl.replace(/s$/, ''), sl + 's', sl.replace(/ies$/, 'y'), sl.replace(/es$/, '')]) {
        if (v !== sl && content.includes(v)) offer(v, `near match for "${text}"`, on ? 60 : 45);
      }
      // a whole tag inside a longer source tag ("thrusting into ass" -> ass)
      const words = sl.split('-');
      for (const tag of content) {
        if (tag.length < 3 || tag === sl) continue;
        const tw = tag.split('-');
        const inside = tw.length <= words.length && words.some((_, i) => tw.every((w, k) => words[i + k] === w));
        if (inside) offer(tag, `"${text}" contains "${tag}"`, on ? 40 : 25);
      }
      if (g === 'series' || g === 'characters') {
        if (content.includes(sl)) offer(sl, `${g === 'series' ? 'series' : 'character'} has its own tag`, on ? 80 : 50);
      }
    }
    // rules of thumb
    const raw = new Set(terms.map((x) => U.norm(x.text)));
    const has = (...w) => w.some((x) => raw.has(x));
    if (has('3d', '3dcg', 'blender', 'source filmmaker', 'sfm', 'cgi')) offer('3d', 'the source says 3D', 55);
    if (has('2d', 'animated', 'hentai', '裏番')) offer('2d', 'looks like 2D animation', 20);
    if (has('uncensored', '無碼', 'decensored')) offer('uncensored', 'the source says uncensored', 55);
    if (has('pov', 'first person view', 'male pov', '主觀視角')) offer('pov', 'the source says POV', 55);
    if (has('ai generated', 'ai生成', 'stable diffusion', 'ai art')) offer('ai-generated', 'the source says AI-generated video', 60);
    if (has('2girls', '3girls') && has('1boy')) offer('mff', 'two girls and one guy', 45);
    if (has('2boys') && has('1girl')) offer('mmf', 'two guys and one girl', 45);
    if ((state.durationSec || 0) > 0 && (state.durationSec || 0) < 15) offer('loop', 'very short video', 15);
    const fast = ((state.files && state.files.funscripts) || []).filter((f) => (f.maxSpeed || 0) > 650);
    if (fast.length) { offer('the-handy-2', `a 1200-speed version is included (${fast[0].name})`, 65); offer('the-handy-2-pro', 'a 1200-speed version is included', 50); }
    return Array.from(out.values()).sort((a, b) => b.score - a.score).slice(0, 18);
  }

  AIR.Tags = { GROUPS, buildChips, onList, starList, lengthTag, inferSexuality, computeEsTags, NOT_CONTENT, tagGroup };
})(window.AIR);
