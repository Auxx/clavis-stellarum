import type { MissionEvent } from '../events';
import type { Side } from '../faction';
import { shellOf } from './weapons';

/**
 * Calls back for everyone who was hit in a tick, with who fired and for which side: by a shot at
 * once, and by a shell when it lands. A shell that is fired hits nobody yet.
 */
export function forEachHit(
  events: readonly MissionEvent[],
  callback: (targetId: number, shooterId: number, side: Side) => void,
): void {
  for (const event of events) {
    if (event.type === 'fired') {
      if (!shellOf(event.weapon)) callback(event.targetId, event.shooterId, event.faction);
    } else if (event.type === 'shellLanded') {
      for (const id of event.hitIds) callback(id, event.shooterId, event.faction);
    }
  }
}
