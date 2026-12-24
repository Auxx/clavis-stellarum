// The new sprites of 0.3.0, in the art set's units and style (prototypes/art-set): flat shapes,
// no outlines, light from the upper left. Units point right. One tile is about 24 units.
// Set `c` to the context before drawing.
let c;
const TAU = Math.PI * 2, SH = 'rgba(60,32,10,.28)';
const BLUE = ['#7db8f0', '#3a86d6', '#245c9c'], RED = ['#ff9c86', '#e2513f', '#a02f27'];
const DK = '#403a32', ST = '#7d7568', LT = '#e9e4d8', MD = '#6b6458', PALE = '#d8d1c3', TRK = '#3b3731';
// Wildlife: plum shells, with the crystals of the substrate fields growing on them.
const SHELL = ['#8d6a80', '#5f4058', '#3b2638'], CRYSTAL = ['#f79a4a', '#c9561f'];
const R = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const D = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); };
const E = (x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
const poly = (f, ...q) => { c.fillStyle = f; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fill(); };
const at = (x, y, a, f) => { c.save(); c.translate(x, y); c.rotate(a); f(); c.restore(); };
const line = (f, w, ...q) => { c.strokeStyle = f; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); };
const smooth = (f, q) => { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; c.fillStyle = f; c.beginPath(); c.moveTo(...m(q.at(-1), q[0])); q.forEach((p, i) => c.quadraticCurveTo(...p, ...m(p, q[(i + 1) % q.length]))); c.closePath(); c.fill(); };
const crystal = (x, y, s) => { poly(CRYSTAL[1], [x - s, y], [x, y + s * 1.1], [x + s, y], [x, y - s * 1.5]); poly(CRYSTAL[0], [x - s, y], [x, y + s * 0.3], [x + s * 0.2, y - s * 0.2], [x, y - s * 1.5]); };

// A small hunter: six quick legs, two jaws, and one crystal that has begun to grow.
function nipper(x, y, a, d = 0) {
  const legs = (f, w) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const k = Math.sin(d * 0.9 + i * 2.1 + (s > 0 ? 1.6 : 0)) * 1.4, bx = 2 - i * 2.6; line(f, w, [bx, s * 1.6], [bx + 0.6 - i * 0.5 + k * 0.5, s * 4], [bx - 0.4 - i * 0.8 + k, s * 6]); } };
  at(x + 1.2, y + 1.7, a, () => { legs(SH, 0.9); E(-0.6, 0, 6, 3.2, SH); });
  at(x, y, a, () => {
    legs(SHELL[2], 1.1);
    line('#e8d3b0', 1, [4.4, -1.4], [7, -2.2], [8, -0.7]); line('#e8d3b0', 1, [4.4, 1.4], [7, 2.2], [8, 0.7]);
    E(-4, 0, 3.6, 2.7, SHELL[2]); E(-0.6, 0, 3.4, 3.2, SHELL[1]); E(3.4, 0, 2.5, 2.3, SHELL[1]);
    D(4.4, -1, 0.6, CRYSTAL[0]); D(4.4, 1, 0.6, CRYSTAL[0]);
  });
  at(x - 0.5, y - 0.6, a, () => { E(-0.6, 0, 2, 1.7, SHELL[0]); E(-4, 0, 1.7, 1.2, SHELL[1]); });
  at(x, y, a, () => crystal(-3.6, 0, 1));
}

// A large grazer. Calm, it is a boulder with crust on its back; angry, it stands up.
const SLAB = [[17, -4], [14, -11], [4, -14], [-8, -13], [-17, -8], [-19, 2], [-15, 11], [-4, 14], [8, 13], [15, 9], [18, 3]];
function slab(x, y, a, up = 0, d = 0) {
  const rim = (k) => SLAB.map(([p, q]) => [p * k, q * k]);
  at(x + 2 + up * 2, y + 2.6 + up * 3, a, () => { smooth(SH, rim(1.04)); if (up > 0.2) E(20 * up, 0, 5, 5, SH); });
  if (up > 0.05) at(x, y, a, () => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const k = Math.sin(d * 0.35 + i * 2 + (s > 0 ? 1.5 : 0)) * 2, bx = 10 - i * 10; line(SHELL[2], 5, [bx, s * 9], [bx + k, s * (11 + 7 * up)]); D(bx + k, s * (12 + 7 * up), 2.8, SHELL[2]); }
    const h = 12 + 9 * up; E(h, 0, 6.5, 5.6, SHELL[2]); E(h, -0.4, 5.6, 4.6, SHELL[1]);
    line('#e8d3b0', 2, [h + 4, -3], [h + 9, -4], [h + 11, -1.4]); line('#e8d3b0', 2, [h + 4, 3], [h + 9, 4], [h + 11, 1.4]);
    D(h + 2.6, -2.2, 1.1, '#ffd257'); D(h + 2.6, 2.2, 1.1, '#ffd257');
  });
  at(x + 0.8, y + 1.1, a, () => smooth(SHELL[2], rim(1)));
  at(x, y, a, () => smooth(SHELL[1], rim(0.97)));
  at(x - 1, y - 1.2, a, () => {
    smooth(SHELL[0], rim(0.76));
    for (const [p, q] of [[[-13, -6], [12, -7]], [[-15, 1], [14, 1]], [[-12, 7], [11, 7]]]) line(up > 0.3 ? CRYSTAL[1] : SHELL[1], 0.9 + up, p, [0, p[1] * 1.25], q);
    smooth('#a8683c', [[6, -6], [0, -8.5], [-8, -6], [-10, 1], [-5, 6.5], [3, 6], [8, 1]]);
  });
  for (const [p, q, s] of [[-5, -2.5, 2.6], [1, 2.4, 2.2], [3, -3.6, 1.9], [-4, 3.6, 1.7]]) { const k = Math.cos(a), n = Math.sin(a); crystal(x - 1.4 + p * k - q * n, y - 1.8 + p * n + q * k, s); }
}

function nest(x, y) {
  smooth('rgba(166,112,52,.5)', [[x - 15, y - 3], [x - 6, y - 11], [x + 7, y - 10], [x + 15, y - 1], [x + 9, y + 9], [x - 4, y + 11], [x - 13, y + 6]]);
  smooth('#c08a50', [[x - 11, y - 3], [x - 4, y - 8], [x + 6, y - 7], [x + 11, y], [x + 6, y + 6], [x - 4, y + 8], [x - 10, y + 4]]);
  E(x + 0.4, y + 0.3, 6.4, 4.8, '#6b4226'); E(x + 1, y + 0.9, 4.8, 3.4, '#2b1a14');
  crystal(x - 9, y + 3, 1.7); crystal(x + 8, y - 4, 1.4); crystal(x + 5, y + 7, 1.2);
}

const wheel = (x, y, w, h, d) => { R(x, y, w, h, 1.3, TRK); for (let i = ((-d % 2.4) + 2.4) % 2.4; i < w - 0.8; i += 2.4) R(x + i, y + 0.6, 0.8, h - 1.2, 0.3, '#a39b8c'); };
function scout(x, y, a, g = a, T = BLUE, d = 0) {
  at(x + 1.8, y + 2.3, a, () => R(-9, -6.8, 18, 13.6, 3, SH));
  at(x, y, a, () => {
    for (const [p, q] of [[-9, -7.4], [-9, 4.2], [3.6, -7], [3.6, 3.8]]) wheel(p, q, 5.6, 3.2, d);
    R(-6.4, -5, 11, 10, 1.4, ST);
    R(-8.6, -3.9, 17.4, 7.8, [2, 3.6, 3.6, 2], T[2]); R(-8.6, -3.9, 17.4, 7.2, [2, 3.6, 3.6, 2], T[1]);
    R(3.6, -2.7, 2.4, 5.4, 0.9, '#d6eef8'); R(-8, -2.8, 3, 5.6, 0.8, DK);
    D(8, -2.4, 0.8, '#ffdf87'); D(8, 2.4, 0.8, '#ffdf87');
    line(DK, 0.5, [-6.6, -3], [-11.5, -4.4]);
  });
  at(x + 0.8, y + 1, g, () => R(-2, -0.9, 10, 1.8, 0.8, SH));
  at(x, y, g, () => { R(0, -0.9, 8.6, 1.8, 0.7, ST); R(6.8, -1.2, 2, 2.4, 0.6, '#5a5348'); D(-0.8, 0, 3, T[2]); });
  at(x - 0.4, y - 0.4, g, () => { D(-0.8, 0, 2.2, T[0]); });
}

// The repair bot has no crew space and no gun: tracks, a tool box, a lamp and one long arm.
function repairBot(x, y, a, on = 0, T = BLUE, d = 0) {
  const arm = [[2, 1.4], [6.4, -2.4 + Math.sin(d) * on], [11, 0.4 + Math.sin(d * 1.3) * on]];
  at(x + 1.6, y + 2.1, a, () => { R(-7, -6, 13, 12, 2, SH); line(SH, 1.8, ...arm); });
  at(x, y, a, () => {
    wheel(-7.4, -6.4, 13.4, 3.4, d); wheel(-7.4, 3, 13.4, 3.4, d);
    R(-6.4, -4, 11.4, 8, 2, T[2]); R(-6.4, -4, 11.4, 7.4, 2, T[1]);
    R(-5.6, -3, 4.4, 6, 0.8, '#f0b93a'); for (const q of [-2, 0, 2]) R(-5, q - 0.4, 3.2, 0.8, 0.3, DK);
    D(1.6, 0, 2.6, PALE); D(1.6, 0, 1.4, DK);
    line(DK, 2.6, ...arm); line('#f0b93a', 1.6, ...arm); D(6.4, arm[1][1], 1.3, DK);
    const [p, q] = arm[2]; line(LT, 1, [p, q - 0.4], [p + 1.8, q - 1.7], [p + 3, q - 0.9]); line(LT, 1, [p, q + 0.4], [p + 1.8, q + 1.7], [p + 3, q + 0.9]);
    if (on) { D(p + 3.2, q, 1.8 + Math.sin(d * 7) * 0.8, 'rgba(255,246,216,.9)'); for (let i = 0; i < 4; i++) { const k = d * 5 + i * 1.7; D(p + 3.2 + Math.cos(k) * 3.4, q + Math.sin(k) * 3.4, 0.5, '#ffd257'); } }
  });
}

function soldier(x, y, a, d = 0, T = BLUE, rocket = false) {
  at(x + 1.2, y + 1.8, a, () => E(0, 0, 3, 4.4, SH));
  at(x, y, a, () => {
    const s = d ? Math.sin(d * 0.9) * 2.4 : 0;
    R(-1.4 + s, -2.6, 3.4, 2, 0.9, DK); R(-1.4 - s, 0.6, 3.4, 2, 0.9, DK); R(-3.6, -2, 2.6, 4, 1, MD);
    R(-1.9, -4, 3.8, 8, 1.9, T[2]); R(-1.6, -4, 3, 8, 1.5, T[1]);
    if (rocket) { R(-6, 1.2, 13.5, 3.2, 1.2, '#5f6b4a'); poly('#f0b93a', [7.6, 1.2], [10, 2.8], [7.6, 4.4]); } else R(0.4, 1.2, 7.4, 1.2, 0.5, TRK);
    R(0.6, -2.6, 2.6, 1.5, 0.7, '#e8b98d'); D(0, 0, 2.3, T[2]); D(0.2, -0.2, 1.9, T[0]);
  });
}
const SLOTS = [[7, 0], [-1, -7], [-1, 7], [-9, 0]];
function squad(x, y, a, d = 0, T = BLUE, rocket = false, n = 4) {
  for (const [i, [p, q]] of SLOTS.slice(0, n).entries()) soldier(x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), a, d && d + i * 1.3, T, rocket);
}

// Walls join their neighbours, as in the art set. Bits: 1 up, 2 right, 4 down, 8 left.
function wall(x, y, n, T = BLUE) {
  const through = (n & 5) === 5 || (n & 10) === 10;
  const arms = (q, w, f) => { if (n & 1) R(x - w, y - 12 + q, w * 2, 12 + w, 0, f); if (n & 4) R(x - w, y - w + q, w * 2, 12 + w, 0, f); if (n & 8) R(x - 12, y - w + q, 12 + w, w * 2, 0, f); if (n & 2) R(x - w, y - w + q, 12 + w, w * 2, 0, f); };
  c.save(); c.translate(3, 7); arms(0, 5, SH); c.restore();
  arms(6, 5.4, ST); if (!through) R(x - 8, y - 2, 16, 16, 2.5, ST);
  arms(0, 5.4, '#d3ccbe'); arms(-1, 1.3, '#f4f0e6');
  if (!through) { R(x - 8, y - 8, 16, 16, 2.5, LT); R(x - 4, y - 4, 8, 8, 1.5, T[1]); R(x - 4, y - 4, 8, 2.4, 1.5, T[0]); }
}

// Shelter. The star never moves, so the shade is always on the lower right.
const SHADE = 'rgba(38,22,30,.42)';
function overhang(x, y) {
  const top = [[-46, -10], [-34, -28], [-8, -32], [20, -27], [42, -17], [46, 2], [30, 13], [4, 15], [-22, 12], [-42, 6]];
  const mv = (dx, dy) => top.map(([p, q]) => [x + p + dx, y + q + dy]);
  smooth(SHADE, mv(24, 27)); smooth('rgba(38,22,30,.2)', mv(18, 20));
  smooth('#6d6056', mv(0, 6)); smooth('#94877a', mv(0, 0));
  smooth('#a89b8d', top.map(([p, q]) => [x + p * 0.78 - 4, y + q * 0.72 - 4]));
  line('rgba(80,68,58,.5)', 1, [x - 26, y - 12], [x - 10, y - 9], [x + 2, y - 15]); line('rgba(80,68,58,.5)', 1, [x + 8, y - 2], [x + 20, y - 6], [x + 31, y - 4]);
}
function wreck(x, y) {
  at(x, y, -0.16, () => {
    smooth('rgba(66,42,24,.2)', [[-70, 4], [-30, -30], [40, -30], [66, 6], [40, 40], [-30, 42]]);
    R(-46, 2, 100, 36, 14, SHADE);
    R(-50, -20, 98, 36, [16, 5, 5, 16], '#5d564b'); R(-50, -20, 98, 30, [16, 5, 5, 16], '#a39b8c'); R(-44, -17, 88, 7, 3, '#cfc8ba');
    poly('#3b2f28', [-2, -20], [10, -20], [14, -8], [7, 0], [11, 16], [-4, 16], [0, 2], [-6, -8]);
    for (const p of [-1, 4, 9]) R(p, -18, 1.4, 32, 0, '#7d7568');
    for (const p of [-34, -22, 22, 34]) R(p, -20, 1, 35, 0, 'rgba(64,58,50,.5)');
    R(18, -8, 24, 9, 0, BLUE[2]); R(18, -8, 24, 3, 0, BLUE[1]); E(-42, -3, 4.4, 8, '#33291f');
    poly('#6b6458', [44, -20], [62, -32], [64, -25], [48, -8]); poly('#6b6458', [44, 14], [58, 24], [54, 30], [42, 18]);
  });
  for (const [p, q, s] of [[-66, 22, 3], [60, 30, 4], [72, -4, 2.4], [-56, -28, 2]]) { R(x + p + 1.5, y + q + 2, s * 2, s * 1.4, 0.6, SH); R(x + p, y + q, s * 2, s * 1.4, 0.6, '#8f877a'); }
}

function surveyRig(x, y, hurt = 0, t = 0) {
  R(x - 20, y - 16, 48, 40, 5, SH); R(x - 24, y - 20, 48, 40, 5, '#b9b1a3'); R(x - 22, y - 18, 44, 36, 4, '#cac2b5');
  for (const [p, q] of [[-18, -14], [18, -14], [-18, 14], [18, 14]]) { line(ST, 3, [x + p, y + q], [x + p * 0.3, y + q * 0.3]); D(x + p, y + q, 3.2, MD); }
  D(x + 2, y + 3, 11, SH); D(x, y + 1.4, 10.6, ST); D(x, y, 10.6, LT); D(x, y, 7, BLUE[1]); D(x - 0.6, y - 0.6, 5.6, BLUE[0]);
  at(x, y, hurt ? 0.4 : t, () => { for (let i = 0; i < 3; i++) at(0, 0, i * TAU / 3, () => R(-1, -4.8, 2, 4.8, 0.8, DK)); }); D(x, y, 1.6, '#f0b93a');
  if (hurt) { for (const [p, q, a] of [[-9, -5, 0.6], [6, 7, 2], [11, -8, 1.2]]) at(x + p, y + q, a, () => poly('#3b2f28', [-4, 0], [-1, -2], [3, -1], [4, 1.4], [-1, 2])); for (let i = 0; i < 4; i++) { const k = (t * 0.05 + i / 4) % 1; D(x + 6 + k * 12, y + 4 - k * 24, 2 + k * 5, `rgba(84,72,62,${0.5 * (1 - k)})`); } }
}
function rover(x, y, a) {
  at(x + 2, y + 2.8, a, () => R(-14, -8.6, 28, 17.2, 3, SH));
  at(x, y, a, () => {
    for (const p of [-13, -3.4, 6.4]) for (const q of [-9.4, 6]) R(p, q, 7, 3.4, 1.3, TRK);
    R(-13, -6.6, 26, 13.2, 3, '#cfc8ba'); R(-12, -5.4, 13, 10.8, 1.6, PALE); R(-12, -1.4, 13, 2.8, 0, BLUE[1]);
    R(6.6, -5, 3.4, 10, 1.2, '#8fb3c4'); R(2, -11.6, 6, 5, 1, '#b9b1a3'); R(2, 6.6, 6, 5, 1, '#b9b1a3'); D(-9, 3, 1.4, DK);
  });
}
function beacon(x, y, t = 0) {
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; line(SH, 1.6, [x + 1.4, y + 2], [x + 1.4 + Math.cos(a) * 9, y + 2 + Math.sin(a) * 9]); line(ST, 1.6, [x, y], [x + Math.cos(a) * 9, y + Math.sin(a) * 9]); }
  D(x, y, 4, LT); D(x, y, 2.4, BLUE[1]); const k = (t / 60) % 1; c.strokeStyle = `rgba(125,184,240,${1 - k})`; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 4 + k * 13, 0, TAU); c.stroke();
}
// Friend or foe without colour (D-9.8). A calm slab has no chevrons.
function chevrons(x, y) { for (const q of [0, 4]) { line('#33241a', 3, [x - 5, y + q - 3], [x, y + q], [x + 5, y + q - 3]); line('#ff6a4d', 1.7, [x - 5, y + q - 3], [x, y + q], [x + 5, y + q - 3]); } }
function health(x, y, k, w = 20) { R(x - w / 2 - 0.7, y - 0.7, w + 1.4, 3.2, 1.5, '#3a2c20'); R(x - w / 2, y, Math.max(0.8, w * k), 1.8, 0.8, k > 0.5 ? '#7bd96b' : k > 0.25 ? '#f0b93a' : '#ff6a4d'); }
