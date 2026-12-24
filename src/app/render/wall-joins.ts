import { FACTIONS } from '../../game/faction';
import type { ShownBuilding } from './remembered-buildings';

/**
 * Which walls join up with which (AC-BLD-006.1). Walls of one faction beside each other do,
 * whether they are finished or still rising. Another faction's walls and other buildings
 * don't. The renderer fills it once per frame from every building that it knows, on screen or
 * not, so that a wall at the edge of the screen joins one just beyond it, and asks for each
 * wall it draws. A wall that is destroyed is no longer in the list, so its neighbours change
 * in the next frame.
 *
 * Nothing is allocated in a frame: the tiles are reused until the map changes its size, and
 * only the tiles marked last time are cleared.
 */
export class WallJoins {
  private width = 0;
  private height = 0;
  /** The faction of a wall on each tile, as its index in `FACTIONS` plus 1, or 0 for none. */
  private tiles = new Uint8Array(0);
  /** The tiles that have a wall, so that they can be cleared without clearing the whole map. */
  private readonly marked: number[] = [];

  /** Takes note of the walls among the buildings, in place of those of the last frame. */
  fill(buildings: readonly ShownBuilding[], map: { width: number; height: number }): void {
    if (map.width !== this.width || map.height !== this.height) {
      this.width = map.width;
      this.height = map.height;
      this.tiles = new Uint8Array(map.width * map.height);
    } else {
      for (const index of this.marked) this.tiles[index] = 0;
    }
    this.marked.length = 0;
    for (const { type, faction, x, y } of buildings) {
      if (type !== 'wall' || !this.holds(x, y)) continue;
      const index = y * this.width + x;
      this.tiles[index] = FACTIONS.indexOf(faction) + 1;
      this.marked.push(index);
    }
  }

  /**
   * The sides of a building that join up with a wall: 1 top, 2 right, 4 bottom, 8 left, so 0
   * to 15. Always 0 for anything but a wall.
   */
  of({ type, faction, x, y }: Pick<ShownBuilding, 'type' | 'faction' | 'x' | 'y'>): number {
    if (type !== 'wall') return 0;
    const own = FACTIONS.indexOf(faction) + 1;
    return (
      (this.joinsAt(x, y - 1, own) ? 1 : 0) |
      (this.joinsAt(x + 1, y, own) ? 2 : 0) |
      (this.joinsAt(x, y + 1, own) ? 4 : 0) |
      (this.joinsAt(x - 1, y, own) ? 8 : 0)
    );
  }

  private holds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private joinsAt(x: number, y: number, faction: number): boolean {
    return this.holds(x, y) && this.tiles[y * this.width + x] === faction;
  }
}
