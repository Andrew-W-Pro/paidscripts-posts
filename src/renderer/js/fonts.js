// Fonts for the text on the "Finding the video" picture:
//   holiday fonts  - US holidays coming up (about a month ahead) and a few days after
//   regular fonts  - always there
//   special fonts  - your own: a font file you add, or one found on Google Fonts
// The holiday and regular fonts are bundled in assets/fonts (free licenses, files included).
window.AIR = window.AIR || {};
(function (AIR) {
  const DAY = 864e5;
  const LEAD = 30, AFTER = 5; // days before and after a holiday that its fonts show

  // n-th weekday (0 = Sunday) of a month (0-based); n = -1 is the last one
  function nth(y, m, wd, n) {
    if (n > 0) { const first = new Date(y, m, 1); return new Date(y, m, 1 + ((wd - first.getDay() + 7) % 7) + (n - 1) * 7); }
    const last = new Date(y, m + 1, 0);
    return new Date(y, m, last.getDate() - ((last.getDay() - wd + 7) % 7));
  }
  // Easter Sunday (Gregorian)
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }

  // text looks (the "Looks" buttons)
  const P = {
    Pumpkin: { font: 'Creepster', fill: '#ff8a1f', stroke: '#140600', strokeW: 0.14, glow: true, glowColor: '#ff4d00' },
    Blood: { font: 'Nosifer', fill: '#d10000', stroke: '#1a0000', strokeW: 0.1, glow: true, glowColor: '#ff0000' },
    Ghost: { font: 'Griffy', fill: '#f2fbff', stroke: '#0b1a2a', strokeW: 0.1, glow: true, glowColor: '#7fd8ff' },
    Slime: { font: 'Eater', fill: '#8dff2e', stroke: '#06240a', strokeW: 0.12, glow: true, glowColor: '#3cff00' },
    Zombie: { font: 'Butcherman', fill: '#b8d98a', stroke: '#1b2410', strokeW: 0.12, glow: false, glowColor: '#9acd32' },
    'Candy Cane': { font: 'Mountains of Christmas', fill: '#ffffff', stroke: '#c8102e', strokeW: 0.16, glow: true, glowColor: '#ff3b3b' },
    Holly: { font: 'Berkshire Swash', fill: '#2bb35a', stroke: '#06210f', strokeW: 0.12, glow: true, glowColor: '#e3262f' },
    Snow: { font: 'Emilys Candy', fill: '#f4fbff', stroke: '#0b2540', strokeW: 0.12, glow: true, glowColor: '#9be7ff' },
    Harvest: { font: 'Rye', fill: '#f4a340', stroke: '#3b1d06', strokeW: 0.12, glow: true, glowColor: '#ff8c1a' },
    Cranberry: { font: 'Sancreek', fill: '#d61f3c', stroke: '#2a0508', strokeW: 0.12, glow: false, glowColor: '#ff6b6b' },
    'Old Glory': { font: 'Black Ops One', fill: '#ffffff', stroke: '#0a3161', strokeW: 0.14, glow: true, glowColor: '#b31942' },
    Salute: { font: 'Stardos Stencil', fill: '#e8e2c8', stroke: '#1f2a12', strokeW: 0.12, glow: false, glowColor: '#b31942' },
    Fireworks: { font: 'Bungee Shade', fill: '#ff2e43', stroke: '#ffffff', strokeW: 0.04, glow: true, glowColor: '#4d7cff' },
    Midnight: { font: 'Monoton', fill: '#ffd700', stroke: '#1a1200', strokeW: 0.06, glow: true, glowColor: '#ffe866' },
    Disco: { font: 'Audiowide', fill: '#e6f7ff', stroke: '#120a2a', strokeW: 0.12, glow: true, glowColor: '#c06bff' },
    Sweetheart: { font: 'Pacifico', fill: '#ff4f9a', stroke: '#3a0016', strokeW: 0.12, glow: true, glowColor: '#ff8fc0' },
    'Love Note': { font: 'Great Vibes', fill: '#ffffff', stroke: '#8a0030', strokeW: 0.1, glow: true, glowColor: '#ff4f9a' },
    Shamrock: { font: 'Irish Grover', fill: '#35d04a', stroke: '#062b0c', strokeW: 0.12, glow: true, glowColor: '#7dff8a' },
    Celtic: { font: 'Uncial Antiqua', fill: '#ffd94a', stroke: '#0b3d18', strokeW: 0.12, glow: true, glowColor: '#2ecc40' },
    Pastel: { font: 'Chewy', fill: '#ffd1ec', stroke: '#5b2b6e', strokeW: 0.12, glow: true, glowColor: '#b8f2ff' },
    'Egg Hunt': { font: 'Sniglet', fill: '#fff3a3', stroke: '#2a5d8a', strokeW: 0.12, glow: true, glowColor: '#a3ffcf' },
    Bouquet: { font: 'Satisfy', fill: '#ffd6e8', stroke: '#5a1838', strokeW: 0.1, glow: true, glowColor: '#ff9cc6' },
    Workshop: { font: 'Bevan', fill: '#e9d8b4', stroke: '#2b1d0e', strokeW: 0.12, glow: false, glowColor: '#ffb347' },
    Capitol: { font: 'Cinzel', fill: '#ffffff', stroke: '#0a3161', strokeW: 0.14, glow: true, glowColor: '#b31942' },
    'Hard Hat': { font: 'Anton', fill: '#ffcc00', stroke: '#1a1a1a', strokeW: 0.14, glow: false, glowColor: '#ffcc00' },
    // every day
    Classic: { font: 'Bebas Neue', fill: '#ffffff', stroke: '#08142a', strokeW: 0.12, glow: false, glowColor: '#3ABEF9' },
    Ocean: { font: 'Luckiest Guy', fill: '#A7E6FF', stroke: '#08142a', strokeW: 0.14, glow: true, glowColor: '#3ABEF9' },
    Comic: { font: 'Bangers', fill: '#ffe600', stroke: '#000000', strokeW: 0.14, glow: false, glowColor: '#ff3b3b' },
    Neon: { font: 'Righteous', fill: '#ffffff', stroke: '#11001f', strokeW: 0.1, glow: true, glowColor: '#ff3df2' },
    Arcade: { font: 'Press Start 2P', fill: '#7CFC00', stroke: '#000000', strokeW: 0.16, glow: false, glowColor: '#7CFC00' },
    Bold: { font: 'Archivo Black', fill: '#ffffff', stroke: '#000000', strokeW: 0.14, glow: false, glowColor: '#3ABEF9' }
  };
  const pick = (...names) => Object.fromEntries(names.map((n) => [n, P[n]]));

  const HOLIDAYS = [
    { id: 'newyear', name: "New Year's", date: (y) => new Date(y, 0, 1), fonts: ['Monoton', 'Bungee Shade', 'Audiowide', 'Limelight'], looks: pick('Midnight', 'Disco') },
    { id: 'valentines', name: "Valentine's Day", date: (y) => new Date(y, 1, 14), fonts: ['Great Vibes', 'Pacifico', 'Sacramento', 'Love Ya Like A Sister', 'Dancing Script'], looks: pick('Sweetheart', 'Love Note') },
    { id: 'presidents', name: "Presidents' Day", date: (y) => nth(y, 1, 1, 3), fonts: ['Cinzel', 'Holtwood One SC', 'Alfa Slab One'], looks: pick('Capitol') },
    { id: 'stpatricks', name: "St. Patrick's Day", date: (y) => new Date(y, 2, 17), fonts: ['Irish Grover', 'Uncial Antiqua', 'MedievalSharp'], looks: pick('Shamrock', 'Celtic') },
    { id: 'easter', name: 'Easter', date: easter, fonts: ['Chewy', 'Sniglet', 'Fredoka', 'Emilys Candy'], looks: pick('Pastel', 'Egg Hunt') },
    { id: 'mothers', name: "Mother's Day", date: (y) => nth(y, 4, 0, 2), fonts: ['Satisfy', 'Courgette', 'Dancing Script', 'Great Vibes'], looks: pick('Bouquet') },
    { id: 'memorial', name: 'Memorial Day', date: (y) => nth(y, 4, 1, -1), fonts: ['Black Ops One', 'Stardos Stencil', 'Graduate', 'Holtwood One SC'], looks: pick('Old Glory', 'Salute') },
    { id: 'fathers', name: "Father's Day", date: (y) => nth(y, 5, 0, 3), fonts: ['Bevan', 'Alfa Slab One', 'Rye', 'Graduate'], looks: pick('Workshop') },
    { id: 'july4', name: 'Independence Day', date: (y) => new Date(y, 6, 4), fonts: ['Black Ops One', 'Bungee Shade', 'Alfa Slab One', 'Graduate'], looks: pick('Fireworks', 'Old Glory') },
    { id: 'labor', name: 'Labor Day', date: (y) => nth(y, 8, 1, 1), fonts: ['Anton', 'Graduate', 'Stardos Stencil'], looks: pick('Hard Hat') },
    { id: 'halloween', name: 'Halloween', date: (y) => new Date(y, 9, 31), fonts: ['Creepster', 'Nosifer', 'Butcherman', 'Eater', 'Metal Mania', 'Griffy', 'Frijole'], looks: pick('Pumpkin', 'Blood', 'Ghost', 'Slime', 'Zombie') },
    { id: 'veterans', name: 'Veterans Day', date: (y) => new Date(y, 10, 11), fonts: ['Stardos Stencil', 'Black Ops One', 'Graduate'], looks: pick('Salute', 'Old Glory') },
    { id: 'thanksgiving', name: 'Thanksgiving', date: (y) => nth(y, 10, 4, 4), fonts: ['Rye', 'Sancreek', 'Smokum', 'Berkshire Swash'], looks: pick('Harvest', 'Cranberry') },
    { id: 'christmas', name: 'Christmas', date: (y) => new Date(y, 11, 25), fonts: ['Mountains of Christmas', 'Berkshire Swash', 'Emilys Candy', 'Lobster'], looks: pick('Candy Cane', 'Holly', 'Snow') }
  ];
  const REGULAR = ['Bebas Neue', 'Bangers', 'Luckiest Guy', 'Permanent Marker', 'Anton', 'Oswald', 'Archivo Black', 'Russo One', 'Bungee', 'Righteous', 'Lobster', 'Titan One', 'Lilita One', 'Passion One', 'Orbitron', 'Press Start 2P', 'Segoe UI'];
  const EVERYDAY = pick('Classic', 'Ocean', 'Comic', 'Neon', 'Arcade', 'Bold');

  // the clock can be set for testing: window.__airToday = '2026-12-20'
  const today = () => { const t = window.__airToday ? new Date(window.__airToday + 'T12:00:00') : new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  // holidays from LEAD days ahead to AFTER days past, soonest first
  function upcoming(now = today()) {
    const out = [];
    for (const h of HOLIDAYS) {
      for (const y of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
        const d = h.date(y), days = Math.round((d - now) / DAY);
        if (days <= LEAD && days >= -AFTER) out.push({ ...h, when: d, days });
      }
    }
    return out.sort((a, b) => a.when - b.when);
  }
  const whenText = (h) => (h.days === 0 ? 'today' : h.days > 0 ? `${fmt(h.when)}, in ${h.days} day${h.days === 1 ? '' : 's'}` : `${fmt(h.when)}, ${-h.days} day${h.days === -1 ? '' : 's'} ago`);

  // ---- your special fonts: { family, file, from: 'file' | 'google' } ----
  const loaded = new Set();
  async function loadSpecial(list) {
    for (const f of list || []) {
      if (!f || !f.family || !f.file || loaded.has(f.family)) continue;
      try {
        const data = await window.api.readBinary(f.file);
        if (!data) continue;
        const face = new FontFace(f.family, data);
        await face.load();
        document.fonts.add(face);
        loaded.add(f.family);
      } catch { /* a missing or broken file: it just isn't offered */ }
    }
  }
  async function addFace(family, data) {
    const face = new FontFace(family, data);
    await face.load();
    document.fonts.add(face);
    loaded.add(family);
  }

  const ALL_BUNDLED = () => [...new Set([...HOLIDAYS.flatMap((h) => h.fonts), ...REGULAR])];

  // fills a <select>: a group per holiday coming up, regular fonts, your special fonts,
  // then the other holidays' fonts (out of season) so nothing is lost
  function fillSelect(sel, current, special) {
    const doc = sel.ownerDocument;
    sel.innerHTML = '';
    const opt = (f) => { const o = doc.createElement('option'); o.value = f; o.textContent = f; o.style.fontFamily = `"${f}"`; return o; };
    const group = (label, fonts) => { if (!fonts.length) return; const g = doc.createElement('optgroup'); g.label = label; fonts.forEach((f) => g.appendChild(opt(f))); sel.appendChild(g); };
    const shown = new Set();
    for (const h of upcoming()) {
      const fonts = h.fonts.filter((f) => !shown.has(f));
      fonts.forEach((f) => shown.add(f));
      group(`${h.name} (${whenText(h)})`, fonts);
    }
    const regular = REGULAR.filter((f) => !shown.has(f));
    regular.forEach((f) => shown.add(f));
    group('Regular', regular);
    const sp = (special || []).map((f) => f.family).filter((f) => f && !shown.has(f));
    sp.forEach((f) => shown.add(f));
    group('Special (yours)', sp);
    const rest = ALL_BUNDLED().filter((f) => !shown.has(f));
    if (current && !shown.has(current) && !rest.includes(current)) group('In use', [current]);
    group('Other holidays (out of season)', rest);
    sel.value = current;
  }

  // the "Looks" buttons: the holidays coming up, then every day
  function looks() {
    const out = upcoming().map((h) => ({ label: h.name, looks: h.looks }));
    out.push({ label: 'Every day', looks: EVERYDAY });
    return out;
  }

  AIR.Fonts = { HOLIDAYS, REGULAR, LOOKS: P, upcoming, whenText, fillSelect, looks, loadSpecial, addFace, today, allBundled: ALL_BUNDLED };
})(window.AIR);
