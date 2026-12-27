import type { Building } from '../buildings/building';
import { buildingsOfOutpost } from '../enemy/guards';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { canSee } from '../vision';
import type { Condition } from './triggers';

/** The guards that are left of some of the opponents' groups. */
export const guardsOf = ({ units }: MissionState, groups: readonly string[]): Unit[] =>
  units.filter(({ guardPost }) => guardPost && groups.includes(guardPost.group));

/** The guards and buildings that are left of some of the opponents' groups. */
export const garrisonOf = (state: MissionState, groups: readonly string[]): (Unit | Building)[] => [
  ...guardsOf(state, groups),
  ...groups.flatMap((name) => buildingsOfOutpost(state, name)),
];

/** The player sees any of them. */
export const garrisonSeen =
  (groups: readonly string[]): Condition =>
  (state) =>
    garrisonOf(state, groups).some((one) => canSee(state, 'blue', one));

/** Any of them fires at somebody, or somebody at one of them. */
export const garrisonFights =
  (groups: readonly string[]): Condition =>
  (state) => {
    const shots = state.events.filter((event) => event.type === 'fired');
    if (shots.length === 0) return false;
    const ids = new Set(garrisonOf(state, groups).map(({ id }) => id));
    return shots.some(({ shooterId, targetId }) => ids.has(shooterId) || ids.has(targetId));
  };

/** The player fires at any of them. */
export const garrisonAttacked =
  (groups: readonly string[]): Condition =>
  (state) => {
    const hit = state.events.flatMap((event) =>
      event.type === 'fired' && event.faction === 'blue' ? [event.targetId] : [],
    );
    return hit.length > 0 && garrisonOf(state, groups).some(({ id }) => hit.includes(id));
  };
