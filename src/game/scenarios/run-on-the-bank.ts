import {
  DISPATCH_TOWER,
  HUB_BUILDING_PLACES,
  RUN_ON_THE_BANK_MAP,
} from '../map/run-on-the-bank-map';
import type { TilePosition } from '../map/map-data';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { canMakeInWar } from './encirclement';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

/** Blue's start, `B` on the map, which is the middle of its camp centre. */
const START = { x: 23, y: 23 };
const fromStart = ({ x, y }: TilePosition) => ({ dx: x - START.x, dy: y - START.y });

/** What stands at the start, each building with its top-left tile. */
const BUILDINGS: readonly [BuildingType, number, number][] = [
  ['campCentre', 22, 22],
  ['fuelPlant', 18, 19],
  ['fuelPlant', 18, 26],
  ['substrateRefinery', 28, 22],
  ['waterPump', 25, 15],
  ['barracks', 24, 27],
  // One at each way in.
  ['gunTurret', 32, 25],
  ['gunTurret', 23, 32],
  ['dispatchTower', DISPATCH_TOWER.x, DISPATCH_TOWER.y],
];

const UNITS: readonly [UnitType, number, number][] = [
  ['harvester', 32, 22],
  ['rifleInfantry', 31, 27],
  ['rifleInfantry', 31, 29],
  ['rifleInfantry', 21, 31],
  ['rocketInfantry', 26, 31],
  // In the gap, from where it sees the field, so that the harvester knows where to go.
  ['mainTank', 43, 24],
  ['mainTank', 25, 33],
  ['repairBot', 22, 29],
];

/**
 * Run on the bank, a mission 6 or 7 of the Hartmann-Valois campaign (REQ-WAR-003). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const RUN_ON_THE_BANK: Scenario = {
  name: 'runOnTheBank',
  map: RUN_ON_THE_BANK_MAP,
  story: 'runOnTheBank',
  resources: VALUES.runOnTheBank.start,
  units: UNITS.map(([type, x, y]): ScenarioUnit => ({
    type,
    faction: 'blue',
    ...fromStart({ x, y }),
  })),
  buildings: BUILDINGS.map(([type, x, y]): ScenarioBuilding => ({
    type,
    faction: 'blue',
    ...fromStart({ x, y }),
  })),
  hubBuildings: {
    clinic: fromStart(HUB_BUILDING_PLACES.clinic),
    workshop: fromStart(HUB_BUILDING_PLACES.workshop),
    market: fromStart(HUB_BUILDING_PLACES.market),
    bar: fromStart(HUB_BUILDING_PLACES.bar),
  },
  flares: 'announced',
  flaresHurtUnits: true,
  canMake: canMakeInWar,
  sends: { waves: VALUES.runOnTheBank.waves.map(({ units }) => units) },
};

/** The same for when it comes back as mission 7 or 8, with more and larger waves (REQ-WAR-010). */
export const RUN_ON_THE_BANK_HARDER: Scenario = {
  ...RUN_ON_THE_BANK,
  name: 'runOnTheBankHarder',
  harder: true,
  sends: { waves: VALUES.runOnTheBank.harderWaves.map(({ units }) => units) },
};
