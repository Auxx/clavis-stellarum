import type { Faction } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import type { Scenario } from './scenario';

/** A camp in the west, and a settlement of Shinsei's in the east. */
const MAP: MapDefinition = {
  name: 'Workers',
  jungle: true,
  rows: [
    'tttttttttttttttttttttttttttttttt',
    'ttt.....tttttttt.........ttttttt',
    'tt.........ttt..............tttt',
    'tt............................tt',
    't....................####.....tt',
    't....................#####.....t',
    't...B................#####.....t',
    't.....................###......t',
    't..............................t',
    'tt.............................t',
    'tt............................tt',
    'ttt..........tt..............ttt',
    'tttt........tttt...........ttttt',
    'ttttttttttttttttttttttttttt.R.tt',
    'tttttttttttttttttttttttttttttttt',
  ],
  objects: [{ kind: 'settlement', x: 21, y: 4 }],
};

/** Where each unit stands, in tiles from `B`. */
const UNITS: readonly [UnitType, Faction, number, number][] = [
  // A group that joins the player, and goes to the camp centre.
  ['workers', 'green', 4, 3.5],
  ['rifleInfantry', 'blue', 4, 5],
  // One that the player has left alone, and that goes back.
  ['workers', 'blue', 4, -3],

  ['scoutVehicle', 'blue', -1, 4],
  ['mainTank', 'blue', 1, 4.5],
  ['repairBot', 'blue', 7, 4],

  // The settlement, with guards.
  ['workers', 'green', 16, 3],
  ['workers', 'green', 19, 4],
  ['augmentedTrooper', 'green', 18, 5],
];

/** Beside the settlement, where the group in the west comes from. */
const HOME = { x: 20.5, y: 9.5 };

/**
 * A development scenario to try who has workers (REQ-UNT-018), beside a settlement (AC-WAR-006.4). One group
 * joins the player and one goes back to Shinsei without the player doing anything. Two more are guarded.
 * Start it from the list of `?test`. It isn't part of a player's path.
 */
export const WORKERS: Scenario = {
  name: 'workers',
  map: MAP,
  uncovered: true,
  workersGoBack: true,
  script: (state) => {
    if (state.tick === 0) {
      for (const { faction, workers } of state.units) {
        if (faction === 'blue' && workers) workers.home = { ...HOME };
      }
    }
    return [];
  },
  units: UNITS.map(([type, faction, dx, dy]) => ({ type, faction, dx, dy })),
  buildings: [{ type: 'campCentre', faction: 'blue', dx: -1, dy: -1 }],
};
