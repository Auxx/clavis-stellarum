import { VALUES } from '../values';

/** The resources that are stored and spent (REQ-ECO-001). Fuel is not stored. */
export interface Resources {
  substrate: number;
  water: number;
}

export type ResourceName = keyof Resources;

/** In the order they are listed when something is missing. */
const RESOURCE_NAMES: readonly ResourceName[] = ['substrate', 'water'];

/** What something costs. A resource left out costs nothing. */
export type Cost = Partial<Resources>;

/** A new set of the starting resources (AC-ECO-001.1). */
export function startingResources(): Resources {
  return { substrate: VALUES.start.substrate, water: VALUES.start.water };
}

/** The resources that the cost needs more of than there is, substrate before water. */
export function missingFor(resources: Resources, cost: Cost): ResourceName[] {
  return RESOURCE_NAMES.filter((name) => (cost[name] ?? 0) > resources[name]);
}

/**
 * Takes the full cost and returns true, if nothing is missing. Otherwise changes
 * nothing and returns false (AC-ECO-001.2, 001.3).
 */
export function spend(resources: Resources, cost: Cost): boolean {
  if (missingFor(resources, cost).length > 0) {
    return false;
  }
  for (const name of RESOURCE_NAMES) {
    resources[name] -= cost[name] ?? 0;
  }
  return true;
}

/** Gives back the cost. There is no upper limit on storage (AC-ECO-001.4). */
export function refund(resources: Resources, cost: Cost): void {
  for (const name of RESOURCE_NAMES) {
    resources[name] += cost[name] ?? 0;
  }
}
