import type { MapDefinition } from './load-map';
import type { TileRect } from './map-checks';
import type { TilePosition } from './map-data';
import { setShinseiCity } from './shinsei-city';

/** Where the first goal has the camp go, near the field and the ice at the start. In tiles, as all places here. */
export const CAMP_MARK = { x: 23.5, y: 110.5 };
/** The field and the ice of the start. */
export const START_FIELD: TileRect = { x: 10, y: 112, width: 7, height: 6 };
export const START_ICE: TileRect = { x: 30, y: 106, width: 5, height: 4 };

/** The nests, one on the way past the first garden and one on that past the second. */
export const EAST_NEST: TilePosition = { x: 79, y: 86 };
export const WEST_NEST: TilePosition = { x: 5, y: 66 };

/** One of the gardens on the way to the city (AC-WAR-013.3). */
export interface GardenPlace {
  /** What the script and the guard group are called after. */
  name: 'first' | 'second' | 'third';
  /** The tile in its middle, which a camp centre has to be near (AC-WAR-013.4). */
  middle: TilePosition;
  field: TileRect;
  ice: TileRect;
}
/** From the player's start to the city. */
export const GARDEN_PLACES = [
  {
    name: 'first',
    middle: { x: 61, y: 98 },
    field: { x: 66, y: 99, width: 7, height: 5 },
    ice: { x: 50, y: 95, width: 5, height: 4 },
  },
  {
    name: 'second',
    middle: { x: 23, y: 80 },
    field: { x: 11, y: 77, width: 7, height: 5 },
    ice: { x: 28, y: 83, width: 5, height: 4 },
  },
  {
    name: 'third',
    middle: { x: 63, y: 61 },
    field: { x: 68, y: 60, width: 7, height: 5 },
    ice: { x: 52, y: 58, width: 5, height: 4 },
  },
] as const satisfies readonly GardenPlace[];

/** The top-left tile of the city. */
export const CITY_CORNER: TilePosition = { x: 22, y: 3 };

/** The map without the city, whose place is left as rock and thicket. */
const ROWS: readonly string[] = [
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '####################################################################################',
  '###############################tttttt###############ttt#############################',
  '##############################ttttttttt#######ttttttttttt###########################',
  '#############################tttttttttttt####ttttttttttttt##########################',
  '#############################ttttttttttttttttttttttttttttt##########################',
  '#############################tttttttttttttttttttttttttttttttttt#####################',
  '#############################tttttttttttttttttttttttttttttttttttttttt###############',
  '############################tttttttttttttttttttttttttttttttttttttttttttt############',
  '###########################ttttttttttttttttttttttttttttttttttttttttttttttttttt######',
  '################ttttttttt#ttttttttttttttttttttttttttttttttttttttttttttttttttttt#####',
  '#############ttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt####',
  '############ttttttttttttttttttttt..tttttttttttttt..tttttttttttttttttttttttttttttt###',
  '###ttttttttttttttttttttttttttttt.....ttttttttttt.....tttttttttttttttttttttttttttt###',
  '###ttttttttttttttttttttttttttttt......ttttttttt.......ttttttttttttttttttttttttttt###',
  '###ttttttttttttttttttttttttttttt......ttttttttt.......ttttttttttttttttttttttttttt###',
  '###ttttttttttttttttttttttttttttt......................ttttttttttt..tttttttttttttt###',
  '###ttttttttttttttttttttttttttttt.....................tttttttttt.....ttttttttttttt###',
  '###tttttttttttttttttttttttttttt......................tttt...........ttttttttttttt###',
  '###ttttttttttttttttttttt.............................................tttttttttttt###',
  '###ttttttttttttttttttt.................................................ttttttttttt##',
  '###tttttttttttttttttt....................................................ttttttttt##',
  '###ttttttttttttttttt......................................................tttttttt##',
  '###tttttttttttttttt.............................................tt............tttt##',
  '###ttttttttttttttt.........................................tttttttt...........tttt##',
  '###tttttttttttt............................................tttttttttt..........ttt##',
  '###ttttttttttt.............tttt............................ttttttttttt.........ttt##',
  '###tttttttttt...........ttttttttt...........................ttttttttttt.......tttt##',
  '###ttttttt............tttttttttttttt...ttttttttt............ttttttttttt.......tttt##',
  '###ttttttt...........tttttttttttttttttttttttttttttt..........ttttttttt.......ttttt##',
  '###ttttttt..........tttttttttttttttttttttttttttttttt..........ttttttt........ttttt##',
  '###ttttttt........tttttttttttttttttttttttttttttttttt............ttttt......ttttttt##',
  '###ttttttt.....tttttttttttttttttttttttttttttttttttttt......................ttttttt##',
  '###tttttt......tttttttttttttttttttttttttttttttttttttt.....................tttttttt##',
  '###tttttt......ttttttttttttttttttttttttttttttttttttt......................tttttttt##',
  '##tttttt.......ttttttttttttttttttttttttttttttttttttt........................tttttt##',
  '##tttttt.......tttttttttttttttttttttttttttttttttttt.........................tttttt##',
  '##tttttt.......tttttttttttttttttttttttttttttttttttt..........................tttt###',
  '##ttttt.......tttttttttttttt##ttttttttttttttttttttt..iii.....................tttt###',
  '##ttttt.......ttttttttttttttttttttttttttttttttttttt.iiiii.....................ttt###',
  '##ttttt......ttttttttttttttttttttttttttttttttttttt..iiiii............sssss....ttt###',
  '##ttttt......tttttttttttttttttttttttttttttttttttt....iii............sssssss...ttt###',
  '##ttttt......ttttttttttttttttttttttttttttttttttt....................sssssss...ttt###',
  '##tttt........ttttttttttttttttttttttttttttttttt.....................sssssss...ttt###',
  '##ttt.........tttttttttttttttttttttttttttt..t........................sssss...tttt###',
  '##tt...........tttttttttttttttttttttttttt....................................tttt###',
  '##tt.n.........ttttttttttttttttttttttt......................................ttttt###',
  '##tt...tt.......tttttttttttttttttttt.....................................tttttttt###',
  '###tttttt........tttttttttttttttttt.................ttt..................tttttttt###',
  '###tttttttt.......ttttttttttttttt................ttttttt.................ttttttttt##',
  '###ttttttttt.............ttttttt.............ttttttttttttt..................tttttt##',
  '###ttttttttt..............................tttttttttttttttttt.................ttttt##',
  '###ttttttttt.............................tttttttttttttttttttt...ttt..........ttttt##',
  '###tttttttttt............................tttttttttttttttttttttttttttt........ttttt##',
  '###ttttttttt.............................tttttttttttttttttttttttttttt........tttt###',
  '###tttttttt............................tttttttttttttttttttttttttttttt.........ttt###',
  '###ttttttt...........................ttttttttttttttttttttttttttttttttt........ttt###',
  '###ttttttt..sssss.....................ttttttttttttttttttttttttttttttttt.......ttt###',
  '###ttttttt.sssssss....................tttttttttttttt#tttttttttttttttttt.......ttt###',
  '###ttttttt.sssssss....................ttttttttttttttt##tttt####tttttttt........tt###',
  '###ttttttt.sssssss....................tttttttttttttttttttttt###ttttttttt.......tt###',
  '###tttttt...sssss......................tttttttttttttttttttttttttttttttttt.......t###',
  '##ttttttt..............................ttttttttttttttttttttttttttttttttttt......tt##',
  '##ttttttt....................iii.........ttt..ttttttttttttttttttttttttttt.......tt##',
  '##tttttttt..................iiiii..............ttttttttttttttttttttttttt.........t##',
  '##ttttttttt.................iiiii...............tttttttttttttttttttttt............##',
  '##tttttttttttt...............iii...................tttttttttttttttttt..........n..##',
  '##tttttttttttt...................tttt................ttttt..ttttttttt.............##',
  '##tttttttttt....................ttttttt...............t..........tt..............t##',
  '###tttttttt..................tttttttttttt...................................tttttt##',
  '###ttttttt.......tttttttttttttttttttttttttt................................ttttttt##',
  '###tttttt.......ttttttttttttttttttttttttttttt..............................ttttttt##',
  '###tttttt.......ttttttttttttttttttttttttttttttt...........................tttttttt##',
  '##tttttt........tttttttttttttttttttttttttttttttt.........................ttttttttt##',
  '##tttttt........tttttttttttttttttttttttttttttttt.........................ttttttttt##',
  '##tttttt......tttttttttttttttttttttttttttttttt.....iii...................ttttttttt##',
  '##ttttt.......tttttttttttttttttttttttttttttt......iiiii...................tttttttt##',
  '##tttttt.......tttttttttttttttttttttttttt.........iiiii...................ttttttt###',
  '###ttttt.......tttttttttttttttttttttttt............iii.....................tttttt###',
  '###tttttt......ttttttttttttttttttttttt.............................sssss...tttttt###',
  '###tttttt......tttttttttttttttttttttt.............................sssssss..tttttt###',
  '##ttttttt.......ttttttttttttttttttt...............................sssssss.ttttttt###',
  '##tttttt........tttttttttttttttttt.............tt.................sssssss.ttttttt###',
  '##tttttt........tttttttttttttttt.............ttttt.................sssss.tttttttt###',
  '##ttttttt.......tttt.......................tttttttt......................tttttttt###',
  '##ttttttt................................ttttttttttt....................ttttttttt###',
  '##ttttttt......................iii......tttttttttttt...................tttttttttt###',
  '##tttttttt....................iiiii....tttttttttttttt................tttttttttttt###',
  '##tttttttt....................iiiii.....ttttttttttttttt..........tttttttttttttttt###',
  '##tttttttt.....................iii.....ttttttttttttttttttt......ttttttttttttttttt###',
  '###tttttttt............................tttttttttttttt...........ttttttttttttttttt###',
  '###tttttttt............................tttttt..tttt............tttttttttttttttttt###',
  '###ttttttt.sssss.......................tttt....................ttttttttttttttttt####',
  '###tttttttsssssss.......B......................................tttttttttttttttt#####',
  '###tttttttsssssss..............................................tttttttttttttt#######',
  '###tttttttsssssss...........................................ttttttttttttt###########',
  '###tttttttsssssss........................................ttttttttttttttt############',
  '###ttttttttsssss........................................tttttttttttttttt############',
  '###ttttttttt....................................ttt....ttttttttttttttttt############',
  '###tttttttttt........................ttttttt..tttttttttttttttttttttttttt############',
  '###ttttttttttt......................tttttttttttttttttttttttttttttttttttt############',
  '###ttttttttttttt...................tttttttttttttttttttttttttttttttttttt#############',
  '###tttttttttttttttttttt.....ttttttttttttttttttttttttttttttttttttttttttt#############',
  '#########tttttttttttttttttttttttt###ttttttttttttttt##########ttt####################',
  '####################################################################################',
  '####################################################################################',
];

const placed = setShinseiCity(ROWS, CITY_CORNER, { closed: 'north', by: 't' });
/** Where Shinsei's buildings go in the city. */
export const CITY_PLACES = placed.places;

/**
 * The hand-made map of Through the gardens (REQ-WAR-013), 84 x 126 tiles. The characters are explained by
 * `TERRAIN` in `load-map.ts`. The dark side is to the south, and the hot side far away in the north.
 *
 * Blue starts in the south-west. The gardens lie to the left and right of the way north by turns: the first in the
 * east, the second in the west, the third in the east again. Two ways lead to each from the south, and one of them goes
 * past the garden before it, so that they can be taken in any order. The city is in the north, with both of its ways in on one open square.
 */
export const THROUGH_THE_GARDENS_MAP: MapDefinition = {
  name: 'Through the gardens',
  jungle: true,
  rows: placed.rows,
  objects: placed.objects,
  clearings: [
    CAMP_MARK,
    ...GARDEN_PLACES.map(({ middle }) => ({ x: middle.x + 0.5, y: middle.y + 0.5 })),
  ],
};
