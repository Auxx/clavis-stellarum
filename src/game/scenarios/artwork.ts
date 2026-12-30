import { harvesterLoadOf } from '../bonuses';
import { stopHarvesting } from '../economy/harvesting';
import type { Ruin } from '../buildings/ruins';
import { type Faction, FACTIONS } from '../faction';
import { tilesOfRect } from '../map/map-checks';
import {
  MAP_OBJECT_KINDS,
  MAP_PROP_KINDS,
  type MapObject,
  type MapObjectKind,
  type MapProp,
  type MapPropKind,
  objectTiles,
  type TilePosition,
  TileKind,
} from '../map/map-data';
import { createMission, type MissionState } from '../mission';
import {
  ANIMAL_TYPES,
  BUILDING_TYPES,
  type BuildingType,
  CITY_BUILDING_TYPES,
  type CityBuildingType,
  type Size,
  UNIT_TYPES,
  type UnitType,
  VALUES,
} from '../values';
import type { ScenarioBuilding, ScenarioUnit } from './scenario';

/** What the artwork page calls what it shows. A slab and a mech are there twice, and look different. */
export type ArtworkName =
  | UnitType
  | BuildingType
  | MapObjectKind
  | MapPropKind
  | 'calmSlab'
  | 'nest'
  | 'thicket'
  | 'deployedMech'
  | 'ruin';

/** The name of something on the artwork page. Positions are in tiles. */
export interface ArtworkLabel {
  name: ArtworkName;
  /** The middle of what it names. */
  x: number;
  /** Just below what it names. */
  y: number;
  /** How wide it can get before it runs into the next one. */
  width: number;
}

export interface Artwork {
  /** A mission that is only there to be drawn, and never advances. */
  state: MissionState;
  labels: readonly ArtworkLabel[];
}

/**
 * How many tiles are free for the grid from left to right, for a wide and for an upright screen. The wide
 * one has about the shape of a low phone, on which the names have the least room.
 */
const GRID_WIDTH = { wide: 82, tall: 24 } as const;
export type ArtworkLayout = keyof typeof GRID_WIDTH;

/** Free ground round the grid, in tiles. The screen says how much there is at the bottom. */
const MARGIN = 1;
/** Room for a name of two lines below each row, in tiles. */
const LABEL_ROOM = 2;

/** What is put on the map. Positions are tiles of the map. */
interface Scene {
  units: ScenarioUnit[];
  buildings: ScenarioBuilding[];
  ruins: Ruin[];
  objects: MapObject[];
  props: MapProp[];
  nests: { x: number; y: number }[];
  thicket: TilePosition[];
}

/** One place in the grid. */
interface Cell {
  name: ArtworkName;
  width: number;
  height: number;
  /** Where the middle of what it shows is, from its left edge. */
  middle: number;
  /** Puts what it shows on the map, with the top-left tile of the cell at a position. */
  place(scene: Scene, left: number, top: number): void;
}

/** Animals and small things have a cell of this size, with the middle of its height in a tile. */
const SMALL = { width: 5, height: 3 } as const;
/** What lies about has longer names than the animals, which need more room on a low screen. */
const PROP = { width: 7, height: 3 } as const;
/** How far the units of two factions are apart, in tiles: more for a long name or a long unit. */
const unitGap = (type: UnitType) => (type === 'augmentedTrooper' || type === 'chimera' ? 3 : 2);
/** Room for the widest building of each faction with the gaps, and narrow enough for seven in a wide row. */
const BUILDING_CELL_WIDTH = 11;
/** The same for a building of a single tile. */
const NARROW_CELL_WIDTH = 7;
/** Room for a head office and for its ruin. Together they are as wide as a cell of other buildings. */
const OFFICE_CELL_WIDTH = 6;
const RUIN_CELL_WIDTH = 5;
/** Room for one building and its name. Together they fit beside the animals. */
const CITY_CELL_WIDTH: Record<CityBuildingType, number> = {
  dispatchTower: 7,
  clinic: 6,
  workshop: 8,
  market: 6,
  bar: 6,
};
/** Between the buildings of two factions, in tiles. */
const BUILDING_GAP = 1;
/** Between a large object and the next cell, in tiles. */
const OBJECT_GAP = 2;
/** More for objects with a name about as wide as themselves, or wider. */
const LONG_NAME_GAPS: Partial<Record<MapObjectKind, number>> = { settlement: 4, glasshouse: 6 };

/** Whom a unit is shown for: each faction, but workers only for those that can have them (AC-UNT-018.2). */
export const shownFactions = (type: UnitType): readonly Faction[] =>
  type === 'workers' ? FACTIONS.filter((faction) => faction !== 'red') : FACTIONS;

/** The same for a building: the head office is only Shinsei's in this version (AC-BLD-011.5). */
const buildingFactions = (type: BuildingType): readonly Faction[] =>
  type === 'headOffice' ? ['green'] : FACTIONS;

function unitCell(type: UnitType, deployed = false): Cell {
  const gap = unitGap(type);
  const factions = shownFactions(type);
  // From the first unit to the last, with a tile and a half on both sides.
  const width = (factions.length - 1) * gap + 3;
  return {
    name: deployed ? 'deployedMech' : type,
    width,
    height: SMALL.height,
    middle: width / 2,
    place: ({ units }, left, top) => {
      factions.forEach((faction, i) => {
        const placed: ScenarioUnit = { type, faction, dx: left + 1 + i * gap, dy: top + 1 };
        units.push(deployed ? { ...placed, deployed: true } : placed);
      });
    },
  };
}

/** One animal, which has the same colours on every map. */
function animalCell(type: UnitType, name: ArtworkName = type): Cell {
  return {
    name,
    ...SMALL,
    middle: SMALL.width / 2,
    place: ({ units }, left, top) => {
      units.push({ type, faction: 'wildlife', dx: left + 2, dy: top + 1 });
    },
  };
}

const NEST_CELL: Cell = {
  name: 'nest',
  ...SMALL,
  middle: SMALL.width / 2,
  place: ({ nests }, left, top) => nests.push({ x: left + 2, y: top + 1 }),
};

/** A patch of thicket, large enough to look like one. */
const THICKET = { x: 0, y: 0, width: 4, height: 3 } as const;
const THICKET_CELL: Cell = {
  name: 'thicket',
  width: THICKET.width + OBJECT_GAP,
  height: THICKET.height,
  middle: (THICKET.width + OBJECT_GAP) / 2,
  place: ({ thicket }, left, top) => {
    thicket.push(...tilesOfRect({ ...THICKET, x: left + OBJECT_GAP / 2, y: top }));
  },
};

function buildingCell(type: BuildingType): Cell {
  const { width, height } = VALUES.buildings[type].size;
  const factions = buildingFactions(type);
  const all = factions.length * (width + BUILDING_GAP) - BUILDING_GAP;
  const cellWidth =
    type === 'headOffice'
      ? OFFICE_CELL_WIDTH
      : width === 1
        ? NARROW_CELL_WIDTH
        : BUILDING_CELL_WIDTH;
  const start = Math.floor((cellWidth - all) / 2);
  return {
    name: type,
    width: cellWidth,
    height,
    middle: start + all / 2,
    place: ({ buildings }, left, top) => {
      factions.forEach((faction, i) => {
        const dx = left + start + i * (width + BUILDING_GAP);
        buildings.push({ type, faction, dx, dy: top });
      });
    },
  };
}

/** What is left of a head office, beside the one that stands. */
const RUIN_CELL: Cell = {
  name: 'ruin',
  width: RUIN_CELL_WIDTH,
  height: VALUES.buildings.headOffice.size.height,
  middle: VALUES.buildings.headOffice.size.width / 2,
  place: ({ ruins }, left, top) => {
    ruins.push({ type: 'headOffice', faction: 'green', x: left, y: top });
  },
};

/** A building of the central city, which only the player has. */
function cityCell(type: CityBuildingType): Cell {
  const { width, height } = VALUES.buildings[type].size;
  const cellWidth = CITY_CELL_WIDTH[type];
  const start = Math.floor((cellWidth - width) / 2);
  return {
    name: type,
    width: cellWidth,
    height,
    middle: start + width / 2,
    place: ({ buildings }, left, top) => {
      buildings.push({ type, faction: 'blue', dx: left + start, dy: top });
    },
  };
}

function objectCell(kind: MapObjectKind): Cell {
  const gap = LONG_NAME_GAPS[kind] ?? OBJECT_GAP;
  const tiles = objectTiles({ kind, x: 0, y: 0 });
  const width = Math.max(...tiles.map(({ x }) => x)) + 1;
  const height = Math.max(...tiles.map(({ y }) => y)) + 1;
  return {
    name: kind,
    width: width + gap,
    height,
    middle: gap / 2 + width / 2,
    place: ({ objects }, left, top) => objects.push({ kind, x: left + gap / 2, y: top }),
  };
}

function propCell(kind: MapPropKind): Cell {
  return {
    name: kind,
    ...PROP,
    middle: PROP.width / 2,
    place: ({ props }, left, top) =>
      props.push({ kind, x: left + PROP.width / 2, y: top + PROP.height / 2, angle: 0 }),
  };
}

const isOfCity = (type: BuildingType) => CITY_BUILDING_TYPES.some((one) => one === type);

/** From top to bottom. Each group starts a new row. Made from all types, so that none is forgotten. */
const GROUPS: readonly (readonly Cell[])[] = [
  UNIT_TYPES.flatMap((type) =>
    type === 'mech' ? [unitCell(type), unitCell(type, true)] : [unitCell(type)],
  ),
  [
    ...ANIMAL_TYPES.flatMap((type) =>
      type === 'slab' ? [animalCell(type, 'calmSlab'), animalCell(type)] : [animalCell(type)],
    ),
    NEST_CELL,
    // In one colour too.
    ...CITY_BUILDING_TYPES.map((type) => cityCell(type)),
  ],
  BUILDING_TYPES.filter((type) => !isOfCity(type)).flatMap((type) =>
    type === 'headOffice' ? [buildingCell(type), RUIN_CELL] : [buildingCell(type)],
  ),
  [...MAP_OBJECT_KINDS.map(objectCell), THICKET_CELL, ...MAP_PROP_KINDS.map(propCell)],
];

/** Breaks a group into rows that are no wider than the grid. */
function rowsOf(cells: readonly Cell[], gridWidth: number): Cell[][] {
  const rows: Cell[][] = [];
  let used = Infinity;
  for (const cell of cells) {
    if (used + cell.width > gridWidth) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)?.push(cell);
    used += cell.width;
  }
  return rows;
}

/**
 * Everything that the artwork page shows, in a grid on open ground (REQ-APP-009): every unit and
 * building in the colours of every faction that has it, the animals, and what lies about on the maps.
 *
 * `roomBelow` says how many tiles of ground to add below the grid, for the last names and what the
 * screen has there, on a map that has the given size without them.
 */
export function createArtwork(layout: ArtworkLayout, roomBelow: (size: Size) => number): Artwork {
  const gridWidth = GRID_WIDTH[layout];
  const scene: Scene = {
    units: [],
    buildings: [],
    ruins: [],
    objects: [],
    props: [],
    nests: [],
    thicket: [],
  };
  const labels: ArtworkLabel[] = [];
  let top = MARGIN;
  for (const row of GROUPS.flatMap((cells) => rowsOf(cells, gridWidth))) {
    const height = Math.max(...row.map((cell) => cell.height));
    let left = MARGIN;
    for (const cell of row) {
      // On the bottom of the row, right above its name.
      cell.place(scene, left, top + height - cell.height);
      const { name, width, middle } = cell;
      // As far as the nearer side of its cell, both ways.
      const room = 2 * Math.min(middle, width - middle);
      labels.push({ name, x: left + middle, y: top + height, width: room });
      left += width;
    }
    top += height + LABEL_ROOM;
  }

  const width = gridWidth + 2 * MARGIN;
  const height = top - LABEL_ROOM;
  const rows = Array.from({ length: height + roomBelow({ width, height }) }, () =>
    Array.from({ length: width }, () => '.'),
  );
  const mark = (x: number, y: number, char: string) => {
    const row = rows[y];
    if (row) row[x] = char;
  };
  for (const object of scene.objects) {
    for (const { x, y, kind } of objectTiles(object)) {
      mark(x, y, kind === TileKind.Rock ? '#' : 'h');
    }
  }
  for (const { x, y } of scene.nests) mark(x, y, 'n');
  for (const { x, y } of scene.thicket) mark(x, y, 't');
  // Units and buildings are measured from here, so that their places are tiles of the map.
  mark(0, 0, 'B');

  const { units, buildings, objects, props } = scene;
  const state = createMission({
    scenario: {
      name: 'artwork',
      map: {
        name: 'Artwork',
        rows: rows.map((row) => row.join('')),
        objects,
        props,
        openEdge: true,
      },
      uncovered: true,
      units,
      buildings,
    },
    seed: 1,
  });
  state.ruins.push(...scene.ruins);
  standUp(state);
  fillHarvesters(state);
  return { state, labels };
}

/** Has the second slab stand, as one does that was provoked long ago. */
function standUp(state: MissionState): void {
  const grazing = state.units.filter(({ type }) => type === 'slab')[1]?.grazing;
  if (!grazing) return;
  grazing.mood = 'provoked';
  grazing.changedTick = null;
}

/** Gives the harvesters a full load, so that their beds aren't empty. */
function fillHarvesters(state: MissionState): void {
  for (const unit of state.units) {
    stopHarvesting(unit);
    if (unit.harvest) unit.harvest.load = harvesterLoadOf(state, unit.faction);
  }
}
