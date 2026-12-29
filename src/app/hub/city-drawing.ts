import type { HubBuilding } from '../../game/campaign/visit';
import { createRandom, nextFloat, nextInt } from '../../game/random';
import {
  type Box,
  circleOf,
  CITY_INK,
  type CityBrush,
  frontOf,
  type Metres,
  mix,
  outlineOf,
  ringOf,
  type Tone,
  topOf,
  WINDOW_GRID,
} from './city-brush';
import {
  type BuildingStates,
  CITY_BUILDINGS,
  drawBuilding,
  drawBuildingGround,
  shadesOf,
} from './city-buildings';
import { CITY_PLACES } from './city-places';
import type { CityText } from './city-text';
import { drawParkedScout, PARKED_SCOUT } from './city-scout';
import { CITY_HEIGHT, CITY_MAX_WIDTH, farToNear, project, type Standing } from './perspective';

/**
 * The central city of Hartmann-Valois (REQ-HUB-001): the square with its four places, and rows of
 * towers behind and beside it. It is drawn in layers, one over the other. The two large ones stand
 * still. What moves has small layers of its own, so that a frame draws only those.
 */

/** A part of the picture, in its own units. */
export interface Area {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface CityMoment {
  readonly debt: number;
  readonly seconds: number;
  /** What is painted, in the chosen language. */
  readonly text: CityText;
  /** What stands at the places of the buildings that the player adds. */
  readonly buildings: BuildingStates;
}

export interface CityLayer {
  readonly id: string;
  /** The part of the picture that it covers. */
  readonly area: Area;
  readonly moves: boolean;
  /** Whether there is anything to draw in it. If it is left out, there always is. */
  isNeeded?(buildings: BuildingStates): boolean;
  /** Draws it. What is outside `seen` may be left out. */
  draw(brush: CityBrush, moment: CityMoment, seen: Area): void;
}

const HALF = CITY_MAX_WIDTH / 2;
const WHOLE: Area = { left: -HALF, top: 0, right: HALF, bottom: CITY_HEIGHT };
/** Chosen by looking at the skyline it gives. */
const SEED = 11;
const TURN = 2 * Math.PI;

// ---- towers

interface Tower extends Standing {
  readonly d: number;
  readonly h: number;
  readonly tone: Tone;
  /** Doesn't get narrower towards its top, because something stands on its roof. */
  readonly plain?: boolean;
  readonly lit?: number;
  readonly seed: number;
}

/** The towers round the square, and the row behind it: x, z, width, depth, height and tone. */
const PLACED: readonly (readonly [number, number, number, number, number, Tone, boolean?])[] = [
  [-140, 84, 30, 30, 34, 'plum'],
  [-156, 118, 34, 26, 52, 'steel'],
  [-182, 100, 34, 30, 44, 'brick'],
  [-224, 96, 36, 32, 60, 'steel'],
  [-264, 108, 36, 32, 48, 'plum'],
  [104, 92, 32, 26, 42, 'plum'],
  [100, 122, 34, 26, 30, 'brick'],
  [144, 100, 34, 34, 50, 'steel'],
  [186, 94, 36, 32, 58, 'brick'],
  [228, 108, 36, 32, 44, 'steel'],
  [-62, 162, 38, 18, 34, 'brick', true],
  [-16, 168, 26, 18, 27, 'steel'],
  [52, 160, 24, 22, 38, 'brick'],
  [82, 164, 30, 22, 50, 'plum'],
  [120, 160, 40, 22, 34, 'steel'],
  [167, 162, 34, 22, 52, 'brick'],
  [209, 160, 36, 22, 40, 'plum'],
  [253, 162, 38, 22, 62, 'steel'],
  [299, 160, 34, 22, 44, 'brick'],
  [-104, 160, 36, 22, 42, 'plum'],
  [-150, 160, 38, 22, 56, 'brick'],
  [-194, 162, 36, 22, 38, 'steel'],
  [-238, 160, 36, 22, 60, 'plum'],
  [-282, 162, 36, 22, 46, 'brick'],
  [-326, 160, 36, 22, 54, 'steel'],
];

/** The rows further away: their distance, and the lowest and highest towers in them. */
const ROWS = [
  [202, 26, 58],
  [246, 30, 66],
  [300, 36, 80],
  [370, 40, 104],
] as const;
const ROW_TONES: readonly Tone[] = ['plum', 'brick', 'steel', 'plum', 'pale'];

function planTowers(): Tower[] {
  const towers: Tower[] = PLACED.map(([x, z, w, d, h, tone, plain = false], seed) => {
    return { x, z, w, d, h, tone, plain, seed };
  });
  const random = createRandom(SEED);
  const between = (low: number, high: number) => low + nextFloat(random) * (high - low);
  for (const [distance, low, high] of ROWS) {
    const reach = distance * 1.95;
    let x = -reach;
    while (x < reach) {
      const w = between(20, 38);
      const z = distance + between(-5, 5);
      const h = between(low, high);
      const tone = ROW_TONES[nextInt(random, ROW_TONES.length)] ?? 'plum';
      // A gap in the nearest row, over the middle of the square, leaves a view of the distance.
      const inGap = distance < 240 && Math.abs(x + w / 2 - 8) <= 13;
      if (!inGap) towers.push({ x, z, w, d: 24, h, tone, lit: 0.5, seed: towers.length });
      x += w + between(5, 12);
    }
  }
  return towers.sort(farToNear);
}

/** From here on, towers are behind the tram and in the layer at the back. */
const BACK_FROM = 158;
const TOWERS = planTowers();
const BACK_TOWERS = TOWERS.filter(({ z }) => z >= BACK_FROM);
const NEAR_TOWERS = TOWERS.filter(({ z }) => z < BACK_FROM);

/**
 * Windows whose light fails now and then: about where each is in metres, how many seconds pass
 * from one failure to the next, and how far it is ahead of the others.
 */
const FAILING = [
  { x: -35, y: 29.6, z: 162, every: 9, ahead: 5 },
  { x: -86, y: 18, z: 160, every: 13, ahead: 7 },
  { x: 90, y: 29.6, z: 164, every: 11, ahead: 4.5 },
  { x: 67, y: 14.4, z: 160, every: 8, ahead: 6 },
  { x: 5, y: 10.6, z: 168, every: 14, ahead: 12 },
  { x: -22, y: 34, z: 246, every: 10, ahead: 0.5 },
] as const;
/** How a light fails, in steps: it is on where there is a 1. */
const FAILURE = '0110100011000010';
const FAILURE_STEP = 0.14;

/** Whether the light of a failing window is on. */
export function isWindowLit(index: number, seconds: number): boolean {
  const failing = FAILING[index % FAILING.length];
  if (!failing) return true;
  const since = (seconds + failing.ahead) % failing.every;
  return FAILURE[Math.floor(since / FAILURE_STEP)] !== '0';
}

/** The lower left corner of the window of a tower that is nearest to a place. */
function windowNear({ x, y, z }: { x: number; y: number; z: number }): Metres {
  const tower = TOWERS.find((one) => Math.abs(one.z - z) <= 5 && one.x < x && one.x + one.w > x);
  if (!tower) throw new Error(`no tower at ${x}, ${z}`);
  const { across, up, left, low } = WINDOW_GRID;
  const column = Math.floor((x - tower.x - left) / across);
  const row = Math.round((y - 1 - low) / up);
  return [tower.x + left + Math.max(column, 0) * across, 1 + low + row * up, tower.z];
}

/** The failing windows, which have layers of their own. */
const FAILING_AT = FAILING.map(windowNear);

function drawTower(brush: CityBrush, tower: Tower): void {
  const { x, z, w, d, h, tone, lit } = tower;
  brush.seed(tower.seed);
  const stepped = !tower.plain && h > 26 && brush.chance() < 0.6;
  const to = stepped ? h * 0.7 : h;
  if (x <= 0) brush.shield(x, z, d, to * 0.35, to);
  const body: Box = { x, z, w, d, to };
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

/** Whether any of a tower, with its shield and the masts on its roof, is inside the area. */
function isSeen({ x, z, w, d, h }: Tower, { left, right }: Area): boolean {
  const across = [x - 6, x + w + 3].flatMap((edge) =>
    [z, z + d].flatMap((depth) => [project(edge, 0, depth).x, project(edge, h + 12, depth).x]),
  );
  return Math.max(...across) > left && Math.min(...across) < right;
}

// ---- sky and ground

/** The star in the picture. It never moves. */
const STAR = { x: -500, y: 78, radius: 78 };
const HILLS = [
  [-1700, 88],
  [-1350, 70],
  [-1000, 78],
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
  [1700, 86],
] as const;
/** The air plant in the middle of the square: the city sells its people the air. */
const AIR = { x: -6, z: 97, radius: 11.5, height: 6 };
/** How far the paving goes to each side, in metres. */
const PAVED = 270;

function drawSky(brush: CityBrush): void {
  const { context } = brush;
  const sky = context.createLinearGradient(0, -20, 0, 130);
  sky.addColorStop(0, '#5a2a44');
  sky.addColorStop(0.6, '#b04a3c');
  sky.addColorStop(1, '#f2a058');
  context.fillStyle = sky;
  context.fillRect(-HALF, 0, CITY_MAX_WIDTH, 200);
  brush.disc(STAR.x, STAR.y, STAR.radius * 1.44, 'rgba(255,180,106,.4)');
  brush.disc(STAR.x, STAR.y, STAR.radius, '#ffd08a');
  const hills = HILLS.map(([x, y]) => ({ x, y }));
  brush.fill([{ x: -HALF, y: 240 }, ...hills, { x: HALF, y: 240 }], '#a34d3e');
}

function drawGround(brush: CityBrush): void {
  const { context } = brush;
  const ground = context.createLinearGradient(0, 100, 0, CITY_HEIGHT);
  ground.addColorStop(0, '#c0634a');
  ground.addColorStop(0.4, '#9a5448');
  ground.addColorStop(1, '#84483f');
  context.fillStyle = ground;
  context.fillRect(-HALF, 118, CITY_MAX_WIDTH, CITY_HEIGHT);
  const joint = 'rgba(60,28,34,.28)';
  for (let z = 60; z < 160; z += 6) brush.line([-PAVED, 0, z], [PAVED, 0, z], joint, 0.16);
  for (let x = -PAVED; x <= PAVED; x += 6) brush.line([x, 0, 56], [x, 0, 160], joint, 0.16);

  // The round pavement about the air plant.
  const { x: middle, z: depth } = AIR;
  for (const [radius, colour] of [
    [33, '#a8624f'],
    [31.6, '#8d5047'],
    [24, '#a05c4d'],
  ] as const) {
    brush.fill(ringOf(middle, 0, depth, radius, 60), colour);
  }
  for (let ray = 0; ray < 24; ray++) {
    const angle = (ray / 24) * TURN;
    const at = (radius: number): Metres => [
      middle + radius * Math.cos(angle),
      0,
      depth + radius * Math.sin(angle),
    ];
    brush.line(at(16), at(24), '#7a443f', 0.25);
  }

  // The road in front, with its markings.
  brush.fill(topOf(-PAVED, 60, PAVED, 70, 0), '#5e363c');
  for (let x = -PAVED; x < PAVED; x += 8) brush.fill(topOf(x, 64.7, x + 4, 65.3, 0), '#d9a066');
}

/** The shadows of all buildings as one shape, so that they don't darken each other. */
function drawShadows(brush: CityBrush, buildings: BuildingStates): void {
  const { context } = brush;
  const boxOf = ({ x, z, w, d, h }: Pick<Tower, 'x' | 'z' | 'w' | 'd' | 'h'>): Metres[] =>
    [x, x + w].flatMap((across) =>
      [z, z + d].flatMap((along): Metres[] => [
        [across, 0, along],
        [across, h, along],
      ]),
    );
  const plant = [0, AIR.height].flatMap((y) => circleOf(AIR.x, y, AIR.z, AIR.radius));
  const solids = [
    ...TOWERS.filter(({ z }) => z < 200).map(boxOf),
    ...CITY_PLACES.map((place) => place.solid ?? boxOf(place)),
    ...CITY_BUILDINGS.flatMap((building) =>
      shadesOf(building, buildings[building.id]).map((shade) => boxOf({ ...shade, h: shade.to })),
    ),
    plant,
    PARKED_SCOUT.solid,
  ];
  context.beginPath();
  for (const solid of solids) {
    // A shadow falls to the right, and a little away from the viewer.
    const fallen = solid.map(([x, y, z]) => project(x + y * 0.85, 0, z + y * 0.24));
    outlineOf(fallen).forEach(({ x, y }, index) => {
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.closePath();
  }
  context.fillStyle = 'rgba(38,14,32,.5)';
  context.fill('nonzero');
}

/** The air in front of what is further away than `z`, so that the distance shows. */
function drawHaze({ context }: CityBrush, z: number, strength: number): void {
  const bottom = project(0, 0, z).y + 20;
  const height = 350;
  const haze = context.createLinearGradient(0, bottom - height, 0, bottom);
  haze.addColorStop(0, 'rgba(226,120,74,0)');
  haze.addColorStop(0.75, `rgba(226,120,74,${strength})`);
  haze.addColorStop(1, 'rgba(226,120,74,0)');
  context.fillStyle = haze;
  context.fillRect(-HALF, bottom - height, CITY_MAX_WIDTH, height);
}

/** Where there is haze between two rows, and how much, from far to near. */
const HAZES = [
  [335, 0.5],
  [275, 0.42],
  [226, 0.36],
  [190, 0.3],
] as const;

/** The air between the last towers and the square. */
const NEAREST_HAZE = [160, 0.16] as const;

// ---- the square

const TRACK = { y: 24, z: 154, half: 330 };

function drawTrack(brush: CityBrush): void {
  const { y, z, half } = TRACK;
  for (let x = -300; x <= 300; x += 30) {
    // Dispatch stands in front of this one.
    if (x !== 30) brush.box({ x: x - 1, z: z + 1, w: 2, d: 2, to: y - 1 }, 'steel');
  }
  brush.box({ x: -half, z, w: 2 * half, d: 4, from: y - 1.4, to: y }, 'steel');
}

function drawBillboard(brush: CityBrush, text: CityText): void {
  const [x, end, z] = [-62, -24, 160];
  for (const post of [-56, -30]) brush.line([post, 34, z], [post, 44, z], CITY_INK.dark, 0.8);
  brush.fill(frontOf(x, 42, end, 57, z), '#22344f');
  brush.fill(frontOf(x + 0.8, 42.8, end - 0.8, 56.2, z), '#3a86d6');
  const bubble = project(-28.6, 46.4, z);
  brush.disc(bubble.x, bubble.y, 2.6 * bubble.scale, '#7db8f0');
  brush.words(text.breatheEasy, [x + 2.4, 50.4, z], 4.2, '#e9e9e9', 'left');
  brush.words(text.payMonthly, [x + 2.4, 45, z], 3.4, '#cfe4f2', 'left', 500);
  brush.glow([-43, 49, z], 24, '#4a9cf0', 0.3);
}

type Crate = readonly [x: number, z: number, y: number, tone: Tone];
/** The containers on each side of the stores, from far to near and from low to high. */
const CRATES_LEFT: readonly Crate[] = [
  [-45, 122, 0, 'blue'],
  [-45, 116, 0, 'blue'],
  [-45, 116, 3, 'brick'],
];
const CRATES_RIGHT: readonly Crate[] = [
  [-1, 137, 0, 'brick'],
  [-1, 137, 3, 'pale'],
  [6.2, 135, 0, 'blue'],
  [6.2, 135, 3, 'blue'],
  [-1, 129, 0, 'pale'],
  [6.2, 127, 0, 'brick'],
];

function drawCrates(brush: CityBrush, crates: readonly Crate[]): void {
  for (const [x, z, y, tone] of crates) {
    brush.box({ x, z, w: 6.4, d: 3, from: y, to: y + 3 }, tone);
    for (let rib = 1; rib < 6; rib++) {
      const at = x + rib * 1.07;
      brush.line([at, y + 0.3, z], [at, y + 2.7, z], 'rgba(29,14,18,.45)', 0.14);
    }
  }
}

function drawAirPlant(brush: CityBrush): void {
  const { x, z, radius, height } = AIR;
  brush.fill(ringOf(x, 0.05, z, radius + 5), '#7a4a48');
  brush.fill(ringOf(x, 0.1, z, radius + 4), '#94594f');
  brush.drum(x, z, radius, 0, height, 'blue');
  for (let pane = 1; pane < 40; pane += 2) {
    const start = (pane + 0.1) / 40;
    brush.pane([x, 1.2, z], radius + 0.05, 4.2, start, start + 0.02, '#8fdcf0');
  }
}

/** The market stalls, with the two colours of their awnings. */
const STALLS = [
  [20, 112, '#3a86d6', '#e9dcc6'],
  [30, 112, '#e07b3c', '#e9dcc6'],
  [22, 101, '#c9561f', '#f0c08a'],
  [33, 99, '#3a86d6', '#bfe0ee'],
  [24, 90, '#7a5a8a', '#e9dcc6'],
  [36, 86, '#e07b3c', '#e9dcc6'],
  [-34, 104, '#e07b3c', '#e9dcc6'],
  [-33.5, 93.5, '#3a86d6', '#e9dcc6'],
  [-33, 83, '#c9561f', '#f0c08a'],
] as const;
const STALL_WIDTH = 7;

function drawStall(brush: CityBrush, [x, z, one, other]: (typeof STALLS)[number]): void {
  const end = x + STALL_WIDTH;
  for (const post of [x, end]) brush.line([post, 0, z], [post, 3.6, z], CITY_INK.dark, 0.3);
  brush.fill(frontOf(x + 0.4, 0, end - 0.4, 1.4, z), '#54303a');
  brush.glow([x + STALL_WIDTH / 2, 1, z - 1], 7, CITY_INK.lampGlow, 0.6, 0.6);
  for (let stripe = 0; stripe < 5; stripe++) {
    const left = x + (stripe * STALL_WIDTH) / 5;
    const right = left + STALL_WIDTH / 5;
    const colour = stripe % 2 ? one : other;
    const ridge = [project(right, 5, z + 2), project(left, 5, z + 2)];
    brush.fill([project(left, 3.4, z - 1), project(right, 3.4, z - 1), ...ridge], colour);
    brush.fill(
      [...ridge, project(left, 3.6, z + 5), project(right, 3.6, z + 5)],
      mix(colour, CITY_INK.dark, 0.35),
    );
  }
}

const LAMP_POSTS = [
  [-24, 78],
  [12, 78],
  [46, 78],
  [-58, 78],
  [50, 98],
  [-28, 112],
  [10, 116],
] as const;

function drawLampPosts(brush: CityBrush): void {
  for (const [x, z] of LAMP_POSTS) {
    brush.line([x, 0, z], [x, 9, z], CITY_INK.dark, 0.4);
    brush.glow([x, 9, z], 5, CITY_INK.lamp, 0.9);
    brush.glow([x, 0, z], 9, CITY_INK.lampGlow, 0.35, 0.45);
  }
  brush.cable([12, 9, 78], [46, 9, 78], 2, 12);
  brush.cable([-24, 9, 78], [-58, 9, 78], 2, 12);
  brush.cable([50, 9, 98], [10, 9, 116], 2, 14);
}

/** The strings of lamps that meet over the air plant, and the pole that holds them. */
function drawPole(brush: CityBrush): void {
  const top: Metres = [AIR.x, 14, AIR.z];
  brush.line([AIR.x, AIR.height, AIR.z], top, CITY_INK.dark, 0.5);
  brush.cable([-24, 9, 78], top, 2, 9);
  brush.cable([12, 9, 78], top, 2, 9);
  brush.cable([-28, 9, 112], top, 2, 8);
  brush.cable([10, 9, 116], top, 2, 8);
}

/** Rays that spread from the star over the city. */
function drawRays({ context }: CityBrush): void {
  const light = context.createRadialGradient(STAR.x, STAR.y, STAR.radius, STAR.x, STAR.y, 1500);
  light.addColorStop(0, 'rgba(255,170,90,0)');
  light.addColorStop(0.12, 'rgba(255,170,90,.17)');
  light.addColorStop(1, 'rgba(255,150,80,0)');
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.fillStyle = light;
  for (const [from, to] of [
    [0.3, 0.42],
    [0.55, 0.62],
    [0.74, 0.95],
    [1.2, 1.32],
  ] as const) {
    context.beginPath();
    context.moveTo(STAR.x, STAR.y);
    context.arc(STAR.x, STAR.y, 1500, from, to);
    context.closePath();
    context.fill();
  }
  context.restore();
}

/** The lower edge of the picture is darker. */
function drawVignette({ context }: CityBrush): void {
  const shade = context.createLinearGradient(0, 640, 0, CITY_HEIGHT);
  shade.addColorStop(0, 'rgba(29,14,18,0)');
  shade.addColorStop(1, 'rgba(29,14,18,.55)');
  context.fillStyle = shade;
  context.fillRect(-HALF, 640, CITY_MAX_WIDTH, CITY_HEIGHT - 640);
}

/** Draws a thing only while the place of a building is empty, because the building takes its place. */
const until =
  (id: HubBuilding, draw: (brush: CityBrush) => void) =>
  (brush: CityBrush, { buildings }: CityMoment) => {
    if (buildings[id].stage === 'empty') draw(brush);
  };

/** What stands on the square, from far to near. */
const ON_SQUARE = [
  ...NEAR_TOWERS.map((tower) => ({
    ...tower,
    draw: (brush: CityBrush, _moment: CityMoment, seen: Area) => {
      if (isSeen(tower, seen)) drawTower(brush, tower);
    },
  })),
  ...CITY_PLACES.map((place, index) => ({
    x: place.x,
    z: place.z,
    w: place.w,
    draw: (brush: CityBrush, moment: CityMoment) => {
      brush.seed(100 + index);
      place.draw(brush, moment);
    },
  })),
  ...CITY_BUILDINGS.map((building) => ({
    x: building.x,
    z: building.z,
    w: building.w,
    draw: (brush: CityBrush, { buildings, text }: CityMoment) =>
      drawBuilding(brush, building, buildings[building.id], text),
  })),
  ...STALLS.map((stall) => {
    const draw = (brush: CityBrush) => drawStall(brush, stall);
    const [x, z] = stall;
    // Those on the right stand where the market goes, and those on the left where the bar goes.
    return { x, z, w: STALL_WIDTH, draw: until(x > 0 ? 'market' : 'bar', draw) };
  }),
  { x: -45, z: 116, w: 6.4, draw: (brush: CityBrush) => drawCrates(brush, CRATES_LEFT) },
  {
    x: -1,
    z: 126,
    w: 13.6,
    draw: until('clinic', (brush) => drawCrates(brush, CRATES_RIGHT)),
  },
  { ...PARKED_SCOUT, draw: drawParkedScout },
  { x: AIR.x - AIR.radius, z: AIR.z, w: 2 * AIR.radius, draw: drawAirPlant },
].sort(farToNear);

// ---- what moves

const TRAM = { cars: 3, length: 13.6, step: 14.5, speed: 13 };

function drawTram(brush: CityBrush, seconds: number): void {
  const { y, z, half } = TRACK;
  const round = 2 * half + TRAM.cars * TRAM.step;
  // Two on the track, so that a narrow screen isn't without one for long.
  for (const ahead of [0, round / 2]) {
    const front = -half + ((seconds * TRAM.speed + ahead) % round);
    for (let car = 0; car < TRAM.cars; car++) {
      const x = front - car * TRAM.step;
      brush.box({ x, z, w: TRAM.length, d: 4, from: y + 0.3, to: y + 5 }, 'blue');
      for (let pane = 0; pane < 5; pane++) {
        const left = x + 0.8 + pane * 2.5;
        brush.fill(frontOf(left, y + 2.2, left + 1.9, y + 4.2, z), '#ffe0a0');
      }
    }
  }
}

/** The opening of the air plant, with its fan and the lamps that hang in front of it. */
function drawFan(brush: CityBrush, seconds: number): void {
  const { x, z, radius, height } = AIR;
  const { context } = brush;
  const opening = radius - 1.2;
  context.save();
  brush.path(ringOf(x, height, z, opening));
  context.clip();
  brush.fill(ringOf(x, height, z, opening), '#17212f');
  brush.glow([x, height, z], 12, '#4ab8e0', 0.4, 0.5);
  const blades = 5;
  for (let blade = 0; blade < blades; blade++) {
    const angle = seconds * 0.7 + (blade / blades) * TURN;
    const at = (turn: number, out: number) =>
      project(x + out * Math.cos(angle + turn), height + 0.1, z + out * Math.sin(angle + turn));
    const tip = radius - 1.8;
    brush.fill([at(0, 2), at(0.12, tip), at(0.5, tip), at(0.75, 2)], '#557eae');
  }
  brush.fill(ringOf(x, height + 0.4, z, 2.6, 20), '#c9a48c');
  brush.fill(ringOf(x - 0.4, height + 0.6, z, 1.7, 20), '#f0ae74');
  drawPole(brush);
  drawRays(brush);
  drawVignette(brush);
  context.restore();
}

/** Something that rises in puffs and gets thinner. Lengths are in metres. */
interface Plume {
  readonly colour: string;
  readonly strength: number;
  readonly drift: number;
  readonly rise: number;
  /** The size of a puff when it comes out, and how much it grows. */
  readonly reach: readonly [from: number, growth: number];
  readonly puffs: number;
}
const STEAM_PLUME: Plume = {
  colour: '#f0c8a8',
  strength: 0.42,
  drift: 7,
  rise: 15,
  reach: [2, 6],
  puffs: 5,
};
/** The smoke of a damaged building. It goes up more steeply, not to cover what is beside it. */
const SMOKE_PLUME: Plume = {
  colour: '#2e1c26',
  strength: 0.85,
  drift: 4,
  rise: 14,
  reach: [2, 3.6],
  puffs: 9,
};

/** Where steam comes out, and how far each is ahead of the others. */
const STEAM = {
  left: [-90, 42, 170, 0],
  right: [66, 38, 170, 0.7],
} as const;

function drawPlume(
  { context }: CityBrush,
  [x, y, z]: Metres,
  { colour, strength, drift, rise, reach: [from, growth], puffs }: Plume,
  seconds: number,
  ahead = 0,
): void {
  for (let puff = 0; puff < puffs; puff++) {
    const age = (seconds * 0.16 + puff / puffs + ahead) % 1;
    const at = project(x + age * drift, y + age * rise, z);
    const reach = (from + age * growth) * at.scale;
    const cloud = context.createRadialGradient(at.x, at.y, 0, at.x, at.y, reach);
    cloud.addColorStop(0, colour);
    cloud.addColorStop(1, `${colour}00`);
    context.globalAlpha = strength * Math.sin(age * Math.PI);
    context.fillStyle = cloud;
    context.fillRect(at.x - reach, at.y - reach, 2 * reach, 2 * reach);
  }
  context.globalAlpha = 1;
}

/** The part of the picture that a plume from here can reach. */
function plumeArea([x, y, z]: Metres, { drift, rise, reach: [from, growth] }: Plume): Area {
  const [first, last] = [project(x, y, z), project(x + drift, y + rise, z)];
  // A puff grows on its way up, so none is larger than the last one.
  const large = (from + growth) * last.scale;
  return {
    left: Math.max(Math.min(first.x, last.x) - large, WHOLE.left),
    top: Math.max(last.y - large, WHOLE.top),
    right: Math.min(Math.max(first.x, last.x) + large, WHOLE.right),
    bottom: Math.min(first.y + large, WHOLE.bottom),
  };
}

/** The part of the picture round some points in metres, with room for what reaches over them. */
function areaRound(points: readonly Metres[], room: number): Area {
  const projected = points.map((point) => project(...point));
  const across = projected.map(({ x }) => x);
  const down = projected.map(({ y }) => y);
  return {
    left: Math.max(Math.min(...across) - room, WHOLE.left),
    top: Math.max(Math.min(...down) - room, WHOLE.top),
    right: Math.min(Math.max(...across) + room, WHOLE.right),
    bottom: Math.min(Math.max(...down) + room, WHOLE.bottom),
  };
}

const steamLayer = (id: keyof typeof STEAM): CityLayer => {
  const [x, y, z, ahead] = STEAM[id];
  return {
    id: `steam-${id}`,
    area: plumeArea([x, y, z], STEAM_PLUME),
    moves: true,
    draw: (brush, { seconds }) => drawPlume(brush, [x, y, z], STEAM_PLUME, seconds, ahead),
  };
};

/** The smoke over the damaged buildings until they are rebuilt, which stands still like all else for less motion. */
const smokeLayers = CITY_BUILDINGS.map(({ id, smoke }): CityLayer => ({
  id: `smoke-${id}`,
  area: plumeArea(smoke, SMOKE_PLUME),
  moves: true,
  isNeeded: (buildings) => buildings[id].damaged && !buildings[id].rebuilding,
  draw: (brush, { seconds }) => drawPlume(brush, smoke, SMOKE_PLUME, seconds),
}));

const windowLayers = FAILING_AT.map((at, index): CityLayer => {
  const [x, y, z] = at;
  return {
    id: `window-${index}`,
    area: areaRound([at, [x + 1.7, y + 1.9, z]], 2),
    moves: true,
    draw(brush, { seconds }) {
      const { context } = brush;
      brush.window(at, isWindowLit(index, seconds));
      // The air in front of it, as for the windows beside it, and only over the window.
      context.save();
      context.globalCompositeOperation = 'source-atop';
      for (const [from, strength] of HAZES) if (from <= z) drawHaze(brush, from, strength);
      drawHaze(brush, ...NEAREST_HAZE);
      context.restore();
    },
  };
});

// ---- the layers

const back: CityLayer = {
  id: 'back',
  area: WHOLE,
  moves: false,
  draw(brush, { text, buildings }, seen) {
    drawSky(brush);
    drawGround(brush);
    for (const building of CITY_BUILDINGS) {
      drawBuildingGround(brush, building, buildings[building.id]);
    }
    for (const place of CITY_PLACES) place.drawGround?.(brush);
    drawShadows(brush, buildings);
    let drawn = 0;
    for (const tower of BACK_TOWERS) {
      for (let haze = HAZES[drawn]; haze && tower.z < haze[0]; haze = HAZES[++drawn]) {
        drawHaze(brush, haze[0], haze[1]);
      }
      if (isSeen(tower, seen)) drawTower(brush, tower);
    }
    brush.neon(text.beds, [-80, 38, 159.8], '#ff8fb0');
    brush.neon(text.loans, [99, 45, 163.8], '#5fe0d0');
    drawBillboard(brush, text);
    drawHaze(brush, ...NEAREST_HAZE);
    drawTrack(brush);
  },
};

const tram: CityLayer = {
  id: 'tram',
  area: areaRound(
    [
      [-TRACK.half, TRACK.y, TRACK.z],
      [TRACK.half, TRACK.y + 5, TRACK.z + 4],
      [0, TRACK.y, TRACK.z],
      [0, TRACK.y + 5, TRACK.z + 4],
    ],
    2,
  ),
  moves: true,
  draw: (brush, { seconds }) => drawTram(brush, seconds),
};

const square: CityLayer = {
  id: 'square',
  area: WHOLE,
  moves: false,
  draw(brush, moment, seen) {
    for (const thing of ON_SQUARE) thing.draw(brush, moment, seen);
    drawLampPosts(brush);
    drawPole(brush);
    brush.cable([-54, 20, 126.7], [16, 40, 134], 7);
    brush.cable([46, 44, 136], [104, 40, 100], 9);
    brush.cable([46, 38, 136], [104, 36, 96], 9);
    brush.neon(moment.text.air, [-115, 31, 83.8], '#5fe0d0');
    brush.neon(moment.text.suits, [109, 38, 91.8], '#ff8fb0');
    drawRays(brush);
    drawVignette(brush);
  },
};

const fan: CityLayer = {
  id: 'fan',
  area: areaRound(ringOfMetres(AIR.radius), 2),
  moves: true,
  draw: (brush, { seconds }) => drawFan(brush, seconds),
};

function ringOfMetres(radius: number): Metres[] {
  return [0, 1, 2, 3].map((quarter) => {
    const angle = (quarter * Math.PI) / 2;
    return [AIR.x + radius * Math.cos(angle), AIR.height, AIR.z + radius * Math.sin(angle)];
  });
}

/** From back to front. */
export const CITY_LAYERS: readonly CityLayer[] = [
  back,
  ...windowLayers,
  tram,
  square,
  fan,
  steamLayer('left'),
  steamLayer('right'),
  ...smokeLayers,
];
