import { FACTIONS } from '../faction';
import { UNIT_TYPES } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** Few enough that a row fits on a phone at the zoom a mission starts with. */
const COLUMNS = 4;

/**
 * A development scenario that shows every unit type of both factions in rows, to
 * check how they look (AC-APP-005.2). Start it with `?scenario=unit-gallery`. It
 * isn't part of a player's path.
 */
export const UNIT_GALLERY: Scenario = {
  name: 'unit-gallery',
  map: TEST_MISSION.map,
  uncovered: true,
  units: FACTIONS.flatMap((faction, side): ScenarioUnit[] =>
    UNIT_TYPES.map((type, i) => ({
      type,
      faction,
      dx: (i % COLUMNS) * 2 - COLUMNS,
      // The rows of blue go up from the middle, and those of red down.
      dy: (side === 0 ? -3 : 3) * (1 + Math.floor(i / COLUMNS)),
    })),
  ),
};
