import { type Faction, FACTIONS } from '../faction';
import { UNIT_TYPES } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** Few enough that a row fits on a phone at the zoom a mission starts with. */
const COLUMNS = 4;

/**
 * Where each faction's first unit stands, in tiles from `B`, and whether its rows go up or down from
 * there. Six tiles or more apart, so that they don't all fight at once.
 */
const PLACES: Record<Faction, { left: number; first: number; step: number }> = {
  // Blue's are farther right, between the walls of rock that its later rows would stand on.
  blue: { left: -1, first: -3, step: -3 },
  red: { left: -COLUMNS - 2, first: 15, step: 3 },
  green: { left: -COLUMNS, first: -15, step: -3 },
};

/**
 * A development scenario that shows every unit type of every faction in rows, to
 * check how they look (AC-APP-005.2). Start it from the list of `?test`. It
 * isn't part of a player's path.
 */
export const UNIT_GALLERY: Scenario = {
  name: 'unit-gallery',
  map: TEST_MISSION.map,
  uncovered: true,
  units: FACTIONS.flatMap((faction): ScenarioUnit[] =>
    UNIT_TYPES.map((type, i) => ({
      type,
      faction,
      dx: PLACES[faction].left + (i % COLUMNS) * 2,
      dy: PLACES[faction].first + PLACES[faction].step * Math.floor(i / COLUMNS),
    })),
  ),
};
