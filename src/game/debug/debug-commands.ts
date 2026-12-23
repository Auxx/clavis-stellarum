import { refund } from '../economy/resources';
import { sendRaid } from '../enemy/raids';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';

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

/**
 * What the debug tools tell the game logic to do (REQ-APP-006). Commands like any order, so a
 * list of commands still repeats the mission (D-31.3). Their types all begin with `debug`.
 */
export type DebugCommand = AddResources | SendRaid;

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
  }
}
