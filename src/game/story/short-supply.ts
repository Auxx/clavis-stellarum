import { type Building, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { buildingsOfOutpost } from '../enemy/guards';
import { CAMP_MARK, type HarvestedField, SHINSEI_CAMP } from '../map/short-supply-map';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { advances, type Needs, needsToFight } from './advance';
import { campCentreLost, noCampLeft } from './camps';
import { guardsOf } from './garrison';
import type { MissionScript } from './script';
import { CAMP_GUARDS, campSendsUnits, sendCampRaid } from './shinsei-camp';
import { timedFlares } from './timed-flares';
import {
  all,
  any,
  buildingFinished,
  buildingLost,
  type Condition,
  every,
  happened,
  justHappened,
  not,
  turnOf,
  unitSeen,
} from './triggers';

const { firstRaid, raidInterval, raids, firstFlare, flareInterval } = VALUES.shortSupply;

/** How many refineries Shinsei have at the start, one for each size of raid. */
const REFINERIES = raids.length;

/** The guard group of a refinery, by the name that the scenario gives it. */
export const guardsOfRefinery = ({ name }: Pick<HarvestedField, 'name'>): string =>
  `${name}Refinery`;
/** Those of the two patrols between field and refinery, at the second and the third field (AC-WAR-008.6). */
export const PATROLS = ['secondPatrol', 'thirdPatrol'] as const;

const refineriesOf = (state: MissionState): Building[] =>
  buildingsOf(state, 'green', 'substrateRefinery');
const harvestersOf = ({ units }: MissionState): Unit[] =>
  units.filter(({ faction, type }) => faction === 'green' && type === 'harvester');

/** Shinsei have no vehicle factory: it was destroyed or hijacked. Also for the dialogue. */
export const factoryGone: Condition = (state) =>
  buildingsOf(state, 'green', 'vehicleFactory').length === 0;
/** Nobody is left of the patrols. Also for the dialogue. */
export const patrolsGone: Condition = (state) => guardsOf(state, PATROLS).length === 0;

const refineriesLeft: Condition = (state) => refineriesOf(state).length > 0;
const harvestersLeft: Condition = (state) => harvestersOf(state).length > 0;

/** A refinery of Shinsei's went over to the player in this tick. */
const refineryHijacked: Condition = ({ events }) =>
  events.some(
    (event) =>
      event.type === 'hijacked' &&
      event.faction === 'blue' &&
      event.buildingType === 'substrateRefinery',
  );
const harvesterDestroyed: Condition = ({ events }) =>
  events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'unit' &&
      event.faction === 'green' &&
      event.unitType === 'harvester',
  );

/** The player has something that a raid can go for. Without it nobody would come out, so nobody may speak of one. */
const raidHasTarget: Condition = (state) =>
  buildingsOf(state, 'blue').some(({ type, finished }) => finished && type !== 'wall');

/** What sets out for the player's camp, by the refineries that stand now (AC-WAR-008.7). */
const raidNow = (state: MissionState) => raids[refineriesOf(state).length - 1];

/** Sends a raid out of Shinsei's camp. */
function sendRaid(state: MissionState): void {
  const units = raidNow(state);
  if (!units) return;
  const number = turnOf(state, 'campDeployed', firstRaid, raidInterval) + 1;
  sendCampRaid(state, CAMP_MARK, { number, units });
}

/** A raid set out in this tick, while Shinsei had so many refineries. */
const raidSentWith = (count: number): Condition =>
  all(justHappened('raidSent'), (state) => refineriesOf(state).length === count);

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  if (happened('suppliesCut')(state)) return null;
  // Nobody can construct anything without one, but a mobile camp is still there, or it is lost.
  if (!buildingFinished('campCentre')(state)) return null;
  // Without a pump, because the camp may have no ice in reach: the water is given with the rest.
  return needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
}

/** Short supply, which is only ever mission 8 (REQ-WAR-008). What is said is in `DIALOGUE`. */
export const SHORT_SUPPLY_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [
      {
        id: 'refineriesLost',
        // They stay in the order of the map, from the nearest to the farthest.
        place: (state) => refineriesOf(state).map(middleOf)[0] ?? null,
        otherPlaces: (state) => refineriesOf(state).slice(1).map(middleOf),
        count: (state) => REFINERIES - refineriesOf(state).length,
        needed: REFINERIES,
      },
    ],
    [
      {
        id: 'suppliesCut',
        place: () => ({ x: SHINSEI_CAMP.x + 0.5, y: SHINSEI_CAMP.y + 0.5 }),
        harvestersLeft: (state) => harvestersOf(state).length,
        done: all(factoryGone, not(harvestersLeft)),
      },
    ],
  ],
  lost: noCampLeft,
  triggers: [
    { name: 'missionStarted', when: () => true },
    ...advances(needsOf),

    {
      name: 'raidSent',
      when: all(
        every(raidInterval, firstRaid, 'campDeployed'),
        refineriesLeft,
        campSendsUnits,
        raidHasTarget,
      ),
      until: () => true,
      then: sendRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },
    // Before the two that it asks, so that they are about the raids before this one.
    {
      name: 'smallerRaidSetOut',
      when: any(
        all(raidSentWith(2), happened('largestRaidSent')),
        all(raidSentWith(1), any(happened('largestRaidSent'), happened('middleRaidSent'))),
      ),
    },
    { name: 'largestRaidSent', when: raidSentWith(3) },
    { name: 'middleRaidSent', when: raidSentWith(2) },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'suppliesCut',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    { name: 'firstPackSeen', when: unitSeen(({ type }) => type === 'nipper') },
    {
      name: 'patrolSeen',
      when: (state) => guardsOf(state, PATROLS).some((guard) => canSee(state, 'blue', guard)),
    },
    {
      name: 'campSeen',
      when: (state) =>
        buildingsOfOutpost(state, CAMP_GUARDS).some((building) => canSee(state, 'blue', building)),
    },

    // Only while others are left, because the last one is told of with its goal.
    { name: 'harvesterLost', when: all(harvesterDestroyed, not(factoryGone), refineriesLeft) },
    {
      name: 'refineryDestroyed',
      when: all(buildingLost('green', 'substrateRefinery'), refineriesLeft),
    },
    { name: 'refineryHijacked', when: refineryHijacked },
    { name: 'factoryLost', when: all(factoryGone, not(happened('refineriesLost'))) },
    { name: 'harvestersFled', when: all(justHappened('refineriesLost'), harvestersLeft) },
    {
      name: 'onlyFactoryLeft',
      when: all(justHappened('refineriesLost'), not(harvestersLeft), not(factoryGone)),
    },
    { name: 'campCentreLost', when: all(campCentreLost, not(happened('suppliesCut'))) },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(noCampLeft, not(happened('suppliesCut'))) },
  ],
};
