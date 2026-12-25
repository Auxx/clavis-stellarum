import { signal, type ValueEqualityFn } from '@angular/core';
import { availability, type ConstructibleType } from '../../game/buildings/availability';
import { type Building, middleOf } from '../../game/buildings/building';
import { constructionOf } from '../../game/buildings/construction';
import { buildingsOf } from '../../game/buildings/queries';
import { secondsToTicks } from '../../game/clock';
import { flareFactor, type FlareStatus } from '../../game/economy/flares';
import { constructionTicksOf, type WithBonuses } from '../../game/bonuses';
import { fuelBalance } from '../../game/economy/fuel';
import type { Resources } from '../../game/economy/resources';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { PRODUCES } from '../../game/buildings/production';
import { type BuildingType, type UnitType, VALUES } from '../../game/values';
import type { DeployStage } from '../input/deploy-preview';
import type { PendingConstruction, PlacingStatus } from '../input/placement-mode';
import { selectedProduction } from '../input/rally-mode';
import type { Point } from '../render/camera';
import { countdown } from './countdown';

/**
 * The building each one still needs, or null if it is available (AC-BLD-002.1). Holds only
 * the buildings that the mission offers (AC-TUT-001.2).
 */
export type Needs = Readonly<Partial<Record<ConstructibleType, BuildingType | null>>>;

/** A selected building of the player's that is not finished. */
export interface Site {
  id: number;
  type: BuildingType;
  /** How far it has risen, in whole percent. */
  percent: number;
  /** A camp centre comes from deploying, which can't be undone (AC-BLD-001.3). */
  cancellable: boolean;
}

/** The selected barracks or vehicle factory, with what it makes and has queued. */
export interface Production {
  id: number;
  type: BuildingType;
  /** What it can make. */
  options: readonly UnitType[];
  /** What is queued, the unit in progress first. */
  queue: readonly UnitType[];
  /** How far the first unit has come, in whole percent. */
  percent: number;
  /** Whether the next tap on the map sets its gathering point. */
  settingPoint: boolean;
}

/** The fuel level as the interface shows it: what the buildings produce against what they need. */
export interface FuelLevel {
  production: number;
  need: number;
}

/** A goal as the interface shows it (REQ-STO-003). */
export interface GoalView {
  id: string;
  text: string;
  done: boolean;
  /** Its count, such as 1/2, or its countdown, such as 1:05. */
  amount: string | undefined;
  /** In tiles. */
  place: Point | undefined;
}

/** What the interface shows of the mission. */
export interface HudSnapshot {
  /** Whether a unit or a building is selected. */
  hasSelection: boolean;
  /** Whether a unit is selected. */
  hasUnits: boolean;
  /** Whether the next drag draws a box. */
  boxNext: boolean;
  /** The camp centre, or the mobile camp if there is none, in tiles. */
  home: Point | undefined;
  /** Whether a mobile camp is selected to deploy, and whether the player is looking at where. */
  deploy: DeployStage;
  /** Whether the camp centre fits where the mobile camp that is shown stands. */
  deployFits: boolean;
  needs: Needs;
  /** What the player has stored. */
  resources: Resources;
  /** The player's fuel production against need. */
  fuel: FuelLevel;
  /** The water the player's pumps add per second, if there is a finished pump. */
  waterRate: number | undefined;
  /** Whether a flare is coming or under way (AC-ECO-005.2). */
  flare: FlareStatus;
  /** How many of the player's units a flare will hurt where they stand (AC-ECO-006.4). */
  inTheOpen: number;
  /** What is being placed, if anything. */
  placing: PlacingStatus | undefined;
  /** The unfinished building that is selected, if any. */
  site: Site | undefined;
  /** The selected production building, if any. */
  production: Production | undefined;
  /** Whether the construction menu shows (AC-BLD-002.1). */
  buildMenu: boolean;
  /** What the selected camp centre is constructing, which disables its menu (AC-BLD-002.11). */
  constructing: ConstructibleType | undefined;
  /** Every goal so far, the oldest first. None in a mission without a story. */
  goals: readonly GoalView[];
}

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/**
 * The place the camera returns to (AC-MAP-002.5): the middle of the first camp centre, one
 * that is still rising included, or else the first mobile camp.
 */
export function homeOf(state: MissionState, faction: Faction): Point | undefined {
  const [centre] = buildingsOf(state, faction, 'campCentre');
  if (centre) return middleOf(centre);
  const camp = state.units.find((unit) => unit.faction === faction && unit.type === 'mobileCamp');
  return camp && { x: camp.x, y: camp.y };
}

export function needsOf(
  state: Pick<MissionState, 'buildings' | 'canMake'>,
  faction: Faction,
): Needs {
  return Object.fromEntries(
    state.canMake.buildings.map((type) => [type, availability(state, faction, type).missing]),
  );
}

/**
 * A faction's fuel production against need (AC-ECO-004.1), with production cut during
 * a flare (AC-ECO-005.3).
 */
export function fuelOf(state: MissionState, faction: Faction): FuelLevel {
  const { production, need } = fuelBalance(state, buildingsOf(state, faction), flareFactor(state));
  return { production, need };
}

/** The first of the selected buildings that is the faction's and still rising, if any. */
export function siteOf(
  state: WithBonuses & { buildings: readonly Building[] },
  faction: Faction,
  selected: ReadonlySet<number>,
): Site | undefined {
  if (selected.size === 0) return undefined;
  const building = state.buildings.find(
    (candidate) =>
      selected.has(candidate.id) && candidate.faction === faction && !candidate.finished,
  );
  if (!building) return undefined;
  const { id, type, builtTicks } = building;
  const ticks = constructionTicksOf(state, type, faction);
  const percent = Math.floor((100 * builtTicks) / ticks);
  return { id, type, percent, cancellable: type !== 'campCentre' };
}

/**
 * What the production panel shows for the only selected building, if it is a finished
 * building of the faction that makes units (AC-BLD-003.1, 003.4).
 */
export function productionOf(
  state: Pick<MissionState, 'buildings' | 'canMake'>,
  faction: Faction,
  selected: ReadonlySet<number>,
  settingPoint: boolean,
): Production | undefined {
  const building = selectedProduction(state, faction, selected);
  if (!building) return undefined;
  const { id, type } = building;
  // A copy, because the mission changes its own.
  const queue = [...(building.production?.queue ?? [])];
  const [first] = queue;
  const needed = first === undefined ? 0 : secondsToTicks(VALUES.units[first].buildTime);
  const percent =
    needed === 0 ? 0 : Math.floor((100 * (building.production?.progress ?? 0)) / needed);
  return {
    id,
    type,
    options: (PRODUCES[type] ?? []).filter((unit) => state.canMake.units.includes(unit)),
    queue,
    percent: Math.min(percent, 100),
    settingPoint,
  };
}

/**
 * Whether the construction menu shows: only when a single finished camp centre of the
 * faction is selected (AC-BLD-002.1).
 */
export function buildMenuOf(
  state: { buildings: readonly Building[] },
  faction: Faction,
  selected: ReadonlySet<number>,
): boolean {
  if (selected.size !== 1) return false;
  return state.buildings.some(
    (building) =>
      selected.has(building.id) &&
      building.faction === faction &&
      building.type === 'campCentre' &&
      building.finished &&
      building.health > 0,
  );
}

/**
 * What the only selected camp centre of the faction is constructing, if anything
 * (AC-BLD-002.11, D-22.7): the unfinished building that belongs to it, or else one that was
 * confirmed for it and is still waiting for the next tick.
 */
export function constructingOf(
  state: { buildings: readonly Building[] },
  faction: Faction,
  selected: ReadonlySet<number>,
  pending: readonly PendingConstruction[] = [],
): ConstructibleType | undefined {
  if (!buildMenuOf(state, faction, selected)) return undefined;
  const [id] = selected;
  if (id === undefined) return undefined;
  const type = constructionOf(state, id)?.type;
  if (type !== undefined) return type as ConstructibleType;
  return pending.find(({ campId }) => campId === id)?.type;
}

/** Every goal so far, with its text by its id. */
export function goalsOf(
  { story }: Pick<MissionState, 'story'>,
  texts: Readonly<Record<string, string>>,
): GoalView[] {
  return (story?.goals ?? []).map(({ id, done, count, ticksLeft, place }) => {
    const left = ticksLeft === null ? undefined : countdown(ticksLeft);
    return {
      id,
      text: texts[id] ?? id,
      done,
      amount: count ? `${count.now}/${count.needed}` : left,
      // A copy, because the mission changes its own.
      place: place ? { x: place.x, y: place.y } : undefined,
    };
  });
}

/** Whether two plain objects have the same values, so that a signal isn't changed for nothing. */
const same: ValueEqualityFn<object | undefined> = (a, b) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([key, value]) => (b as Record<string, unknown>)[key] === value));

const sameGoals: ValueEqualityFn<readonly GoalView[]> = (a, b) =>
  a.length === b.length &&
  a.every((goal, index) => {
    const other = b[index];
    return (
      goal.id === other?.id &&
      goal.text === other.text &&
      goal.done === other.done &&
      goal.amount === other.amount &&
      same(goal.place, other.place)
    );
  });

const sameProduction: ValueEqualityFn<Production | undefined> = (a, b) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.id === b.id &&
    a.percent === b.percent &&
    a.settingPoint === b.settingPoint &&
    a.options.join() === b.options.join() &&
    a.queue.join() === b.queue.join());

/**
 * A copy of the mission for the interface, as signals. The mission and the selection
 * change every frame; the buttons only need to follow a few times a second (A-1.11).
 */
export class HudState {
  readonly hasSelection = signal(false);
  readonly hasUnits = signal(false);
  readonly boxNext = signal(false);
  readonly home = signal<Point | undefined>(undefined);
  readonly deploy = signal<DeployStage>('none');
  readonly deployFits = signal(false);
  readonly needs = signal<Needs>({}, { equal: same });
  readonly resources = signal<Resources>({ substrate: 0, water: 0 }, { equal: same });
  readonly fuel = signal<FuelLevel>({ production: 0, need: 0 }, { equal: same });
  readonly waterRate = signal<number | undefined>(undefined);
  readonly flare = signal<FlareStatus>({ phase: 'none' }, { equal: same });
  readonly inTheOpen = signal(0);
  readonly placing = signal<PlacingStatus | undefined>(undefined, { equal: same });
  readonly site = signal<Site | undefined>(undefined, { equal: same });
  readonly production = signal<Production | undefined>(undefined, { equal: sameProduction });
  readonly buildMenu = signal(false);
  readonly constructing = signal<ConstructibleType | undefined>(undefined);
  readonly goals = signal<readonly GoalView[]>([], { equal: sameGoals });
  /** Time until the next reading. Zero until the first one. */
  private waitMs = 0;

  constructor(private readonly read: () => HudSnapshot) {}

  /** Call once per frame, with the time since the frame before. */
  update(elapsedMs: number): void {
    this.waitMs -= elapsedMs;
    if (this.waitMs <= 0) this.refresh();
  }

  /** Reads now, such as after a button press, and starts counting again. */
  refresh(): void {
    this.waitMs = UPDATE_MS;
    const snapshot = this.read();
    const { hasSelection, hasUnits, boxNext, home, deploy, deployFits } = snapshot;
    this.hasSelection.set(hasSelection);
    this.hasUnits.set(hasUnits);
    this.boxNext.set(boxNext);
    this.home.set(home);
    this.deploy.set(deploy);
    this.deployFits.set(deployFits);
    this.needs.set(snapshot.needs);
    // A copy, because the mission changes its own.
    this.resources.set({ ...snapshot.resources });
    this.fuel.set(snapshot.fuel);
    this.waterRate.set(snapshot.waterRate);
    this.flare.set(snapshot.flare);
    this.inTheOpen.set(snapshot.inTheOpen);
    this.placing.set(snapshot.placing);
    this.site.set(snapshot.site);
    this.production.set(snapshot.production);
    this.buildMenu.set(snapshot.buildMenu);
    this.constructing.set(snapshot.constructing);
    this.goals.set(snapshot.goals);
  }
}
