import type { ConstructibleType } from '../../game/buildings/availability';
import {
  checkConstruction,
  type ConstructionCheck,
  mayConstruct,
  constructibleTiles,
} from '../../game/buildings/construction';
import { checkWalls, type WallsCheck, type WallsRefusal } from '../../game/buildings/walls';
import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import { boundingRect, type TileRect, tilesOfRect } from '../../game/map/map-checks';
import type { TilePosition } from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import { type Point, screenToWorld } from '../render/camera';
import type { FootprintOverlay } from '../render/footprint-overlay';
import type { OrderSound } from '../sound/sound-list';
import type { FrameInput } from '../render/renderer';
import type { MissionIntent } from './camera-input';
import { GESTURE_LIMITS } from './gesture-recogniser';

/** What the player is placing, and whether it may be confirmed where it is. */
export interface PlacingStatus {
  type: ConstructibleType;
  /** Whether it is placed by touch, which needs a confirm button (AC-BLD-002.4). */
  byTouch: boolean;
  refusal: WallsRefusal | null;
  /** How many walls the line has, without the tiles that are left out. Only for walls. */
  walls?: number;
  /** What those walls cost together. Only for walls. */
  substrate?: number;
}

/** A building that was confirmed, and that the mission has not started yet (D-22.7). */
export interface PendingConstruction {
  /** The camp centre it will belong to. */
  campId: number;
  type: ConstructibleType;
  /** How many walls, of a line of walls. */
  walls?: number;
}

/** What the player sees: the frame that was drawn last. */
type View = Pick<FrameInput, 'camera' | 'state'>;

/** A building being placed. */
interface Placing {
  readonly type: ConstructibleType;
  byTouch: boolean;
  /** The top-left tile, or the end of a line of walls that moves, unless the mouse says where. */
  tile: TilePosition;
  /** The end of a line of walls that stays. Without it, there is one wall. */
  from: TilePosition | undefined;
  /** Where the mouse began to draw a line of walls, until its button is let go. */
  start: TilePosition | undefined;
  /** Where the mouse is on the screen, if it decides the place. */
  mouse: Point | undefined;
  /** Where the mouse was when the building was chosen, once that is known. */
  mouseFrom: Point | undefined;
  /** Whether the mouse has left that place, so that a click is meant for the map. */
  mouseMoved: boolean;
  /** How far from its top-left corner the finger took it, in tiles. */
  grip: Point | undefined;
  /** Where on the screen a finger took a line of walls, until it has moved away from there. */
  taken: Point | undefined;
}

/**
 * A finger this close to the middle takes the building, in CSS pixels, so that a small one
 * is still 44 across, like a button (AC-APP-003.4).
 */
const GRAB_REACH_PX = 22;

/** What was last asked of the game, kept because every frame asks. */
interface Checked {
  tick: number;
  from: TilePosition;
  to: TilePosition;
  answer: Answer;
  overlay: FootprintOverlay;
}

/** What the game says about a building or a line of walls at a place. */
interface Answer {
  refusal: WallsRefusal | null;
  /** The camp centre it would belong to. */
  campId: number | null;
  tiles: FootprintOverlay['tiles'];
  /** For a line of walls, how many there are and what they cost. */
  line: { walls: number; substrate: number } | undefined;
}

/**
 * Lets the player put a building down (AC-BLD-002.4). With a mouse it follows the pointer
 * and a left click places it. By touch it is dragged, and then confirmed. Only reads the
 * mission; the command changes it (A-1.31).
 *
 * Walls come in lines (AC-BLD-006.2, D-33.29). With a mouse, a line is drawn while the left
 * button is held, which arrives here as a box, and is placed when it is let go. By touch, a tap
 * says where the first wall goes, and a drag that starts on it draws the line.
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
    /** Called with how confirming a place went, for its sound. */
    private readonly onOrder?: (kind: OrderSound) => void,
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
      from: undefined,
      start: undefined,
      mouse,
      mouseFrom: mouse,
      mouseMoved: false,
      grip: undefined,
      taken: undefined,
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
    if (this.check()?.answer.refusal === 'unavailable') this.cancel();
  }

  /** The mouse is here, on the screen. */
  follow(screen: Point): void {
    if (!this.placing) return;
    // A line that a finger drew ends when the mouse takes over, as the wall goes to the mouse.
    if (!this.placing.mouse) this.placing.from = undefined;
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
    this.placing.start = undefined;
    // A second finger is there to zoom, so the first one was no tap.
    this.placing.taken = undefined;
    this.placing.byTouch = true;
  }

  /** Whether a finger that goes down here takes the building. */
  grabs(screen: Point): boolean {
    const view = this.view();
    if (!view || !this.placing) return false;
    const { x, y, width, height } = this.rectOf(view, this.placing);
    const isWall = this.placing.type === 'wall';
    const point = screenToWorld(view.camera, screen);
    const reach = GRAB_REACH_PX / view.camera.zoom;
    // Of a line, every wall has a middle, so that its ends are as easy to take as one wall.
    const within = (size: number) => Math.max(size / 2, reach + (isWall ? (size - 1) / 2 : 0));
    return (
      Math.abs(point.x - (x + width / 2)) <= within(width) &&
      Math.abs(point.y - (y + height / 2)) <= within(height)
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
          // Where a line of walls starts. On the wall itself, a finger drags instead.
          if (this.placing.type === 'wall') this.moveWall(this.placing, intent);
          return;
        }
        // Where the mouse is now, which is what the player sees, and not where the button went
        // down. The second click of a double click on the menu is not meant for the map.
        if (this.placing.mouseMoved) this.confirm(intent.type === 'doubleTap');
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
      case 'drop':
        this.drop(this.placing);
        break;
      case 'box':
        this.drawLine(this.placing, intent.from, intent.to);
        break;
      case 'boxEnd':
        this.placing.start = undefined;
        // Only a box that is large enough to be a line ends like this.
        if (!this.placing.from) return;
        if (!this.confirm()) this.placing.from = undefined;
        break;
      case 'boxCancel':
        this.placing.start = undefined;
        // Not if a finger took over from the mouse, which leaves the line on the ground.
        if (this.placing.mouse) this.placing.from = undefined;
        break;
    }
  }

  /**
   * Sends the command and ends, if the building may stand where it is. Says whether it did.
   * The second click of a double one isn't heard as refused again after the first.
   */
  confirm(secondClick = false): boolean {
    const view = this.view();
    const placing = this.placing;
    if (!view || !placing) return false;
    const { type } = placing;
    const to = this.tileOf(view, placing);
    const from = placing.from ?? to;
    // Asked anew, because the mission may have changed since the last frame.
    const { campId, refusal, line } = this.ask(view, type, from, to);
    if (refusal !== null || campId === null) {
      if (!secondClick) this.onOrder?.('refused');
      return false;
    }
    const buildings = [...this.pending(), { campId, type, ...(line && { walls: line.walls }) }];
    this.confirmed = { tick: view.state.tick, buildings };
    this.send(
      type === 'wall'
        ? { type: 'constructWalls', faction: this.player, from, to }
        : { type: 'construct', faction: this.player, buildingType: type, x: to.x, y: to.y },
    );
    this.cancel();
    this.onOrder?.('move');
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
    return { type, byTouch, refusal: checked.answer.refusal, ...checked.answer.line };
  }

  /** The tiles to draw over the map. */
  footprint(): FootprintOverlay | undefined {
    return this.check()?.overlay;
  }

  private grab(placing: Placing, screen: Point): void {
    const view = this.view();
    if (!view) return;
    this.touch();
    placing.taken = { x: screen.x, y: screen.y };
    const point = screenToWorld(view.camera, screen);
    placing.grip = { x: point.x - placing.tile.x, y: point.y - placing.tile.y };
  }

  private drag(placing: Placing, screen: Point): void {
    const view = this.view();
    // A drag that began before this building was chosen has no grip on it.
    if (!view || !placing.grip) return;
    if (placing.type === 'wall') {
      this.dragLine(view, placing, screen);
      return;
    }
    const point = screenToWorld(view.camera, screen);
    const { x, y } = placing.grip;
    placing.tile = onMap(view.state.map, placing.type, point.x - x, point.y - y);
  }

  /** Draws a line of walls to the tile under the finger, from the end that is further from it. */
  private dragLine(view: View, placing: Placing, screen: Point): void {
    const { taken } = placing;
    if (taken) {
      // A finger is never quite still, and may be near the edge of the tile.
      if (!isLine(taken, screen)) return;
      const finger = screenToWorld(view.camera, taken);
      const { from, tile } = placing;
      if (!from) placing.from = tile;
      else if (distanceTo(from, finger) < distanceTo(tile, finger)) placing.from = tile;
      placing.taken = undefined;
    }
    if (!placing.from) return;
    const under = this.tileAround(view, 'wall', screenToWorld(view.camera, screen));
    placing.tile = lineEnd(placing.from, under);
  }

  /** A finger that took a wall from beside it and drew nothing was a tap on the tile there. */
  private drop(placing: Placing): void {
    const view = this.view();
    const { taken } = placing;
    placing.taken = undefined;
    if (!view || !taken || placing.type !== 'wall') return;
    const { x, y, width, height } = this.rectOf(view, placing);
    const tile = this.tileAround(view, 'wall', screenToWorld(view.camera, taken));
    const onLine = tile.x >= x && tile.x < x + width && tile.y >= y && tile.y < y + height;
    if (!onLine) this.moveWall(placing, taken);
  }

  /** The mouse draws a line of walls between these places on the screen, with its button held. */
  private drawLine(placing: Placing, from: Point, to: Point): void {
    const view = this.view();
    if (!view || placing.type !== 'wall') return;
    this.follow(to);
    // Kept as a tile, because the map may move meanwhile.
    placing.start ??= this.tileAround(view, 'wall', screenToWorld(view.camera, from));
    // Too short, it is a click, or the player gave up on the line.
    placing.from = isLine(from, to) ? placing.start : undefined;
  }

  /** Puts one wall on the tile at a place on the screen, in place of the line. */
  private moveWall(placing: Placing, screen: Point): void {
    const view = this.view();
    if (!view) return;
    placing.from = undefined;
    placing.tile = this.tileAround(view, 'wall', screenToWorld(view.camera, screen));
  }

  private check(): Checked | undefined {
    const view = this.view();
    const placing = this.placing;
    if (!view || !placing) return undefined;
    const { tick } = view.state;
    const to = this.tileOf(view, placing);
    const from = placing.from ?? to;
    const last = this.checked;
    if (last?.tick === tick && isSame(last.from, from) && isSame(last.to, to)) return last;
    const answer = this.ask(view, placing.type, from, to);
    const overlay = {
      tiles: answer.tiles,
      leavesOut: answer.line !== undefined && answer.refusal === null,
      area: undefined,
      ground: this.groundFor(view, placing.type),
    };
    this.checked = { tick, from, to, answer, overlay };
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

  /** Asks the game about a building, whose place is `to`, or about a line of walls. */
  private ask(
    { state }: View,
    type: ConstructibleType,
    from: TilePosition,
    to: TilePosition,
  ): Answer {
    if (type === 'wall') {
      const check = this.withPending(checkWalls(state, this.player, from, to));
      const { place, cost, refusal } = check;
      const line = { walls: place.tiles.length, substrate: cost.substrate ?? 0 };
      return { refusal, campId: place.campId, tiles: lineTiles(check), line };
    }
    const check = this.withPending(checkConstruction(state, this.player, type, to.x, to.y));
    const { place, refusal } = check;
    const tiles = footprintTiles(type, to.x, to.y, check);
    return { refusal, campId: place.campId, tiles, line: undefined };
  }

  /** Counts a camp centre with a confirmed building as busy (D-22.7). */
  private withPending<Check extends ConstructionCheck | WallsCheck>(check: Check): Check {
    // What is wrong with the place itself comes first, as in the game.
    if (check.refusal !== null && check.refusal !== 'cost') return check;
    const busy = this.pending().some(({ campId }) => campId === check.place.campId);
    return busy ? { ...check, refusal: 'busy' } : check;
  }

  /** The top-left tile of a building, or the end of a line of walls that moves. */
  private tileOf(view: View, { type, mouse, tile, from }: Placing): TilePosition {
    if (!mouse) return tile;
    // The map may have moved under the mouse.
    const under = this.tileAround(view, type, screenToWorld(view.camera, mouse));
    return from ? lineEnd(from, under) : under;
  }

  /** All the tiles of a building, or of a line of walls. */
  private rectOf(view: View, placing: Placing): TileRect {
    const tile = this.tileOf(view, placing);
    if (placing.type === 'wall') return boundingRect([placing.from ?? tile, tile]);
    return { ...tile, ...VALUES.buildings[placing.type].size };
  }

  /** The top-left tile of a building whose middle is nearest to a point, on the map. */
  private tileAround({ state }: View, type: ConstructibleType, middle: Point): TilePosition {
    const { width, height } = VALUES.buildings[type].size;
    return onMap(state.map, type, middle.x - width / 2, middle.y - height / 2);
  }
}

/** Whether a pointer that moved between two places on the screen draws a line of walls. */
function isLine(from: Point, to: Point): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) > GESTURE_LIMITS.tapPx;
}

/** The end of the line of walls from a tile towards another, along the longer direction. */
function lineEnd(from: TilePosition, towards: TilePosition): TilePosition {
  const dx = towards.x - from.x;
  const dy = towards.y - from.y;
  const most = VALUES.construction.maxWallLine - 1;
  const cut = (distance: number) => Math.min(Math.max(distance, -most), most);
  return Math.abs(dx) >= Math.abs(dy)
    ? { x: from.x + cut(dx), y: from.y }
    : { x: from.x, y: from.y + cut(dy) };
}

/** How far a point is from the middle of a tile, in tiles. */
function distanceTo({ x, y }: TilePosition, point: Point): number {
  return Math.hypot(point.x - (x + 0.5), point.y - (y + 0.5));
}

function isSame(a: TilePosition, b: TilePosition): boolean {
  return a.x === b.x && a.y === b.y;
}

/** The tiles of a line of walls. Those that are left out are blocked, or all if it is refused. */
function lineTiles({ place, refusal }: WallsCheck): FootprintOverlay['tiles'] {
  return [
    ...place.tiles.map((tile) => ({ ...tile, allowed: refusal === null })),
    ...place.blocked.map((tile) => ({ ...tile, allowed: false })),
  ];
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
