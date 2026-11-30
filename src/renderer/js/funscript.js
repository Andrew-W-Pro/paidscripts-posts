// Funscript parsing, stats, interpolation, high-action clip finding and
// preview markers written by Funscript Tides (or OFS chapters/bookmarks).
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;

  const AXIS_ALIASES = {
    stroke: 'stroke', l0: 'stroke', surge: 'surge', l1: 'surge', sway: 'sway', l2: 'sway',
    twist: 'twist', r0: 'twist', roll: 'roll', r1: 'roll', pitch: 'pitch', r2: 'pitch',
    vib: 'vibe', vibe: 'vibe', v0: 'vibe', valve: 'valve', v1: 'valve', suck: 'suck', lube: 'lube', a1: 'suck', a2: 'lube'
  };
  const AXIS_ORDER = ['stroke', 'surge', 'sway', 'twist', 'roll', 'pitch', 'vibe', 'valve', 'suck', 'lube'];
  const AXIS_LABEL = { stroke: 'Stroke', surge: 'Surge', sway: 'Sway', twist: 'Twist', roll: 'Roll', pitch: 'Pitch', vibe: 'Vibe', valve: 'Valve', suck: 'Suck', lube: 'Lube' };

  // "name.roll.funscript" -> roll. Plain "name.funscript" -> stroke.
  function axisFromName(fileName) {
    const base = U.stripExt(U.basename(fileName));
    const m = /\.([A-Za-z0-9]+)$/.exec(base);
    if (m && AXIS_ALIASES[m[1].toLowerCase()]) return AXIS_ALIASES[m[1].toLowerCase()];
    return 'stroke';
  }
  function baseName(fileName) {
    const base = U.stripExt(U.basename(fileName));
    const m = /\.([A-Za-z0-9]+)$/.exec(base);
    return m && AXIS_ALIASES[m[1].toLowerCase()] ? base.slice(0, -m[0].length) : base;
  }

  function parse(text) {
    const j = JSON.parse(text);
    const actions = (j.actions || [])
      .filter((a) => a && isFinite(a.at) && isFinite(a.pos))
      .map((a) => ({ at: Number(a.at), pos: U.clamp(Number(a.pos), 0, 100) }))
      .sort((a, b) => a.at - b.at);
    const inverted = !!j.inverted;
    if (inverted) actions.forEach((a) => { a.pos = 100 - a.pos; });
    return { actions, metadata: j.metadata || {}, range: j.range || 100, raw: j };
  }

  function stats(actions) {
    if (!actions || actions.length < 2) return { durationSec: actions && actions[0] ? actions[0].at / 1000 : 0, actions: actions ? actions.length : 0, avgSpeed: 0, maxSpeed: 0, strokesPerMin: 0 };
    const speeds = [];
    let moving = 0, dirChanges = 0, lastDir = 0;
    for (let i = 1; i < actions.length; i++) {
      const dt = (actions[i].at - actions[i - 1].at) / 1000;
      const dp = actions[i].pos - actions[i - 1].pos;
      if (dt <= 0) continue;
      if (dt < 5 && dp !== 0) { speeds.push(Math.abs(dp) / dt); moving += dt; }
      const dir = Math.sign(dp);
      if (dir && lastDir && dir !== lastDir) dirChanges++;
      if (dir) lastDir = dir;
    }
    const sorted = speeds.slice().sort((a, b) => a - b);
    const avg = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
    const p98 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))] : 0;
    return {
      durationSec: actions[actions.length - 1].at / 1000,
      actions: actions.length,
      avgSpeed: Math.round(avg),
      maxSpeed: Math.round(p98),
      strokesPerMin: moving ? Math.round((dirChanges / 2) / (moving / 60)) : 0
    };
  }

  // Position (0..1) at time t seconds; 0.5 when the axis is missing.
  function posAt(actions, tSec, fallback = 0.5) {
    if (!actions || !actions.length) return fallback;
    const t = tSec * 1000;
    if (t <= actions[0].at) return actions[0].pos / 100;
    const last = actions[actions.length - 1];
    if (t >= last.at) return last.pos / 100;
    let lo = 0, hi = actions.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (actions[mid].at <= t) lo = mid; else hi = mid; }
    const a = actions[lo], b = actions[hi];
    const k = (t - a.at) / Math.max(1, b.at - a.at);
    return (a.pos + (b.pos - a.pos) * k) / 100;
  }

  // Where the motion is heading at t: the position (0..1) of the next action that differs from where it is now
  // (after a hold, the one it moves to next), looked for up to `ahead` seconds on; null when there's none.
  function nextPos(actions, tSec, ahead = 3) {
    if (!actions || actions.length < 2) return null;
    const t = tSec * 1000, now = posAt(actions, tSec, 0.5) * 100;
    let lo = 0, hi = actions.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (actions[mid].at <= t) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < actions.length && actions[i].at - t <= ahead * 1000; i++) if (Math.abs(actions[i].pos - now) >= 1) return actions[i].pos / 100;
    return null;
  }
  function poseAt(axes, tSec) {
    return {
      L0: posAt(axes.stroke && axes.stroke.actions, tSec, 0.5),
      L0next: nextPos(axes.stroke && axes.stroke.actions, tSec),
      L1: posAt(axes.surge && axes.surge.actions, tSec, 0.5),
      L2: posAt(axes.sway && axes.sway.actions, tSec, 0.5),
      R0: posAt(axes.twist && axes.twist.actions, tSec, 0.5),
      R1: posAt(axes.roll && axes.roll.actions, tSec, 0.5),
      R2: posAt(axes.pitch && axes.pitch.actions, tSec, 0.5),
      has: { L1: !!axes.surge, L2: !!axes.sway, R0: !!axes.twist, R1: !!axes.roll, R2: !!axes.pitch }
    };
  }

  // Distance travelled per bin (stroke axis + 50% weight for other axes).
  function activityBins(axes, durationSec, binSec = 0.25) {
    const n = Math.max(1, Math.ceil(durationSec / binSec));
    const bins = new Float32Array(n);
    const addAxis = (actions, weight) => {
      if (!actions) return;
      for (let i = 1; i < actions.length; i++) {
        const t0 = actions[i - 1].at / 1000, t1 = actions[i].at / 1000;
        const dp = Math.abs(actions[i].pos - actions[i - 1].pos) * weight;
        if (t1 <= t0 || dp === 0 || t1 - t0 > 5) continue;
        const b0 = Math.floor(t0 / binSec), b1 = Math.min(n - 1, Math.floor(t1 / binSec));
        const span = b1 - b0 + 1;
        for (let b = b0; b <= b1; b++) if (b >= 0 && b < n) bins[b] += dp / span;
      }
    };
    addAxis(axes.stroke && axes.stroke.actions, 1);
    for (const k of ['surge', 'sway', 'twist', 'roll', 'pitch']) addAxis(axes[k] && axes[k].actions, 0.5);
    return { bins, binSec };
  }

  // Top-N non-overlapping windows of the highest average speed.
  function findHighAction(axes, durationSec, clipSec = 6, count = 4) {
    if (!axes.stroke || durationSec < clipSec) return durationSec > 0 ? [{ start: 0, end: Math.min(clipSec, durationSec), score: 0, source: 'auto' }] : [];
    const { bins, binSec } = activityBins(axes, durationSec);
    const w = Math.max(1, Math.round(clipSec / binSec));
    const sums = new Float32Array(Math.max(0, bins.length - w + 1));
    let run = 0;
    for (let i = 0; i < bins.length; i++) {
      run += bins[i];
      if (i >= w) run -= bins[i - w];
      if (i >= w - 1) sums[i - w + 1] = run;
    }
    const taken = new Uint8Array(sums.length);
    const out = [];
    const edge = Math.round(1 / binSec);
    for (let k = 0; k < count; k++) {
      let best = -1, bi = -1;
      for (let i = edge; i < sums.length - edge; i++) if (!taken[i] && sums[i] > best) { best = sums[i]; bi = i; }
      if (bi < 0 || best <= 0) break;
      for (let j = Math.max(0, bi - w); j < Math.min(sums.length, bi + w); j++) taken[j] = 1;
      const start = bi * binSec;
      out.push({ start, end: start + clipSec, score: Math.round(best / clipSec), source: 'auto' });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  // Preview markers. Funscript Tides can write:
  //   metadata.previewClips: [{ start: ms, end: ms, label? }]
  // Also understood: OFS chapters / bookmarks named with "preview", "clip" or "highlight".
  function toSec(v) {
    if (v == null) return NaN;
    if (typeof v === 'number') return v / 1000;
    if (/^\d+(\.\d+)?$/.test(String(v))) return Number(v) / 1000;
    return U.parseTime(v);
  }
  function markers(metadata, clipSec = 6) {
    const out = [];
    const md = metadata || {};
    (md.previewClips || md.preview_clips || []).forEach((c) => {
      const s = toSec(c.start != null ? c.start : c.startTime), e = toSec(c.end != null ? c.end : c.endTime);
      if (isFinite(s)) out.push({ start: s, end: isFinite(e) && e > s ? e : s + clipSec, score: null, source: 'tides', label: c.label || c.name || '' });
    });
    const named = (n) => /preview|clip|highlight/i.test(String(n || ''));
    (md.chapters || []).forEach((c) => {
      if (!named(c.name)) return;
      const s = toSec(c.startTime != null ? c.startTime : c.start), e = toSec(c.endTime != null ? c.endTime : c.end);
      if (isFinite(s)) out.push({ start: s, end: isFinite(e) && e > s ? e : s + clipSec, score: null, source: 'chapter', label: c.name });
    });
    (md.bookmarks || []).forEach((b) => {
      if (!named(b.name)) return;
      const s = toSec(b.time != null ? b.time : b.at);
      if (isFinite(s)) out.push({ start: s, end: s + clipSec, score: null, source: 'bookmark', label: b.name });
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // Several funscripts for one video: axis files and versions of the same axis
  // (e.g. "clip.funscript" for 600-speed devices and "clip.1200.funscript" or
  // "clip [Handy 2].funscript" for the Handy 2). Whatever follows the video's
  // name: an axis word picks the axis, anything else names the version.
  // ---------------------------------------------------------------------------
  const SEP = /[.\s_\-\[\]()+]+/;
  // The video's name inside a funscript's name: after it ("clip.roll",
  // "clip [Handy 2]") or after a bracketed tag in front ("(PLAPS 600)clip",
  // "[MAX] clip.twist"). Returns the text before and after, or null.
  function splitAround(stem, base) {
    if (!base) return null;
    const s = stem.toLowerCase(), b = base.toLowerCase();
    if (s === b) return { pre: '', post: '' };
    if (s.startsWith(b) && /^[.\s_\-\[(+]/.test(stem.slice(base.length))) return { pre: '', post: stem.slice(base.length) };
    const i = s.lastIndexOf(b);
    if (i > 0) {
      const pre = stem.slice(0, i), post = stem.slice(i + base.length);
      if (/^\s*[[(].*[\])][\s_\-.]*$/.test(pre) && (post === '' || /^[.\s_\-\[(+]/.test(post))) return { pre, post };
    }
    return null;
  }
  function matchesBase(fileName, base) {
    return !!splitAround(U.stripExt(U.basename(fileName)), base);
  }
  function commonBase(fileNames) {
    const stems = fileNames.map((f) => U.stripExt(U.basename(f)));
    if (stems.length === 1) return baseName(stems[0] + '.funscript');
    let pre = stems[0];
    for (const st of stems.slice(1)) { let i = 0; while (i < pre.length && i < st.length && pre[i].toLowerCase() === st[i].toLowerCase()) i++; pre = pre.slice(0, i); }
    return pre.replace(/[.\s_\-\[(+]+$/, '') || baseName(stems[0] + '.funscript');
  }
  function describeFile(fileName, base) {
    const stem = U.stripExt(U.basename(fileName));
    const sp = splitAround(stem, base);
    const rest = sp ? `${sp.pre} ${sp.post}` : '';
    let axis = 'stroke', found = false;
    const other = [];
    for (const t of rest.split(SEP).filter(Boolean)) {
      const a = AXIS_ALIASES[t.toLowerCase()];
      if (a && !found) { axis = a; found = true; } else other.push(t);
    }
    return { axis, variant: other.join(' ') };
  }
  const SPEED_CLASSES = [
    { max: 650, label: '600 speed (SR6 / OSR2 / The Handy)', short: '600' },
    { max: Infinity, label: '1200 speed (The Handy 2)', short: '1200' }
  ];
  const speedClass = (maxSpeed) => SPEED_CLASSES.find((c) => (maxSpeed || 0) <= c.max);

  // files: [{ name, path, axis, variant, maxSpeed }] -> versions
  // [{ key, label, speed, files }], standard version first.
  // order: version keys in the order to list them (from the script manager)
  function versions(files, labels = {}, order = []) {
    const groups = new Map();
    for (const f of files) {
      const key = (f.variant || '').toLowerCase();
      if (!groups.has(key)) groups.set(key, { key, variant: f.variant || '', files: [] });
      groups.get(key).files.push(f);
    }
    const pos = (k) => { const i = (order || []).indexOf(k); return i < 0 ? 1e6 : i; };
    const list = Array.from(groups.values()).sort((a, b) => pos(a.key) - pos(b.key) || (a.key === '' ? -1 : b.key === '' ? 1 : a.key.localeCompare(b.key)));
    for (const g of list) {
      g.files.sort((a, b) => AXIS_ORDER.indexOf(a.axis) - AXIS_ORDER.indexOf(b.axis));
      const lead = g.files.find((f) => f.axis === 'stroke') || g.files[0];
      g.speed = speedClass(lead.maxSpeed);
      const pretty = /^\d+$/.test(g.variant) ? '' : g.variant.replace(/\b\w/g, (c) => c.toUpperCase());
      g.auto = list.length < 2 ? '' : (g.key === '' ? 'Standard' : pretty) ? `${g.key === '' ? 'Standard' : pretty} · ${g.speed.label}` : g.speed.label;
      g.label = labels[g.key] != null && labels[g.key] !== '' ? labels[g.key] : g.auto;
    }
    return list;
  }

  AIR.Funscript = { nextPos, matchesBase, commonBase, describeFile, versions, speedClass, SPEED_CLASSES, AXIS_ORDER, AXIS_LABEL, axisFromName, baseName, parse, stats, posAt, poseAt, activityBins, findHighAction, markers };
})(window.AIR);
