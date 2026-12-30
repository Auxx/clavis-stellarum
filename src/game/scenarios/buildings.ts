import { orderUnload } from '../economy/harvesting';
import { type Faction, FACTIONS } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { isFactionUnit } from '../units/unit';
import {
  BUILDING_TYPES,
  type BuildingType,
  CITY_BUILDING_TYPES,
  type CityBuildingType,
  type UnitType,
  VALUES,
} from '../values';
import type { Scenario, ScenarioBuilding } from './scenario';

/** The map is 33 x 27 tiles of ground inside a wall of rock, with `B` and `R` in the gaps between groups. */
const WIDTH = 33;
const HEIGHT = 27;
/** The tile at which the column of each faction starts. Each group is 8 x 12 tiles. */
const COLUMNS: Record<Faction, number> = { blue: 1, red: 11, green: 21 };
/** The finished buildings of a faction are above its rising ones, with a row between. */
const FINISHED_ROW = 1;
const RISING_ROW = 14;
/** Blue starts in the middle of its column, right of the radar at the end of its first group. */
const START = { x: 4, y: 10 };

const MAP: MapDefinition = {
  name: 'Buildings',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      if (x === COLUMNS.red + 3 && y === START.y) return 'R';
      return '.';
    }).join(''),
  ),
};

/**
 * The survey rig, the fuel rig, the broadcast tower, the gene clinic, the head office and what stands in the central city are left
 * out, because they are no part of a camp. Only mission 2 has a survey
 * rig, the fuel rig is in the `fuelRig` scenario on its deposit, the towers have a place of their
 * own, the clinic is in the `mutations` scenario, the head office in `headOffice`, and the city is only in Run on the bank.
 */
type CampBuilding = Exclude<
  BuildingType,
  'surveyRig' | 'fuelRig' | 'broadcastTower' | 'geneClinic' | 'headOffice' | CityBuildingType
>;
const NOT_IN_A_CAMP: readonly BuildingType[] = [
  'surveyRig',
  'fuelRig',
  'broadcastTower',
  'geneClinic',
  'headOffice',
  ...CITY_BUILDING_TYPES,
];
export const CAMP_BUILDINGS = BUILDING_TYPES.filter(
  (type): type is CampBuilding => !NOT_IN_A_CAMP.includes(type),
);

/** Where the broadcast towers stand, right of all groups. */
const TOWERS: Record<Faction, TilePosition> = {
  blue: { x: 30, y: 1 },
  red: { x: 30, y: 5 },
  green: { x: 30, y: 9 },
};

/** Where each type stands in a group, from its top-left tile. The 2 x 2 and 3 x 3 ones leave a gap of one tile. */
const PLACES: Record<CampBuilding, { x: number; y: number }> = {
  campCentre: { x: 0, y: 0 },
  vehicleFactory: { x: 4, y: 0 },
  substrateRefinery: { x: 0, y: 4 },
  fuelPlant: { x: 4, y: 4 },
  gunTurret: { x: 7, y: 4 },
  waterPump: { x: 0, y: 7 },
  barracks: { x: 4, y: 7 },
  wall: { x: 7, y: 7 },
  radar: { x: 0, y: 10 },
  capacitorBank: { x: 4, y: 10 },
};

/** Where blue's harvester stands: at the upper right of its finished refinery. */
const HARVESTER = { x: COLUMNS.blue + 3, y: FINISHED_ROW + 3 };

/**
 * Holds blue's harvester in the middle of unloading at its finished refinery, which shows the
 * spinner of a busy building for good (REQ-BLD-005). It delivers nothing, so that the amounts
 * of the scenario stay as they are. An order of the player's ends it.
 */
function keepUnloading(state: MissionState): [] {
  const harvester = state.units.filter(isFactionUnit).find(({ type }) => type === 'harvester');
  if (!harvester) return [];
  if (state.tick === 0) {
    const refinery = state.buildings.find(
      (building) =>
        building.type === 'substrateRefinery' && building.faction === 'blue' && building.finished,
    );
    if (refinery) orderUnload(state, harvester, refinery.id);
    if (harvester.harvest) harvester.harvest.phase = 'unloading';
  }
  // Never far enough to be done. It carries nothing, so nothing arrives on the way.
  if (harvester.harvest?.phase === 'unloading') harvester.harvest.progress = 0;
  return [];
}

/**
 * A development scenario that shows every building type of a camp for every faction, finished
 * and rising, to check how they look (AC-APP-005.2). Blue is in the left column,
 * red in the middle and green in the right one; in each, the finished buildings are above the rising ones,
 * which start built to a different share each and finish within their build time, so
 * reload to see them rise again. Blue's finished barracks starts with a full queue, to
 * show the spinner of a busy building, and a harvester of blue's unloads at its finished
 * refinery all the time, to show that spinner too. A broadcast tower of each stands at the right
 * edge, only finished, because nobody can construct one. Start it from the list of `?test`.
 * It isn't part of a player's path.
 */
export const BUILDINGS: Scenario = {
  name: 'buildings',
  map: MAP,
  uncovered: true,
  units: [
    {
      type: 'harvester',
      faction: 'blue',
      dx: HARVESTER.x - START.x,
      dy: HARVESTER.y - START.y,
    },
  ],
  script: keepUnloading,
  buildings: FACTIONS.flatMap((faction): ScenarioBuilding[] => {
    const left = COLUMNS[faction];
    const tower: ScenarioBuilding = {
      type: 'broadcastTower',
      faction,
      dx: TOWERS[faction].x - START.x,
      dy: TOWERS[faction].y - START.y,
    };
    const camp = [FINISHED_ROW, RISING_ROW].flatMap((top) =>
      CAMP_BUILDINGS.map((type, i) => {
        const place = PLACES[type];
        const building: ScenarioBuilding = {
          type,
          faction,
          dx: left + place.x - START.x,
          dy: top + place.y - START.y,
        };
        // Blue's barracks has a full queue, which shows its spinner for a while (REQ-BLD-005).
        if (type === 'barracks' && faction === 'blue' && top === FINISHED_ROW) {
          return {
            ...building,
            queue: Array<UnitType>(VALUES.production.queueLimit).fill('rifleInfantry'),
          };
        }
        // From a little built to nearly done, in the order of the types.
        return top === RISING_ROW
          ? { ...building, built: (i + 1) / (CAMP_BUILDINGS.length + 1) }
          : building;
      }),
    );
    return [...camp, tower];
  }),
};
