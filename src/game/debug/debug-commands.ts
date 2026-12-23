import { refund } from '../economy/resources';
import { sendRaid } from '../enemy/raids';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import type { WeaponType } from '../values';

/** Add to what a faction has stored (AC-APP-006.2). */
interface AddResources {
  type: 'debugAddResources';
  faction: Faction;
  substrate: number;
  water: number;
}

/** Send the units of a raid at once, by its number (AC-APP-006.6). */
interface SendRaid {
  type: 'debugSendRaid';
  number: number;
}

/** Change how far a weapon reaches, for both sides (AC-APP-006.7). */
interface SetRange {
  type: 'debugSetRange';
  weapon: WeaponType;
  range: number;
}

/** The ranges that can be set, in tiles (D-31.8). */
export const RANGE_LIMITS = { min: 1, max: 12, step: 0.5 } as const;

/**
 * What the debug tools tell the game logic to do (REQ-APP-006). Commands like any order, so a
 * list of commands still repeats the mission (D-31.3). Their types all begin with `debug`.
 */
export type DebugCommand = AddResources | SendRaid | SetRange;

export function isDebugCommand(command: { type: string }): command is DebugCommand {
  return command.type.startsWith('debug');
}

export function applyDebugCommand(state: MissionState, command: DebugCommand): void {
  switch (command.type) {
    case 'debugAddResources': {
      const { faction, substrate, water } = command;
      // The same as getting a cost back, which leaves what the pumps keep alone (D-25.2).
      refund(state.resources[faction], { substrate, water });
      break;
    }
    case 'debugSendRaid':
      sendRaid(state, command.number);
      break;
    case 'debugSetRange': {
      const { weapon, range } = command;
      // A range that is not a number would keep the weapon from ever firing.
      if (Number.isNaN(range)) break;
      const { min, max } = RANGE_LIMITS;
      state.ranges[weapon] = Math.min(Math.max(range, min), max);
      break;
    }
  }
}
