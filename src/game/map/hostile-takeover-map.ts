import type { MapDefinition } from './load-map';
import type { TileRect } from './map-checks';
import type { TilePosition } from './map-data';

/** The substrate fields: the largest one at the start, and three others on the way east. */
export const WEST_FIELD: TileRect = { x: 6, y: 33, width: 7, height: 6 };
export const SOUTH_FIELD: TileRect = { x: 25, y: 46, width: 5, height: 4 };
export const MIDDLE_FIELD: TileRect = { x: 47, y: 26, width: 6, height: 4 };
export const EAST_FIELD: TileRect = { x: 66, y: 34, width: 5, height: 4 };

/** Where the first goal has the camp go, near the largest field. In tiles, as all places here. */
export const CAMP_MARK = { x: 17.5, y: 30.5 };

/** One of the three ice deposits, on each of which Shinsei have a pump at the start (AC-WAR-002.3). */
export interface Deposit {
  /** What the script and the guard group are called after. */
  name: 'west' | 'middle' | 'east';
  /** All of its ice is in here. */
  ice: TileRect;
  /** The top-left tile of Shinsei's pump. */
  pump: TilePosition;
}
/** There is no other ice. The nearest to the player's start comes first. */
export const DEPOSITS = [
  { name: 'west', ice: { x: 37, y: 12, width: 6, height: 5 }, pump: { x: 39, y: 13 } },
  { name: 'middle', ice: { x: 49, y: 45, width: 6, height: 5 }, pump: { x: 51, y: 46 } },
  { name: 'east', ice: { x: 70, y: 11, width: 6, height: 5 }, pump: { x: 72, y: 12 } },
] as const satisfies readonly Deposit[];

/** The tile in the middle of Shinsei's camp, on the way to the east edge. */
export const SHINSEI_CAMP: TilePosition = { x: 88, y: 31 };
/** The nests, one south-east of the player's start and one between the middle and the east. */
export const SOUTH_NEST: TilePosition = { x: 29, y: 43 };
export const EAST_NEST: TilePosition = { x: 62, y: 35 };

/**
 * The hand-made map of Hostile takeover (REQ-WAR-002), 104 x 60 tiles. The characters are explained by
 * `TERRAIN` in `load-map.ts`. The hot side is to the north, far away.
 *
 * Blue starts in a clearing in the west, with the largest field. From there a way leads north to the
 * first deposit, one east to a clearing in the middle of the map, and one south to the second
 * deposit. The third lies in the north-east. All three have ways between them, so that each can be
 * reached from two sides. Shinsei's camp is in the east, where the only way in from the edge is.
 */
export const HOSTILE_TAKEOVER_MAP: MapDefinition = {
  name: 'Hostile takeover',
  jungle: true,
  rows: [
    '########################################################################################################',
    '########################################################################################################',
    '########################################################################################################',
    '##################################################ttttttttttttttt#######################################',
    '####################################t############tttttttttttttttttt#####################################',
    '#################################tttttt###########tttttttttttttttttt####################################',
    '###############################ttttttttt#########..............ttttt#########tt#########################',
    '##############################tttttttttttt#####..................ttttt#...#t#tttt#######################',
    '#############################tttttt....ttt#.......................tttt.....ttttttt######################',
    '#############################tttt...........................................ttttttt#####################',
    '#########################ttttttt...............................................ttttt####################',
    '#######################ttttttttt...................####ttttttt.........iiii.....tttt####################',
    '#####################tttttttttt.......iiii........###tttttttttt.......iiiiii.....tttt###################',
    '####################tttttttttt.......iiiiii......#########tttttt......iiiiii.....ttttt##################',
    '######################ttt............iiiiii......##########ttttt......iiiiii......ttt###################',
    '######################t..............iiiiii......#############tt.......iiii........#tt##################',
    '######################................iiii.......#############tt.....................###################',
    '#####################...........................############ttt.......................##################',
    '#########ttttt######...........................############ttt.........................##t##############',
    '#######ttttttt#####.........##ttt..............########tt#tt............................#ttt############',
    '#####ttttttttttt###.......###ttttt............######ttttttt..........ttttt...tt##.........tt############',
    '####ttttttttttttt##......ttt###tttt...........###ttttttttt.........ttttttttttttt#...........############',
    '###tttttt....t....#......tttttttttttttt........#ttttttttt.........tttttttttttt#tt.............##########',
    '###tttt..................ttttttttttttttt.............ttt.........ttttttttttttttt...............tt#######',
    '###ttt....................tttttttttttttt.......................ttt#tt#####ttttt.................tt######',
    '###ttt....................ttttttttttttttt....................tttt##t###ttttttt...................tttt###',
    '###tt......................tttttttttttttt.......ssss........ttt####ttttttttttt....................ttt###',
    '###t..............................tttttt.......ssssss......tttttt##ttttttttttt.....................ttttt',
    '###t...........................................ssssss.......ttttttttttttttttt...........................',
    '###t............................................ssss.............tttttt.................................',
    '###t.....B..............................................................................................',
    '###tt...................................................................................................',
    '###tt......................tttt.........................................................................',
    '###tt..sssss..............ttttttttttttttt#####..........................................................',
    '###tt.sssssss.............ttttttttttttt########t........tttt.......sss..................................',
    '###t..sssssss............tttttttt###############t......tttttttn...sssss.ttttt........................ttt',
    '###t..sssssss...........ttttt##tt###############tt......tttttt#...sssssttttttt......................t###',
    '###tt.sssssss..........ttttt####################tt......tttt####...sssttttttttt....................tt###',
    '###ttttsssss...........tttt######################tt......ttt######tttttttttttttt..................ttt###',
    '###tttttt..............tttttt####################ttt.....ttt######ttttttt###ttttt................tttt###',
    '###ttttttt..............ttttttt#################tttt.....tt#########tttt#####tttt...............ttttt###',
    '#####ttttt...............tttt#ttt##############tttt......tt########ttt#####ttt#tt..............ttttt####',
    '#######t#tt....###.........tttt##ttt##ttttttttttt.........tt############tttttttt.......tttt..ttt########',
    '##########tt#######..........nttttttttttttttttt............tt#########ttttttttt.......tttttttt##########',
    '###################............tttttttttttttt...............t######ttttttttttt.......###################',
    '####################.............ttttttttttt......iiii.......####t#tttttttt.........####################',
    '######################....sss.......tt...........iiiiii.......###ttttttt...........#####################',
    '#######################..sssss...................iiiiii...........tttt............tt####################',
    '#######################..sssss...................iiiiii..........................tt#####################',
    '#######################...sss.....................iiii.........................tttttt###################',
    '#######################......................................................ttttttt####################',
    '#######################........ttt.......tt...............................ttttttttt#####################',
    '########################.....##tttttttttttt#..............ttttttt......tttttttttt#######################',
    '#################################tttttttt####............tttttttttttttttttttttt#########################',
    '#################################ttttttt##########ttttttttttttttttttttttttttt###########################',
    '##################################tttttt##########tttttttttttttttttttttttt##############################',
    '#######################################################tttt######tttttt#################################',
    '########################################################################################################',
    '########################################################################################################',
    '########################################################################################################',
  ],
  // Where the goals have their marks.
  clearings: [CAMP_MARK, ...DEPOSITS.map(({ pump: { x, y } }) => ({ x: x + 1, y: y + 1 }))],
};
