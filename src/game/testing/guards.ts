import type { GuardGroup } from '../enemy/guards';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { createUnit, type Point, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';

/** Adds a group of guards round a place, without guards. The practice battle's limits, and red's, if left out. */
export function addGuardGroup(
  state: MissionState,
  name: string,
  { x, y }: Point,
  { alertRange, chaseLimit } = VALUES.guards,
  faction: Faction = 'red',
): GuardGroup {
  const group: GuardGroup = { name, faction, x, y, alertRange, chaseLimit, targetIds: [] };
  state.guardGroups.push(group);
  return group;
}

/** Adds a guard of a group, with its post where it stands. */
export function addGuard(
  state: MissionState,
  group: GuardGroup,
  type: UnitType,
  x: number,
  y: number,
): Unit {
  const guard = createUnit(state, type, group.faction, x, y);
  guard.guardPost = { x, y, group: group.name };
  return guard;
}
