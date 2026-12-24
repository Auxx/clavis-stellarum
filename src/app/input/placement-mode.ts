import type { ConstructibleType } from '../../game/buildings/availability';
import {
  checkConstruction,
  type ConstructionCheck,
  mayConstruct,
  type ConstructionRefusal,
  constructibleTiles,
} from '../../game/buildings/construction';
import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import { tilesOfRect } from '../../game/map/map-checks';
import type { TilePosition } from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import { type Point, screenToWorld } from '../render/camera';
import type { FootprintOverlay } from '../render/footprint-overlay';
import type { FrameInput } from '../render/renderer';
import type { MissionIntent } from './camera-input';
import { GESTURE_LIMITS } from './gesture-recogniser';

/** What the player is placing, and whether it may be confirmed where it is. */
export interface PlacingStatus {
  type: ConstructibleType;
  /** Whether it is placed by touch, which needs a confirm button (AC-BLD-002.4). */
  byTouch: boolean;
  refusal: ConstructionRefusal | null;
}

/** A building that was confirmed, and that the mission has not started yet (D-22.7). */
export interface PendingConstruction {
  /** The camp centre it will belong to. */
  campId: number;
  type: ConstructibleType;
}

/** What the player sees: the frame that was drawn last. */
type View = Pick<FrameInput, 'camera' | 'state'>;

/** A building being placed. */
interface Placing {
  readonly type: ConstructibleType;
  byTouch: boolean;
  /** The top-left tile, unless the mouse says where. */
  tile: TilePosition;
  /** Where the mouse is on the screen, if it decides the place. */
  mouse: Point | undefined;
  /** Where the mouse was when the building was chosen, once that is known. */
  mouseFrom: Point | undefined;
  /** Whether the mouse has left that place, so that a click is meant for the map. */
  mouseMoved: boolean;
  /** How far from its top-left corner the finger took it, in tiles. */
  grip: Point | undefined;
}

/**
 * A finger this close to the middle takes the building, in CSS pixels, so that a small one
 * is still 44 across, like a button (AC-APP-003.4).
 */
const GRAB_REACH_PX = 22;

/** What was last asked of the game, kept because every frame asks. */
interface Checked {
  tick: number;
  x: number;
  y: number;
  check: ConstructionCheck;
  overlay: FootprintOverlay;
}

/**
 * Lets the player put a building down (AC-BLD-002.4). With a mouse it follows the pointer
 * and a left click places it. By touch it is dragged, and then confirmed. Only reads the
 * mission; the command changes it (A-1.31).
 */
export class PlacementMode {
  private placing: Placing | undefined;
  private checked: Checked | undefined;
  /** Where the building can go, found once a tick. */
  private ground: { tick: number; tiles: readonly TilePosition[] } | undefined;
  /** What was confirmed since the last tick, one for each camp centre at most. */
  private confirmed: { tick: number; buildings: PendingConstruction[] } | undefined;

  constructor(
    /** Gives nothing until the mission has been drawn. */
    private readonly view: () => View | undefined,
    private readonly send: (command: Command) => void,
    private readonly player: Faction,
  ) {}

  get active(): boolean {
    return this.placing !== undefined;
  }

  /**
   * Starts placing a building under the mouse, or in the middle of the screen without one.
   * Says whether it did: not if the building isn't available or the mission
   * doesn't offer it.
   */
  start(type: ConstructibleType, byTouch: boolean, mouse?: Point): boolean {
    const view = this.view();
    if (!view || !mayConstruct(view.state, this.player, type)) return false;
    this.checked = undefined;
    this.ground = undefined;
    const tile = this.tileAround(view, type, view.camera.centre);
    this.placing = {
      type,
      byTouch,
      tile,
      mouse,
      mouseFrom: mouse,
      mouseMoved: false,
      grip: undefined,
    };
    return true;
  }

  cancel(): void {
    this.placing = undefined;
    this.checked = undefined;
    this.ground = undefined;
  }

  /** Ends placing a building that can't be built any more. Call once per frame. */
  update(): void {
    // Asked once a tick, as the mission only changes then.
    if (this.check()?.check.refusal === 'unavailable') this.cancel();
  }

  /** The mouse is here, on the screen. */
  follow(screen: Point): void {
    if (!this.placing) return;
    this.placing.byTouch = false;
    this.placing.mouse = { x: screen.x, y: screen.y };
    this.placing.mouseFrom ??= this.placing.mouse;
    const { x, y } = this.placing.mouseFrom;
    if (Math.hypot(screen.x - x, screen.y - y) > GESTURE_LIMITS.tapPx) {
      this.placing.mouseMoved = true;
    }
  }

  /** A finger went down, so the building stays on the ground where the mouse left it. */
  touch(): void {
    const view = this.view();
    if (!view || !this.placing) return;
    this.placing.tile = this.tileOf(view, this.placing);
    this.placing.mouse = undefined;
    this.placing.byTouch = true;
  }

  /** Whether a finger that goes down here takes the building. */
  grabs(screen: Point): boolean {
    const view = this.view();
    if (!view || !this.placing) return false;
    const { x, y } = this.tileOf(view, this.placing);
    const { width, height } = VALUES.buildings[this.placing.type].size;
    const point = screenToWorld(view.camera, screen);
    const reach = GRAB_REACH_PX / view.camera.zoom;
    return (
      Math.abs(point.x - (x + width / 2)) <= Math.max(width / 2, reach) &&
      Math.abs(point.y - (y + height / 2)) <= Math.max(height / 2, reach)
    );
  }

  /** What the player means while placing. */
  handle(intent: MissionIntent): void {
    if (!this.placing) return;
    switch (intent.type) {
      case 'tap':
      // falls through, because the second click of a double click is a click too.
      case 'doubleTap':
        // A finger drags the building and confirms with a button.
        if (intent.pointerType !== 'mouse') {
          this.touch();
          return;
        }
        // Where the mouse is now, which is what the player sees, and not where the button went
        // down. The second click of a double click on the menu is not meant for the map.
        if (this.placing.mouseMoved) this.confirm();
        break;
      case 'order':
        this.cancel();
        break;
      case 'grab':
        this.grab(this.placing, intent);
        break;
      case 'drag':
        this.drag(this.placing, intent);
        break;
    }
  }

  /** Sends the command and ends, if the building may stand where it is. Says whether it did. */
  confirm(): boolean {
    const view = this.view();
    const placing = this.placing;
    if (!view || !placing) return false;
    const { x, y } = this.tileOf(view, placing);
    // Asked anew, because the mission may have changed since the last frame.
    const { place, refusal } = this.checkAt(view, placing.type, x, y);
    if (refusal !== null || place.campId === null) return false;
    const buildings = [...this.pending(), { campId: place.campId, type: placing.type }];
    this.confirmed = { tick: view.state.tick, buildings };
    this.send({ type: 'construct', faction: this.player, buildingType: placing.type, x, y });
    this.cancel();
    return true;
  }

  /**
   * The buildings that were confirmed and that the mission has not started yet: the commands
   * run in the next tick, which while paused comes only when the mission continues. None once
   * a tick has run, which either started a building or dropped its command (D-29.4).
   */
  pending(): readonly PendingConstruction[] {
    const { confirmed } = this;
    return confirmed && confirmed.tick === this.view()?.state.tick ? confirmed.buildings : [];
  }

  status(): PlacingStatus | undefined {
    const checked = this.check();
    if (!this.placing || !checked) return undefined;
    const { type, byTouch } = this.placing;
    return { type, byTouch, refusal: checked.check.refusal };
  }

  /** The tiles to draw over the map. */
  footprint(): FootprintOverlay | undefined {
    return this.check()?.overlay;
  }

  private grab(placing: Placing, screen: Point): void {
    const view = this.view();
    if (!view) return;
    this.touch();
    const point = screenToWorld(view.camera, screen);
    placing.grip = { x: point.x - placing.tile.x, y: point.y - placing.tile.y };
  }

  private drag(placing: Placing, screen: Point): void {
    const view = this.view();
    // A drag that began before this building was chosen has no grip on it.
    if (!view || !placing.grip) return;
    const point = screenToWorld(view.camera, screen);
    const { x, y } = placing.grip;
    placing.tile = onMap(view.state.map, placing.type, point.x - x, point.y - y);
  }

  private check(): Checked | undefined {
    const view = this.view();
    const placing = this.placing;
    if (!view || !placing) return undefined;
    const { tick } = view.state;
    const { x, y } = this.tileOf(view, placing);
    const last = this.checked;
    if (last && last.tick === tick && last.x === x && last.y === y) return last;
    const check = this.checkAt(view, placing.type, x, y);
    const overlay = {
      tiles: footprintTiles(placing.type, x, y, check),
      area: undefined,
      ground: this.groundFor(view, placing.type),
    };
    this.checked = { tick, x, y, check, overlay };
    return this.checked;
  }

  /** Where the building can go (AC-BLD-002.13), the same list until the next tick. */
  private groundFor({ state }: View, type: ConstructibleType): readonly TilePosition[] {
    if (this.ground?.tick !== state.tick) {
      const busy = this.pending().map(({ campId }) => campId);
      this.ground = {
        tick: state.tick,
        tiles: constructibleTiles(state, this.player, type, busy),
      };
    }
    return this.ground.tiles;
  }

  /** Asks the game, and counts a camp centre with a confirmed building as busy (D-22.7). */
  private checkAt({ state }: View, type: ConstructibleType, x: number, y: number) {
    const check = checkConstruction(state, this.player, type, x, y);
    // What is wrong with the place itself comes first, as in the game.
    if (check.refusal !== null && check.refusal !== 'cost') return check;
    const busy = this.pending().some(({ campId }) => campId === check.place.campId);
    return busy ? { ...check, refusal: 'busy' as const } : check;
  }

  private tileOf(view: View, { type, mouse, tile }: Placing): TilePosition {
    // The map may have moved under the mouse.
    return mouse ? this.tileAround(view, type, screenToWorld(view.camera, mouse)) : tile;
  }

  /** The top-left tile of a building whose middle is nearest to a point, on the map. */
  private tileAround({ state }: View, type: ConstructibleType, middle: Point): TilePosition {
    const { width, height } = VALUES.buildings[type].size;
    return onMap(state.map, type, middle.x - width / 2, middle.y - height / 2);
  }
}

/** The tile nearest to a top-left corner where the whole building is on the map. */
function onMap(
  map: { width: number; height: number },
  type: ConstructibleType,
  left: number,
  top: number,
): TilePosition {
  const { width, height } = VALUES.buildings[type].size;
  return {
    x: Math.min(Math.max(Math.round(left), 0), map.width - width),
    y: Math.min(Math.max(Math.round(top), 0), map.height - height),
  };
}

/** A tile is shown as blocked if it is in the way, or if the whole place is refused. */
function footprintTiles(
  type: ConstructibleType,
  x: number,
  y: number,
  { place, refusal }: ConstructionCheck,
): FootprintOverlay['tiles'] {
  const { size } = VALUES.buildings[type];
  return tilesOfRect({ x, y, ...size }).map((tile) => ({
    ...tile,
    allowed:
      refusal === null ||
      // With nothing wrong with the place itself, the camp centre or the price is.
      (!place.allowed && !place.blocked.some(({ x, y }) => x === tile.x && y === tile.y)),
  }));
}
