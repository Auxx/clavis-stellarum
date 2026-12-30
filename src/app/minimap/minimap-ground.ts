import type { Faction } from '../../game/faction';
import { isOfCity, type MapData, objectTiles, tileIndex, TileKind } from '../../game/map/map-data';
import type { MissionState } from '../../game/mission';
import { isRevealed } from '../../game/vision';
import { showsFuel } from '../render/deposit-look';
import { GROUND_INK, MINIMAP_INK } from '../render/palette';
import type { CanvasFactory } from '../render/terrain-cache';

/** What a pixel shows, as an index into the colours. */
const UNDISCOVERED = 0;
const GROUND = 1;
const ROCK = 2;
const SUBSTRATE = 3;
const ICE = 4;
const SHELTER = 5;
const THICKET = 6;
const FUEL = 7;
const HOUSE = 8;
/** Not drawn yet. */
const NOTHING = 255;

/**
 * The ground of the minimap: a small canvas with one pixel for each tile, which is put on the
 * screen only when a tile looks different from before (AC-RAD-002.1, AC-RAD-002.2). One for each map.
 */
export class MinimapGround {
  private canvas: HTMLCanvasElement | undefined;
  private pixels: ImageData | undefined;
  /** What each pixel shows. */
  private shown = new Uint8Array(0);
  /** The tiles of the houses of a city, which are rock to everything else (AC-WAR-011.4). */
  private houses: ReadonlySet<number> = new Set();
  /** Reused, because every tile is asked for. */
  private readonly tile = { x: 0, y: 0 };

  constructor(
    private readonly canvasFactory: CanvasFactory,
    private readonly player: Faction,
  ) {}

  /** Brings the canvas up to date and returns it. With the fog hidden it shows every tile. */
  update(state: MissionState, fogHidden = false): HTMLCanvasElement {
    const { map } = state;
    const canvas = (this.canvas ??= this.canvasFactory(map.width, map.height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    if (!this.pixels) {
      this.pixels = context.createImageData(map.width, map.height);
      this.pixels.data.fill(255);
      this.shown = new Uint8Array(map.tiles.length).fill(NOTHING);
      const tiles = map.objects.filter(isOfCity).flatMap(objectTiles);
      this.houses = new Set(tiles.map(({ x, y }) => tileIndex(map, x, y)));
    }
    const { shown, tile, houses } = this;
    const { data } = this.pixels;
    const colours = map.dark ? MOSS_COLOURS : SAND_COLOURS;
    let changed = false;
    for (let index = 0; index < shown.length; index++) {
      tile.x = index % map.width;
      tile.y = (index - tile.x) / map.width;
      let look = UNDISCOVERED;
      if (fogHidden || isRevealed(state, this.player, tile)) {
        look = houses.has(index) ? HOUSE : lookOf(map, index);
      }
      if (shown[index] === look) continue;
      shown[index] = look;
      data.set(colours[look] as readonly number[], index * 4);
      changed = true;
    }
    if (changed) context.putImageData(this.pixels, 0, 0);
    return canvas;
  }
}

function lookOf(map: MapData, index: number): number {
  const { tiles, substrate } = map;
  switch (tiles[index]) {
    case TileKind.Rock:
      return ROCK;
    case TileKind.Substrate:
      return (substrate[index] as number) > 0 ? SUBSTRATE : GROUND;
    case TileKind.Ice:
      return ICE;
    case TileKind.Shelter:
      return SHELTER;
    case TileKind.Thicket:
      return THICKET;
    case TileKind.FuelDeposit:
      return showsFuel(map, index) ? FUEL : GROUND;
    default:
      return GROUND;
  }
}

/** The red, green and blue of what a pixel can show, in the order of its index. */
function coloursOf(
  ground: string,
  substrate: string,
  shelter: string,
  house: string,
): readonly number[][] {
  const { undiscovered, rock, ice, thicket, fuel } = MINIMAP_INK;
  return [undiscovered, ground, rock, substrate, ice, shelter, thicket, fuel, house].map((ink) =>
    [1, 3, 5].map((from) => parseInt(ink.slice(from, from + 2), 16)),
  );
}
const SAND_COLOURS = coloursOf(
  GROUND_INK.sand.ground,
  MINIMAP_INK.substrate,
  MINIMAP_INK.shelter,
  MINIMAP_INK.house,
);
const MOSS_COLOURS = coloursOf(
  GROUND_INK.moss.ground,
  MINIMAP_INK.substrateOnMoss,
  MINIMAP_INK.shelterOnMoss,
  MINIMAP_INK.houseOnMoss,
);
