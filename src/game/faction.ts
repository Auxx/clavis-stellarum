/** The factions: Hartmann-Valois (blue), El Mandato (red) and Shinsei Biotech (green). */
export const FACTIONS = ['blue', 'red', 'green'] as const;
export type Faction = (typeof FACTIONS)[number];

/**
 * Everyone who has units: the factions, and the wildlife, which is an enemy of them all
 * (REQ-WLD-001). What needs a camp, such as resources, fuel and buildings, only a faction has.
 */
export const SIDES = [...FACTIONS, 'wildlife'] as const;
export type Side = (typeof SIDES)[number];

/** Whether a side is a faction, and not the wildlife. */
export function isFaction(side: Side): side is Faction {
  return side !== 'wildlife';
}
