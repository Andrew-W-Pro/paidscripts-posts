// Patreon image effects, one per membership tier. Every effect is a pure
// distortion: the blurred picture itself bends, ripples and swirls (like a
// liquify / wave-warp), with nothing drawn on top. Each is a seamless loop:
// everything moving repeats a whole number of times per loop, so the last
// frame flows back into the first.
//
//   breeze      a gentle flowing waver, like heat or a breeze over water
//   ripple      rings of ripples spreading from a few points
//   swell       big, slow waves heaving the whole picture
//   riptide     a strong current dragging a band of the picture one way
//   waterspout  a tornado funnel spinning as it travels through the scene
//   hurricane   spiral rain bands winding into a calm eye, seen from above
//
// The sharp head ovals are never distorted (they're drawn on top, still).
// The Patreon-safe note bends with the picture, but only lightly
// (noteAmount), so it stays readable while the effect moves through it.
// The seed picks each effect's layout (direction, centres, sizes), so every
// post gets its own look; strength 1 = default.
window.AIR = window.AIR || {};
(function (AIR) {
  const U = AIR.U, R = AIR.Render;
  const TAU = Math.PI * 2;
  const frac = (x) => x - Math.floor(x);

  const LIST = [
    { id: 'breeze', label: 'Breeze', hint: 'a gentle flowing waver' },
    { id: 'ripple', label: 'Ripple', hint: 'rings of ripples spreading out' },
    { id: 'swell', label: 'Swell', hint: 'big, slow heaving waves' },
    { id: 'riptide', label: 'Riptide', hint: 'a current dragging the picture one way' },
    { id: 'waterspout', label: 'Waterspout', hint: 'a tornado sweeping through the scene', seconds: 6 },
    { id: 'hurricane', label: 'Hurricane', hint: 'spiral bands winding into an eye', seconds: 5 }
  ];

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Liquid turbulence: a few sine waves in different directions, each moving a
  // whole number of times per loop. Returns a smooth value about -1..1.
  function makeTurb(r, n, scaleLo, scaleHi) {
    return Array.from({ length: n }, () => {
      const a = r() * TAU;
      const k = TAU / (scaleLo + r() * (scaleHi - scaleLo));
      return { kx: Math.cos(a) * k, ky: Math.sin(a) * k, m: (r() < 0.5 ? 1 : -1) * (1 + Math.floor(r() * 2)), ph: r() * TAU, w: 0.5 + r() * 0.5 };
    });
  }
  function turb(T, x, y, t) {
    let v = 0, sw = 0;
    for (const w of T) { v += w.w * Math.sin(w.kx * x + w.ky * y + TAU * w.m * t + w.ph); sw += w.w; }
    return v / (sw || 1) * 1.6;
  }

  // ---------------------------------------------------------------------------
  // The warp. A displacement field is sampled on a coarse grid (every 4 px)
  // and interpolated; each output pixel shows the blurred base at
  // (x + dx, y + dy), mirrored at the edges. The note layer (if any) is
  // sampled with a smaller displacement and blended on top.
  // field(x, y, t, s, out) writes [dx, dy] in pixels.
  // ---------------------------------------------------------------------------
  function warp(ctx, L, field, t, s, noteAmount = 0.22) {
    const { W, H } = L;
    if (!L.baseData) L.baseData = new Uint32Array(L.base.getContext('2d').getImageData(0, 0, W, H).data.buffer);
    if (L.note && !L.noteData) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      L.note(c.getContext('2d'));
      L.noteData = new Uint32Array(c.getContext('2d').getImageData(0, 0, W, H).data.buffer);
    }
    if (!L.outImg || L.outImg.width !== W || L.outImg.height !== H) L.outImg = new ImageData(W, H);
    const src = L.baseData, note = L.noteData || null, dst = new Uint32Array(L.outImg.data.buffer);
    const G = 4, gw = Math.ceil(W / G) + 1, gh = Math.ceil(H / G) + 1;
    if (!L.gx || L.gx.length !== gw * gh) { L.gx = new Float32Array(gw * gh); L.gy = new Float32Array(gw * gh); }
    const gx = L.gx, gy = L.gy, o = [0, 0];
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        o[0] = 0; o[1] = 0;
        field(i * G, j * G, t, s, o);
        gx[j * gw + i] = o[0]; gy[j * gw + i] = o[1];
      }
    }
    const W2 = 2 * W - 2, H2 = 2 * H - 2;
    // the note sways with the same field, scaled down as a whole (so it bends
    // smoothly and never tears) until its largest shift is about 1% of the height
    let maxMag = 0;
    if (note) for (let k = 0; k < gx.length; k++) { const m = Math.abs(gx[k]) + Math.abs(gy[k]); if (m > maxMag) maxMag = m; }
    const nk = maxMag ? Math.min(noteAmount, (0.012 * H) / maxMag) : 0;
    const mir = (v, n, n2) => { v = v < 0 ? -v : v; v = v % n2; return v >= n ? n2 - v : v; };
    for (let y = 0; y < H; y++) {
      const j = (y / G) | 0, fy = (y - j * G) / G, row = j * gw;
      for (let x = 0; x < W; x++) {
        const i = (x / G) | 0, fx = (x - i * G) / G;
        const a = row + i, b = a + 1, c = a + gw, d = c + 1;
        const dx = (gx[a] * (1 - fx) + gx[b] * fx) * (1 - fy) + (gx[c] * (1 - fx) + gx[d] * fx) * fy;
        const dy = (gy[a] * (1 - fx) + gy[b] * fx) * (1 - fy) + (gy[c] * (1 - fx) + gy[d] * fx) * fy;
        const sx = mir((x + dx + 0.5) | 0, W, W2), sy = mir((y + dy + 0.5) | 0, H, H2);
        let px = src[sy * W + sx];
        if (note) {
          let nx = (x + dx * nk + 0.5) | 0, ny = (y + dy * nk + 0.5) | 0;
          if (nx < 0) nx = 0; else if (nx >= W) nx = W - 1;
          if (ny < 0) ny = 0; else if (ny >= H) ny = H - 1;
          const n = note[ny * W + nx], na = n >>> 24;
          if (na) {
            const k = na / 255, ik = 1 - k;
            const r = ((n & 255) * k + (px & 255) * ik) | 0;
            const g = (((n >>> 8) & 255) * k + ((px >>> 8) & 255) * ik) | 0;
            const bl = (((n >>> 16) & 255) * k + ((px >>> 16) & 255) * ik) | 0;
            px = (255 << 24 | bl << 16 | g << 8 | r) >>> 0;
          }
        }
        dst[y * W + x] = px;
      }
    }
    ctx.putImageData(L.outImg, 0, 0);
  }

  // ---------------------------------------------------------------------------
  // The six distortions. Each returns a field(x, y, t, s, out) for a W x H frame.
  // ---------------------------------------------------------------------------
  const FIELDS = {
    // gentle flowing waver: soft horizontal waves sliding down, a little lift
    breeze: {
      params: (r) => ({ k1: 2 + Math.floor(r() * 2), k2: 4 + Math.floor(r() * 3), ph1: r() * TAU, ph2: r() * TAU, dir: r() < 0.5 ? 1 : -1, T: makeTurb(r, 3, 0.5, 0.9) }),
      field: (p, W, H) => {
        const A = 0.018 * H;
        return (x, y, t, s, o) => {
          const v = y / H, u = x / W;
          o[0] = s * A * (0.65 * Math.sin(TAU * (p.k1 * v) - p.dir * TAU * t + p.ph1) + 0.35 * Math.sin(TAU * (p.k2 * v) - p.dir * TAU * 2 * t + p.ph2));
          o[1] = s * A * 0.45 * (Math.sin(TAU * (2 * u) - p.dir * TAU * t + p.ph2) + 0.5 * turb(p.T, x / H, y / H, t));
        };
      }
    },
    // rings of ripples spreading out from a few points
    ripple: {
      params: (r) => ({
        drops: Array.from({ length: 2 + Math.floor(r() * 2) }, () => ({ x: 0.12 + r() * 0.76, y: 0.15 + r() * 0.7, wl: 0.07 + r() * 0.05, m: 1 + Math.floor(r() * 2), ph: r() * TAU, w: 0.6 + r() * 0.4 }))
      }),
      field: (p, W, H) => {
        const D = Math.hypot(W, H), A = 0.03 * H;
        const drops = p.drops.map((d) => ({ ...d, cx: d.x * W, cy: d.y * H, wl: d.wl * H }));
        return (x, y, t, s, o) => {
          for (const d of drops) {
            const ex = x - d.cx, ey = y - d.cy, r = Math.hypot(ex, ey) || 1;
            const fall = Math.exp(-r / (0.55 * D)) * Math.min(1, r / (0.5 * d.wl));
            const a = s * A * d.w * fall * Math.sin(TAU * (r / d.wl - d.m * t) + d.ph);
            o[0] += (a * ex) / r; o[1] += (a * ey) / r;
          }
        };
      }
    },
    // big, slow waves heaving the whole picture
    swell: {
      params: (r) => ({ angle: ((r() * 50 - 25) * Math.PI) / 180 + (r() < 0.5 ? Math.PI : 0), l1: 0.55 + r() * 0.3, ph1: r() * TAU, ph2: r() * TAU, T: makeTurb(r, 3, 0.6, 1.2) }),
      field: (p, W, H) => {
        const ca = Math.cos(p.angle), sa = Math.sin(p.angle), l1 = p.l1 * W, l2 = l1 / 2.3, A = 0.05 * H;
        return (x, y, t, s, o) => {
          const u = (x - W / 2) * ca + (y - H / 2) * sa;
          const ph = TAU * (u / l1 - t) + p.ph1;
          const h = Math.sin(ph) + 0.35 * Math.sin(TAU * (u / l2 - 2 * t) + p.ph2);
          const n = 0.25 * turb(p.T, x / H, y / H, t);
          // heave across the wave, a roll along it
          o[0] = s * A * (0.45 * Math.cos(ph) * ca - h * sa * 0.6 + n);
          o[1] = s * A * (h * ca * 0.6 + 0.45 * Math.cos(ph) * sa + n);
        };
      }
    },
    // a strong current dragging a band of the picture one way, churning at its edges
    riptide: {
      params: (r) => ({ angle: r() * TAU, channel: (r() - 0.5) * 0.3, width: 0.22 + r() * 0.12, wv: 0.1 + r() * 0.08, ph: r() * TAU, T: makeTurb(r, 4, 0.15, 0.4) }),
      field: (p, W, H) => {
        const D = Math.hypot(W, H), ca = Math.cos(p.angle), sa = Math.sin(p.angle);
        const A = 0.07 * D, v0 = p.channel * D, wd = p.width * D, wv = p.wv * D;
        return (x, y, t, s, o) => {
          const cx = x - W / 2, cy = y - H / 2;
          const v = -cx * sa + cy * ca;
          const q = (v - v0) / wd, near = Math.exp(-q * q);
          // drag along the current in pulses that travel downstream
          const along = s * A * near * (0.55 + 0.45 * Math.sin(TAU * ((cx * ca + cy * sa) / (1.1 * D) + v / wv) - TAU * t + p.ph));
          const churn = s * 0.018 * D * (0.4 + near) * turb(p.T, x / H, y / H, t);
          const pull = -s * 0.02 * D * Math.tanh((v - v0) / (0.15 * D)) * (0.6 + 0.4 * Math.sin(TAU * t));
          o[0] = -along * ca - pull * sa + churn;
          o[1] = -along * sa + pull * ca + churn * 0.7;
        };
      }
    },
    // a tornado: a funnel that tapers to a fine point, the scene wrapped
    // around it and spinning, ripples spreading through the whole picture from
    // its tip. Paths:
    //   edge    its point is pinned to an edge of the picture and the funnel
    //           swings back and forth from it, like a pendulum
    //   pivot   its point sits in the scene and the funnel turns all the way
    //           around it, once per loop
    //   across  it stands upright and travels across the scene (entering and
    //           leaving off-screen, so the loop is seamless)
    waterspout: {
      params: (r, o = {}) => ({
        path: ['edge', 'pivot', 'across'].includes(o.path) ? o.path : 'edge',
        dir: r() < 0.5 ? 1 : -1, spin: r() < 0.5 ? 1 : -1,
        side: Math.floor(r() * 4), along: 0.3 + r() * 0.4, // edge: which border, and where on it
        px: 0.35 + r() * 0.3, py: 0.42 + r() * 0.25, a0: r() * TAU, // pivot point and start angle
        lean: (r() - 0.5) * 0.25, bend: (r() - 0.5) * 0.1, wTop: 0.15 + r() * 0.05,
        groundY: 0.86 + r() * 0.08, ph: r() * TAU, wl: 0.1 + r() * 0.04
      }),
      field: (p, W, H) => {
        const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
        const D = Math.hypot(W, H), wTip = 0.004 * W, wTop = p.wTop * W;
        // tip position, axis angle (pointing from the tip to the wide end), length
        const pose = (t) => {
          if (p.path === 'across') {
            const m = 0.25 * W;
            const x = p.dir > 0 ? -m + (W + 2 * m) * t : W + m - (W + 2 * m) * t;
            const y = p.groundY * H + 0.015 * H * Math.sin(TAU * 2 * t + p.ph);
            return { x, y, ang: -Math.PI / 2 + p.lean * 0.5 + 0.06 * Math.sin(TAU * t + p.ph), len: y * 0.95, env: Math.sin(Math.PI * t) };
          }
          if (p.path === 'pivot') {
            return { x: p.px * W, y: p.py * H, ang: p.a0 + p.dir * TAU * t, len: 0.6 * Math.min(W, H), env: 1 };
          }
          // edge: the point sits on a border, the funnel swings into the picture
          const sides = [
            { x: p.along * W, y: H, inward: -Math.PI / 2, len: 0.9 * H },
            { x: W, y: p.along * H, inward: Math.PI, len: 0.55 * W },
            { x: p.along * W, y: 0, inward: Math.PI / 2, len: 0.9 * H },
            { x: 0, y: p.along * H, inward: 0, len: 0.55 * W }
          ];
          const sd = sides[p.side];
          return { x: sd.x, y: sd.y, ang: sd.inward + p.dir * 0.9 * Math.sin(TAU * t + p.ph) * 0.75, len: sd.len, env: 1 };
        };
        let cacheT = -1, P = null;
        return (x, y, t, s, o) => {
          if (t !== cacheT) {
            P = pose(t); P.ax = Math.cos(P.ang); P.ay = Math.sin(P.ang); cacheT = t;
            // The funnel keeps going (and widening) until it is well past the
            // picture's far side, so its wide end is never seen: reach = the
            // farthest corner along the axis, plus room for its width.
            const M = Math.max(W, H);
            P.reach = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([cx, cy]) => (cx - P.x) * P.ax + (cy - P.y) * P.ay)) + 0.35 * M;
            // where the funnel's centre line leaves the picture: the cloud swirl sits just past it
            const tx = P.ax > 1e-6 ? (W - P.x) / P.ax : P.ax < -1e-6 ? -P.x / P.ax : Infinity;
            const ty = P.ay > 1e-6 ? (H - P.y) / P.ay : P.ay < -1e-6 ? -P.y / P.ay : Infinity;
            P.cloud = Math.max(0, Math.min(tx, ty)) + 0.1 * M;
          }
          const ax = P.ax, ay = P.ay, nx = -ay, ny = ax;
          const dx = x - P.x, dy = y - P.y;
          const r = Math.hypot(dx, dy);
          // ripples running out through the whole scene from the point
          const rip = s * 0.02 * H * P.env * Math.exp(-r / (1.1 * D)) * Math.min(1, r / (0.05 * H)) * Math.sin(TAU * (r / (p.wl * H) - 2 * t) + p.ph);
          if (r > 0.5) { o[0] += (rip * dx) / r; o[1] += (rip * dy) / r; }
          // a small swirl right at the point
          const Rd = 0.08 * H;
          if (r < Rd) {
            const f = 1 - r / Rd, th = p.spin * s * 2.2 * f * f * (1 + 0.25 * Math.sin(TAU * 2 * t));
            const c = Math.cos(th), sn = Math.sin(th);
            o[0] += P.x + dx * c - dy * sn - x;
            o[1] += P.y + dx * sn + dy * c - y;
          }
          // the funnel
          const along = dx * ax + dy * ay, f = along / P.len;
          if (f > -0.02 && along < P.reach) {
            const fc = Math.min(1, Math.max(0, f));
            const w = (wTip + (wTop - wTip) * Math.pow(fc, 1.3)) * (f > 1 ? 1 + 0.6 * (f - 1) : 1); // keeps widening past its usual length
            const cen = p.bend * W * Math.sin(Math.PI * fc) + 0.01 * W * Math.sin(TAU * (2 * fc - 2 * t) + p.ph);
            const perp = dx * nx + dy * ny;
            const u = (perp - cen) / w;
            if (u > -1.35 && u < 1.35) {
              // wrap a band 2.4x wider than the funnel around it and spin it
              const uc = Math.max(-1, Math.min(1, u));
              const beta = p.spin * (TAU * 2 * t + 2.2 * fc);
              const srcPerp = cen + w * 2.4 * Math.sin(Math.asin(uc) + beta);
              const edge = 1 - sm(0.8, 1.35, Math.abs(u));
              const ends = sm(-0.02, 0.04, f) * (1 - sm(P.reach - 0.15 * P.len, P.reach, along)); // fades out only off-screen
              const k = Math.min(1.2, s) * edge * ends * P.env;
              const sp = (srcPerp - perp) * k;
              const rise = 0.05 * H * k * (0.6 + 0.4 * Math.sin(TAU * (3 * fc - 3 * t))) * (1 - 0.5 * fc);
              o[0] += nx * sp - ax * rise;
              o[1] += ny * sp - ay * rise;
            }
          }
          // the wall cloud: a wide, slow swirl just past the picture's edge where
          // the funnel leaves it (only its inner part shows)
          const cx = P.x + ax * P.cloud, cy = P.y + ay * P.cloud;
          const wx = x - cx, wy = y - cy, wr = Math.hypot(wx, wy), Rw = 0.3 * Math.max(W, H);
          if (wr < Rw) {
            const g = 1 - wr / Rw, th = p.spin * s * 1.5 * g * g * (1 + 0.2 * Math.sin(TAU * t)) * P.env;
            const c = Math.cos(th), sn = Math.sin(th);
            o[0] += cx + wx * c - wy * sn - x;
            o[1] += cy + wx * sn + wy * c - y;
          }
        };
      }
    },
    // a hurricane from above: spiral rain bands winding into a calm, round eye,
    // the bands turning around it
    hurricane: {
      params: (r) => ({ x: 0.38 + r() * 0.24, y: 0.38 + r() * 0.24, spin: r() < 0.5 ? 1 : -1, arms: 2 + Math.floor(r() * 3), tight: 1.8 + r() * 0.8, ph: r() * TAU, T: makeTurb(r, 4, 0.25, 0.6) }),
      field: (p, W, H) => {
        const cx = p.x * W, cy = p.y * H, D = Math.hypot(W, H), Rm = 0.95 * D, rEye = 0.065 * H;
        const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
        return (x, y, t, s, o) => {
          const ex = x - cx, ey = y - cy, r = Math.max(1, Math.hypot(ex, ey));
          const phi = Math.atan2(ey, ex);
          const fall = Math.max(0, 1 - r / Rm);
          const eyeT = sm(rEye, 2.4 * rEye, r);
          const lnr = Math.log(Math.max(1, Rm / r));
          // the spiral: the twist grows toward the eye (a log spiral), calm inside it
          const th = p.spin * s * 1.15 * lnr * eyeT * (1 + 0.1 * Math.sin(TAU * t));
          // rain bands: spiral arms that turn one arm-spacing per loop
          const band = Math.sin(p.arms * phi + p.spin * p.tight * Math.log(r / rEye) - p.spin * TAU * t + p.ph);
          const rr = r < rEye ? r * (0.82 + 0.18 * (r / rEye)) // a clean, slightly magnified eye
            : r * (1 + 0.12 * s * band * eyeT * fall);
          const ang = phi + th + 0.3 * s * band * eyeT * fall * p.spin;
          const n = s * 0.008 * D * fall * eyeT * turb(p.T, x / H, y / H, t);
          o[0] = cx + Math.cos(ang) * rr - x + n;
          o[1] = cy + Math.sin(ang) * rr - y + n * 0.8;
        };
      }
    }
  };

  // opts: per-effect options (waterspout: { path: 'edge' | 'across' })
  function params(id, seed, opts) {
    const F = FIELDS[id] || FIELDS.breeze;
    return { id: FIELDS[id] ? id : 'breeze', p: F.params(rng(seed), opts || {}) };
  }
  // one frame of an effect into ctx (sized L.W x L.H); t 0..1 through the loop
  function frame(ctx, L, id, prm, t, strength = 1) {
    const F = FIELDS[prm && prm.id] || FIELDS[id] || FIELDS.breeze;
    const p = prm && prm.p ? prm.p : F.params(rng(1));
    if (!L._field || L._fieldFor !== p || L._fieldW !== L.W) { L._field = F.field(p, L.W, L.H); L._fieldFor = p; L._fieldW = L.W; }
    warp(ctx, L, L._field, t, strength);
    if (L.sharp) ctx.drawImage(L.sharp, 0, 0); // heads stay still and sharp
  }

  // Render an effect loop to an animated GIF.
  // job: { src, sw, sh, heads, opts, fx: {effect, seed, strength, seconds}, fps, outPath, ffmpeg, onProgress }
  async function renderGif(job) {
    const api = window.api;
    const L = R.blurLayers(job.src, job.sw, job.sh, job.heads, job.opts);
    const fx = job.fx || {};
    const prm = params(fx.effect, fx.seed, { path: fx.path });
    const fps = job.fps || 12;
    const n = Math.max(8, Math.round((fx.seconds || 4) * fps));
    const canvas = document.createElement('canvas');
    canvas.width = L.W; canvas.height = L.H;
    const ctx = canvas.getContext('2d');
    const id = await api.encodeBegin();
    for (let i = 0; i < n; i++) {
      frame(ctx, L, fx.effect, prm, i / n, (fx.strength == null ? 50 : fx.strength) / 50);
      if (job.wm && job.wm.on && AIR.Watermark) AIR.Watermark.draw(ctx, L.W, L.H, job.wm.pos, job.wm.variant, i / n, job.wm.opacity);
      const buf = await U.canvasToBuffer(canvas, 'image/jpeg', 0.95);
      await api.encodeFrame(id, i, buf, 'jpg');
      if (job.onProgress) job.onProgress((i + 1) / n);
    }
    const res = await api.encodeFinish(id, { fps, format: 'gif', gifPalette: 'full', outPath: job.outPath, ffmpeg: job.ffmpeg });
    if (!res.ok) throw new Error(res.error || 'ffmpeg failed');
    return { path: res.outPath, size: res.size, w: L.W, h: L.H, format: 'gif', frames: n };
  }

  AIR.Effects = { LIST, params, frame, renderGif, rng };
})(window.AIR);
