import { secondsToTicks, TICK_RATE } from '../../game/clock';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { Camera, MapSize, Point } from '../render/camera';
import { MINIMAP_INK } from '../render/palette';

/** Sizes in CSS pixels. */
const FRAME_WIDTH = 1.5;
const FRAME_UNDER = 3.5;
const RING_WIDTH = 2.5;
const RING_UNDER = 4.5;
const RING_FROM = 5;
const RING_TO = 21;

/** How long an alert rings (AC-RAD-002.4), and how long one ring takes to grow. */
const RINGING_TICKS = secondsToTicks(6);
const RING_TICKS = 0.9 * TICK_RATE;
/** How far a ring has grown that stands still. */
const STILL = 0.5;
/** How much of a ring has faded once it is full size. */
const FADE = 0.7;

/** A place that was attacked, in tiles, and when. */
export interface MinimapRing extends Point {
  tick: number;
}

/**
 * The places of the latest "under attack" alerts. They go by the ticks of the mission, so that
 * their time stands still while it is paused. Kept apart from the minimap, so that one that opens
 * shortly after an alert still rings.
 */
export class MinimapRings {
  private rings: MinimapRing[] = [];

  constructor(private readonly player: Faction) {}

  get current(): readonly MinimapRing[] {
    return this.rings;
  }

  /** Call after every tick, because the mission holds only the events of the last one. */
  record({ events, tick }: Pick<MissionState, 'events' | 'tick'>): void {
    if (this.rings.some((ring) => isOver(ring, tick))) {
      this.rings = this.rings.filter((ring) => !isOver(ring, tick));
    }
    for (const event of events) {
      if (event.type !== 'underAttack' || event.faction !== this.player) continue;
      this.rings.push({ x: event.x, y: event.y, tick });
    }
  }
}

function isOver(ring: MinimapRing, time: number): boolean {
  return time - ring.tick >= RINGING_TICKS;
}

/**
 * Draws the frame round what is on the screen, without the part under the top bar. It stays inside
 * the minimap, also where the view reaches over the edge of the map. Leaves the transform changed.
 */
export function drawViewFrame(
  context: CanvasRenderingContext2D,
  { centre, zoom, viewport }: Camera,
  map: MapSize,
  scale: number,
  pixelRatio: number,
): void {
  const halfWidth = viewport.width / 2 / zoom;
  const halfHeight = viewport.height / 2 / zoom;
  const top = (viewport.top ?? 0) / zoom;
  const inset = FRAME_WIDTH / 2;
  const left = Math.max((centre.x - halfWidth) * scale, inset);
  const upper = Math.max((centre.y - halfHeight + top) * scale, inset);
  const right = Math.min((centre.x + halfWidth) * scale, map.width * scale - inset);
  const lower = Math.min((centre.y + halfHeight) * scale, map.height * scale - inset);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.strokeStyle = MINIMAP_INK.viewUnder;
  context.lineWidth = FRAME_UNDER;
  context.strokeRect(left, upper, right - left, lower - upper);
  context.strokeStyle = MINIMAP_INK.view;
  context.lineWidth = FRAME_WIDTH;
  context.strokeRect(left, upper, right - left, lower - upper);
}

/**
 * Draws a ring that grows and fades, again and again, round each place that was attacked. `time` is
 * that of the mission in ticks, with the part of the next one. Leaves the transform changed.
 */
export function drawRings(
  context: CanvasRenderingContext2D,
  rings: readonly MinimapRing[],
  time: number,
  scale: number,
  pixelRatio: number,
  lessMotion: boolean,
): void {
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const ring of rings) {
    if (isOver(ring, time)) continue;
    const grown = lessMotion ? STILL : ((time - ring.tick) % RING_TICKS) / RING_TICKS;
    const radius = RING_FROM + (RING_TO - RING_FROM) * grown;
    context.globalAlpha = 1 - FADE * grown;
    context.beginPath();
    context.arc(ring.x * scale, ring.y * scale, radius, 0, Math.PI * 2);
    context.strokeStyle = MINIMAP_INK.edge;
    context.lineWidth = RING_UNDER;
    context.stroke();
    context.strokeStyle = MINIMAP_INK.ring;
    context.lineWidth = RING_WIDTH;
    context.stroke();
  }
  context.globalAlpha = 1;
}
