import { type MapData, TileKind } from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import { chance } from './terrain-shapes';

/** In how many steps the fuel deposit shrinks (AC-BLD-010.5). Each redraws the ground, so not too many. */
export const DEPOSIT_STEPS = 9;

/** How much of the deposit is drawn, from 0 when it is empty to `DEPOSIT_STEPS` when it is full. */
export function depositStep({ fuelLeft }: Pick<MapData, 'fuelLeft'>): number {
  return Math.ceil(((fuelLeft ?? 0) / VALUES.fuelDeposit.fuel) * DEPOSIT_STEPS);
}

/**
 * The tiles of the deposit of each map, in the order in which they run dry last: those farthest from its edge
 * first. Kept, because the shape of a deposit never changes.
 */
const orders = new WeakMap<MapData, ReadonlyMap<number, number>>();

/** The place of each tile of the deposit in the order above, from 0, by its index. */
export function depositTiles(map: MapData): ReadonlyMap<number, number> {
  let order = orders.get(map);
  if (!order) {
    order = new Map(sortedTiles(map).map((index, place) => [index, place]));
    orders.set(map, order);
  }
  return order;
}

function sortedTiles({ tiles, width, height }: MapData): number[] {
  const own: { index: number; depth: number }[] = [];
  const isDeposit = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && tiles[y * width + x] === TileKind.FuelDeposit;
  tiles.forEach((kind, index) => {
    if (kind !== TileKind.FuelDeposit) return;
    const x = index % width;
    const y = (index - x) / width;
    // How many of the tiles round it are fuel too, those beside it before those at its corners.
    // Then a little by chance, or square parts of a deposit would shrink to neat crosses.
    let depth = chance(x, y, 140) * 5;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (isDeposit(x + dx, y + dy)) depth += dx === 0 || dy === 0 ? 2 : 1;
      }
    }
    own.push({ index, depth });
  });
  return own.sort((a, b) => b.depth - a.depth).map(({ index }) => index);
}

/** Whether a tile of the map still shows fuel. It runs dry from the edges of the deposit inwards. */
export function showsFuel(map: MapData, index: number): boolean {
  if (map.tiles[index] !== TileKind.FuelDeposit) return false;
  const order = depositTiles(map);
  return (order.get(index) ?? 0) * DEPOSIT_STEPS < depositStep(map) * order.size;
}
