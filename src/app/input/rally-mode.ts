import { type Building } from '../../game/buildings/building';
import { defaultRally } from '../../game/buildings/exit';
import { PRODUCES } from '../../game/buildings/production';
import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import { inBounds } from '../../game/map/map-data';
import { type Point, screenToWorld } from '../render/camera';
import type { FrameInput } from '../render/renderer';
import type { MissionIntent } from './camera-input';

/** What the player sees: the frame that was drawn last. */
type View = Pick<FrameInput, 'camera' | 'state'>;

/**
 * The finished building of the faction that makes units, if it is the only thing selected.
 * It is the one the production panel shows and the gathering point belongs to.
 */
export function selectedProduction(
  state: { buildings: readonly Building[] },
  faction: Faction,
  selected: ReadonlySet<number>,
): Building | undefined {
  if (selected.size !== 1) return undefined;
  return state.buildings.find(
    (building) =>
      selected.has(building.id) &&
      building.faction === faction &&
      building.finished &&
      building.health > 0 &&
      Object.hasOwn(PRODUCES, building.type),
  );
}

/**
 * Lets the player set where the units of a production building gather (AC-BLD-003.5): by
 * the button and then a tap or click on the map, or on a desktop by a right click with only
 * the building selected. Only reads the mission; the command changes it (A-1.31).
 */
export class RallyMode {
  private waiting = false;
  /** Where the point is drawn. Reused, because every frame asks. */
  private readonly shown: Point = { x: 0, y: 0 };

  constructor(
    /** Gives nothing until the mission has been drawn. */
    private readonly view: () => View | undefined,
    private readonly send: (command: Command) => void,
    private readonly selected: () => ReadonlySet<number>,
    private readonly player: Faction,
  ) {}

  /** Whether the next tap or click on the map sets the point. */
  get active(): boolean {
    return this.waiting;
  }

  /** Waits for a place on the map. Says whether it did: not unless a production building is selected. */
  start(): boolean {
    this.waiting = this.building() !== undefined;
    return this.waiting;
  }

  cancel(): void {
    this.waiting = false;
  }

  /** Ends when the building is not the selected one any more. Call once per frame. */
  update(): void {
    if (this.waiting && !this.building()) this.waiting = false;
  }

  /**
   * Takes the tap or click that chooses the place, or a right click. Says whether it was
   * meant for the gathering point, so that nothing else acts on it.
   */
  handle(intent: MissionIntent): boolean {
    this.update();
    switch (intent.type) {
      case 'tap':
      case 'doubleTap':
        if (!this.waiting) return false;
        if (this.set(intent)) this.waiting = false;
        return true;
      case 'order':
        // With nothing but the building selected, the right button has no other use.
        if (!this.building()) return false;
        if (this.set(intent)) this.waiting = false;
        return true;
      default:
        return false;
    }
  }

  /** Where the units of the selected building gather, if one is selected. */
  point(): Point | undefined {
    const building = this.building();
    if (!building) return undefined;
    const { x, y } = building.production?.rally ?? defaultRally(building);
    this.shown.x = x;
    this.shown.y = y;
    return this.shown;
  }

  /** Sends the place on the screen, if it is on the map. Says whether it did. */
  private set(screen: Point): boolean {
    const view = this.view();
    const building = this.building();
    if (!view || !building) return false;
    const { x, y } = screenToWorld(view.camera, screen);
    // Zoomed out, the map doesn't fill the screen.
    if (!inBounds(view.state.map, Math.floor(x), Math.floor(y))) return false;
    this.send({ type: 'setRally', faction: this.player, buildingId: building.id, x, y });
    return true;
  }

  private building(): Building | undefined {
    const view = this.view();
    return view && selectedProduction(view.state, this.player, this.selected());
  }
}
