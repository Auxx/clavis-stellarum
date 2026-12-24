// The central city of Hartmann-Valois, seen from a high floor. Simple shapes are placed in metres
// (x to the right, y up, z away from the viewer) and drawn in perspective with flat shading. The
// star is low on the left, so left walls are bright and shadows fall to the right.
const City = (() => {
  const EYE = 74, TILT = 0.42, F = 950, HY = 520, H = 900, C = Math.cos(TILT), S = Math.sin(TILT), HALF = 1250;
  const P = (x, y, z) => { const d = y - EYE, q = z * C - d * S; return [(F * x) / q, HY - (F * (d * C + z * S)) / q, F / q]; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const hazy = (c, z) => mix(z < 159 ? mix(c, '#24101c', 0.2) : c, '#c4664a', Math.min(0.78, Math.max(0, (z - 135) / 330)));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), between = (a, b) => a + rnd() * (b - a);
  let g;
  const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const poly = (pts, fill) => { path(pts); g.fillStyle = fill; g.fill(); g.strokeStyle = fill; g.lineWidth = 0.6; g.stroke(); };
  const line = (a, b, col, w) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = w * ((a[2] + b[2]) / 2); g.stroke(); };
  const ring = (x, y, z, r, n = 40) => Array.from({ length: n }, (_, i) => P(x + r * Math.cos((i / n) * 6.2832), y, z + r * Math.sin((i / n) * 6.2832)));
  // The outline round a set of points.
  const hull = (pts) => { const half = (list) => { const o = []; for (const p of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) <= (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0])) o.pop(); o.push(p); } return o.slice(0, -1); }, q = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); return [...half(q), ...half(q.reverse())]; };
  const glow = (x, y, z, r, col, a, flat = 1) => { const [px, py, s] = P(x, y, z); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.translate(px, py); g.scale(1, flat); const k = g.createRadialGradient(0, 0, 0, 0, 0, r * s); k.addColorStop(0, col); k.addColorStop(1, col + '00'); g.fillStyle = k; g.fillRect(-r * s, -r * s, 2 * r * s, 2 * r * s); g.restore(); };
  // A wall that gets darker towards the street.
  const wall = (pts, col, z) => { const ys = pts.map((p) => p[1]), k = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys)); k.addColorStop(0, hazy(col, z)); k.addColorStop(1, hazy(mix(col, '#2b1519', 0.5), z)); poly(pts, k); };
  const front = (x0, y0, x1, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
  const side = (x, z0, y0, z1, y1) => [P(x, y0, z0), P(x, y0, z1), P(x, y1, z1), P(x, y1, z0)];
  const top = (x0, z0, x1, z1, y) => [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)];
  const tones = { plum: ['#6d414a', '#d07c4c', '#38212b', '#9a5f56'], brick: ['#7d4a43', '#e08b50', '#432630', '#a96b58'], steel: ['#5f5160', '#cf8a62', '#302836', '#8b7076'], blue: ['#3d5f8c', '#c98f74', '#22344f', '#6f87a8'], pale: ['#a08278', '#f0ae74', '#5a444a', '#c9a48c'] };

  // A box with its roof, and with the one side wall that can be seen.
  function box(x0, z0, x1, z1, y0, y1, tone) {
    const [f, l, r, t] = tones[tone];
    if (x0 > 0) wall(side(x0, z0, y0, z1, y1), l, z0); else if (x1 < 0) wall(side(x1, z0, y0, z1, y1), r, z0);
    wall(front(x0, y0, x1, y1, z0), f, z0);
    if (y1 < EYE) poly(top(x0, z0, x1, z1, y1), hazy(t, z0));
  }
  const lamp = (z) => hazy(['#ffd98a', '#ffc46a', '#ffe7b0'][Math.floor(rnd() * 3)], z * 0.8);
  function windows(x0, z0, x1, z1, y0, y1, lit = 0.42) {
    const dark = hazy('#3a2029', z0);
    for (let y = y0 + 2; y < y1 - 2.4; y += 3.8) {
      for (let x = x0 + 1.6; x < x1 - 2; x += 3.2) poly(front(x, y, x + 1.7, y + 1.9, z0), rnd() < lit ? lamp(z0) : dark);
      const s = x0 > 0 ? x0 : x1 < 0 ? x1 : null;
      if (s !== null) for (let z = z0 + 2; z < z1 - 2; z += 3.6) poly(side(s, z, y, z + 1.7, y + 1.9), rnd() < lit * 0.8 ? lamp(z0) : hazy(x0 > 0 ? '#8d4a37' : '#24141c', z0));
    }
  }
  const drum = (x, z, r, y0, y1, tone) => {
    const [f, l, rr, t] = tones[tone], a = ring(x, y0, z, r), b = ring(x, y1, z, r);
    for (let i = 20; i < 40; i++) { const j = (i + 1) % 40, u = Math.cos(((i + 0.5) / 40) * 6.2832); poly([a[i], a[j], b[j], b[i]], hazy(u < 0 ? mix(f, l, -u) : mix(f, rr, u), z)); }
    poly(b, hazy(t, z));
  };
  function clutter(x0, z0, x1, z1, y) {
    const w = x1 - x0, d = z1 - z0;
    // The low wall round the roof.
    const [f, l, r] = tones.steel;
    for (const [q, c] of [[side(x0, z0, y, z1, y + 1), l], [side(x1, z0, y, z1, y + 1), r], [front(x0, y, x1, y + 1, z0), f]]) poly(q, hazy(c, z0));
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const x = x0 + w * (0.12 + (i / n) * 0.8), z = z0 + d * between(0.3, 0.55), k = rnd();
      if (k < 0.34) drum(x + 1.6, z + 1.6, 1.8, y, y + 3.4, 'pale');
      else if (k < 0.75) { box(x, z, x + w * 0.2, z + d * 0.25, y, y + between(1.5, 3), 'steel'); }
      else { const h = between(5, 11); line(P(x, y, z), P(x, y + h, z), hazy('#2b1519', z), 0.35); line(P(x - 1.5, y + h * 0.7, z), P(x + 1.5, y + h * 0.7, z), hazy('#2b1519', z), 0.25); glow(x, y + h, z, 2.4, '#ff6a4a', 0.8); }
    }
  }
  // The shield that every building turns towards the star.
  function shield(x0, z0, z1, y0, y1) {
    const x = x0 - 2.4;
    for (const z of [z0 + 1, z1 - 1]) line(P(x0, y1 - 3, z), P(x, y1 - 3, z), hazy('#2b1519', z0), 0.5);
    if (x > 0) { wall(side(x, z0, y0, z1, y1 + 3), '#f4a45c', z0); for (let z = z0; z < z1; z += 4) line(P(x, y0, z), P(x, y1 + 3, z), hazy('#b4603c', z0), 0.2); }
    wall(front(x, y0, x + 0.7, y1 + 3, z0), '#a3583f', z0);
    if (x < 0) wall(side(x + 0.7, z0, y1, z1, y1 + 3), '#5e3034', z0);
  }
  function tower(x0, z0, w, d, h, tone, opt = {}) {
    const x1 = x0 + w, z1 = z0 + d, step = !opt.plain && h > 26 && rnd() < 0.6, y1 = step ? h * 0.7 : h;
    if (x0 <= 0) shield(x0, z0, z1, y1 * 0.35, y1);
    box(x0, z0, x1, z1, 0, y1, tone); windows(x0, z0, x1, z1, 1, y1, opt.lit);
    for (let y = 9; y < y1 - 6; y += 11.4) poly(front(x0 - 0.3, y, x1 + 0.3, y + 0.6, z0 - 0.3), hazy(tones[tone][3], z0));
    if (step) { const a = x0 + w * 0.18, b = x1 - w * 0.18, c = z0 + d * 0.25; box(a, c, b, z1, y1, h, tone); windows(a, c, b, z1, y1, h, opt.lit); clutter(a, c, b, z1, h); } else clutter(x0, z0, x1, z1, h);
    if (x0 > 0) shield(x0, z0, z1, y1 * 0.35, y1);
  }
  function words(t, x, y, z, size, col, align = 'center', weight = 700) {
    const o = P(x, y, z), a = P(x + 1, y, z), b = P(x, y - 1, z);
    g.save(); g.transform((a[0] - o[0]) / 10, (a[1] - o[1]) / 10, (b[0] - o[0]) / 10, (b[1] - o[1]) / 10, o[0], o[1]);
    g.font = `${weight} ${size * 10}px Saira, sans-serif`; g.textAlign = align; g.fillStyle = col; g.fillText(t, 0, 0); g.restore();
  }
  function sign(t, x, y, z, w, col, size = 3.7) {
    poly(front(x - w / 2, y - 2.6, x + w / 2, y + 2.6, z), '#1d0e12');
    path(front(x - w / 2 + 0.5, y - 2.1, x + w / 2 - 0.5, y + 2.1, z)); g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    words(t, x, y - 1.25, z, size, col); glow(x, y, z, w * 0.75, col, 0.28);
  }

  // ---- the places
  function airlock() {
    const x0 = -88, x1 = -52, z = 112;
    shield(x0, z, z + 30, 8, 27); box(x0, z, x1, z + 30, 0, 27, 'brick');
    // A round door, big enough for a truck.
    const o = P(-70, 9.6, z), r = 9 * o[2], disc = (k, c, dx = 0) => { g.beginPath(); g.arc(o[0] + dx, o[1], r * k, 0, 7); g.fillStyle = c; g.fill(); };
    disc(1.12, '#33192a'); disc(1.04, '#ffd257'); g.save(); g.setLineDash([r * 0.16, r * 0.16]); g.lineWidth = r * 0.1; g.strokeStyle = '#33241a'; g.beginPath(); g.arc(o[0], o[1], r * 0.99, 0, 7); g.stroke(); g.restore();
    disc(0.93, '#5d5560'); disc(0.86, '#8f877a', -r * 0.03); disc(0.5, '#6b6458'); disc(0.42, '#a39a8c', -r * 0.03);
    g.strokeStyle = '#4c4450'; g.lineWidth = r * 0.07; for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; g.beginPath(); g.moveTo(o[0] + Math.cos(a) * r * 0.5, o[1] + Math.sin(a) * r * 0.5); g.lineTo(o[0] + Math.cos(a) * r * 0.85, o[1] + Math.sin(a) * r * 0.85); g.stroke(); }
    disc(0.14, '#403a32');
    for (const x of [-84.5, -55.5]) { poly(front(x - 1, 2, x + 1, 17, z), '#33192a'); for (let y = 3; y < 16; y += 3) poly(front(x - 0.6, y, x + 0.6, y + 1.6, z), '#ffd98a'); }
    clutter(x0, z + 8, x1, z + 30, 27); drum(-78, z + 14, 4, 27, 33, 'pale'); drum(-68, z + 16, 4, 27, 33, 'pale');
    poly(top(-82, z - 9, -58, z, 0.05), 'rgba(255,210,120,.28)'); glow(-70, 0, z - 4, 20, '#ffb84a', 0.4, 0.45);
  }
  function stores() {
    const x0 = -40, x1 = -6, z = 130, d = 24;
    shield(x0, z, z + d, 4, 13); box(x0, z, x1, z + d, 0, 13, 'plum');
    for (let i = 0; i < 4; i++) { // a saw-tooth roof with skylights
      const a = x0 + (i * 34) / 4, b = a + 34 / 4; poly([P(a, 13, z), P(b, 13, z), P(b, 18, z)], '#54303a'); poly([P(a, 13, z), P(b, 18, z), P(b, 18, z + d), P(a, 13, z + d)], '#c47a55');
      if (b < 0) poly([P(b, 13, z), P(b, 18, z), P(b, 18, z + d), P(b, 13, z + d)], '#ffd98a');
      for (let k = 1; k < 4; k++) line(P(a, 13, z + k * 6), P(b, 18, z + k * 6), '#9a5a46', 0.2);
    }
    poly(front(x0 + 3, 0, x1 - 3, 7, z), '#ffcf80'); for (let i = 0; i < 8; i++) { const x = x0 + 4.5 + i * 3.4; poly(front(x, 0.4, x + 2.2, 5.6, z), i % 3 ? '#2b1519' : '#3a86d6'); poly(front(x + 0.5, 3.8, x + 1.7, 5, z), i % 3 ? '#7a4a48' : '#1f1a22'); }
    for (let i = 0; i < 10; i++) { const a = x0 + 1 + i * 3.2; poly([P(a, 8.6, z), P(a + 3.2, 8.6, z), P(a + 3.2, 6.8, z - 5), P(a, 6.8, z - 5)], i % 2 ? '#e9dcc6' : '#e07b3c'); }
    glow(-23, 0, z - 6, 20, '#ffb050', 0.55, 0.45);
  }
  function crates() {
    for (const [x, z, y, t] of [[-46, 116, 0, 'blue'], [-46, 116, 3, 'brick'], [-38, 119, 0, 'pale'], [-46, 122, 0, 'blue']].sort((a, b) => b[1] - a[1] || a[2] - b[2])) { box(x, z, x + 6.4, z + 3, y, y + 3, t); for (let i = 1; i < 6; i++) line(P(x + i * 1.07, y + 0.3, z), P(x + i * 1.07, y + 2.7, z), 'rgba(29,14,18,.45)', 0.14); }
  }
  let debt = 0;
  const money = (n) => n.toLocaleString('en-GB');
  function dispatch() {
    const x0 = 16, x1 = 46, z = 134, d = 24;
    box(x0, z, x1, z + d, 0, 46, 'steel'); windows(x0, z, x1, z + d, 26, 40, 0.6);
    box(x0 - 3, z - 3, x1 + 3, z + d, 46, 54, 'blue'); poly(front(x0 - 2, 47.6, x1 + 2, 52, z - 3), '#bfe0ee'); poly(side(x0 - 3, z - 2, 47.6, z + d - 1, 52), '#ffd0a0'); for (let x = x0 - 2; x <= x1 + 2; x += 4.25) line(P(x, 47.6, z - 3), P(x, 52, z - 3), '#22344f', 0.35);
    shield(x0, z, z + d, 14, 42);
    clutter(x0, z, x1, z + d, 54); line(P(31, 54, z + 12), P(31, 74, z + 12), '#2b1519', 0.7); line(P(26, 66, z + 12), P(36, 66, z + 12), '#2b1519', 0.4); glow(31, 74, z + 12, 5, '#ff6a4a', 0.9);
    sign('Hartmann-Valois', 31, 42.2, z - 0.2, 29, '#7db8f0', 3.3);
    // The board of debts.
    const rows = [['7738', '388,120'], ['7739', '502,665'], ['7740', 'Closed'], ['7741', money(debt)], ['7742', '397,010'], ['7743', 'Closed']];
    poly(front(17.5, 12.6, 44.5, 37, z - 0.4), '#33192a'); poly(front(18.2, 13.2, 43.8, 36.4, z - 0.5), '#140a0d');
    words('Account', 19.6, 32.8, z - 0.5, 2.6, '#dcb99d', 'left'); words('Owed', 42.4, 32.8, z - 0.5, 2.6, '#dcb99d', 'right');
    rows.forEach(([a, b], i) => { const y = 29.2 - i * 3, me = a === '7741', c = me ? '#33241a' : b === 'Closed' ? '#ff7a5c' : '#ffd98a'; if (me) poly(front(18.6, y - 0.7, 43.4, y + 2.3, z - 0.5), '#ffd257'); words(a, 19.6, y, z - 0.5, 2.7, c, 'left'); words(b, 42.4, y, z - 0.5, 2.7, c, 'right'); });
    glow(31, 24, z, 22, '#ffb050', 0.22); poly(front(25, 0, 37, 8, z), '#ffd98a'); line(P(31, 0, z), P(31, 8, z), '#482c33', 0.5); glow(31, 0, z - 4, 16, '#8fc4ff', 0.4, 0.45);
  }
  function survey() {
    const x = 74, z = 118, r = 13;
    box(56, 104, 94, 134, 0, 9, 'pale'); windows(56, 104, 94, 134, 0.6, 9, 0.8); 
    // A glass dome with a piece of the planet under it.
    const c = P(x, 9, z), pts = []; for (let i = 0; i <= 30; i++) { const a = Math.PI * (i / 30), q = P(x + r * Math.cos(a), 9 + r * Math.sin(a), z); pts.push(q); }
    poly(ring(x, 9, z, r + 1), '#5a444a'); poly(ring(x, 9.2, z, r), '#7f6a86');
    for (const [a, b, h, k] of [[-5, 3, 8, '#5f4058'], [4, 5, 6, '#8a5a50'], [0, -2, 5, '#c9561f'], [6, -4, 4, '#f2a154'], [-7, -4, 3.6, '#c9b1f5']]) { poly([P(x + a - 3.2, 9.2, z + b), P(x + a + 3.2, 9.2, z + b), P(x + a + 0.5, 9.2 + h, z + b)], mix(k, '#2b1519', 0.35)); poly([P(x + a - 3.2, 9.2, z + b), P(x + a - 0.4, 9.2, z + b - 1), P(x + a + 0.5, 9.2 + h, z + b)], k); }
    const shell = hull([...pts, ...ring(x, 9.2, z, r)]); path(shell);
    const k = g.createLinearGradient(c[0] - r * c[2], 0, c[0] + r * c[2], 0); k.addColorStop(0, 'rgba(255,214,160,.62)'); k.addColorStop(0.35, 'rgba(190,200,235,.2)'); k.addColorStop(1, 'rgba(60,50,100,.5)'); g.fillStyle = k; g.fill();
    for (const a of [-0.75, -0.3, 0.3, 0.75]) { g.beginPath(); for (let i = 0; i <= 16; i++) { const t = (Math.PI * 0.5 * i) / 16, q = P(x + r * Math.cos(t) * a, 9.2 + r * Math.sin(t), z - r * Math.cos(t) * Math.sqrt(1 - a * a)); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.strokeStyle = 'rgba(233,220,198,.55)'; g.lineWidth = 2; g.stroke(); }
    path(shell); g.strokeStyle = '#e9dcc6'; g.lineWidth = 2.4; g.stroke(); glow(x, 14, z, 19, '#b79cff', 0.3);
    shield(56, 104, 134, 2, 8); glow(75, 0, 100, 16, '#b79cff', 0.45, 0.45);
  }
  // The air plant: the city sells its people the air.
  const AIR = [-6, 97, 11.5];
  function air() {
    const [x, z, r] = AIR; poly(ring(x, 0.05, z, r + 5), '#7a4a48'); poly(ring(x, 0.1, z, r + 4), '#94594f');
    drum(x, z, r, 0, 6, 'blue'); for (let i = 21; i < 40; i += 2) { const a = ((i + 0.1) / 40) * 6.2832, b = ((i + 0.9) / 40) * 6.2832, q = (t, y) => P(x + (r + 0.05) * Math.cos(t), y, z + (r + 0.05) * Math.sin(t)); poly([q(a, 1.2), q(b, 1.2), q(b, 4.2), q(a, 4.2)], '#8fdcf0'); }
    poly(ring(x, 6, z, r - 1.2), '#17212f'); glow(x, 6, z, 12, '#4ab8e0', 0.4, 0.5);
  }
  function fan(t) {
    const [x, z, r] = AIR, q = (a, k) => P(x + k * Math.cos(a), 6.1, z + k * Math.sin(a));
    for (let i = 0; i < 5; i++) { const a = t + i * 1.2566; poly([q(a, 2), q(a + 0.12, r - 1.8), q(a + 0.5, r - 1.8), q(a + 0.75, 2)], i % 2 ? '#5f86b4' : '#5179a8'); }
    poly(ring(x, 6.4, z, 2.6, 20), '#c9a48c'); poly(ring(x - 0.4, 6.6, z, 1.7, 20), '#f0ae74');
  }
  function stall(x, z, a, b, w = 7) {
    for (const p of [x, x + w]) line(P(p, 0, z), P(p, 3.6, z), '#2b1519', 0.3);
    poly(front(x + 0.4, 0, x + w - 0.4, 1.4, z), '#54303a'); glow(x + w / 2, 1, z - 1, 7, '#ffb050', 0.6, 0.6);
    for (let i = 0; i < 5; i++) { const p = x + (i * w) / 5, q = p + w / 5; poly([P(p, 3.4, z - 1), P(q, 3.4, z - 1), P(q, 5, z + 2), P(p, 5, z + 2)], i % 2 ? a : b); poly([P(p, 5, z + 2), P(q, 5, z + 2), P(q, 3.6, z + 5), P(p, 3.6, z + 5)], mix(i % 2 ? a : b, '#2b1519', 0.35)); }
  }
  // A hanging cable, with or without lamps.
  const cable = (a, b, sag, lamps, col = '#2b1519') => { const at = (t) => P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t); g.beginPath(); for (let i = 0; i <= 24; i++) { const q = at(i / 24); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); for (let i = 1; i < lamps; i++) { const q = at(i / lamps); g.fillStyle = 'rgba(255,190,90,.28)'; g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fill(); g.fillStyle = '#ffe0a0'; g.beginPath(); g.arc(q[0], q[1], 2.2, 0, 7); g.fill(); } };
  function bridge(x0, x1, y, z, tone) { box(x0, z, x1, z + 5, y, y + 4.5, tone); for (let x = x0 + 1; x < x1 - 1.4; x += 3) poly(front(x, y + 1.3, x + 2, y + 3.4, z), rnd() < 0.7 ? '#ffd98a' : '#3a2029'); }
  function billboard() { const x0 = -62, z = 160; for (const x of [-56, -30]) line(P(x, 34, z), P(x, 44, z), '#2b1519', 0.8); poly(front(x0, 42, -24, 57, z), '#22344f'); poly(front(x0 + 0.8, 42.8, -24.8, 56.2, z), '#3a86d6'); const o = P(-28.6, 46.4, z); g.fillStyle = '#7db8f0'; g.beginPath(); g.arc(o[0], o[1], 2.6 * o[2], 0, 7); g.fill(); words('Breathe easy.', x0 + 2.4, 50.4, z, 4.2, '#e9e9e9', 'left'); words('Pay monthly.', x0 + 2.4, 45, z, 3.4, '#cfe4f2', 'left', 500); glow(-43, 49, z, 24, '#4a9cf0', 0.3); }

  // A tall neon sign, one letter above the other.
  function neon(t, x, y, z, col) { const n = t.length; poly(front(x - 2, y - n * 3.6 - 0.6, x + 2, y + 0.6, z), '#1d0e12'); [...t].forEach((c, i) => words(c, x, y - 3 - i * 3.6, z, 4, col)); glow(x, y - n * 1.8, z, n * 3.4, col, 0.4); }

  // ---- the whole picture
  const TRACK = [24, 160];
  const buildings = [];
  {
    const names = ['plum', 'brick', 'steel', 'plum', 'pale'], add = (x, z, w, d, h, tone, o) => buildings.push({ x, z, w, d, h, tone, o });
    // The walls of the square, then the rest of the city row by row.
    add(-128, 84, 30, 30, 34, 'plum'); add(-130, 118, 34, 26, 52, 'steel'); add(104, 92, 32, 26, 42, 'plum'); add(100, 122, 34, 26, 30, 'brick'); add(-170, 100, 34, 30, 44, 'brick'); add(144, 100, 34, 34, 50, 'steel');
    add(-62, 162, 38, 18, 34, 'brick', { plain: 1 }); add(-16, 168, 26, 18, 27, 'steel'); add(52, 160, 24, 22, 38, 'brick'); add(82, 164, 30, 22, 50, 'plum'); add(-104, 160, 36, 22, 42, 'plum'); add(120, 160, 40, 22, 34, 'steel'); add(-150, 160, 38, 22, 56, 'brick');
    for (const [z, a, b] of [[202, 26, 58], [246, 30, 66], [300, 36, 80], [370, 40, 104]]) for (let x = -z * 1.05; x < z * 1.05;) { const w = between(20, 38); if (Math.abs(x + w / 2 - 8) > 13 || z > 240) add(x, z + between(-5, 5), w, 24, between(a, b), names[Math.floor(rnd() * 5)], { lit: 0.5 }); x += w + between(5, 12); }
  }
  function ground() {
    const sky = g.createLinearGradient(0, -20, 0, 130); sky.addColorStop(0, '#5a2a44'); sky.addColorStop(0.6, '#b04a3c'); sky.addColorStop(1, '#f2a058'); g.fillStyle = sky; g.fillRect(-HALF, 0, HALF * 2, 200);
    g.fillStyle = '#ffb46a'; g.globalAlpha = 0.4; g.beginPath(); g.arc(-500, 78, 112, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = '#ffd08a'; g.beginPath(); g.arc(-500, 78, 78, 0, 7); g.fill();
    g.fillStyle = '#a34d3e'; g.beginPath(); g.moveTo(-HALF, 100); [[-1000, 78], [-760, 92], [-560, 70], [-330, 90], [-120, 72], [90, 90], [330, 66], [600, 88], [860, 70], [HALF, 86]].forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(HALF, 240); g.lineTo(-HALF, 240); g.fill();
    const k = g.createLinearGradient(0, 100, 0, H); k.addColorStop(0, '#c0634a'); k.addColorStop(0.4, '#9a5448'); k.addColorStop(1, '#84483f'); g.fillStyle = k; g.fillRect(-HALF, 118, HALF * 2, H);
    // Paving
    for (let z = 60; z < 160; z += 6) line(P(-190, 0, z), P(190, 0, z), 'rgba(60,28,34,.28)', 0.16); for (let x = -190; x <= 190; x += 6) line(P(x, 0, 56), P(x, 0, 160), 'rgba(60,28,34,.28)', 0.16);
    poly(ring(AIR[0], 0, AIR[1], 33, 60), '#a8624f'); poly(ring(AIR[0], 0, AIR[1], 31.6, 60), '#8d5047'); poly(ring(AIR[0], 0, AIR[1], 24, 60), '#a05c4d'); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; line(P(AIR[0] + 16 * Math.cos(a), 0, AIR[1] + 16 * Math.sin(a)), P(AIR[0] + 24 * Math.cos(a), 0, AIR[1] + 24 * Math.sin(a)), '#7a443f', 0.25); }
    // A road with its markings, from the airlock to the right.
    poly(top(-190, 60, 190, 70, 0), '#5e363c'); for (let x = -188; x < 190; x += 8) poly(top(x, 64.7, x + 4, 65.3, 0), '#d9a066');
    // Shadows, as one shape.
    g.beginPath(); const cast = (x, z, w, d, h) => { const a = h * 0.85, b = h * 0.24, q = [[x, z + d], [x, z], [x + w, z], [x + w + a, z + b], [x + w + a, z + d + b], [x + a, z + d + b]]; q.map(([p, r]) => P(p, 0, r)).forEach((v, i) => (i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1]))); g.closePath(); };
    for (const b of buildings) if (b.z < 200) cast(b.x, b.z, b.w, b.d, b.h); cast(-88, 112, 36, 30, 27); cast(-40, 130, 34, 24, 16); cast(16, 134, 30, 24, 54); cast(56, 104, 38, 30, 16); cast(-15, 88, 18, 18, 7); g.fillStyle = 'rgba(38,14,32,.5)'; g.fill('nonzero');
  }
  // Air between the rows, so that the distance shows.
  const haze = (z, a) => { const y = P(0, 0, z)[1], k = g.createLinearGradient(0, y - 330, 0, y + 20); k.addColorStop(0, 'rgba(226,120,74,0)'); k.addColorStop(0.75, `rgba(226,120,74,${a})`); k.addColorStop(1, 'rgba(226,120,74,0)'); g.fillStyle = k; g.fillRect(-HALF, y - 330, HALF * 2, 350); };
  const track = () => { for (let x = -150; x < 150; x += 30) if (x !== 30) box(x - 1, TRACK[1] - 5, x + 1, TRACK[1] - 3, 0, TRACK[0] - 1, 'steel'); box(-260, TRACK[1] - 6, 260, TRACK[1] - 2, TRACK[0] - 1.4, TRACK[0], 'steel'); };
  function tram(t) { const x = -190 + ((t * 13) % 460); for (let i = 0; i < 3; i++) { const a = x - i * 14.5; box(a, TRACK[1] - 6, a + 13.6, TRACK[1] - 2, TRACK[0] + 0.3, TRACK[0] + 5, 'blue'); for (let k = 0; k < 5; k++) poly(front(a + 0.8 + k * 2.5, TRACK[0] + 2.2, a + 2.7 + k * 2.5, TRACK[0] + 4.2, TRACK[1] - 6), '#ffe0a0'); } }
  const order = (a, b) => b.z - a.z || Math.abs(b.x) - Math.abs(a.x);
  function back(ctx) {
    g = ctx; seed = 11; ground(); let band = 400;
    for (const b of buildings.filter((q) => q.z >= 158).sort(order)) { for (const [z, a] of [[335, 0.5], [275, 0.42], [226, 0.36], [190, 0.3]]) if (b.z < z && band >= z) { haze(z, a); band = b.z; } tower(b.x, b.z, b.w, b.d, b.h, b.tone, b.o); }
    neon('BEDS', -80, 38, 159.8, '#ff8fb0'); neon('LOANS', 99, 45, 163.8, '#5fe0d0'); billboard(); haze(160, 0.16); track();
  }
  function near(ctx) {
    g = ctx; seed = 23;
    const parts = [[134, 31, dispatch], [130, -23, stores], [116, -42, crates], [112, -70, airlock], [104, 75, survey], [97, -6, air], ...buildings.filter((b) => b.z < 158).map((b) => [b.z, b.x + b.w / 2, () => tower(b.x, b.z, b.w, b.d, b.h, b.tone, b.o)]),
      [150, 0, () => bridge(-52, -40, 9, 140, 'steel')],
      ...[[20, 112, '#3a86d6', '#e9dcc6'], [30, 112, '#e07b3c', '#e9dcc6'], [22, 101, '#c9561f', '#f0c08a'], [33, 99, '#3a86d6', '#bfe0ee'], [24, 90, '#7a5a8a', '#e9dcc6'], [-40, 104, '#e07b3c', '#e9dcc6'], [-43, 94, '#3a86d6', '#e9dcc6'], [-36, 84, '#c9561f', '#f0c08a'], [36, 86, '#e07b3c', '#e9dcc6']].map(([x, z, a, b]) => [z, x, () => stall(x, z, a, b)])];
    parts.sort((a, b) => b[0] - a[0] || Math.abs(b[1]) - Math.abs(a[1])).forEach((q) => q[2]());
    for (const [x, z] of [[-24, 78], [12, 78], [46, 78], [-58, 78], [50, 98], [-28, 112], [10, 116]]) { line(P(x, 0, z), P(x, 9, z), '#2b1519', 0.4); glow(x, 9, z, 5, '#ffd98a', 0.9); glow(x, 0, z, 9, '#ffb050', 0.35, 0.45); }
    cable([-24, 9, 78], [-6, 14, 97], 2, 9); cable([12, 9, 78], [-6, 14, 97], 2, 9); cable([-28, 9, 112], [-6, 14, 97], 2, 8); cable([10, 9, 116], [-6, 14, 97], 2, 8); cable([12, 9, 78], [46, 9, 78], 2, 12); cable([-24, 9, 78], [-58, 9, 78], 2, 12); cable([50, 9, 98], [10, 9, 116], 2, 14); line(P(-6, 6, 97), P(-6, 14, 97), '#2b1519', 0.5);
    cable([-52, 27, 114], [16, 40, 134], 7, 0); cable([-98, 34, 100], [-86, 29, 116], 2, 0); cable([46, 44, 136], [104, 40, 100], 9, 0); cable([46, 38, 136], [104, 36, 96], 9, 0);
    neon('AIR', -103, 31, 83.8, '#5fe0d0'); neon('SUITS', 109, 38, 91.8, '#ff8fb0');
    // Rays from the star.
    g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, w, a] of [[-560, 150, 0.13], [-330, 90, 0.1], [-120, 190, 0.09]]) { const k = g.createLinearGradient(x, 60, x + 700, 760); k.addColorStop(0, `rgba(255,170,90,${a})`); k.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = k; g.beginPath(); g.moveTo(x, 40); g.lineTo(x + w * 0.5, 40); g.lineTo(x + 820 + w, H); g.lineTo(x + 620, H); g.fill(); } g.restore();
    const k = g.createLinearGradient(0, 640, 0, H); k.addColorStop(0, 'rgba(29,14,18,0)'); k.addColorStop(1, 'rgba(29,14,18,.55)'); g.fillStyle = k; g.fillRect(-HALF, 640, HALF * 2, 260);
  }
  function steam(t) { for (const [x, y, z, o] of [[-78, 33, 126, 0], [-68, 33, 128, 3], [66, 38, 170, 5]]) for (let i = 0; i < 5; i++) { const u = ((t * 0.16 + i / 5 + o) % 1 + 1) % 1, [px, py, s] = P(x + u * 7, y + u * 15, z); g.globalAlpha = 0.42 * Math.sin(u * Math.PI); const r = (2 + u * 6) * s, k = g.createRadialGradient(px, py, 0, px, py, r); k.addColorStop(0, '#f0c8a8'); k.addColorStop(1, '#f0c8a800'); g.fillStyle = k; g.fillRect(px - r, py - r, r * 2, r * 2); } g.globalAlpha = 1; }

  // Two still layers, with the moving parts between and on top of them.
  let still = [], canvas, scale = 1;
  function paint(t) {
    const ctx = canvas.getContext('2d'), w = canvas.width; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(still[0], 0, 0);
    const place = () => ctx.setTransform(scale, 0, 0, scale, w / 2, 0); g = ctx; place(); tram(t); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(still[1], 0, 0); place(); fan(t * 0.7); line(P(-6, 6.6, 97), P(-6, 14, 97), '#2b1519', 0.5); steam(t);
  }
  function draw(target, width, height, owed) {
    const dpr = Math.min(2, devicePixelRatio || 1); canvas = target; debt = owed; scale = (height * dpr) / H; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    still = [back, near].map((f) => { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, c.width / 2, 0); x.lineJoin = 'round'; f(x); return c; });
    paint(0);
  }
  // Where the markers point: metres in the city, and how far up the label sits.
  const spots = { dietz: [-70, 9.6, 112], penrose: [-23, 4, 130], brandt: [31, 50, 131], roux: [74, 17, 110] };
  return { draw, paint, H, at: (p) => P(...spots[p]) };
})();
