// Clip timeline: the script(s) drawn as lanes (position over time, colored by
// speed, so high-action stretches stand out), the preview clips as bands on
// top, a playhead, and an overview strip for zooming around long scripts.
//
//   drag a clip's edge   change its length      drag a clip     move it
//   click empty space    move the playhead      double-click    add a clip there
//   drag empty space     scroll (when zoomed)   wheel           zoom
//   × on a selected clip, Delete key or right-click   remove it
//   double-click a clip  play it on a loop in the player
window.AIR = window.AIR || {};
(function (AIR) {
  const G = AIR.Gfx;
  const RULER = 16, OVER = 16, EDGE = 6, MIN_LEN = 1, MAX_LEN = 30;
  const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(r < 10 && m === 0 ? 1 : 0)}`; };

  function create(o) {
    const c = o.canvas, ctx = c.getContext('2d');
    let v0 = 0, v1 = 0, lastDur = 0, cache = null, cacheKey = '';
    let drag = null;
    const st = () => o.getState();
    const dims = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(200, Math.round(c.clientWidth * dpr)), h = Math.max(80, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      return { W: w, H: h, dpr };
    };
    const lanesTop = () => RULER * (window.devicePixelRatio || 1);
    const lanesBot = (H) => H - OVER * (window.devicePixelRatio || 1);
    const tx = (t, W) => ((t - v0) / Math.max(0.001, v1 - v0)) * W;
    const xt = (x, W) => v0 + (x / W) * (v1 - v0);

    function ensureView(dur) {
      if (dur !== lastDur) { v0 = 0; v1 = dur || 1; lastDur = dur; cache = null; }
      if (v1 <= v0) v1 = v0 + 1;
    }
    function setView(a, b, dur) {
      const span = Math.max(Math.min(4, dur), Math.min(dur, b - a));
      a = Math.max(0, Math.min(dur - span, a));
      v0 = a; v1 = a + span;
    }

    function drawLanes(W, H, s) {
      const key = [W, H, v0.toFixed(3), v1.toFixed(3), s.duration, s.lanes.map((l) => l.label + l.actions.length).join(',')].join('|');
      if (cache && key === cacheKey) return cache;
      cache = cache || document.createElement('canvas');
      cache.width = W; cache.height = H;
      const x = cache.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      x.fillStyle = '#08142a'; x.fillRect(0, 0, W, H);
      const top = lanesTop(), bot = lanesBot(H);
      const n = Math.max(1, s.lanes.length), lh = (bot - top) / n;
      // ruler
      x.fillStyle = '#0c1d3a'; x.fillRect(0, 0, W, top);
      const span = v1 - v0;
      const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
      const step = steps.find((q) => (q / span) * W > 70 * dpr) || 600;
      x.font = `${10 * dpr}px "Segoe UI", system-ui, sans-serif`;
      x.textBaseline = 'middle';
      for (let t = Math.ceil(v0 / step) * step; t <= v1; t += step) {
        const px = Math.round(tx(t, W)) + 0.5;
        x.strokeStyle = 'rgba(167,230,255,0.12)'; x.lineWidth = 1;
        x.beginPath(); x.moveTo(px, top); x.lineTo(px, bot); x.stroke();
        x.fillStyle = 'rgba(167,230,255,0.7)'; x.fillText(fmt(t), px + 3 * dpr, top / 2);
      }
      // lanes: the script itself, colored by speed
      s.lanes.forEach((lane, i) => {
        const y0 = top + i * lh, y1 = y0 + lh;
        x.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
        x.fillRect(0, y0, W, lh);
        const a = lane.actions || [];
        if (a.length > 1) {
          let lo = 0, hi = a.length - 1;
          while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].at / 1000 < v0) lo = m + 1; else hi = m; }
          const start = Math.max(1, lo);
          const BUCKETS = 32, maxSp = 450;
          const paths = Array.from({ length: BUCKETS }, () => new Path2D());
          const py = (p) => y1 - 3 * dpr - (Math.max(0, Math.min(100, p)) / 100) * (lh - 6 * dpr);
          for (let k = start; k < a.length; k++) {
            const p0 = a[k - 1], p1 = a[k];
            if (p0.at / 1000 > v1) break;
            const dt = (p1.at - p0.at) / 1000;
            if (dt <= 0) continue;
            const sp = Math.abs(p1.pos - p0.pos) / dt;
            const b = Math.min(BUCKETS - 1, Math.floor((Math.min(sp, maxSp) / maxSp) * (BUCKETS - 1) + 0.5));
            paths[b].moveTo(tx(p0.at / 1000, W), py(p0.pos)); paths[b].lineTo(tx(p1.at / 1000, W), py(p1.pos));
          }
          const dense = (a.length * ((v1 - v0) / Math.max(1, s.duration))) / W;
          x.lineWidth = (dense > 2 ? 1 : 1.6) * dpr; x.lineJoin = 'round';
          for (let b = 0; b < BUCKETS; b++) { x.strokeStyle = G.lineColor((b / (BUCKETS - 1)) * maxSp); x.stroke(paths[b]); }
        }
        x.fillStyle = 'rgba(167,230,255,0.75)'; x.font = `600 ${10 * dpr}px "Segoe UI", system-ui, sans-serif`;
        x.textBaseline = 'top'; x.fillText(lane.label, 4 * dpr, y0 + 2 * dpr);
      });
      // overview strip: speed across the whole script, the visible part boxed
      const oy = bot, oh = H - bot;
      x.fillStyle = '#050c1a'; x.fillRect(0, oy, W, oh);
      const main = s.lanes[0] && s.lanes[0].actions;
      if (main && main.length > 1 && s.duration) {
        const prof = G.speedProfile(main, s.duration, W, Math.max(1, s.duration / 120));
        for (let px = 0; px < W; px++) { if (prof[px] > 0) { x.fillStyle = G.lineColor(prof[px]); x.globalAlpha = 0.85; x.fillRect(px, oy + 2 * dpr, 1, oh - 4 * dpr); } }
        x.globalAlpha = 1;
      }
      cacheKey = key;
      return cache;
    }

    function draw() {
      const s = st();
      const { W, H, dpr } = dims();
      ensureView(s.duration || 0);
      ctx.drawImage(drawLanes(W, H, s), 0, 0);
      const top = lanesTop(), bot = lanesBot(H);
      // view window on the overview strip
      if (s.duration) {
        const ox0 = (v0 / s.duration) * W, ox1 = (v1 / s.duration) * W;
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1 * dpr;
        ctx.strokeRect(ox0 + 0.5, bot + 1, Math.max(3, ox1 - ox0) - 1, H - bot - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, bot, ox0, H - bot); ctx.fillRect(ox1, bot, W - ox1, H - bot);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, bot, ox0, H - bot); ctx.fillRect(ox1, bot, W - ox1, H - bot);
      }
      // clips
      s.clips.forEach((cl, i) => {
        const x0 = tx(cl.start, W), x1 = tx(cl.end, W);
        if (x1 < 0 || x0 > W) return;
        const sel = cl.id === s.selId;
        // Funscript Tides' own preview spots are purple, the app's blue
        const P = cl.source === 'tides'
          ? { fill: 'rgba(177,140,255,0.20)', fillSel: 'rgba(177,140,255,0.34)', line: '#B18CFF', lineSel: '#DDCCFF', handle: 'rgba(177,140,255,0.95)' }
          : { fill: 'rgba(58,190,249,0.18)', fillSel: 'rgba(58,190,249,0.30)', line: '#3ABEF9', lineSel: '#A7E6FF', handle: 'rgba(58,190,249,0.9)' };
        ctx.fillStyle = cl.include ? (sel ? P.fillSel : P.fill) : 'rgba(150,160,180,0.12)';
        ctx.fillRect(x0, top, x1 - x0, bot - top);
        ctx.strokeStyle = cl.include ? (sel ? P.lineSel : P.line) : 'rgba(150,160,180,0.6)';
        ctx.lineWidth = (sel ? 2 : 1.2) * dpr;
        ctx.setLineDash(cl.include ? [] : [5 * dpr, 4 * dpr]);
        ctx.strokeRect(x0 + 0.5, top + 0.5, x1 - x0 - 1, bot - top - 1);
        ctx.setLineDash([]);
        // edge handles
        ctx.fillStyle = sel ? P.lineSel : P.handle;
        const hh = (bot - top) * 0.4, hy = top + (bot - top - hh) / 2;
        ctx.fillRect(x0 - 2 * dpr, hy, 4 * dpr, hh); ctx.fillRect(x1 - 2 * dpr, hy, 4 * dpr, hh);
        // label on a solid tab in the clip's color (purple = Tides, blue = this app)
        ctx.font = `700 ${10 * dpr}px "Segoe UI", system-ui, sans-serif`; ctx.textBaseline = 'top';
        const tag = o.tagOf ? o.tagOf(cl) : '';
        const lab = `#${i + 1}${cl.isThumb ? ' ★' : ''}${tag ? ' ' + tag : ''}`;
        const tw = Math.min(x1 - x0, ctx.measureText(lab).width + 8 * dpr);
        ctx.globalAlpha = cl.include ? 0.92 : 0.5;
        ctx.fillStyle = sel ? P.lineSel : P.line;
        ctx.fillRect(x0, top, tw, 13 * dpr);
        ctx.globalAlpha = 1;
        ctx.save(); ctx.beginPath(); ctx.rect(x0, top, tw, 13 * dpr); ctx.clip();
        ctx.fillStyle = '#08142a';
        ctx.fillText(lab, x0 + 4 * dpr, top + 1.5 * dpr);
        ctx.restore();
        if (sel) {
          const bx = x1 - 14 * dpr, by = top + 2 * dpr;
          ctx.fillStyle = 'rgba(8,20,42,0.85)'; ctx.fillRect(bx, by, 12 * dpr, 12 * dpr);
          ctx.strokeStyle = '#ff6b9e'; ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath(); ctx.moveTo(bx + 3 * dpr, by + 3 * dpr); ctx.lineTo(bx + 9 * dpr, by + 9 * dpr); ctx.moveTo(bx + 9 * dpr, by + 3 * dpr); ctx.lineTo(bx + 3 * dpr, by + 9 * dpr); ctx.stroke();
        }
      });
      // playhead
      const px = tx(s.time || 0, W);
      if (px >= 0 && px <= W) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, bot); ctx.stroke(); }
    }

    // ---- hit testing ----
    function hit(e) {
      const r = c.getBoundingClientRect(), dpr = c.width / r.width;
      const X = (e.clientX - r.left) * dpr, Y = (e.clientY - r.top) * (c.height / r.height);
      const s = st(), W = c.width, H = c.height, top = lanesTop(), bot = lanesBot(H);
      if (Y >= bot) return { zone: 'over', X, Y, t: (X / W) * (s.duration || 0) };
      const t = xt(X, W);
      const sel = s.clips.find((cl) => cl.id === s.selId);
      if (sel) {
        const x1 = tx(sel.end, W);
        if (X >= x1 - 14 * (window.devicePixelRatio || 1) && X <= x1 && Y >= top && Y <= top + 16 * (window.devicePixelRatio || 1)) return { zone: 'del', clip: sel, X, Y, t };
      }
      if (Y >= top) {
        // edges first (selected clip wins ties), then bodies
        const order = sel ? [sel, ...s.clips.filter((x) => x !== sel)] : s.clips;
        for (const cl of order) {
          const x0 = tx(cl.start, W), x1 = tx(cl.end, W), m = EDGE * (window.devicePixelRatio || 1);
          if (Math.abs(X - x0) <= m) return { zone: 'start', clip: cl, X, Y, t };
          if (Math.abs(X - x1) <= m) return { zone: 'end', clip: cl, X, Y, t };
        }
        for (const cl of order) { const x0 = tx(cl.start, W), x1 = tx(cl.end, W); if (X > x0 && X < x1) return { zone: 'body', clip: cl, X, Y, t }; }
      }
      return { zone: 'empty', X, Y, t };
    }

    c.addEventListener('mousedown', (e) => {
      if (e.button === 2) return;
      c.focus();
      const h = hit(e), s = st();
      if (h.zone === 'del') { o.onDelete(h.clip); return; }
      if (h.zone === 'over') { const span = v1 - v0; setView(h.t - span / 2, h.t + span / 2, s.duration); draw(); drag = { mode: 'over' }; return; }
      if (h.clip) {
        o.onSelect(h.clip);
        drag = { mode: h.zone, clip: h.clip, X: h.X, s0: h.clip.start, e0: h.clip.end, moved: false };
      } else drag = { mode: 'pan', X: h.X, a: v0, b: v1, moved: false, t: h.t };
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      const s = st();
      if (!drag) {
        if (e.target !== c) return;
        const h = hit(e);
        c.style.cursor = h.zone === 'start' || h.zone === 'end' ? 'ew-resize' : h.zone === 'body' ? 'grab' : h.zone === 'del' ? 'pointer' : h.zone === 'over' ? 'pointer' : v1 - v0 < (s.duration || 0) - 0.01 ? 'grab' : 'default';
        return;
      }
      const r = c.getBoundingClientRect(), W = c.width, dpr = W / r.width;
      const X = (e.clientX - r.left) * dpr;
      if (drag.mode === 'over') { const t = (X / W) * (s.duration || 0), span = v1 - v0; setView(t - span / 2, t + span / 2, s.duration); draw(); return; }
      const dt = ((X - drag.X) / W) * (v1 - v0);
      if (Math.abs(X - drag.X) > 2) drag.moved = true;
      if (drag.mode === 'pan') { setView(drag.a - dt, drag.b - dt, s.duration); draw(); return; }
      const cl = drag.clip, dur = s.duration || Infinity;
      if (drag.mode === 'body') {
        const len = drag.e0 - drag.s0;
        cl.start = Math.max(0, Math.min(dur - len, drag.s0 + dt)); cl.end = cl.start + len;
      } else if (drag.mode === 'start') {
        cl.start = Math.max(0, Math.min(drag.e0 - MIN_LEN, Math.max(drag.e0 - MAX_LEN, drag.s0 + dt)));
      } else if (drag.mode === 'end') {
        cl.end = Math.min(dur, Math.max(drag.s0 + MIN_LEN, Math.min(drag.s0 + MAX_LEN, drag.e0 + dt)));
      }
      c.style.cursor = drag.mode === 'body' ? 'grabbing' : 'ew-resize';
      o.onLive && o.onLive(cl);
      draw();
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.mode === 'pan' && !d.moved) o.onSeek(d.t);
      else if (d.clip && d.moved) o.onChange(d.clip);
      else if (d.clip && !d.moved) (o.onPick ? o.onPick(d.clip) : o.onSeek(d.clip.start));
      draw();
    });
    c.addEventListener('dblclick', (e) => {
      const h = hit(e);
      if (h.zone === 'body') o.onPlay(h.clip);
      else if (h.zone === 'empty') o.onAdd(h.t);
    });
    c.addEventListener('contextmenu', (e) => { e.preventDefault(); const h = hit(e); if (h.clip) o.onDelete(h.clip); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const s = st(); if (!s.duration) return;
      const h = hit(e);
      if (e.shiftKey) { const d = (v1 - v0) * 0.15 * Math.sign(e.deltaY || e.deltaX); setView(v0 + d, v1 + d, s.duration); draw(); return; }
      const k = e.deltaY < 0 ? 0.8 : 1.25, t = h.zone === 'over' ? (v0 + v1) / 2 : h.t;
      setView(t - (t - v0) * k, t + (v1 - t) * k, s.duration);
      draw();
    }, { passive: false });
    c.tabIndex = 0;
    c.addEventListener('keydown', (e) => {
      const s = st();
      const sel = s.clips.find((cl) => cl.id === s.selId);
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); o.onDelete(sel); }
    });
    window.addEventListener('resize', () => { cache = null; draw(); });
    return { draw, invalidate: () => { cache = null; }, zoomTo: (a, b) => { setView(a, b, st().duration || 0); draw(); } };
  }

  AIR.ClipTimeline = { create };
})(window.AIR);
