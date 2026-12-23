import { signal, type ValueEqualityFn } from '@angular/core';
import {
  availability,
  CONSTRUCTIBLE_TYPES,
  type ConstructibleType,
} from '../../game/buildings/availability';
import { type Building, middleOf } from '../../game/buildings/building';
import { buildingsOf } from '../../game/buildings/queries';
import { secondsToTicks } from '../../game/clock';
import type { Resources } from '../../game/economy/resources';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { type BuildingType, VALUES } from '../../game/values';
import type { DeployStage } from '../input/deploy-preview';
import type { PlacingStatus } from '../input/placement-mode';
import type { Point } from '../render/camera';

/** The building each one still needs, or null if it is available (AC-BLD-002.1). */
export type Needs = Readonly<Record<ConstructibleType, BuildingType | null>>;

/** A selected building of the player's that is not finished. */
export interface Site {
  id: number;
  type: BuildingType;
  /** How far it has risen, in whole percent. */
  percent: number;
  /** A camp centre comes from deploying, which can't be undone (AC-BLD-001.3). */
  cancellable: boolean;
}

/** What the interface shows of the mission. */
export interface HudSnapshot {
  /** Whether any unit is selected. */
  hasSelection: boolean;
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
  /** What is being placed, if anything. */
  placing: PlacingStatus | undefined;
  /** The unfinished building that is selected, if any. */
  site: Site | undefined;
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

export function needsOf(state: { buildings: readonly Building[] }, faction: Faction): Needs {
  return Object.fromEntries(
    CONSTRUCTIBLE_TYPES.map((type) => [type, availability(state, faction, type).missing]),
  ) as Record<ConstructibleType, BuildingType | null>;
}

/** The first of the selected buildings that is the faction's and still rising, if any. */
export function siteOf(
  state: { buildings: readonly Building[] },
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
  const ticks = secondsToTicks(VALUES.buildings[type].buildTime);
  const percent = Math.floor((100 * builtTicks) / ticks);
  return { id, type, percent, cancellable: type !== 'campCentre' };
}

/** Whether two plain objects have the same values, so that a signal isn't changed for nothing. */
const same: ValueEqualityFn<object | undefined> = (a, b) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([key, value]) => (b as Record<string, unknown>)[key] === value));

/**
 * A copy of the mission for the interface, as signals. The mission and the selection
 * change every frame; the buttons only need to follow a few times a second (A-1.11).
 */
export class HudState {
  readonly hasSelection = signal(false);
  readonly boxNext = signal(false);
  readonly home = signal<Point | undefined>(undefined);
  readonly deploy = signal<DeployStage>('none');
  readonly deployFits = signal(false);
  readonly needs = signal<Needs>(needsOf({ buildings: [] }, 'blue'), { equal: same });
  readonly resources = signal<Resources>({ substrate: 0, water: 0 }, { equal: same });
  readonly placing = signal<PlacingStatus | undefined>(undefined, { equal: same });
  readonly site = signal<Site | undefined>(undefined, { equal: same });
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
    const { hasSelection, boxNext, home, deploy, deployFits } = snapshot;
    this.hasSelection.set(hasSelection);
    this.boxNext.set(boxNext);
    this.home.set(home);
    this.deploy.set(deploy);
    this.deployFits.set(deployFits);
    this.needs.set(snapshot.needs);
    // A copy, because the mission changes its own.
    this.resources.set({ ...snapshot.resources });
    this.placing.set(snapshot.placing);
    this.site.set(snapshot.site);
  }
}
