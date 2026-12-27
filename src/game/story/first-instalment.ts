import { buildingHealthOf } from '../bonuses';
import type { Building } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { weaponOf } from '../combat/weapons';
import { announceFlare } from '../economy/flares';
import { AMBUSH, NEST, RIDGE, RIG, RIG_NORTH, RIG_SIDE, VALLEY } from '../map/first-instalment-map';
import type { MissionState } from '../mission';
import type { Faction } from '../faction';
import type { UnitType } from '../values';
import { VALUES } from '../values';
import { uncover } from '../vision';
import { sendPack } from '../wildlife/packs';
import { sendFromEdge } from './reinforcements';
import type { MissionScript } from './script';
import {
  after,
  all,
  type Condition,
  happened,
  noPackLeft,
  not,
  slabProvoked,
  type Trigger,
  unitNear,
  unitSeen,
} from './triggers';

const { depositNear, ridgeNear, botReplacement, firstPack, reading, packs, flare } =
  VALUES.firstInstalment;
const { patrol, patrolDelay, help } = VALUES.firstInstalment;

/** The survey rig, unless it was destroyed. */
const rigOf = (state: MissionState): Building | undefined =>
  buildingsOf(state, 'blue', 'surveyRig')[0];
const rigGone: Condition = (state) => !rigOf(state);
const rigIsWhole: Condition = (state) =>
  (rigOf(state)?.health ?? 0) >= buildingHealthOf(state, 'surveyRig', 'blue');

/** The types of a faction's units, those that are still on their way to the map included. */
function typesOf({ units, arrivals }: MissionState, faction: Faction): UnitType[] {
  return [
    ...units.filter((unit) => unit.faction === faction).map(({ type }) => type),
    ...arrivals
      .filter((arrival) => arrival.faction === faction)
      .flatMap((arrival) => arrival.units),
  ];
}
const hasBot: Condition = (state) => typesOf(state, 'blue').includes('repairBot');
/** A repair bot alone can't go on (AC-TUT-003.7). */
const nobodyCanFight: Condition = (state) =>
  typesOf(state, 'blue').every((type) => weaponOf({ type }) === null);

/** How many of the patrol are destroyed. Nobody else of El Mandato is among the units. */
const patrolDestroyed = (state: MissionState): number =>
  happened('patrolSent')(state) ? patrol.length - typesOf(state, 'red').length : 0;

/** The player sees a nipper of a pack that is after the rig. */
const rigPackSeen: Condition = (state) => {
  const rig = rigOf(state);
  const hunters = state.packs.filter(({ targetId }) => targetId === rig?.id);
  return unitSeen(({ id }) => hunters.some(({ unitIds }) => unitIds.includes(id)))(state);
};

const setDrilling = (drilling: boolean) => (state: MissionState) => {
  const rig = rigOf(state);
  if (rig) rig.drilling = drilling;
};

/** Each comes at its time after the repair, and only while the rig is needed. */
const packsForTheRig: Trigger[] = packs.map(({ time, size }, i) => ({
  name: `rigPack${i + 1}Sent`,
  when: after(time, 'rigRepaired'),
  then: (state) => sendPack(state, NEST, size, rigOf(state)?.id),
}));

/**
 * Mission 2 of the tutorial, "First instalment" (REQ-TUT-003). What is said is in `DIALOGUE`. The
 * first goal has no place, because it is a search (D-34.16), and neither has the patrol, which
 * moves.
 */
export const FIRST_INSTALMENT_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'depositFound', done: unitNear(RIG, depositNear) }],
    [{ id: 'rigRepaired', place: () => RIG, done: rigIsWhole }],
    [{ id: 'readingDone', place: () => RIG, seconds: reading }],
    [{ id: 'patrolDefeated', count: patrolDestroyed, needed: patrol.length }],
    [
      {
        id: 'ridgeReached',
        place: () => RIDGE,
        // Somebody may have been there before (AC-TUT-001.4).
        done: (state) => unitNear(RIDGE, ridgeNear)(state) || happened('ridgeVisited')(state),
      },
    ],
  ],
  lost: (state) => rigGone(state) || nobodyCanFight(state),
  triggers: [
    { name: 'missionStarted', when: () => true },
    { name: 'slabSeen', when: unitSeen(({ type }) => type === 'slab') },
    { name: 'slabProvoked', when: slabProvoked },

    // Every way to the rig leads past here. Without a target, the pack goes for the nearest unit.
    {
      name: 'firstPackSent',
      when: unitNear(AMBUSH, firstPack.near),
      then: (state) => sendPack(state, NEST, firstPack.size),
    },
    {
      name: 'firstPackSeen',
      when: all(
        happened('firstPackSent'),
        not(happened('rigRepaired')),
        unitSeen(({ type }) => type === 'nipper'),
      ),
    },
    {
      name: 'firstPackDead',
      when: all(happened('firstPackSeen'), not(happened('rigRepaired')), noPackLeft),
    },

    // Both happen again with every bot that is lost (AC-TUT-003.3).
    { name: 'botLost', when: all(not(happened('rigRepaired')), not(hasBot)), until: hasBot },
    {
      name: 'botSent',
      when: all(not(happened('rigRepaired')), after(botReplacement, 'botLost')),
      until: hasBot,
      then: (state) =>
        sendFromEdge(state, { faction: 'blue', units: ['repairBot'], edge: 'west', to: RIG_SIDE }),
    },

    { name: 'drillStarted', when: happened('rigRepaired'), then: setDrilling(true) },
    ...packsForTheRig,
    { name: 'secondPackSeen', when: rigPackSeen },
    { name: 'flareCalled', when: after(flare, 'rigRepaired'), then: announceFlare },
    { name: 'readingHalfway', when: after(reading / 2, 'rigRepaired') },

    { name: 'drillStopped', when: happened('readingDone'), then: setDrilling(false) },
    {
      name: 'helpSent',
      when: happened('readingDone'),
      then: (state) =>
        sendFromEdge(state, { faction: 'blue', units: help, edge: 'west', to: RIG_NORTH }),
    },
    {
      name: 'patrolSent',
      when: after(patrolDelay, 'readingDone'),
      then: (state) => {
        const target = rigOf(state)?.id;
        sendFromEdge(state, {
          faction: 'red',
          units: patrol,
          edge: 'east',
          to: RIG,
          ...(target === undefined ? {} : { target }),
        });
      },
    },
    {
      name: 'patrolSeen',
      when: unitSeen(({ faction }) => faction === 'red'),
    },
    {
      name: 'ridgeVisited',
      when: unitNear(RIDGE, ridgeNear),
      then: (state) => uncover(state, 'blue', VALLEY),
    },

    // Neither counts once the last goal is done, because nothing can lose the mission then.
    { name: 'rigDestroyed', when: all(rigGone, not(happened('ridgeReached'))) },
    { name: 'everyUnitLost', when: all(nobodyCanFight, not(happened('ridgeReached'))) },
  ],
};
