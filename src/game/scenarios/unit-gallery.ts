import { FACTIONS } from '../faction';
import { UNIT_TYPES } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/**
 * A development scenario that shows every unit type of both factions in rows, to
 * check how they look (AC-APP-005.2). Start it with `?scenario=unit-gallery`. It
 * isn't part of a player's path.
 */
export const UNIT_GALLERY: Scenario = {
  name: 'unit-gallery',
  map: TEST_MISSION.map,
  uncovered: true,
  units: FACTIONS.flatMap((faction, row): ScenarioUnit[] =>
    UNIT_TYPES.map((type, column) => ({
      type,
      faction,
      dx: (column - 2) * 2,
      dy: (row - 0.5) * 6,
    })),
  ),
};
