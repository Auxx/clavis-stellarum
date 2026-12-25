import {
  topOf,
  type Box,
  circleOf,
  CITY_INK,
  type CityBrush,
  frontOf,
  type Metres,
  mix,
  outlineOf,
  ringOf,
  sideOf,
} from './city-brush';
import type { CityMoment } from './city-drawing';
import type { CityText } from './city-text';
import { EYE, project, type Standing } from './perspective';

export type PlaceId = 'airlock' | 'stores' | 'dispatch' | 'survey';

/** A place the player can visit: where it is, and how it is drawn. */
export interface CityPlace extends Standing {
  readonly id: PlaceId;
  readonly d: number;
  /** How high it is, for its shadow. */
  readonly h: number;
  /** The corners that its shadow comes from, if it isn't a box. */
  readonly solid?: readonly Metres[];
  /** The point on the building that its marker shows. */
  readonly marker: Metres;
  /** Draws what lies on the ground, under the shadows. */
  drawGround?(brush: CityBrush): void;
  draw(brush: CityBrush, moment: CityMoment): void;
}

/** The player's account (D-32.2). */
const ACCOUNT = '7741';

/**
 * Airlock 4, the way out of the city for vehicles. Its gate is in the high end of a building whose
 * roof slopes down into the ground, because the way on is below it. The building is turned, so
 * that the gate faces the square and the slope shows from the side.
 */
const GATE = {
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
  depth: 7,
} as const;
const GATE_TURN = (-25 * Math.PI) / 180;
/** The way the gate looks, and the way its wall runs from left to right. */
const GATE_OUT = [Math.cos(GATE_TURN), Math.sin(GATE_TURN)] as const;
const GATE_ALONG = [-GATE_OUT[1], GATE_OUT[0]] as const;

/** A point of the airlock: metres to the right of the gate's middle, up, and into the building. */
const inGate = (right: number, y: number, back = 0): Metres => [
  GATE.x + GATE_ALONG[0] * right - GATE_OUT[0] * back,
  y,
  GATE.z + GATE_ALONG[1] * right - GATE_OUT[1] * back,
];
const gateRoof = (back: number) => GATE.height - GATE.slope * back;
const gateShape = (...points: [right: number, y: number, back?: number][]) =>
  points.map((point) => project(...inGate(...point)));

/** A point on the arch of the tunnel, from its right foot (0) over the top to its left one (1). */
function gateArch(part: number, radius: number): [right: number, y: number] {
  const foot = Math.asin(GATE.middle / radius);
  const angle = -foot + part * (Math.PI + 2 * foot);
  return [radius * Math.cos(angle), GATE.middle + radius * Math.sin(angle)];
}
const ARCH = Array.from({ length: 33 }, (_, step) => step / 32);

function drawTunnel(brush: CityBrush): void {
  const { context } = brush;
  const { radius, depth } = GATE;
  const arch = (back: number) =>
    gateShape(...ARCH.map((part) => [...gateArch(part, radius), back] as [number, number, number]));
  context.save();
  brush.path(arch(0));
  context.clip();
  brush.fill(arch(0), CITY_INK.darkest);
  // The wall at the end, with the inner door.
  brush.fill(arch(depth), '#8c3f35');
  brush.fill(
    gateShape([-5.2, 0, depth], [5.2, 0, depth], [5.2, 9, depth], [-5.2, 9, depth]),
    '#33192a',
  );
  for (const side of [-1, 1]) {
    const wing = (from: number, to: number, low: number, high: number) =>
      gateShape(
        [side * from, low, depth],
        [side * to, low, depth],
        [side * to, high, depth],
        [side * from, high, depth],
      );
    brush.fill(wing(0.15, 4.7, 0, 8.5), '#8f877a');
    brush.fill(wing(0.9, 4, 4.6, 7.4), '#bfe0ee');
    brush.fill(wing(0.15, 4.7, 1.4, 2.4), '#ffd257');
  }
  const foot = gateArch(0, radius)[0];
  brush.fill(gateShape([-foot, 0], [foot, 0], [foot, 0, depth], [-foot, 0, depth]), '#6b5148');
  for (const line of [-foot + 1, foot - 1]) {
    brush.line(inGate(line, 0), inGate(line, 0, depth), '#ffd257', 0.3);
  }
  // The rings of the tunnel, only those that turn their inside to the viewer.
  const rings = 7;
  ARCH.slice(1).forEach((end, step) => {
    const start = ARCH[step] ?? 0;
    const [right, y] = gateArch((start + end) / 2, radius);
    const [x, , z] = inGate(right, y);
    const inward = [-right * GATE_ALONG[0], GATE.middle - y, -right * GATE_ALONG[1]] as const;
    if (-x * inward[0] + (EYE - y) * inward[1] - z * inward[2] <= 0) return;
    const [a, b] = [gateArch(start, radius), gateArch(end, radius)];
    for (let ring = 0; ring < rings; ring++) {
      const [near, far] = [(ring * depth) / rings, ((ring + 1) * depth) / rings];
      const colour = mix(ring % 2 ? '#c9ae84' : '#96795c', CITY_INK.dark, ring / rings / 2);
      brush.fill(gateShape([...a, near], [...b, near], [...b, far], [...a, far]), colour);
    }
  });
  brush.glow(inGate(0, 9, depth - 1), 11, '#ffc070', 0.5);
  context.restore();
}

const airlock: CityPlace = {
  id: 'airlock',
  x: -103,
  z: 101,
  w: 50,
  d: 44,
  h: GATE.height,
  marker: inGate(0, 7.5),
  solid: [0, GATE.length].flatMap((back) =>
    [-GATE.half, GATE.half].flatMap((right) => [
      inGate(right, 0, back),
      inGate(right, gateRoof(back), back),
    ]),
  ),
  drawGround(brush) {
    // The road from the gate, in a bend to the one in front.
    const [start, bend, end] = [inGate(0, 0), inGate(0, 0, -18), [-44, 0, 69] as const];
    const lane = (part: number, aside: number): Metres => {
      const at = (axis: 0 | 2) =>
        (1 - part) ** 2 * start[axis] + 2 * part * (1 - part) * bend[axis] + part ** 2 * end[axis];
      const way = (axis: 0 | 2) =>
        (1 - part) * (bend[axis] - start[axis]) + part * (end[axis] - bend[axis]);
      const length = Math.hypot(way(0), way(2));
      return [at(0) - (way(2) / length) * aside, 0, at(2) + (way(0) / length) * aside];
    };
    const steps = Array.from({ length: 21 }, (_, step) => step / 20);
    const strip = (from: number, to: number, parts: readonly number[]) =>
      [
        ...parts.map((part) => lane(part, from)),
        ...[...parts].reverse().map((part) => lane(part, to)),
      ].map((point) => project(...point));
    brush.fill(strip(-9, 9, steps), '#7a4a48');
    brush.fill(strip(-7.8, 7.8, steps), '#5e363c');
    for (let dash = 1; dash < 19; dash += 2) {
      brush.fill(strip(-0.35, 0.35, [dash / 20, (dash + 1) / 20]), '#d9a066');
    }
  },
  draw(brush, { text }) {
    const { half, length, height, radius } = GATE;
    const low = gateRoof(length);

    // The ground that it disappears into.
    const [x, , z] = inGate(0, 0, length + 4);
    const mound = [
      [0, 15],
      [1.8, 12],
      [3, 7],
    ] as const;
    mound.forEach((_, step) => {
      const rest = mound.slice(step).flatMap(([up, out]) => ringOf(x, up, z, out));
      brush.fill(outlineOf(rest), mix('#7e463d', '#b8694c', step / mound.length));
    });

    const side = gateShape([-half, 0], [-half, 0, length], [-half, low, length], [-half, height]);
    brush.wall(side, '#e2935c', GATE.z);
    // Ribs on the long side, which make the slope easier to see.
    for (let back = 6; back < length; back += 6) {
      brush.line(inGate(-half, 0, back), inGate(-half, gateRoof(back), back), '#a45c42', 0.5);
    }
    brush.wall(
      gateShape([-half, 0], [half, 0], [half, height], [-half, height]),
      '#7d4a43',
      GATE.z,
    );
    drawTunnel(brush);

    // The frame of the gate, with warning stripes.
    ARCH.slice(1).forEach((end, step) => {
      const start = ARCH[step] ?? 0;
      const [inner, outer] = [radius, radius + 1.5];
      const piece = gateShape(
        gateArch(start, inner),
        gateArch(end, inner),
        gateArch(end, outer),
        gateArch(start, outer),
      );
      brush.fill(piece, step % 2 ? '#33241a' : '#ffd257');
    });
    brush.words(text.airlock, inGate(0, 17.2), 2.6, '#ffe0a0', 'center', 700, GATE_ALONG);
    for (const lamps of [-12.4, 12.4]) {
      const strip = (from: number, to: number, aside: number) =>
        gateShape(
          [lamps - aside, from],
          [lamps + aside, from],
          [lamps + aside, to],
          [lamps - aside, to],
        );
      brush.fill(strip(2, 14.5, 0.9), '#33192a');
      for (let y = 2.8; y < 13.5; y += 2.4) brush.fill(strip(y, y + 1.4, 0.55), CITY_INK.lamp);
    }

    // The roof: a slab that is a little wider than the walls.
    const [wide, front, thick] = [half + 1.3, -1.6, 1.5];
    const [top, end] = [gateRoof(front) + thick, low + thick];
    const slab = gateShape(
      [-wide, top, front],
      [wide, top, front],
      [wide, end, length],
      [-wide, end, length],
    );
    brush.fill(slab, '#a96b58');
    for (let back = 5; back < length; back += 6) {
      const y = gateRoof(back) + thick;
      brush.line(inGate(-wide, y, back), inGate(wide, y, back), '#84503f', 0.3);
    }
    brush.fill(
      gateShape(
        [-wide, top - thick, front],
        [-wide, low, length],
        [-wide, end, length],
        [-wide, top, front],
      ),
      '#6b3a35',
    );
    brush.fill(
      gateShape(
        [-wide, top - thick, front],
        [wide, top - thick, front],
        [wide, top, front],
        [-wide, top, front],
      ),
      '#4a2a30',
    );

    brush.glow(inGate(0, 0, -5), 19, '#ffb84a', 0.45, 0.45);
  },
};

/** The heights of the stores: the brick at the bottom, the edge of the roof and its ridge. */
const HALL = { brick: 3.6, eaves: 10.5, ridge: 14.5, sections: 3 } as const;
/** The skylights in each slope of a roof, in metres along it. */
const SKYLIGHTS = { count: 4, step: 6, length: 3.4 } as const;

/** One of the three halls of the stores, from its left edge. The middle one is open. */
function drawHall(brush: CityBrush, left: number, width: number, open: boolean): void {
  const { z, d } = stores;
  const { brick, eaves, ridge } = HALL;
  const [middle, right, back] = [left + width / 2, left + width, z + d];
  const top = project(middle, ridge, z);
  // As much roof in front of the first skylight as behind the last one.
  const margin = (d - (SKYLIGHTS.count - 1) * SKYLIGHTS.step - SKYLIGHTS.length) / 2;
  // The two slopes of the roof, the left one in the light of the star, with their skylights.
  for (const [edge, colour, seam, light] of [
    [right, '#8d5d5c', '#744a4e', '#d9ae86'],
    [left, '#d3946e', '#b0745a', '#ffe0a0'],
  ] as const) {
    const slope = (part: number, along: number): Metres => [
      edge + (middle - edge) * part,
      eaves + (ridge - eaves) * part,
      z + along,
    ];
    const piece = (from: number, to: number, near: number, far: number) =>
      [slope(from, near), slope(to, near), slope(to, far), slope(from, far)].map((point) =>
        project(...point),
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
  brush.line([middle, ridge, z], [middle, ridge, back], '#e9b088', 0.35);

  // The front: brick below, and sheets of metal up to the roof.
  const sheets = [...frontOf(left, brick, right, eaves, z).slice(0, 3), top];
  brush.fill([...sheets, project(left, eaves, z)], '#6f5561');
  for (let at = left + 1.25; at < right - 0.5; at += 1.25) {
    const under = eaves + (ridge - eaves) * (1 - Math.abs(at - middle) / (width / 2));
    brush.line([at, brick, z], [at, under, z], '#5d4552', 0.12);
  }
  brush.fill(frontOf(left, 0, right, brick, z), '#96543f');
  for (let y = 0.9; y < brick; y += 0.9) {
    brush.line([left, y, z], [right, y, z], '#7d4436', 0.1);
  }
  // The edge of the roof.
  brush.line([left, eaves, z], [middle, ridge, z], '#e9b088', 0.55);
  brush.line([middle, ridge, z], [right, eaves, z], '#a9705e', 0.55);

  // The gate, with a door and a window beside it.
  const [gate, end, high] = [left + 2, left + 9.6, 7.4];
  brush.fill(frontOf(gate - 0.5, 0, end + 0.5, high + 0.5, z), '#33192a');
  if (open) {
    brush.fill(frontOf(gate, 0, end, high, z), '#ffcf80');
    // Shelves with goods.
    for (const y of [0, 2.2, 4.4]) {
      for (let box = 0; box < 5; box++) {
        const at = gate + 0.4 + box * 1.42;
        const goods =
          ['#3a86d6', '#7a4a48', '#c9764a'][Math.floor(brush.chance() * 3)] ?? '#7a4a48';
        brush.fill(frontOf(at, y + 0.2, at + 1.15, y + 1.2 + brush.chance() * 0.6, z), goods);
      }
      brush.line([gate, y + 0.1, z], [end, y + 0.1, z], '#7a4a48', 0.2);
    }
    // The shutter, rolled up.
    brush.fill(frontOf(gate, high - 1, end, high, z), '#8f877a');
  } else {
    brush.fill(frontOf(gate, 0, end, high, z), '#8f877a');
    for (let y = 0.8; y < high; y += 0.8) {
      brush.line([gate, y, z], [end, y, z], '#6b6458', 0.16);
    }
    brush.fill(frontOf(gate, 0, end, 0.7, z), '#ffd257');
  }
  brush.fill(frontOf(right - 3.9, 0, right - 2.1, 3.3, z), '#2f5f98');
  brush.fill(frontOf(right - 4.2, 5.4, right - 1.6, 7, z), CITY_INK.lamp);
}

/** The stores: a warehouse of three halls side by side, with a yard in front. */
const stores: CityPlace = {
  id: 'stores',
  x: -49,
  z: 127,
  w: 45,
  d: 26,
  h: 13,
  marker: [-28.7, 4, 127],
  drawGround(brush) {
    const { x, z, w } = stores;
    const [near, end] = [z - 9, x + w];
    brush.fill(topOf(x, near, end, z, 0), '#6b4247');
    for (let line = 0; line <= HALL.sections; line++) {
      const at = x + (line * w) / HALL.sections;
      brush.line([at, 0, near], [at, 0, z], '#e9dcc6', 0.3);
    }
  },
  draw(brush, { text }) {
    const { x, z, w, d } = stores;
    const { eaves, sections } = HALL;
    const end = x + w;
    brush.wall(sideOf(end, z, 0, z + d, eaves), '#4a2c38', z);
    for (let along = 4; along < d - 3; along += 5) {
      brush.fill(sideOf(end, z + along, 5, z + along + 2.6, 7), CITY_INK.lamp);
    }
    const width = w / sections;
    for (let section = 0; section < sections; section++) {
      drawHall(brush, x + section * width, width, section === 1);
    }
    const middle = x + w / 2;
    brush.words(text.stores, [middle, 9.2, z], 2.5, '#ffe0a0');
    brush.glow([-28.7, 0, z - 4], 15, CITY_INK.lampGlow, 0.5, 0.45);
  },
};

/** Accounts and what they owe, the player's among them (AC-HUB-001.2). */
function drawBoard(
  brush: CityBrush,
  middle: number,
  z: number,
  debt: number,
  text: CityText,
): void {
  const [left, right] = [middle - 11.4, middle + 11.4];
  brush.fill(frontOf(middle - 13.5, 12.6, middle + 13.5, 37, z + 0.1), '#33192a');
  brush.fill(frontOf(middle - 12.8, 13.2, middle + 12.8, 36.4, z), '#140a0d');
  brush.words(text.account, [left, 32.8, z], 2.6, '#dcb99d', 'left');
  brush.words(text.owed, [right, 32.8, z], 2.6, '#dcb99d', 'right');
  // What each owes, or null for an account that is closed.
  const rows = [
    ['7738', 388_120],
    ['7739', 502_665],
    ['7740', null],
    [ACCOUNT, debt],
    ['7742', 397_010],
    ['7743', null],
  ] as const;
  rows.forEach(([account, amount], row) => {
    const y = 29.2 - row * 3;
    const own = account === ACCOUNT;
    if (own) brush.fill(frontOf(left - 1, y - 0.7, right + 1, y + 2.3, z), '#ffd257');
    const colour = own ? '#33241a' : amount === null ? '#ff7a5c' : CITY_INK.lamp;
    brush.words(account, [left, y, z], 2.7, colour, 'left');
    const owed = amount === null ? text.closed : text.amount(amount);
    brush.words(owed, [right, y, z], 2.7, colour, 'right');
  });
}

/** The Dispatch tower, with the board of debts. */
const dispatch: CityPlace = {
  id: 'dispatch',
  x: 16,
  z: 134,
  w: 30,
  d: 24,
  h: 54,
  marker: [31, 50, 131],
  draw(brush, { debt, text }) {
    const { x, z, w, d, h } = dispatch;
    const end = x + w;
    const middle = x + w / 2;
    const body: Box = { x, z, w, d, to: 46 };
    brush.box(body, 'steel');
    brush.windows({ ...body, from: 26, to: 40 }, 0.6);
    // The control room at the top, wider than the tower.
    brush.box({ x: x - 3, z: z - 3, w: w + 6, d: d + 3, from: 46, to: h }, 'blue');
    brush.fill(frontOf(x - 2, 47.6, end + 2, 52, z - 3), '#bfe0ee');
    brush.fill(sideOf(x - 3, z - 2, 47.6, z + d - 1, 52), '#ffd0a0');
    for (let at = x - 2; at <= end + 2; at += 4.25) {
      brush.line([at, 47.6, z - 3], [at, 52, z - 3], '#22344f', 0.35);
    }
    brush.shield(x, z, d, 14, 42);
    brush.clutter(x, z, w, d, h);
    const mast = z + d / 2;
    brush.pole([middle, h, mast], 20, 0.7, CITY_INK.dark);

    const blue = '#7db8f0';
    const sign = z - 0.2;
    brush.fill(frontOf(x + 0.5, 39.6, end - 0.5, 44.8, sign), CITY_INK.darkest);
    brush.outline(frontOf(x + 1, 40.1, end - 1, 44.3, sign), blue, 2);
    brush.words('Hartmann-Valois', [middle, 40.95, sign], 3.3, blue);
    brush.glow([middle, 42.2, sign], 21.75, blue, 0.28);

    drawBoard(brush, middle, z - 0.5, debt, text);
    brush.glow([middle, 24, z], 22, CITY_INK.lampGlow, 0.22);
    brush.fill(frontOf(middle - 6, 0, middle + 6, 8, z), CITY_INK.lamp);
    brush.line([middle, 0, z], [middle, 8, z], '#482c33', 0.5);
    brush.glow([middle, 0, z - 4], 16, '#8fc4ff', 0.4, 0.45);
  },
};

/** Survey's round building: its middle, and the radius and height of each part of it. */
const SURVEY = {
  x: 75,
  z: 120,
  hall: { radius: 19, to: 8 },
  terrace: { radius: 20.5, to: 9.6 },
  collar: { radius: 14.6, to: 12.4 },
  dome: 14,
} as const;
/** The crystals under the dome: where they stand from its middle, their height and colour. */
const CRYSTALS = [
  [4, 5, 6, '#8a5a50'],
  [-5, 3, 8, '#5f4058'],
  [0, -2, 5, '#c9561f'],
  [6, -4, 4, '#f2a154'],
  [-7, -4, 3.6, '#c9b1f5'],
] as const;

/** The round hall under the dome, with pillars, a terrace on top and a collar for the glass. */
function drawSurveyHall(brush: CityBrush): void {
  const { x, z, hall, terrace, collar } = SURVEY;
  brush.drum(x, z, hall.radius, 0, hall.to, 'steel');
  const panes = 60;
  for (const [low, high] of [
    [1.2, 3.4],
    [4.6, 6.4],
  ] as const) {
    for (let pane = 0; pane < panes; pane++) {
      const colour = brush.chance() < 0.75 ? CITY_INK.lamp : CITY_INK.windowDark;
      const start = (pane + 0.14) / panes;
      brush.pane([x, low, z], hall.radius + 0.05, high, start, (pane + 0.86) / panes, colour);
    }
  }
  // Pillars, with the side that is turned to the star.
  const pillars = 12;
  const out = hall.radius + 1.3;
  for (let pillar = 0; pillar < pillars; pillar++) {
    const start = pillar / pillars - 0.009;
    const angle = start * 2 * Math.PI;
    const [across, along] = [Math.cos(angle), Math.sin(angle)];
    if (x * across + z * along + out < 0) {
      const edge = (radius: number, y: number) =>
        project(x + radius * across, y, z + radius * along);
      const inner = hall.radius;
      brush.fill(
        [edge(inner, 0), edge(out, 0), edge(out, hall.to), edge(inner, hall.to)],
        '#c07a58',
      );
    }
    brush.pane([x, 0, z], out, hall.to, start, start + 0.018, '#6f5a66');
  }
  brush.drum(x, z, terrace.radius, hall.to, terrace.to, 'pale');
  brush.fill(ringOf(x, terrace.to, z, terrace.radius - 0.8, 60), '#8f6f6c');
  const plates = 24;
  const inside = collar.radius + 0.6;
  const outside = terrace.radius - 1.4;
  for (let plate = 0; plate < plates; plate++) {
    const at = (part: number, radius: number): Metres => {
      const angle = ((plate + part) / plates) * 2 * Math.PI;
      return [x + radius * Math.cos(angle), terrace.to, z + radius * Math.sin(angle)];
    };
    // Panels that take in the light of the star, on its side.
    if (plate >= 11 && plate <= 16) {
      const panel = [at(0.1, inside), at(0.9, inside), at(0.9, outside), at(0.1, outside)];
      brush.fill(
        panel.map((corner) => project(...corner)),
        plate % 3 ? '#4d79a8' : '#6f9cc8',
      );
    } else {
      brush.line(at(0, inside), at(0, outside), '#6e5254', 0.2);
    }
  }
  brush.drum(x, z, collar.radius, terrace.to, collar.to, 'steel');
  for (let light = 0; light < 40; light++) {
    const start = (light + 0.12) / 40;
    const low = terrace.to + 0.9;
    brush.pane([x, low, z], collar.radius + 0.05, low + 1, start, start + 0.019, '#d9c8ff');
  }
}

/** Survey: a glass dome on a round building, with a piece of the planet under it. */
const survey: CityPlace = {
  id: 'survey',
  x: SURVEY.x - SURVEY.terrace.radius,
  z: SURVEY.z - SURVEY.terrace.radius,
  w: 2 * SURVEY.terrace.radius,
  d: 2 * SURVEY.terrace.radius,
  h: 20,
  solid: [0, 20].flatMap((y) => circleOf(SURVEY.x, y, SURVEY.z, SURVEY.terrace.radius)),
  marker: [75, 21, 109],
  drawGround(brush) {
    brush.fill(ringOf(SURVEY.x, 0, SURVEY.z, 25, 60), '#7a4a48');
    brush.fill(ringOf(SURVEY.x, 0, SURVEY.z, 24, 60), '#94594f');
  },
  draw(brush) {
    const { context } = brush;
    drawSurveyHall(brush);
    const { x, z, dome: radius } = SURVEY;
    const y = SURVEY.collar.to;
    brush.fill(ringOf(x, y, z, radius), '#7f6a86');
    for (const [across, along, height, colour] of CRYSTALS) {
      const [left, near] = [x + across, z + along];
      const tip = project(left + 0.5, y + height, near);
      const foot = project(left - 3.2, y, near);
      brush.fill([foot, project(left + 3.2, y, near), tip], mix(colour, CITY_INK.dark, 0.35));
      brush.fill([foot, project(left - 0.4, y, near - 1), tip], colour);
    }
    // Rings from the floor to the top. The outline round them all is that of the half ball.
    const rings = Array.from({ length: 10 }, (_, step) => {
      const angle = (step / 9) * (Math.PI / 2);
      return ringOf(x, y + radius * Math.sin(angle), z, radius * Math.cos(angle));
    });
    const shell = outlineOf(rings.flat());
    const across = shell.map((point) => point.x);
    const glass = context.createLinearGradient(Math.min(...across), 0, Math.max(...across), 0);
    glass.addColorStop(0, 'rgba(255,214,160,.62)');
    glass.addColorStop(0.35, 'rgba(190,200,235,.2)');
    glass.addColorStop(1, 'rgba(60,50,100,.5)');
    brush.path(shell);
    context.fillStyle = glass;
    context.fill();
    context.strokeStyle = 'rgba(233,220,198,.55)';
    context.lineWidth = 2;
    for (const rib of [-0.75, -0.3, 0.3, 0.75]) {
      context.beginPath();
      for (let step = 0; step <= 16; step++) {
        const angle = (Math.PI / 2) * (step / 16);
        const out = radius * Math.cos(angle);
        const nearer = out * Math.sqrt(1 - rib * rib);
        const point = project(x + out * rib, y + radius * Math.sin(angle), z - nearer);
        if (step) context.lineTo(point.x, point.y);
        else context.moveTo(point.x, point.y);
      }
      context.stroke();
    }
    brush.outline(shell, '#e9dcc6', 2.4);
    brush.glow([x, y + 5, z], 20, '#b79cff', 0.3);
    brush.glow([x, 0, survey.z - 4], 18, '#b79cff', 0.4, 0.45);
  },
};

export const CITY_PLACES: readonly CityPlace[] = [airlock, stores, dispatch, survey];
