// Preview media: composite frame drawing (video + stroker + graph), clip
// export through ffmpeg, heatmap/thumbnail export and the Patreon blur.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U, G = AIR.Gfx, F = AIR.Funscript;

  // Layout sizes for a given mode.
  //   overlay: the video with the device drawn over it (transparent, movable)
  //   side:    the video with the device in a panel to its right
  //   sr6only: just the device (no video)
  //   thumb:   the 200x140 topic thumbnail
  function layoutSize(kind, video, opts) {
    const vw0 = (video && video.videoWidth) || 16, vh0 = (video && video.videoHeight) || 9;
    const aspect = vw0 / vh0;
    const even = (n) => Math.max(2, Math.round(n / 2) * 2);
    if (kind === 'thumb') return { W: opts.width || 200, H: opts.height || 140, vw: opts.width || 200, vh: opts.height || 140, sw: 0, gh: 0 };
    const vh = even(opts.height || 300);
    const gh = opts.showGraph ? even(vh * 0.14) : 0;
    if (kind === 'sr6only') { const sw = even(vh * 0.85); return { W: sw, H: vh + gh, vw: 0, vh, sw, gh }; }
    const vw = even(vh * aspect);
    if (kind === 'overlay') return { W: vw, H: vh + gh, vw, vh, sw: 0, gh, box: deviceBox(vw, vh, opts.overlay) };
    const sw = even(vh * (opts.strokerWidthRatio || 0.55));
    return { W: vw + sw, H: vh + gh, vw, vh, sw, gh };
  }

  // Where the device sits over the video. o: { x, y } = box centre (0..1 of
  // the video), size = box height as a share of the video height.
  const OVERLAY_DEFAULT = { x: 0.84, y: 0.58, size: 0.85 };
  function deviceBox(vw, vh, o) {
    o = { ...OVERLAY_DEFAULT, ...(o || {}) };
    const h = Math.round(vh * U.clamp(o.size, 0.25, 1.2));
    const w = Math.round(h * 0.8);
    const x = Math.round(U.clamp(o.x * vw - w / 2, -w * 0.25, vw - w * 0.75));
    const y = Math.round(U.clamp(o.y * vh - h / 2, -h * 0.25, vh - h * 0.75));
    return { x, y, w, h };
  }

  // Fits a picture (video frame or canvas, sw x sh) into W x H.
  // crop: { fit: 'cover' (fill and crop) | 'blurfill' (whole picture, the
  // empty sides filled with a blurred, darkened copy), x, y: 0..1 where the
  // picture sits (0 = left/top edge, 0.5 = centre), zoom: 1 and up }
  function drawFramed(ctx, src, sw, sh, W, H, crop) {
    const c = { fit: 'cover', x: 0.5, y: 0.5, zoom: 1, ...(crop || {}) };
    if (!sw || !sh) return;
    const zoom = Math.max(1, c.zoom || 1);
    const place = (s) => {
      const dw = sw * s, dh = sh * s;
      // x / y slide the picture between its two edges (or across the gap when it's smaller)
      const ox = (W - dw) * U.clamp(c.x, 0, 1), oy = (H - dh) * U.clamp(c.y, 0, 1);
      ctx.drawImage(src, ox, oy, dw, dh);
    };
    if (c.fit === 'blurfill') {
      const sc = Math.max(W / sw, H / sh) * 1.08;
      ctx.save();
      ctx.filter = `blur(${Math.max(6, Math.round(Math.min(W, H) / 22))}px) brightness(0.55) saturate(1.15)`;
      ctx.drawImage(src, (W - sw * sc) / 2, (H - sh * sc) / 2, sw * sc, sh * sc);
      ctx.restore();
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = Math.round(Math.min(W, H) / 30);
      place(Math.min(W / sw, H / sh) * zoom);
      ctx.restore();
      return;
    }
    place(Math.max(W / sw, H / sh) * zoom);
  }

  // ---- a thumbnail with two clips: the frame split by a line that can be turned and moved ----
  // split: { angle (degrees: 0 = a vertical line, side by side; 90 = a horizontal line, top and bottom),
  // pos (0..1: where the line crosses, along its normal), gap (the line's width at 200 px wide) }
  // -> { n: [nx, ny], c: [cx, cy], a: polygon of the first part, b: polygon of the second }
  function splitGeom(W, H, split) {
    const th = ((Number(split && split.angle) || 0) * Math.PI) / 180;
    const n = [Math.cos(th), Math.sin(th)];
    const ext = Math.abs(W * n[0]) + Math.abs(H * n[1]); // how far the frame reaches along the normal
    const off = ((split && split.pos != null ? U.clamp(split.pos, 0.05, 0.95) : 0.5) - 0.5) * ext;
    const c = [W / 2 + n[0] * off, H / 2 + n[1] * off];
    const side = (p) => (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1];
    const cut = (keep) => {
      const pts = [[0, 0], [W, 0], [W, H], [0, H]], out = [];
      for (let i = 0; i < 4; i++) {
        const p = pts[i], q = pts[(i + 1) % 4], sp = side(p), sq = side(q);
        if (keep(sp)) out.push(p);
        if ((sp < 0) !== (sq < 0) && sp !== sq) { const k = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
      }
      return out;
    };
    return { n, c, a: cut((v) => v <= 0), b: cut((v) => v > 0), side };
  }
  const polyBox = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y) };
  };
  // srcA / srcB: { src, w, h } (a video or canvas and its size); cropA / cropB as drawFramed's crop, each
  // framed into its own part's box, so the picture can be moved inside its part
  // split.style 'wave': the line is a water wave (amp: its height, wavelen: its length, both at 200 px wide)
  // travelling along it, with ripples spreading out from it on both sides (ripple: how far they reach, 0 = none).
  // phase 0..1 through the loop: the wave moves one wavelength and each ripple one step out per loop, so it loops cleanly.
  const blendCanvases = []; // the soft edge's layers, reused frame to frame
  function waveCurve(g, W, H, k, amp, lam, off, phase, ampScale = 1, shift = 0) {
    const d = [-g.n[1], g.n[0]], L = Math.hypot(W, H) * 0.75, pts = [];
    for (let t = -L; t <= L; t += 2 * k) {
      const w = amp * ampScale * Math.sin(2 * Math.PI * (t / lam - phase + shift));
      pts.push([g.c[0] + d[0] * t + g.n[0] * (off + w), g.c[1] + d[1] * t + g.n[1] * (off + w)]);
    }
    return pts;
  }
  function drawSplit(ctx, A, B, W, H, split, cropA, cropB, phase = 0) {
    const g = splitGeom(W, H, split);
    const k = W / 200;
    const wave = split && split.style === 'wave';
    const amp = wave ? (split.amp != null ? Number(split.amp) : 4) * k : 0;
    const lam = wave ? Math.max(6, split.wavelen != null ? Number(split.wavelen) : 40) * k : 1;
    const curve = wave ? waveCurve(g, W, H, k, amp, lam, 0, phase) : null;
    const big = (W + H) * 2;
    // split.edge 'blend': no line, the two clips fade into each other across the edge (blend: its width at 200 px)
    const soft = split && split.edge === 'blend';
    if (soft) {
      const feather = Math.max(1, (split.blend != null ? Number(split.blend) : 12) * k);
      const edge = curve || waveCurve(g, W, H, k, 0, 1, 0, 0);
      const mg = Math.ceil(feather * 2); // the mask is drawn with a margin, so the blur doesn't fade it at the frame's edges
      const cv = (i, m = 0) => { const c = blendCanvases[i] || (blendCanvases[i] = document.createElement('canvas')); if (c.width !== W + 2 * m || c.height !== H + 2 * m) { c.width = W + 2 * m; c.height = H + 2 * m; } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, c.width, c.height); if (m) x.translate(m, m); return [c, x]; };
      const pad = amp + feather * 1.5;
      const layer = (i, part, src, crop) => {
        const [c, x] = cv(i);
        if (!src || !src.w) return c;
        const bx = polyBox(part.length >= 3 ? part : [[0, 0], [W, 0], [W, H], [0, H]]);
        // framed in its part's box, reaching past the edge far enough to fade
        const x0 = Math.max(0, bx.x - pad), y0 = Math.max(0, bx.y - pad), x1 = Math.min(W, bx.x + bx.w + pad), y1 = Math.min(H, bx.y + bx.h + pad);
        x.translate(x0, y0); x.beginPath(); x.rect(0, 0, x1 - x0, y1 - y0); x.clip();
        drawFramed(x, src.src, src.w, src.h, x1 - x0, y1 - y0, crop);
        return c;
      };
      const la = layer(0, g.a, A, cropA), lb = layer(1, g.b, B, cropB);
      // the second clip's mask: its side of the edge, blurred into a soft ramp
      const [m, mx] = cv(2, mg);
      mx.fillStyle = '#fff'; mx.beginPath();
      edge.forEach((p, i) => (i ? mx.lineTo(p[0], p[1]) : mx.moveTo(p[0], p[1])));
      const e = edge[edge.length - 1], s0 = edge[0];
      mx.lineTo(e[0] + g.n[0] * big, e[1] + g.n[1] * big); mx.lineTo(s0[0] + g.n[0] * big, s0[1] + g.n[1] * big); mx.closePath(); mx.fill();
      const [ms, msx] = cv(3, mg);
      msx.setTransform(1, 0, 0, 1, 0, 0);
      msx.filter = `blur(${(feather / 2).toFixed(1)}px)`; msx.drawImage(m, 0, 0); msx.filter = 'none';
      const bctx = lb.getContext('2d');
      bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.globalCompositeOperation = 'destination-in'; bctx.drawImage(ms, -mg, -mg); bctx.globalCompositeOperation = 'source-over';
      // where the first clip has nothing (beyond its reach), the second shows fully
      const actx = la.getContext('2d'); actx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(la, 0, 0);
      ctx.drawImage(lb, 0, 0);
    }
    for (const [part, src, crop, sgn] of soft ? [] : [[g.a, A, cropA, -1], [g.b, B, cropB, 1]]) {
      if (!src || !src.w) continue;
      if (!wave && part.length < 3) continue;
      const bx = polyBox(part.length >= 3 ? part : [[0, 0], [W, 0], [W, H], [0, H]]);
      ctx.save();
      ctx.beginPath();
      if (wave) {
        // this side of the wave: along the curve, then far out on its side
        curve.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        const e = curve[curve.length - 1], s0 = curve[0];
        ctx.lineTo(e[0] + g.n[0] * big * sgn, e[1] + g.n[1] * big * sgn);
        ctx.lineTo(s0[0] + g.n[0] * big * sgn, s0[1] + g.n[1] * big * sgn);
      } else part.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath(); ctx.clip();
      // framed in its part's box (with a wave, the box reaches past the line by the wave's height)
      const x0 = Math.max(0, bx.x - (wave ? amp : 0)), y0 = Math.max(0, bx.y - (wave ? amp : 0));
      const x1 = Math.min(W, bx.x + bx.w + (wave ? amp : 0)), y1 = Math.min(H, bx.y + bx.h + (wave ? amp : 0));
      ctx.translate(x0, y0);
      ctx.beginPath(); ctx.rect(0, 0, x1 - x0, y1 - y0); ctx.clip();
      drawFramed(ctx, src.src, src.w, src.h, x1 - x0, y1 - y0, crop);
      ctx.restore();
    }
    const gap = split && split.gap != null ? Number(split.gap) : 3;
    const stroke = (pts, width, color) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (wave) {
      // ripples: fainter, flatter copies of the wave moving out from it and fading
      const reach = (split.ripple != null ? Number(split.ripple) : 16) * k;
      if (reach > 0) {
        const n = 3;
        for (let j = 0; j < n; j++) {
          const f = (j + phase) / n;
          for (const sgn of [-1, 1]) {
            const pts = waveCurve(g, W, H, k, amp, lam, sgn * (gap * k * 0.5 + f * reach), phase, 1 - f * 0.55, f * 0.25 * sgn);
            const al = (1 - f) * Math.min(1, f * 6), wd = Math.max(0.8, k * (1.4 - f * 0.8));
            stroke(pts, wd + k, `rgba(4,24,48,${(0.18 * al).toFixed(3)})`); // a soft shadow, so they show on bright pictures too
            stroke(pts, wd, `rgba(225,245,255,${(0.75 * al).toFixed(3)})`);
          }
        }
      }
      if (gap > 0 && !soft) {
        stroke(curve, (gap + 2) * k, 'rgba(4,24,48,0.4)');
        stroke(curve, gap * k, (split && split.color) || '#D8F3FF');
        // a highlight along the crest, like light on water
        ctx.save(); ctx.translate(-g.n[0] * gap * k * 0.25, -g.n[1] * gap * k * 0.25);
        stroke(curve, Math.max(0.8, gap * k * 0.35), 'rgba(255,255,255,0.95)');
        ctx.restore();
      }
    } else if (gap > 0 && !soft) {
      const d = [-g.n[1], g.n[0]], L = W + H;
      const line = [[g.c[0] - d[0] * L, g.c[1] - d[1] * L], [g.c[0] + d[0] * L, g.c[1] + d[1] * L]];
      ctx.lineCap = 'butt';
      stroke(line, (gap + 2) * k, 'rgba(0,0,0,0.45)');
      stroke(line, gap * k, (split && split.color) || '#ffffff');
    }
    ctx.restore();
    return g;
  }

  // Draw one composite frame for time t (seconds) with the video already at t.
  function drawComposite(ctx, kind, video, axes, t, L, opts = {}) {
    ctx.fillStyle = '#08142a';
    ctx.fillRect(0, 0, L.W, L.H);
    const pose = F.poseAt(axes, t);
    const toon = opts.toon === false ? null : { outline: (opts.toon && opts.toon.outline) || '#3ABEF9', width: (opts.toon && opts.toon.width) || 5 };
    const sOpts = { style: opts.stroker || 'sr6', accent: opts.accent || '#3ABEF9', label: opts.label, watermark: opts.watermark, view: opts.view, bars: opts.bars, toon,
      // twist marker: 'auto' shows it only when there's a twist script
      twistMarker: opts.twistMarker === 'on' || (opts.twistMarker !== 'off' && !!(axes && axes.twist)),
      // the stroke's depth on the device's front line: 'all' (position, number, where it's heading), 'number', 'line' or 'off'
      depth: opts.depth || 'off' };
    const hs = typeof opts.editBox === 'number' ? opts.editBox : 5;
    // the logo (drawn last, over everything but the graph); returns its box
    const logo = (aw, ah) => {
      const wm = opts.wm && opts.wm.on && AIR.Watermark && AIR.Watermark.ready() ? opts.wm : null;
      if (!wm) return null;
      const phase = ((t / (wm.period || 4)) % 1 + 1) % 1;
      const r = AIR.Watermark.draw(ctx, aw, ah, wm.pos, wm.variant, phase, wm.opacity == null ? 0.85 : wm.opacity);
      if (opts.editBox && r && AIR.Gizmo) AIR.Gizmo.draw(ctx, r, { hs });
      return r;
    };
    if (kind === 'thumb') {
      const tc = opts.thumbCrop || {};
      const v2 = opts.video2;
      const v2w = v2 ? v2.videoWidth || v2.width : 0, v2h = v2 ? v2.videoHeight || v2.height : 0; // a player, or a still (canvas)
      if (video && video.videoWidth && tc.split && tc.split.on && v2w) {
        const sp = tc.split, ph = sp.loop > 0 ? ((((t - (sp.t0 || 0)) / sp.loop) % 1) + 1) % 1 : 0;
        drawSplit(ctx, { src: video, w: video.videoWidth, h: video.videoHeight }, { src: v2, w: v2w, h: v2h }, L.W, L.H, sp, tc, { fit: tc.fit, ...(sp.b || {}) }, ph);
      } else if (video && video.videoWidth) drawFramed(ctx, video, video.videoWidth, video.videoHeight, L.W, L.H, tc);
      if (opts.thumbStroker) {
        const sw = Math.round(L.W * 0.34);
        G.drawStroker(ctx, L.W - sw, 0, sw, L.H, pose, { ...sOpts, label: null, watermark: null, bars: false, grid: false, bg: false });
      }
      logo(L.W, L.H);
      return;
    }
    if (kind !== 'sr6only' && video && video.videoWidth) ctx.drawImage(video, 0, 0, L.vw, L.vh);
    // the logo replaces the text tag when a watermark is set
    const wm = opts.wm && opts.wm.on && AIR.Watermark && AIR.Watermark.ready() ? opts.wm : null;
    if (wm) { sOpts.watermark = null; opts = { ...opts, watermark: null }; }
    if (kind === 'overlay') {
      const b = L.box;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.vw, L.vh); ctx.clip();
      G.drawStroker(ctx, b.x, b.y, b.w, b.h, pose, { ...sOpts, bg: false, grid: false, bars: false, label: null, watermark: null });
      if (opts.editBox) {
        ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(167,230,255,0.75)'; ctx.lineWidth = 1;
        ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1); ctx.setLineDash([]);
      }
      ctx.restore();
      if (opts.watermark) {
        const tb = drawTag(ctx, opts.watermark, L.vw, L.vh, opts.tagPos);
        if (opts.editBox && AIR.Gizmo) AIR.Gizmo.draw(ctx, tb, { hs });
      }
    } else {
      G.drawStroker(ctx, L.vw, 0, L.sw, L.vh, pose, kind === 'sr6only' ? { ...sOpts, bg: true } : sOpts);
    }
    if (wm) logo(kind === 'sr6only' ? L.W : L.vw, L.vh);
    if (L.gh) G.drawGraph(ctx, 0, L.vh, L.W, L.gh, axes.stroke && axes.stroke.actions, t, 6, { accent: sOpts.accent });
  }

  // small creator tag on the video (top right unless it has been moved).
  // pos: { x, y } centre (0..1 of the video), size (1 = normal), angle (degrees). Returns its box.
  function tagBox(ctx, text, vw, vh, pos) {
    const p = { size: 1, angle: 0, ...(pos || {}) };
    const px = Math.max(9, Math.round(vh * 0.038 * p.size));
    ctx.save();
    ctx.font = `600 ${px}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(text).width + px * 0.5, h = px * 1.35;
    ctx.restore();
    const cx = p.x == null ? vw - 8 - w / 2 + px * 0.25 : p.x * vw, cy = p.y == null ? 8 + h / 2 - px * 0.15 : p.y * vh;
    return { cx, cy, w, h, angle: p.angle || 0, px };
  }
  function drawTag(ctx, text, vw, vh, pos) {
    const b = tagBox(ctx, text, vw, vh, pos);
    ctx.save();
    ctx.translate(b.cx, b.cy); ctx.rotate((b.angle * Math.PI) / 180);
    ctx.font = `600 ${b.px}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(text, 1, 1);
    ctx.fillStyle = 'rgba(167,230,255,0.9)'; ctx.fillText(text, 0, 0);
    ctx.restore();
    return b;
  }

  function seek(video, t) {
    return new Promise((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; video.removeEventListener('seeked', fin); resolve(); };
      video.addEventListener('seeked', fin);
      try { video.currentTime = Math.max(0, t); } catch { fin(); }
      setTimeout(fin, 4000);
    });
  }

  // path: a file on disk; or { src } for any URL (e.g. a streamed source-site video)
  function loadVideo(path, timeoutMs = 45000) {
    return new Promise((resolve, reject) => {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.muted = true; v.preload = 'auto'; v.playsInline = true;
      v.style.cssText = 'position:fixed;left:-9999px;top:0;width:64px;height:36px;opacity:0;pointer-events:none';
      document.body.appendChild(v);
      v.onloadeddata = () => resolve(v);
      v.onerror = () => { const e = v.error; v.remove(); reject(new Error('Video could not be loaded' + (e && (e.message || e.code) ? ` (${e.message || 'media error ' + e.code})` : ''))); };
      const timer = setTimeout(() => { if (v.readyState < 2) { v.remove(); reject(new Error('Video took too long to load')); } }, timeoutMs);
      v.addEventListener('loadeddata', () => clearTimeout(timer), { once: true });
      v.src = typeof path === 'object' && path && path.src ? path.src : U.mediaUrl(path);
    });
  }

  // Render one clip to a file. job: { videoPath, axes, start, end, kind, opts, outPath, format, fps, quality, ffmpeg, onProgress, cancel }
  async function renderClip(job) {
    const api = window.api;
    const video = job.kind === 'sr6only' ? null : await loadVideo(job.videoPath);
    // a thumbnail with two clips: a second player for the second clip (its own start; looped if it's shorter)
    const sp = job.kind === 'thumb' && job.opts && job.opts.thumbCrop && job.opts.thumbCrop.split;
    const two = sp && sp.on && sp.len2 > 0 ? sp : null;
    let video2 = null;
    try {
      if (two) video2 = await loadVideo(job.videoPath);
      const L = layoutSize(job.kind, video, job.opts || {});
      const canvas = document.createElement('canvas');
      canvas.width = L.W; canvas.height = L.H;
      const ctx = canvas.getContext('2d');
      const fps = job.fps || 15;
      const n = Math.max(1, Math.round((job.end - job.start) * fps));
      const id = await api.encodeBegin();
      for (let i = 0; i < n; i++) {
        if (job.cancel && job.cancel.cancelled) throw new Error('Cancelled');
        const t = job.start + i / fps;
        if (video) await seek(video, t);
        if (video2) await seek(video2, two.start2 + ((i / fps) % two.len2));
        drawComposite(ctx, job.kind, video, job.axes, t, L, video2 ? { ...job.opts, video2 } : job.opts || {});
        const buf = await U.canvasToBuffer(canvas, 'image/jpeg', 0.92);
        await api.encodeFrame(id, i, buf, 'jpg');
        if (job.onProgress) job.onProgress((i + 1) / n);
      }
      const res = await api.encodeFinish(id, { fps, format: job.format || 'webp', outPath: job.outPath, quality: job.quality || 70, ffmpeg: job.ffmpeg });
      if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
      return { path: res.outPath, size: res.size, w: L.W, h: L.H, format: job.format || 'webp' };
    } finally {
      if (video) { video.removeAttribute('src'); video.load(); video.remove(); }
      if (video2) { video2.removeAttribute('src'); video2.load(); video2.remove(); }
    }
  }

  async function exportHeatmap(actions, durationSec, outPath, w = 690, h = 52) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    G.drawHeatmap(c, actions, durationSec, { graph: true });
    const buf = await U.canvasToBuffer(c, 'image/png');
    const r = await window.api.writeBinary(outPath, buf);
    return { path: r.path, size: r.size, w, h, format: 'png' };
  }

  async function exportSpeedLine(actions, durationSec, outPath, w, h, opts) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    G.drawSpeedLine(c, actions, durationSec, opts);
    const buf = await U.canvasToBuffer(c, 'image/png');
    const r = await window.api.writeBinary(outPath, buf);
    return { path: r.path, size: r.size, w, h, format: 'png' };
  }

  // ---------------------------------------------------------------------------
  // Patreon blur: everything blurred (or pixelated) except feathered ellipses
  // around the characters' heads. heads are normalized {cx, cy, rx, ry}.
  // Built as layers (blurred base, the safe note, the sharp heads) so the wind
  // effect can go between them: base, note, wind, then heads on top.
  // ---------------------------------------------------------------------------
  function blurLayers(src, sw, sh, heads, opts = {}) {
    const maxW = opts.maxWidth || 1280;
    const scale = Math.min(1, maxW / sw);
    const W = Math.round(sw * scale), H = Math.round(sh * scale);
    const base = document.createElement('canvas');
    base.width = W; base.height = H;
    const ctx = base.getContext('2d');
    const mode = opts.mode || 'blur';
    const strength = opts.blur == null ? 28 : opts.blur;
    if (mode === 'pixelate') {
      const block = Math.max(4, Math.round(strength * 0.9));
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(W / block)); small.height = Math.max(1, Math.round(H / block));
      small.getContext('2d').drawImage(src, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
    } else {
      const pad = strength * 2;
      ctx.filter = `blur(${Math.max(1, strength * (W / 900))}px)`;
      ctx.drawImage(src, -pad, -pad, W + pad * 2, H + pad * 2);
      ctx.filter = 'none';
      if (opts.dim) { ctx.fillStyle = `rgba(0,0,0,${opts.dim})`; ctx.fillRect(0, 0, W, H); }
    }
    let sharp = null;
    if (!opts.safe && heads && heads.length) {
      sharp = document.createElement('canvas');
      sharp.width = W; sharp.height = H;
      const sctx = sharp.getContext('2d');
      sctx.drawImage(src, 0, 0, W, H);
      const mask = document.createElement('canvas');
      mask.width = W; mask.height = H;
      const m = mask.getContext('2d');
      const feather = U.clamp(opts.feather == null ? 0.35 : opts.feather, 0, 0.95);
      for (const hd of heads) {
        m.save();
        m.translate(hd.cx * W, hd.cy * H);
        m.scale(Math.max(1, hd.rx * W), Math.max(1, hd.ry * H));
        const g = m.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1 - feather, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = g;
        m.beginPath(); m.arc(0, 0, 1, 0, Math.PI * 2); m.fill();
        m.restore();
      }
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(mask, 0, 0);
    }
    const note = opts.safe ? (c) => drawSafeNote(c, W, H, opts.safeText || 'Previews on the EroScripts post', opts.safeSub || '', opts.safePos) : null;
    return { W, H, base, sharp, note };
  }

  // the still image (no wind)
  function composeBlur(src, sw, sh, heads, opts = {}) {
    const L = blurLayers(src, sw, sh, heads, opts);
    const out = document.createElement('canvas');
    out.width = L.W; out.height = L.H;
    const ctx = out.getContext('2d');
    ctx.drawImage(L.base, 0, 0);
    if (L.note) L.note(ctx);
    if (L.sharp) ctx.drawImage(L.sharp, 0, 0);
    return out;
  }

  // ---------------------------------------------------------------------------
  // Wind: a soft ripple through the blur and a few pale gusts drifting across
  // it. Everything moves a whole number of times per loop, so frame N lines up
  // with frame 0 and the GIF loops without a jump. The seed picks the wind's
  // direction, the gusts' lanes, sizes, speeds and sway, and the tint, so each
  // post gets its own.
  // ---------------------------------------------------------------------------
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function windParams(seed) {
    const r = rng(seed);
    const leftward = r() < 0.5;
    const angle = ((r() * 44 - 22) * Math.PI) / 180 + (leftward ? Math.PI : 0);
    const n = 3 + Math.floor(r() * 3);
    const gusts = Array.from({ length: n }, (_, i) => ({
      lane: (i + 0.2 + r() * 0.6) / n, phase: r(), laps: r() < 0.3 ? 2 : 1,
      len: 0.32 + r() * 0.38, thick: 0.05 + r() * 0.07,
      wave: 0.015 + r() * 0.035, waveF: 1 + Math.floor(r() * 2), wavePh: r() * Math.PI * 2, bright: 0.6 + r() * 0.4
    }));
    const ripple = { k1: 2 + Math.floor(r() * 3), k2: 5 + Math.floor(r() * 4), ph1: r() * 6.283, ph2: r() * 6.283, t2: r() < 0.5 ? 1 : 2, sign: leftward ? -1 : 1 };
    const tint = r() < 0.55 ? [255, 255, 255] : [167, 230, 255];
    return { angle, gusts, ripple, tint };
  }
  const TAU = Math.PI * 2;
  // t: 0..1 through the loop. strength: 0..2 (1 = default, subtle)
  function windFrame(ctx, L, wp, t, strength = 1) {
    const { W, H } = L;
    // 1) ripple: thin horizontal strips nudged sideways
    ctx.drawImage(L.base, 0, 0);
    const amp = W * 0.0035 * strength, rp = wp.ripple, step = 3;
    for (let y = 0; y < H; y += step) {
      const v = y / H;
      const dx = amp * (0.6 * Math.sin(TAU * (rp.k1 * v) - rp.sign * TAU * t + rp.ph1) + 0.4 * Math.sin(TAU * (rp.k2 * v) - rp.sign * TAU * rp.t2 * t + rp.ph2));
      ctx.drawImage(L.base, 0, y, W, Math.min(step, H - y), dx, y, W, Math.min(step, H - y));
    }
    // 2) the note sits under the wind
    if (L.note) L.note(ctx);
    // 3) gusts: chains of soft blobs travelling along the wind direction
    const D = Math.hypot(W, H);
    const ux = Math.cos(wp.angle), uy = Math.sin(wp.angle), vx = -uy, vy = ux;
    const [tr, tg, tb] = wp.tint;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const g of wp.gusts) {
      const lenPx = g.len * D, travel = D + lenPx;
      const sPos = (((g.phase + g.laps * t) % 1) * travel) - travel / 2;
      const lat = (g.lane - 0.5) * D * 0.85 + Math.sin(TAU * t + g.wavePh) * g.wave * D;
      const m = 8;
      for (let j = 0; j < m; j++) {
        const f = j / (m - 1);
        const along = sPos + (f - 0.5) * lenPx;
        const sway = Math.sin(TAU * (g.waveF * f) + g.wavePh + TAU * t) * g.wave * D * 0.6;
        const cx = W / 2 + ux * along + vx * (lat + sway), cy = H / 2 + uy * along + vy * (lat + sway);
        const rad = g.thick * H * (0.6 + 0.4 * Math.sin(Math.PI * f));
        const a = 0.11 * strength * g.bright * Math.sin(Math.PI * f);
        if (a <= 0.002) continue;
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(wp.angle); ctx.scale(2.4, 1);
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        gr.addColorStop(0, `rgba(${tr},${tg},${tb},${a})`);
        gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    // 4) the sharp heads on top: no wind inside the ovals
    if (L.sharp) ctx.drawImage(L.sharp, 0, 0);
  }

  // Render the wind loop to an animated GIF. job: { src, sw, sh, heads, opts, wind: {seed, strength, seconds}, fps, outPath, ffmpeg, onProgress }
  async function renderWindGif(job) {
    const api = window.api;
    const L = blurLayers(job.src, job.sw, job.sh, job.heads, job.opts);
    const wp = windParams(job.wind.seed);
    const fps = job.fps || 12;
    const n = Math.max(8, Math.round((job.wind.seconds || 4) * fps));
    const canvas = document.createElement('canvas');
    canvas.width = L.W; canvas.height = L.H;
    const ctx = canvas.getContext('2d');
    const id = await api.encodeBegin();
    for (let i = 0; i < n; i++) {
      windFrame(ctx, L, wp, i / n, (job.wind.strength == null ? 50 : job.wind.strength) / 50);
      const buf = await U.canvasToBuffer(canvas, 'image/jpeg', 0.95);
      await api.encodeFrame(id, i, buf, 'jpg');
      if (job.onProgress) job.onProgress((i + 1) / n);
    }
    const res = await api.encodeFinish(id, { fps, format: 'gif', gifPalette: 'full', outPath: job.outPath, ffmpeg: job.ffmpeg });
    if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
    return { path: res.outPath, size: res.size, w: L.W, h: L.H, format: 'gif', frames: n };
  }

  // Patreon-safe note: a dark band across the fully blurred image.
  // the Patreon-safe note's box. pos: { x, y } centre (0..1), size (1 = normal), angle (degrees)
  let measureCtx = null;
  function safeNoteBox(W, H, text, sub, pos, ctx) {
    const p = { x: 0.5, y: 0.5, size: 1, angle: 0, ...(pos || {}) };
    const m = ctx || measureCtx || (measureCtx = document.createElement('canvas').getContext('2d'));
    const big = Math.max(10, Math.round(Math.max(18, W * 0.045) * p.size));
    const small = Math.round(big * 0.55);
    m.save();
    m.font = `700 ${big}px "Segoe UI", system-ui, sans-serif`;
    const tw = m.measureText(text).width;
    m.font = `500 ${small}px "Segoe UI", system-ui, sans-serif`;
    const sw = sub ? m.measureText(sub).width : 0;
    m.restore();
    const bw = Math.min(W * 0.92 * Math.max(1, p.size), Math.max(tw, sw) + big * 1.6);
    const bh = big * 1.9 + (sub ? small * 1.5 : 0);
    return { cx: p.x * W, cy: p.y * H, w: bw, h: bh, angle: p.angle || 0, big, small };
  }
  function drawSafeNote(ctx, W, H, text, sub, pos) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 0, W, H);
    const b = safeNoteBox(W, H, text, sub, pos, ctx);
    const { big, small, w: bw, h: bh } = b;
    ctx.save();
    ctx.translate(b.cx, b.cy); ctx.rotate((b.angle * Math.PI) / 180);
    const bx = -bw / 2, by = -bh / 2;
    ctx.fillStyle = 'rgba(12,14,20,0.82)';
    AIR.Gfx.roundRect(ctx, bx, by, bw, bh, big * 0.6); ctx.fill();
    ctx.strokeStyle = '#3ABEF9'; ctx.lineWidth = Math.max(2, big * 0.08);
    AIR.Gfx.roundRect(ctx, bx, by, bw, bh, big * 0.6); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${big}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(text, 0, by + big * 0.95, bw - big);
    if (sub) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `500 ${small}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(sub, 0, by + big * 1.75 + small * 0.5, bw - big);
    }
    ctx.restore();
    return b;
  }

  AIR.Render = { safeNoteBox, tagBox, drawFramed, drawSplit, splitGeom, layoutSize, deviceBox, OVERLAY_DEFAULT, drawComposite, seek, loadVideo, renderClip, exportHeatmap, exportSpeedLine, composeBlur, blurLayers, windParams, windFrame, renderWindGif };
})(window.AIR);
