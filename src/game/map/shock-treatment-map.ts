import type { MapDefinition } from './load-map';
import type { TileRect } from './map-checks';
import type { TilePosition } from './map-data';
import { setShinseiCity } from './shinsei-city';

/** The player's fields and ice deposits, at the start and in the middle. In tiles, as all places here. */
export const NORTH_FIELD: TileRect = { x: 30, y: 9, width: 8, height: 6 };
export const MIDDLE_FIELD: TileRect = { x: 40, y: 47, width: 8, height: 5 };
export const NORTH_ICE: TileRect = { x: 50, y: 10, width: 5, height: 4 };
export const MIDDLE_ICE: TileRect = { x: 50, y: 41, width: 4, height: 4 };

/** Where the first goal has the camp go, with the field and ice in reach. */
export const CAMP_MARK = { x: 44.5, y: 14.5 };

/** The middle of the shade near each way into the city, where the whole force can wait (AC-WAR-012.3). */
export const WAITING_PLACES = {
  west: { x: 28, y: 79 },
  east: { x: 59, y: 79 },
} as const satisfies Record<'west' | 'east', TilePosition>;

/** The top-left tile of the city. */
const CITY: TilePosition = { x: 24, y: 91 };

/** The ground north of the city, and thicket where it goes. */
const ROWS: readonly string[] = [
  '########################################################################################',
  '########################################################################################',
  '########################################################################################',
  '########################################################################################',
  '########################################################################################',
  '########################################################################################',
  '########################################################################################',
  '##########################.....................................#########################',
  '##########################......................................########################',
  '#########################......ssssss.......B....................#######################',
  '#########################.....ssssssss............iiiii..........#######################',
  '#########################.....ssssssss............iiiii..........#######################',
  '#########################.....ssssssss............iiiii..........#######################',
  '#########################.....ssssssss............iiiii.........########################',
  '#########################......ssssss...........................########################',
  '########################.......................................#########################',
  '########################.......................................#########################',
  '########################......................................##########################',
  '#######################........................................#########################',
  '######################..........................................########################',
  '######################............................................######################',
  '######################...........####.####.........#####............####################',
  '######################...........####h####h........#####h...........####################',
  '######################............hhhh.hhhh.........hhhhh............###################',
  '#####################.................................................##################',
  '###################...................................................##################',
  '#################...............#......................###.............#################',
  '################...............#######........###....#######.............###############',
  '###############...............####################.#########..............##############',
  '##############................##############################...............#############',
  '##############................##############################......#####.....############',
  '##############....#####......################################.....#####h....############',
  '##############....#####h.....################################......hhhhh....############',
  '##############.....hhhhh.....################################..............#############',
  '##############..............#################################..............#############',
  '#############..............#####################################...........#############',
  '############..............##########..##########################...........#############',
  '############.............##########.........##..################............############',
  '###########..............#########...............###############.............###########',
  '##########..............##########...................############....###.....###########',
  '##########......##......#########...####.####............#########...###......##########',
  '##########......###.....#########...####h####h....iiii...#########....#........#########',
  '##########.......##....########......hhhh.hhhh....iiii....########..............########',
  '###########.......................................iiii....########..............########',
  '############......................................iiii.......##.................########',
  '###########.....................................................................########',
  '###########.....................................................................########',
  '##########...............................ssssss.................................########',
  '##########..............................ssssssss.........................#####..########',
  '##########.#####........................ssssssss.........................#####h.########',
  '##########.#####h....####.......##......ssssssss.........#................hhhhh.########',
  '###########.hhhhh....#############.......ssssss.........###.....................########',
  '##########...........##############...................#########..##..........###########',
  '###########...........##############.................##############..........###########',
  '###########............###############...###........###############...###....###########',
  '###########.............#####################......################...###....###########',
  '############.....##.....##########################################.....#.....###########',
  '############.....###.....#########################################...........###########',
  '#############............#########################################..........############',
  '#############.............#######################################..........#############',
  '###############..........#######################################...........#############',
  '###############...........#####################################...........##############',
  '###############...........####################################............##############',
  '##############.............###################################............##############',
  '##############.............###################################.#####......##############',
  '##############.....#####...###################################.#####h......#############',
  '###############....#####h....################################...hhhhh......#############',
  '###############.....hhhhh.....###############################..............t############',
  '###############...............###tttt#######################..............tt############',
  '###############...............#ttttttt######################.............ttt############',
  '################...............ttttttt###############...###...........tttttt############',
  '##################...............tttttt############....tt............#tttttt############',
  '##################..............tt...tttttttt###ttt....ttt...........tttttt#############',
  '############tt######..................tttttttttttt.....tt............ttttt####tt########',
  '###########ttt######...................ttttttttttt....................tttt###ttt#####t##',
  '#########ttttt######....................tttttttttt....................ttt###ttt#####tt##',
  '##tt##tttttttt######....................tttttttttt.....................tt#tttt#####ttt##',
  '##tttttttttttt######..#####.#####.......tttttttttt...#####.#####........ttttt#####tttt##',
  '##ttttttttttttttttt...#####h#####h.....tttttttttttt..#####h#####h.......ttttt#####tttt##',
  '##ttttttttttttttttt....hhhhh.hhhhh.....tttttttttttt...hhhhh.hhhhh......tttttt####ttttt##',
  '##ttttttttttttttttt...................ttttttttttttt....................tttttt###tttttt##',
  '##tttttttttttttttttt..................tttttttttttt....................ttttttt#tttttttt##',
  '##tttttttttttttttttt...................tttttttttt..............ttt..tttttttttttttttttt##',
  '##ttttttttttttttttttt..tttt............tttttttttt..........ttttttttttttttttttttttttttt##',
  '##tttttttttttttttttttttttttttt.........ttttttttt..........tttttttttttttttttttttttttttt##',
  'tttttttttttttttttttttttttttttt..........tttttttt..........tttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttt...........ttttttt..........tttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttt...........tttttttt.........tttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttt.........ttttttttt.......ttttttttttttttttttttttttttttttt',
  'ttttttttttttttttttttttttttttttttt........ttttttttt......tttttttttttttttttttttttttttttttt',
  'ttttttttttttttttttttttttttttttttt........ttttttttt.....ttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
  'tttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttttt',
];

const placed = setShinseiCity(ROWS, CITY, { closed: 'south', by: 't' });

/** Where Shinsei's buildings go, and the two ways in, which are on the north side. */
export const CITY_PLACES = placed.places;

/**
 * The map of Shock treatment (REQ-WAR-012), 88 x 128 tiles, with the city that both missions against it share.
 * The characters are explained by `TERRAIN` in `load-map.ts`. The hot side is to the north.
 *
 * Blue starts in the north, with a field and ice. Two long ways lead south, one in the west and one in the
 * east, joined by a clearing half-way with another field. Each ends at one of the ways into the city, which
 * lies in thicket. There are shelters all along both, and two beside each other before each way in.
 */
export const SHOCK_TREATMENT_MAP: MapDefinition = {
  name: 'Shock treatment',
  rows: placed.rows,
  objects: [
    { kind: 'overhang', x: 33, y: 21 },
    { kind: 'overhang', x: 38, y: 21 },
    { kind: 'wreck', x: 51, y: 21 },
    { kind: 'wreck', x: 18, y: 31 },
    { kind: 'wreck', x: 66, y: 30 },
    { kind: 'wreck', x: 11, y: 49 },
    { kind: 'wreck', x: 73, y: 48 },
    { kind: 'overhang', x: 36, y: 40 },
    { kind: 'overhang', x: 41, y: 40 },
    { kind: 'wreck', x: 19, y: 65 },
    { kind: 'wreck', x: 63, y: 64 },
    { kind: 'wreck', x: 22, y: 77 },
    { kind: 'wreck', x: 28, y: 77 },
    { kind: 'wreck', x: 53, y: 77 },
    { kind: 'wreck', x: 59, y: 77 },
    ...placed.objects,
  ],
};
