import { buildingHealthOf } from '../bonuses';
import { towersWork } from '../buildings/broadcast-tower';
import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { weaponOf } from '../combat/weapons';
import { type Raid, sendRaidFromEdge, shareOf } from '../enemy/raids';
import { CAMP_MARK, TOWER } from '../map/collateral-map';
import { distance } from '../map/map-checks';
import type { MissionState } from '../mission';
import { hijackedBy } from '../units/hijack';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { advances, type Needs } from './advance';
import { noCampLeft } from './camps';
import type { MapEdge } from './reinforcements';
import type { MissionScript } from './script';
import { garrisonSeen, guardsOf } from './garrison';
import { timedFlares } from './timed-flares';
import {
  after,
  all,
  any,
  buildingFinished,
  type Condition,
  every,
  happened,
  not,
  turnOf,
  unitSeen,
} from './triggers';

const {
  firstRaid,
  raidInterval,
  raid,
  harderRaid,
  firstFlare,
  flareInterval,
  hold,
  waveTimes,
  wave,
  harderWave,
} = VALUES.collateral;

/** The guard group of El Mandato, by the name that the scenario gives it. */
export const TOWER_GUARDS = 'tower';
/** Those of the two patrols, which only the harder version has (AC-WAR-004.2). */
export const PATROLS: readonly string[] = ['southPatrol', 'northPatrol'];

/** The middle of the tower, wherever the goals point at it. */
const TOWER_MIDDLE = middleOf({ type: 'broadcastTower', ...TOWER });

/** Where each wave at the tower comes from. The last one is split over both sides. */
const WAVE_EDGES = [['south'], ['east'], ['south', 'east']] as const satisfies readonly MapEdge[][];

/** There is only one, whoever holds it, and it is gone once it is destroyed. */
const towerOf = ({ buildings }: MissionState): Building | undefined =>
  buildings.find(({ type }) => type === 'broadcastTower');
const towerGone: Condition = (state) => towerOf(state) === undefined;
const towerTaken: Condition = (state) => towerOf(state)?.faction === 'blue';

/** The player's tower has less than half its health. Also for the dialogue, until it is repaired. */
export const towerWeak: Condition = (state) => {
  const tower = towerOf(state);
  return (
    tower?.faction === 'blue' && tower.health < buildingHealthOf(state, tower.type, 'blue') / 2
  );
};

/** El Mandato see a camp centre of the player's, which is what is said about it. */
export const campInSight: Condition = (state) =>
  buildingsOf(state, 'blue', 'campCentre').some((centre) => canSee(state, 'red', centre));

const repairBots = ({ units }: MissionState) =>
  units.filter(({ faction, type }) => faction === 'blue' && type === 'repairBot');

/** The tower helps nobody: it is hijacked, gone or without fuel. Also for the dialogue. */
export const towerSilent: Condition = (state) =>
  towerOf(state)?.faction !== 'red' || !towersWork(state, 'red');

/** The last repair bot was destroyed in this tick, which one that takes over a building isn't. */
const lastBotLost: Condition = (state) =>
  repairBots(state).length === 0 &&
  state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'unit' &&
      event.faction === 'blue' &&
      event.unitType === 'repairBot',
  );

/** A unit of El Mandato was destroyed in this tick where their tower helped it (AC-BLD-007.2). */
const guardLostAtTower: Condition = (state) => {
  const tower = towerOf(state);
  if (!tower || towerSilent(state)) return false;
  return state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'unit' &&
      event.faction === 'red' &&
      distanceToBuilding(tower, event) <= VALUES.broadcastTower.range,
  );
};

/** Nobody is left of the patrols. Also for the dialogue. */
export const patrolsGone: Condition = (state) => guardsOf(state, PATROLS).length === 0;

const isStandingMech = ({ type, deployed }: Unit) => type === 'mech' && deployed !== undefined;

/** One of the mechs that El Mandato had at the ways in was destroyed in this tick. */
const standingMechLost: Condition = (state) =>
  state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'unit' &&
      event.faction === 'red' &&
      event.unitType === 'mech',
  );

/** Sends a raid to the camp. It is on the way for the building nearest to the camp centre. */
function sendCampRaid(state: MissionState): void {
  const [camp] = buildingsOf(state, 'blue', 'campCentre');
  sendRaidFromEdge(state, {
    number: turnOf(state, 'campDeployed', firstRaid, raidInterval) + 1,
    units: state.harder ? harderRaid : raid,
    edge: 'north',
    at: camp ? middleOf(camp) : CAMP_MARK,
    targets: [{ building: 'any' }],
  });
}

/** Sends a wave to break the tower, which goes on to whatever is nearest if it ever falls. */
function sendWave(state: MissionState, index: number): void {
  const tower = towerOf(state);
  const edges = WAVE_EDGES[index];
  if (!tower || !edges) return;
  edges.forEach((edge, i) =>
    sendRaidFromEdge(state, {
      number: index + 1,
      units: shareOf(state.harder ? harderWave : wave, i, edges.length),
      edge,
      at: tower,
      targets: [{ building: 'any' }],
    }),
  );
}

/** Whether a raid is one of those that go for the tower, and not for the camp. */
const isForTower = ({ entry }: Raid) => entry !== null && distance(entry.at, TOWER_MIDDLE) < 1;

/** The player sees somebody of a wave at the tower. */
const waveSeen =
  (index: number): Condition =>
  (state) => {
    const ids = state.raids.active
      .filter((one) => one.number === index + 1 && isForTower(one))
      .flatMap(({ unitIds }) => unitIds);
    return ids.length > 0 && unitSeen(({ id }) => ids.includes(id))(state);
  };

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  // Nobody can construct anything without a camp centre, but a mobile camp is still there.
  if (!buildingFinished('campCentre')(state)) return null;
  const hasFactory = happened('factoryBuilt')(state);
  const needsBot = !towerTaken(state) && repairBots(state).length === 0;
  if (hasFactory && towerTaken(state)) return null;
  const isPaid = (...units: string[]) =>
    buildingsOf(state, 'blue').some(({ production }) =>
      production?.queue.some((unit) => units.includes(unit)),
    );
  if (needsBot || !hasFactory) {
    return {
      buildings: ['fuelPlant', 'substrateRefinery', 'vehicleFactory'],
      unit: needsBot && !isPaid('repairBot') ? 'repairBot' : null,
    };
  }
  // The bot doesn't get past the guards alone. Water never runs out, so with a pump and barracks
  // there is always another squad.
  // A deployed mech can't go where it is needed.
  const canFight = state.units.some(
    (unit) => unit.faction === 'blue' && weaponOf(unit) !== null && !unit.deployed,
  );
  if (canFight) return null;
  return {
    buildings: ['fuelPlant', 'substrateRefinery', 'waterPump', 'barracks'],
    unit: isPaid('rifleInfantry', 'rocketInfantry') ? null : 'rocketInfantry',
  };
}

/**
 * Collateral, which is mission 5 (REQ-ENC-004) or, harder, mission 6 (REQ-WAR-004). What is said is in
 * `DIALOGUE`. Both versions follow this script. What only the harder one has is asked of the state,
 * as in The hot edge (D-41.8).
 */
export const COLLATERAL_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [{ id: 'factoryBuilt', done: buildingFinished('vehicleFactory') }],
    [{ id: 'towerHijacked', place: () => TOWER_MIDDLE, done: towerTaken }],
    [{ id: 'towerHeld', place: () => TOWER_MIDDLE, seconds: hold }],
  ],
  lost: any(towerGone, noCampLeft),
  triggers: [
    { name: 'missionStarted', when: () => true },

    // For as long as the tower sees for them (AC-ENC-004.2).
    {
      name: 'raidSent',
      when: all(not(towerTaken), every(raidInterval, firstRaid, 'campDeployed')),
      until: () => true,
      then: sendCampRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },
    // What can be made there for the first time, which the normal version doesn't have.
    { name: 'newMeansOffered', when: (state) => state.harder && happened('factoryBuilt')(state) },
    { name: 'patrolSeen', when: garrisonSeen(PATROLS) },
    {
      name: 'mechSeen',
      when: unitSeen((unit) => unit.faction === 'red' && isStandingMech(unit)),
    },
    { name: 'mechDestroyed', when: standingMechLost },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'towerHeld',
    }),

    {
      name: 'towerSeen',
      when: (state) => {
        const tower = towerOf(state);
        return tower !== undefined && canSee(state, 'blue', tower);
      },
    },
    { name: 'guardLostAtTower', when: guardLostAtTower },
    { name: 'lastBotLost', when: all(not(towerTaken), lastBotLost) },
    {
      name: 'hijackStarted',
      when: (state) =>
        repairBots(state).some((bot) => hijackedBy(state, bot)?.type === 'broadcastTower'),
    },
    ...advances(needsOf),

    // From here on they would rather break the tower than lose it (AC-ENC-004.5).
    ...waveTimes.map((time, index) => ({
      name: `wave${index + 1}Sent`,
      when: after(time, 'towerHijacked'),
      then: (state: MissionState) => sendWave(state, index),
    })),
    { name: 'firstWaveSeen', when: waveSeen(0) },
    { name: 'secondWaveSeen', when: waveSeen(1) },
    { name: 'holdHalfway', when: after(hold / 2, 'towerHijacked') },
    { name: 'towerWeak', when: towerWeak },
    { name: 'thirdWaveSeen', when: waveSeen(2) },

    // Nothing can lose the mission after the last goal.
    { name: 'towerDestroyed', when: all(towerGone, not(happened('towerHeld'))) },
    { name: 'campLost', when: all(noCampLeft, not(happened('towerHeld'))) },
  ],
};
