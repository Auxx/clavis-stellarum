import { type Side, SIDES } from '../../game/faction';
import { ALL_UNIT_TYPES, MUTATIONS, type UnitType } from '../../game/values';
import type { CanvasFactory } from './terrain-cache';

/**
 * What a sprite shows: the unit's body or turret, the gun under a turret, which recoils, what
 * moves under the body, such as legs, tracks and wheels, or the mark of an enemy.
 */
export type SpritePart = 'gear' | 'hull' | 'gun' | 'turret' | 'mark';

/**
 * Sprites are drawn in layers, so that light and shadow keep their direction when
 * a unit turns: the shadow is a silhouette, the shade holds the darkest shade, the
 * body the middle one and the top the lightest. The renderer places the layers itself.
 * The glow is what it lays over the body with an opacity that changes, for a part that pulses.
 */
export type SpriteLayer = 'shadow' | 'shade' | 'body' | 'glow' | 'top';

/** Everything that makes one sprite differ from another. */
export interface SpriteKey {
  type: UnitType;
  faction: Side;
  /** The soldiers of a squad shown. 0 for what isn't a squad. */
  soldiers: number;
  part: SpritePart;
  layer: SpriteLayer;
  /** The frame of an animation. 0 for a part that has none. */
  frame: number;
  /** The mutations it shows, as `mutationBits` numbers them. 0 for none. */
  mutations: number;
}

export interface SpriteArt {
  /**
   * Draws a sprite. The context is in tiles, with its origin in the middle of the
   * canvas, and the sprite points right.
   */
  draw(context: CanvasRenderingContext2D, key: SpriteKey): void;
  /** How far the sprite reaches from its centre in any direction, in tiles. */
  reach(key: SpriteKey): number;
}

/**
 * The size sprites are drawn at, in device pixels per tile: the scale rounded to
 * a step of about 40%, so that a pinch redraws sprites only now and then. Sprites
 * are scaled by the little that is left, which is within a quarter.
 */
export function levelFor(scale: number): number {
  return Math.max(Math.round(2 ** (Math.round(Math.log2(Math.max(scale, 1)) * 2) / 2)), 1);
}

const PARTS: readonly SpritePart[] = ['gear', 'hull', 'gun', 'turret', 'mark'];
const LAYERS: readonly SpriteLayer[] = ['shadow', 'shade', 'body', 'glow', 'top'];
const MAX_SOLDIERS = 4;
const MUTATION_SETS = 2 ** MUTATIONS.length;

/**
 * Draws each sprite once per zoom level and reuses it (A-1.12). Sprites point
 * right and are rotated when drawn, so there is one for each unit type, side,
 * number of soldiers, part, layer, frame and set of mutations, and not one for each angle. Changing the
 * level drops them all.
 */
export class SpriteCache {
  private readonly sprites = new Map<number, HTMLCanvasElement>();
  private level = 0;
  /** Reused for the key of a sprite that has to be drawn. */
  private readonly key: SpriteKey = {
    type: 'rifleInfantry',
    faction: 'blue',
    soldiers: 0,
    part: 'hull',
    layer: 'body',
    frame: 0,
    mutations: 0,
  };

  constructor(
    private readonly canvasFactory: CanvasFactory,
    private readonly art: SpriteArt,
  ) {}

  /** The sprite, drawn at `level` device pixels per tile (see `levelFor`). */
  get(
    level: number,
    type: UnitType,
    faction: Side,
    soldiers: number,
    part: SpritePart,
    layer: SpriteLayer,
    frame = 0,
    mutations = 0,
  ): HTMLCanvasElement {
    if (level !== this.level) {
      this.clear();
      this.level = level;
    }
    // Numbers as keys, because a string made for each lookup would be garbage.
    // The frame comes first, so that there is no highest one.
    const index =
      (((((frame * ALL_UNIT_TYPES.length + ALL_UNIT_TYPES.indexOf(type)) * SIDES.length +
        SIDES.indexOf(faction)) *
        (MAX_SOLDIERS + 1) +
        soldiers) *
        PARTS.length +
        PARTS.indexOf(part)) *
        LAYERS.length +
        LAYERS.indexOf(layer)) *
        MUTATION_SETS +
      mutations;
    let canvas = this.sprites.get(index);
    if (!canvas) {
      canvas = this.draw(type, faction, soldiers, part, layer, frame, mutations);
      this.sprites.set(index, canvas);
    }
    return canvas;
  }

  private draw(
    type: UnitType,
    faction: Side,
    soldiers: number,
    part: SpritePart,
    layer: SpriteLayer,
    frame: number,
    mutations: number,
  ): HTMLCanvasElement {
    const key = this.key;
    key.type = type;
    key.faction = faction;
    key.soldiers = soldiers;
    key.part = part;
    key.layer = layer;
    key.frame = frame;
    key.mutations = mutations;
    const size = Math.max(Math.ceil(2 * this.art.reach(key) * this.level), 1);
    const canvas = this.canvasFactory(size, size);
    // Not through `get2d`: that context has no transparency.
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    context.setTransform(this.level, 0, 0, this.level, size / 2, size / 2);
    this.art.draw(context, key);
    return canvas;
  }

  private clear(): void {
    for (const canvas of this.sprites.values()) {
      // Frees the memory now. Safari otherwise keeps it until garbage collection.
      canvas.width = 0;
      canvas.height = 0;
    }
    this.sprites.clear();
  }
}
