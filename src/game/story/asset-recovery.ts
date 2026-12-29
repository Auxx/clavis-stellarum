import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import {
  CAMP_MARK,
  middleOfSettlement,
  type Settlement,
  SETTLEMENTS,
} from '../map/asset-recovery-map';
import { tilesOfRect } from '../map/map-checks';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { isRevealed } from '../vision';
import { advances, type Needs, needsToFight } from './advance';
import { noCampLeft } from './camps';
import { chimeraCame, chimeraSeen } from './chimeras';
import { newMeans } from './new-means';
import type { MissionScript } from './script';
import {
  campSendsUnits,
  edgeAttacks,
  edgeAttackSeen,
  sendCampRaid,
  sendEdgeAttack,
  sendFromCamp,
} from './shinsei-camp';
import { timedFlares } from './timed-flares';
import {
  after,
  all,
  any,
  buildingFinished,
  buildingLost,
  type Condition,
  every,
  happened,
  not,
  type Trigger,
  turnOf,
  unitSeen,
} from './triggers';

const {
  firstRaid,
  raidInterval,
  raid,
  harderRaid,
  markDelay,
  forGroupDelay,
  forGroup,
  harderForGroup,
  lastAttackDelay,
  lastAttack,
  harderLastAttack,
  firstFlare,
  flareInterval,
} = VALUES.assetRecovery;

/** The guard group of a settlement, by the name that the scenario gives it. */
export const guardsOfSettlement = ({ name }: Pick<Settlement, 'name'>): string =>
  `${name}Settlement`;

/** The player has seen a part of a settlement, now or before (AC-WAR-006.3). */
const isFound = (state: MissionState, { houses }: Settlement) =>
  tilesOfRect(houses).some((tile) => isRevealed(state, 'blue', tile));
const settlementsLeft = (state: MissionState): Settlement[] =>
  SETTLEMENTS.filter((settlement) => !isFound(state, settlement));

/** Where those are that aren't found, once the player is told (AC-WAR-006.3). */
const tracedPlaces = (state: MissionState) =>
  happened('settlementsTraced')(state) ? settlementsLeft(state).map(middleOfSettlement) : [];

/** The groups that aren't in a camp centre yet, whoever has them. Nothing else takes them off the map. */
const groupsOutside = ({ units }: MissionState): Unit[] => units.filter(({ workers }) => workers);
const groupsSafe = (state: MissionState): number =>
  SETTLEMENTS.length - groupsOutside(state).length;
/** Those that somebody has to fetch: in their settlement, or on the way back to it. */
const groupsToFetch = (state: MissionState): Unit[] =>
  groupsOutside(state).filter(({ faction }) => faction !== 'blue');

/** Whether a group lives in a settlement. */
const livesIn = ({ workers }: Unit, { home }: Settlement) =>
  workers !== undefined &&
  Math.floor(workers.home.x) === home.x &&
  Math.floor(workers.home.y) === home.y;
const groupOf = (state: MissionState, settlement: Settlement): Unit | undefined =>
  groupsOutside(state).find((group) => livesIn(group, settlement));

/** A group went over to one side in this tick. */
const groupWentOver =
  (faction: 'blue' | 'green'): Condition =>
  ({ events }) =>
    events.some((event) => event.type === 'workersWentOver' && event.faction === faction);

/** A group of the player's has nobody beside it, and will turn round soon (AC-UNT-018.6). Only in the harder version. Also for the dialogue. */
export const groupAlone: Condition = (state) =>
  groupsOutside(state).some(({ workers }) => workers !== undefined && workers.aloneTicks > 0);

/** Sends a raid out of Shinsei's camp (AC-WAR-006.8). */
function sendRaid(state: MissionState): void {
  const number = turnOf(state, 'campDeployed', firstRaid, raidInterval) + 1;
  sendCampRaid(state, CAMP_MARK, { number, units: state.harder ? harderRaid : raid });
}

/** Sends the units that come for a group, or for the camp if it is safe already (AC-WAR-006.7). */
function sendForGroup(state: MissionState, settlement: Settlement): void {
  const group = groupOf(state, settlement);
  const units = state.harder ? harderForGroup : forGroup;
  if (group) sendFromCamp(state, { number: 1, units, at: group });
  else sendCampRaid(state, CAMP_MARK, { number: 1, units });
}

const joined = ({ name }: Settlement) => `${name}GroupJoined`;
const pursued = ({ name }: Settlement) => `${name}GroupPursued`;

/** For each group, that it joined the player for the first time, and who comes for it after that. */
const joinings = SETTLEMENTS.flatMap((settlement): Trigger[] => [
  {
    name: joined(settlement),
    when: (state) =>
      state.events.some(
        (event) =>
          event.type === 'workersWentOver' &&
          event.faction === 'blue' &&
          event.id === groupOf(state, settlement)?.id,
      ),
  },
  {
    name: pursued(settlement),
    when: all(
      after(forGroupDelay, joined(settlement)),
      not(happened('groupsBack')),
      campSendsUnits,
    ),
    then: (state) => sendForGroup(state, settlement),
  },
]);

/** The player's last camp centre was destroyed in this tick. */
const lastCentreLost: Condition = all(
  buildingLost('blue', 'campCentre'),
  (state) => buildingsOf(state, 'blue', 'campCentre').length === 0,
);

/** It has come, and nobody of it is left. */
const lastAttackBeaten: Condition = (state) =>
  happened('lastAttackSetOut')(state) && edgeAttacks(state).length === 0;

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  if (happened('lastAttackBeaten')(state)) return null;
  // Nobody can construct anything without one, but a mobile camp is still there, or it is lost.
  if (!buildingFinished('campCentre')(state)) return null;
  // Without a pump, because the camp may have no ice in reach: the water is given with the rest.
  return needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
}

/**
 * Asset recovery, which is mission 7 or 8, or, harder, mission 8 (REQ-WAR-006). What is said is in `DIALOGUE`. Both
 * versions follow this script, and what differs is asked of the state.
 */
export const ASSET_RECOVERY_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [
      {
        id: 'settlementsFound',
        // A search, so it has none at first.
        place: (state) => tracedPlaces(state)[0] ?? null,
        otherPlaces: (state) => tracedPlaces(state).slice(1),
        count: (state) => SETTLEMENTS.length - settlementsLeft(state).length,
        needed: SETTLEMENTS.length,
      },
    ],
    [
      {
        id: 'groupsBack',
        // None for a group that is with the player, who sees it.
        place: (state) => groupsToFetch(state)[0] ?? null,
        otherPlaces: (state) => groupsToFetch(state).slice(1),
        count: groupsSafe,
        needed: SETTLEMENTS.length,
      },
    ],
    [
      {
        id: 'lastAttackBeaten',
        place: (state) => {
          const [camp] = buildingsOf(state, 'blue', 'campCentre');
          return camp ? middleOf(camp) : null;
        },
        done: lastAttackBeaten,
      },
    ],
  ],
  lost: noCampLeft,
  triggers: [
    { name: 'missionStarted', when: () => true },
    ...newMeans(buildingFinished('vehicleFactory')),

    {
      name: 'firstSettlementSeen',
      when: (state) => SETTLEMENTS.some((one) => isFound(state, one)),
    },
    {
      name: 'settlementsTraced',
      when: all(after(markDelay, 'campDeployed'), not(happened('settlementsFound'))),
    },

    ...joinings,
    { name: 'firstGroupJoined', when: any(...SETTLEMENTS.map((one) => happened(joined(one)))) },
    { name: 'pursuersSetOut', when: any(...SETTLEMENTS.map((one) => happened(pursued(one)))) },
    { name: 'groupAlone', when: groupAlone },
    { name: 'groupTakenBack', when: groupWentOver('green') },
    { name: 'firstGroupSafe', when: (state) => groupsSafe(state) >= 1 },
    { name: 'secondGroupSafe', when: (state) => groupsSafe(state) >= 2 },
    ...advances(needsOf),

    {
      name: 'raidSent',
      when: all(
        every(raidInterval, firstRaid, 'campDeployed'),
        not(happened('groupsBack')),
        campSendsUnits,
      ),
      until: () => true,
      then: sendRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },
    { name: 'barracksLost', when: buildingLost('green', 'barracks') },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'lastAttackBeaten',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    { name: 'firstPackSeen', when: unitSeen(({ type }) => type === 'nipper') },

    {
      name: 'centreLostBringingBack',
      when: all(happened('settlementsFound'), not(happened('groupsBack')), lastCentreLost),
    },
    {
      name: 'lastAttackSetOut',
      when: after(lastAttackDelay, 'groupsBack'),
      // From the edge, so that it comes without Shinsei's camp too (AC-WAR-006.10).
      then: (state) =>
        sendEdgeAttack(state, CAMP_MARK, {
          number: 1,
          units: state.harder ? harderLastAttack : lastAttack,
        }),
    },
    chimeraCame,
    { name: 'lastAttackSeen', when: edgeAttackSeen },
    { name: 'chimeraSeen', when: chimeraSeen },
    {
      name: 'centreLostDefending',
      when: all(happened('groupsBack'), not(happened('lastAttackBeaten')), lastCentreLost),
    },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(noCampLeft, not(happened('lastAttackBeaten'))) },
  ],
};
