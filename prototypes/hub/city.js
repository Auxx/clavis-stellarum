// The view of the city as in the game: src/app/hub/ of 2026-12-25, bundled. Not written by hand.
var City = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    CITY_HEIGHT: () => CITY_HEIGHT,
    CITY_INK: () => CITY_INK,
    CITY_LAYERS: () => CITY_LAYERS,
    CITY_MAX_WIDTH: () => CITY_MAX_WIDTH,
    CITY_MIN_WIDTH: () => CITY_MIN_WIDTH,
    CITY_PLACES: () => CITY_PLACES,
    CityBrush: () => CityBrush,
    EYE: () => EYE,
    ON_SQUARE: () => ON_SQUARE,
    WINDOW_GRID: () => WINDOW_GRID,
    circleOf: () => circleOf,
    farToNear: () => farToNear,
    fitCity: () => fitCity,
    frontOf: () => frontOf,
    hazy: () => hazy,
    mix: () => mix,
    outlineOf: () => outlineOf,
    project: () => project,
    ringOf: () => ringOf,
    sideOf: () => sideOf,
    topOf: () => topOf
  });

  // game/random.ts
  function createRandom(seed) {
    const state = { a: 2654435769, b: 608135816, c: 3084996962, d: seed >>> 0 };
    for (let i = 0; i < 15; i++) {
      nextUint32(state);
    }
    return state;
  }
  function nextUint32(state) {
    const { a, b, c, d } = state;
    const t = (a + b | 0) + d + 1 | 0;
    state.a = b ^ b >>> 9;
    state.b = c + (c << 3) | 0;
    state.c = (c << 21 | c >>> 11) + t | 0;
    state.d = d + 1 | 0;
    return t >>> 0;
  }
  function nextFloat(state) {
    return nextUint32(state) / 4294967296;
  }
  function nextInt(state, max) {
    if (!Number.isInteger(max) || max <= 0) {
      throw new RangeError(`max must be a positive integer, got ${max}`);
    }
    return Math.floor(nextFloat(state) * max);
  }

  // app/perspective.ts
  var EYE = 74;
  var TILT = 0.42;
  var FOCUS = 950;
  var AXIS = 520;
  var COS = Math.cos(TILT);
  var SIN = Math.sin(TILT);
  var CITY_HEIGHT = 900;
  var CITY_MIN_WIDTH = 1480;
  var CITY_MAX_WIDTH = 3400;
  var MIDDLE = 560;
  function project(x, y, z) {
    const up = y - EYE;
    const depth = z * COS - up * SIN;
    const scale = FOCUS / depth;
    return { x: x * scale, y: AXIS - (up * COS + z * SIN) * scale, scale };
  }
  var fromMiddle = ({ x, w }) => Math.max(x, -(x + w), 0);
  function farToNear(a, b) {
    return b.z - a.z || fromMiddle(b) - fromMiddle(a);
  }
  function fitCity(width, height) {
    const scale = Math.max(height / CITY_HEIGHT, width / CITY_MAX_WIDTH);
    const lowest = height - CITY_HEIGHT * scale;
    return { scale, x: width / 2, y: Math.max(Math.min(height / 2 - MIDDLE * scale, 0), lowest) };
  }

  // app/city-brush.ts
  var TONES = {
    plum: ["#6d414a", "#d07c4c", "#38212b", "#9a5f56"],
    brick: ["#7d4a43", "#e08b50", "#432630", "#a96b58"],
    steel: ["#5f5160", "#cf8a62", "#302836", "#8b7076"],
    blue: ["#3d5f8c", "#c98f74", "#22344f", "#6f87a8"],
    pale: ["#a08278", "#f0ae74", "#5a444a", "#c9a48c"]
  };
  var CITY_INK = {
    dark: "#2b1519",
    darkest: "#1d0e12",
    windowDark: "#3a2029",
    lamp: "#ffd98a",
    lampGlow: "#ffb050",
    beacon: "#ff6a4a",
    haze: "#c4664a",
    /** What the things closest to the viewer are darkened with. */
    near: "#24101c"
  };
  var LAMPS = ["#ffd98a", "#ffc46a", "#ffe7b0"];
  var HAZE = { from: 135, over: 330, most: 0.78 };
  var TURN = 2 * Math.PI;
  var WINDOW_GRID = { across: 3.2, up: 3.8, left: 1.6, low: 2 };
  var channel = (colour, at) => parseInt(colour.slice(at, at + 2), 16);
  function mix(from, to, part) {
    let mixed = "#";
    for (const at of [1, 3, 5]) {
      const start = channel(from, at);
      const value = Math.round(start + (channel(to, at) - start) * part);
      mixed += value.toString(16).padStart(2, "0");
    }
    return mixed;
  }
  function hazy(colour, z) {
    const part = Math.min(Math.max((z - HAZE.from) / HAZE.over, 0), HAZE.most);
    return mix(z < 159 ? mix(colour, CITY_INK.near, 0.2) : colour, CITY_INK.haze, part);
  }
  var frontOf = (x0, y0, x1, y1, z) => [
    project(x0, y0, z),
    project(x1, y0, z),
    project(x1, y1, z),
    project(x0, y1, z)
  ];
  var sideOf = (x, z0, y0, z1, y1) => [
    project(x, y0, z0),
    project(x, y0, z1),
    project(x, y1, z1),
    project(x, y1, z0)
  ];
  var topOf = (x0, z0, x1, z1, y) => [
    project(x0, y, z0),
    project(x1, y, z0),
    project(x1, y, z1),
    project(x0, y, z1)
  ];
  var circleOf = (x, y, z, radius, corners = 40) => Array.from({ length: corners }, (_, corner) => {
    const angle = corner / corners * TURN;
    return [x + radius * Math.cos(angle), y, z + radius * Math.sin(angle)];
  });
  var ringOf = (...circle) => circleOf(...circle).map((point) => project(...point));
  function outlineOf(points) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const half = (list) => {
      const edge = [];
      for (const point of list) {
        for (; ; ) {
          const last = edge.at(-1);
          const before = edge.at(-2);
          if (!last || !before) break;
          const turn = (last.x - before.x) * (point.y - before.y) - (last.y - before.y) * (point.x - before.x);
          if (turn > 0) break;
          edge.pop();
        }
        edge.push(point);
      }
      return edge.slice(0, -1);
    };
    return [...half(sorted), ...half(sorted.reverse())];
  }
  var CityBrush = class {
    constructor(context) {
      this.context = context;
      context.lineJoin = "round";
    }
    context;
    random = createRandom(0);
    /** Starts the random numbers anew, so that a thing looks the same whatever else is drawn. */
    seed(seed) {
      this.random = createRandom(seed);
    }
    chance() {
      return nextFloat(this.random);
    }
    between(low, high) {
      return low + this.chance() * (high - low);
    }
    path(points) {
      const { context } = this;
      context.beginPath();
      points.forEach(({ x, y }, index) => {
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.closePath();
    }
    fill(points, ink) {
      const { context } = this;
      this.path(points);
      context.fillStyle = ink;
      context.fill();
      context.strokeStyle = ink;
      context.lineWidth = 0.6;
      context.stroke();
    }
    outline(points, colour, width) {
      this.path(points);
      this.context.strokeStyle = colour;
      this.context.lineWidth = width;
      this.context.stroke();
    }
    /** A line that is `width` metres thick. */
    line(from, to, colour, width) {
      const { context } = this;
      const a = project(...from);
      const b = project(...to);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.strokeStyle = colour;
      context.lineWidth = width * (a.scale + b.scale) / 2;
      context.stroke();
    }
    /** A circle on the picture itself, in its units. */
    disc(x, y, radius, colour) {
      const { context } = this;
      context.beginPath();
      context.arc(x, y, radius, 0, TURN);
      context.fillStyle = colour;
      context.fill();
    }
    /** Light round a point, `radius` metres wide. `flat` presses it onto the ground. */
    glow(at, radius, colour, strength, flat = 1) {
      const { context } = this;
      const { x, y, scale } = project(...at);
      const reach = radius * scale;
      context.save();
      context.globalCompositeOperation = "lighter";
      context.globalAlpha = strength;
      context.translate(x, y);
      context.scale(1, flat);
      const light = context.createRadialGradient(0, 0, 0, 0, 0, reach);
      light.addColorStop(0, colour);
      light.addColorStop(1, `${colour}00`);
      context.fillStyle = light;
      context.fillRect(-reach, -reach, 2 * reach, 2 * reach);
      context.restore();
    }
    /** A wall that gets darker towards the street. */
    wall(points, colour, z) {
      const heights = points.map(({ y }) => y);
      const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
      const shade = this.context.createLinearGradient(0, top, 0, bottom);
      shade.addColorStop(0, hazy(colour, z));
      shade.addColorStop(1, hazy(mix(colour, CITY_INK.dark, 0.5), z));
      this.fill(points, shade);
    }
    /** A box with its roof, and with the one side wall that can be seen. */
    box({ x, z, w, d, from = 0, to }, tone) {
      const [front, left, right, roof] = TONES[tone];
      const end = x + w;
      if (x > 0) this.wall(sideOf(x, z, from, z + d, to), left, z);
      else if (end < 0) this.wall(sideOf(end, z, from, z + d, to), right, z);
      this.wall(frontOf(x, from, end, to, z), front, z);
      if (to < EYE) this.fill(topOf(x, z, end, z + d, to), hazy(roof, z));
    }
    /**
     * Rows of windows on the front and the visible side of a box. `lit` is the share with light.
     * Leaves out the one on the front that has the point `without` in it.
     */
    windows({ x, z, w, d, from = 0, to }, lit = 0.42, without) {
      const end = x + w;
      const back2 = z + d;
      const side = x > 0 ? x : end < 0 ? end : void 0;
      const lamp = () => hazy(LAMPS[Math.floor(this.chance() * LAMPS.length)] ?? LAMPS[0], z * 0.8);
      const dark = hazy(CITY_INK.windowDark, z);
      const sideDark = hazy(x > 0 ? "#8d4a37" : "#24141c", z);
      for (let y = from + WINDOW_GRID.low; y < to - 2.4; y += WINDOW_GRID.up) {
        for (let at = x + WINDOW_GRID.left; at < end - 2; at += WINDOW_GRID.across) {
          const colour = this.chance() < lit ? lamp() : dark;
          const left = without && Math.hypot(without[0] - at, without[1] - y) < 1;
          if (!left) this.fill(frontOf(at, y, at + 1.7, y + 1.9, z), colour);
        }
        if (side === void 0) continue;
        for (let at = z + 2; at < back2 - 2; at += 3.6) {
          const colour = this.chance() < lit * 0.8 ? lamp() : sideDark;
          this.fill(sideOf(side, at, y, at + 1.7, y + 1.9), colour);
        }
      }
    }
    /** One window on a front, from its lower left corner. */
    window([x, y, z], lit) {
      const colour = lit ? hazy(LAMPS[0], z * 0.8) : hazy(CITY_INK.windowDark, z);
      this.fill(frontOf(x, y, x + 1.7, y + 1.9, z), colour);
    }
    /** A standing cylinder. */
    drum(x, z, radius, from, to, tone) {
      const [front, left, right, roof] = TONES[tone];
      const corners = 40;
      for (let corner = 0; corner < corners; corner++) {
        const facing = Math.cos((corner + 0.5) / corners * TURN);
        const colour = hazy(mix(front, facing < 0 ? left : right, Math.abs(facing)), z);
        this.pane([x, from, z], radius, to, corner / corners, (corner + 1) / corners, colour);
      }
      this.fill(ringOf(x, to, z, radius, corners), hazy(roof, z));
    }
    /**
     * A piece of a round wall, such as a window, unless it is on the side that can't be seen. The
     * point is the middle of the circle at the lower edge. `start` and `end` are parts of a turn,
     * from the right through the back, so that 0.75 faces the viewer.
     */
    pane([x, y, z], radius, to, start, end, colour) {
      const middle = (start + end) / 2 * TURN;
      if (x * Math.cos(middle) + z * Math.sin(middle) + radius > 0) return;
      const at = (turn, height) => project(x + radius * Math.cos(turn * TURN), height, z + radius * Math.sin(turn * TURN));
      this.fill([at(start, y), at(end, y), at(end, to), at(start, to)], colour);
    }
    /** What stands on a roof: the low wall round it, tanks, sheds and masts. */
    clutter(x, z, w, d, y) {
      const [front, left, right] = TONES.steel;
      this.fill(sideOf(x, z, y, z + d, y + 1), hazy(left, z));
      this.fill(sideOf(x + w, z, y, z + d, y + 1), hazy(right, z));
      this.fill(frontOf(x, y, x + w, y + 1, z), hazy(front, z));
      const count = 1 + Math.floor(this.chance() * 3);
      for (let index = 0; index < count; index++) {
        const at = x + w * (0.12 + index / count * 0.8);
        const near = z + d * this.between(0.3, 0.55);
        const kind = this.chance();
        if (kind < 0.34) {
          this.drum(at + 1.6, near + 1.6, 1.8, y, y + 3.4, "pale");
        } else if (kind < 0.75) {
          const to = y + this.between(1.5, 3);
          this.box({ x: at, z: near, w: w * 0.2, d: d * 0.25, from: y, to }, "steel");
        } else {
          const height = this.between(5, 11);
          const ink = hazy(CITY_INK.dark, near);
          this.pole([at, y, near], height, 0.35, ink);
        }
      }
    }
    /** A straight pole with a red light on top, which warns aircraft. */
    pole([x, y, z], height, width, ink) {
      const top = y + height;
      this.line([x, y, z], [x, top, z], ink, width);
      const light = project(x, top, z);
      this.disc(light.x, light.y, width * 1.6 * light.scale, hazy(CITY_INK.beacon, z * 0.7));
      this.glow([x, top, z], width * 7, CITY_INK.beacon, 0.8);
    }
    /** The shield that a building turns towards the star. `building` is its left edge. */
    shield(building, z, d, from, to) {
      const x = building - 2.4;
      const back2 = z + d;
      for (const at of [z + 1, back2 - 1]) {
        this.line([building, to - 3, at], [x, to - 3, at], hazy(CITY_INK.dark, z), 0.5);
      }
      if (x > 0) {
        this.wall(sideOf(x, z, from, back2, to + 3), "#f4a45c", z);
        for (let at = z; at < back2; at += 4) {
          this.line([x, from, at], [x, to + 3, at], hazy("#b4603c", z), 0.2);
        }
      }
      this.wall(frontOf(x, from, x + 0.7, to + 3, z), "#a3583f", z);
      if (x < 0) this.wall(sideOf(x + 0.7, z, to, back2, to + 3), "#5e3034", z);
    }
    /** The edge of a floor, across the front of a building. */
    ledge(x, w, y, z, tone) {
      this.fill(frontOf(x - 0.3, y, x + w + 0.3, y + 0.6, z - 0.3), hazy(TONES[tone][3], z));
    }
    /**
     * Text on a wall, `size` metres high. The wall faces the viewer, unless `along` says which way
     * it runs from left to right.
     */
    words(text, [x, y, z], size, colour, align = "center", weight = 700, along = [1, 0]) {
      const { context } = this;
      const from = project(x, y, z);
      const across = project(x + along[0], y, z + along[1]);
      const down = project(x, y - 1, z);
      context.save();
      context.transform(
        (across.x - from.x) / 10,
        (across.y - from.y) / 10,
        (down.x - from.x) / 10,
        (down.y - from.y) / 10,
        from.x,
        from.y
      );
      context.font = `${weight} ${size * 10}px Saira, sans-serif`;
      context.textAlign = align;
      context.fillStyle = colour;
      context.fillText(text, 0, 0);
      context.restore();
    }
    /** A tall neon sign, one letter above the other. The point is the middle of its top. */
    neon(text, [x, y, z], colour) {
      const step = 3.6;
      const height = text.length * step;
      this.fill(frontOf(x - 2, y - height - 0.6, x + 2, y + 0.6, z), CITY_INK.darkest);
      [...text].forEach((letter, index) => {
        this.words(letter, [x, y - 3 - index * step, z], 4, colour);
      });
      this.glow([x, y - height / 2, z], text.length * 3.4, colour, 0.4);
    }
    /** A hanging cable, with lamps at equal distances if it has any. */
    cable(from, to, sag, lamps = 0) {
      const { context } = this;
      const at = (part) => {
        const along = (axis) => from[axis] + (to[axis] - from[axis]) * part;
        return project(along(0), along(1) - sag * 4 * part * (1 - part), along(2));
      };
      context.beginPath();
      for (let step = 0; step <= 24; step++) {
        const { x, y } = at(step / 24);
        if (step) context.lineTo(x, y);
        else context.moveTo(x, y);
      }
      context.strokeStyle = CITY_INK.dark;
      context.lineWidth = 1.5;
      context.stroke();
      for (let lamp = 1; lamp < lamps; lamp++) {
        const { x, y } = at(lamp / lamps);
        this.disc(x, y, 6, "rgba(255,190,90,.28)");
        this.disc(x, y, 2.2, "#ffe0a0");
      }
    }
  };

  // app/city-places.ts
  var money = new Intl.NumberFormat("en-GB");
  var ACCOUNT = "7741";
  var CLOSED = "Closed";
  var GATE = {
    /** The middle of the gate, on the ground. */
    x: -60,
    z: 114,
    /** Half the width of the building, its length, and the height of its high end. */
    half: 14,
    length: 41,
    height: 20.5,
    slope: 0.48,
    /** The round tunnel. Its middle is so low that the floor cuts off the bottom. */
    radius: 9.5,
    middle: 5.5,
    /** How far inside the inner door is. */
    depth: 7
  };
  var GATE_TURN = -25 * Math.PI / 180;
  var GATE_OUT = [Math.cos(GATE_TURN), Math.sin(GATE_TURN)];
  var GATE_ALONG = [-GATE_OUT[1], GATE_OUT[0]];
  var inGate = (right, y, back2 = 0) => [
    GATE.x + GATE_ALONG[0] * right - GATE_OUT[0] * back2,
    y,
    GATE.z + GATE_ALONG[1] * right - GATE_OUT[1] * back2
  ];
  var gateRoof = (back2) => GATE.height - GATE.slope * back2;
  var gateShape = (...points) => points.map((point) => project(...inGate(...point)));
  function gateArch(part, radius) {
    const foot = Math.asin(GATE.middle / radius);
    const angle = -foot + part * (Math.PI + 2 * foot);
    return [radius * Math.cos(angle), GATE.middle + radius * Math.sin(angle)];
  }
  var ARCH = Array.from({ length: 33 }, (_, step) => step / 32);
  function drawTunnel(brush) {
    const { context } = brush;
    const { radius, depth } = GATE;
    const arch = (back2) => gateShape(...ARCH.map((part) => [...gateArch(part, radius), back2]));
    context.save();
    brush.path(arch(0));
    context.clip();
    brush.fill(arch(0), CITY_INK.darkest);
    brush.fill(arch(depth), "#8c3f35");
    brush.fill(
      gateShape([-5.2, 0, depth], [5.2, 0, depth], [5.2, 9, depth], [-5.2, 9, depth]),
      "#33192a"
    );
    for (const side of [-1, 1]) {
      const wing = (from, to, low, high) => gateShape(
        [side * from, low, depth],
        [side * to, low, depth],
        [side * to, high, depth],
        [side * from, high, depth]
      );
      brush.fill(wing(0.15, 4.7, 0, 8.5), "#8f877a");
      brush.fill(wing(0.9, 4, 4.6, 7.4), "#bfe0ee");
      brush.fill(wing(0.15, 4.7, 1.4, 2.4), "#ffd257");
    }
    const foot = gateArch(0, radius)[0];
    brush.fill(gateShape([-foot, 0], [foot, 0], [foot, 0, depth], [-foot, 0, depth]), "#6b5148");
    for (const line of [-foot + 1, foot - 1]) {
      brush.line(inGate(line, 0), inGate(line, 0, depth), "#ffd257", 0.3);
    }
    const rings = 7;
    ARCH.slice(1).forEach((end, step) => {
      const start = ARCH[step] ?? 0;
      const [right, y] = gateArch((start + end) / 2, radius);
      const [x, , z] = inGate(right, y);
      const inward = [-right * GATE_ALONG[0], GATE.middle - y, -right * GATE_ALONG[1]];
      if (-x * inward[0] + (EYE - y) * inward[1] - z * inward[2] <= 0) return;
      const [a, b] = [gateArch(start, radius), gateArch(end, radius)];
      for (let ring = 0; ring < rings; ring++) {
        const [near, far] = [ring * depth / rings, (ring + 1) * depth / rings];
        const colour = mix(ring % 2 ? "#c9ae84" : "#96795c", CITY_INK.dark, ring / rings / 2);
        brush.fill(gateShape([...a, near], [...b, near], [...b, far], [...a, far]), colour);
      }
    });
    brush.glow(inGate(0, 9, depth - 1), 11, "#ffc070", 0.5);
    context.restore();
  }
  var airlock = {
    id: "airlock",
    x: -103,
    z: 101,
    w: 50,
    d: 44,
    h: GATE.height,
    marker: inGate(0, 7.5),
    solid: [0, GATE.length].flatMap(
      (back2) => [-GATE.half, GATE.half].flatMap((right) => [
        inGate(right, 0, back2),
        inGate(right, gateRoof(back2), back2)
      ])
    ),
    drawGround(brush) {
      const [start, bend, end] = [inGate(0, 0), inGate(0, 0, -18), [-44, 0, 69]];
      const lane = (part, aside) => {
        const at = (axis) => (1 - part) ** 2 * start[axis] + 2 * part * (1 - part) * bend[axis] + part ** 2 * end[axis];
        const way = (axis) => (1 - part) * (bend[axis] - start[axis]) + part * (end[axis] - bend[axis]);
        const length = Math.hypot(way(0), way(2));
        return [at(0) - way(2) / length * aside, 0, at(2) + way(0) / length * aside];
      };
      const steps = Array.from({ length: 21 }, (_, step) => step / 20);
      const strip = (from, to, parts) => [
        ...parts.map((part) => lane(part, from)),
        ...[...parts].reverse().map((part) => lane(part, to))
      ].map((point) => project(...point));
      brush.fill(strip(-9, 9, steps), "#7a4a48");
      brush.fill(strip(-7.8, 7.8, steps), "#5e363c");
      for (let dash = 1; dash < 19; dash += 2) {
        brush.fill(strip(-0.35, 0.35, [dash / 20, (dash + 1) / 20]), "#d9a066");
      }
    },
    draw(brush) {
      const { half, length, height, radius } = GATE;
      const low = gateRoof(length);
      const [x, , z] = inGate(0, 0, length + 4);
      const mound = [
        [0, 15],
        [1.8, 12],
        [3, 7]
      ];
      mound.forEach((_, step) => {
        const rest = mound.slice(step).flatMap(([up, out]) => ringOf(x, up, z, out));
        brush.fill(outlineOf(rest), mix("#7e463d", "#b8694c", step / mound.length));
      });
      const side = gateShape([-half, 0], [-half, 0, length], [-half, low, length], [-half, height]);
      brush.wall(side, "#e2935c", GATE.z);
      for (let back2 = 6; back2 < length; back2 += 6) {
        brush.line(inGate(-half, 0, back2), inGate(-half, gateRoof(back2), back2), "#a45c42", 0.5);
      }
      brush.wall(
        gateShape([-half, 0], [half, 0], [half, height], [-half, height]),
        "#7d4a43",
        GATE.z
      );
      drawTunnel(brush);
      ARCH.slice(1).forEach((end2, step) => {
        const start = ARCH[step] ?? 0;
        const [inner, outer] = [radius, radius + 1.5];
        const piece = gateShape(
          gateArch(start, inner),
          gateArch(end2, inner),
          gateArch(end2, outer),
          gateArch(start, outer)
        );
        brush.fill(piece, step % 2 ? "#33241a" : "#ffd257");
      });
      brush.words("AIRLOCK 4", inGate(0, 17.2), 2.6, "#ffe0a0", "center", 700, GATE_ALONG);
      for (const lamps of [-12.4, 12.4]) {
        const strip = (from, to, aside) => gateShape(
          [lamps - aside, from],
          [lamps + aside, from],
          [lamps + aside, to],
          [lamps - aside, to]
        );
        brush.fill(strip(2, 14.5, 0.9), "#33192a");
        for (let y = 2.8; y < 13.5; y += 2.4) brush.fill(strip(y, y + 1.4, 0.55), CITY_INK.lamp);
      }
      const [wide, front, thick] = [half + 1.3, -1.6, 1.5];
      const [top, end] = [gateRoof(front) + thick, low + thick];
      const slab = gateShape(
        [-wide, top, front],
        [wide, top, front],
        [wide, end, length],
        [-wide, end, length]
      );
      brush.fill(slab, "#a96b58");
      for (let back2 = 5; back2 < length; back2 += 6) {
        const y = gateRoof(back2) + thick;
        brush.line(inGate(-wide, y, back2), inGate(wide, y, back2), "#84503f", 0.3);
      }
      brush.fill(
        gateShape(
          [-wide, top - thick, front],
          [-wide, low, length],
          [-wide, end, length],
          [-wide, top, front]
        ),
        "#6b3a35"
      );
      brush.fill(
        gateShape(
          [-wide, top - thick, front],
          [wide, top - thick, front],
          [wide, top, front],
          [-wide, top, front]
        ),
        "#4a2a30"
      );
      brush.glow(inGate(0, 0, -5), 19, "#ffb84a", 0.45, 0.45);
    }
  };
  var HALL = { brick: 3.6, eaves: 10.5, ridge: 14.5, sections: 3 };
  var SKYLIGHTS = { count: 4, step: 6, length: 3.4 };
  function drawHall(brush, left, width, open) {
    const { z, d } = stores;
    const { brick, eaves, ridge } = HALL;
    const [middle, right, back2] = [left + width / 2, left + width, z + d];
    const top = project(middle, ridge, z);
    const margin = (d - (SKYLIGHTS.count - 1) * SKYLIGHTS.step - SKYLIGHTS.length) / 2;
    for (const [edge, colour, seam, light] of [
      [right, "#8d5d5c", "#744a4e", "#d9ae86"],
      [left, "#d3946e", "#b0745a", "#ffe0a0"]
    ]) {
      const slope = (part, along) => [
        edge + (middle - edge) * part,
        eaves + (ridge - eaves) * part,
        z + along
      ];
      const piece = (from, to, near, far) => [slope(from, near), slope(to, near), slope(to, far), slope(from, far)].map(
        (point) => project(...point)
      );
      brush.fill(piece(0, 1, 0, d), colour);
      for (let along = 3; along < d; along += 3) {
        brush.line(slope(0, along), slope(1, along), seam, 0.16);
      }
      for (let index = 0; index < SKYLIGHTS.count; index++) {
        const near = margin + index * SKYLIGHTS.step;
        brush.fill(piece(0.3, 0.7, near, near + SKYLIGHTS.length), light);
      }
    }
    brush.line([middle, ridge, z], [middle, ridge, back2], "#e9b088", 0.35);
    const sheets = [...frontOf(left, brick, right, eaves, z).slice(0, 3), top];
    brush.fill([...sheets, project(left, eaves, z)], "#6f5561");
    for (let at = left + 1.25; at < right - 0.5; at += 1.25) {
      const under = eaves + (ridge - eaves) * (1 - Math.abs(at - middle) / (width / 2));
      brush.line([at, brick, z], [at, under, z], "#5d4552", 0.12);
    }
    brush.fill(frontOf(left, 0, right, brick, z), "#96543f");
    for (let y = 0.9; y < brick; y += 0.9) {
      brush.line([left, y, z], [right, y, z], "#7d4436", 0.1);
    }
    brush.line([left, eaves, z], [middle, ridge, z], "#e9b088", 0.55);
    brush.line([middle, ridge, z], [right, eaves, z], "#a9705e", 0.55);
    const [gate, end, high] = [left + 2, left + 9.6, 7.4];
    brush.fill(frontOf(gate - 0.5, 0, end + 0.5, high + 0.5, z), "#33192a");
    if (open) {
      brush.fill(frontOf(gate, 0, end, high, z), "#ffcf80");
      for (const y of [0, 2.2, 4.4]) {
        for (let box = 0; box < 5; box++) {
          const at = gate + 0.4 + box * 1.42;
          const goods = ["#3a86d6", "#7a4a48", "#c9764a"][Math.floor(brush.chance() * 3)] ?? "#7a4a48";
          brush.fill(frontOf(at, y + 0.2, at + 1.15, y + 1.2 + brush.chance() * 0.6, z), goods);
        }
        brush.line([gate, y + 0.1, z], [end, y + 0.1, z], "#7a4a48", 0.2);
      }
      brush.fill(frontOf(gate, high - 1, end, high, z), "#8f877a");
    } else {
      brush.fill(frontOf(gate, 0, end, high, z), "#8f877a");
      for (let y = 0.8; y < high; y += 0.8) {
        brush.line([gate, y, z], [end, y, z], "#6b6458", 0.16);
      }
      brush.fill(frontOf(gate, 0, end, 0.7, z), "#ffd257");
    }
    brush.fill(frontOf(right - 3.9, 0, right - 2.1, 3.3, z), "#2f5f98");
    brush.fill(frontOf(right - 4.2, 5.4, right - 1.6, 7, z), CITY_INK.lamp);
  }
  var stores = {
    id: "stores",
    x: -49,
    z: 127,
    w: 45,
    d: 26,
    h: 13,
    marker: [-28.7, 4, 127],
    drawGround(brush) {
      const { x, z, w } = stores;
      const [near, end] = [z - 9, x + w];
      brush.fill(topOf(x, near, end, z, 0), "#6b4247");
      for (let line = 0; line <= HALL.sections; line++) {
        const at = x + line * w / HALL.sections;
        brush.line([at, 0, near], [at, 0, z], "#e9dcc6", 0.3);
      }
    },
    draw(brush) {
      const { x, z, w, d } = stores;
      const { eaves, sections } = HALL;
      const end = x + w;
      brush.wall(sideOf(end, z, 0, z + d, eaves), "#4a2c38", z);
      for (let along = 4; along < d - 3; along += 5) {
        brush.fill(sideOf(end, z + along, 5, z + along + 2.6, 7), CITY_INK.lamp);
      }
      const width = w / sections;
      for (let section = 0; section < sections; section++) {
        drawHall(brush, x + section * width, width, section === 1);
      }
      const middle = x + w / 2;
      brush.words("STORES", [middle, 9.2, z], 2.5, "#ffe0a0");
      brush.glow([-28.7, 0, z - 4], 15, CITY_INK.lampGlow, 0.5, 0.45);
    }
  };
  function drawBoard(brush, middle, z, debt) {
    const [left, right] = [middle - 11.4, middle + 11.4];
    brush.fill(frontOf(middle - 13.5, 12.6, middle + 13.5, 37, z + 0.1), "#33192a");
    brush.fill(frontOf(middle - 12.8, 13.2, middle + 12.8, 36.4, z), "#140a0d");
    brush.words("Account", [left, 32.8, z], 2.6, "#dcb99d", "left");
    brush.words("Owed", [right, 32.8, z], 2.6, "#dcb99d", "right");
    const rows = [
      ["7738", "388,120"],
      ["7739", "502,665"],
      ["7740", CLOSED],
      [ACCOUNT, money.format(debt)],
      ["7742", "397,010"],
      ["7743", CLOSED]
    ];
    rows.forEach(([account, owed], row) => {
      const y = 29.2 - row * 3;
      const own = account === ACCOUNT;
      if (own) brush.fill(frontOf(left - 1, y - 0.7, right + 1, y + 2.3, z), "#ffd257");
      const colour = own ? "#33241a" : owed === CLOSED ? "#ff7a5c" : CITY_INK.lamp;
      brush.words(account, [left, y, z], 2.7, colour, "left");
      brush.words(owed, [right, y, z], 2.7, colour, "right");
    });
  }
  var dispatch = {
    id: "dispatch",
    x: 16,
    z: 134,
    w: 30,
    d: 24,
    h: 54,
    marker: [31, 50, 131],
    draw(brush, debt) {
      const { x, z, w, d, h } = dispatch;
      const end = x + w;
      const middle = x + w / 2;
      const body = { x, z, w, d, to: 46 };
      brush.box(body, "steel");
      brush.windows({ ...body, from: 26, to: 40 }, 0.6);
      brush.box({ x: x - 3, z: z - 3, w: w + 6, d: d + 3, from: 46, to: h }, "blue");
      brush.fill(frontOf(x - 2, 47.6, end + 2, 52, z - 3), "#bfe0ee");
      brush.fill(sideOf(x - 3, z - 2, 47.6, z + d - 1, 52), "#ffd0a0");
      for (let at = x - 2; at <= end + 2; at += 4.25) {
        brush.line([at, 47.6, z - 3], [at, 52, z - 3], "#22344f", 0.35);
      }
      brush.shield(x, z, d, 14, 42);
      brush.clutter(x, z, w, d, h);
      const mast = z + d / 2;
      brush.pole([middle, h, mast], 20, 0.7, CITY_INK.dark);
      const blue = "#7db8f0";
      const sign = z - 0.2;
      brush.fill(frontOf(x + 0.5, 39.6, end - 0.5, 44.8, sign), CITY_INK.darkest);
      brush.outline(frontOf(x + 1, 40.1, end - 1, 44.3, sign), blue, 2);
      brush.words("Hartmann-Valois", [middle, 40.95, sign], 3.3, blue);
      brush.glow([middle, 42.2, sign], 21.75, blue, 0.28);
      drawBoard(brush, middle, z - 0.5, debt);
      brush.glow([middle, 24, z], 22, CITY_INK.lampGlow, 0.22);
      brush.fill(frontOf(middle - 6, 0, middle + 6, 8, z), CITY_INK.lamp);
      brush.line([middle, 0, z], [middle, 8, z], "#482c33", 0.5);
      brush.glow([middle, 0, z - 4], 16, "#8fc4ff", 0.4, 0.45);
    }
  };
  var SURVEY = {
    x: 75,
    z: 120,
    hall: { radius: 19, to: 8 },
    terrace: { radius: 20.5, to: 9.6 },
    collar: { radius: 14.6, to: 12.4 },
    dome: 14
  };
  var CRYSTALS = [
    [4, 5, 6, "#8a5a50"],
    [-5, 3, 8, "#5f4058"],
    [0, -2, 5, "#c9561f"],
    [6, -4, 4, "#f2a154"],
    [-7, -4, 3.6, "#c9b1f5"]
  ];
  function drawSurveyHall(brush) {
    const { x, z, hall, terrace, collar } = SURVEY;
    brush.drum(x, z, hall.radius, 0, hall.to, "steel");
    const panes = 60;
    for (const [low, high] of [
      [1.2, 3.4],
      [4.6, 6.4]
    ]) {
      for (let pane = 0; pane < panes; pane++) {
        const colour = brush.chance() < 0.75 ? CITY_INK.lamp : CITY_INK.windowDark;
        const start = (pane + 0.14) / panes;
        brush.pane([x, low, z], hall.radius + 0.05, high, start, (pane + 0.86) / panes, colour);
      }
    }
    const pillars = 12;
    const out = hall.radius + 1.3;
    for (let pillar = 0; pillar < pillars; pillar++) {
      const start = pillar / pillars - 9e-3;
      const angle = start * 2 * Math.PI;
      const [across, along] = [Math.cos(angle), Math.sin(angle)];
      if (x * across + z * along + out < 0) {
        const edge = (radius, y) => project(x + radius * across, y, z + radius * along);
        const inner = hall.radius;
        brush.fill(
          [edge(inner, 0), edge(out, 0), edge(out, hall.to), edge(inner, hall.to)],
          "#c07a58"
        );
      }
      brush.pane([x, 0, z], out, hall.to, start, start + 0.018, "#6f5a66");
    }
    brush.drum(x, z, terrace.radius, hall.to, terrace.to, "pale");
    brush.fill(ringOf(x, terrace.to, z, terrace.radius - 0.8, 60), "#8f6f6c");
    const plates = 24;
    const inside = collar.radius + 0.6;
    const outside = terrace.radius - 1.4;
    for (let plate = 0; plate < plates; plate++) {
      const at = (part, radius) => {
        const angle = (plate + part) / plates * 2 * Math.PI;
        return [x + radius * Math.cos(angle), terrace.to, z + radius * Math.sin(angle)];
      };
      if (plate >= 11 && plate <= 16) {
        const panel = [at(0.1, inside), at(0.9, inside), at(0.9, outside), at(0.1, outside)];
        brush.fill(
          panel.map((corner) => project(...corner)),
          plate % 3 ? "#4d79a8" : "#6f9cc8"
        );
      } else {
        brush.line(at(0, inside), at(0, outside), "#6e5254", 0.2);
      }
    }
    brush.drum(x, z, collar.radius, terrace.to, collar.to, "steel");
    for (let light = 0; light < 40; light++) {
      const start = (light + 0.12) / 40;
      const low = terrace.to + 0.9;
      brush.pane([x, low, z], collar.radius + 0.05, low + 1, start, start + 0.019, "#d9c8ff");
    }
  }
  var survey = {
    id: "survey",
    x: SURVEY.x - SURVEY.terrace.radius,
    z: SURVEY.z - SURVEY.terrace.radius,
    w: 2 * SURVEY.terrace.radius,
    d: 2 * SURVEY.terrace.radius,
    h: 20,
    solid: [0, 20].flatMap((y) => circleOf(SURVEY.x, y, SURVEY.z, SURVEY.terrace.radius)),
    marker: [75, 21, 109],
    drawGround(brush) {
      brush.fill(ringOf(SURVEY.x, 0, SURVEY.z, 25, 60), "#7a4a48");
      brush.fill(ringOf(SURVEY.x, 0, SURVEY.z, 24, 60), "#94594f");
    },
    draw(brush) {
      const { context } = brush;
      drawSurveyHall(brush);
      const { x, z, dome: radius } = SURVEY;
      const y = SURVEY.collar.to;
      brush.fill(ringOf(x, y, z, radius), "#7f6a86");
      for (const [across2, along, height, colour] of CRYSTALS) {
        const [left, near] = [x + across2, z + along];
        const tip = project(left + 0.5, y + height, near);
        const foot = project(left - 3.2, y, near);
        brush.fill([foot, project(left + 3.2, y, near), tip], mix(colour, CITY_INK.dark, 0.35));
        brush.fill([foot, project(left - 0.4, y, near - 1), tip], colour);
      }
      const rings = Array.from({ length: 10 }, (_, step) => {
        const angle = step / 9 * (Math.PI / 2);
        return ringOf(x, y + radius * Math.sin(angle), z, radius * Math.cos(angle));
      });
      const shell = outlineOf(rings.flat());
      const across = shell.map((point) => point.x);
      const glass = context.createLinearGradient(Math.min(...across), 0, Math.max(...across), 0);
      glass.addColorStop(0, "rgba(255,214,160,.62)");
      glass.addColorStop(0.35, "rgba(190,200,235,.2)");
      glass.addColorStop(1, "rgba(60,50,100,.5)");
      brush.path(shell);
      context.fillStyle = glass;
      context.fill();
      context.strokeStyle = "rgba(233,220,198,.55)";
      context.lineWidth = 2;
      for (const rib of [-0.75, -0.3, 0.3, 0.75]) {
        context.beginPath();
        for (let step = 0; step <= 16; step++) {
          const angle = Math.PI / 2 * (step / 16);
          const out = radius * Math.cos(angle);
          const nearer = out * Math.sqrt(1 - rib * rib);
          const point = project(x + out * rib, y + radius * Math.sin(angle), z - nearer);
          if (step) context.lineTo(point.x, point.y);
          else context.moveTo(point.x, point.y);
        }
        context.stroke();
      }
      brush.outline(shell, "#e9dcc6", 2.4);
      brush.glow([x, y + 5, z], 20, "#b79cff", 0.3);
      brush.glow([x, 0, survey.z - 4], 18, "#b79cff", 0.4, 0.45);
    }
  };
  var CITY_PLACES = [airlock, stores, dispatch, survey];

  // render/palette.ts
  var FACTION_SHADES = {
    blue: ["#7db8f0", "#3a86d6", "#245c9c"],
    red: ["#ff9c86", "#e2513f", "#a02f27"]
  };
  var SIDE_SHADES = {
    ...FACTION_SHADES,
    wildlife: ["#8d6a80", "#5f4058", "#3b2638"]
  };
  var MARK_INK = {
    blue: FACTION_SHADES.blue[1],
    red: FACTION_SHADES.red[1],
    wildlife: "#c79bb8"
  };
  var UNIT_INK = {
    dark: "#403a32",
    stone: "#7d7568",
    mid: "#6b6458",
    light: "#e9e4d8",
    pale: "#d8d1c3",
    track: "#3b3731",
    /** Brighter than in the art set, so that tracks and wheels are seen to turn from afar. */
    tread: "#a39b8c",
    muzzle: "#5a5348",
    glass: "#d6eef8",
    skin: "#e8b98d",
    olive: "#5f6b4a",
    amber: "#f0b93a",
    load: "#c9561f",
    loadLight: "#f79a4a",
    /** Under the mark of an enemy. */
    markUnder: "#33241a"
  };

  // app/city-scout.ts
  var AT = { x: -60.5, z: 92.5 };
  var HEADING = -32 * Math.PI / 180;
  var AHEAD = [Math.cos(HEADING), Math.sin(HEADING)];
  var HALF_WIDTH = 2;
  var onScout = (ahead, y, aside) => [
    AT.x + AHEAD[0] * ahead - AHEAD[1] * aside,
    y,
    AT.z + AHEAD[1] * ahead + AHEAD[0] * aside
  ];
  var PARKED_SCOUT = {
    x: AT.x - 5,
    z: AT.z - 4,
    w: 10,
    solid: [-4.6, 4.8].flatMap(
      (ahead) => [-3, 3].flatMap((aside) => [onScout(ahead, 0, aside), onScout(ahead, 3.4, aside)])
    )
  };
  var HULL = [
    [-4.6, 1.3],
    [4.2, 1.3],
    [4.9, 2.2],
    [4.3, 3.1],
    [-4.6, 3.4]
  ];
  var CABIN = [
    [-2.8, 3.2],
    [2.9, 3.1],
    [1.5, 4.8],
    [-2.4, 5]
  ];
  function facesViewer(face) {
    let area = 0;
    face.forEach(({ x, y }, index) => {
      const next = face[(index + 1) % face.length];
      if (next) area += x * next.y - next.x * y;
    });
    return area < 0;
  }
  function drawPart(brush, outline, half, side, edges) {
    brush.fill(
      outline.map(([ahead, y]) => project(...onScout(ahead, y, -half))),
      side
    );
    outline.forEach(([ahead, y], index) => {
      const next = outline[(index + 1) % outline.length];
      if (!next) return;
      const face = [
        onScout(ahead, y, -half),
        onScout(ahead, y, half),
        onScout(next[0], next[1], half),
        onScout(next[0], next[1], -half)
      ].map((corner) => project(...corner));
      if (facesViewer(face)) brush.fill(face, edges[index] ?? side);
    });
  }
  function drawWheel(brush, ahead, aside) {
    const circle = (radius, at) => Array.from({ length: 20 }, (_, corner) => {
      const angle = corner / 20 * 2 * Math.PI;
      const [along, up] = [radius * Math.cos(angle), radius * Math.sin(angle)];
      return project(...onScout(ahead + along, 1.4 + up, at));
    });
    brush.fill(outlineOf([...circle(1.4, aside), ...circle(1.4, aside + 1)]), CITY_INK.dark);
    brush.fill(circle(1.4, aside), UNIT_INK.dark);
    brush.fill(circle(0.7, aside), UNIT_INK.stone);
  }
  function drawParkedScout(brush) {
    const [light, middle, dark] = FACTION_SHADES.blue;
    for (const ahead of [-2.9, 2.9]) drawWheel(brush, ahead, HALF_WIDTH);
    drawPart(brush, HULL, HALF_WIDTH, middle, [dark, dark, dark, light, dark]);
    for (const aside of [-1.4, 1.4]) {
      const lamp = project(...onScout(4.7, 2.5, aside));
      brush.disc(lamp.x, lamp.y, 0.35 * lamp.scale, UNIT_INK.light);
    }
    for (const ahead of [-2.9, 2.9]) drawWheel(brush, ahead, -HALF_WIDTH - 1);
    drawPart(brush, CABIN, HALF_WIDTH - 0.3, middle, [dark, "#bfe0ee", light, dark]);
    const [x, , z] = onScout(-0.6, 0, 0);
    brush.drum(x, z, 1.4, 4.8, 6, "blue");
    brush.line(onScout(0.6, 5.5, 0), onScout(4.4, 5.5, 0), UNIT_INK.dark, 0.4);
    brush.line(onScout(-4.1, 3.4, 1.4), onScout(-4.1, 8.4, 1.4), UNIT_INK.dark, 0.14);
  }

  // app/city-drawing.ts
  var HALF = CITY_MAX_WIDTH / 2;
  var WHOLE = { left: -HALF, top: 0, right: HALF, bottom: CITY_HEIGHT };
  var SEED = 11;
  var TURN2 = 2 * Math.PI;
  var PLACED = [
    [-140, 84, 30, 30, 34, "plum"],
    [-156, 118, 34, 26, 52, "steel"],
    [-182, 100, 34, 30, 44, "brick"],
    [-224, 96, 36, 32, 60, "steel"],
    [-264, 108, 36, 32, 48, "plum"],
    [104, 92, 32, 26, 42, "plum"],
    [100, 122, 34, 26, 30, "brick"],
    [144, 100, 34, 34, 50, "steel"],
    [186, 94, 36, 32, 58, "brick"],
    [228, 108, 36, 32, 44, "steel"],
    [-62, 162, 38, 18, 34, "brick", true],
    [-16, 168, 26, 18, 27, "steel"],
    [52, 160, 24, 22, 38, "brick"],
    [82, 164, 30, 22, 50, "plum"],
    [120, 160, 40, 22, 34, "steel"],
    [167, 162, 34, 22, 52, "brick"],
    [209, 160, 36, 22, 40, "plum"],
    [253, 162, 38, 22, 62, "steel"],
    [299, 160, 34, 22, 44, "brick"],
    [-104, 160, 36, 22, 42, "plum"],
    [-150, 160, 38, 22, 56, "brick"],
    [-194, 162, 36, 22, 38, "steel"],
    [-238, 160, 36, 22, 60, "plum"],
    [-282, 162, 36, 22, 46, "brick"],
    [-326, 160, 36, 22, 54, "steel"]
  ];
  var ROWS = [
    [202, 26, 58],
    [246, 30, 66],
    [300, 36, 80],
    [370, 40, 104]
  ];
  var ROW_TONES = ["plum", "brick", "steel", "plum", "pale"];
  function planTowers() {
    const towers = PLACED.map(([x, z, w, d, h, tone, plain = false], seed) => {
      return { x, z, w, d, h, tone, plain, seed };
    });
    const random = createRandom(SEED);
    const between = (low, high) => low + nextFloat(random) * (high - low);
    for (const [distance, low, high] of ROWS) {
      const reach = distance * 1.95;
      let x = -reach;
      while (x < reach) {
        const w = between(20, 38);
        const z = distance + between(-5, 5);
        const h = between(low, high);
        const tone = ROW_TONES[nextInt(random, ROW_TONES.length)] ?? "plum";
        const inGap = distance < 240 && Math.abs(x + w / 2 - 8) <= 13;
        if (!inGap) towers.push({ x, z, w, d: 24, h, tone, lit: 0.5, seed: towers.length });
        x += w + between(5, 12);
      }
    }
    return towers.sort(farToNear);
  }
  var BACK_FROM = 158;
  var TOWERS = planTowers();
  var BACK_TOWERS = TOWERS.filter(({ z }) => z >= BACK_FROM);
  var NEAR_TOWERS = TOWERS.filter(({ z }) => z < BACK_FROM);
  var FAILING = [
    { x: -35, y: 29.6, z: 162, every: 9, ahead: 5 },
    { x: -86, y: 18, z: 160, every: 13, ahead: 7 },
    { x: 90, y: 29.6, z: 164, every: 11, ahead: 4.5 },
    { x: 67, y: 14.4, z: 160, every: 8, ahead: 6 },
    { x: 5, y: 10.6, z: 168, every: 14, ahead: 12 },
    { x: -22, y: 34, z: 246, every: 10, ahead: 0.5 }
  ];
  var FAILURE = "0110100011000010";
  var FAILURE_STEP = 0.14;
  function isWindowLit(index, seconds) {
    const failing = FAILING[index % FAILING.length];
    if (!failing) return true;
    const since = (seconds + failing.ahead) % failing.every;
    return FAILURE[Math.floor(since / FAILURE_STEP)] !== "0";
  }
  function windowNear({ x, y, z }) {
    const tower = TOWERS.find((one) => Math.abs(one.z - z) <= 5 && one.x < x && one.x + one.w > x);
    if (!tower) throw new Error(`no tower at ${x}, ${z}`);
    const { across, up, left, low } = WINDOW_GRID;
    const column = Math.floor((x - tower.x - left) / across);
    const row = Math.round((y - 1 - low) / up);
    return [tower.x + left + Math.max(column, 0) * across, 1 + low + row * up, tower.z];
  }
  var FAILING_AT = FAILING.map(windowNear);
  function drawTower(brush, tower) {
    const { x, z, w, d, h, tone, lit } = tower;
    brush.seed(tower.seed);
    const stepped = !tower.plain && h > 26 && brush.chance() < 0.6;
    const to = stepped ? h * 0.7 : h;
    if (x <= 0) brush.shield(x, z, d, to * 0.35, to);
    const body = { x, z, w, d, to };
    brush.box(body, tone);
    const failing = FAILING_AT.find(([at, , depth]) => depth === z && at > x && at < x + w);
    brush.windows({ ...body, from: 1 }, lit, failing);
    for (let y = 9; y < to - 6; y += 11.4) brush.ledge(x, w, y, z, tone);
    if (stepped) {
      const upper = { x: x + w * 0.18, z: z + d * 0.25, w: w * 0.64, d: d * 0.75, from: to, to: h };
      brush.box(upper, tone);
      brush.windows(upper, lit);
      brush.clutter(upper.x, upper.z, upper.w, upper.d, h);
    } else {
      brush.clutter(x, z, w, d, h);
    }
    if (x > 0) brush.shield(x, z, d, to * 0.35, to);
  }
  function isSeen({ x, z, w, d, h }, { left, right }) {
    const across = [x - 6, x + w + 3].flatMap(
      (edge) => [z, z + d].flatMap((depth) => [project(edge, 0, depth).x, project(edge, h + 12, depth).x])
    );
    return Math.max(...across) > left && Math.min(...across) < right;
  }
  var STAR = { x: -500, y: 78, radius: 78 };
  var HILLS = [
    [-1700, 88],
    [-1350, 70],
    [-1e3, 78],
    [-760, 92],
    [-560, 70],
    [-330, 90],
    [-120, 72],
    [90, 90],
    [330, 66],
    [600, 88],
    [860, 70],
    [1200, 90],
    [1450, 72],
    [1700, 86]
  ];
  var AIR = { x: -6, z: 97, radius: 11.5, height: 6 };
  var PAVED = 270;
  function drawSky(brush) {
    const { context } = brush;
    const sky = context.createLinearGradient(0, -20, 0, 130);
    sky.addColorStop(0, "#5a2a44");
    sky.addColorStop(0.6, "#b04a3c");
    sky.addColorStop(1, "#f2a058");
    context.fillStyle = sky;
    context.fillRect(-HALF, 0, CITY_MAX_WIDTH, 200);
    brush.disc(STAR.x, STAR.y, STAR.radius * 1.44, "rgba(255,180,106,.4)");
    brush.disc(STAR.x, STAR.y, STAR.radius, "#ffd08a");
    const hills = HILLS.map(([x, y]) => ({ x, y }));
    brush.fill([{ x: -HALF, y: 240 }, ...hills, { x: HALF, y: 240 }], "#a34d3e");
  }
  function drawGround(brush) {
    const { context } = brush;
    const ground = context.createLinearGradient(0, 100, 0, CITY_HEIGHT);
    ground.addColorStop(0, "#c0634a");
    ground.addColorStop(0.4, "#9a5448");
    ground.addColorStop(1, "#84483f");
    context.fillStyle = ground;
    context.fillRect(-HALF, 118, CITY_MAX_WIDTH, CITY_HEIGHT);
    const joint = "rgba(60,28,34,.28)";
    for (let z = 60; z < 160; z += 6) brush.line([-PAVED, 0, z], [PAVED, 0, z], joint, 0.16);
    for (let x = -PAVED; x <= PAVED; x += 6) brush.line([x, 0, 56], [x, 0, 160], joint, 0.16);
    const { x: middle, z: depth } = AIR;
    for (const [radius, colour] of [
      [33, "#a8624f"],
      [31.6, "#8d5047"],
      [24, "#a05c4d"]
    ]) {
      brush.fill(ringOf(middle, 0, depth, radius, 60), colour);
    }
    for (let ray = 0; ray < 24; ray++) {
      const angle = ray / 24 * TURN2;
      const at = (radius) => [
        middle + radius * Math.cos(angle),
        0,
        depth + radius * Math.sin(angle)
      ];
      brush.line(at(16), at(24), "#7a443f", 0.25);
    }
    brush.fill(topOf(-PAVED, 60, PAVED, 70, 0), "#5e363c");
    for (let x = -PAVED; x < PAVED; x += 8) brush.fill(topOf(x, 64.7, x + 4, 65.3, 0), "#d9a066");
  }
  function drawShadows(brush) {
    const { context } = brush;
    const boxOf = ({ x, z, w, d, h }) => [x, x + w].flatMap(
      (across) => [z, z + d].flatMap((along) => [
        [across, 0, along],
        [across, h, along]
      ])
    );
    const plant = [0, AIR.height].flatMap((y) => circleOf(AIR.x, y, AIR.z, AIR.radius));
    const solids = [
      ...TOWERS.filter(({ z }) => z < 200).map(boxOf),
      ...CITY_PLACES.map((place) => place.solid ?? boxOf(place)),
      plant,
      PARKED_SCOUT.solid
    ];
    context.beginPath();
    for (const solid of solids) {
      const fallen = solid.map(([x, y, z]) => project(x + y * 0.85, 0, z + y * 0.24));
      outlineOf(fallen).forEach(({ x, y }, index) => {
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.closePath();
    }
    context.fillStyle = "rgba(38,14,32,.5)";
    context.fill("nonzero");
  }
  function drawHaze({ context }, z, strength) {
    const bottom = project(0, 0, z).y + 20;
    const height = 350;
    const haze = context.createLinearGradient(0, bottom - height, 0, bottom);
    haze.addColorStop(0, "rgba(226,120,74,0)");
    haze.addColorStop(0.75, `rgba(226,120,74,${strength})`);
    haze.addColorStop(1, "rgba(226,120,74,0)");
    context.fillStyle = haze;
    context.fillRect(-HALF, bottom - height, CITY_MAX_WIDTH, height);
  }
  var HAZES = [
    [335, 0.5],
    [275, 0.42],
    [226, 0.36],
    [190, 0.3]
  ];
  var NEAREST_HAZE = [160, 0.16];
  var TRACK = { y: 24, z: 154, half: 330 };
  function drawTrack(brush) {
    const { y, z, half } = TRACK;
    for (let x = -300; x <= 300; x += 30) {
      if (x !== 30) brush.box({ x: x - 1, z: z + 1, w: 2, d: 2, to: y - 1 }, "steel");
    }
    brush.box({ x: -half, z, w: 2 * half, d: 4, from: y - 1.4, to: y }, "steel");
  }
  function drawBillboard(brush) {
    const [x, end, z] = [-62, -24, 160];
    for (const post of [-56, -30]) brush.line([post, 34, z], [post, 44, z], CITY_INK.dark, 0.8);
    brush.fill(frontOf(x, 42, end, 57, z), "#22344f");
    brush.fill(frontOf(x + 0.8, 42.8, end - 0.8, 56.2, z), "#3a86d6");
    const bubble = project(-28.6, 46.4, z);
    brush.disc(bubble.x, bubble.y, 2.6 * bubble.scale, "#7db8f0");
    brush.words("Breathe easy.", [x + 2.4, 50.4, z], 4.2, "#e9e9e9", "left");
    brush.words("Pay monthly.", [x + 2.4, 45, z], 3.4, "#cfe4f2", "left", 500);
    brush.glow([-43, 49, z], 24, "#4a9cf0", 0.3);
  }
  var CRATES_LEFT = [
    [-45, 122, 0, "blue"],
    [-45, 116, 0, "blue"],
    [-45, 116, 3, "brick"]
  ];
  var CRATES_RIGHT = [
    [-1, 137, 0, "brick"],
    [-1, 137, 3, "pale"],
    [6.2, 135, 0, "blue"],
    [6.2, 135, 3, "blue"],
    [-1, 129, 0, "pale"],
    [6.2, 127, 0, "brick"]
  ];
  function drawCrates(brush, crates) {
    for (const [x, z, y, tone] of crates) {
      brush.box({ x, z, w: 6.4, d: 3, from: y, to: y + 3 }, tone);
      for (let rib = 1; rib < 6; rib++) {
        const at = x + rib * 1.07;
        brush.line([at, y + 0.3, z], [at, y + 2.7, z], "rgba(29,14,18,.45)", 0.14);
      }
    }
  }
  function drawAirPlant(brush) {
    const { x, z, radius, height } = AIR;
    brush.fill(ringOf(x, 0.05, z, radius + 5), "#7a4a48");
    brush.fill(ringOf(x, 0.1, z, radius + 4), "#94594f");
    brush.drum(x, z, radius, 0, height, "blue");
    for (let pane = 1; pane < 40; pane += 2) {
      const start = (pane + 0.1) / 40;
      brush.pane([x, 1.2, z], radius + 0.05, 4.2, start, start + 0.02, "#8fdcf0");
    }
  }
  var STALLS = [
    [20, 112, "#3a86d6", "#e9dcc6"],
    [30, 112, "#e07b3c", "#e9dcc6"],
    [22, 101, "#c9561f", "#f0c08a"],
    [33, 99, "#3a86d6", "#bfe0ee"],
    [24, 90, "#7a5a8a", "#e9dcc6"],
    [36, 86, "#e07b3c", "#e9dcc6"],
    [-34, 104, "#e07b3c", "#e9dcc6"],
    [-33.5, 93.5, "#3a86d6", "#e9dcc6"],
    [-33, 83, "#c9561f", "#f0c08a"]
  ];
  var STALL_WIDTH = 7;
  function drawStall(brush, [x, z, one, other]) {
    const end = x + STALL_WIDTH;
    for (const post of [x, end]) brush.line([post, 0, z], [post, 3.6, z], CITY_INK.dark, 0.3);
    brush.fill(frontOf(x + 0.4, 0, end - 0.4, 1.4, z), "#54303a");
    brush.glow([x + STALL_WIDTH / 2, 1, z - 1], 7, CITY_INK.lampGlow, 0.6, 0.6);
    for (let stripe = 0; stripe < 5; stripe++) {
      const left = x + stripe * STALL_WIDTH / 5;
      const right = left + STALL_WIDTH / 5;
      const colour = stripe % 2 ? one : other;
      const ridge = [project(right, 5, z + 2), project(left, 5, z + 2)];
      brush.fill([project(left, 3.4, z - 1), project(right, 3.4, z - 1), ...ridge], colour);
      brush.fill(
        [...ridge, project(left, 3.6, z + 5), project(right, 3.6, z + 5)],
        mix(colour, CITY_INK.dark, 0.35)
      );
    }
  }
  var LAMP_POSTS = [
    [-24, 78],
    [12, 78],
    [46, 78],
    [-58, 78],
    [50, 98],
    [-28, 112],
    [10, 116]
  ];
  function drawLampPosts(brush) {
    for (const [x, z] of LAMP_POSTS) {
      brush.line([x, 0, z], [x, 9, z], CITY_INK.dark, 0.4);
      brush.glow([x, 9, z], 5, CITY_INK.lamp, 0.9);
      brush.glow([x, 0, z], 9, CITY_INK.lampGlow, 0.35, 0.45);
    }
    brush.cable([12, 9, 78], [46, 9, 78], 2, 12);
    brush.cable([-24, 9, 78], [-58, 9, 78], 2, 12);
    brush.cable([50, 9, 98], [10, 9, 116], 2, 14);
  }
  function drawPole(brush) {
    const top = [AIR.x, 14, AIR.z];
    brush.line([AIR.x, AIR.height, AIR.z], top, CITY_INK.dark, 0.5);
    brush.cable([-24, 9, 78], top, 2, 9);
    brush.cable([12, 9, 78], top, 2, 9);
    brush.cable([-28, 9, 112], top, 2, 8);
    brush.cable([10, 9, 116], top, 2, 8);
  }
  function drawRays({ context }) {
    const light = context.createRadialGradient(STAR.x, STAR.y, STAR.radius, STAR.x, STAR.y, 1500);
    light.addColorStop(0, "rgba(255,170,90,0)");
    light.addColorStop(0.12, "rgba(255,170,90,.17)");
    light.addColorStop(1, "rgba(255,150,80,0)");
    context.save();
    context.globalCompositeOperation = "lighter";
    context.fillStyle = light;
    for (const [from, to] of [
      [0.3, 0.42],
      [0.55, 0.62],
      [0.74, 0.95],
      [1.2, 1.32]
    ]) {
      context.beginPath();
      context.moveTo(STAR.x, STAR.y);
      context.arc(STAR.x, STAR.y, 1500, from, to);
      context.closePath();
      context.fill();
    }
    context.restore();
  }
  function drawVignette({ context }) {
    const shade = context.createLinearGradient(0, 640, 0, CITY_HEIGHT);
    shade.addColorStop(0, "rgba(29,14,18,0)");
    shade.addColorStop(1, "rgba(29,14,18,.55)");
    context.fillStyle = shade;
    context.fillRect(-HALF, 640, CITY_MAX_WIDTH, CITY_HEIGHT - 640);
  }
  var ON_SQUARE = [
    ...NEAR_TOWERS.map((tower) => ({
      ...tower,
      draw: (brush, _debt, seen) => {
        if (isSeen(tower, seen)) drawTower(brush, tower);
      }
    })),
    ...CITY_PLACES.map((place, index) => ({
      x: place.x,
      z: place.z,
      w: place.w,
      draw: (brush, debt) => {
        brush.seed(100 + index);
        place.draw(brush, debt);
      }
    })),
    ...STALLS.map((stall) => ({
      x: stall[0],
      z: stall[1],
      w: STALL_WIDTH,
      draw: (brush) => drawStall(brush, stall)
    })),
    { x: -45, z: 116, w: 6.4, draw: (brush) => drawCrates(brush, CRATES_LEFT) },
    { x: -1, z: 126, w: 13.6, draw: (brush) => drawCrates(brush, CRATES_RIGHT) },
    { ...PARKED_SCOUT, draw: drawParkedScout },
    { x: AIR.x - AIR.radius, z: AIR.z, w: 2 * AIR.radius, draw: drawAirPlant }
  ].sort(farToNear);
  var TRAM = { cars: 3, length: 13.6, step: 14.5, speed: 13 };
  function drawTram(brush, seconds) {
    const { y, z, half } = TRACK;
    const round = 2 * half + TRAM.cars * TRAM.step;
    for (const ahead of [0, round / 2]) {
      const front = -half + (seconds * TRAM.speed + ahead) % round;
      for (let car = 0; car < TRAM.cars; car++) {
        const x = front - car * TRAM.step;
        brush.box({ x, z, w: TRAM.length, d: 4, from: y + 0.3, to: y + 5 }, "blue");
        for (let pane = 0; pane < 5; pane++) {
          const left = x + 0.8 + pane * 2.5;
          brush.fill(frontOf(left, y + 2.2, left + 1.9, y + 4.2, z), "#ffe0a0");
        }
      }
    }
  }
  function drawFan(brush, seconds) {
    const { x, z, radius, height } = AIR;
    const { context } = brush;
    const opening = radius - 1.2;
    context.save();
    brush.path(ringOf(x, height, z, opening));
    context.clip();
    brush.fill(ringOf(x, height, z, opening), "#17212f");
    brush.glow([x, height, z], 12, "#4ab8e0", 0.4, 0.5);
    const blades = 5;
    for (let blade = 0; blade < blades; blade++) {
      const angle = seconds * 0.7 + blade / blades * TURN2;
      const at = (turn, out) => project(x + out * Math.cos(angle + turn), height + 0.1, z + out * Math.sin(angle + turn));
      const tip = radius - 1.8;
      brush.fill([at(0, 2), at(0.12, tip), at(0.5, tip), at(0.75, 2)], "#557eae");
    }
    brush.fill(ringOf(x, height + 0.4, z, 2.6, 20), "#c9a48c");
    brush.fill(ringOf(x - 0.4, height + 0.6, z, 1.7, 20), "#f0ae74");
    drawPole(brush);
    drawRays(brush);
    drawVignette(brush);
    context.restore();
  }
  var STEAM = {
    left: [[-90, 42, 170, 0]],
    right: [[66, 38, 170, 0.7]]
  };
  var PUFFS = 5;
  function drawSteam({ context }, outlets, seconds) {
    for (const [x, y, z, ahead] of outlets) {
      for (let puff = 0; puff < PUFFS; puff++) {
        const age = (seconds * 0.16 + puff / PUFFS + ahead) % 1;
        const at = project(x + age * 7, y + age * 15, z);
        const reach = (2 + age * 6) * at.scale;
        const cloud = context.createRadialGradient(at.x, at.y, 0, at.x, at.y, reach);
        cloud.addColorStop(0, "#f0c8a8");
        cloud.addColorStop(1, "#f0c8a800");
        context.globalAlpha = 0.42 * Math.sin(age * Math.PI);
        context.fillStyle = cloud;
        context.fillRect(at.x - reach, at.y - reach, 2 * reach, 2 * reach);
      }
    }
    context.globalAlpha = 1;
  }
  function areaRound(points, room) {
    const projected = points.map((point) => project(...point));
    const across = projected.map(({ x }) => x);
    const down = projected.map(({ y }) => y);
    return {
      left: Math.max(Math.min(...across) - room, WHOLE.left),
      top: Math.max(Math.min(...down) - room, WHOLE.top),
      right: Math.min(Math.max(...across) + room, WHOLE.right),
      bottom: Math.min(Math.max(...down) + room, WHOLE.bottom)
    };
  }
  var steamLayer = (id) => ({
    id: `steam-${id}`,
    // The last puff is 7 metres to the right, 15 metres up and 8 metres wide.
    area: areaRound(
      STEAM[id].flatMap(([x, y, z]) => [
        [x - 8, y - 3, z],
        [x + 15, y + 23, z]
      ]),
      4
    ),
    moves: true,
    draw: (brush, { seconds }) => drawSteam(brush, STEAM[id], seconds)
  });
  var windowLayers = FAILING_AT.map((at, index) => {
    const [x, y, z] = at;
    return {
      id: `window-${index}`,
      area: areaRound([at, [x + 1.7, y + 1.9, z]], 2),
      moves: true,
      draw(brush, { seconds }) {
        const { context } = brush;
        brush.window(at, isWindowLit(index, seconds));
        context.save();
        context.globalCompositeOperation = "source-atop";
        for (const [from, strength] of HAZES) if (from <= z) drawHaze(brush, from, strength);
        drawHaze(brush, ...NEAREST_HAZE);
        context.restore();
      }
    };
  });
  var back = {
    id: "back",
    area: WHOLE,
    moves: false,
    draw(brush, _moment, seen) {
      drawSky(brush);
      drawGround(brush);
      for (const place of CITY_PLACES) place.drawGround?.(brush);
      drawShadows(brush);
      let drawn = 0;
      for (const tower of BACK_TOWERS) {
        for (let haze = HAZES[drawn]; haze && tower.z < haze[0]; haze = HAZES[++drawn]) {
          drawHaze(brush, haze[0], haze[1]);
        }
        if (isSeen(tower, seen)) drawTower(brush, tower);
      }
      brush.neon("BEDS", [-80, 38, 159.8], "#ff8fb0");
      brush.neon("LOANS", [99, 45, 163.8], "#5fe0d0");
      drawBillboard(brush);
      drawHaze(brush, ...NEAREST_HAZE);
      drawTrack(brush);
    }
  };
  var tram = {
    id: "tram",
    area: areaRound(
      [
        [-TRACK.half, TRACK.y, TRACK.z],
        [TRACK.half, TRACK.y + 5, TRACK.z + 4],
        [0, TRACK.y, TRACK.z],
        [0, TRACK.y + 5, TRACK.z + 4]
      ],
      2
    ),
    moves: true,
    draw: (brush, { seconds }) => drawTram(brush, seconds)
  };
  var square = {
    id: "square",
    area: WHOLE,
    moves: false,
    draw(brush, { debt }, seen) {
      for (const thing of ON_SQUARE) thing.draw(brush, debt, seen);
      drawLampPosts(brush);
      drawPole(brush);
      brush.cable([-54, 20, 126.7], [16, 40, 134], 7);
      brush.cable([46, 44, 136], [104, 40, 100], 9);
      brush.cable([46, 38, 136], [104, 36, 96], 9);
      brush.neon("AIR", [-115, 31, 83.8], "#5fe0d0");
      brush.neon("SUITS", [109, 38, 91.8], "#ff8fb0");
      drawRays(brush);
      drawVignette(brush);
    }
  };
  var fan = {
    id: "fan",
    area: areaRound(ringOfMetres(AIR.radius), 2),
    moves: true,
    draw: (brush, { seconds }) => drawFan(brush, seconds)
  };
  function ringOfMetres(radius) {
    return [0, 1, 2, 3].map((quarter) => {
      const angle = quarter * Math.PI / 2;
      return [AIR.x + radius * Math.cos(angle), AIR.height, AIR.z + radius * Math.sin(angle)];
    });
  }
  var CITY_LAYERS = [
    back,
    ...windowLayers,
    tram,
    square,
    fan,
    steamLayer("left"),
    steamLayer("right")
  ];
  return __toCommonJS(entry_exports);
})();
