import { HUB_BUILDINGS, type HubBuilding } from '../../game/campaign/visit';
import {
  type Box,
  CITY_INK,
  type CityBrush,
  frontOf,
  type Metres,
  mix,
  ringOf,
  sideOf,
  topOf,
} from './city-brush';
import type { CityText } from './city-text';
import { project, type Standing } from './perspective';

/**
 * The buildings that the player adds to the city (REQ-HUB-007), with their upgrades (REQ-HUB-010)
 * and what they look like when damaged and rebuilt (REQ-HUB-012, 013). Each has a place of its own, which looks like
 * the rest of the city until its building is chosen (D-5.15).
 */

/** What stands at the place of a building. */
export interface BuildingState {
  /** While it is being upgraded, the building itself goes on (AC-HUB-010.2). */
  readonly stage: 'empty' | 'underConstruction' | 'finished' | 'upgrading' | 'upgraded';
  readonly damaged: boolean;
  /** Whether it is rebuilt in this visit. It is still damaged meanwhile (AC-HUB-013.3). */
  readonly rebuilding: boolean;
}
export type BuildingStates = Readonly<Record<HubBuilding, BuildingState>>;

/** What can happen to finished buildings. */
interface Changes {
  /** The buildings with a finished upgrade. */
  readonly upgrades?: readonly HubBuilding[];
  /** The one that is being upgraded in this visit. */
  readonly upgrade?: HubBuilding | null;
  readonly damaged?: readonly HubBuilding[];
  /** The damaged one that is being rebuilt in this visit. */
  readonly rebuild?: HubBuilding | null;
}

/** What each place looks like, from the finished buildings and the one chosen in this visit. */
export function buildingStatesOf(
  finished: readonly HubBuilding[],
  chosen: HubBuilding | null,
  { upgrades = [], upgrade = null, damaged = [], rebuild = null }: Changes = {},
): BuildingStates {
  const stageOf = (building: HubBuilding): BuildingState['stage'] => {
    if (!finished.includes(building)) return building === chosen ? 'underConstruction' : 'empty';
    if (upgrades.includes(building)) return 'upgraded';
    return building === upgrade ? 'upgrading' : 'finished';
  };
  const stateOf = (building: HubBuilding): BuildingState => {
    const isDamaged = finished.includes(building) && damaged.includes(building);
    return {
      stage: stageOf(building),
      damaged: isDamaged,
      rebuilding: isDamaged && building === rebuild,
    };
  };
  return {
    clinic: stateOf('clinic'),
    workshop: stateOf('workshop'),
    market: stateOf('market'),
    bar: stateOf('bar'),
  };
}

export const NO_BUILDINGS = buildingStatesOf([], null);

export const sameBuildings = (one: BuildingStates, other: BuildingStates): boolean =>
  HUB_BUILDINGS.every(
    (id) =>
      one[id].stage === other[id].stage &&
      one[id].damaged === other[id].damaged &&
      one[id].rebuilding === other[id].rebuilding,
  );

export interface CityBuilding extends Standing {
  readonly id: HubBuilding;
  readonly d: number;
  readonly h: number;
  /** The point on the building that its marker shows, finished or not. */
  readonly marker: Metres;
  /** What an upgrade adds. */
  readonly part: Box;
  /** Whether the building hides the lower end of that. */
  readonly partBehind?: boolean;
  /** Where smoke comes out when it is damaged. */
  readonly smoke: Metres;
  /** Where scaffolding stands while it is rebuilt: in front of what is broken. */
  readonly scaffolding: Box;
  /** Draws it finished, without the ground that it stands on. */
  draw(brush: CityBrush, text: CityText, lights: Lights): void;
  /** Draws what an upgrade adds. */
  drawPart(brush: CityBrush, lights: Lights): void;
  /** Draws what is broken, over the building. */
  drawDamage(brush: CityBrush): void;
}

/** The lights of a building, which are out when it is damaged. */
interface Lights {
  readonly damaged: boolean;
  /** The colour of a window or a sign, by whether it has light. */
  ink(lit: string, dark?: string): string;
  readonly glow: CityBrush['glow'];
  /** A mast with a red light on top. */
  readonly pole: CityBrush['pole'];
}

const lightsOf = (brush: CityBrush, damaged: boolean): Lights => ({
  damaged,
  ink: (lit, dark = CITY_INK.windowDark) => (damaged ? dark : lit),
  glow: (at, radius, colour, strength, flat) => {
    if (!damaged) brush.glow(at, radius, colour, strength, flat);
  },
  pole: ([x, y, z], height, width, ink) => {
    if (damaged) brush.line([x, y, z], [x, y + height, z], ink, width);
    else brush.pole([x, y, z], height, width, ink);
  },
});

/** The colour of the letters of a sign without power. */
const SIGN_OFF = '#6b545a';

/** A hole in a wall or a roof, with the dark inside and a bright broken edge. */
function drawHole(brush: CityBrush, corners: readonly Metres[]): void {
  const points = corners.map((corner) => project(...corner));
  brush.fill(points, CITY_INK.darkest);
  brush.outline(points, '#b98568', 1.6);
}

/** Pieces that fell down in front of a building, from one side to the other. */
function drawRubble(brush: CityBrush, from: number, to: number, z: number): void {
  const pieces = Math.round((to - from) * 1.6);
  for (let piece = 0; piece < pieces; piece++) {
    const size = brush.between(0.5, 1.7);
    const at = from + ((to - from) * piece) / pieces;
    const near = z - brush.between(0.4, 2.6);
    const colour = ['#5a444a', '#7a5a56', '#432630'][Math.floor(brush.chance() * 3)] ?? '#5a444a';
    const [left, right] = [at - size / 2, at + size / 2];
    const tip: Metres = [at + size * brush.between(-0.3, 0.3), size * 0.8, near];
    const foot = [project(left, 0, near), project(right, 0, near)];
    brush.fill([...foot, project(right, size * 0.35, near), project(...tip)], colour);
  }
}

/** The line over the clinic's name, in metres from its left edge and up. */
const HEARTBEAT = [
  [1, 0],
  [3.4, 0],
  [4.3, 0.9],
  [5.5, -0.65],
  [6.5, 0.5],
  [7.2, 0],
  [11, 0],
] as const;

/** The clinic: a narrow, bright building between Stores and Dispatch. */
const clinic: CityBuilding = {
  id: 'clinic',
  x: 0.5,
  z: 130,
  w: 12,
  d: 15,
  h: 23,
  marker: [8, 13, 130],
  part: { x: 1, z: 133, w: 6.6, d: 9, from: 23, to: 29.5 },
  smoke: [9.5, 21, 131],
  scaffolding: { x: 6.4, z: 127.6, w: 7, d: 2, to: 27.5 },
  draw(brush, text, { ink, glow }) {
    const { x, z, w, d, h } = clinic;
    const [middle, end] = [x + w / 2, x + w];
    const cool = '#8fe8e0';
    brush.box({ x, z, w, d, to: h }, 'pale');
    // A band of windows on each floor.
    for (let y = 5.6; y < h - 6; y += 3.7) {
      const lit = brush.chance() < 0.75;
      brush.fill(frontOf(x + 1, y, end - 1, y + 2, z), ink(lit ? '#c8f3ee' : '#4a3a48'));
      for (let at = x + 3; at < end - 1; at += 2.5) {
        brush.line([at, y, z], [at, y + 2, z], '#7a666c', 0.2);
      }
      brush.fill(sideOf(x, z + 1, y, z + d - 1, y + 2), ink('#ffe2b8'));
    }
    brush.fill(frontOf(x + 3.5, 0, end - 3.5, 4, z), ink('#dffaf5'));
    brush.line([middle, 0, z], [middle, 4, z], '#4f6f74', 0.3);

    const sign = z - 0.3;
    brush.fill(frontOf(x + 0.4, h - 5.6, end - 0.4, h - 0.4, z - 0.2), CITY_INK.darkest);
    HEARTBEAT.slice(1).forEach(([right, up], index) => {
      const [left, before] = HEARTBEAT[index] ?? [right, up];
      const y = h - 1.7;
      brush.line([x + left, y + before, sign], [x + right, y + up, sign], ink(cool, SIGN_OFF), 0.3);
    });
    brush.words(text.clinic, [middle, h - 5, sign], 2.5, ink(cool, SIGN_OFF));
    glow([middle, h - 3, z], 11, cool, 0.35);
    glow([middle, 0, z - 3], 11, cool, 0.4, 0.45);
    brush.drum(x + 8.6, z + 6, 2, h, h + 3, 'steel');
  },
  /** A laboratory with glass walls on the roof. */
  drawPart(brush, { ink, glow, pole }) {
    const { x, z, w, d, from = 0, to } = clinic.part;
    const end = x + w;
    brush.box({ x, z, w, d, from, to }, 'pale');
    brush.fill(frontOf(x + 0.5, from + 1, end - 0.5, to - 0.9, z), ink('#b5f5ec'));
    brush.fill(sideOf(x, z + 0.6, from + 1, z + d - 0.6, to - 0.9), ink('#ffe2b8'));
    for (const at of [x + 2.3, x + 4.3]) {
      brush.line([at, from + 1, z], [at, to - 0.9, z], '#4f6f74', 0.25);
    }
    // Tanks in which something grows.
    for (const at of [x + 1.4, x + 3.3, x + 5.3]) {
      brush.fill(frontOf(at - 0.45, from + 1, at + 0.45, from + 3.4, z), ink('#4d9f97'));
    }
    pole([end - 1, to, z + d / 2], 6, 0.35, CITY_INK.dark);
    glow([x + w / 2, from + 3, z], 9, '#8fe8e0', 0.45);
  },
  /** The upper right corner has come down. */
  drawDamage(brush) {
    const { x, z, w, d, h } = clinic;
    const end = x + w;
    drawHole(brush, [
      [x + 6.4, h, z],
      [x + 7.4, h - 2.6, z],
      [x + 6.8, h - 4.4, z],
      [x + 9, h - 6.2, z],
      [x + 8.8, h - 8.4, z],
      [x + 10.7, h - 9.3, z],
      [end, h - 12, z],
      [end, h, z],
      [end, h, z + d * 0.7],
      [x + 9.6, h, z + d * 0.55],
      [x + 8.8, h, z + d * 0.25],
    ]);
    // The floors inside, and the steel that sticks out of them.
    for (const [left, y] of [
      [9.3, h - 4.4],
      [9.6, h - 8.1],
    ] as const) {
      brush.line([x + left, y, z], [end, y - 0.5, z], '#8a6a62', 0.5);
      brush.line([end, y - 0.5, z], [end + 1.3, y - 1.4, z], '#b98568', 0.18);
    }
    drawRubble(brush, x + 6, end + 1.5, z);
  },
};

/** The workshop: a brick hall with a chimney between Dispatch and Survey. */
const workshop: CityBuilding = {
  id: 'workshop',
  x: 49.5,
  z: 140,
  w: 16,
  d: 12,
  h: 18,
  marker: [60, 0.5, 140],
  part: { x: 50.5, z: 146, w: 9.5, d: 6, from: 0, to: 25 },
  partBehind: true,
  smoke: [58.5, 16, 143],
  scaffolding: { x: 56.6, z: 137.6, w: 9.6, d: 2, to: 21.5 },
  draw(brush, text, { ink, glow }) {
    const { x, z, w, d, h } = workshop;
    const [end, back, eaves] = [x + w, z + d, h - 5];
    const warm = '#ffae57';
    brush.drum(end - 3, z + 6, 1.5, 0, h + 8, 'brick');
    brush.box({ x, z, w, d, to: eaves }, 'brick');
    // A saw-tooth roof, whose glass faces away from the star.
    const step = w / 2;
    for (const [left, glass] of [
      [x, '#6f9cc8'],
      [x + step, '#5f87ae'],
    ] as const) {
      const [ridge, right] = [left + 1.2, left + step];
      const [foot, top] = [project(left, eaves, z), project(ridge, h, z)];
      const [backFoot, backTop] = [project(left, eaves, back), project(ridge, h, back)];
      const [low, backLow] = [project(right, eaves, z), project(right, eaves, back)];
      brush.fill([foot, low, top], '#6b3d3c');
      brush.fill([top, low, backLow, backTop], glass);
      brush.fill([foot, top, backTop, backFoot], '#e0935c');
      for (let along = 2; along < d; along += 3) {
        brush.line([ridge, h, z + along], [right, eaves, z + along], '#3d5f8c', 0.2);
      }
    }
    brush.fill(frontOf(x + 0.6, 9, end - 0.6, 12.4, z - 0.2), CITY_INK.darkest);
    brush.words(text.workshop, [x + w / 2, 9.9, z - 0.3], 2.2, ink(warm, SIGN_OFF));
    // The open gate, with machines inside and its shutter rolled up.
    brush.fill(frontOf(x + 2, 0, x + 11, 5.2, z), ink('#ffcf80'));
    for (const at of [3.4, 6, 8.6]) {
      const machine = frontOf(x + at, 0.3, x + at + 1.5, 1.6 + brush.chance() * 2, z);
      brush.fill(machine, '#7a4038');
    }
    brush.fill(frontOf(x + 2, 4.4, x + 11, 5.2, z), '#8f877a');
    glow([x + w / 2, 10.6, z], 11, warm, 0.35);
    glow([x + 6, 0, z - 3], 12, CITY_INK.lampGlow, 0.5, 0.45);
  },
  /** A high assembly hall behind the roofs, with a crane on top. */
  drawPart(brush, { ink, glow }) {
    const { part } = workshop;
    const { x, z, w, d, to } = part;
    const end = x + w;
    brush.box(part, 'steel');
    brush.fill(frontOf(x + 1, to - 6.4, end - 1, to - 1.4, z), ink('#ffcf80'));
    for (let at = x + 1; at <= end - 0.9; at += 1.5) {
      brush.line([at, to - 6.4, z], [at, to - 1.4, z], '#4a3a44', 0.28);
    }
    brush.line([x + 1, to - 3.9, z], [end - 1, to - 3.9, z], '#4a3a44', 0.28);
    // The mast is at one end, because poles with a crossbar look like crosses (D-32.8).
    const [mast, top, depth] = [end - 1, to + 4.5, z + d / 2];
    brush.line([mast, to, depth], [mast, top, depth], '#e0a23c', 0.7);
    brush.line([mast, to + 1.6, depth], [mast - 2.9, top, depth], '#e0a23c', 0.45);
    brush.line([x - 1, top, depth], [mast + 0.35, top, depth], '#e0a23c', 0.7);
    brush.line([x, top, depth], [x, top - 2.6, depth], CITY_INK.dark, 0.2);
    glow([x + w / 2, to - 4, z], 9, '#ffae57', 0.45);
  },
  /** The right one of the two roofs has fallen in. */
  drawDamage(brush) {
    const { x, z, w, d, h } = workshop;
    const eaves = h - 5;
    // A point on the bright side of the right roof: from its lower edge to its ridge, and to the back.
    const onRoof = (up: number, along: number): Metres => [
      x + w / 2 + up * 1.2,
      eaves + up * (h - eaves),
      z + along * d,
    ];
    drawHole(brush, [
      onRoof(0.3, 0),
      onRoof(0.42, 0.14),
      onRoof(0.22, 0.3),
      onRoof(0.5, 0.42),
      onRoof(0.4, 0.62),
      onRoof(0.7, 0.72),
      onRoof(1, 0.62),
      onRoof(1, 0),
    ]);
    for (const up of [0.55, 0.8]) {
      brush.line(onRoof(up, 0), onRoof(up, 0.6), '#8a6a62', 0.35);
    }
    // A crack down the wall, and the shutter, which hangs askew in the gate.
    drawHole(brush, [
      [x + 11.8, eaves, z],
      [x + 13.6, eaves, z],
      [x + 12.9, 7.5, z],
      [x + 13.5, 5, z],
      [x + 12.4, 2.6, z],
      [x + 12.2, 6.5, z],
      [x + 11.7, 9, z],
    ]);
    const shutter: Metres[] = [
      [x + 2, 5.2, z],
      [x + 11, 5.2, z],
      [x + 11, 3.9, z],
      [x + 2, 1, z],
    ];
    brush.fill(
      shutter.map((corner) => project(...corner)),
      '#6b6458',
    );
    drawRubble(brush, x + 1, x + 14, z);
  },
};

/** How high the roof of the market rises over its walls. */
const VAULT = 4.6;
const GOODS = ['#3a86d6', '#c9561f', '#7a5a8a', '#4d8f6b', '#e9dcc6'] as const;
const goodsAt = (index: number) => GOODS[index % GOODS.length] ?? GOODS[0];

/** The market: a hall that is open to the front, with a round roof of glass and coloured cloth. */
const market: CityBuilding = {
  id: 'market',
  x: 19,
  z: 88,
  w: 28,
  d: 20,
  h: 7,
  marker: [42, 8, 92],
  part: { x: 26, z: 94, w: 14, d: 12, from: 10, to: 15 },
  smoke: [28, 10, 92],
  scaffolding: { x: 18.6, z: 89, w: 11.4, d: 3, from: 7, to: 17.5 },
  draw(brush, text, { ink, glow }) {
    const { x, z, w, d, h } = market;
    const [middle, end, back] = [x + w / 2, x + w, z + d];
    brush.box({ x, z: back - 1, w, d: 1, to: h }, 'plum');
    brush.fill(topOf(x, z, end, back, 0.1), ink('#c98a56', '#5e3a3c'));
    brush.fill(frontOf(x + 0.5, 0, end - 0.5, h, z + 4), ink('#ffc777'));
    // Counters with goods, and more goods on the wall behind them.
    const counters = 9;
    for (let index = 0; index < counters; index++) {
      const at = x + 1 + (index * (w - 2)) / counters;
      brush.fill(frontOf(at, 0, at + 2.5, 1.5, z + 1), '#54303a');
      const top = 2.2 + brush.chance() * 0.8;
      brush.fill(
        frontOf(at + 0.2, 1.5, at + 2.3, top, z + 1),
        mix(goodsAt(index), ink(goodsAt(index)), 0.6),
      );
      const shelf = frontOf(at + 0.3, 3.6, at + 2, 5 + brush.chance(), z + 4);
      brush.fill(shelf, mix(goodsAt(index + 2), ink('#ffc777'), 0.35));
    }
    const bays = 5;
    for (let post = 0; post <= bays; post++) {
      const at = x + (post * w) / bays;
      brush.line([at, 0, z], [at, h, z], '#482c33', 0.55);
    }

    const front = z - 1.5;
    /** A point of the roof, from its left foot (0) to its right one (1). */
    const onVault = (part: number, depth: number) => {
      const angle = part * Math.PI;
      return project(middle - (w / 2) * Math.cos(angle), h + VAULT * Math.sin(angle), depth);
    };
    const strips = 14;
    for (let strip = 0; strip < strips; strip++) {
      const [from, to] = [strip / strips, (strip + 1) / strips];
      // Darker towards the side that is turned away from the star.
      const shade = Math.max(0, (strip - 5) / 15);
      brush.fill(
        [onVault(from, front), onVault(to, front), onVault(to, back), onVault(from, back)],
        mix(strip % 2 ? '#e9dcc6' : '#d8703a', '#4a2530', shade),
      );
    }
    const face = Array.from({ length: 21 }, (_, step) => onVault(step / 20, front));
    brush.fill(face, '#33192a');
    brush.outline(face, ink(CITY_INK.lamp, SIGN_OFF), 2.2);
    brush.words(text.market, [middle, h + 1, front - 0.1], 2.8, ink('#ffe0a0', SIGN_OFF));
    glow([middle, h + 2, z - 1], 13, '#ffb84a', 0.3);
    glow([middle, 0, z - 2], 20, CITY_INK.lampGlow, 0.55, 0.45);
  },
  /** An upper floor of glass, which comes out of the roof and has a small roof of its own. */
  drawPart(brush, { ink, glow }) {
    const { x, z, w, d, from = 0, to } = market.part;
    const [middle, end, back] = [x + w / 2, x + w, z + d];
    brush.box({ x, z, w, d, from, to }, 'plum');
    brush.fill(frontOf(x + 0.6, from + 1.4, end - 0.6, to - 0.4, z), ink('#ffd98a'));
    brush.fill(sideOf(x, z + 0.6, from + 1.4, back - 0.6, to - 0.4), ink('#ffe7b0'));
    for (let at = x + 0.6; at < end; at += 2.56) {
      brush.line([at, from + 1.4, z], [at, to - 0.4, z], '#482c33', 0.35);
    }
    const ridge = to + 3;
    const [near, far] = [z - 1, back + 0.5];
    const strips = 7;
    for (let strip = 0; strip < strips; strip++) {
      const at = (part: number, depth: number) => {
        const across = x - 0.8 + part * (w + 1.6);
        return project(across, ridge - Math.abs(across - middle) * 0.38, depth);
      };
      const [left, right] = [strip / strips, (strip + 1) / strips];
      brush.fill(
        [at(left, near), at(right, near), at(right, far), at(left, far)],
        mix(strip % 2 ? '#e9dcc6' : '#3a86d6', '#4a2530', strip < 4 ? 0 : 0.25),
      );
    }
    const gable: Metres[] = [
      [x - 0.8, to, near],
      [end + 0.8, to, near],
      [middle, ridge, near],
    ];
    brush.fill(
      gable.map((corner) => project(...corner)),
      '#33192a',
    );
    glow([middle, from + 3, z], 11, '#ffb84a', 0.45);
  },
  /** The cloth of the roof is torn, and shows the frame below it. */
  drawDamage(brush) {
    const { x, z, w, h } = market;
    const onVault = (part: number, along: number): Metres => {
      const angle = part * Math.PI;
      return [
        x + (w / 2) * (1 - Math.cos(angle)),
        h + VAULT * Math.sin(angle),
        z - 1.5 + along * 21.5,
      ];
    };
    drawHole(brush, [
      onVault(0.14, 0.12),
      onVault(0.24, 0.2),
      onVault(0.33, 0.08),
      onVault(0.42, 0.24),
      onVault(0.38, 0.42),
      onVault(0.44, 0.6),
      onVault(0.31, 0.52),
      onVault(0.22, 0.7),
      onVault(0.12, 0.5),
      onVault(0.17, 0.32),
    ]);
    for (const part of [0.2, 0.28, 0.36]) {
      brush.line(onVault(part, 0.16), onVault(part, 0.54), '#8a6a62', 0.35);
    }
    // A post has given way, and the edge of the roof hangs down there.
    brush.line([x + w * 0.2, h, z], [x + w * 0.27, 0, z - 1], '#7a5a56', 0.6);
    drawRubble(brush, x + 1, x + w * 0.55, z - 1);
  },
};

/** The bar: a low house on the left of the square, with a terrace and a mug of light on its roof. */
const bar: CityBuilding = {
  id: 'bar',
  x: -37,
  z: 92,
  w: 13,
  d: 12,
  h: 6,
  // High on the roof, so that the buttons of a small screen don't cover it.
  marker: [-33, 6, 99.8],
  part: { x: -36.5, z: 96, w: 5.6, d: 6.5, from: 6, to: 11 },
  smoke: [-28, 6, 95],
  scaffolding: { x: -30.6, z: 89.6, w: 9.2, d: 2, to: 14.6 },
  draw(brush, _text, lights) {
    const { ink, glow } = lights;
    const { x, z, w, d, h } = bar;
    const [end, back] = [x + w, z + d];
    const warm = '#f2a04a';
    brush.box({ x, z, w, d, to: h }, 'plum');
    // The door, and a wide window on each side of it with bottles in it.
    brush.fill(frontOf(x + 5.4, 0, x + 7.6, 3.8, z), ink('#ffcf80'));
    for (const left of [x + 0.8, x + 8.4]) {
      const right = left + 3.8;
      brush.fill(frontOf(left, 1.3, right, 3.9, z), ink(warm));
      for (let bottle = 0; bottle < 5; bottle++) {
        const at = left + 0.4 + bottle * 0.68;
        const top = 2 + brush.chance() * 0.9;
        const glass = ['#7a3b2c', '#4d6b4a', '#8a4a2c'][bottle % 3] ?? '#7a3b2c';
        brush.fill(frontOf(at, 1.3, at + 0.34, top, z), ink(glass, CITY_INK.darkest));
      }
    }
    brush.fill(sideOf(end, z + 2, 1.4, back - 2, 3.8), ink('#a85f36', '#24141c'));
    // The awning, and the edge of the roof with a line of light.
    brush.fill(
      [
        project(x - 0.4, 4.2, z - 1.8),
        project(end + 0.4, 4.2, z - 1.8),
        project(end + 0.2, 5.2, z),
        project(x - 0.2, 5.2, z),
      ],
      '#8c3f35',
    );
    brush.line([x - 0.3, h, z - 0.2], [end + 0.3, h, z - 0.2], ink('#ff9a5c', SIGN_OFF), 0.35);
    glow([x + w / 2, 2.4, z - 1], 9, '#ff9a4a', 0.28);
    glow([x + w / 2, 0, z - 3], 12, '#ff9a4a', 0.4, 0.45);
    // Tables on the terrace, each with a lamp.
    for (const [at, near] of [
      [x + 1.6, z - 3],
      [x + 9.4, z - 3.4],
      [x + 12.4, z - 2.8],
    ] as const) {
      brush.line([at, 0, near], [at, 1.2, near], CITY_INK.dark, 0.25);
      brush.fill(ringOf(at, 1.2, near, 1, 20), '#a96b58');
      glow([at, 1.6, near], 1.8, CITY_INK.lamp, 0.55);
    }
    // It leans over the hole when the bar is damaged, so it is drawn after that.
    if (!lights.damaged) drawMug(brush, lights);
  },
  /** A room under the roof with its shutters half closed, and a dish that listens. */
  drawPart(brush, { ink, glow, pole }) {
    const { x, z, w, d, from = 0, to } = bar.part;
    brush.box({ x, z, w, d, from, to }, 'steel');
    brush.fill(frontOf(x + 1, from + 1.4, x + w - 1, to - 1.2, z), ink('#ff8f6a'));
    for (let y = from + 1.9; y < to - 1.2; y += 0.75) {
      brush.line([x + 1, y, z], [x + w - 1, y, z], '#33192a', 0.32);
    }
    const [foot, near] = [x + 1.8, z + 2];
    brush.line([foot, to, near], [foot, to + 2, near], CITY_INK.dark, 0.35);
    const dish = project(foot, to + 2.6, near);
    brush.disc(dish.x, dish.y, 1.6 * dish.scale, '#c9a48c');
    brush.disc(dish.x + 0.35 * dish.scale, dish.y, 1.15 * dish.scale, '#7a5a56');
    pole([x + w - 1.2, to, near], 4.5, 0.25, CITY_INK.dark);
    glow([x + w / 2, from + 2.6, z], 6, '#ff8f6a', 0.45);
  },
  /** The roof has fallen in on one side, and the mug leans over the hole. */
  drawDamage(brush) {
    const { x, z, w, d, h } = bar;
    const end = x + w;
    drawHole(brush, [
      [x + 6.8, h, z + d * 0.42],
      [x + 8.2, h, z + d * 0.2],
      [x + 9.8, h, z + d * 0.28],
      [end, h, z + d * 0.14],
      [end, h - 2.4, z + d * 0.24],
      [end, h - 1.8, z + d * 0.42],
      [end, h - 3.4, z + d * 0.6],
      [end, h, z + d * 0.82],
      [x + 9.4, h, z + d * 0.9],
      [x + 8, h, z + d * 0.7],
    ]);
    for (const along of [0.36, 0.54, 0.72]) {
      brush.line([x + 7.8, h, z + along * d], [end, h - 0.8, z + along * d], '#8a6a62', 0.35);
    }
    drawMug(brush, lightsOf(brush, true), 0.32);
    drawRubble(brush, x + 7, end + 1.5, z - 0.5);
  },
};

/**
 * The sign of the bar, which says what it is without a word: a mug of light with foam on top.
 * `lean` is how far it leans over to the right for each metre up.
 */
function drawMug(brush: CityBrush, { ink, glow }: Lights, lean = 0): void {
  const [x, y, z] = [bar.x + bar.w - 3.2, bar.h, bar.z + 1];
  const [low, high] = [1.6, 5.4];
  /** A point of the sign, from the middle of its foot. */
  const at = (right: number, up: number): Metres => [x + right + up * lean, y + up, z];
  const shape = (left: number, from: number, right: number, to: number) =>
    [at(left, from), at(right, from), at(right, to), at(left, to)].map((corner) =>
      project(...corner),
    );
  for (const post of [-1, 1]) brush.line(at(post, 0), at(post, low), CITY_INK.dark, 0.25);
  const line = ink('#ffd98a', '#a88c82');
  brush.outline(shape(1.6, low + 0.9, 2.9, high - 0.9), line, 3);
  brush.fill(shape(-1.6, low, 1.6, high), ink('#e8872e', '#6b4a44'));
  for (const right of [-0.6, 0.6]) {
    brush.line(at(right, low + 0.6), at(right, high - 0.8), ink('#ffc062', '#80605a'), 0.3);
  }
  brush.outline(shape(-1.6, low, 1.6, high), line, 2);
  for (const right of [-1.2, 0, 1.2]) {
    const foam = project(...at(right, high + 0.3));
    brush.disc(foam.x, foam.y, 0.85 * foam.scale, ink('#fff3d6', '#b09c94'));
  }
  glow(at(0, 3.6), 6.5, '#ff9a4a', 0.35);
}

export const CITY_BUILDINGS: readonly CityBuilding[] = [clinic, workshop, market, bar];

/** What already stands inside the frame of a building under construction. */
const coreOf = ({ x, z, w, d, h }: CityBuilding): Box => ({
  x: x + w * 0.05,
  z: z + 2,
  w: w * 0.9,
  d: d - 4,
  to: h * 0.45,
});

/** A steel frame with boards in front, a crane and lamps. */
function drawConstruction(brush: CityBrush, building: CityBuilding): void {
  const { x, z, w, d, h } = building;
  const [end, back] = [x + w, z + d];
  const [near, far, crane] = ['#d9a066', '#8a5a4a', '#e0a23c'];
  const post = (index: number) => x + (index * w) / 3;
  const floor = (index: number) => (index * h) / 3;
  const thirds = [1, 2, 3].map(floor);
  const posts = [0, 1, 2, 3].map(post);

  brush.fill(topOf(x, z, end, back, 0.1), '#6b4247');
  for (const at of posts) brush.line([at, 0, back], [at, h, back], far, 0.4);
  for (const y of thirds) brush.line([x, y, back], [end, y, back], far, 0.4);
  brush.box(coreOf(building), 'steel');
  for (const y of thirds) {
    for (const at of [x, end]) brush.line([at, y, z], [at, y, back], far, 0.35);
  }
  for (const at of posts) brush.line([at, 0, z], [at, h, z], near, 0.45);
  for (const y of thirds) brush.line([x, y, z], [end, y, z], near, 0.45);
  // Two braces, and a sheet over one of the openings.
  brush.line([post(0), 0, z], [post(1), floor(1), z], near, 0.25);
  brush.line([post(2), floor(1), z], [post(3), floor(2), z], near, 0.25);
  brush.fill(frontOf(post(1), floor(1), post(2), floor(2), z), '#3a86d6');
  const boards = 8;
  for (let board = 0; board < boards; board++) {
    const at = x + (board * w) / boards;
    const colour = board % 2 ? '#33241a' : '#ffd257';
    brush.fill(frontOf(at, 0, at + w / boards, 1.7, z - 1.6), colour);
  }

  const [mast, top, depth] = [end - w * 0.2, h + 11, z + d * 0.6];
  const hook = mast - w * 0.55;
  brush.pole([mast, 0, depth], top + 2, 0.55, crane);
  brush.line([mast - w * 0.75, top, depth], [mast + w * 0.3, top, depth], crane, 0.5);
  brush.line([hook, top, depth], [hook, h + 3, depth], CITY_INK.dark, 0.18);
  for (const at of posts) brush.glow([at, h, z], 3.4, CITY_INK.lamp, 0.8);
  brush.glow([x + w / 2, 0, z - 2], w * 0.7, CITY_INK.lampGlow, 0.35, 0.45);
}

/** Scaffolding round the part that an upgrade adds, with a sheet and lamps. */
function drawScaffold(brush: CityBrush, { x, z, w, d, from = 0, to }: Box): void {
  const [end, back] = [x + w, z + d];
  const [near, far] = ['#d9a066', '#8a5a4a'];
  const floors = [0, 0.5, 1].map((part) => from + part * (to - from));
  const posts = [0, 0.5, 1].map((part) => x + part * w);
  for (const at of posts) brush.line([at, from, back], [at, to, back], far, 0.35);
  for (const y of floors.slice(1)) {
    brush.line([x, y, back], [end, y, back], far, 0.35);
    for (const at of [x, end]) brush.line([at, y, z], [at, y, back], far, 0.3);
  }
  const half = {
    x: x + w * 0.1,
    z: z + 1,
    w: w * 0.8,
    d: d - 2,
    from,
    to: from + (to - from) * 0.4,
  };
  brush.box(half, 'steel');
  for (const at of posts) brush.line([at, from, z], [at, to + 0.8, z], near, 0.4);
  for (const y of floors.slice(1)) brush.line([x, y, z], [end, y, z], near, 0.45);
  const [low = from, middle = from, high = to] = floors;
  brush.line([x, low, z], [x + w / 2, middle, z], near, 0.22);
  brush.fill(frontOf(x + w / 2, middle, end, high, z), '#3a86d6');
  for (const at of posts) brush.glow([at, to + 0.8, z], 2.6, CITY_INK.lamp, 0.8);
}

/**
 * Scaffolding in front of a damaged building while it is rebuilt: floors of planks to work on, with
 * sheets over some of its openings. Its lamps are the only light, because the building has none.
 */
function drawRebuild(brush: CityBrush, { x, z, w, d, from = 0, to }: Box): void {
  const [end, back] = [x + w, z + d];
  const [near, far] = ['#d9a066', '#8a5a4a'];
  const [bays, storeys] = [Math.round(w / 3.2), Math.round((to - from) / 4)];
  const post = (index: number) => x + (index * w) / bays;
  const floor = (index: number) => from + (index * (to - from)) / storeys;
  const posts = Array.from({ length: bays + 1 }, (_, index) => post(index));
  const floors = Array.from({ length: storeys }, (_, index) => floor(index + 1));
  for (const at of posts) brush.line([at, from, back], [at, to, back], far, 0.25);
  for (const y of floors) {
    brush.fill(topOf(x, z, end, back, y), '#7a5240');
    brush.line([x, y, back], [end, y, back], far, 0.25);
  }
  for (let storey = 0; storey < storeys; storey++) {
    // A sheet over every other storey, each time over another opening.
    const covered = Math.floor(storey / 2) % bays;
    const [low, high] = [floor(storey), floor(storey + 1)];
    if (storey % 2 === 1) {
      brush.fill(frontOf(post(covered), low, post(covered + 1), high, z), '#3a86d6');
    }
    const braced = (covered + 1) % bays;
    brush.line([post(braced), low, z], [post(braced + 1), high, z], near, 0.2);
  }
  for (const at of posts) brush.line([at, from, z], [at, to + 1, z], near, 0.35);
  for (const y of floors) brush.line([x, y, z], [end, y, z], near, 0.4);
  for (const at of [x, end]) brush.glow([at, to + 1, z], 2.6, CITY_INK.lamp, 0.8);
}

/** The paving round a building, which lies under the shadows. Nothing at an empty place. */
export function drawBuildingGround(
  brush: CityBrush,
  { x, z, w, d }: CityBuilding,
  { stage }: BuildingState,
): void {
  if (stage === 'empty') return;
  brush.fill(topOf(x - 1.5, z - 2.5, x + w + 1.5, z + d, 0), '#7a4a48');
  brush.fill(topOf(x - 1, z - 2, x + w + 1, z + d, 0), '#94594f');
}

/** Draws what stands at the place of a building, which is nothing while it is empty. */
export function drawBuilding(
  brush: CityBrush,
  building: CityBuilding,
  { stage, damaged, rebuilding }: BuildingState,
  text: CityText,
): void {
  if (stage === 'empty') return;
  // Each part has random numbers of its own, so that one doesn't change how another looks.
  const seed = CITY_BUILDINGS.indexOf(building);
  if (stage === 'underConstruction') {
    brush.seed(200 + seed);
    drawConstruction(brush, building);
    return;
  }
  const lights = lightsOf(brush, damaged);
  const drawAdded = () => {
    brush.seed(300 + seed);
    if (stage === 'upgraded') building.drawPart(brush, lights);
    else if (stage === 'upgrading') drawScaffold(brush, building.part);
  };
  if (building.partBehind) drawAdded();
  brush.seed(200 + seed);
  building.draw(brush, text, lights);
  if (!building.partBehind) drawAdded();
  if (!damaged) return;
  brush.seed(400 + seed);
  building.drawDamage(brush);
  if (rebuilding) drawRebuild(brush, building.scaffolding);
}

/** The boxes that the shadow of a building comes from. None while its place is empty. */
export function shadesOf(building: CityBuilding, { stage }: BuildingState): readonly Box[] {
  if (stage === 'empty') return [];
  if (stage === 'underConstruction') return [coreOf(building)];
  const { x, z, w, d, h, part } = building;
  const whole = { x, z, w, d, to: h };
  return stage === 'upgraded' ? [whole, part] : [whole];
}

/**
 * Draws a building alone, finished and in the middle of a picture of this size, for choosing it or
 * its upgrade. It is seen from where it will stand.
 */
export function drawBuildingPicture(
  brush: CityBrush,
  building: CityBuilding,
  upgraded: boolean,
  text: CityText,
  width: number,
  height: number,
): void {
  const { context } = brush;
  const { x, z, w, d, h, part } = building;
  const state: BuildingState = {
    stage: upgraded ? 'upgraded' : 'finished',
    damaged: false,
    rebuilding: false,
  };
  const middle = x + w / 2;
  const low = project(middle, 0, z);
  const high = project(middle, (upgraded ? Math.max(part.to, h) : h) + VAULT, z + d / 2);
  const zoom = Math.min(height / ((low.y - high.y) * 1.35), width / (w * low.scale * 1.5));
  const [left, top] = [
    width / 2 - low.x * zoom,
    height / 2 - ((low.y + high.y) / 2) * zoom,
  ] as const;
  context.setTransform(zoom, 0, 0, zoom, left, top);
  const sky = context.createLinearGradient(0, high.y - 60, 0, low.y);
  sky.addColorStop(0, '#7d3f45');
  sky.addColorStop(1, '#a3543f');
  context.fillStyle = sky;
  context.fillRect(-left / zoom, -top / zoom, width / zoom, height / zoom);
  brush.fill(topOf(middle - 200, z - 60, middle + 200, z + d + 6, 0), '#7f4a48');
  drawBuildingGround(brush, building, state);
  drawBuilding(brush, building, state, text);
}
