// On-picture handles for the logo and text: drag inside to move, drag a
// corner to resize, drag the round handle above it to turn it. Wheel resizes,
// Shift+wheel turns, double-click puts it level again.
//
// A target: { box() -> { cx, cy, w, h, angle } in canvas pixels (angle in
// degrees) or null when it isn't shown, get() -> { x, y, size, angle },
// set(pos), area() -> { W, H } the canvas area x / y are shares of,
// min, max (size limits), end() (after a change) }
window.AIR = window.AIR || {};
(function (AIR) {
  const rad = (d) => (d * Math.PI) / 180;
  const ACCENT = '#3ABEF9';

  // corners and the turn handle of a box, in canvas pixels. The turn handle sits above the box,
  // or below it when above would be off the canvas (W x H).
  function points(b, hs, W, H) {
    const a = rad(b.angle || 0), c = Math.cos(a), s = Math.sin(a);
    const at = (lx, ly) => [b.cx + lx * c - ly * s, b.cy + lx * s + ly * c];
    const w2 = b.w / 2, h2 = b.h / 2;
    let top = at(0, -h2), knob = at(0, -h2 - hs * 4.2);
    const off = (q) => W && H && (q[0] < hs || q[1] < hs || q[0] > W - hs || q[1] > H - hs);
    if (off(knob)) { const t2 = at(0, h2), k2 = at(0, h2 + hs * 4.2); if (!off(k2)) { top = t2; knob = k2; } }
    return { corners: [at(-w2, -h2), at(w2, -h2), at(w2, h2), at(-w2, h2)], top, knob };
  }

  function draw(ctx, b, opts = {}) {
    if (!b) return;
    const hs = opts.hs || 5;
    const p = points(b, hs, ctx.canvas && ctx.canvas.width, ctx.canvas && ctx.canvas.height);
    ctx.save();
    ctx.lineWidth = Math.max(1, hs * 0.22);
    ctx.setLineDash([hs, hs * 0.8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); p.corners.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
    if (opts.handles !== false) {
      ctx.strokeStyle = ACCENT;
      ctx.beginPath(); ctx.moveTo(p.top[0], p.top[1]); ctx.lineTo(p.knob[0], p.knob[1]); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#08142a';
      for (const q of p.corners) { ctx.beginPath(); ctx.rect(q[0] - hs / 2 - 1, q[1] - hs / 2 - 1, hs + 2, hs + 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = ACCENT;
      ctx.beginPath(); ctx.arc(p.knob[0], p.knob[1], hs * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 'turn' | 'size' | 'move' | null
  function hit(b, px, py, hs, W, H) {
    if (!b) return null;
    const p = points(b, hs, W, H);
    const near = (q, r) => Math.hypot(px - q[0], py - q[1]) <= r;
    if (near(p.knob, hs * 1.8)) return 'turn';
    if (p.corners.some((q) => near(q, hs * 1.6))) return 'size';
    const a = rad(-(b.angle || 0)), dx = px - b.cx, dy = py - b.cy;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= b.w / 2 + hs * 0.6 && Math.abs(ly) <= b.h / 2 + hs * 0.6 ? 'move' : null;
  }

  const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
  // level, upright or sideways when it's close (Shift: steps of 15 degrees)
  function snap(d, fine) {
    if (fine) return wrap(Math.round(d / 15) * 15);
    for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(d - s) < 4) return wrap(s);
    return wrap(d);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // canvas: the editor canvas; targets(): the targets shown right now (last = on top);
  // redraw(): paints the canvas again. Handlers run first and keep the canvas's own
  // mouse actions (moving the device, drawing ovals, framing) away from the targets.
  function bind(canvas, targets, redraw) {
    const scale = () => { const r = canvas.getBoundingClientRect(); return { r, k: r.width ? canvas.width / r.width : 1 }; };
    const toCanvas = (e) => { const { r, k } = scale(); return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * (r.height ? canvas.height / r.height : 1) }; };
    const handle = () => 6 * scale().k;
    const find = (e) => {
      const p = toCanvas(e), hs = handle();
      const list = targets().filter(Boolean);
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i].box();
        const what = hit(b, p.x, p.y, hs, canvas.width, canvas.height);
        if (what) return { t: list[i], b, what, p };
      }
      return null;
    };
    let drag = null;
    const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const f = find(e);
      if (!f) return;
      stop(e);
      drag = { ...f, o: { ...f.t.get() }, cx: f.b.cx, cy: f.b.cy };
      canvas.style.cursor = f.what === 'move' ? 'grabbing' : f.what === 'turn' ? 'alias' : 'nwse-resize';
    }, true);
    canvas.addEventListener('mousemove', (e) => {
      if (drag) return;
      const f = find(e);
      if (!f) return;
      e.stopImmediatePropagation();
      canvas.style.cursor = f.what === 'move' ? 'grab' : f.what === 'turn' ? 'alias' : 'nwse-resize';
    }, true);
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const p = toCanvas(e), t = drag.t, o = drag.o, a = t.area();
      if (drag.what === 'move') t.set({ ...o, x: clamp(o.x + (p.x - drag.p.x) / a.W, 0, 1), y: clamp(o.y + (p.y - drag.p.y) / a.H, 0, 1) });
      else if (drag.what === 'size') {
        const d0 = Math.max(4, Math.hypot(drag.p.x - drag.cx, drag.p.y - drag.cy)), d1 = Math.hypot(p.x - drag.cx, p.y - drag.cy);
        t.set({ ...o, size: clamp(o.size * (d1 / d0), t.min, t.max) });
      } else {
        const a0 = Math.atan2(drag.p.y - drag.cy, drag.p.x - drag.cx), a1 = Math.atan2(p.y - drag.cy, p.x - drag.cx);
        t.set({ ...o, angle: snap((o.angle || 0) + ((a1 - a0) * 180) / Math.PI, e.shiftKey) });
      }
      redraw();
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      const t = drag.t;
      drag = null;
      canvas.style.cursor = '';
      if (t.end) t.end();
    });
    canvas.addEventListener('wheel', (e) => {
      const f = find(e);
      if (!f) return;
      stop(e);
      const o = f.t.get();
      const dy = e.deltaY || e.deltaX; // (Windows turns Shift+wheel into a sideways scroll)
      if (!dy) return;
      if (e.shiftKey) f.t.set({ ...o, angle: wrap(Math.round(((o.angle || 0) + (dy < 0 ? -3 : 3)) * 10) / 10) });
      else f.t.set({ ...o, size: clamp(o.size * (dy < 0 ? 1.06 : 1 / 1.06), f.t.min, f.t.max) });
      redraw();
      if (f.t.end) f.t.end();
    }, { passive: false, capture: true });
    canvas.addEventListener('dblclick', (e) => {
      const f = find(e);
      if (!f) return;
      stop(e);
      f.t.set({ ...f.t.get(), angle: 0 });
      redraw();
      if (f.t.end) f.t.end();
    }, true);
  }

  // handle size in canvas pixels for a canvas shown smaller or larger than its pixels
  const hsFor = (canvas) => { const w = canvas && canvas.getBoundingClientRect().width; return 6 * (w ? canvas.width / w : 1); };

  AIR.Gizmo = { draw, hit, bind, snap, hsFor };
})(window.AIR);
