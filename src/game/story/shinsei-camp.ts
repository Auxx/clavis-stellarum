/** What the missions share in which Shinsei have a camp in the east (AC-WAR-002.7, AC-WAR-006.8). */
import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { buildingsOfOutpost } from '../enemy/guards';
import { type OutpostRaid, type Raid, sendRaidFromEdge, sendRaidFromOutpost } from '../enemy/raids';
import type { MissionState } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import type { Point } from '../units/unit';
import type { RaidForce } from '../values';
import type { MapEdge } from './reinforcements';
import { type Condition, unitSeen } from './triggers';

/** The guard group of the camp, by the name that the scenarios give it. */
export const CAMP_GUARDS = 'camp';

const ANY_BUILDING: readonly RaidTarget[] = [{ building: 'any' }];

/** What Shinsei's living units come from, in their camp. Nobody sets out once it is gone. */
export const campSendsUnits: Condition = (state) =>
  buildingsOfOutpost(state, CAMP_GUARDS).some(({ type }) => type === 'barracks');

/** The middle of the player's camp centre, or the place where it was to go while there is none. */
function campOf(state: MissionState, mark: Point): Point {
  const [camp] = buildingsOf(state, 'blue', 'campCentre');
  return camp ? middleOf(camp) : mark;
}

/** Sends units out of the camp for something, and then for the player's building nearest to that. */
export function sendFromCamp(
  state: MissionState,
  raid: Pick<OutpostRaid, 'number' | 'units' | 'at' | 'mutates'>,
): void {
  sendRaidFromOutpost(state, { ...raid, outpost: CAMP_GUARDS, targets: ANY_BUILDING });
}

/** Sends a raid out of the camp for the building nearest to the player's camp centre. */
export function sendCampRaid(
  state: MissionState,
  mark: Point,
  raid: Pick<OutpostRaid, 'number' | 'units' | 'mutates'>,
): void {
  sendFromCamp(state, { ...raid, at: campOf(state, mark) });
}

/** Sends an attack on the player's camp in from an edge, the east if not said, so that it needs no camp of Shinsei's. */
export function sendEdgeAttack(
  state: MissionState,
  mark: Point,
  { number, units, edge = 'east' }: { number: number; units: RaidForce; edge?: MapEdge },
): void {
  sendRaidFromEdge(state, {
    number,
    faction: 'green',
    units,
    edge,
    at: campOf(state, mark),
    targets: ANY_BUILDING,
    // Or they would stand still while the player has only a mobile camp.
    lastTargets: [{ unit: 'any' }],
    // While their only camp centre is still rising, there is nothing to go for.
    comesAnyway: true,
  });
}

/** Whether a raid came from the edge. The others come out of the camp. */
const isFromEdge = ({ entry }: Raid) => entry !== null && 'edge' in entry.source;

/** The attacks from the edge of which somebody is left. */
export const edgeAttacks = ({ raids }: MissionState): Raid[] => raids.active.filter(isFromEdge);

/** The player sees somebody who came from the edge. */
export const edgeAttackSeen: Condition = (state) => {
  const ids = new Set(edgeAttacks(state).flatMap(({ unitIds }) => unitIds));
  return ids.size > 0 && unitSeen(({ id }) => ids.has(id))(state);
};
