import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { drainedPercent } from '../economy/fuel-deposit';
import { sendRaidFromEdge, shareOf } from '../enemy/raids';
import { CAMP_MARK, DEPOSIT_MIDDLE, DEPOSIT_PARTS, NESTS } from '../map/big-strike-map';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { canSee, isRevealed } from '../vision';
import { restPack, sendPack } from '../wildlife/packs';
import { advances, type Needs, needsToFight } from './advance';
import { campCentreLost, noCampLeft } from './camps';
import { chimeraCame, chimeraSeen } from './chimeras';
import type { MapEdge } from './reinforcements';
import type { MissionScript } from './script';
import { edgeAttacks, sendEdgeAttack } from './shinsei-camp';
import { timedFlares } from './timed-flares';
import {
  after,
  all,
  buildingFinished,
  buildingLost,
  type Condition,
  happened,
  not,
  type Trigger,
  unitSeen,
} from './triggers';

const { attacks, packs, restingPack, lastAttack, lastAttackDelay, firstFlare, flareInterval } =
  VALUES.bigStrike;

/** What happens when each attack sets out, and where it comes from (AC-WAR-007.5). */
const ATTACKS: readonly { name: string; edges: readonly MapEdge[] }[] = [
  { name: 'firstAttackSetOut', edges: ['east'] },
  { name: 'secondAttackSetOut', edges: ['south'] },
  { name: 'thirdAttackSetOut', edges: ['east', 'south'] },
  { name: 'fourthAttackSetOut', edges: ['east'] },
];
const LAST_EDGES: readonly MapEdge[] = ['east', 'south'];
/** The number of the last attack among those of Shinsei's. */
const LAST_NUMBER = ATTACKS.length + 1;

/** What happens when packs set out for the fuel rigs, which is also what they are called. */
const PACKS = ['firstRigPack', 'secondRigPack', 'thirdRigPacks', 'lastRigPacks'] as const;

const isDrained =
  (percent: number): Condition =>
  ({ map }) =>
    drainedPercent(map) >= percent;

/** Sends one of the attacks for the fuel rigs, or for the building nearest to the deposit without one. */
function sendAttack(state: MissionState, index: number): void {
  const [attack, plan] = [attacks[index], ATTACKS[index]];
  if (!attack || !plan) return;
  plan.edges.forEach((edge, part) =>
    sendRaidFromEdge(state, {
      number: index + 1,
      faction: 'green',
      units: shareOf(attack.units, part, plan.edges.length),
      edge,
      at: DEPOSIT_MIDDLE,
      targets: [{ building: 'fuelRig' }],
      lastTargets: [{ building: 'any' }],
    }),
  );
}

/** Sends packs for the fuel rigs, each from the nest after that of the one before. */
function sendPacks(state: MissionState, index: number): void {
  const before = packs.slice(0, index).reduce((sum, { sizes }) => sum + sizes.length, 0);
  packs[index]?.sizes.forEach((size, i) => {
    const nest = NESTS[(before + i) % NESTS.length];
    if (!nest) return;
    sendPack(state, nest, size, null, null, {
      razes: 'fuelRig',
      hunts: 'blue',
      name: PACKS[index] as string,
    });
  });
}

const packSeen =
  (name: (typeof PACKS)[number]): Condition =>
  (state) => {
    const nippers = state.packs.flatMap((pack) => (pack.name === name ? pack.unitIds : []));
    return nippers.length > 0 && unitSeen(({ id }) => nippers.includes(id))(state);
  };

/** An animal and a unit of Shinsei's fight where the player sees one of them. */
const wildlifeFought: Condition = (state) => {
  const shots = state.events.filter(
    (event) =>
      event.type === 'fired' && (event.faction === 'green' || event.faction === 'wildlife'),
  );
  if (shots.length === 0) return false;
  const byId = new Map(state.units.map((unit) => [unit.id, unit]));
  return shots.some((shot) => {
    if (shot.type !== 'fired') return false;
    const [shooter, target] = [byId.get(shot.shooterId), byId.get(shot.targetId)];
    if (!shooter || !target) return false;
    const sides = [shooter.faction, target.faction];
    return (
      sides.includes('green') &&
      sides.includes('wildlife') &&
      [shooter, target].some((one) => canSee(state, 'blue', one))
    );
  });
};

const depositSeen: Condition = (state) =>
  DEPOSIT_PARTS.some(({ x, y }) =>
    isRevealed(state, 'blue', { x: Math.floor(x), y: Math.floor(y) }),
  );

/** It has come, and nobody of it is left, whoever else is (AC-WAR-007.9). */
const lastAttackBeaten: Condition = (state) =>
  happened('lastAttackSetOut')(state) &&
  edgeAttacks(state).every(({ number }) => number !== LAST_NUMBER);

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  if (happened('lastAttackBeaten')(state)) return null;
  // Nobody can construct anything without one, but a mobile camp is still there, or it is lost.
  if (!buildingFinished('campCentre')(state)) return null;
  // Without a pump, because the camp may have no ice in reach: the water is given with the rest.
  const toFight = needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
  if (toFight || happened('depositDrained')(state)) return toFight;
  return { buildings: ['fuelPlant', 'fuelRig'], unit: null };
}

/**
 * The big strike, a mission 8 (REQ-WAR-007). What is said is in `DIALOGUE`. Each attack is told when it sets out,
 * before anybody can see it (AC-WAR-007.7).
 */
export const BIG_STRIKE_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [{ id: 'rigBuilt', place: () => DEPOSIT_MIDDLE, done: buildingFinished('fuelRig') }],
    [
      {
        id: 'depositDrained',
        place: () => DEPOSIT_MIDDLE,
        percent: ({ map }) => drainedPercent(map),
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
    {
      name: 'missionStarted',
      when: () => true,
      then: (state) =>
        restPack(
          state,
          state.units.filter(({ type }) => type === 'nipper'),
          { wakesWithin: restingPack.wakesWithin, hunts: 'blue' },
        ),
    },
    { name: 'depositSeen', when: depositSeen },
    ...advances(needsOf),

    ...ATTACKS.map(({ name }, index): Trigger => ({
      name,
      when: isDrained(attacks[index]?.percent ?? Infinity),
      then: (state) => sendAttack(state, index),
    })),
    ...PACKS.map((name, index): Trigger => ({
      name,
      when: isDrained(packs[index]?.percent ?? Infinity),
      then: (state) => sendPacks(state, index),
    })),
    { name: 'firstRigPackSeen', when: packSeen('firstRigPack') },
    { name: 'secondRigPackSeen', when: packSeen('secondRigPack') },
    { name: 'lastRigPacksSeen', when: packSeen('lastRigPacks') },
    { name: 'wildlifeFought', when: wildlifeFought },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'lastAttackBeaten',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    {
      name: 'rigLost',
      when: all(buildingLost('blue', 'fuelRig'), not(happened('depositDrained'))),
    },
    { name: 'campCentreLost', when: campCentreLost },

    {
      name: 'lastAttackSetOut',
      when: after(lastAttackDelay, 'depositDrained'),
      then: (state) =>
        LAST_EDGES.forEach((edge, part) =>
          sendEdgeAttack(state, CAMP_MARK, {
            number: LAST_NUMBER,
            units: shareOf(lastAttack, part, LAST_EDGES.length),
            edge,
          }),
        ),
    },
    chimeraCame,
    { name: 'chimeraSeen', when: chimeraSeen },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(noCampLeft, not(happened('lastAttackBeaten'))) },
  ],
};
