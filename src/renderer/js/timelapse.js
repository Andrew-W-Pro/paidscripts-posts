// Editing timelapse: the timeline in Funscript Tides from the motion it first
// generated to the finished, exported script, edit by edit. Tides writes
// "<name>.timelapse.json" next to the funscripts (named in the main funscript's
// metadata.timelapse); this reads it and draws each picture as the speed lines
// (one lane per axis), with what changed since the picture before marked.
// The post gets it as an animated WebP (timelapse.webp, made in step 6).
(function (AIR) {
  'use strict';
  const G = AIR.Gfx;
  const F = AIR.Funscript;

  // base64 of zlib data (Python's zlib.compress) -> bytes
  async function inflate(b64) {
    const bin = atob(b64 || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // { n, data } -> { at: Float64Array (ms), pos: Uint8Array }
  async function decodeAxis(item) {
    const n = item.n | 0;
    const raw = await inflate(item.data);
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const at = new Float64Array(n), pos = new Uint8Array(n);
    let t = 0;
    for (let i = 0; i < n; i++) { t += dv.getUint32(i * 4, true); at[i] = t; }
    pos.set(raw.subarray(4 * n, 5 * n));
    return { at, pos };
  }

  // the file's text -> { durationMs, axes, files, edits, frames: [{ label, edit, t, axes: { axis: { at, pos } }, changed }] }
  async function parse(text) {
    const d = JSON.parse(text);
    if (!d || d.format !== 'tides-timelapse' || !Array.isArray(d.frames)) throw new Error('not a Funscript Tides timelapse');
    const axes = (d.axes || []).filter((a) => typeof a === 'string');
    const frames = [];
    let prev = {};
    for (const f of d.frames) {
      const ax = {};
      for (const a of axes) {
        const e = (f.axes || {})[a];
        if (e === 'same') { if (prev[a]) ax[a] = prev[a]; } else if (e && e.data != null) ax[a] = await decodeAxis(e);
      }
      frames.push({ label: String(f.label || 'Edit'), edit: f.edit | 0, t: +f.t || 0, axes: ax, changed: f.changed || {} });
      prev = ax;
    }
    if (frames.length < 2) throw new Error('fewer than two pictures');
    return { durationMs: +d.duration_ms || 0, axes, files: d.files || {}, edits: d.edits | 0, frames };
  }

  function toActions(arr) {
    if (!arr) return [];
    const out = new Array(arr.at.length);
    for (let i = 0; i < out.length; i++) out[i] = { at: arr.at[i], pos: arr.pos[i] };
    return out;
  }

  const HEAD = 34, GAP = 6, PAD = 6;
  function layout(lapse, W = 690, laneH = 64) {
    const n = Math.max(1, lapse.axes.length);
    return { W, H: HEAD + PAD + n * laneH + (n - 1) * GAP + PAD, laneH };
  }

  // what the picture is: "First generated", "Edit 12 of 57", "Exported"
  function frameLabel(lapse, k) {
    const f = lapse.frames[k];
    const last = k === lapse.frames.length - 1;
    if (k === 0) return f.label || 'First generated';
    if (last) return `${f.label || 'Exported'}${lapse.edits ? ` · ${lapse.edits} edit${lapse.edits === 1 ? '' : 's'}` : ''}`;
    if (f.label && f.label !== 'Edit') return f.label;
    return lapse.edits ? `Edit ${f.edit} of ${lapse.edits}` : 'Edit';
  }

  // one picture onto ctx (a canvas of layout()'s size)
  function drawFrame(canvas, lapse, k, opts = {}) {
    const L = layout(lapse, canvas.width, opts.laneH || 64);
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const durSec = (lapse.durationMs || 0) / 1000 || (opts.durationSec || 0);
    ctx.fillStyle = '#0b1526';
    G.roundRect(ctx, 0, 0, W, H, 8); ctx.fill();
    // header: the title, what this picture is, and how far along
    ctx.textBaseline = 'middle';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#A7E6FF'; ctx.textAlign = 'left';
    ctx.fillText(opts.title || 'From first draft to finished', 10, 14, W * 0.55);
    const label = frameLabel(lapse, k);
    const last = k === lapse.frames.length - 1;
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = k === 0 ? '#ffd166' : last ? '#7CFC9A' : '#e6edf7'; ctx.textAlign = 'right';
    ctx.fillText(label, W - 10, 14, W * 0.43);
    const pw = W - 20, frac = lapse.frames.length > 1 ? k / (lapse.frames.length - 1) : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(10, 27, pw, 3);
    ctx.fillStyle = last ? '#7CFC9A' : '#3ABEF9'; ctx.fillRect(10, 27, Math.max(2, pw * frac), 3);
    // a lane per axis, its changes since the picture before marked
    const f = lapse.frames[k];
    const lane = opts.laneCanvas || document.createElement('canvas');
    lane.width = W - 2 * PAD; lane.height = L.laneH;
    lapse.axes.forEach((a, i) => {
      const y = HEAD + PAD + i * (L.laneH + GAP);
      G.drawSpeedLine(lane, toActions(f.axes[a]), durSec, { title: (F && F.AXIS_LABEL[a]) || a, file: (lapse.files || {})[a] || '', tint: i, header: 16 });
      const lc = lane.getContext('2d');
      const spans = k > 0 ? (f.changed || {})[a] || [] : [];
      if (spans.length && durSec > 0) {
        const top = 16 + 4, bot = lane.height - 4, left = 4, w = lane.width - left;
        lc.fillStyle = 'rgba(255, 209, 102, 0.20)';
        for (const [s, e] of spans) {
          let x0 = left + (s / 1000 / durSec) * w, x1 = left + (e / 1000 / durSec) * w;
          if (x1 - x0 < 3) { const c = (x0 + x1) / 2; x0 = c - 1.5; x1 = c + 1.5; }
          lc.fillRect(x0, top, x1 - x0, bot - top);
          lc.fillStyle = '#ffd166'; lc.fillRect(x0, top, x1 - x0, 2); lc.fillStyle = 'rgba(255, 209, 102, 0.20)';
        }
      }
      ctx.drawImage(lane, PAD, y);
    });
    return L;
  }

  // the picture order with holds: the first and the last stay up a little longer
  function sequence(lapse, fps) {
    const n = lapse.frames.length;
    const seq = [];
    const hold = (k, sec) => { for (let i = 0; i < Math.max(1, Math.round(sec * fps)); i++) seq.push(k); };
    hold(0, 1.5);
    for (let k = 1; k < n - 1; k++) seq.push(k);
    hold(n - 1, 2.5);
    return seq;
  }
  // pictures per second: about 4, quicker for a long session (so it stays under ~15 s of edits)
  const fpsFor = (lapse) => Math.max(4, Math.min(8, Math.ceil((lapse.frames.length - 2) / 15)));

  AIR.Timelapse = { parse, inflate, decodeAxis, toActions, layout, frameLabel, drawFrame, sequence, fpsFor };
})(window.AIR);
