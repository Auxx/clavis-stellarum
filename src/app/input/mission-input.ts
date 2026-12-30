import type { ConstructibleType } from '../../game/buildings/availability';
import { type Building, middleOf } from '../../game/buildings/building';
import { buildingAt, buildingsOf } from '../../game/buildings/queries';
import { isSpared } from '../../game/combat/choose-target';
import { hasGivenUp } from '../../game/enemy/gave-up';
import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import { refineryOf } from '../../game/economy/refinery-dock';
import { inBounds, tileIndex } from '../../game/map/map-data';
import type { MissionState } from '../../game/mission';
import { isHijackable } from '../../game/units/hijack';
import { isRepairable } from '../../game/units/repair';
import { isUnit, type Unit } from '../../game/units/unit';
import type { UnitType } from '../../game/values';
import { canSee, isRevealed } from '../../game/vision';
import { UNIT_RADIUS } from '../../game/units/unit-sizes';
import { type Point, screenToWorld, worldToScreen } from '../render/camera';
import { blend } from '../render/interpolate';
import type { FootprintOverlay } from '../render/footprint-overlay';
import type { FrameInput } from '../render/renderer';
import type { SelectionBox } from '../render/selection-box';
import { TargetMarks } from '../render/target-marks';
import type { OrderSound } from '../sound/sound-list';
import type { MissionIntent } from './camera-input';
import { type DeployStage, deployPreviewOf, mechPreviewOf } from './deploy-preview';
import { orderForTarget, type OrderTarget } from './order-for-target';
import { PlacementMode } from './placement-mode';
import { RallyMode } from './rally-mode';
import {
  boxSelect,
  buildingTarget,
  closestAt,
  isSelectableOfEnemy,
  pickAt,
  selectSameType,
  type Selectable,
  Selection,
} from './selection';

/** Nothing is being deployed. */
const NOBODY: ReadonlySet<number> = new Set();

/** What the player sees: the frame that was drawn last. */
type View = Pick<FrameInput, 'camera' | 'state' | 'alpha'>;

/**
 * Turns what the player means into a selection and commands (REQ-CTL-001, 002). Only
 * reads the mission; the commands change it (A-1.31).
 */
export class MissionInput {
  readonly selection = new Selection();
  /** Set while nothing but the goal may be used (AC-MIS-001.5), so that Escape does nothing. */
  ignoreKeys = false;
  /** The targets of the latest orders. */
  readonly marks = new TargetMarks();
  /** The building that is being placed. While one is, the map's gestures are about it. */
  readonly placement: PlacementMode;
  /** Where the units of the selected production building gather, and the button that sets it. */
  readonly rally: RallyMode;
  /** Whether the latest tap was about a building being placed or a rally point. */
  private tapPlaced = false;
  /** Whether the box that is being drawn began as a line of walls, which may have ended since. */
  private boxPlaces = false;
  private drawnBox: SelectionBox | undefined;
  /** The player's own units, for the selection. Reused in every frame. */
  private readonly ownUnits: Unit[] = [];
  /** The mobile camp, or the mechs, whose place the player is looking at before confirming. */
  private deployingIds: ReadonlySet<number> = NOBODY;
  /** Who was last told to deploy, and the tick the mission was at then. */
  private confirmed: { ids: ReadonlySet<number>; tick: number } | undefined;
  /** What the last tap selected, if anything. */
  private tappedId: number | undefined;
  /** What the last tap gave an order to, instead of selecting it, if anything. */
  private orderedId: number | undefined;
  /** The places in queues that the next tick empties, as the player sees the queues until then. */
  private taken: { tick: number; places: { buildingId: number; index: number }[] } | undefined;
  private readonly listeners = new AbortController();

  constructor(
    /** Gives nothing until the mission has been drawn. */
    private readonly view: () => View | undefined,
    private readonly send: (command: Command) => void,
    /** The player is blue for now. */
    private readonly player: Faction = 'blue',
    /** Called when Escape finds nothing left to end (AC-MIS-004.5). */
    private readonly nothingToEnd?: () => void,
    /** Called with what the player selects, also if it was selected already. */
    private readonly onSelect?: (selected: readonly Selectable[]) => void,
    /** Called with the kind of each order, once however many commands it takes (AC-SND-001.1). */
    private readonly onOrder?: (kind: OrderSound) => void,
    /** Called when the M key opens or closes the minimap (AC-RAD-003.5). */
    private readonly onMapKey?: () => void,
  ) {
    // Only a confirmed building is sent from there. Its camp centre can't construct another one
    // until it is done, so the menu closes and the map is free (AC-BLD-002.12, D-22.8).
    const construct = (command: Command) => {
      this.clearSelection();
      send(command);
    };
    this.placement = new PlacementMode(view, construct, player, onOrder);
    // Setting a rally point is an order too.
    const rally = (command: Command) => {
      send(command);
      onOrder?.('move');
    };
    this.rally = new RallyMode(view, rally, () => this.selection.ids(), player);
    window.addEventListener('keydown', this.onKeyDown, { signal: this.listeners.signal });
  }

  /** The box that is being drawn, if any. */
  get box(): SelectionBox | undefined {
    return this.drawnBox;
  }

  handle(intent: MissionIntent): void {
    if (this.placement.active) {
      this.placement.handle(intent);
      if (intent.type === 'tap') this.tapPlaced = true;
      this.boxPlaces = intent.type === 'box';
      return;
    }
    // The rest of a drag that drew a line of walls until it was cancelled selects nothing.
    if (this.boxPlaces) {
      this.boxPlaces = intent.type === 'box';
      if (intent.type === 'box' || intent.type === 'boxEnd' || intent.type === 'boxCancel') return;
    }
    if (this.rally.handle(intent)) {
      if (intent.type === 'tap') this.tapPlaced = true;
      return;
    }
    // The second click of a double click that placed a building is not about the map either.
    const afterPlacing = this.tapPlaced && intent.type === 'doubleTap';
    this.tapPlaced = false;
    if (afterPlacing) return;
    switch (intent.type) {
      case 'tap':
        this.tap(intent, intent.pointerType);
        break;
      case 'doubleTap':
        this.doubleTap(intent, intent.pointerType);
        break;
      case 'order':
        this.order(intent);
        break;
      case 'box':
        this.drawnBox = { from: intent.from, to: intent.to };
        break;
      case 'boxEnd':
        this.drawnBox = undefined;
        this.selectBox(intent);
        break;
      case 'boxCancel':
        this.drawnBox = undefined;
        break;
    }
  }

  /** Call once per frame, before drawing. */
  update(elapsedMs: number): void {
    this.marks.update(elapsedMs);
    this.placement.update();
    this.rally.update();
    const view = this.view();
    if (view && this.selection.ids().size > 0) {
      const { units, vision } = view.state;
      // An enemy's as remembered, or losing the selection would tell that it is gone (D-27.4).
      const { remembered } = vision[this.player];
      // Workers can go over to another side (AC-UNT-018.2), and no other unit of one is ever selected.
      this.ownUnits.length = 0;
      for (const unit of units) if (unit.faction === this.player) this.ownUnits.push(unit);
      this.selection.dropMissing(this.ownUnits, buildingsOf(view.state, this.player), remembered);
    }
    // The preview follows whom it shows, and ends with them or with their selection.
    if (this.deployingIds.size > 0 && this.deploying().length === 0) this.cancelDeploy();
  }

  clearSelection(): void {
    this.selection.clear();
    this.cancelDeploy();
  }

  /** Starts placing a building, and says whether it did. Ends what else was being placed. */
  startPlacing(type: ConstructibleType, byTouch: boolean, mouse?: Point): boolean {
    if (!this.placement.start(type, byTouch, mouse)) return false;
    this.cancelDeploy();
    this.drawnBox = undefined;
    this.rally.cancel();
    return true;
  }

  /** Waits for a place on the map for the rally point, and says whether it does (AC-BLD-003.5). */
  startRally(): boolean {
    if (this.placement.active) return false;
    return this.rally.start();
  }

  /** Where the units of the selected production building gather, if one is selected. */
  rallyPoint(): Readonly<Point> | undefined {
    return this.rally.point();
  }

  /** Sends what the player chose to make, in the building that is selected (AC-BLD-003.2). */
  enqueue(buildingId: number, unitType: UnitType): void {
    this.send({ type: 'enqueue', faction: this.player, buildingId, unitType });
  }

  /**
   * Takes a unit out of the queue of a building (AC-BLD-003.3), once however often it is
   * pressed. While the mission is paused the queue goes on showing what was taken out, so
   * the command counts without the places before it that are already on their way out.
   */
  dequeue(buildingId: number, index: number, unitType: UnitType): void {
    const tick = this.view()?.state.tick ?? 0;
    if (this.taken?.tick !== tick) this.taken = { tick, places: [] };
    const { places } = this.taken;
    const before = places.filter((place) => place.buildingId === buildingId);
    if (before.some((place) => place.index === index)) return;
    places.push({ buildingId, index });
    const moved = index - before.filter((place) => place.index < index).length;
    this.send({ type: 'dequeue', faction: this.player, buildingId, index: moved, unitType });
  }

  /** Cancels an unfinished building (AC-BLD-002.7). */
  cancelConstruction(buildingId: number): void {
    this.send({ type: 'cancelConstruction', faction: this.player, buildingId });
  }

  /** Empties a full capacitor bank for an overcharge (AC-BLD-008.4). */
  overcharge(buildingId: number): void {
    this.send({ type: 'overcharge', faction: this.player, buildingId });
  }

  /** Whether a mobile camp or mechs are selected, and whether the player is looking at where they would go. */
  deployStage(): DeployStage {
    // Both are about the same place on the screen.
    if (this.placement.active) return 'none';
    if (this.deploying().length > 0) return 'previewing';
    return this.deployCandidates().length > 0 ? 'available' : 'none';
  }

  /** How many mechs the button and the preview are about, or 0 if they are about a mobile camp. */
  deployMechs(): number {
    const shown = this.deploying();
    const units = shown.length > 0 ? shown : this.deployCandidates();
    return units.filter(({ type }) => type === 'mech').length;
  }

  /** Shows where the selected mobile camp or mechs would deploy (AC-BLD-001.1, AC-UNT-011.2). */
  startDeploy(): void {
    this.deployingIds = new Set(this.deployCandidates().map(({ id }) => id));
  }

  cancelDeploy(): void {
    this.deployingIds = NOBODY;
  }

  /**
   * Deploys the mobile camp that is shown, if the camp centre fits there (AC-BLD-001.2), or the mechs, if
   * one of them can. The mission skips the others and says so (AC-UNT-011.3).
   */
  confirmDeploy(): void {
    const ids = this.deploying().map(({ id }) => id);
    const preview = this.preview();
    if (!preview) return;
    if (!preview.fits) {
      this.onOrder?.('refused');
      return;
    }
    this.cancelDeploy();
    const view = this.view();
    if (view) this.confirmed = { ids: new Set(ids), tick: view.state.tick };
    this.send({ type: 'deploy', faction: this.player, unitIds: ids });
    this.onOrder?.('move');
  }

  /** Whether the camp centre fits where the shown mobile camp stands, or one of the shown mechs can deploy. */
  deployFits(): boolean {
    return this.preview()?.fits ?? false;
  }

  /** The tiles to draw over the map for what is being placed or deployed. */
  footprint(): FootprintOverlay | undefined {
    return this.placement.footprint() ?? this.preview()?.overlay;
  }

  private preview() {
    // Every frame asks, so this stays cheap when there is nothing to show.
    if (this.deployingIds.size === 0) return undefined;
    const view = this.view();
    if (!view || this.placement.active) return undefined;
    const units = this.deploying();
    const [first] = units;
    if (!first) return undefined;
    return first.type === 'mech'
      ? mechPreviewOf(view.state, units)
      : deployPreviewOf(view.state, first.id);
  }

  /** Those whose place is shown, as far as they can still deploy. */
  private deploying(): Unit[] {
    if (this.deployingIds.size === 0) return [];
    return this.deployCandidates().filter(({ id }) => this.deployingIds.has(id));
  }

  /**
   * Whom "Deploy" is about, among the player's selected units that are alive: the mobile camp that
   * is shown, or else the first one, and without one all mechs. Leaves out those that deploy
   * in the next tick, so that they aren't offered again in the meantime.
   */
  private deployCandidates(): Unit[] {
    const now = this.view()?.state.tick;
    const units = this.selectedUnits().filter(
      ({ id, type, faction, health }) =>
        (type === 'mobileCamp' || type === 'mech') &&
        faction === this.player &&
        health > 0 &&
        !(this.confirmed?.ids.has(id) && now === this.confirmed.tick),
    );
    const camps = units.filter(({ type }) => type === 'mobileCamp');
    const camp = camps.find(({ id }) => this.deployingIds.has(id)) ?? camps[0];
    return camp ? [camp] : units;
  }

  /** Whether a unit is selected that takes orders. */
  hasUnits(): boolean {
    return this.selectedUnits().length > 0;
  }

  /** Makes the selected units drop their order (AC-CTL-002.5). */
  stop(): void {
    const units = this.selectedUnits();
    if (units.length === 0) return;
    this.send({ type: 'stop', faction: this.player, unitIds: units.map(({ id }) => id) });
    this.onOrder?.('move');
  }

  disconnect(): void {
    this.listeners.abort();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    // Held down, Escape would go on to clear the selection after it cancelled placing.
    if (this.ignoreKeys || event.repeat) return;
    if (isMapKey(event)) this.onMapKey?.();
    if (event.code !== 'Escape') return;
    // One press ends one thing, the innermost first (D-29.7).
    if (this.placement.active) this.placement.cancel();
    else if (this.rally.active) this.rally.cancel();
    else if (this.deployStage() === 'previewing') this.cancelDeploy();
    else if (this.selection.ids().size > 0) this.clearSelection();
    else this.nothingToEnd?.();
  };

  private tap(screen: Point, pointerType: string): void {
    const tapped = this.pick(screen);
    // By touch, a tap on the refinery is an order to harvesters, and one on something damaged
    // an order to repair bots. The mouse has its right button.
    const isForUnits =
      pointerType !== 'mouse' && (this.isOrderToUnload(tapped) || this.isOrderToRepair(tapped));
    const picked = isForUnits ? undefined : (tapped ?? this.pickOfEnemy(screen, pointerType));
    this.tappedId = picked?.id;
    this.orderedId = isForUnits ? tapped?.id : undefined;
    if (picked) {
      this.select([picked]);
      return;
    }
    // The mouse gives orders with its right button only (AC-CTL-002.1). A click meant for an
    // enemy that the player is shown doesn't clear the selection, with any pointer (D-13.11).
    const isOrder = pointerType !== 'mouse' && this.selectedUnits().length > 0;
    if (isOrder) this.order(screen);
    else if (!this.isEnemyAt(screen)) this.clearSelection();
  }

  /**
   * What a tap selects of an enemy, if anything (AC-BLD-007.2). By touch, a tap on an enemy is an
   * order while units are selected. The mouse has its right button for that.
   */
  private pickOfEnemy(screen: Point, pointerType: string): Selectable | undefined {
    const view = this.view();
    if (!view || (pointerType !== 'mouse' && this.selectedUnits().length > 0)) return undefined;
    const closest = closestAt(selectablesOf(view, this.player), view.camera, screen);
    return closest && isSelectableOfEnemy(closest) ? closest : undefined;
  }

  /** Whether a place on the screen is meant for an enemy that the player is shown (D-13.8). */
  private isEnemyAt(screen: Point): boolean {
    const view = this.view();
    return view !== undefined && this.enemyAt(view, screen) !== undefined;
  }

  private doubleTap(screen: Point, pointerType: string): void {
    const view = this.view();
    const targets = view ? selectablesOf(view, this.player) : [];
    // Two quick taps that order are two orders, also to a unit that has driven on.
    const ordered = targets.find(({ id }) => id === this.orderedId);
    if (view && ordered) {
      const isUnit = ordered.kind === 'unit';
      this.tap(isUnit ? worldToScreen(view.camera, ordered) : screen, pointerType);
      return;
    }
    // A moving unit may have left the place since the first tap, which was meant for it.
    const tapped = targets.find(({ id }) => id === this.tappedId) ?? this.pick(screen);
    if (view && tapped?.kind === 'unit') {
      const before = this.selection.ids();
      const units = selectSameType(targets, this.player, view.camera, tapped);
      // The first tap has answered already, unless this one adds others to it.
      if (units.some(({ id }) => !before.has(id))) this.select(units);
      else this.selection.replace(units);
    } else {
      // Two quick taps in one place are then two orders.
      this.tap(screen, pointerType);
    }
  }

  /** Gives the selected units the order that fits what is at a place on the screen. */
  private order(screen: Point): void {
    const view = this.view();
    const units = this.selectedUnits();
    if (!view || units.length === 0) return;
    const { x, y } = screenToWorld(view.camera, screen);
    // Zoomed out, the map doesn't fill the screen.
    if (!inBounds(view.state.map, Math.floor(x), Math.floor(y))) return;
    const target = this.enemyAt(view, screen) ?? this.placeAt(view, screen, x, y);
    const { mark, commands } = orderForTarget(target, this.player, units);
    commands.forEach(this.send);
    if (mark) this.marks.add(mark, target.x, target.y);
    // Without a mark, the order is one that the mission refuses.
    this.onOrder?.(mark === null ? 'refused' : mark === 'attack' ? 'attack' : 'move');
  }

  /** The enemy unit or building that an order at a place on the screen is meant for, if any. */
  private enemyAt(view: View, screen: Point): OrderTarget | undefined {
    const closest = closestAt(selectablesOf(view, this.player), view.camera, screen);
    if (!closest || closest.faction === this.player) return undefined;
    const { id, x, y } = closest;
    // Nobody attacks workers, so units go to them (AC-UNT-018.1).
    if (closest.type === 'workers') return { kind: 'ground', x, y };
    const gaveUp = hasGivenUp(view.state, closest.faction);
    if (closest.kind === 'unit') return { kind: 'enemy', id, x, y, isSpared: gaveUp };
    // By what the player knows, which may be out of date.
    const known = view.state.vision[this.player].remembered.find((building) => building.id === id);
    const canBeTaken = known !== undefined && isHijackable(known);
    const spared = gaveUp || (known !== undefined && isSpared(view.state, this.player, known.type));
    return { kind: 'enemyBuilding', id, x, y, isHijackable: canBeTaken, isSpared: spared };
  }

  /** What is at a place inside the map, in tiles, when no enemy is meant. */
  private placeAt({ state }: View, screen: Point, x: number, y: number): OrderTarget {
    const tile = { x: Math.floor(x), y: Math.floor(y) };
    // For harvesters it reaches as far as for selecting it.
    const picked = this.pick(screen);
    const id = this.isOrderToUnload(picked) ? picked?.id : buildingAt(state, tile)?.id;
    const damaged = this.repairable(state, picked?.id) ?? this.repairable(state, id);
    if (damaged) return this.damagedTarget(state, damaged, picked);
    const refinery = refineryOf(state, this.player, id ?? null);
    if (refinery) return { kind: 'refinery', id: refinery.id, ...middleOf(refinery) };
    const amount = state.map.substrate[tileIndex(state.map, tile.x, tile.y)] ?? 0;
    const isField = amount > 0 && isRevealed(state, this.player, tile);
    return { kind: isField ? 'field' : 'ground', x, y };
  }

  /** Whether the player tapped a refinery with a harvester selected that can unload there. */
  private isOrderToUnload(tapped: Selectable | undefined): boolean {
    const view = this.view();
    if (!view || tapped?.kind !== 'building') return false;
    return (
      refineryOf(view.state, this.player, tapped.id) !== undefined &&
      this.selectedUnits().some(({ type }) => type === 'harvester')
    );
  }

  /** Whether the player tapped something damaged with nothing but repair bots selected. */
  private isOrderToRepair(tapped: Selectable | undefined): boolean {
    const view = this.view();
    return (
      view !== undefined &&
      this.selectedUnits().every(({ type }) => type === 'repairBot') &&
      this.repairable(view.state, tapped?.id) !== undefined
    );
  }

  /** The player's unit or building of an id, if one of the selected repair bots can repair it. */
  private repairable(state: MissionState, id: number | undefined): Unit | Building | undefined {
    const { units, buildings } = state;
    // A bot can't repair itself.
    const isForBot = this.selectedUnits().some((bot) => bot.type === 'repairBot' && bot.id !== id);
    if (id === undefined || !isForBot) return undefined;
    const thing =
      units.find((unit) => unit.id === id) ?? buildings.find((building) => building.id === id);
    return thing?.faction === this.player && isRepairable(state, thing) ? thing : undefined;
  }

  /** The target of an order at something damaged, placed where the player sees it. */
  private damagedTarget(
    state: MissionState,
    damaged: Unit | Building,
    picked: Selectable | undefined,
  ): OrderTarget {
    // A unit is only found by picking it, which gives where it is drawn.
    const { x, y } = isUnit(damaged) ? (picked as Selectable) : middleOf(damaged);
    const isRefinery = refineryOf(state, this.player, damaged.id) !== undefined;
    return { kind: 'damaged', id: damaged.id, x, y, isRefinery };
  }

  /** An empty box changes nothing: only a click, Escape and the button clear the selection. */
  private selectBox({ from, to }: SelectionBox): void {
    const view = this.view();
    if (!view) return;
    const units = boxSelect(selectablesOf(view, this.player), this.player, view.camera, from, to);
    if (units.length > 0) this.select(units);
  }

  /** Selects what the player asked for, and tells of it. */
  private select(selected: readonly Selectable[]): void {
    this.selection.replace(selected);
    this.onSelect?.(selected);
  }

  private pick(screen: Point): Selectable | undefined {
    const view = this.view();
    return view && pickAt(selectablesOf(view, this.player), this.player, view.camera, screen);
  }

  /** The selected units that take orders. A deployed mech takes none, as a building (AC-UNT-011.5). */
  private selectedUnits(): Unit[] {
    const ids = this.selection.ids();
    return this.view()?.state.units.filter(({ id, deployed }) => ids.has(id) && !deployed) ?? [];
  }
}

/** Whether it is the M key, by its letter, or by its place on a keyboard without Latin letters. */
function isMapKey({ key, code, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  if (ctrlKey || metaKey || altKey) return false;
  return key.toLowerCase() === 'm' || (code === 'KeyM' && !/^[ -~]$/.test(key));
}

/**
 * The units that the player sees and that still stand, the player's buildings, and the enemy
 * buildings as remembered, all where they are drawn, so that a tap hits what is on the
 * screen. A remembered building may be gone, which nothing may show (D-27.4). With the fog
 * hidden, what is drawn differs, but a tap still follows what the player knows (D-31.6).
 */
function selectablesOf({ state, alpha }: View, player: Faction): Selectable[] {
  const units = state.units
    .filter((unit) => unit.health > 0 && canSee(state, player, unit))
    .map(({ id, type, faction, x, y, prevX, prevY }): Selectable => ({
      kind: 'unit',
      id,
      type,
      faction,
      x: blend(prevX, x, alpha),
      y: blend(prevY, y, alpha),
      width: 2 * UNIT_RADIUS[type],
      height: 2 * UNIT_RADIUS[type],
    }));
  const buildings = [
    ...state.buildings.filter(({ faction }) => faction === player),
    // Up to date for those in sight, also where the debug tools hide the fog.
    ...state.vision[player].remembered,
  ];
  return [...units, ...buildings.map(buildingTarget)];
}
