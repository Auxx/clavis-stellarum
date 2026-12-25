// The three buildings of build mode in the view of the city, finished and under construction.
{
  const { frontOf, sideOf, topOf, project, mix, CITY_INK, ON_SQUARE, farToNear } = City;
  const SITES = {
    clinic: { x: 0.5, z: 130, w: 12, d: 15, h: 23, marker: [6.5, 13, 130] },
    workshop: { x: 49.5, z: 140, w: 16, d: 12, h: 18, marker: [57, 4, 140] },
    market: { x: 19, z: 88, w: 28, d: 20, h: 7, marker: [33, 9, 92] },
  };
  /** 'building' or 'done', for each building that isn't an empty site. */
  const state = {};

  const ground = (b, { x, z, w, d }) => {
    b.fill(topOf(x - 1.5, z - 2.5, x + w + 1.5, z + d, 0), '#7a4a48');
    b.fill(topOf(x - 1, z - 2, x + w + 1, z + d, 0), '#94594f');
  };
  function clinic(b, s) {
    const { x, z, w, d, h } = s, end = x + w, cool = '#8fe8e0';
    b.box({ x, z, w, d, to: h }, 'pale');
    for (let y = 5.6; y < h - 6; y += 3.7) {
      b.fill(frontOf(x + 1, y, end - 1, y + 2, z), b.chance() < 0.75 ? '#c8f3ee' : '#4a3a48');
      for (let at = x + 3; at < end - 1; at += 2.5) b.line([at, y, z], [at, y + 2, z], '#7a666c', 0.2);
      b.fill(sideOf(x, z + 1, y, z + d - 1, y + 2), '#ffe2b8');
    }
    b.fill(frontOf(x + 3.5, 0, end - 3.5, 4, z), '#dffaf5');
    b.line([x + w / 2, 0, z], [x + w / 2, 4, z], '#4f6f74', 0.3);
    // The sign: a heartbeat over the name.
    b.fill(frontOf(x + 0.4, h - 5.6, end - 0.4, h - 0.4, z - 0.2), CITY_INK.darkest);
    const beat = [[1, 0], [3.4, 0], [4.3, 1.3], [5.5, -0.9], [6.5, 0.7], [7.2, 0], [11, 0]];
    beat.slice(1).forEach(([a, y], i) => b.line([x + beat[i][0], h - 1.7 + beat[i][1] * 0.7, z - 0.3], [x + a, h - 1.7 + y * 0.7, z - 0.3], cool, 0.3));
    b.words('CLINIC', [x + w / 2, h - 5, z - 0.3], 2.5, cool);
    b.glow([x + w / 2, h - 3, z], 11, cool, 0.35);
    b.glow([x + w / 2, 0, z - 3], 11, cool, 0.4, 0.45);
    b.drum(x + 8.6, z + 6, 2, h, h + 3, 'steel');
  }

  function workshop(b, s) {
    const { x, z, w, d, h } = s, end = x + w, eaves = h - 5, warm = '#ffae57';
    b.drum(end - 3, z + 6, 1.5, 0, h + 8, 'brick');
    b.box({ x, z, w, d, to: eaves }, 'brick');
    // A saw-tooth roof, whose glass faces away from the star.
    const teeth = 2, step = w / teeth;
    for (let i = 0; i < teeth; i++) {
      const a = x + i * step, c = a + step;
      b.fill([project(a, eaves, z), project(c, eaves, z), project(a + 1.2, h, z)], '#6b3d3c');
      b.fill([project(a + 1.2, h, z), project(c, eaves, z), project(c, eaves, z + d), project(a + 1.2, h, z + d)], i % 2 ? '#5f87ae' : '#6f9cc8');
      b.fill([project(a, eaves, z), project(a + 1.2, h, z), project(a + 1.2, h, z + d), project(a, eaves, z + d)], '#e0935c');
      for (let k = 2; k < d; k += 3) b.line([a + 1.2, h, z + k], [c, eaves, z + k], '#3d5f8c', 0.2);
    }
    b.fill(frontOf(x + 0.6, 9, end - 0.6, 12.4, z - 0.2), CITY_INK.darkest);
    b.words('WORKSHOP', [x + w / 2 - 0.6, 9.9, z - 0.3], 2.2, warm);
    b.fill(frontOf(x + 2, 0, x + 11, 5.2, z), '#ffcf80');
    for (const at of [3.4, 6, 8.6]) b.fill(frontOf(x + at, 0.3, x + at + 1.5, 1.6 + b.chance() * 2, z), '#7a4038');
    b.fill(frontOf(x + 2, 4.4, x + 11, 5.2, z), '#8f877a');
    
    b.glow([x + w / 2, 10.6, z], 11, warm, 0.35);
    b.glow([x + 6, 0, z - 3], 12, CITY_INK.lampGlow, 0.5, 0.45);
  }

  function market(b, s) {
    const { x, z, w, d, h } = s, end = x + w, rise = 4.6, bays = 5;
    // Open to the front, with lit stalls inside, under a vault of glass and coloured cloth.
    b.box({ x, z: z + d - 1, w, d: 1, to: h }, 'plum');
    b.fill(topOf(x, z, end, z + d, 0.1), '#c98a56');
    b.fill(frontOf(x + 0.5, 0, end - 0.5, h, z + 4), '#ffc777');
    const goods = ['#3a86d6', '#c9561f', '#7a5a8a', '#4d8f6b', '#e9dcc6'];
    for (let i = 0; i < 9; i++) {
      const a = x + 1 + (i * (w - 2)) / 9;
      b.fill(frontOf(a, 0, a + 2.5, 1.5, z + 1), '#54303a');
      b.fill(frontOf(a + 0.2, 1.5, a + 2.3, 2.2 + b.chance() * 0.8, z + 1), goods[i % 5]);
      b.fill(frontOf(a + 0.3, 3.6, a + 2, 5 + b.chance(), z + 4), mix(goods[(i + 2) % 5], '#ffc777', 0.35));
    }
    for (let i = 0; i <= bays; i++) b.line([x + (i * w) / bays, 0, z], [x + (i * w) / bays, h, z], '#482c33', 0.55);
    const arch = (part) => [x + w / 2 - (w / 2) * Math.cos(part * Math.PI), h + rise * Math.sin(part * Math.PI)];
    const strips = 14;
    for (let i = 0; i < strips; i++) {
      const [a, ya] = arch(i / strips), [c, yc] = arch((i + 1) / strips);
      const light = mix(i % 2 ? '#e9dcc6' : '#d8703a', '#4a2530', Math.max(0, (i - 5) / 15));
      b.fill([project(a, ya, z - 1.5), project(c, yc, z - 1.5), project(c, yc, z + d), project(a, ya, z + d)], light);
    }
    const face = Array.from({ length: 21 }, (_, i) => { const [a, y] = arch(i / 20); return project(a, y, z - 1.5); });
    b.fill(face, '#33192a');
    b.outline(face, '#ffd98a', 2.2);
    b.words('MARKET', [x + w / 2, h + 1, z - 1.6], 2.8, '#ffe0a0');
    b.glow([x + w / 2, h + 2, z - 1], 13, '#ffb84a', 0.3);
    b.glow([x + w / 2, 0, z - 2], 20, CITY_INK.lampGlow, 0.55, 0.45);
  }
  const DRAW = { clinic, workshop, market };

  /** A steel frame with boards, a crane and lamps. */
  function site(b, s) {
    const { x, z, w, d, h } = s, end = x + w, steel = '#d9a066', far = '#8a5a4a', low = h * 0.45;
    const xs = [0, 1, 2, 3].map((i) => x + (i * w) / 3), floors = [0.33, 0.66, 1].map((p) => p * h);
    b.fill(topOf(x, z, end, z + d, 0.1), '#6b4247');
    for (const at of xs) b.line([at, 0, z + d], [at, h, z + d], far, 0.4);
    for (const y of floors) b.line([x, y, z + d], [end, y, z + d], far, 0.4);
    b.box({ x: x + w * 0.05, z: z + 2, w: w * 0.9, d: d - 4, to: low }, 'steel');
    for (const y of floors) for (const at of [x, end]) b.line([at, y, z], [at, y, z + d], far, 0.35);
    for (const at of xs) b.line([at, 0, z], [at, h, z], steel, 0.45);
    for (const y of floors) b.line([x, y, z], [end, y, z], steel, 0.45);
    b.line([xs[0], 0, z], [xs[1], floors[0], z], steel, 0.25);
    b.line([xs[2], floors[0], z], [xs[3], floors[1], z], steel, 0.25);
    b.fill(frontOf(xs[1], floors[0], xs[2], floors[1], z), '#3a86d6');
    for (let i = 0; i < 8; i++) { const a = x + (i * w) / 8; b.fill(frontOf(a, 0, a + w / 8, 1.7, z - 1.6), i % 2 ? '#33241a' : '#ffd257'); }
    const cx = end - w * 0.2, top = h + 11;
    b.pole([cx, 0, z + d * 0.6], top + 2, 0.55, '#e0a23c');
    b.line([cx - w * 0.75, top, z + d * 0.6], [cx + w * 0.3, top, z + d * 0.6], '#e0a23c', 0.5);
    b.line([cx - w * 0.55, top, z + d * 0.6], [cx - w * 0.55, h + 3, z + d * 0.6], CITY_INK.dark, 0.18);
    for (const at of xs) b.glow([at, h, z], 3.4, CITY_INK.lamp, 0.8);
    b.glow([x + w / 2, 0, z - 2], w * 0.7, CITY_INK.lampGlow, 0.35, 0.45);
  }

  // What gives up its place: the stalls on the right for the market, the crates for the clinic.
  const inWay = { market: ({ x, z, w }) => w === 7 && x > 10 && z < 115, clinic: ({ x, z, w }) => w === 13.6 && x === -1 && z === 126 };
  for (const [id, makesWay] of Object.entries(inWay)) {
    for (const thing of ON_SQUARE.filter(makesWay)) { const draw = thing.draw; thing.draw = (...all) => { if (!state[id]) draw(...all); }; }
  }
  Object.entries(SITES).forEach(([id, s], i) => ON_SQUARE.push({ x: s.x, z: s.z, w: s.w, draw(b) {
    if (!state[id]) return;
    b.seed(200 + i); ground(b, s);
    if (state[id] === 'done') DRAW[id](b, s); else site(b, s);
  } }));
  ON_SQUARE.sort(farToNear);
  window.Buildings = { SITES, state, draw: DRAW, site };
}
