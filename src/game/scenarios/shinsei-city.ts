import type { MapDefinition } from '../map/load-map';
import type { MapObject, TilePosition } from '../map/map-data';
import { CITY_SIZE, setShinseiCity } from '../map/shinsei-city';
import { cityGoals, lostBeforeFall } from '../story/city-falls';
import { SCRIPTS } from '../story/script';
import type { BuildingType, UnitType } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

/** As large as a map of mission 9 may be, and the first that is taller than wide (D-60.12). */
const SIZE = { width: 88, height: 128 } as const;
/** The top-left tile of the city, in the north. */
const CITY: TilePosition = { x: 24, y: 6 };
const START: TilePosition = { x: 44, y: 116 };
const FIELD = { x: 30, y: 112, width: 7, height: 6 } as const;
const ICE = { x: 53, y: 113, width: 5, height: 4 } as const;
const OVERHANG: MapObject = { kind: 'overhang', x: 56, y: 60 };
const OVERHANG_ROWS = ['####.', '####h', '.hhhh'];

const isIn = (
  { x, y, width, height }: TilePosition & { width: number; height: number },
  tile: TilePosition,
) => tile.x >= x && tile.y >= y && tile.x < x + width && tile.y < y + height;

/** How far the thicket at the sides reaches in, in tiles, so that the way north bends. */
const sideAt = (y: number) => 10 + Math.round(6 * Math.sin(y / 9) + 3 * Math.sin(y / 3.7));
/** Clumps of thicket on the way, by their middle and radius. */
const CLUMPS = [
  [36, 92, 5],
  [58, 84, 4],
  [44, 70, 6],
  [30, 56, 4],
  [62, 47, 3],
] as const;

/** Jungle with a wide way through it from the start to the city, whose ways in are on its south side. */
function tileAt(x: number, y: number): string {
  if (x === 0 || y === 0 || x === SIZE.width - 1 || y === SIZE.height - 1) return '#';
  if (x === START.x && y === START.y) return 'B';
  // Only there because every map has a place for red.
  if (x === START.x && y === CITY.y + CITY_SIZE.height + 3) return 'R';
  if (isIn(FIELD, { x, y })) return 's';
  if (isIn(ICE, { x, y })) return 'i';
  if (y < CITY.y + CITY_SIZE.height || y > SIZE.height - 6) return 't';
  const shape = OVERHANG_ROWS[y - OVERHANG.y]?.[x - OVERHANG.x];
  if (shape) return shape;
  const isSide = x < sideAt(y) || x >= SIZE.width - sideAt(y + 20);
  if (isSide) return 't';
  return CLUMPS.some(([cx, cy, radius]) => Math.hypot(x - cx, (y - cy) * 1.4) < radius) ? 't' : '.';
}

const placed = setShinseiCity(
  Array.from({ length: SIZE.height }, (_, y) =>
    Array.from({ length: SIZE.width }, (_, x) => tileAt(x, y)).join(''),
  ),
  CITY,
  { closed: 'north', by: 't' },
);
const { places } = placed;

const MAP: MapDefinition = {
  name: "Shinsei's city",
  jungle: true,
  rows: placed.rows,
  objects: [...placed.objects, OVERHANG],
};

const fromStart = ({ x, y }: TilePosition) => ({ dx: x - START.x, dy: y - START.y });
const shinsei = (type: BuildingType, place: TilePosition): ScenarioBuilding => ({
  type,
  faction: 'green',
  ...fromStart(place),
});

/** The player's units at the start, in tiles from `B`. */
const OWN: readonly [UnitType, number, number][] = [
  ['mobileCamp', 0, 3],
  ['scoutVehicle', 0, -5],
  ['repairBot', 2, -5],
];
/** Those that wait before the city, in rows of five. Together with their targets, enough for a siege. */
const FORCE: readonly UnitType[] = [
  ...Array<UnitType>(8).fill('mainTank'),
  ...Array<UnitType>(4).fill('rocketInfantry'),
  ...Array<UnitType>(4).fill('rifleInfantry'),
  ...Array<UnitType>(4).fill('artillery'),
];
const WAITING: TilePosition = { x: 42, y: 53 };

/** Shinsei's guards on the square and at the ways in, by tile of the city. */
const GUARDS: readonly [UnitType, number, number][] = [
  ['augmentedTrooper', 17, 20],
  ['augmentedTrooper', 22, 20],
  ['tamedBeast', 14, 20],
  ['tamedBeast', 25, 20],
  ['mainTank', 19, 11],
  ['augmentedTrooper', 11, 28],
  ['augmentedTrooper', 28, 28],
];

SCRIPTS['shinseiCity'] = {
  goals: cityGoals('green'),
  lost: lostBeforeFall('green'),
  triggers: [],
};

/**
 * A development scenario to see Shinsei's city (REQ-WAR-011) with all its buildings, at the far end of a map
 * that is taller than wide. The player starts at the other end, with a radar for the minimap, and has a
 * force that waits before the city. Start it from the list of `?test`. It isn't part of a player's path.
 */
export const SHINSEI_CITY: Scenario = {
  name: 'shinseiCity',
  map: MAP,
  uncovered: true,
  flares: 'announced',
  story: 'shinseiCity',
  goalTexts: {
    headOfficeDestroyed: 'Destroy the head office',
    ruinsSearched: 'Search the ruins of the head office',
  },
  resources: { substrate: 3000, water: 500 },
  guardGroups: [
    {
      name: 'city',
      faction: 'green',
      ...fromStart({ x: CITY.x + 20, y: CITY.y + 20 }),
      alertRange: 9,
      chaseLimit: 26,
    },
  ],
  units: [
    ...OWN.map(([type, dx, dy]): ScenarioUnit => ({ type, faction: 'blue', dx, dy })),
    ...FORCE.map((type, i): ScenarioUnit => ({
      type,
      faction: 'blue',
      ...fromStart({ x: WAITING.x + (i % 5), y: WAITING.y + Math.floor(i / 5) }),
      angle: -Math.PI / 2,
    })),
    ...GUARDS.map(([type, x, y]): ScenarioUnit => ({
      type,
      faction: 'green',
      ...fromStart({ x: CITY.x + x, y: CITY.y + y }),
      angle: Math.PI / 2,
      guard: 'city',
    })),
  ],
  buildings: [
    { type: 'campCentre', faction: 'blue', dx: -4, dy: -1 },
    { type: 'fuelPlant', faction: 'blue', dx: -7, dy: -7 },
    { type: 'fuelPlant', faction: 'blue', dx: -4, dy: -7 },
    { type: 'radar', faction: 'blue', dx: 4, dy: -2 },
    { type: 'barracks', faction: 'blue', dx: 4, dy: 2 },
    shinsei('headOffice', places.headOffice),
    ...places.fuelPlants.map((place) => shinsei('fuelPlant', place)),
    shinsei('barracks', places.barracks),
    shinsei('vehicleFactory', places.vehicleFactory),
    shinsei('geneClinic', places.geneClinic),
    shinsei('radar', places.radar),
    ...places.officeTurrets.map((place) => shinsei('gunTurret', place)),
    ...places.ways.flatMap(({ turrets }) => turrets.map((place) => shinsei('gunTurret', place))),
  ],
};
