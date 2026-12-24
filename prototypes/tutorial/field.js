// The battlefield demo and the sprite sheet. The movement and combat are only for show.
{
  const $ = (i) => document.getElementById(i), cv = $('field'), W = 480, H = 320;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const deco = Array.from({ length: 1700 }, (_, i) => [rnd() * W, rnd() * H, rnd(), rnd(), i]);
  const RIG = [84, 226], NEST = [436, 60], ROCK = [118, 78], WRECK = [352, 226], HOME = [262, 62];
  const FIELD = [[372, 74], [396, 96], [418, 116], [386, 122], [360, 100], [404, 72], [442, 100]];
  let u, pack, shots, puffs, big, t, flare, note, run = true;
  function reset() {
    u = { a: { x: 176, y: 196, a: -0.3, hx: 176, hy: 196, sx: 122, sy: 109, v: 0.75, hp: 1 }, b: { x: 206, y: 244, a: -0.2, hx: 206, hy: 244, sx: 160, sy: 104, v: 0.75, hp: 1 }, s: { x: 262, y: 176, a: -0.4, hx: 262, hy: 176, sx: 354, sy: 252, v: 1.7, hp: 1, g: -0.4 } };
    for (const k in u) Object.assign(u[k], { d: 0, mv: 0, cd: 0 });
    pack = []; shots = []; puffs = []; big = { x: HOME[0], y: HOME[1], a: 0.35, up: 0, on: 0, d: 0, hp: 1 }; t = 0; flare = 0;
    note = 'Everything is calm. The slab in the middle looks like a boulder, and does nothing until someone comes close or shoots it.';
  }
  const go = (o, x, y, v) => { const dx = x - o.x, dy = y - o.y, q = Math.hypot(dx, dy); if (q < 1.5) return false; const want = Math.atan2(dy, dx), k = Math.atan2(Math.sin(want - o.a), Math.cos(want - o.a)); o.a += Math.max(-0.12, Math.min(0.12, k)); if (Math.abs(k) < 1.2) { o.x += (dx / q) * v; o.y += (dy / q) * v; o.d += v; } return true; };
  const inShade = (o) => Math.hypot(o.x - o.sx, o.y - o.sy) < 8;
  function step() {
    t++; if (flare > 0) flare--;
    const lit = flare > 0 && flare < 600, warned = flare > 0;
    for (const k in u) {
      const o = u[k]; o.cd--;
      const late = k === 's' && flare > 470;
      const foe = pack.map((p) => [Math.hypot(p.x - o.x, p.y - o.y), p]).sort((a, b) => a[0] - b[0])[0];
      if (warned && !late) o.mv = go(o, o.sx, o.sy, o.v);
      else if (big.on > 0 && k === 's') o.mv = go(o, 300, 292, 0.9);
      else o.mv = foe && foe[0] < 105 ? false : go(o, o.hx, o.hy, o.v);
      const target = foe && foe[0] < 105 ? foe[1] : big.on > 0 && k !== 's' && !warned ? null : big.on > 0 && k === 's' ? big : null;
      if (k === 's') o.g = target ? Math.atan2(target.y - o.y, target.x - o.x) : o.a;
      if (target && (k === 's' || !o.mv)) { if (k !== 's') o.a = Math.atan2(target.y - o.y, target.x - o.x); if (o.cd <= 0) { o.cd = k === 's' ? 9 : 24; const m = k === 's' ? 9 : 14, g = Math.atan2(target.y - o.y, target.x - o.x); shots.push({ x: o.x + Math.cos(g) * m, y: o.y + Math.sin(g) * m, X: target.x, Y: target.y, t: 0 }); if (target !== big) target.hp -= k === 's' ? 0.09 : 0.3; } }
      if (lit && !inShade(o)) o.hp = Math.max(0.12, o.hp - 0.0016); else if (!warned) o.hp = Math.min(1, o.hp + 0.0012);
    }
    for (const p of pack) { const o = [u.a, u.b].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; if (Math.hypot(o.x - p.x, o.y - p.y) > 17) go(p, o.x + Math.cos(p.i * 1.7) * 14, o.y + Math.sin(p.i * 1.7) * 14, 1.25 + p.i * 0.04); else o.hp = Math.max(0.2, o.hp - 0.0012); if (p.hp <= 0) puffs.push({ x: p.x, y: p.y, t: 0 }); }
    const before = pack.length; pack = pack.filter((p) => p.hp > 0);
    if (before && !pack.length) note = 'The pack is dead. Two rifle squads together deal with a pack. One squad alone would have lost.';
    if (big.on > 0) { big.on--; big.up = Math.min(1, big.up + 0.03); if (big.on > 190) go(big, u.s.x, u.s.y, 0.42); else go(big, ...HOME, 0.42); if (big.on === 190) note = 'The scout vehicle outran it, so the slab gives up and goes back to its place.'; }
    else if (go(big, ...HOME, 0.42)) big.up = 1; else big.up = Math.max(0, big.up - 0.02);
    if (flare === 600) note = 'The flare is here. Squads in the shade are safe. The scout vehicle is in the open, and slowly loses health.';
    if (flare === 430) note = 'The scout vehicle has reached the shade of the wreck, and the damage stops.';
    if (flare === 1) note = 'The flare is over. In a mission it lasts 30 seconds, and nobody heals by themselves afterwards.';
    for (const s of shots) s.t++; shots = shots.filter((s) => s.t < 6); for (const p of puffs) p.t++; puffs = puffs.filter((p) => p.t < 40);
  }
  const bg = document.createElement('canvas');
  function ground(k) {
    bg.width = cv.width; bg.height = cv.height; c = bg.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); R(0, 0, W, H, 0, '#dbae6c'); seed = 21;
    for (let i = 0; i < 16; i++) { const x = rnd() * W, y = rnd() * H, a = 45 + rnd() * 50, b = 12 + rnd() * 16; smooth(i % 2 ? '#e2b878' : '#d3a463', Array.from({ length: 11 }, (_, j) => { const g = (j / 11) * TAU, m = 1 + (rnd() - 0.5) * 0.35; return [x + Math.cos(g) * a * m, y + Math.sin(g) * b * m]; })); }
    for (const [x, y, p, q, i] of deco) if (i < 80) { c.strokeStyle = p < 0.5 ? 'rgba(166,112,52,.34)' : 'rgba(255,228,176,.5)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 5 + q * 6, y - 5, x + 10 + q * 12, y); c.stroke(); } else D(x, y, 0.25 + q * 0.4, p < 0.5 ? 'rgba(130,82,34,.35)' : 'rgba(255,236,196,.55)');
    smooth('#c08a50', [[340, 78], [366, 50], [420, 44], [466, 70], [470, 112], [432, 138], [376, 142], [344, 116]]); smooth('#a8683c', [[350, 82], [372, 58], [418, 54], [456, 76], [458, 106], [426, 130], [380, 132], [354, 110]]);
    for (const [x, y] of FIELD) { crystal(x, y, 4.4); crystal(x + 8, y + 5, 3); }
    // An old rover's tracks, from the wreck to the rig
    c.fillStyle = 'rgba(94,58,26,.22)'; for (let x = 128; x < 280; x += 4) for (const q of [0, 13]) c.fillRect(x, 274 + Math.sin(x / 40) * 8 + q, 1.7, 3.8);
    nest(...NEST); wreck(...WRECK); overhang(...ROCK);
  }
  function mark(x, y, rx, ry) { c.setLineDash([7, 5]); c.lineWidth = 2.2; c.strokeStyle = '#e4f4fa'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.stroke(); c.setLineDash([]); poly('#e4f4fa', [x - 5, y - ry - 13], [x + 5, y - ry - 13], [x + 5, y - ry - 8], [x, y - ry - 3], [x - 5, y - ry - 8]); }
  function draw() {
    const k = cv.width / W; c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0); c.setTransform(k, 0, 0, k, 0, 0);
    const heat = flare > 0 ? Math.min(1, Math.max(0, 600 - flare) / 60, flare / 60) : 0;
    if (heat) { c.fillStyle = `rgba(214,58,22,${0.34 * heat})`; c.fillRect(0, 0, W, H); }
    surveyRig(...RIG, 0, t / 14);
    for (const [x, y, n] of [[60, 174, 2], [84, 174, 10], [108, 174, 10], [132, 174, 12], [132, 198, 5], [132, 222, 5], [132, 246, 5], [132, 270, 1]]) wall(x, y, n);
    slab(big.x, big.y, big.a, big.up, big.d); if (big.up > 0.5) { chevrons(big.x, big.y - 32); }
    repairBot(46, 262, -0.75, 1, BLUE, t / 12);
    for (const p of pack) { nipper(p.x, p.y, p.a, p.d); chevrons(p.x, p.y - 15); }
    squad(u.a.x, u.a.y, u.a.a, u.a.mv ? u.a.d : 0); squad(u.b.x, u.b.y, u.b.a, u.b.mv ? u.b.d : 0); scout(u.s.x, u.s.y, u.s.a, u.s.g, BLUE, u.s.d);
    if (flare > 0) { mark(144, 108, 46, 17); mark(357, 252, 50, 16); }
    for (const key in u) { const o = u[key]; if (o.hp < 0.995 || flare > 0) health(o.x, o.y - 19, o.hp, 24); if (heat && !inShade(o)) for (let i = 0; i < 3; i++) { const q = ((t / 34 + i / 3) % 1); line(`rgba(255,240,190,${1 - q})`, 1.5, [o.x - 8 + i * 8, o.y - 8 - q * 14], [o.x - 5 + i * 8, o.y - 12 - q * 14], [o.x - 8 + i * 8, o.y - 16 - q * 14]); } }
    for (const s of shots) { const q = s.t / 6; line('rgba(51,36,26,.6)', 2, [s.x + (s.X - s.x) * q, s.y + (s.Y - s.y) * q], [s.x + (s.X - s.x) * Math.min(1, q + 0.25), s.y + (s.Y - s.y) * Math.min(1, q + 0.25)]); line('#fff1b8', 1.1, [s.x + (s.X - s.x) * q, s.y + (s.Y - s.y) * q], [s.x + (s.X - s.x) * Math.min(1, q + 0.25), s.y + (s.Y - s.y) * Math.min(1, q + 0.25)]); if (s.t < 3) D(s.x, s.y, 2.6, '#ffd257'); }
    for (const p of puffs) { const q = p.t / 40; for (let i = 0; i < 5; i++) D(p.x + Math.cos(i * 1.3) * 12 * q, p.y + Math.sin(i * 1.3) * 12 * q, 3.6 * (1 - q), i % 2 ? CRYSTAL[0] : SHELL[1]); }
    if ($('state').textContent !== note) $('state').textContent = note;
  }
  $('flare').onclick = () => { if (!flare) { flare = 720; note = 'A flare is announced. The shade is marked on the map, and the squads run for the rock overhang.'; } play(); };
  $('pack').onclick = () => { if (!pack.length) { pack = Array.from({ length: 5 }, (_, i) => ({ x: NEST[0] + i * 4 - 8, y: NEST[1] + (i % 2) * 6, a: 2.6, d: i * 3, i, hp: 1 })); note = 'Five nippers come out of the nest and run for the nearest infantry.'; } play(); };
  $('wake').onclick = () => { if (!(big.on > 0)) { big.on = 460; note = 'The slab was shot at. It stands up, gets the marks of an enemy, and goes after whoever provoked it.'; } play(); };
  $('pause').onclick = () => { run ? ((run = false), ($('pause').textContent = 'Play')) : play(); };
  let last = 0, acc = 0;
  function frame(n) { if (!run) return; acc += Math.min(100, Math.max(0, n - last)); last = n; while (acc >= 16) { step(); acc -= 16; } draw(); requestAnimationFrame(frame); }
  function play() { $('pause').textContent = 'Pause'; if (run && last) return; run = true; last = performance.now(); requestAnimationFrame(frame); }

  // ---- the sheet
  const sheet = [
    ['Nipper', 'Small, fast and always in a pack. Bites light units first.', 34, () => { nipper(-9, 5, -0.5, 2); nipper(9, -4, -0.3, 5); }],
    ['Slab, calm', 'Grazes on substrate and looks like a boulder. No enemy marks.', 74, () => slab(0, 0, 0.3)],
    ['Slab, provoked', 'Stands up when someone comes close or shoots it. Hits hard, walks slowly.', 92, () => { slab(-5, 6, -0.2, 1, 4); chevrons(-5, -30); }],
    ['Nest', 'Where packs come from. It can\'t be destroyed yet.', 50, () => nest(0, 0)],
    ['Scout vehicle', 'The fastest unit, and sees the furthest.', 34, () => scout(0, 0, -0.5, -0.15)],
    ['Scout vehicle, El Mandato', 'The same vehicle in red, with the marks of an enemy.', 40, () => { scout(0, 4, 2.7, 2.4, RED); chevrons(0, -13); }],
    ['Repair bot', 'Tracks, a yellow arm and no gun, so it isn\'t taken for a fighter.', 34, () => repairBot(-2, 0, -0.4, 1, BLUE, 1)],
    ['Wall', 'Takes one tile and joins its neighbours.', 100, () => { for (const [x, y, n] of [[-36, -14, 2], [-12, -14, 10], [12, -14, 12], [12, 10, 3], [36, 10, 8]]) wall(x, y, n); }],
    ['Rock overhang', 'Shelter for several units in its shade.', 130, () => { overhang(-8, -8); squad(16, 23, -0.4, 0); }],
    ['Wreck', 'An old freight lander. Shelter in the open.', 170, () => wreck(0, 0)],
    ['Survey rig', 'Mission 2. Broken at first, then drilling.', 116, () => { surveyRig(-28, 0, 1, 12); surveyRig(30, 0, 0, 0.5); }],
    ['Survey rover and beacon', 'What the lost team left behind in mission 1.', 66, () => { rover(-12, 2, -0.35); beacon(24, 0, 25); }],
  ];
  $('sheet').innerHTML = sheet.map(([n, d]) => `<li><canvas role="img" aria-label="${n}"></canvas><h3>${n}</h3>${d}</li>`).join('');
  function size() {
    const r = Math.min(3, devicePixelRatio || 1), w = Math.round(cv.clientWidth * Math.min(2, r)); if (!w || w === cv.width) return;
    cv.width = w; cv.height = Math.round((w * H) / W); ground(w / W); draw();
    document.querySelectorAll('#sheet canvas').forEach((e, i) => { e.width = Math.round(e.clientWidth * r); e.height = Math.round(e.width / 1.45); c = e.getContext('2d'); const k = e.width / (sheet[i][2] * 1.3); c.setTransform(k, 0, 0, k, e.width / 2, e.height / 2); sheet[i][3](); });
  }
  reset(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) { run = false; $('pause').textContent = 'Play'; }
  const ro = new ResizeObserver(size); ro.observe(cv); size(); if (run) { last = performance.now(); requestAnimationFrame(frame); }
}
