import type { Faction } from '../../game/faction';
import { soldiersShown, type Unit } from '../../game/units/unit';
import { drawExplosions } from './effects';
import { blend, blendAngle } from './interpolate';
import { PALETTE, SHADOW_OPACITY } from './palette';
import type { FrameInput, Renderer } from './renderer';
import { drawSelectionBox } from './selection-box';
import { drawShots } from './shots';
import { drawHealthBars, drawSelectionRings } from './selection-marks';
import { levelFor, type SpriteArt, SpriteCache, type SpriteLayer } from './sprite-cache';
import { drawTargetMarks } from './target-marks';
import { drawTerrain } from './terrain-art';
import {
  type CanvasFactory,
  createCanvas,
  type DrawTiles,
  get2d,
  TerrainCache,
} from './terrain-cache';
import {
  isSquad,
  MARK_HEIGHT,
  SHADE_OFFSET,
  SHADOW_OFFSET,
  TOP_OFFSET,
  UNIT_ART,
  UNIT_MARGIN,
  unitParts,
} from './unit-sprites';

const NO_OFFSETS = { hull: { x: 0, y: 0 }, turret: { x: 0, y: 0 } };
/** Where each layer of a part is moved to on the screen, in tiles. */
const LAYER_OFFSET = {
  shadow: SHADOW_OFFSET,
  shade: SHADE_OFFSET,
  body: NO_OFFSETS,
  top: TOP_OFFSET,
};

/** Draws the mission with Canvas 2D (A-1.4). */
export class CanvasRenderer implements Renderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly terrain: TerrainCache;
  private readonly sprites: SpriteCache;
  /** The units on screen in this frame, so that they are found once and not three times. */
  private readonly visible: Unit[] = [];
  private pixelRatio = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    canvasFactory: CanvasFactory = createCanvas,
    drawTiles: DrawTiles = drawTerrain,
    art: SpriteArt = UNIT_ART,
    /** Units of the other factions get the mark of an enemy. The player is blue for now. */
    private readonly playerFaction: Faction = 'blue',
  ) {
    this.context = get2d(canvas);
    this.terrain = new TerrainCache(canvasFactory, drawTiles);
    this.sprites = new SpriteCache(canvasFactory, art);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
  }

  render(frame: FrameInput): void {
    const { canvas, context } = this;
    const { camera, state, marks, shots, box, selected } = frame;
    // The map doesn't cover the whole screen when it is zoomed out.
    context.fillStyle = PALETTE.outsideMap;
    context.fillRect(0, 0, canvas.width, canvas.height);
    this.terrain.draw(context, state.map, camera, this.pixelRatio);
    // Under the units, like a shadow.
    drawSelectionRings(context, state.units, selected, camera, frame.alpha, this.pixelRatio);
    this.drawUnits(frame, camera.zoom * this.pixelRatio);
    drawExplosions(context, frame.explosions, camera, this.pixelRatio);
    drawShots(context, shots, camera, this.pixelRatio);
    context.globalAlpha = 1;
    drawHealthBars(context, state.units, selected, camera, frame.alpha, this.pixelRatio);
    // Over the units, because an order can go to a place among them.
    drawTargetMarks(context, marks, camera, this.pixelRatio);
    context.globalAlpha = 1;
    if (box) drawSelectionBox(context, box, this.pixelRatio);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * Draws the units on screen in three passes, so that no shadow on the ground lies
   * over a unit: shadows, then the other layers, then the marks of enemies. Nothing is
   * allocated for each unit, because this runs in every frame.
   */
  private drawUnits({ camera, state, alpha }: FrameInput, scale: number): void {
    const { context, visible } = this;
    visible.length = 0;
    const { centre, zoom, viewport } = camera;
    const halfWidth = viewport.width / 2 / zoom;
    const halfHeight = viewport.height / 2 / zoom;
    for (const unit of state.units) {
      // A unit just off the screen still shows if its sprite or shadow reaches in.
      const margin = UNIT_MARGIN[unit.type];
      const x = blend(unit.prevX, unit.x, alpha);
      const y = blend(unit.prevY, unit.y, alpha);
      if (
        Math.abs(x - centre.x) <= halfWidth + margin &&
        Math.abs(y - centre.y) <= halfHeight + margin
      ) {
        visible.push(unit);
      }
    }
    if (visible.length === 0) return;

    // The sprites are drawn at a level and scaled by what is left of the zoom.
    const level = levelFor(scale);
    const ratio = scale / level;
    const originX = (viewport.width / 2) * this.pixelRatio;
    const originY = (viewport.height / 2) * this.pixelRatio;
    /** Draws one layer of a part, at its fixed offset on the screen. */
    const place = (
      unit: Unit,
      part: 'hull' | 'turret',
      layer: SpriteLayer,
      x: number,
      y: number,
    ): void => {
      const angle =
        part === 'hull'
          ? blendAngle(unit.prevHullAngle, unit.hullAngle, alpha)
          : blendAngle(unit.prevTurretAngle, unit.turretAngle, alpha);
      const soldiers = isSquad(unit.type) ? soldiersShown(unit) : 0;
      const sprite = this.sprites.get(level, unit.type, unit.faction, soldiers, part, layer);
      // The shadow and the light have fixed directions on the screen, so only the
      // sprite turns, and its place is moved by an offset that does not.
      const offset = LAYER_OFFSET[layer][part];
      const cos = Math.cos(angle) * ratio;
      const sin = Math.sin(angle) * ratio;
      context.setTransform(cos, sin, -sin, cos, x + offset.x * scale, y + offset.y * scale);
      context.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    };

    context.globalAlpha = SHADOW_OPACITY;
    for (const unit of visible) {
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      place(unit, 'hull', 'shadow', x, y);
    }
    context.globalAlpha = 1;
    // A part is finished before the next one, so that a turret covers its hull's light.
    for (const unit of visible) {
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      for (const part of unitParts(unit.type)) {
        if (part === 'turret') {
          // Falls on the hull, so it can't be drawn with the shadows on the ground.
          context.globalAlpha = SHADOW_OPACITY;
          place(unit, part, 'shadow', x, y);
          context.globalAlpha = 1;
        }
        place(unit, part, 'shade', x, y);
        place(unit, part, 'body', x, y);
        place(unit, part, 'top', x, y);
      }
    }

    for (const unit of visible) {
      if (unit.faction === this.playerFaction) continue;
      const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * scale + originX;
      const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * scale + originY;
      const mark = this.sprites.get(level, unit.type, unit.faction, 0, 'mark', 'body');
      // Upright, whichever way the unit faces.
      context.setTransform(ratio, 0, 0, ratio, x, y - MARK_HEIGHT[unit.type] * scale);
      context.drawImage(mark, -mark.width / 2, -mark.height / 2);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
}
