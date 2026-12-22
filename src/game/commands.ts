import type { Faction } from './faction';
import type { MissionState } from './mission';
import { orderMove } from './units/order-move';
import { settle } from './units/unit';

/** What every command says: who gives it, and to which units. */
interface UnitCommand {
  faction: Faction;
  unitIds: readonly number[];
}

/**
 * What a player tells the game logic to do. Plain data, so a list of commands can
 * repeat a mission (A-1.31).
 */
export type Command =
  /** Go to a point, in tiles, or as near as possible. */
  | (UnitCommand & { type: 'move'; x: number; y: number })
  /** Drop the order and stay (AC-CTL-002.5). */
  | (UnitCommand & { type: 'stop' });

/**
 * Applies commands in the order they were sent. A command may be older than the state,
 * so units that are gone are left out, and so are those of another faction.
 */
export function applyCommands(state: MissionState, commands: readonly Command[]): void {
  for (const command of commands) {
    const ids = new Set(command.unitIds);
    const units = state.units.filter(
      ({ id, faction }) => ids.has(id) && faction === command.faction,
    );
    switch (command.type) {
      case 'move':
        orderMove(
          state,
          units.map(({ id }) => id),
          command.x,
          command.y,
        );
        break;
      case 'stop':
        units.forEach(settle);
        break;
    }
  }
}
