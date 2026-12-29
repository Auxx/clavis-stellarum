import type { WeaponRanges } from '../../game/combat/weapons';
import type { MissionState } from '../../game/mission';
import type { BuildingMotion } from './building-motion';
import type { Camera, Point } from './camera';
import type { Explosion } from './effects';
import type { FootprintOverlay } from './footprint-overlay';
import type { GroundMarks } from './ground-marks';
import type { Recoil } from './recoil';
import type { SelectionBox } from './selection-box';
import type { ShieldHits } from './shield-marks';
import type { Shot } from './shots';
import type { TargetMark } from './target-marks';
import type { TurretAim } from './turret-aim';
import type { UnitMotion } from './unit-motion';

/** Everything needed to draw one frame. The renderer only reads it. */
export interface FrameInput {
  camera: Camera;
  state: MissionState;
  /** How far the frame is from the last tick to the next one, in [0, 1). */
  alpha: number;
  /** The targets of the latest orders. */
  marks: readonly TargetMark[];
  /** The shots that are being shown. */
  shots: readonly Shot[];
  /** The explosions that are being shown. */
  explosions: readonly Explosion[];
  /** The hits that shields have just stopped, if any are kept. */
  shieldHits?: ShieldHits | undefined;
  /** How far each unit has gone, for its legs, tracks and wheels. */
  motion: UnitMotion;
  /** How far the animations of buildings at work are. Without it they stand still. */
  buildingMotion?: BuildingMotion | undefined;
  /** How long ago each unit and gun turret fired, for what shows on it. */
  recoil: Recoil;
  /** Where the gun of each gun turret points. */
  aim: TurretAim;
  /** The tyre and scorch marks on the ground, if any are kept. */
  groundMarks?: GroundMarks | undefined;
  /** The selection box that is being drawn, if any. */
  box: SelectionBox | undefined;
  /** The ids of the selected units. */
  selected: ReadonlySet<number>;
  /** The place of a building the player is about to confirm, if any. */
  footprint?: FootprintOverlay | undefined;
  /** Where the units of the selected production building gather, in tiles, if one is selected. */
  rally?: Readonly<Point> | undefined;
  /** Whether to outline how far what is selected sees and reaches, as the debug panel asks. */
  ranges?: boolean | undefined;
  /**
   * How far the ring round the places of the goals is in its pulse, in [0, 1). Without it the
   * ring is still, for a device that asks for less motion.
   */
  goalPulse?: number | undefined;
  /** Whether what works on the map stands still, for a device that asks for less motion. */
  lessMotion?: boolean | undefined;
  /**
   * How far to outline the weapons, as the sliders of the debug panel say, which the mission
   * may not have been told yet (AC-APP-006.7). Without it, as far as they reach in the mission.
   */
  weaponRanges?: Readonly<WeaponRanges> | undefined;
  /**
   * Whether to draw all that is on the map as it is now, without fog, as the debug panel asks
   * (AC-APP-006.4). Changes only what is drawn.
   */
  fogHidden?: boolean | undefined;
  /**
   * Whether to show units and buildings for their looks alone: without the marks of enemies, and
   * with enough fuel (AC-APP-009.4).
   */
  artOnly?: boolean | undefined;
}

/**
 * Draws the mission. Kept small, so that PixiJS could replace our own Canvas 2D
 * code (A-1.4): nothing here is specific to Canvas 2D, and sprites are to be
 * drawn to canvases first, which PixiJS can use as textures.
 */
export interface Renderer {
  /**
   * Sets the size of the drawing area in CSS pixels, and how many device pixels
   * there are to one of them. Clears the screen, so follow with `render`.
   */
  resize(width: number, height: number, pixelRatio: number): void;
  /** Draws one frame. The input may be reused for the next one. */
  render(frame: FrameInput): void;
}
