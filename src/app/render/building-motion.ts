import { radarWorks } from '../../game/buildings/radar';
import { TICK_RATE } from '../../game/clock';
import { factionFuel, productionFactorOf } from '../../game/economy/fuel';
import { type Faction, FACTIONS } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { BuildingType } from '../../game/values';

/** The buildings that move while they work (AC-APP-005.11). */
export type WorkingType = 'fuelPlant' | 'waterPump' | 'radar' | 'fuelRig';

export function isWorkingType(type: BuildingType): type is WorkingType {
  return type === 'fuelPlant' || type === 'waterPump' || type === 'radar' || type === 'fuelRig';
}

/** How long one round of each animation takes at full speed, in seconds of the mission. */
export const ROUND_SECONDS: Record<WorkingType, number> = {
  fuelPlant: 3,
  waterPump: 2.5,
  radar: 4,
  fuelRig: 1.6,
};

interface Work {
  /** How long the buildings have worked, in seconds at full speed. */
  seconds: number;
  /** How much of that came in the last tick. */
  step: number;
}

function add(work: Work, share: number): void {
  work.step = share / TICK_RATE;
  work.seconds += work.step;
}

function idle(): Record<WorkingType, Work> {
  return {
    fuelPlant: { seconds: 0, step: 0 },
    waterPump: { seconds: 0, step: 0 },
    radar: { seconds: 0, step: 0 },
    fuelRig: { seconds: 0, step: 0 },
  };
}

/** How far into its round a building starts, so that those of a kind are not in step. */
function startOf(id: number): number {
  const goldenRatio = 0.618034;
  return (id * goldenRatio) % 1;
}

/**
 * How far the animations of fuel plants, water pumps, radars and fuel rigs are (D-47.3). All of a faction's
 * buildings of one kind work at the same share of their full speed, so it is added up once for
 * each kind. It is only shown and no part of the mission, so it is kept here, like how far
 * units have gone (D-9.15). Nothing changes between ticks, so a pause stops the animations.
 */
export class BuildingMotion {
  private readonly work: Record<Faction, Record<WorkingType, Work>> = {
    blue: idle(),
    red: idle(),
    green: idle(),
  };

  /** Call after every tick. */
  record(state: MissionState): void {
    for (const faction of FACTIONS) {
      const { fuelPlant, waterPump, radar, fuelRig } = this.work[faction];
      add(fuelPlant, productionFactorOf(state, faction));
      add(waterPump, factionFuel(state, faction).efficiency);
      // It works or it doesn't, and never slowly (D-50.4).
      add(radar, radarWorks(state, faction) ? 1 : 0);
      // Neither a flare nor a lack of fuel slows it, but an empty deposit stops it (AC-BLD-010.3).
      add(fuelRig, state.map.fuelLeft ? 1 : 0);
    }
  }

  /**
   * How far a building is in its round, in [0, 1), `alpha` of the way from the last tick to the
   * next one.
   */
  turn(type: WorkingType, faction: Faction, id: number, alpha: number): number {
    const { seconds, step } = this.work[faction][type];
    // As with positions, a frame shows the way from the tick before to the last one.
    return ((seconds - step * (1 - alpha)) / ROUND_SECONDS[type] + startOf(id)) % 1;
  }

  /** Where a building is in its round when it stands still although others move. */
  static still(id: number): number {
    return startOf(id);
  }
}
