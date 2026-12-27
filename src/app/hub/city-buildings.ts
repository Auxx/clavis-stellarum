import { RESEARCH_BUILDINGS, type ResearchBuilding } from '../../game/campaign/visit';
import {
  type Box,
  CITY_INK,
  type CityBrush,
  frontOf,
  type Metres,
  mix,
  sideOf,
  topOf,
} from './city-brush';
import type { CityText } from './city-text';
import { project, type Standing } from './perspective';

/**
 * The buildings that the player adds to the city (REQ-HUB-007). Each has a place of its own, which
 * looks like the rest of the city until its building is chosen (D-5.15).
 */

/** What stands at the place of a building. */
export type BuildingState = 'empty' | 'underConstruction' | 'finished';
export type BuildingStates = Readonly<Record<ResearchBuilding, BuildingState>>;

/** What each place looks like, from the finished buildings and the one chosen in this visit. */
export function buildingStatesOf(
  finished: readonly ResearchBuilding[],
  chosen: ResearchBuilding | null,
): BuildingStates {
  const stateOf = (building: ResearchBuilding): BuildingState => {
    if (finished.includes(building)) return 'finished';
    return building === chosen ? 'underConstruction' : 'empty';
  };
  return {
    clinic: stateOf('clinic'),
    workshop: stateOf('workshop'),
    market: stateOf('market'),
  };
}

export const NO_BUILDINGS = buildingStatesOf([], null);

export const sameBuildings = (one: BuildingStates, other: BuildingStates): boolean =>
  RESEARCH_BUILDINGS.every((id) => one[id] === other[id]);

export interface CityBuilding extends Standing {
  readonly id: ResearchBuilding;
  readonly d: number;
  readonly h: number;
  /** The point on the building that its marker shows, finished or not. */
  readonly marker: Metres;
  /** How its label makes way for the others on a low screen, as a class of its marker. */
  readonly makesWay?: 'aside' | 'above';
  /** Draws it finished, without the ground that it stands on. */
  draw(brush: CityBrush, text: CityText): void;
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
  makesWay: 'above',
  draw(brush, text) {
    const { x, z, w, d, h } = clinic;
    const [middle, end] = [x + w / 2, x + w];
    const cool = '#8fe8e0';
    brush.box({ x, z, w, d, to: h }, 'pale');
    // A band of windows on each floor.
    for (let y = 5.6; y < h - 6; y += 3.7) {
      const lit = brush.chance() < 0.75;
      brush.fill(frontOf(x + 1, y, end - 1, y + 2, z), lit ? '#c8f3ee' : '#4a3a48');
      for (let at = x + 3; at < end - 1; at += 2.5) {
        brush.line([at, y, z], [at, y + 2, z], '#7a666c', 0.2);
      }
      brush.fill(sideOf(x, z + 1, y, z + d - 1, y + 2), '#ffe2b8');
    }
    brush.fill(frontOf(x + 3.5, 0, end - 3.5, 4, z), '#dffaf5');
    brush.line([middle, 0, z], [middle, 4, z], '#4f6f74', 0.3);

    const sign = z - 0.3;
    brush.fill(frontOf(x + 0.4, h - 5.6, end - 0.4, h - 0.4, z - 0.2), CITY_INK.darkest);
    HEARTBEAT.slice(1).forEach(([right, up], index) => {
      const [left, before] = HEARTBEAT[index] ?? [right, up];
      const y = h - 1.7;
      brush.line([x + left, y + before, sign], [x + right, y + up, sign], cool, 0.3);
    });
    brush.words(text.clinic, [middle, h - 5, sign], 2.5, cool);
    brush.glow([middle, h - 3, z], 11, cool, 0.35);
    brush.glow([middle, 0, z - 3], 11, cool, 0.4, 0.45);
    brush.drum(x + 8.6, z + 6, 2, h, h + 3, 'steel');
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
  makesWay: 'aside',
  draw(brush, text) {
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
    brush.words(text.workshop, [x + w / 2, 9.9, z - 0.3], 2.2, warm);
    // The open gate, with machines inside and its shutter rolled up.
    brush.fill(frontOf(x + 2, 0, x + 11, 5.2, z), '#ffcf80');
    for (const at of [3.4, 6, 8.6]) {
      const machine = frontOf(x + at, 0.3, x + at + 1.5, 1.6 + brush.chance() * 2, z);
      brush.fill(machine, '#7a4038');
    }
    brush.fill(frontOf(x + 2, 4.4, x + 11, 5.2, z), '#8f877a');
    brush.glow([x + w / 2, 10.6, z], 11, warm, 0.35);
    brush.glow([x + 6, 0, z - 3], 12, CITY_INK.lampGlow, 0.5, 0.45);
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
  draw(brush, text) {
    const { x, z, w, d, h } = market;
    const [middle, end, back] = [x + w / 2, x + w, z + d];
    brush.box({ x, z: back - 1, w, d: 1, to: h }, 'plum');
    brush.fill(topOf(x, z, end, back, 0.1), '#c98a56');
    brush.fill(frontOf(x + 0.5, 0, end - 0.5, h, z + 4), '#ffc777');
    // Counters with goods, and more goods on the wall behind them.
    const counters = 9;
    for (let index = 0; index < counters; index++) {
      const at = x + 1 + (index * (w - 2)) / counters;
      brush.fill(frontOf(at, 0, at + 2.5, 1.5, z + 1), '#54303a');
      const top = 2.2 + brush.chance() * 0.8;
      brush.fill(frontOf(at + 0.2, 1.5, at + 2.3, top, z + 1), goodsAt(index));
      const shelf = frontOf(at + 0.3, 3.6, at + 2, 5 + brush.chance(), z + 4);
      brush.fill(shelf, mix(goodsAt(index + 2), '#ffc777', 0.35));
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
    brush.outline(face, CITY_INK.lamp, 2.2);
    brush.words(text.market, [middle, h + 1, front - 0.1], 2.8, '#ffe0a0');
    brush.glow([middle, h + 2, z - 1], 13, '#ffb84a', 0.3);
    brush.glow([middle, 0, z - 2], 20, CITY_INK.lampGlow, 0.55, 0.45);
  },
};

export const CITY_BUILDINGS: readonly CityBuilding[] = [clinic, workshop, market];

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

/** The paving round a building, which lies under the shadows. Nothing at an empty place. */
export function drawBuildingGround(
  brush: CityBrush,
  { x, z, w, d }: CityBuilding,
  state: BuildingState,
): void {
  if (state === 'empty') return;
  brush.fill(topOf(x - 1.5, z - 2.5, x + w + 1.5, z + d, 0), '#7a4a48');
  brush.fill(topOf(x - 1, z - 2, x + w + 1, z + d, 0), '#94594f');
}

/** Draws what stands at the place of a building, which is nothing while it is empty. */
export function drawBuilding(
  brush: CityBrush,
  building: CityBuilding,
  state: BuildingState,
  text: CityText,
): void {
  if (state === 'finished') building.draw(brush, text);
  else if (state === 'underConstruction') drawConstruction(brush, building);
}

/** The box that the shadow of a building comes from, or nothing while its place is empty. */
export function shadeOf(building: CityBuilding, state: BuildingState): Box | undefined {
  if (state === 'empty') return undefined;
  if (state === 'underConstruction') return coreOf(building);
  const { x, z, w, d, h } = building;
  return { x, z, w, d, to: h };
}

/**
 * Draws a building alone, finished and in the middle of a picture of this size, for choosing it.
 * It is seen from where it will stand.
 */
export function drawBuildingPicture(
  brush: CityBrush,
  building: CityBuilding,
  text: CityText,
  width: number,
  height: number,
): void {
  const { context } = brush;
  const { x, z, w, d, h } = building;
  const middle = x + w / 2;
  const low = project(middle, 0, z);
  const high = project(middle, h + VAULT, z + d / 2);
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
  brush.seed(200 + CITY_BUILDINGS.indexOf(building));
  drawBuildingGround(brush, building, 'finished');
  drawBuilding(brush, building, 'finished', text);
}
