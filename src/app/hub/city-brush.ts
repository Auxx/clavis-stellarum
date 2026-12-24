import { createRandom, nextFloat, type RandomState } from '../../game/random';
import { EYE, project, type Projected } from './perspective';

/** The colours of a box: its front, its left and right wall, and its roof. */
const TONES = {
  plum: ['#6d414a', '#d07c4c', '#38212b', '#9a5f56'],
  brick: ['#7d4a43', '#e08b50', '#432630', '#a96b58'],
  steel: ['#5f5160', '#cf8a62', '#302836', '#8b7076'],
  blue: ['#3d5f8c', '#c98f74', '#22344f', '#6f87a8'],
  pale: ['#a08278', '#f0ae74', '#5a444a', '#c9a48c'],
} as const;
export type Tone = keyof typeof TONES;

export const CITY_INK = {
  dark: '#2b1519',
  darkest: '#1d0e12',
  windowDark: '#3a2029',
  lamp: '#ffd98a',
  lampGlow: '#ffb050',
  beacon: '#ff6a4a',
  haze: '#c4664a',
  /** What the things closest to the viewer are darkened with. */
  near: '#24101c',
} as const;
const LAMPS = ['#ffd98a', '#ffc46a', '#ffe7b0'] as const;

/** Where the haze begins, over how many metres it closes in, and how thick it gets. */
const HAZE = { from: 135, over: 330, most: 0.78 };
const TURN = 2 * Math.PI;
/** Where the windows on a front are: from one to the next, and the first from the corner. */
export const WINDOW_GRID = { across: 3.2, up: 3.8, left: 1.6, low: 2 } as const;

export type Point = Pick<Projected, 'x' | 'y'>;
export type Metres = readonly [x: number, y: number, z: number];

const channel = (colour: string, at: number) => parseInt(colour.slice(at, at + 2), 16);

/** A colour between two, as `#rrggbb`. */
export function mix(from: string, to: string, part: number): string {
  let mixed = '#';
  for (const at of [1, 3, 5]) {
    const start = channel(from, at);
    const value = Math.round(start + (channel(to, at) - start) * part);
    mixed += value.toString(16).padStart(2, '0');
  }
  return mixed;
}

/** What a colour looks like at a distance. What is close to the viewer is a little darker. */
export function hazy(colour: string, z: number): string {
  const part = Math.min(Math.max((z - HAZE.from) / HAZE.over, 0), HAZE.most);
  return mix(z < 159 ? mix(colour, CITY_INK.near, 0.2) : colour, CITY_INK.haze, part);
}

export const frontOf = (x0: number, y0: number, x1: number, y1: number, z: number): Projected[] => [
  project(x0, y0, z),
  project(x1, y0, z),
  project(x1, y1, z),
  project(x0, y1, z),
];

export const sideOf = (x: number, z0: number, y0: number, z1: number, y1: number): Projected[] => [
  project(x, y0, z0),
  project(x, y0, z1),
  project(x, y1, z1),
  project(x, y1, z0),
];

export const topOf = (x0: number, z0: number, x1: number, z1: number, y: number): Projected[] => [
  project(x0, y, z0),
  project(x1, y, z0),
  project(x1, y, z1),
  project(x0, y, z1),
];

/** Points on a level circle. */
export const circleOf = (x: number, y: number, z: number, radius: number, corners = 40): Metres[] =>
  Array.from({ length: corners }, (_, corner) => {
    const angle = (corner / corners) * TURN;
    return [x + radius * Math.cos(angle), y, z + radius * Math.sin(angle)];
  });

/** A level circle in the picture. */
export const ringOf = (...circle: Parameters<typeof circleOf>): Projected[] =>
  circleOf(...circle).map((point) => project(...point));

/** The outline round a set of points. */
export function outlineOf(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly Point[]) => {
    const edge: Point[] = [];
    for (const point of list) {
      for (;;) {
        const last = edge.at(-1);
        const before = edge.at(-2);
        if (!last || !before) break;
        const turn =
          (last.x - before.x) * (point.y - before.y) - (last.y - before.y) * (point.x - before.x);
        if (turn > 0) break;
        edge.pop();
      }
      edge.push(point);
    }
    return edge.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export interface Box {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly from?: number;
  readonly to: number;
}

/**
 * Draws simple shapes, placed in metres, in perspective and with flat shading. The star is low on
 * the left, so left walls are bright and shadows fall to the right.
 */
export class CityBrush {
  private random: RandomState = createRandom(0);

  constructor(readonly context: CanvasRenderingContext2D) {
    context.lineJoin = 'round';
  }

  /** Starts the random numbers anew, so that a thing looks the same whatever else is drawn. */
  seed(seed: number): void {
    this.random = createRandom(seed);
  }

  chance(): number {
    return nextFloat(this.random);
  }

  between(low: number, high: number): number {
    return low + this.chance() * (high - low);
  }

  path(points: readonly Point[]): void {
    const { context } = this;
    context.beginPath();
    points.forEach(({ x, y }, index) => {
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.closePath();
  }

  fill(points: readonly Point[], ink: string | CanvasGradient): void {
    const { context } = this;
    this.path(points);
    context.fillStyle = ink;
    context.fill();
    // Closes the hairline between shapes that share an edge.
    context.strokeStyle = ink;
    context.lineWidth = 0.6;
    context.stroke();
  }

  outline(points: readonly Point[], colour: string, width: number): void {
    this.path(points);
    this.context.strokeStyle = colour;
    this.context.lineWidth = width;
    this.context.stroke();
  }

  /** A line that is `width` metres thick. */
  line(from: Metres, to: Metres, colour: string, width: number): void {
    const { context } = this;
    const a = project(...from);
    const b = project(...to);
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.strokeStyle = colour;
    context.lineWidth = (width * (a.scale + b.scale)) / 2;
    context.stroke();
  }

  /** A circle on the picture itself, in its units. */
  disc(x: number, y: number, radius: number, colour: string): void {
    const { context } = this;
    context.beginPath();
    context.arc(x, y, radius, 0, TURN);
    context.fillStyle = colour;
    context.fill();
  }

  /** Light round a point, `radius` metres wide. `flat` presses it onto the ground. */
  glow(at: Metres, radius: number, colour: string, strength: number, flat = 1): void {
    const { context } = this;
    const { x, y, scale } = project(...at);
    const reach = radius * scale;
    context.save();
    context.globalCompositeOperation = 'lighter';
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
  wall(points: readonly Point[], colour: string, z: number): void {
    const heights = points.map(({ y }) => y);
    const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
    const shade = this.context.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, hazy(colour, z));
    shade.addColorStop(1, hazy(mix(colour, CITY_INK.dark, 0.5), z));
    this.fill(points, shade);
  }

  /** A box with its roof, and with the one side wall that can be seen. */
  box({ x, z, w, d, from = 0, to }: Box, tone: Tone): void {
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
  windows({ x, z, w, d, from = 0, to }: Box, lit = 0.42, without?: Metres): void {
    const end = x + w;
    const back = z + d;
    const side = x > 0 ? x : end < 0 ? end : undefined;
    const lamp = () => hazy(LAMPS[Math.floor(this.chance() * LAMPS.length)] ?? LAMPS[0], z * 0.8);
    const dark = hazy(CITY_INK.windowDark, z);
    const sideDark = hazy(x > 0 ? '#8d4a37' : '#24141c', z);
    for (let y = from + WINDOW_GRID.low; y < to - 2.4; y += WINDOW_GRID.up) {
      for (let at = x + WINDOW_GRID.left; at < end - 2; at += WINDOW_GRID.across) {
        const colour = this.chance() < lit ? lamp() : dark;
        const left = without && Math.hypot(without[0] - at, without[1] - y) < 1;
        if (!left) this.fill(frontOf(at, y, at + 1.7, y + 1.9, z), colour);
      }
      if (side === undefined) continue;
      for (let at = z + 2; at < back - 2; at += 3.6) {
        const colour = this.chance() < lit * 0.8 ? lamp() : sideDark;
        this.fill(sideOf(side, at, y, at + 1.7, y + 1.9), colour);
      }
    }
  }

  /** One window on a front, from its lower left corner. */
  window([x, y, z]: Metres, lit: boolean): void {
    const colour = lit ? hazy(LAMPS[0], z * 0.8) : hazy(CITY_INK.windowDark, z);
    this.fill(frontOf(x, y, x + 1.7, y + 1.9, z), colour);
  }

  /** A standing cylinder. */
  drum(x: number, z: number, radius: number, from: number, to: number, tone: Tone): void {
    const [front, left, right, roof] = TONES[tone];
    const corners = 40;
    for (let corner = 0; corner < corners; corner++) {
      const facing = Math.cos(((corner + 0.5) / corners) * TURN);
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
  pane(
    [x, y, z]: Metres,
    radius: number,
    to: number,
    start: number,
    end: number,
    colour: string,
  ): void {
    const middle = ((start + end) / 2) * TURN;
    // Seen if it faces the viewer, who stands at 0, 0.
    if (x * Math.cos(middle) + z * Math.sin(middle) + radius > 0) return;
    const at = (turn: number, height: number) =>
      project(x + radius * Math.cos(turn * TURN), height, z + radius * Math.sin(turn * TURN));
    this.fill([at(start, y), at(end, y), at(end, to), at(start, to)], colour);
  }

  /** What stands on a roof: the low wall round it, tanks, sheds and masts. */
  clutter(x: number, z: number, w: number, d: number, y: number): void {
    const [front, left, right] = TONES.steel;
    this.fill(sideOf(x, z, y, z + d, y + 1), hazy(left, z));
    this.fill(sideOf(x + w, z, y, z + d, y + 1), hazy(right, z));
    this.fill(frontOf(x, y, x + w, y + 1, z), hazy(front, z));
    const count = 1 + Math.floor(this.chance() * 3);
    for (let index = 0; index < count; index++) {
      const at = x + w * (0.12 + (index / count) * 0.8);
      const near = z + d * this.between(0.3, 0.55);
      const kind = this.chance();
      if (kind < 0.34) {
        this.drum(at + 1.6, near + 1.6, 1.8, y, y + 3.4, 'pale');
      } else if (kind < 0.75) {
        const to = y + this.between(1.5, 3);
        this.box({ x: at, z: near, w: w * 0.2, d: d * 0.25, from: y, to }, 'steel');
      } else {
        const height = this.between(5, 11);
        const ink = hazy(CITY_INK.dark, near);
        this.pole([at, y, near], height, 0.35, ink);
      }
    }
  }

  /** A straight pole with a red light on top, which warns aircraft. */
  pole([x, y, z]: Metres, height: number, width: number, ink: string): void {
    const top = y + height;
    this.line([x, y, z], [x, top, z], ink, width);
    const light = project(x, top, z);
    this.disc(light.x, light.y, width * 1.6 * light.scale, hazy(CITY_INK.beacon, z * 0.7));
    this.glow([x, top, z], width * 7, CITY_INK.beacon, 0.8);
  }

  /** The shield that a building turns towards the star. `building` is its left edge. */
  shield(building: number, z: number, d: number, from: number, to: number): void {
    const x = building - 2.4;
    const back = z + d;
    for (const at of [z + 1, back - 1]) {
      this.line([building, to - 3, at], [x, to - 3, at], hazy(CITY_INK.dark, z), 0.5);
    }
    if (x > 0) {
      this.wall(sideOf(x, z, from, back, to + 3), '#f4a45c', z);
      for (let at = z; at < back; at += 4) {
        this.line([x, from, at], [x, to + 3, at], hazy('#b4603c', z), 0.2);
      }
    }
    this.wall(frontOf(x, from, x + 0.7, to + 3, z), '#a3583f', z);
    if (x < 0) this.wall(sideOf(x + 0.7, z, to, back, to + 3), '#5e3034', z);
  }

  /** The edge of a floor, across the front of a building. */
  ledge(x: number, w: number, y: number, z: number, tone: Tone): void {
    this.fill(frontOf(x - 0.3, y, x + w + 0.3, y + 0.6, z - 0.3), hazy(TONES[tone][3], z));
  }

  /**
   * Text on a wall, `size` metres high. The wall faces the viewer, unless `along` says which way
   * it runs from left to right.
   */
  words(
    text: string,
    [x, y, z]: Metres,
    size: number,
    colour: string,
    align: CanvasTextAlign = 'center',
    weight: 500 | 700 = 700,
    along: readonly [x: number, z: number] = [1, 0],
  ): void {
    const { context } = this;
    const from = project(x, y, z);
    const across = project(x + along[0], y, z + along[1]);
    const down = project(x, y - 1, z);
    context.save();
    // In tenths of a metre, because browsers have a smallest font size.
    context.transform(
      (across.x - from.x) / 10,
      (across.y - from.y) / 10,
      (down.x - from.x) / 10,
      (down.y - from.y) / 10,
      from.x,
      from.y,
    );
    context.font = `${weight} ${size * 10}px Saira, sans-serif`;
    context.textAlign = align;
    context.fillStyle = colour;
    context.fillText(text, 0, 0);
    context.restore();
  }

  /** A tall neon sign, one letter above the other. The point is the middle of its top. */
  neon(text: string, [x, y, z]: Metres, colour: string): void {
    const step = 3.6;
    const height = text.length * step;
    this.fill(frontOf(x - 2, y - height - 0.6, x + 2, y + 0.6, z), CITY_INK.darkest);
    [...text].forEach((letter, index) => {
      this.words(letter, [x, y - 3 - index * step, z], 4, colour);
    });
    this.glow([x, y - height / 2, z], text.length * 3.4, colour, 0.4);
  }

  /** A hanging cable, with lamps at equal distances if it has any. */
  cable(from: Metres, to: Metres, sag: number, lamps = 0): void {
    const { context } = this;
    const at = (part: number) => {
      const along = (axis: 0 | 1 | 2) => from[axis] + (to[axis] - from[axis]) * part;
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
      this.disc(x, y, 6, 'rgba(255,190,90,.28)');
      this.disc(x, y, 2.2, '#ffe0a0');
    }
  }
}
