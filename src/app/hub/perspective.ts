/**
 * The small projection behind the view of the city. The city is in metres: x to the right, y up
 * and z away from the viewer, who stands at x 0 and z 0, high above the ground, and looks down a
 * little. The picture has units of its own: x 0 is its middle, and y goes down from its top.
 */

/** The viewer's height above the ground, in metres. */
export const EYE = 74;
const TILT = 0.42;
const FOCUS = 950;
/** The height in the picture of what is straight ahead of the viewer. */
const AXIS = 520;
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);

export const CITY_HEIGHT = 900;
/** How much of the width can always be looked at. A narrower screen scrolls over it. */
export const CITY_MIN_WIDTH = 1480;
/** How wide the city is drawn: enough for a screen of 32:9 with a bar at the top. */
export const CITY_MAX_WIDTH = 3400;
/** What stays in the middle when a very low and wide screen can't show the whole height. */
const MIDDLE = 560;

export interface Projected {
  readonly x: number;
  readonly y: number;
  /** The size of a metre there. */
  readonly scale: number;
}

export function project(x: number, y: number, z: number): Projected {
  const up = y - EYE;
  const depth = z * COS - up * SIN;
  const scale = FOCUS / depth;
  return { x: x * scale, y: AXIS - (up * COS + z * SIN) * scale, scale };
}

/** What stands on the ground: its left and front edge, and its width. */
export interface Standing {
  readonly x: number;
  readonly z: number;
  readonly w: number;
}

const fromMiddle = ({ x, w }: Standing): number => Math.max(x, -(x + w), 0);

/**
 * The order to draw in, so that nearer things cover farther ones. In a row, what is closer to
 * the middle covers the side of its neighbour.
 */
export function farToNear(a: Standing, b: Standing): number {
  return b.z - a.z || fromMiddle(b) - fromMiddle(a);
}

/** Where the picture lies on a screen: the size of its unit, and the place of its x 0 and y 0. */
export interface CityFit {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** Fits the picture to a size without stretching it, and without a gap at any side. */
export function fitCity(width: number, height: number): CityFit {
  const scale = Math.max(height / CITY_HEIGHT, width / CITY_MAX_WIDTH);
  const lowest = height - CITY_HEIGHT * scale;
  return { scale, x: width / 2, y: Math.max(Math.min(height / 2 - MIDDLE * scale, 0), lowest) };
}
