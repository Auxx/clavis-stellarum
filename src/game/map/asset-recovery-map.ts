import type { MapDefinition } from './load-map';
import type { TileRect } from './map-checks';
import type { TilePosition } from './map-data';

/** The substrate fields: the largest one at the start, and one on each of the ways on. */
export const WEST_FIELD: TileRect = { x: 6, y: 45, width: 7, height: 6 };
export const MIDDLE_FIELD: TileRect = { x: 56, y: 35, width: 6, height: 4 };
export const SOUTH_FIELD: TileRect = { x: 37, y: 71, width: 5, height: 4 };
export const EAST_FIELD: TileRect = { x: 103, y: 47, width: 5, height: 4 };
/** The ice deposits: one in reach of a camp at the mark, and one in the middle. Nobody holds them. */
export const WEST_ICE: TileRect = { x: 13, y: 33, width: 6, height: 4 };
export const MIDDLE_ICE: TileRect = { x: 63, y: 45, width: 5, height: 4 };

/** Where the first goal has the camp go, near the largest field. In tiles, as all places here. */
export const CAMP_MARK = { x: 18.5, y: 41.5 };

/** One of the three settlements, in each of which a group of workers lives (AC-WAR-006.5). */
export interface Settlement {
  /** What the script and the guard group are called after. */
  name: 'west' | 'south' | 'east';
  /** The rectangle that its houses and gardens are in. */
  houses: TileRect;
  /** The tile beside it where its workers are at the start. */
  home: TilePosition;
}
/** The nearest to the player's start comes first. */
export const SETTLEMENTS = [
  { name: 'west', houses: { x: 40, y: 9, width: 5, height: 4 }, home: { x: 42, y: 14 } },
  { name: 'south', houses: { x: 55, y: 67, width: 5, height: 4 }, home: { x: 57, y: 72 } },
  { name: 'east', houses: { x: 89, y: 9, width: 5, height: 4 }, home: { x: 91, y: 14 } },
] as const satisfies readonly Settlement[];

/** The middle of a settlement, where its mark is. */
export const middleOfSettlement = ({ houses: { x, y, width, height } }: Settlement) => ({
  x: x + width / 2,
  y: y + height / 2,
});

/** The tile in the middle of Shinsei's camp, on the way to the east edge. */
export const SHINSEI_CAMP: TilePosition = { x: 113, y: 41 };
/** The nests, one south of the player's start and one south-east of the middle. */
export const SOUTH_NEST: TilePosition = { x: 15, y: 70 };
export const EAST_NEST: TilePosition = { x: 93, y: 61 };

/**
 * The hand-made map of Asset recovery (REQ-WAR-006), 128 x 82 tiles. The characters are explained by
 * `TERRAIN` in `load-map.ts`. The hot side is to the north, far away.
 *
 * Blue starts in a clearing in the west, with the largest field and ice. A wide way leads east through a
 * clearing in the middle to Shinsei's camp, where the only way in from the edge is. The settlements lie off it,
 * out of sight: one in the north-west, one in the south and one in the north-east. Each has a way from two sides.
 */
export const ASSET_RECOVERY_MAP: MapDefinition = {
  name: 'Asset recovery',
  jungle: true,
  rows: [
    '################################################################################################################################',
    '################################################################################################################################',
    '################################################################################################################################',
    '#####################################################################################ttttttttttttttttt##########################',
    '###########################################tttt#####################################ttttttttttttttttttt#########################',
    '#####################################tttttttttttt#################################tttttttttttttttttttttt########################',
    '############################ttttttttttttttttttttt#######################t########ttttttt.....ttttttttttt########################',
    '#########################ttttttttttttttt.....tttttt#################tttttttttttttttttt..........tttttttttt######################',
    '####################ttttttttttttttttt..........tttttttttttttt#####ttttttttttttttttttt.............tttttttttt##ttt###############',
    '#################tttttttttttt...........####.....tttttttttttt###ttttttt.......tttttt.....####.......ttttttttttttttt#############',
    '################ttttttttttt.............#####.....tttttttttttt#ttttttt...................#####......tttttttttttttttt############',
    '##############tttttttttt................#####.........tttttttt#tttttt....................#####..................tttt############',
    '#############ttttttttt...................###...........ttttttt##ttttt.....................###....................tttt###########',
    '############tttttttt....................................tttttt##ttttt.............................................ttt###########',
    '##########tttttttt.......................................ttttt##ttttt.............................................tttt##########',
    '##########tttttt.........................................ttttt##ttttt..............................................ttt##########',
    '#########tttttt...............ttttt.......................ttttt#ttttt..............................................ttt##########',
    '#########tttttt.............tttttttt......................ttttttttttt.......t...tttt..............ttttttt..........ttt##########',
    '#########tttttt............tttttttttt............t.........tttttttttt.......ttttttttt...........ttttttttttt........ttt##########',
    '#########tttttt..........tttttttttttttt.........ttt.........ttttttttt.......tttttttttt.........tttttttttttt........ttt##########',
    '#########tttttt.........ttttttt#tttttttttttttttttttt........ttttttttt.......ttt###tttttt.....ttttttttttttttt.......ttt##########',
    '#########tttttt........ttttt#####tttttttttttttttttttt........tttttttt.......ttt#####tttttttttttttttttttttttt.......ttt##########',
    '#########tttttt........ttt########ttttttttttttttttttt........tttttttt.......ttt#######tttttttttttttttttttttt.......ttt##########',
    '#########tttttt........ttt##########tttttttttttttttttt........tttttt........ttt#########ttttttt########ttttt......tttt##########',
    '#########tttttt.......tttt############ttttttttt#ttttttt.......tttttt........ttt#########################tttt......tttt##########',
    '#########tttttt........ttt#######################tttttt.......tttttt........ttt#########################tttt......tttt##########',
    '#########tttttt........tttt######################tttttt.......ttttt.........ttt##########################ttt.......tttt#########',
    '#########tttttt........tttt#######################ttttt.......tttt..........ttt##########################tttt......ttttttt######',
    '#########tttttt........tttt#######################tttt........tttt..........tt##########################ttttt.......ttttttttt###',
    '########ttttttt........ttttt######################tttt........ttt..........ttt########################ttttttt.........ttttttt###',
    '#######tttttttt........ttttttt#####################ttt........ttt..........tt########################ttttt..............ttttt###',
    '#####tttttttt..........tttttttt####################ttt........tt..........ttt#######################tttt.................ttttt##',
    '####ttttttt.............tttttttt###################tttt..................ttt######tttttttttt########ttt....................tttt#',
    '###ttttttt....iiii.......tttttttt#################ttttt.................tttttttttttttttttttttttt##tttt.......................ttt',
    '###ttttt.....iiiiii.......tttttttt##############tttttttt...............ttttttttttttttttttttttttttttttt.......................ttt',
    '###tttt......iiiiii........tttttt####tttt#####tttttttt...ssss..........tttttttttttt..........tttttttt........................ttt',
    '###ttt........iiii.........tttttt##ttttttt#ttttttttt....ssssss.........tttttt..................tttttt..........................t',
    '###tt.......................ttttttttttttttttttttttt.....ssssss..................................................................',
    '##ttt........................ttttttttttttttttttt.........ssss...................................................................',
    '##ttt.........................tttttttttttttttt..................................................................................',
    '#tttt..........................ttttttttttt......................................................................................',
    '#tttt...............................t...........................................................................................',
    '#tttt....B........................................................................ttttt.........t...............................',
    '#ttt..................................................................tttttttttttttttttttt..ttttttt.............................',
    '#ttt...................................................................ttttttttttttttttttttttttttttt............................',
    '#ttt...sssss....................................................iii.....tttttttttttttttttttttttttttt...........................t',
    '#ttt..sssssss..................................................iiiii......ttttttttttt#ttttttttttttttt.........................tt',
    '##tt..sssssss................ttttt...............tttt..........iiiii.........tttttttttt#tttttttttttttt..sss..................ttt',
    '##ttt.sssssss...............tttttttt.....ttttttttttttt..........iii............ttttttttt########tttttttsssss.................tt#',
    '###tt.sssssss..............ttttttttttttttttttttttttttttttt....tttt...............tttttttt#########tttttsssss................tt##',
    '###ttttsssss..............tttttttttttttttttttttt####ttttttttttttttttt..............tttttt###########ttttsss................tt###',
    '###ttttt.................ttttttttttttttttt############ttttttttttttttttttt..........ttttttt###########ttttt................ttt###',
    '###tttttttt............tttttttttt#######################ttttttttttttttttttt.........tttttttt##########ttttttt...........ttttt###',
    '###ttttttttttttt.......tttttttt###########################ttttttttttttttttttt.......ttttttttt#########ttttttttt.......ttttttt###',
    '#####tttttttttttt......ttttt######################################tttttttttttt......ttttttttttt########ttttttttttttttttt########',
    '#########tttttttt......ttttt##########################################tttttttt......tttttttttttt########tttttttttttttttt########',
    '#############tttt......ttttt############################################tttttt.........ttttttttttt#########ttttttttttt##########',
    '#############tttt.......ttt##############################################tttt..............tttttttt##########tttttttt###########',
    '##############ttt.......ttt#############################tttttt###########tttt.................tttttt#############tt#############',
    '##############ttt.......ttttt###################tttttttttttttttt########tttt....................tttt############################',
    '##############ttt.......ttttttt################ttttttttttttttttttt######tttt....................tttt############################',
    '##############ttt........tttttt###############ttttttttttttttttttttt##ttttttt.................n...ttt############################',
    '##############ttt.........ttttt###############ttttttttttttttttttttttttttttttt....................ttt############################',
    '############tttttt........tttttttt###########tttttttttttttttttttttttttttttttt.......t............ttt############################',
    '##########tttttttt.........tttttttttttttt##ttttttttt.........tttttttttttttttt.......tttt.........ttt############################',
    '#########ttttttt...........ttttttttttttttttttttttt............ttttttttttttttt.......ttttt.......tttt############################',
    '#########tttt...............ttttttttttttttttttttt..............ttttttttttt.........tttttttt...tttttt############################',
    '########tttt....................tttttttttttttttt.......####.....t...................ttttttttttttttt#############################',
    '########ttt.........................tttttttttt.........#####........................tttttttttttttt##############################',
    '########ttt............................................#####........................ttttttttttt#################################',
    '########ttt....n........................................###.........................tttt########################################',
    '#######tttt...........................sss..........................................ttttt########################################',
    '#######ttttt.........................sssss.......................ttt............ttttttt#########################################',
    '########ttttt........................sssss.......................ttttttt.ttttttttttttt##########################################',
    '########tttttttttttttttttttttt........sss........................tttttttttttttttttttt###########################################',
    '#########ttttttttttttttttttttttttttttt........tttt..............tttttttttttttt##################################################',
    '#########tttttttttt###tttttttttttttttttttttttttttttt...........tttttttttttt#####################################################',
    '############ttttt#######ttttttttttttttttttttttttttttttt.......ttttttttt#########################################################',
    '##########################ttttttttttttttttttttttttttttttttttttttttttt###########################################################',
    '#######################################################tttttttt#################################################################',
    '################################################################################################################################',
    '################################################################################################################################',
  ],
  objects: SETTLEMENTS.map(({ houses: { x, y } }) => ({ kind: 'settlement', x, y })),
  // Where the first goal has its mark, and where the workers stand.
  clearings: [CAMP_MARK, ...SETTLEMENTS.map(({ home: { x, y } }) => ({ x: x + 0.5, y: y + 0.5 }))],
};
