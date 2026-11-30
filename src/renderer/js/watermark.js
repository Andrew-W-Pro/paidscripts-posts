// Logo watermark (your logo, or the Paidscripts.fun logo) for preview clips and the Patreon image.
// Variants: the original shape, and the letters made of clouds, wind or
// ocean, each also as a "contrast" version (the background inverted: a plate
// filled with the theme and the letters cut out in dark navy). The themed ones
// are animated; t (0..1) is the point in a seamless loop.
window.AIR = window.AIR || {};
(function (AIR) {
  const TAU = Math.PI * 2;
  const frac = (x) => x - Math.floor(x);
  const VARIANTS = [
    { id: 'original', label: 'Original' },
    { id: 'original-contrast', label: 'Original, contrast' },
    { id: 'clouds', label: 'Clouds' },
    { id: 'clouds-contrast', label: 'Clouds, contrast' },
    { id: 'wind', label: 'Wind' },
    { id: 'wind-contrast', label: 'Wind, contrast' },
    { id: 'ocean', label: 'Ocean' },
    { id: 'ocean-contrast', label: 'Ocean, contrast' }
  ];
  const NAVY = '#08142a';
  let logo = null, aspect = 488 / 348;
  const ready = () => !!(logo && logo.complete && logo.naturalWidth);
  function init(url) {
    return new Promise((resolve) => {
      logo = new Image();
      logo.crossOrigin = 'anonymous'; // keeps the canvases exportable
      logo.onload = () => { aspect = logo.naturalWidth / logo.naturalHeight; resolve(true); };
      logo.onerror = () => resolve(false);
      logo.src = url;
    });
  }

  // pos: { x, y } = centre (0..1 of the area), size = logo width as a share of the area width,
  // angle = degrees it's turned (clockwise)
  function box(W, H, pos, variant) {
    const p = { x: 0.88, y: 0.14, size: 0.16, angle: 0, ...(pos || {}) };
    const w = Math.max(16, p.size * W), h = w / aspect;
    const pad = /contrast/.test(variant || '') ? 0.16 * w : 0;
    const bw = w + 2 * pad, bh = h + 2 * pad;
    return { x: p.x * W - bw / 2, y: p.y * H - bh / 2, w: bw, h: bh, lw: w, lh: h, pad, cx: p.x * W, cy: p.y * H, angle: p.angle || 0 };
  }

  const cache = new Map();
  const cv = (key, w, h) => {
    let c = cache.get(key);
    if (!c) { c = document.createElement('canvas'); cache.set(key, c); }
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return c;
  };
  function maskCanvas(w, h) {
    const c = cv('mask', w, h), x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    if (ready()) x.drawImage(logo, 0, 0, w, h);
    return c;
  }
  function tinted(mask, color) {
    const c = cv('tint', mask.width, mask.height), x = c.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(mask, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  // ---- animated textures (w x h), t 0..1 loops ----
  function texture(theme, w, h, t) {
    const c = cv('tex', w, h), x = c.getContext('2d');
    x.save();
    if (theme === 'clouds') {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3ABEF9'); g.addColorStop(1, '#A7E6FF');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const puffs = [[0.0, 0.25, 0.22], [0.3, 0.6, 0.28], [0.55, 0.2, 0.2], [0.75, 0.75, 0.3], [0.9, 0.4, 0.24], [0.15, 0.85, 0.22], [0.45, 0.95, 0.2]];
      puffs.forEach(([px, py, r], i) => {
        const laps = i % 2 ? 1 : 2;
        const cx = (frac(px + laps * t) * 1.4 - 0.2) * w, cy = py * h, R = r * h;
        for (const [ox, oy, k] of [[-0.6, 0.15, 0.7], [0, 0, 1], [0.65, 0.12, 0.75]]) {
          const gr = x.createRadialGradient(cx + ox * R, cy + oy * R, 0, cx + ox * R, cy + oy * R, R * k);
          gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          x.fillStyle = gr; x.beginPath(); x.arc(cx + ox * R, cy + oy * R, R * k, 0, TAU); x.fill();
        }
      });
    } else if (theme === 'wind') {
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0b2a5c'); g.addColorStop(1, '#3572EF');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const lane = (i + 0.5) / 16, laps = 1 + (i % 3), len = (0.35 + (i * 37 % 10) / 30) * w;
        const sx = (frac(i * 0.37 + laps * t) * 1.8 - 0.4) * w, sy = lane * h;
        const bend = Math.sin(TAU * (t + i * 0.13)) * 0.06 * h;
        const gr = x.createLinearGradient(sx - len, 0, sx, 0);
        gr.addColorStop(0, 'rgba(167,230,255,0)'); gr.addColorStop(0.8, 'rgba(220,245,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.strokeStyle = gr; x.lineWidth = Math.max(1, h * (0.025 + (i % 4) * 0.01));
        x.beginPath(); x.moveTo(sx - len, sy + bend); x.quadraticCurveTo(sx - len / 2, sy - bend, sx, sy + bend * 0.5); x.stroke();
      }
    } else if (theme === 'ocean') {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3ABEF9'); g.addColorStop(0.45, '#3572EF'); g.addColorStop(1, '#0a2a6a');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 6; k++) {
        const y0 = (0.12 + k * 0.16) * h, amp = (0.035 + 0.01 * (k % 2)) * h, waves = 1.5 + (k % 3) * 0.5;
        const m = k % 2 ? 1 : -1;
        x.beginPath();
        for (let px = 0; px <= w; px += 3) {
          const y = y0 + amp * Math.sin(TAU * (waves * px / w - m * t) + k);
          px ? x.lineTo(px, y) : x.moveTo(px, y);
        }
        x.strokeStyle = `rgba(230,250,255,${0.55 + 0.1 * (k % 3)})`;
        x.lineWidth = Math.max(1, h * 0.022);
        x.stroke();
        x.lineTo(w, h); x.lineTo(0, h); x.closePath();
        x.fillStyle = 'rgba(10,42,106,0.12)'; x.fill();
      }
    } else {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    }
    x.restore();
    return c;
  }

  // Draw the watermark centred at pos within an area of W x H (at ox, oy).
  function draw(ctx, W, H, pos, variant, t = 0, opacity = 0.85, ox = 0, oy = 0) {
    if (!ready()) return null;
    const v = variant || 'original';
    const theme = v.replace('-contrast', '');
    const contrast = /contrast/.test(v);
    const b = box(W, H, pos, v);
    const lw = Math.max(8, Math.round(b.lw)), lh = Math.max(6, Math.round(b.lh));
    const mask = maskCanvas(lw, lh);
    const S = Math.max(1, lw / 160);
    const out = cv('out', Math.ceil(b.w) + 8, Math.ceil(b.h) + 8), o = out.getContext('2d');
    o.clearRect(0, 0, out.width, out.height);
    const lx = 4 + b.pad, ly = 4 + b.pad;
    if (contrast) {
      // a rounded plate filled with the theme (white for the original), letters cut in dark navy
      const r = Math.min(b.w, b.h) * 0.18;
      o.save();
      o.beginPath();
      o.moveTo(4 + r, 4); o.arcTo(4 + b.w, 4, 4 + b.w, 4 + b.h, r); o.arcTo(4 + b.w, 4 + b.h, 4, 4 + b.h, r); o.arcTo(4, 4 + b.h, 4, 4, r); o.arcTo(4, 4, 4 + b.w, 4, r); o.closePath();
      o.clip();
      if (theme === 'original') { o.fillStyle = '#ffffff'; o.fillRect(0, 0, out.width, out.height); }
      else o.drawImage(texture(theme, Math.ceil(b.w), Math.ceil(b.h), t), 4, 4);
      o.drawImage(tinted(mask, theme === 'wind' || theme === 'ocean' ? '#ffffff' : NAVY), lx, ly);
      o.restore();
    } else {
      // a dark outline so the letters read on any picture
      const ink = tinted(mask, theme === 'original' ? 'rgba(255,255,255,0.95)' : NAVY);
      for (let k = 0; k < 12; k++) {
        const a = (TAU * k) / 12;
        o.drawImage(ink, lx + Math.cos(a) * 1.6 * S, ly + Math.sin(a) * 1.6 * S);
      }
      if (theme === 'original') o.drawImage(tinted(mask, '#000'), lx, ly);
      else {
        const tx = cv('letters', lw, lh), tc = tx.getContext('2d');
        tc.globalCompositeOperation = 'source-over';
        tc.clearRect(0, 0, lw, lh);
        tc.drawImage(texture(theme, lw, lh, t), 0, 0);
        tc.globalCompositeOperation = 'destination-in';
        tc.drawImage(mask, 0, 0);
        tc.globalCompositeOperation = 'source-over';
        o.drawImage(tx, lx, ly);
      }
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    if (b.angle) {
      ctx.translate(ox + b.cx, oy + b.cy);
      ctx.rotate((b.angle * Math.PI) / 180);
      ctx.drawImage(out, -b.w / 2 - 4, -b.h / 2 - 4);
    } else ctx.drawImage(out, ox + b.x - 4, oy + b.y - 4);
    ctx.restore();
    return { x: ox + b.x, y: oy + b.y, w: b.w, h: b.h, cx: ox + b.cx, cy: oy + b.cy, angle: b.angle };
  }

  // the variant for a post: a fixed one, or the next in the rotation
  function resolve(style, counter) {
    if (style && style !== 'rotate' && VARIANTS.some((v) => v.id === style)) return style;
    return VARIANTS[((counter || 0) % VARIANTS.length + VARIANTS.length) % VARIANTS.length].id;
  }

  AIR.Watermark = { VARIANTS, init, draw, box, resolve, ready, aspect: () => aspect };
})(window.AIR);
