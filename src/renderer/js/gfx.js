// Drawing: SR6 / linear stroker animation, script graph strip and heatmap.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U;

  // ---------------------------------------------------------------------------
  // Heatmap colors (black -> blue -> green -> gold -> red -> purple), the scheme
  // most funscript tools use, by speed in units/second.
  // ---------------------------------------------------------------------------
  const HEAT = [[0, 0, 0], [30, 144, 255], [34, 139, 34], [255, 215, 0], [220, 20, 60], [147, 112, 219], [37, 22, 122]];
  const HEAT_STEP = 90; // units/s between color stops
  function heatColor(speed) {
    const x = Math.max(0, speed) / HEAT_STEP;
    const i = Math.min(HEAT.length - 2, Math.floor(x));
    const f = Math.min(1, x - i);
    const a = HEAT[i], b = HEAT[i + 1];
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
  }

  function drawHeatmap(canvas, actions, durationSec, opts = {}) {
    const W = canvas.width, H = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (!actions || actions.length < 2 || !durationSec) return;
    const cols = new Float32Array(W), wts = new Float32Array(W);
    for (let i = 1; i < actions.length; i++) {
      const a = actions[i - 1], b = actions[i];
      const dt = (b.at - a.at) / 1000;
      if (dt <= 0 || dt > 10) continue;
      const sp = Math.abs(b.pos - a.pos) / dt;
      const x0 = Math.floor((a.at / 1000) / durationSec * W), x1 = Math.min(W - 1, Math.floor((b.at / 1000) / durationSec * W));
      for (let x = Math.max(0, x0); x <= x1; x++) { cols[x] += sp * dt; wts[x] += dt; }
    }
    for (let x = 0; x < W; x++) {
      if (!wts[x]) continue;
      ctx.fillStyle = heatColor(cols[x] / wts[x]);
      ctx.fillRect(x, 0, 1, H);
    }
    if (opts.graph !== false) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      actions.forEach((p, i) => {
        const x = (p.at / 1000) / durationSec * W;
        const y = H - 3 - (p.pos / 100) * (H - 6);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------------------
  // Scrolling script graph with a centre cursor (bottom strip of preview clips).
  // ---------------------------------------------------------------------------
  function drawGraph(ctx, x, y, w, h, actions, tSec, windowSec = 6, theme = {}) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = theme.graphBg || '#08142a';
    ctx.fillRect(x, y, w, h);
    const t0 = tSec - windowSec / 2, t1 = tSec + windowSec / 2;
    const tx = (t) => x + ((t - t0) / (t1 - t0)) * w;
    const py = (p) => y + h - 4 - (p / 100) * (h - 8);
    if (actions && actions.length) {
      // heat-colored segments
      let lo = 0, hi = actions.length - 1;
      while (lo < hi && actions[lo + 1] && actions[lo + 1].at / 1000 < t0) lo++;
      ctx.lineWidth = 2;
      for (let i = Math.max(1, lo); i <= hi; i++) {
        const a = actions[i - 1], b = actions[i];
        if (a.at / 1000 > t1) break;
        const dt = (b.at - a.at) / 1000;
        ctx.strokeStyle = heatColor(dt > 0 ? Math.abs(b.pos - a.pos) / dt : 0);
        if (ctx.strokeStyle === '#000000') ctx.strokeStyle = '#333a4a';
        ctx.beginPath(); ctx.moveTo(tx(a.at / 1000), py(a.pos)); ctx.lineTo(tx(b.at / 1000), py(b.pos)); ctx.stroke();
      }
    }
    ctx.strokeStyle = theme.accent || '#3ABEF9';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Stroker drawing. pose: { L0, L1, L2, R0, R1, R2 } each 0..1 (0.5 neutral).
  // "sr6" draws the Funscript Tides SR6 model (sr6.js) from opts.view.
  // ---------------------------------------------------------------------------
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const AXIS_OF = { L0: 'stroke', L1: 'surge', L2: 'sway', R0: 'twist', R1: 'roll', R2: 'pitch' };
  function poseToValues(pose) {
    const v = {};
    for (const [k, axis] of Object.entries(AXIS_OF)) v[axis] = 100 * U.clamp(pose[k] == null ? 0.5 : pose[k], 0, 1);
    return v;
  }
  function activeAxes(pose) {
    const has = pose.has || {};
    return ['stroke', ...Object.entries(AXIS_OF).filter(([k]) => k !== 'L0' && has[k]).map(([, a]) => a)];
  }

  function drawStroker(ctx, x, y, w, h, pose, opts = {}) {
    const style = opts.style || 'sr6';
    const accent = opts.accent || '#3ABEF9';
    if (style === 'sr6' && AIR.SR6) {
      AIR.SR6.draw(ctx, x, y, w, h, poseToValues(pose), opts.view || { yaw: -155, elev: 15, roll: 0, zoom: 1.15 },
        { label: opts.label, watermark: opts.watermark, bars: opts.bars !== false, active: activeAxes(pose), accent, grid: opts.grid, toon: opts.toon, bg: opts.bg, shadow: opts.shadow, twistMarker: opts.twistMarker,
          // the stroke's depth on the front line: { number, next } (next: where it's heading, 0..100)
          depth: opts.depth && opts.depth !== 'off' ? { number: opts.depth !== 'line', next: opts.depth === 'all' && pose.L0next != null ? 100 * U.clamp(pose.L0next, 0, 1) : null } : null });
      return;
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (opts.bg !== false) {
      const bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#171a24'); bg.addColorStop(1, '#0c0e14');
      ctx.fillStyle = bg; ctx.fillRect(x, y, w, h);
    }
    const L0 = U.clamp(pose.L0 == null ? 0.5 : pose.L0, 0, 1);
    drawLinear(ctx, x, y, w, h, L0, accent);
    const mx = x + w - 12, my = y + 14, mh = h - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(ctx, mx, my, 6, mh, 3); ctx.fill();
    ctx.fillStyle = accent; roundRect(ctx, mx, my + mh * (1 - L0), 6, mh * L0, 3); ctx.fill();
    if (opts.label) {
      ctx.font = `600 ${Math.max(9, Math.round(h * 0.045))}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(opts.label, x + 8, y + 7);
    }
    if (opts.watermark) {
      ctx.font = `600 ${Math.max(8, Math.round(h * 0.04))}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(opts.watermark, x + 8, y + h - 6);
    }
    ctx.restore();
  }

  function drawLinear(ctx, x, y, w, h, L0, accent) {
    const cx = x + w * 0.46;
    const railTop = y + h * 0.1, railBot = y + h * 0.86;
    ctx.fillStyle = '#2a2f3d'; roundRect(ctx, cx - w * 0.14, railTop - 8, w * 0.28, railBot - railTop + 16, 14); ctx.fill();
    ctx.fillStyle = '#11141c'; roundRect(ctx, cx - 4, railTop, 8, railBot - railTop, 4); ctx.fill();
    const sh = h * 0.16;
    const sy = railBot - sh - (railBot - railTop - sh) * L0;
    const g = ctx.createLinearGradient(cx - w * 0.2, 0, cx + w * 0.2, 0);
    g.addColorStop(0, '#d63b80'); g.addColorStop(0.5, accent); g.addColorStop(1, '#a8336a');
    ctx.fillStyle = g; roundRect(ctx, cx - w * 0.2, sy, w * 0.4, sh, 10); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; roundRect(ctx, cx - w * 0.17, sy + 4, w * 0.34, 4, 2); ctx.fill();
    ctx.fillStyle = '#1f2330'; roundRect(ctx, cx - w * 0.22, railBot + 6, w * 0.44, h * 0.06, 6); ctx.fill();
  }


  // ---------------------------------------------------------------------------
  // Speed line: one image per uploaded funscript. The line is the script's
  // speed over the whole video (smoothed), colored by speed with the heatmap
  // colors. Each file gets its own background tint and a header with the axis,
  // the version and the file name, so it's clear which image belongs to which
  // download.
  // ---------------------------------------------------------------------------
  const FILE_TINTS = [
    { bg: '#0b1f3d', accent: '#3ABEF9' }, { bg: '#22123a', accent: '#b48cff' }, { bg: '#0a2e2a', accent: '#3ee6c1' },
    { bg: '#33200b', accent: '#ffb547' }, { bg: '#330f22', accent: '#ff6b9e' }, { bg: '#13281a', accent: '#7be36b' },
    { bg: '#1c2233', accent: '#A7E6FF' }
  ];
  function lineColor(speed) {
    // like heatColor, but the slow end is a visible slate blue instead of black
    if (speed < HEAT_STEP) {
      const f = Math.max(0, speed) / HEAT_STEP, a = [84, 98, 128], b = HEAT[1];
      return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
    }
    // the heatmap's last stop is a dark indigo that vanishes on a dark background
    return heatColor(Math.min(speed, HEAT_STEP * 5));
  }
  // Average speed per pixel column, lightly smoothed (window ~ smoothSec).
  function speedProfile(actions, durationSec, W, smoothSec = 4) {
    const cols = new Float32Array(W), wts = new Float32Array(W);
    if (!actions || actions.length < 2 || !durationSec) return cols;
    for (let i = 1; i < actions.length; i++) {
      const a = actions[i - 1], b = actions[i];
      const dt = (b.at - a.at) / 1000;
      if (dt <= 0) continue;
      const sp = dt > 10 ? 0 : Math.abs(b.pos - a.pos) / dt;
      const x0 = Math.max(0, Math.floor((a.at / 1000) / durationSec * W)), x1 = Math.min(W - 1, Math.floor((b.at / 1000) / durationSec * W));
      const share = dt / Math.max(1, x1 - x0 + 1);
      for (let x = x0; x <= x1; x++) { cols[x] += sp * share; wts[x] += share; }
    }
    const raw = new Float32Array(W);
    for (let x = 0; x < W; x++) raw[x] = wts[x] ? cols[x] / wts[x] : 0;
    const r = Math.max(0, Math.round((smoothSec / durationSec) * W / 2));
    if (!r) return raw;
    const out = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let sum = 0, n = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) { sum += raw[k]; n++; }
      out[x] = sum / n;
    }
    return out;
  }
  // opts: { title, file, tint (index or {bg, accent}), scaleMax, header }
  function drawSpeedLine(canvas, actions, durationSec, opts = {}) {
    const W = canvas.width, H = canvas.height;
    const ctx = canvas.getContext('2d');
    const tint = typeof opts.tint === 'object' && opts.tint ? opts.tint : FILE_TINTS[(opts.tint || 0) % FILE_TINTS.length];
    const head = opts.header == null ? 18 : opts.header;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = tint.bg;
    roundRect(ctx, 0, 0, W, H, 6); ctx.fill();
    // header: colored tab with the axis / version, file name on the right
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 6); ctx.clip();
    ctx.fillStyle = tint.accent; ctx.fillRect(0, 0, 4, H);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(4, 0, W - 4, head);
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(head * 0.66)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = tint.accent; ctx.textAlign = 'left';
    const title = opts.title || 'Stroke';
    ctx.fillText(title, 11, head / 2 + 0.5, W * 0.6);
    if (opts.file) {
      ctx.font = `500 ${Math.round(head * 0.56)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.textAlign = 'right';
      ctx.fillText(opts.file, W - 8, head / 2 + 0.5, W * 0.38);
    }
    // plot area
    const top = head + 4, bot = H - 4, ph = bot - top, left = 4, pw = W - left;
    // minute ticks
    if (durationSec > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1;
      const step = durationSec > 1200 ? 300 : durationSec > 300 ? 60 : 30;
      for (let t = step; t < durationSec; t += step) {
        const x = Math.round(left + (t / durationSec) * pw) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
      }
    }
    // The script itself: its position over time, every stroke, each segment
    // colored by its speed (the same look as the graph under the preview
    // clips). Long scripts pack many strokes per pixel and read as a colored
    // band showing how deep and how fast the strokes are.
    if (actions && actions.length > 1 && durationSec > 0) {
      const tx = (ms) => left + (ms / 1000 / durationSec) * pw;
      const py = (pos) => bot - 2 - (Math.max(0, Math.min(100, pos)) / 100) * (ph - 4);
      // batch segments by color so even long scripts draw quickly
      const BUCKETS = 40, maxSp = HEAT_STEP * 5;
      const paths = Array.from({ length: BUCKETS }, () => new Path2D());
      const used = new Uint8Array(BUCKETS);
      for (let i = 1; i < actions.length; i++) {
        const a = actions[i - 1], b = actions[i];
        const dt = (b.at - a.at) / 1000;
        if (dt <= 0) continue;
        const sp = Math.abs(b.pos - a.pos) / dt;
        const k = Math.min(BUCKETS - 1, Math.floor((Math.min(sp, maxSp) / maxSp) * (BUCKETS - 1) + 0.5));
        paths[k].moveTo(tx(a.at), py(a.pos)); paths[k].lineTo(tx(b.at), py(b.pos));
        used[k] = 1;
      }
      const dense = actions.length / pw;
      ctx.lineWidth = dense > 3 ? 1 : dense > 1 ? 1.4 : 2;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let k = 0; k < BUCKETS; k++) { // slow first, so fast strokes sit on top
        if (!used[k]) continue;
        ctx.strokeStyle = lineColor((k / (BUCKETS - 1)) * maxSp);
        ctx.stroke(paths[k]);
      }
    }
    const scale = 0;
    ctx.restore();
    return { scale };
  }

  AIR.Gfx = { heatColor, lineColor, drawHeatmap, drawGraph, drawStroker, roundRect, speedProfile, drawSpeedLine, FILE_TINTS };
})(window.AIR);
