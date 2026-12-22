// Rules and generators for the three hub mini games. No drawing code in here.
const Puzzles = (() => {
  const int = (rnd, n) => Math.floor(rnd() * n);
  const shuffle = (rnd, a) => {
    for (let i = a.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const near = (w, h, i, diagonal) => {
    const x = i % w, y = Math.floor(i / w), out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy || !diagonal && dx && dy) continue;
      const a = x + dx, b = y + dy;
      if (a >= 0 && b >= 0 && a < w && b < h) out.push(b * w + a);
    }
    return out;
  };

  // ---------- Supply hack: cross hidden nodes using the trap counts
  const HACK = [{ w: 5, h: 6, traps: 7, steps: 2 }, { w: 6, h: 7, traps: 11, steps: 4 }, { w: 7, h: 8, traps: 16, steps: 6 }];
  const count = (p, i) => near(p.w, p.h, i, true).filter(j => p.trap[j]).length;

  // Opens a safe node. A node with no traps around it opens its neighbours too.
  function openNode(p, opened, i) {
    const queue = [i];
    while (queue.length) {
      const c = queue.pop();
      if (opened[c]) continue;
      opened[c] = true;
      if (count(p, c) === 0) queue.push(...near(p.w, p.h, c, true));
    }
  }
  const reachable = (p, opened, i) => !opened[i] && near(p.w, p.h, i, false).some(j => opened[j]);

  // True when no trap layout that fits the visible counts puts a trap on this node.
  function provablySafe(p, opened, node) {
    const rules = [];
    opened.forEach((o, i) => { if (o) rules.push({ left: count(p, i), cells: near(p.w, p.h, i, true).filter(j => !opened[j]) }); });
    const cells = [...new Set(rules.flatMap(r => r.cells))].filter(c => c !== node);
    const by = {};
    rules.forEach(r => { r.free = r.cells.length; r.cells.forEach(c => (by[c] ??= []).push(r)); });
    const put = (c, v) => { let ok = true; for (const r of by[c] || []) { r.free--; r.left -= v; if (r.left < 0 || r.left > r.free) ok = false; } return ok; };
    const undo = (c, v) => { for (const r of by[c] || []) { r.free++; r.left += v; } };
    const fits = k => {
      if (k === cells.length) return true;
      for (const v of [0, 1]) { const ok = put(cells[k], v) && fits(k + 1); undo(cells[k], v); if (ok) return true; }
      return false;
    };
    return !(put(node, 1) && fits(0));
  }

  // Plays the puzzle by pure deduction. Returns the number of deductions, or -1 if a guess is needed.
  function solveHack(p) {
    const opened = Array(p.w * p.h).fill(false);
    openNode(p, opened, p.start);
    let steps = 0;
    while (!opened[p.goal]) {
      const next = opened.findIndex((_, i) => reachable(p, opened, i) && provablySafe(p, opened, i));
      if (next < 0) return -1;
      openNode(p, opened, next);
      steps++;
    }
    return steps;
  }
  function makeHack(level, rnd = Math.random) {
    const { w, h, traps, steps } = HACK[level];
    for (;;) {
      const start = (h - 1) * w + int(rnd, w), goal = int(rnd, w);
      const safe = new Set([start, goal, ...near(w, h, start, true)]);
      const spots = shuffle(rnd, [...Array(w * h).keys()].filter(i => !safe.has(i))).slice(0, traps);
      const trap = Array(w * h).fill(false);
      spots.forEach(i => trap[i] = true);
      const p = { w, h, start, goal, trap };
      if (solveHack(p) >= steps) return p;
    }
  }

  // ---------- Implant tuning: watch a signal, then repeat it. It grows by one pulse each round
  const TUNE = [{ w: 2, h: 2, from: 3 }, { w: 3, h: 2, from: 4 }, { w: 3, h: 3, from: 5 }];
  function makeTune(level, rnd = Math.random) {
    const { w, h, from } = TUNE[level], rounds = 3, seq = [];
    while (seq.length < from + rounds - 1) {
      const n = int(rnd, w * h);
      if (n !== seq.at(-1)) seq.push(n); // never the same implant twice in a row, so each pulse is easy to see
    }
    return { w, h, from, rounds, seq };
  }

  // ---------- Grid rerouting: connect the reactor to every system. Lines are bits: up 1, right 2, down 4, left 8
  const GRID = [{ w: 4, h: 5, systems: 3, burnt: 0, time: 60 }, { w: 5, h: 6, systems: 4, burnt: 2, time: 75 }, { w: 6, h: 7, systems: 5, burnt: 4, time: 90 }];
  const rotate = (mask, r) => { for (r = r % 4; r > 0; r--) mask = (mask << 1 | mask >> 3) & 15; return mask; };
  const step = (p, i, b) => {
    const x = i % p.w, y = Math.floor(i / p.w);
    return [y > 0 ? i - p.w : -1, x < p.w - 1 ? i + 1 : -1, y < p.h - 1 ? i + p.w : -1, x > 0 ? i - 1 : -1][b];
  };
  function powered(p, rot = p.rot) {
    const on = Array(p.w * p.h).fill(false), queue = [p.reactor];
    on[p.reactor] = true;
    while (queue.length) {
      const i = queue.pop(), m = rotate(p.mask[i], rot[i]);
      for (let b = 0; b < 4; b++) {
        const j = m >> b & 1 ? step(p, i, b) : -1;
        if (j >= 0 && !on[j] && rotate(p.mask[j], rot[j]) >> (b + 2) % 4 & 1) { on[j] = true; queue.push(j); }
      }
    }
    return on;
  }
  const gridWon = (p, rot = p.rot) => { const on = powered(p, rot); return p.systems.every(i => on[i]); };
  function makeGrid(level, rnd = Math.random) {
    const { w, h, systems: want, burnt, time } = GRID[level], size = w * h;
    for (;;) {
      const p = { w, h, time, reactor: Math.floor(h / 2) * w + int(rnd, w) };
      // Grow a random tree over the whole board, then keep only the branches that lead to a system.
      const from = Array(size).fill(-1), kids = Array(size).fill(0), seen = new Set([p.reactor]), edge = [p.reactor];
      while (edge.length) {
        const i = edge[rnd() < .6 ? edge.length - 1 : int(rnd, edge.length)];
        const free = near(w, h, i, false).filter(j => !seen.has(j));
        if (!free.length) { edge.splice(edge.indexOf(i), 1); continue; }
        const j = free[int(rnd, free.length)];
        from[j] = i; kids[i]++; seen.add(j); edge.push(j);
      }
      const far = i => { let n = 0; while (i !== p.reactor) { i = from[i]; n++; } return n; };
      p.systems = shuffle(rnd, [...from.keys()].filter(i => !kids[i] && i !== p.reactor && far(i) >= 3)).slice(0, want);
      if (p.systems.length < want) continue;
      p.mask = Array(size).fill(0);
      for (const s of p.systems) for (let i = s; i !== p.reactor; i = from[i]) for (let b = 0; b < 4; b++) if (step(p, i, b) === from[i]) {
        p.mask[i] |= 1 << b; p.mask[from[i]] |= 1 << (b + 2) % 4;
      }
      const fixed = new Set([p.reactor, ...p.systems]);
      const path = shuffle(rnd, [...p.mask.keys()].filter(i => p.mask[i] && !fixed.has(i)));
      if (path.length < burnt + 4) continue;
      p.burnt = path.slice(0, burnt);
      p.burnt.forEach(i => fixed.add(i));
      p.mask.forEach((m, i) => { if (!m && rnd() < .7) p.mask[i] = rnd() < .5 ? 5 : 3; });
      p.fixed = [...fixed];
      p.rot = p.mask.map((m, i) => !m || fixed.has(i) ? 0 : int(rnd, 4));
      const on = powered(p);
      if (p.systems.some(i => on[i])) continue;
      return p; // turning every tile back to 0 solves it
    }
  }

  return { near, count, openNode, reachable, solveHack, makeHack, makeTune, rotate, powered, gridWon, makeGrid };
})();
if (typeof module !== 'undefined') module.exports = Puzzles;
