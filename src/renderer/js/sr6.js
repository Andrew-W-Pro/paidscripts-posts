// SR6 device model, ported from Funscript Tides (sr6_model.py + the solid
// receiver drawing in device_preview.py). Tides' model is itself a port of the
// osr-emu SR6 emulator (MIT, ayvasoftware) using the SR6 firmware's servo maths,
// so the arms, links and pitchers move exactly as on the real device.
//
// Camera poses use Tides' convention: yaw 0 = looking at the servo base side
// (Tides calls that "Front"), yaw 180 = looking at the receiver with the base
// behind it. elev = degrees above the device, roll = picture turn.
window.AIR = window.AIR || {};
(function (AIR) {
  // ---------------------------------------------------------------- vectors
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const n = Math.max(norm(a), 1e-12); return [a[0] / n, a[1] / n, a[2] / n]; };
  const mv = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const mm = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
  const tr = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const X = [1, 0, 0], Y = [0, 1, 0];

  function axisAngle(axis, ang) {
    const n = norm(axis);
    if (n < 1e-12) return I3;
    const [x, y, z] = [axis[0] / n, axis[1] / n, axis[2] / n];
    const c = Math.cos(ang), s = Math.sin(ang), C = 1 - c;
    return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
      [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
      [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
  }
  const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
  const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
  const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const rad = (d) => (d * Math.PI) / 180;

  // ---------------------------------------------------------------- geometry (mm, SR6 frame)
  const ARM_LEN = 50, LINK_LEN = 175, PITCH_ARM_LEN = 75, PITCH_LINK_LEN = 185, COLLAR_SPAN = 145.5, STROKE_GAIN = 1.2;
  const UPPER_LEFT = [58.5, 0, 49.92], UPPER_RIGHT = [-58.5, 0, 49.92];
  const LOWER_LEFT = [58.5, 30, 49.92], LOWER_RIGHT = [-58.5, 30, 49.92];
  const PITCH_LEFT = [14.318, -29.72, 49.325], PITCH_RIGHT = [-14.318, -29.72, 49.325];
  const BASE_MIN = [-58.2, -69.0, -0.1], BASE_MAX = [58.4, 68.0, 77.9];
  const SERVO_MIN = [-59.3, -10.8, 18.3], SERVO_MAX = [59.3, 40.8, 59.5];
  const COLLAR_HALF = [70.0, 55.0], COLLAR_Y = [-60.0, 28.0];
  const SLEEVE = [[27.0, 48.3], [-69.0, 48.3], [-88.0, 40.0], [-126.0, 34.4], [-165.0, 33.6], [-184.0, 30.5]];

  const map = (v, a, b, c = 0, d = 1) => ((v - a) * (d - c)) / (b - a) + c;
  const pulseToAngle = (v, k = 1) => map(v, 0, 65535, rad(-180 * k), rad(180 * k));

  function servoAngles(v) {
    const g = (k) => Math.min(Math.max(v[k] == null ? 0.5 : v[k], 0), 0.9999);
    const main = (x, y) => {
      x /= 100; y /= 100;
      const a = Math.atan2(x, y);
      const t = x * x + y * y;
      let e = (t - 28125) / (100 * Math.sqrt(t));
      e = Math.min(1, Math.max(-1, e));
      return 637 * (a + Math.acos(e) - 3.14159);
    };
    const pitcher = (x, y, z, p) => {
      p *= 1745e-7;
      x += 5500 * Math.sin(0.2618 + p);
      y -= 5500 * Math.cos(0.2618 + p);
      x /= 100; y /= 100; z /= 100;
      const e = 36250 - (75 + z) * (75 + z);
      const a = Math.atan2(x, y);
      const r = x * x + y * y;
      let s = (r + 5625 - e) / (150 * Math.sqrt(r));
      s = Math.min(1, Math.max(-1, s));
      return 637 * (a + Math.acos(s) - 3.14159);
    };
    const roll = map(g('roll'), 0, 0.9999, -3000, 3000);
    const pitch = map(g('pitch'), 0, 0.9999, -2500, 2500);
    const surge = map(g('surge'), 0, 0.9999, -3000, 3000);
    const stroke = map(g('stroke'), 0, 0.9999, -6000 * STROKE_GAIN, 6000 * STROKE_GAIN);
    const sway = map(g('sway'), 0, 0.9999, -3000, 3000);
    const ll = main(16248 - surge, 1500 + stroke + roll);
    const ul = main(16248 - surge, 1500 - stroke - roll);
    const ur = main(16248 - surge, 1500 - stroke + roll);
    const lr = main(16248 - surge, 1500 + stroke - roll);
    const lp = pitcher(16248 - surge, 4500 - stroke, sway - 1.5 * roll, -pitch);
    const rp = pitcher(16248 - surge, 4500 - stroke, 1.5 * roll - sway, -pitch);
    const cen = 1515.105, cl = 1580, cr = 1450.21, us = 1e6 / 330;
    const clamp = (a, lo, hi) => Math.max(lo, Math.min(a, hi));
    const to16 = (a) => map(a, 0, us, 0, 65535);
    return {
      lower_left: pulseToAngle(to16(cen - ll), 0.5) - Math.PI,
      upper_left: pulseToAngle(to16(cen + ul), 0.5),
      lower_right: pulseToAngle(to16(cen + lr), -0.5) - Math.PI,
      upper_right: pulseToAngle(to16(cen - ur), -0.5),
      pitch_left: pulseToAngle(to16(clamp(cl - lp, 980, 2580)), -0.5),
      pitch_right: pulseToAngle(to16(clamp(cr + rp, 450.21, 2050.21)), 0.5)
    };
  }

  const armTip = (pivot, ang, side = 1) => add(add(pivot, mv(axisAngle(X, ang), [0, -ARM_LEN, 0])), mul(X, 14.5 * side));

  function sphereCircle(a, ra, b, rb) {
    const d = sub(b, a);
    const L = norm(d);
    if (L === 0 || ra + rb < L || L + Math.min(ra, rb) < Math.max(ra, rb)) return null;
    const k = 0.5 + (ra * ra - rb * rb) / (2 * L * L);
    return [add(a, mul(d, k)), Math.sqrt(Math.max(0, ra * ra - k * k * L * L))];
  }
  function linkEnd(up, lo) {
    const c = sphereCircle(up, LINK_LEN, lo, LINK_LEN);
    if (!c || c[1] === 0) return null;
    const t = unit(cross(sub(up, lo), X));
    return [add(c[0], mul(t, c[1])), c[0], c[1]];
  }
  function circleSphere(centre, radius, normal, sc, sr) {
    const n = unit(normal);
    const r = dot(n, sub(centre, sc));
    if (Math.abs(r) > sr) return [];
    const s = add(mul(n, r), sc);
    const c = sphereCircle(s, Math.sqrt(sr * sr - r * r), centre, radius);
    if (!c) return [];
    const [a, l] = c;
    if (l === 0) return [a];
    const k = unit(cross(sub(s, centre), n));
    return [sub(a, mul(k, l)), add(a, mul(k, l))];
  }

  // values: axis -> 0..100 (stroke, surge, sway, twist, roll, pitch)
  function pose(values) {
    const v = {};
    for (const k of ['stroke', 'surge', 'sway', 'twist', 'roll', 'pitch']) v[k] = (values && values[k] != null ? values[k] : 50) / 100;
    const ang = servoAngles(v);
    const tips = {
      upper_left: armTip(UPPER_LEFT, ang.upper_left), upper_right: armTip(UPPER_RIGHT, ang.upper_right, -1),
      lower_left: armTip(LOWER_LEFT, ang.lower_left), lower_right: armTip(LOWER_RIGHT, ang.lower_right, -1)
    };
    const left = linkEnd(tips.upper_left, tips.lower_left), right = linkEnd(tips.upper_right, tips.lower_right);
    if (!left || !right) return null;
    let [U, kc, G] = left;
    let [V, wc, j] = right;
    const gap = norm(sub(V, U));
    if (gap > COLLAR_SPAN) {
      const n = (gap - COLLAR_SPAN) / 2;
      const Vo = V, Uo = U;
      V = add(V, mul(unit(sub(Uo, Vo)), n));
      U = add(U, mul(unit(sub(Vo, Uo)), n));
    }
    const e = 30 * ((v.sway - 0.5) / 0.5);
    if (e) {
      V = add(mv(axisAngle(Y, e / j), sub(V, wc)), wc);
      U = add(mv(axisAngle(Y, e / G), sub(U, kc)), kc);
    }
    const t = v.pitch * rad(50) - rad(25);
    const K = unit(sub(V, U));
    const i = [-1, 0, 0];
    const ax = cross(i, K);
    const Rroll = norm(ax) > 1e-9 ? axisAngle(ax, Math.acos(Math.min(1, Math.max(-1, dot(i, K))))) : I3;
    const R = mm(Rroll, axisAngle(X, t));
    const Rp = mm(Rroll, axisAngle(X, t - rad(14.763202965644615)));
    const fn = add(mv(Rp, [0, -55, 0]), U);
    const fnR = add(fn, sub(V, U));
    const pitcherTip = (pivot, target) => {
      const pts = circleSphere(pivot, PITCH_ARM_LEN, [-1, 0, 0], target, PITCH_LINK_LEN);
      if (!pts.length) return add(pivot, [0, -PITCH_ARM_LEN, 0]);
      return pts.length === 1 || pts[0][1] < pts[1][1] ? pts[0] : pts[1];
    };
    const twist = axisAngle([0, -1, 0], v.twist * rad(240) - rad(120));
    return {
      tips, U, V, center: mul(add(U, V), 0.5), R, R_case: mm(R, twist),
      pitch_tips: { left: pitcherTip(PITCH_LEFT, fn), right: pitcherTip(PITCH_RIGHT, fnR) },
      pitch_ends: { left: fn, right: fnR }
    };
  }

  // ---------------------------------------------------------------- drawing frame
  const MM = 1 / 200, REST_Y = 0.45;
  const REST = pose({});
  const C0 = REST.center.slice();
  const FLIP = [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
  const toView = (p) => { const q = sub(p, C0); return [q[0] * MM, -q[1] * MM + REST_Y, -q[2] * MM]; };
  function devicePose(values) {
    const P = pose(values) || REST;
    return { ...P, R_view: mm(mm(FLIP, P.R), FLIP), R_case_view: mm(mm(FLIP, P.R_case), FLIP), T_view: toView(P.center) };
  }

  // receiver geometry in its own frame (drawing units, +Y up its axis)
  const N = 20;
  const ANG = Array.from({ length: N }, (_, k) => (2 * Math.PI * k) / N);
  const RING_NORMALS = ANG.map((a) => { const m = a + Math.PI / N; return [Math.cos(m), 0, Math.sin(m)]; });
  const ellipse = (hx, hz, y) => ANG.map((a) => [hx * Math.cos(a) * MM, y, hz * Math.sin(a) * MM]);
  const COLLAR = [ellipse(COLLAR_HALF[0], COLLAR_HALF[1], -COLLAR_Y[1] * MM), ellipse(COLLAR_HALF[0], COLLAR_HALF[1], 12 * MM)];
  const SLEEVE_RINGS = SLEEVE.map(([y, r]) => ANG.map((a) => [Math.cos(a) * r * MM, -y * MM, Math.sin(a) * r * MM]));
  // The sleeve's bottom sits inside the collar. Drawing that hidden part let it
  // paint over the collar from some angles, so only the part above the collar
  // top is drawn, and the collar gets a top face (a ring around the sleeve).
  const COLLAR_TOP_Y = 12; // mm, same height as COLLAR[1]
  const SLEEVE_VIS = [[-COLLAR_TOP_Y, SLEEVE[0][1]], ...SLEEVE.slice(1)].map(([y, r]) => ANG.map((a) => [Math.cos(a) * r * MM, -y * MM, Math.sin(a) * r * MM]));

  // ---------------------------------------------------------------- camera
  function cameraBasis(view) {
    const C = mm(mm(ry(rad(view.yaw || 0)), rx(-rad(view.elev || 0))), rz(rad(view.roll || 0)));
    return [[C[0][0], C[1][0], C[2][0]], [C[0][1], C[1][1], C[2][1]], [C[0][2], C[1][2], C[2][2]]];
  }

  const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  const LIGHT = unit([0.4, 0.8, 0.6]);
  const shade = (c, n) => { const k = 0.35 + 0.65 * Math.max(0, dot(n, LIGHT)); return [c[0] * k, c[1] * k, c[2] * k]; };
  const lighter = (c, f) => c.map((x) => Math.min(255, x * f));
  const darker = (c, f) => c.map((x) => x / f);

  const BLUE = [78, 112, 178], DARK = [38, 39, 46];
  const BOXES = [[BASE_MIN, BASE_MAX, [70, 104, 170]], [SERVO_MIN, SERVO_MAX, [32, 33, 38]]];
  // colors for the matte model (Tides) and the toon model (post clips: light
  // parts with black lines, beach blues)
  const PAL = {
    matte: { base: [70, 104, 170], servo: [32, 33, 38], arm: DARK, link: [30, 30, 34], pitch: darker(BLUE, 1.2), hub: [150, 155, 168], tip: [190, 195, 205], uv: [210, 215, 225], collar: BLUE, sleeve: [104, 107, 126], stripe: [235, 235, 245] },
    toon: { base: [53, 114, 239], servo: [214, 221, 233], arm: [236, 239, 245], link: [196, 202, 214], pitch: [58, 190, 249], hub: [255, 255, 255], tip: [255, 255, 255], uv: [255, 255, 255], collar: [53, 114, 239], sleeve: [167, 230, 255], stripe: [255, 255, 255] }
  };
  const FACES = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];

  // ---------------------------------------------------------------- twist indicator
  // The receiver's front (the side facing you in the Front view) is angle
  // FRONT in its own frame. The logo sits on the collar there (the collar
  // doesn't twist), a black line runs up the sleeve from directly above the
  // "I", and when the sleeve twists two bands stretch from the centre to the
  // line: orange when it turned to the left (as you face the device), pink
  // when it turned to the right, with chevrons pointing the way it went.
  const FRONT = 1.5 * Math.PI;
  const DEPTH_NEXT = '#39E58C'; // where the stroke is heading (the depth marks on the front line)
  const DEPTH_NOW = '#FFFFFF'; // the stroke's depth now (a bar across the front line; white, apart from the twist bands' orange and pink)
  const TWIST_LEFT = [255, 138, 61], TWIST_RIGHT = [255, 79, 154];
  const BANDS = [[24, 46, true], [132, 154, false]]; // mm up the sleeve [from, to, shows degrees]
  const LOGO_H = 40; // mm tall: the whole 40 mm collar, so its top and bottom points touch the edges
  let logoImg = null, logoSrc = 'assets/paidscripts-logo.png';
  // the picture on the collar: the Paidscripts.fun logo, or your own (Settings › Your logo)
  function setLogo(src) { if (src && src !== logoSrc) { logoSrc = src; logoImg = null; logo(); } }
  function logo() {
    if (!logoImg && typeof Image !== 'undefined') { logoImg = new Image(); logoImg.src = logoSrc; }
    return logoImg && logoImg.complete && logoImg.naturalWidth ? logoImg : null;
  }
  logo();
  // sleeve radius (mm) at a height (mm above the receiver's origin)
  const SLEEVE_UP = SLEEVE.map(([yy, rr]) => [-yy, rr]);
  function sleeveR(hmm) {
    for (let i = 0; i < SLEEVE_UP.length - 1; i++) {
      const [h0, r0] = SLEEVE_UP[i], [h1, r1] = SLEEVE_UP[i + 1];
      if (hmm <= h1) return r0 + ((r1 - r0) * (hmm - h0)) / (h1 - h0);
    }
    return SLEEVE_UP[SLEEVE_UP.length - 1][1];
  }
  const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };
  // how far the sleeve has turned from centre, in radians; > 0 = to your left as you face it
  function twistOffset(Rc, Rcase) {
    const d = mv(tr(Rc), mv(Rcase, [Math.cos(FRONT), 0, Math.sin(FRONT)]));
    return wrapAngle(Math.atan2(d[2], d[0]) - FRONT);
  }

  // Draw the SR6 into ctx inside (x, y, w, h).
  // values: axis -> 0..100. view: { yaw, elev, roll, zoom }. opts: { grid, bg, accent, label, watermark, bars, active }
  // opts.toon: { outline: '#3ABEF9', width } draws the device with black lines,
  // flat (cel) shading and a colored outline around its silhouette, on a
  // transparent background unless opts.bg is true.
  let toonCanvas = null, silCanvas = null;
  function drawToon(ctx, x, y, w, h, values, view, opts) {
    const t = opts.toon;
    const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
    if (!toonCanvas) { toonCanvas = document.createElement('canvas'); silCanvas = document.createElement('canvas'); }
    for (const c of [toonCanvas, silCanvas]) { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
    const tc = toonCanvas.getContext('2d');
    tc.clearRect(0, 0, W, H);
    const dl = {};
    draw(tc, 0, 0, W, H, values, view, { ...opts, toon: null, bg: false, grid: false, bars: false, label: null, watermark: null, lines: true, depthLabelOut: dl });
    const S = Math.min(W, H) / 360;
    const sc = silCanvas.getContext('2d');
    const ring = (color, radius) => {
      sc.globalCompositeOperation = 'source-over';
      sc.clearRect(0, 0, W, H);
      sc.drawImage(toonCanvas, 0, 0);
      sc.globalCompositeOperation = 'source-in';
      sc.fillStyle = color; sc.fillRect(0, 0, W, H);
      sc.globalCompositeOperation = 'source-over';
      const steps = 16;
      for (let k = 0; k < steps; k++) {
        const a = (2 * Math.PI * k) / steps;
        ctx.drawImage(silCanvas, x + Math.cos(a) * radius, y + Math.sin(a) * radius);
      }
    };
    ctx.save();
    if (opts.bg) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, '#2b2e38'); g.addColorStop(1, '#181a20');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    if (opts.shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10 * S; }
    ring(t.outline || '#3ABEF9', (t.width || 5) * S);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ring('#000', (t.inner || 2) * S);
    ctx.drawImage(toonCanvas, x, y);
    if (dl.label) drawDepthLabel(ctx, dl.label, x, y);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (opts.bars) drawBars(ctx, x, y, w, h, values, opts.active || ['stroke'], opts.accent || '#3ABEF9');
    const shadowText = (txt, xx, yy) => { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(txt, xx + 1, yy + 1); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText(txt, xx, yy); };
    if (opts.label) {
      ctx.font = `600 ${Math.max(9, Math.round(h * 0.042))}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; shadowText(opts.label, x + 8, y + 7);
    }
    if (opts.watermark) {
      ctx.font = `600 ${Math.max(8, Math.round(h * 0.038))}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'top'; shadowText(opts.watermark, x + w - 8, y + 7);
    }
    ctx.restore();
  }

  function drawDepthLabel(ctx, L, ox, oy) {
    ctx.save();
    ctx.font = `800 ${L.size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = L.left ? 'right' : 'left'; ctx.textBaseline = 'middle';
    const x = L.x + ox, y = L.y + oy;
    const tw = ctx.measureText(L.text).width, pad = L.size * 0.28, bx = L.left ? x - tw - pad : x - pad;
    ctx.fillStyle = 'rgba(10,12,20,0.78)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, y - L.size * 0.62, tw + pad * 2, L.size * 1.24, L.size * 0.3); else ctx.rect(bx, y - L.size * 0.62, tw + pad * 2, L.size * 1.24);
    ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(L.text, x, y + L.size * 0.04);
    ctx.restore();
  }
  function draw(ctx, x, y, w, h, values, view, opts = {}) {
    if (opts.toon) { drawToon(ctx, x, y, w, h, values, view, opts); return; }
    const LINES = !!opts.lines;
    const INK = [0, 0, 0];
    const tone = (c, n) => {
      if (!LINES) return shade(c, n);
      // cel shading: three flat bands instead of a smooth falloff
      const d = Math.max(0, dot(n, LIGHT));
      const k = d > 0.62 ? 1.06 : d > 0.25 ? 0.93 : 0.8;
      return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
    };
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (opts.bg !== false) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, '#2b2e38'); g.addColorStop(1, '#181a20');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
    const zoom = view.zoom || 1;
    const [r, u, b] = cameraBasis(view);
    const target = [0, REST_Y + 0.28, 0.32];
    const eye = add(target, mul(b, 2.35 / zoom));
    const f = mul(b, -1);
    // leave room for the axis bars under the device
    const barAxes = opts.bars ? BAR_AXES.filter(([k]) => (opts.active || ['stroke']).includes(k)).length : 0;
    const dh = barAxes ? h - (barAxes * Math.max(10, Math.round(h * 0.045)) + 10) : h;
    const F = 0.82 * Math.min(w, dh);
    const cx = x + w / 2 + (view.panX || 0) * w, cy = y + dh / 2 + 8 * (dh / 360) + (view.panY || 0) * dh;
    const S = Math.min(w, dh) / 360; // stroke-width scale (Tides draws at ~360 px)
    const project = (p) => { const d = sub(p, eye); const zz = Math.max(dot(d, f), 0.1); return [cx + (F * dot(d, r)) / zz, cy - (F * dot(d, u)) / zz, dot(d, f)]; };
    const facing = (quad, n) => { const m = quad.reduce((a, p) => add(a, p), [0, 0, 0]); return dot(sub(mul(m, 1 / quad.length), eye), n) < 0; };
    const items = [];
    // overlay: { box: [x0, y0, x1, y1], draw() } painted on this face only
    // (clipped to it), so markings on a surface hide behind whatever is in front
    const poly = (pts3, color, outline, seam, overlay) => {
      const s = pts3.map(project);
      const z = s.reduce((a, p) => a + p[2], 0) / s.length;
      items.push([z, () => {
        ctx.beginPath(); s.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
        ctx.fillStyle = typeof color === 'string' ? color : rgb(color); ctx.fill();
        if (seam) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke(); }
        if (overlay && overlay.box) {
          const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]), bx = overlay.box;
          if (Math.max(...xs) >= bx[0] && Math.min(...xs) <= bx[2] && Math.max(...ys) >= bx[1] && Math.min(...ys) <= bx[3]) {
            // clip a hair wider than the face so neighbouring faces join without a seam
            const mx = xs.reduce((a, v) => a + v, 0) / s.length, my = ys.reduce((a, v) => a + v, 0) / s.length;
            ctx.save();
            ctx.beginPath();
            s.forEach((p, k) => { const d = Math.max(Math.hypot(p[0] - mx, p[1] - my), 1e-6), e = 0.7 / d; const px = p[0] + (p[0] - mx) * e, py = p[1] + (p[1] - my) * e; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
            ctx.closePath(); ctx.clip();
            overlay.draw();
            ctx.restore();
          }
        }
        if (outline) { ctx.strokeStyle = rgb(LINES ? INK : outline); ctx.lineWidth = (LINES ? 2 : 1.4) * S; ctx.lineJoin = 'round'; ctx.stroke(); }
      }]);
    };
    const rod = (a, c, width, color, dark = [18, 18, 22]) => {
      const s = [project(a), project(c)];
      if (LINES) dark = INK;
      items.push([(s[0][2] + s[1][2]) / 2, () => {
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgb(dark); ctx.lineWidth = (width + (LINES ? 4 : 2.5)) * S;
        ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); ctx.stroke();
        ctx.strokeStyle = rgb(color); ctx.lineWidth = width * S;
        ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); ctx.stroke();
      }]);
    };
    const joint = (c, color, rr = 4) => {
      const s = project(c);
      items.push([s[2] - 0.002, () => {
        ctx.fillStyle = rgb(color); ctx.strokeStyle = LINES ? '#000' : 'rgb(20,20,24)'; ctx.lineWidth = (LINES ? 1.8 : 1.2) * S;
        ctx.beginPath(); ctx.arc(s[0], s[1], rr * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }]);
    };
    // ink line in front of the surface it belongs to
    const edge = (p, q, width = 1.7) => {
      const a = project(p), c = project(q);
      items.push([(a[2] + c[2]) / 2 - 0.004, () => {
        ctx.strokeStyle = '#000'; ctx.lineWidth = width * S; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }]);
    };
    // ringLines: ring indexes that get an ink line (with LINES on); the
    // tube's silhouette (where it turns away from you) is always inked then
    const tube = (rings, color, Rm, Tm, stripes, ringLines = [], overlay = null) => {
      const n = rings[0].length;
      const normals = RING_NORMALS.map((nn) => mv(Rm, nn));
      for (let i = 0; i < rings.length - 1; i++) {
        const a3 = rings[i].map((p) => add(mv(Rm, p), Tm)), b3 = rings[i + 1].map((p) => add(mv(Rm, p), Tm));
        const quads = [], face = [];
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n;
          quads.push([a3[k], a3[j], b3[j], b3[k]]);
          face.push(facing(quads[k], normals[k]));
        }
        for (let k = 0; k < n; k++) {
          if (!face[k]) continue;
          const j = (k + 1) % n;
          const base = stripes && stripes.idx.includes(k) ? stripes.color : color;
          poly(quads[k], tone(base, normals[k]), null, LINES, overlay);
          if (!LINES) continue;
          if (!face[j]) edge(a3[j], b3[j]);
          if (!face[(k - 1 + n) % n]) edge(a3[k], b3[k]);
          if (ringLines.includes(i)) edge(a3[k], a3[j], 1.4);
          if (ringLines.includes(i + 1)) edge(b3[k], b3[j], 1.4);
        }
      }
    };

    const seen = (p, n, lim = 0) => dot(unit(sub(p, eye)), n) < -lim;
    const box = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
    // logo on the collar, front line on the sleeve, and the twist bands
    function twistMarks(Rc, Rcase, T) {
      const out = { logo: null, bands: null };
      // --- logo: drawn in thin vertical strips bent around the collar's curve
      const img = logo();
      if (img) {
        const [hx, hz] = COLLAR_HALF;
        // (a very wide logo of your own is made smaller so it still fits round the front)
        const Hm = Math.min(LOGO_H, (100 * img.naturalHeight) / img.naturalWidth), Wm = (Hm * img.naturalWidth) / img.naturalHeight;
        const yMid = (12 - COLLAR_Y[1]) / 2; // middle of the collar band (mm)
        const at = (u, v) => {
          const xm = -(u - 0.5) * Wm; // the picture's right runs to your right (-x) as you face the device
          const zm = -hz * Math.sqrt(Math.max(0, 1 - (xm / hx) * (xm / hx)));
          return add(mv(Rc, [xm * MM * 1.004, (yMid + (0.5 - v) * Hm) * MM, zm * MM * 1.004]), T);
        };
        const K = 12, strips = [];
        for (let i = 0; i < K; i++) {
          const u0 = i / K, u1 = (i + 1) / K, um = (u0 + u1) / 2;
          const pm = at(um, 0.5), xm = -(um - 0.5) * Wm, zm = -hz * Math.sqrt(Math.max(0, 1 - (xm / hx) * (xm / hx)));
          if (!seen(pm, mv(Rc, unit([xm / (hx * hx), 0, zm / (hz * hz)])), 0.08)) continue;
          strips.push([i, project(at(u0, 0)), project(at(u1, 0)), project(at(u0, 1))]);
        }
        if (strips.length) {
          const iw = img.naturalWidth, ih = img.naturalHeight, sw = iw / K;
          const corners = strips.flatMap(([, a, b, c]) => [a, b, c, [b[0] + c[0] - a[0], b[1] + c[1] - a[1]]]);
          out.logo = {
            box: box(corners),
            draw: () => {
              for (const [i, a, b, c] of strips) {
                const w = Math.min(sw + 1, iw - i * sw);
                ctx.save();
                ctx.transform(b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]);
                ctx.globalAlpha = LINES ? 1 : 0.9;
                ctx.drawImage(img, i * sw, 0, w, ih, 0, 0, w / sw, 1);
                ctx.restore();
              }
            }
          };
        }
      }
      // --- front line: straight up the sleeve, turning with it
      const fn = mv(Rcase, [Math.cos(FRONT), 0, Math.sin(FRONT)]);
      const hs = [COLLAR_TOP_Y, ...SLEEVE_UP.slice(1).map(([hh]) => hh)];
      const linePt = (hh) => add(mv(Rcase, [Math.cos(FRONT) * sleeveR(hh) * MM * 1.004, hh * MM, Math.sin(FRONT) * sleeveR(hh) * MM * 1.004]), T);
      // painted on the sleeve's faces like the bands (an ink edge would sort
      // behind the nearer face beside it once the sleeve turns)
      const shapes = [], allPts = [];
      if (seen(linePt(80), fn, 0.04)) {
        const pts = hs.map((hh, i) => project(linePt(i === hs.length - 1 ? hh - 1.5 : hh)));
        allPts.push(...pts);
        shapes.push({ kind: 'line', pts });
        if (opts.depth) depthMarks(Rcase, T, hs[0], hs[hs.length - 1] - 1.5, shapes, allPts, twistOffset(Rc, Rcase));
      }
      const finish = () => {
        if (!shapes.length) return out;
        // the line over the twist bands; the depth marks over the line
        const order = { band: 0, chev: 0, text: 0, line: 1, path: 2, tick: 3 };
        shapes.sort((a, c) => (order[a.kind] || 0) - (order[c.kind] || 0));
        out.bands = { box: box(allPts).map((v, i) => v + (i < 2 ? -4 : 4)), draw: () => drawShapes(shapes) };
        return out;
      };
      // --- twist bands from the centre to the line
      const delta = twistOffset(Rc, Rcase);
      if (Math.abs(delta) < rad(2)) return finish();
      const sgn = Math.sign(delta), span = Math.abs(delta);
      const col = delta > 0 ? TWIST_LEFT : TWIST_RIGHT;
      const onC = (a, hh, k = 1.006) => { const rr = sleeveR(hh) * MM * k; return add(mv(Rc, [Math.cos(a) * rr, hh * MM, Math.sin(a) * rr]), T); };
      const nAt = (a) => mv(Rc, [Math.cos(a), 0, Math.sin(a)]);
      const steps = Math.max(2, Math.ceil(span / rad(5)));
      const angs = Array.from({ length: steps + 1 }, (_, i) => FRONT + (delta * i) / steps);
      const deg = Math.round((span * 180) / Math.PI) + '\u00b0';
      for (const [h0, h1, withDeg] of BANDS) {
        const hm = (h0 + h1) / 2, rmm = sleeveR(hm);
        // runs of band you can see (it can wrap round the side out of view)
        const runs = []; let run = null;
        for (let i = 0; i < steps; i++) {
          const am = (angs[i] + angs[i + 1]) / 2;
          if (seen(onC(am, hm), nAt(am))) { if (!run) { run = [angs[i]]; runs.push(run); } run.push(angs[i + 1]); } else run = null;
        }
        for (const rn of runs) {
          const pts = [...rn.map((a) => project(onC(a, h1))), ...rn.slice().reverse().map((a) => project(onC(a, h0)))];
          allPts.push(...pts);
          shapes.push({ kind: 'band', pts, color: rgb(lighter(col, 1)) });
        }
        if (!runs.length) continue;
        // degrees, in the middle of the longest run you can see
        let label = null;
        if (withDeg) {
          const rn = runs.reduce((a, c) => (c.length > a.length ? c : a));
          const aMid = (rn[0] + rn[rn.length - 1]) / 2;
          const pa = project(onC(rn[0], hm)), pb = project(onC(rn[rn.length - 1], hm));
          const pt = project(onC(aMid, h1)), pbm = project(onC(aMid, h0)), pc = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
          const bandH = Math.hypot(pt[0] - pbm[0], pt[1] - pbm[1]);
          const size = Math.max(7, bandH * 0.66);
          ctx.save(); ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`; const tw = ctx.measureText(deg).width; ctx.restore();
          if (Math.abs(pb[0] - pa[0]) > tw + size * 0.5) { label = { x: pc[0], y: pc[1], size, tw }; shapes.push({ kind: 'text', text: deg, ...label }); }
        }
        // chevrons pointing the way it turned (the lower band shows the
        // degrees instead when they fit)
        if (label) continue;
        const cw = 6, chh = (h1 - h0) * 0.62, gap = 15; // mm
        const L = span * rmm;
        const n = L >= 9 ? Math.max(1, Math.floor(L / gap)) : 0;
        for (let i = 0; i < n; i++) {
          const o = ((i + 0.5) * L) / n;
          const ac = FRONT + (sgn * o) / rmm;
          if (!seen(onC(ac, hm), nAt(ac), 0.22)) continue;
          const tip = project(onC(FRONT + (sgn * (o + cw / 2)) / rmm, hm, 1.008));
          const a1 = project(onC(FRONT + (sgn * (o - cw / 2)) / rmm, hm + chh / 2, 1.008));
          const a2 = project(onC(FRONT + (sgn * (o - cw / 2)) / rmm, hm - chh / 2, 1.008));
          shapes.push({ kind: 'chev', pts: [a1, tip, a2], th: Math.max(1.4, Math.hypot(a1[0] - a2[0], a1[1] - a2[1]) * 0.2) });
        }
      }
      return finish();
    }
    // ---- the stroke's depth on the front line: a bar across it at the stroke position (0 at the bottom of the
    // line, 100 at the top), the number beside it on the side nearer you, and a colored bar where it's heading
    // with the stretch of line between them in the same color
    let depthLabel = null;
    // twist: how far the sleeve has turned (the twist bands lie on that side of the line, so the number goes on
    // the other side and never covers their degrees or chevrons)
    function depthMarks(Rcase, T, hBot, hTop, shapes, allPts, twist) {
      const D = opts.depth;
      const hAt = (v) => hBot + ((hTop - hBot) * Math.max(0, Math.min(100, v))) / 100;
      const on = (a, hh, k = 1.012) => { const rr = sleeveR(hh) * MM * k; return add(mv(Rcase, [Math.cos(a) * rr, hh * MM, Math.sin(a) * rr]), T); };
      // a bar across the line; with a twist it reaches only a little way toward the bands (over them it would
      // hide their degrees and chevrons)
      const tw = Math.abs(twist) >= rad(2);
      const arc = (hh, halfMm) => {
        const r = sleeveR(hh), lo = (tw && twist > 0 ? 4 : halfMm) / r, hi = (tw && twist < 0 ? 4 : halfMm) / r;
        return Array.from({ length: 7 }, (_, i) => project(on(FRONT - lo + ((lo + hi) * i) / 6, hh)));
      };
      const now = Math.max(0, Math.min(100, Number(values && values.stroke) || 0));
      if (D.next != null && Math.abs(D.next - now) >= 1) {
        // the way to go along the line, then the bar it's heading for
        const n = 8, run = Array.from({ length: n + 1 }, (_, i) => project(on(FRONT, hAt(now + ((D.next - now) * i) / n), 1.008)));
        shapes.push({ kind: 'path', pts: run, color: DEPTH_NEXT, w: 3.2 });
        const nb = arc(hAt(D.next), 11);
        allPts.push(...nb);
        shapes.push({ kind: 'tick', pts: nb, color: DEPTH_NEXT, w: 3.4 });
      }
      const hn = hAt(now), bar = arc(hn, 14);
      allPts.push(...bar);
      shapes.push({ kind: 'tick', pts: bar, color: DEPTH_NOW, w: 4.6 });
      // its number beside the end of the bar that's nearer you (only while the line faces you enough to read)
      if (D.number && seen(on(FRONT, hn), mv(Rcase, [Math.cos(FRONT), 0, Math.sin(FRONT)]), 0.18)) {
        const a = bar[0], b = bar[bar.length - 1], mid = bar[3];
        // (bar[0] is toward the twist bands when it turned to the left, the last point when to the right)
        const near = Math.abs(twist) >= rad(2) ? (twist > 0 ? b : a) : a[2] <= b[2] ? a : b;
        let dx = near[0] - mid[0], dy = near[1] - mid[1];
        const dl = Math.hypot(dx, dy);
        if (dl < 1e-3) { dx = 1; dy = 0; } else { dx /= dl; dy /= dl; }
        const size = Math.max(9, 15 * S), pad = size * 0.45;
        depthLabel = { x: near[0] + dx * pad, y: near[1] + dy * pad, left: dx < 0, text: String(Math.round(now)), size };
      }
    }
    function drawShapes(shapes) {
          ctx.lineJoin = 'round'; ctx.lineCap = 'round';
          for (const sh of shapes) {
            if (sh.kind === 'line') {
              ctx.beginPath(); sh.pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
              if (!LINES) { ctx.strokeStyle = 'rgba(235,235,245,0.55)'; ctx.lineWidth = 4.2 * S; ctx.stroke(); }
              ctx.strokeStyle = '#000'; ctx.lineWidth = (LINES ? 3 : 2.4) * S; ctx.stroke();
            } else if (sh.kind === 'tick' || sh.kind === 'path') {
              ctx.beginPath(); sh.pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
              ctx.strokeStyle = 'rgba(10,10,16,0.9)'; ctx.lineWidth = (sh.w + 2.4) * S; ctx.stroke();
              ctx.strokeStyle = sh.color; ctx.lineWidth = sh.w * S; ctx.stroke();
            } else if (sh.kind === 'band') {
              ctx.beginPath(); sh.pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
              ctx.fillStyle = sh.color; ctx.fill();
              ctx.strokeStyle = LINES ? '#000' : 'rgba(20,20,28,0.75)'; ctx.lineWidth = (LINES ? 1.5 : 1) * S; ctx.stroke();
            } else if (sh.kind === 'chev') {
              ctx.beginPath(); sh.pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
              ctx.strokeStyle = 'rgba(20,16,30,0.9)'; ctx.lineWidth = sh.th + 2.2 * S; ctx.stroke();
              ctx.strokeStyle = '#fff'; ctx.lineWidth = sh.th; ctx.stroke();
            } else {
              ctx.font = `800 ${sh.size}px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.strokeStyle = 'rgba(20,16,30,0.9)'; ctx.lineWidth = Math.max(2, sh.size * 0.22); ctx.strokeText(sh.text, sh.x, sh.y + sh.size * 0.04);
              ctx.fillStyle = '#fff'; ctx.fillText(sh.text, sh.x, sh.y + sh.size * 0.04);
            }
          }
    }

    // floor grid
    if (opts.grid !== false) {
      ctx.strokeStyle = 'rgba(48,50,58,0.9)'; ctx.lineWidth = 1;
      for (let k = -1.6; k <= 1.61; k += 0.4) {
        for (const [a, c] of [[[k, 0, -1.6], [k, 0, 1.6]], [[-1.6, 0, k], [1.6, 0, k]]]) {
          const s0 = project(a), s1 = project(c);
          if (s0[2] > 0.05 && s1[2] > 0.05) { ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke(); }
        }
      }
    }

    const P = devicePose(values || {});
    const Rcase = P.R_case_view, Rc = P.R_view, T = P.T_view;
    // servo base
    const C = LINES ? PAL.toon : PAL.matte;
    for (const [mn, mx, col] of [[BASE_MIN, BASE_MAX, C.base], [SERVO_MIN, SERVO_MAX, C.servo]]) {
      const c = [];
      for (const xx of [mn[0], mx[0]]) for (const yy of [mn[1], mx[1]]) for (const zz of [mn[2], mx[2]]) c.push(toView([xx, yy, zz]));
      const ctr = mul(c.reduce((a, p) => add(a, p), [0, 0, 0]), 1 / 8);
      for (const fc of FACES) {
        const q = fc.map((k) => c[k]);
        let nrm = unit(cross(sub(q[1], q[0]), sub(q[2], q[0])));
        const qm = mul(q.reduce((a, p) => add(a, p), [0, 0, 0]), 0.25);
        if (dot(nrm, sub(qm, ctr)) < 0) nrm = mul(nrm, -1);
        if (facing(q, nrm)) poly(q, tone(col, nrm), [20, 22, 30]);
      }
    }
    // main arms + links
    const sides = [['upper_left', UPPER_LEFT, 1, 'U'], ['lower_left', LOWER_LEFT, 1, 'U'], ['upper_right', UPPER_RIGHT, -1, 'V'], ['lower_right', LOWER_RIGHT, -1, 'V']];
    for (const [key, pivot, side, end] of sides) {
      const hub = toView(add(pivot, mul(X, 14.5 * side)));
      const tip = toView(P.tips[key]);
      rod(hub, tip, 7, C.arm);
      joint(hub, C.hub, 4);
      rod(tip, toView(P[end]), 4, C.link);
      joint(tip, C.tip, 3.5);
    }
    for (const [key, pivot] of [['left', PITCH_LEFT], ['right', PITCH_RIGHT]]) {
      const hub = toView(pivot), tip = toView(P.pitch_tips[key]);
      rod(hub, tip, 7, C.pitch);
      joint(hub, C.hub, 4);
      rod(tip, toView(P.pitch_ends[key]), 4, C.link);
      joint(tip, C.tip, 3.5);
      joint(toView(P.pitch_ends[key]), C.tip, 3.5);
    }
    joint(toView(P.U), C.uv, 4.5);
    joint(toView(P.V), C.uv, 4.5);

    // receiver: collar (no twist, carries the logo) + sleeve (twists; the
    // black front line and the twist bands show it)
    const accent = opts.receiverColor || C.sleeve;
    const marks = twistMarks(Rc, Rcase, T);
    tube(COLLAR, C.collar, Rc, T, null, [0, 1], marks.logo);
    // collar top: a flat ring between the collar's rim and the sleeve
    const collarUp = mv(Rc, [0, 1, 0]);
    const rimOut = COLLAR[1].map((p) => add(mv(Rc, p), T));
    const rimIn = SLEEVE_VIS[0].map((p) => add(mv(Rcase, p), T));
    if (facing(rimOut, collarUp)) {
      const so = rimOut.map(project), si = rimIn.map(project);
      const z = so.reduce((a, p) => a + p[2], 0) / so.length;
      const col = tone(C.collar, collarUp);
      items.push([z, () => {
        ctx.beginPath();
        so.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
        si.slice().reverse().forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
        ctx.fillStyle = rgb(col); ctx.fill('evenodd');
        if (LINES) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4 * S; ctx.lineJoin = 'round'; ctx.stroke(); }
      }]);
    }
    tube(SLEEVE_VIS, accent, Rcase, T, null, [1, 2, SLEEVE_VIS.length - 1], marks.bands);
    const topN = mv(Rcase, [0, 1, 0]);
    const rt = SLEEVE_RINGS[SLEEVE_RINGS.length - 1].map((p) => add(mv(Rcase, p), T));
    if (facing(rt, topN)) poly(rt, tone(lighter(accent, 1.15), topN), LINES ? INK : null);
    // twist marker: a small vane on the receiver's centre. The post marks the
    // centre, the arm points at the front line and swings with the twist
    // axis, so the turn reads from any side.
    if (opts.twistMarker) {
      const top = SLEEVE_RINGS[SLEEVE_RINGS.length - 1][0][1];
      const rTop = SLEEVE[SLEEVE.length - 1][1] * MM;
      const mid = FRONT; // over the front line
      const at = (p) => add(mv(Rcase, p), T);
      const base = at([0, top, 0]), post = at([0, top + 20 * MM, 0]);
      const arm = at([Math.cos(mid) * rTop * 1.2, top + 20 * MM, Math.sin(mid) * rTop * 1.2]);
      const mc = opts.markerColor || [53, 114, 239];
      rod(base, post, 3, LINES ? [255, 255, 255] : [210, 215, 225]);
      rod(post, arm, 5, mc);
      joint(post, [255, 255, 255], 3.2);
      joint(arm, mc, 4.2);
      joint(base, [0, 0, 0], 2.4);
    }
    const bot = COLLAR[0].map((p) => add(mv(Rc, p), T));
    if (facing(bot, mul(topN, -1))) poly(bot, tone(C.collar, mul(topN, -1)), [150, 155, 170]);

    items.sort((a, c) => c[0] - a[0]);
    for (const [, fn] of items) fn();
    // the stroke position's number, beside its bar (over everything, so it's always readable; the toon look
    // draws it after its outline, so the outline doesn't go round it)
    if (depthLabel && !opts.depthLabelOut) drawDepthLabel(ctx, depthLabel, 0, 0);
    if (opts.depthLabelOut) opts.depthLabelOut.label = depthLabel;

    // overlays
    if (opts.bars) drawBars(ctx, x, y, w, h, values, opts.active || ['stroke'], opts.accent || '#3ABEF9');
    if (opts.label) {
      ctx.font = `600 ${Math.max(9, Math.round(h * 0.042))}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(opts.label, x + 8, y + 7);
    }
    if (opts.watermark) {
      ctx.font = `600 ${Math.max(8, Math.round(h * 0.038))}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText(opts.watermark, x + w - 8, y + 7);
    }
    ctx.restore();
  }

  // small axis bars along the bottom of the device panel
  const BAR_AXES = [['stroke', 'L0'], ['surge', 'L1'], ['sway', 'L2'], ['twist', 'R0'], ['roll', 'R1'], ['pitch', 'R2']];
  function drawBars(ctx, x, y, w, h, values, active, accent) {
    const shown = BAR_AXES.filter(([k]) => active.includes(k));
    if (!shown.length) return;
    const bh = Math.max(3, Math.round(h * 0.014));
    const gap = Math.max(10, Math.round(h * 0.045));
    const top = y + h - 8 - shown.length * gap;
    ctx.font = `600 ${Math.max(8, Math.round(h * 0.03))}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
    shown.forEach(([k, code], i) => {
      const yy = top + i * gap + gap - 2;
      const v = Math.max(0, Math.min(100, values[k] == null ? 50 : values[k]));
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(code, x + 8, yy);
      const bx = x + 30, bw = w - 40;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(bx, yy - bh - 1, bw, bh);
      ctx.fillStyle = accent; ctx.fillRect(bx, yy - bh - 1, (bw * v) / 100, bh);
    });
  }

  // View presets. "Front" here = facing the receiver with the base behind it
  // (Tides' "Back"); the default leans 25 degrees so the device turns toward a
  // video placed on its left, looking down 15 degrees.
  const VIEWS = {
    default: { label: 'Front 3/4, toward the video (default)', yaw: -155, elev: 15, roll: 0 },
    front: { label: 'Front (receiver toward you)', yaw: 180, elev: 0, roll: 0 },
    back: { label: 'Back (servo base toward you)', yaw: 0, elev: 0, roll: 0 },
    left: { label: 'Left side', yaw: -90, elev: 0, roll: 0 },
    right: { label: 'Right side', yaw: 90, elev: 0, roll: 0 },
    top: { label: 'Top', yaw: 180, elev: 89, roll: 0 },
    bottom: { label: 'Bottom', yaw: 180, elev: -89, roll: 0 },
    tides: { label: 'Tides free view (side, a little behind)', yaw: 125, elev: 20, roll: 0 }
  };

  AIR.SR6 = { pose, servoAngles, devicePose, draw, VIEWS, cameraBasis, setLogo };
})(window.AIR);
