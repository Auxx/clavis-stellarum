/** The factions in this version: Hartmann-Valois (blue) and El Mandato (red). */
export const FACTIONS = ['blue', 'red'] as const;
export type Faction = (typeof FACTIONS)[number];
