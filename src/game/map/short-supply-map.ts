import type { MapDefinition } from './load-map';
import type { TileRect } from './map-checks';
import type { TilePosition } from './map-data';

/** The player's substrate fields: the one at the start, and one in the middle, on the way to all else. */
export const WEST_FIELD: TileRect = { x: 5, y: 60, width: 8, height: 6 };
export const MIDDLE_FIELD: TileRect = { x: 56, y: 44, width: 6, height: 4 };
/** The ice deposits: one in reach of a camp at the mark, and one in the middle. Nobody holds them. */
export const WEST_ICE: TileRect = { x: 15, y: 45, width: 6, height: 4 };
export const MIDDLE_ICE: TileRect = { x: 62, y: 37, width: 5, height: 4 };

/** Where the first goal has the camp go, near the field and ice. In tiles, as all places here. */
export const CAMP_MARK = { x: 18.5, y: 54.5 };

/** One of the three fields that Shinsei harvest (AC-WAR-008.2). */
export interface HarvestedField {
  /** What the script and the guard group are called after. */
  name: 'first' | 'second' | 'third';
  field: TileRect;
  /** The top-left tile of the refinery, with a way between it and the field. */
  refinery: TilePosition;
  /** The tiles between the two where its harvesters are at the start. */
  harvesters: readonly [TilePosition, TilePosition];
}
/** The nearest to the player's start comes first. */
export const HARVESTED_FIELDS = [
  {
    name: 'first',
    field: { x: 30, y: 16, width: 8, height: 7 },
    refinery: { x: 48, y: 18 },
    harvesters: [
      { x: 40, y: 18 },
      { x: 40, y: 21 },
    ],
  },
  {
    name: 'second',
    field: { x: 50, y: 61, width: 8, height: 7 },
    refinery: { x: 68, y: 63 },
    harvesters: [
      { x: 60, y: 63 },
      { x: 60, y: 66 },
    ],
  },
  {
    name: 'third',
    field: { x: 76, y: 13, width: 8, height: 7 },
    refinery: { x: 94, y: 15 },
    harvesters: [
      { x: 86, y: 15 },
      { x: 86, y: 18 },
    ],
  },
] as const satisfies readonly HarvestedField[];

/** The tile in the middle of Shinsei's camp. */
export const SHINSEI_CAMP: TilePosition = { x: 108, y: 46 };
/** Where the last harvesters flee to, in the open among the buildings of the camp (AC-WAR-008.5). */
export const REFUGE: TilePosition = { x: 107, y: 47 };
/** The nests, one south of the player's camp and one in the south-east. */
export const SOUTH_NEST: TilePosition = { x: 33, y: 72 };
export const EAST_NEST: TilePosition = { x: 83, y: 55 };

/**
 * The hand-made map of Short supply (REQ-WAR-008), 126 x 82 tiles. The characters are explained by
 * `TERRAIN` in `load-map.ts`. The hot side is to the north, far away.
 *
 * Blue starts in a clearing in the west, with a field and ice. The three fields of Shinsei lie in the
 * north-west, in the south and in the north-east, each in a clearing with its refinery to the east of it. Ways lead
 * from each to the others through a clearing in the middle, and round the edges of the map. Shinsei's camp is in the east.
 */
export const SHORT_SUPPLY_MAP: MapDefinition = {
  name: 'Short supply',
  jungle: true,
  rows: [
    '##############################################################################################################################',
    '##############################################################################################################################',
    '##############################################################################################################################',
    '######################################################################################ttt##ttttttt############################',
    '#################################################################ttttt########ttttttttttttttttttttttt#########################',
    '##############################################################tttttttttt###ttttttttttttttttttttttttttttttt####################',
    '#######################################tt##ttttttttt#########ttttttttttttttttttttttttttttttttttttttttttttttt##################',
    '#############################ttttttttttttttttttttttttt######ttttttttttttttttttttttttttttttttttttttttttttttttt#################',
    '##########################ttttttttttttttttttttttttttttttt##ttttttttttttttttttttttttttttttttttttttttttttttttttt################',
    '########################tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt....tttttttttttttttttttt##############',
    '######################ttttttttttttttttttttttttttttttttttttttttttt...tttttttttt...................ttttttttttttttttt############',
    '######################tttttttttttttt...........ttttttttttttttttt......tttttt.......................tttttttttttttttt###########',
    '#####################ttttttttttttt..............tttttt..ttttttt.........................................ttttttttttt###########',
    '##################tttttttttttttt...........................ttt...............ssssss.......................tttttttttt##########',
    '##################tttttttttttt..............................................ssssssss.......................tttttttttt#########',
    '#################tttttttttttt...............................................ssssssss.......................ttttttttttt########',
    '#################ttttttttttt...ssssss.......................................ssssssss.......................tttttttttt#########',
    '#################ttttttttt....ssssssss......................................ssssssss......................ttttttttttt#########',
    '################ttttttttt.....ssssssss............................ttt.......ssssssss.....................tttttttttttt#########',
    '################tttttttt......ssssssss...........................ttttt.......ssssss.....................ttttttttttttt#########',
    '################tttttttt......ssssssss..........................ttttttt................................tttttttttttttt#########',
    '#################ttttttt......ssssssss.........................ttttttttt...............................tttttttttttttt#########',
    '#################tttttttt......ssssss.........................ttttttttttt..............................ttttttttttttt##########',
    '#################ttttttttt...................................ttttttttttttttt...........................tttttttttttt###########',
    '##################ttttttttt.................................tttttttt#tttttttt...........................tttttttt##############',
    '##################tttttttttttt.............................tttttttt####ttttttt...........................ttttttttt############',
    '###################tttttttttttt...........................ttttttttt#####tttttt............................ttttttttt###########',
    '####################ttttttttttt..........................tttttttttt#####ttttt.........tttt.................ttttttttt##########',
    '#####################tttttttttt..........................tttttttttt####tttttt........ttttttttttt............tttttttt##########',
    '#######################ttttttt.......tttt................ttttttttt#ttttttttt.........tttttttttttt............ttttttt##########',
    '#######################tttttt.......ttttttttt.............tttttttttttttttttt........ttttttttttttttt..........ttttttt##########',
    '#######################tttttt.......tttttttttttt...........tttttttttttttttt.........tttttt####tttttt.........ttttttttt########',
    '######################tttttt.........tttttttttttt...........tttttttttttttt..........ttttt######tttttttt.......tttttttttt######',
    '####################ttttttt...........tttttttttttt...........tttttttttttt...........tttt#########ttttttt......tttttttttttt####',
    '##################ttttttttt.............ttttttttttt...........tttttttttt...........ttttt########tttttttt.......tttttttttttt###',
    '###############ttttttttttt...................ttttttt.............ttttt............ttttt########tttttttt.........ttttttttttt###',
    '##############tttttttttt..........................tt...............tt............ttttttttt####tttttt.............ttttttttttt##',
    '#############tttttttttt........................................iii..............ttttttttttttttttttt................tttttttttt#',
    '#############tttttttt.........................................iiiii............tttttttttttttttttttt..................ttttttttt',
    '######tttttttttttttt..........................................iiiii...........tttttttttttttttttttt.....................ttttttt',
    '#####tttttttttttttt............................................iii............tttttttttttttttttttt.......................ttttt',
    '####tttttttttttttt...............tttt..........................................ttttttttttttttttttt........................tttt',
    '###ttttttttttttttt.......tttttttttttttttttttttt...................................ttttt.....ttttt.........................tttt',
    '##ttttttttttttttt......ttttttttttttttttttttttttt..........................................................................tttt',
    '#tttttttttttt..........ttttttttttttttttttttttttttttt.....ssss..............................................................ttt',
    '#tttttttttt.....iiii...tttttttttttttttttttttttttttttt...ssssss.............................................................ttt',
    'ttttttttt......iiiiii....ttttttttttttttttttttttttttttt..ssssss............................................................tttt',
    'ttttttt........iiiiii.....ttttttttttttttttttttttttttttt..ssss.....ttttttt................................................ttttt',
    'tttttt..........iiii.......ttttttttttttttttttttttttttttt.........ttttttttt..............................................tttttt',
    'ttttt......................tttttttttttttttttttttttttttttttt......tttttttttt.............................................tttttt',
    'ttttt.......................tttttttttttttttttttttttttttttttt.....tttttttttt............................................ttttttt',
    'tttt.........................ttttttttttttttttttttttttttttttt......tttttttttt...........ttttttttt.......................ttttttt',
    'tttt..........................ttttt....ttttttttttttttttttttt......ttttttttttt.........ttttttttttt.....................tttttttt',
    'ttt........................................ttttttttttttttttt......tttttttttttt........ttttttttttt.....................tttttttt',
    'ttt..........................................ttttttttttttttt......ttttttttttttt.......tttt#tttttt....................ttttttttt',
    'ttt............................................ttttttttttttt......tttttttttttttt...n.tttt#tttttt.....................tttttttt#',
    'ttt.....B........................................ttttttttttt.......ttttttttttttttt..ttttttttttt.....................tttttttt##',
    'ttt................................................tttttttt.............tttttttttttttttttttttt....................tttttttttt##',
    'ttt.......................................................................ttttttttttttttttt...........tttttttttttttttttttt####',
    'ttt........................................................................ttttttttttttttt...........tttttttttttttttttttt#####',
    'tttt..ssssss.................tt..............................................tttttttttttt...........ttttttttttttttttttt#######',
    'tttt.ssssssss...............tttt...................ssssss.....................tttttttt.............tttttttttttt###############',
    'tttt.ssssssss..............ttttt..................ssssssss........................................tttttttttt##################',
    'tttt.ssssssss..............ttttt......tttt........ssssssss.......................................tttttttt#####################',
    'tttt.ssssssss.............tttttt......ttttt.......ssssssss.......................................ttttttt######################',
    'tttt..ssssss..............tttttt......tttttt......ssssssss......................................ttttttt#######################',
    'ttttt.....................tttttt......tttttttt....ssssssss.....................................ttttttt########################',
    'tttttttttt...............ttttttt.....tttttttttt....ssssss.....................................tttttt##########################',
    'tttttttttttt............ttttttt.....tttttttttttt............................................tttttt############################',
    'ttttttttttttttttt......ttttttt......ttttttttttttt.......................................tttttttt##############################',
    '#ttttttttttttttttttttttttttttt......tttt##tttttttt.................................tttttttttttt###############################',
    '##tttttttttttttttttttttttttttt......tttt###tttttttt...............................tttttttttttt################################',
    '####ttttttttttttttttttttttttttt..n.ttttt####tttttttt..........................tttttttttttttt##################################',
    '#######tttttttttttttttttttttttt....tttttt###tttttttttt...............tttttttttttttttttttt#####################################',
    '#########ttttttttttttttt#ttttttt..ttttttt###tttttttttttttttttttttttttttttttttttttttttttt######################################',
    '############tttttt########ttttttttttttttt###tttttttttttttttttttttttttttttttttttttttttt########################################',
    '##############tt###########ttttttttttttttt##tttttttttttttttttttttttttttttttttt################################################',
    '############################tttttttttttttt##tttttttttt##ttttttt#ttttttttttt###################################################',
    '#############################tttttttttttt#####ttttt##############ttttttttt####################################################',
    '##############################ttttttttttt##########################tttttt#####################################################',
    '###############################tttttttt##############################ttt######################################################',
    '###############################tttttttt#######################################################################################',
  ],
  clearings: [CAMP_MARK],
};
