import { type Building, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { buildingsOfOutpost } from '../enemy/guards';
import { CAMP_MARK, type Deposit, DEPOSITS } from '../map/hostile-takeover-map';
import { distanceToRect } from '../map/map-checks';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { advances, isPaid, type Needs, needsToFight } from './advance';
import { mobileCamps, noCampLeft } from './camps';
import { reachesIce } from './dark-edge';
import { newMeans } from './new-means';
import type { MissionScript } from './script';
import {
  CAMP_GUARDS,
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
  lastBotLost,
  not,
  repairBots,
  type Trigger,
  turnOf,
  unitSeen,
} from './triggers';

const {
  firstRaid,
  raidInterval,
  raid,
  harderRaid,
  mutatedFrom,
  harderMutatedFrom,
  takeBackDelay,
  takeBack,
  harderTakeBack,
  waveTimes,
  wave,
  harderWave,
  firstFlare,
  flareInterval,
} = VALUES.hostileTakeover;

/** How many gene clinics the harder version has at the start: at two pumps and in the camp (AC-WAR-009.1). */
const CLINICS_HARDER = 3;

/** The guard group of a pump, by the name that the scenario gives it. */
export const guardsOfPump = ({ name }: Pick<Deposit, 'name'>): string => `${name}Pump`;

const isOn = ({ ice }: Deposit, building: Pick<Building, 'x' | 'y'>) =>
  distanceToRect(building, ice) === 0;
const pumpsOn = (state: MissionState, deposit: Deposit, faction: 'blue' | 'green') =>
  buildingsOf(state, faction, 'waterPump').filter((pump) => isOn(deposit, pump));
/** A finished pump of the player's stands there, hijacked or constructed (AC-WAR-002.5). */
const isTaken = (state: MissionState, deposit: Deposit) =>
  pumpsOn(state, deposit, 'blue').some(({ finished }) => finished);
const depositsLeft = (state: MissionState): Deposit[] =>
  DEPOSITS.filter((deposit) => !isTaken(state, deposit));

/** Where a pump is to be taken over, or constructed once Shinsei's is gone. */
function placeAt(state: MissionState, deposit: Deposit) {
  const [pump] = pumpsOn(state, deposit, 'green');
  return middleOf(pump ?? { type: 'waterPump', ...deposit.pump });
}
const placesLeft = (state: MissionState) =>
  depositsLeft(state).map((deposit) => placeAt(state, deposit));

const clinicsOf = (state: MissionState) => buildingsOf(state, 'green', 'geneClinic');
/** The one in Shinsei's camp is gone, which is the one that changes the raids (AC-WAR-009.2). */
const campClinicLost: Condition = (state) =>
  buildingsOfOutpost(state, CAMP_GUARDS).every(({ type }) => type !== 'geneClinic');
const isHarder: Condition = ({ harder }) => harder;

/** Sends a raid out of Shinsei's camp, for the building nearest to the camp centre (AC-WAR-002.7). */
function sendRaid(state: MissionState): void {
  const number = turnOf(state, 'campDeployed', firstRaid, raidInterval) + 1;
  sendCampRaid(state, CAMP_MARK, {
    number,
    units: state.harder ? harderRaid : raid,
    mutates: number >= (state.harder ? harderMutatedFrom : mutatedFrom),
  });
}

/**
 * Sends the units that are to destroy the pump which was hijacked, unless it is gone already. One that
 * the player constructed in its place has a camp that it belongs to (D-56.27).
 */
function sendForPump(state: MissionState, deposit: Deposit): void {
  const pump = pumpsOn(state, deposit, 'blue').find(({ campId }) => campId === undefined);
  if (!pump) return;
  sendFromCamp(state, { number: 1, units: state.harder ? harderTakeBack : takeBack, at: pump });
}

/** For each pump, that the player hijacked it, and who comes for it after that (AC-WAR-002.6). */
const hijackings = DEPOSITS.flatMap((deposit): Trigger[] => [
  {
    name: `${deposit.name}PumpHijacked`,
    when: ({ events }) =>
      events.some(
        (event) =>
          event.type === 'hijacked' &&
          event.faction === 'blue' &&
          event.buildingType === 'waterPump' &&
          isOn(deposit, { x: Math.floor(event.x), y: Math.floor(event.y) }),
      ),
  },
  {
    name: `${deposit.name}PumpVisited`,
    when: after(takeBackDelay, `${deposit.name}PumpHijacked`),
    then: (state) => sendForPump(state, deposit),
  },
]);

/** Both have come, and nobody of them is left. */
const wavesBeaten: Condition = (state) =>
  happened('secondWaveSetOut')(state) && edgeAttacks(state).length === 0;

/** The player sees a nipper. All that there are come for harvesters. */
const packSeen = unitSeen(({ type }) => type === 'nipper');

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  // Nobody can construct anything without a camp centre, but a mobile camp is still there.
  if (!buildingFinished('campCentre')(state) || happened('counterAttackBeaten')(state)) return null;
  const fromFactory = (unit: 'repairBot' | 'mobileCamp' | null): Needs => ({
    buildings: ['fuelPlant', 'substrateRefinery', 'vehicleFactory'],
    unit: unit && !isPaid(state, unit) ? unit : null,
  });
  if (!happened('pumpsTaken')(state)) {
    const left = depositsLeft(state);
    if (left.some((deposit) => pumpsOn(state, deposit, 'green').length > 0)) {
      if (repairBots(state).length === 0) return fromFactory('repairBot');
    } else if (left.length > 0) {
      // Only deposits are left whose pump was destroyed, and needs another (AC-WAR-002.5).
      const centres = buildingsOf(state, 'blue', 'campCentre');
      const reached = left.filter(({ ice }) =>
        centres.some((centre) => reachesIce(state.map, centre, ice)),
      );
      if (reached.length > 0) {
        const own = buildingsOf(state, 'blue', 'waterPump').length;
        const isRising = reached.some((deposit) => pumpsOn(state, deposit, 'blue').length > 0);
        return {
          buildings: [
            'fuelPlant',
            'substrateRefinery',
            ...Array<'waterPump'>(isRising ? own : own + 1).fill('waterPump'),
          ],
          unit: null,
        };
      }
      if (mobileCamps(state).length === 0) return fromFactory('mobileCamp');
    }
  }
  if (!happened('factoryBuilt')(state)) return fromFactory(null);
  // Without a pump, because there is no ice near the camp: the water is given with the rest.
  return needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
}

/**
 * Hostile takeover, which is mission 6 (REQ-WAR-002) or, harder, mission 7 (REQ-WAR-009). What is said is
 * in `DIALOGUE`. Both versions follow this script. What only the harder one has is asked of the state.
 */
export const HOSTILE_TAKEOVER_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [{ id: 'factoryBuilt', done: buildingFinished('vehicleFactory') }],
    [
      {
        id: 'pumpsTaken',
        place: (state) => placesLeft(state)[0] ?? null,
        otherPlaces: (state) => placesLeft(state).slice(1),
        count: (state) => DEPOSITS.length - depositsLeft(state).length,
        needed: DEPOSITS.length,
      },
    ],
    [
      {
        id: 'counterAttackBeaten',
        // What has to stand at the end.
        place: (state) => {
          const [camp] = buildingsOf(state, 'blue', 'campCentre');
          return camp ? middleOf(camp) : null;
        },
        done: all(wavesBeaten, buildingFinished('campCentre')),
      },
    ],
  ],
  lost: noCampLeft,
  triggers: [
    { name: 'missionStarted', when: () => true },
    ...newMeans(happened('factoryBuilt')),
    ...hijackings,
    {
      name: 'firstPumpHijacked',
      when: any(...DEPOSITS.map(({ name }) => happened(`${name}PumpHijacked`))),
    },
    { name: 'pumpLost', when: all(not(happened('pumpsTaken')), buildingLost('blue', 'waterPump')) },
    { name: 'lastBotLost', when: all(not(happened('pumpsTaken')), lastBotLost) },
    ...advances(needsOf),

    {
      name: 'raidSent',
      when: all(
        every(raidInterval, firstRaid, 'campDeployed'),
        not(happened('counterAttackBeaten')),
        campSendsUnits,
      ),
      until: () => true,
      then: sendRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'counterAttackBeaten',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    { name: 'firstPackSeen', when: packSeen },
    { name: 'beastSeen', when: unitSeen(({ type }) => type === 'tamedBeast') },
    { name: 'healingSeen', when: unitSeen(({ living }) => living?.healing === true) },
    {
      name: 'mutantSeen',
      when: unitSeen(({ living }) => living !== undefined && living.mutations.length > 0),
    },
    {
      name: 'clinicSeen',
      when: (state) => clinicsOf(state).some((clinic) => canSee(state, 'blue', clinic)),
    },
    {
      name: 'firstClinicLost',
      when: all(
        isHarder,
        (state) => clinicsOf(state).length > 0,
        (state) => clinicsOf(state).length < CLINICS_HARDER,
      ),
    },
    { name: 'campClinicLost', when: all(isHarder, campClinicLost) },
    { name: 'clinicLost', when: (state) => clinicsOf(state).length === 0 },
    { name: 'shinseiCentreDestroyed', when: buildingLost('green', 'campCentre') },

    ...waveTimes.map((time, index) => ({
      name: index === 0 ? 'firstWaveSetOut' : 'secondWaveSetOut',
      when: after(time, 'pumpsTaken'),
      // From the edge, so that they come without Shinsei's camp too (AC-WAR-002.9).
      then: (state: MissionState) =>
        sendEdgeAttack(state, CAMP_MARK, {
          number: index + 1,
          units: state.harder ? harderWave : wave,
        }),
    })),
    { name: 'firstWaveSeen', when: edgeAttackSeen },
    {
      name: 'campCentreLost',
      when: all(
        happened('pumpsTaken'),
        not(happened('counterAttackBeaten')),
        buildingLost('blue', 'campCentre'),
        (state) => buildingsOf(state, 'blue', 'campCentre').length === 0,
      ),
    },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(noCampLeft, not(happened('counterAttackBeaten'))) },
  ],
};
