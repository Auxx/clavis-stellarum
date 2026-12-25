import { type Building, middleOf } from '../buildings/building';
import { buildingsOf, hasCamp } from '../buildings/queries';
import { announceFlare, unitsInTheOpen } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { sendRaidFromEdge } from '../enemy/raids';
import { EAST_SITE, WEST_CAMP } from '../map/hot-edge-map';
import { distance } from '../map/map-checks';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { advances, type Needs } from './advance';
import { sendFromEdge } from './reinforcements';
import type { MissionScript } from './script';
import {
  after,
  all,
  buildingFinished,
  type Condition,
  every,
  flareUnderWay,
  happened,
  justHappened,
  noFlareUnderWay,
  not,
  unitSeen,
} from './triggers';

const { firstFlare, flareInterval, siteNear, siteRange, raidDelay, wave, harderWave } =
  VALUES.hotEdge;

/** The guard groups of El Mandato, by the names that the scenario gives them. */
export const OUTPOST_GUARDS = 'outpost';
export const SHELTER_GUARDS = ['northShelter', 'eastShelter'] as const;

const isAtSite = (centre: Building) => distance(middleOf(centre), EAST_SITE) <= siteRange;
/** The player's camp centres at the east site, or everywhere else. */
const centres = (state: MissionState, where: 'site' | 'elsewhere') =>
  buildingsOf(state, 'blue', 'campCentre').filter(
    (centre) => isAtSite(centre) === (where === 'site'),
  );
const stands =
  (where: 'site' | 'elsewhere'): Condition =>
  (state) =>
    centres(state, where).some(({ finished }) => finished);
/** Also for the dialogue, which then says nothing any more about one that was lost. */
export const bothCampsStand: Condition = all(stands('site'), stands('elsewhere'));

const mobileCamps = ({ units }: MissionState) =>
  units.filter(({ faction, type }) => faction === 'blue' && type === 'mobileCamp');
/** A mobile camp of the player that hasn't come in from the edge yet. */
const campComing: Condition = ({ arrivals }) =>
  arrivals.some(({ faction, units }) => faction === 'blue' && units.includes('mobileCamp'));

/** Any mobile camp counts, and also one that has deployed there already (AC-TUT-001.4). */
const siteReached: Condition = (state) =>
  centres(state, 'site').length > 0 ||
  mobileCamps(state).some((camp) => distance(camp, EAST_SITE) <= siteNear);

/**
 * Also with a mobile camp in the making that never gets done: without a camp centre nobody can construct
 * the fuel plant that the factory needs.
 */
const campsGone: Condition = (state) => {
  if (campComing(state)) return false;
  if (!hasCamp(state, 'blue')) return true;
  return (
    buildingsOf(state, 'blue', 'campCentre').length === 0 &&
    mobileCamps(state).length === 0 &&
    !buildingFinished('fuelPlant')(state)
  );
};

const kindsFinished = (state: MissionState) =>
  (['barracks', 'vehicleFactory'] as const).filter((type) => buildingFinished(type)(state)).length;

/** The guards and buildings that are left of some of El Mandato's groups. */
const guardsOf = ({ units }: MissionState, groups: readonly string[]): Unit[] =>
  units.filter(({ guardPost }) => guardPost && groups.includes(guardPost.group));
const garrisonOf = (state: MissionState, groups: readonly string[]): (Unit | Building)[] => [
  ...guardsOf(state, groups),
  ...groups.flatMap((name) => buildingsOfOutpost(state, name)),
];
const garrisonSeen =
  (groups: readonly string[]): Condition =>
  (state) =>
    garrisonOf(state, groups).some((one) => canSee(state, 'blue', one));

/** The outpost fires at somebody, or somebody at the outpost. */
const outpostFights: Condition = (state) => {
  const shots = state.events.filter((event) => event.type === 'fired');
  if (shots.length === 0) return false;
  const ids = new Set(garrisonOf(state, [OUTPOST_GUARDS]).map(({ id }) => id));
  return shots.some(({ shooterId, targetId }) => ids.has(shooterId) || ids.has(targetId));
};

/** The last mobile camp of the player was destroyed in this tick. */
const lastMobileCampLost: Condition = (state) =>
  state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'unit' &&
      event.faction === 'blue' &&
      event.unitType === 'mobileCamp',
  ) &&
  mobileCamps(state).length === 0 &&
  !campComing(state);

/** One of the player's camp centres was destroyed in this tick. */
const centreLost: Condition = (state) =>
  state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'building' &&
      event.faction === 'blue' &&
      event.buildingType === 'campCentre',
  );

const raiderSeen: Condition = (state) => {
  const raiders = new Set(state.raids.active.flatMap(({ unitIds }) => unitIds));
  return unitSeen(({ id }) => raiders.has(id))(state);
};
/** Everybody has come, and nobody of them is left. */
const raidGone: Condition = (state) =>
  happened('firstWaveSetOut')(state) && state.raids.active.length === 0;

/**
 * Sends a wave to each camp, both at once. A camp centre that is missing just then is
 * replaced by the place where it should be, for the nearest building to it.
 */
function sendRaid(state: MissionState): void {
  const units = state.harder ? harderWave : wave;
  const at = [centres(state, 'elsewhere')[0] ?? WEST_CAMP, centres(state, 'site')[0] ?? EAST_SITE];
  at.forEach((camp, index) =>
    sendRaidFromEdge(state, {
      number: index + 1,
      units,
      edge: 'south',
      at: camp,
      targets: [{ building: 'any' }],
    }),
  );
}

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  // Nobody can construct anything without a camp centre, but a mobile camp is still there.
  if (!buildingFinished('campCentre')(state) || happened('raidDefeated')(state)) return null;
  if (!happened('barracksAndFactoryBuilt')(state)) {
    return {
      buildings: ['fuelPlant', 'substrateRefinery', 'barracks', 'vehicleFactory'],
      unit: null,
    };
  }
  const enough = happened('secondCampDeployed')(state)
    ? centres(state, 'site').length > 0 && centres(state, 'elsewhere').length > 0
    : centres(state, 'site').length > 0;
  if (enough || mobileCamps(state).length > 0 || campComing(state)) return null;
  const isPaid = buildingsOf(state, 'blue').some(({ production }) =>
    production?.queue.includes('mobileCamp'),
  );
  return {
    buildings: ['fuelPlant', 'substrateRefinery', 'vehicleFactory'],
    unit: isPaid ? null : 'mobileCamp',
  };
}

/**
 * The hot edge, which is mission 4 or, harder, mission 5 (REQ-ENC-002). What is said is in
 * `DIALOGUE`. Both versions follow this script. What only the harder one has is asked of the state,
 * which never has it in the other.
 */
export const HOT_EDGE_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', done: buildingFinished('campCentre') }],
    [{ id: 'barracksAndFactoryBuilt', count: kindsFinished, needed: 2 }],
    [{ id: 'siteReached', place: () => EAST_SITE, done: siteReached }],
    [{ id: 'secondCampDeployed', place: () => EAST_SITE, done: stands('site') }],
    [
      {
        id: 'raidDefeated',
        // Where a camp centre has to be replaced.
        place: (state) =>
          !stands('site')(state) ? EAST_SITE : !stands('elsewhere')(state) ? WEST_CAMP : null,
        done: all(raidGone, bothCampsStand),
      },
    ],
  ],
  lost: campsGone,
  triggers: [
    { name: 'missionStarted', when: () => true },
    {
      name: 'secondCampSent',
      when: happened('barracksAndFactoryBuilt'),
      then: (state) =>
        sendFromEdge(state, {
          faction: 'blue',
          units: ['mobileCamp'],
          edge: 'west',
          to: WEST_CAMP,
        }),
    },

    // One after another while the camp is on its way.
    {
      name: 'flareCalled',
      when: all(
        not(happened('siteReached')),
        every(flareInterval, firstFlare, 'barracksAndFactoryBuilt'),
      ),
      until: () => true,
      then: announceFlare,
    },
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },
    { name: 'firstFlareStarted', when: flareUnderWay },
    {
      name: 'firstFlareStartedUnitInOpen',
      when: all(justHappened('firstFlareStarted'), (state) => unitsInTheOpen(state, 'blue') > 0),
    },
    { name: 'firstFlareEnded', when: all(happened('firstFlareStarted'), noFlareUnderWay) },

    { name: 'outpostSeen', when: garrisonSeen([OUTPOST_GUARDS]) },
    { name: 'outpostFought', when: outpostFights },
    {
      name: 'outpostGuardsDestroyed',
      when: (state) => guardsOf(state, [OUTPOST_GUARDS]).length === 0,
    },
    { name: 'heldShelterSeen', when: garrisonSeen(SHELTER_GUARDS) },
    {
      name: 'heldSheltersTaken',
      when: (state) => state.harder && garrisonOf(state, SHELTER_GUARDS).length === 0,
    },

    {
      name: 'secondCampLost',
      when: all(
        happened('secondCampSent'),
        not(happened('secondCampDeployed')),
        // One that is still rising there isn't lost.
        (state) => centres(state, 'site').length === 0,
        lastMobileCampLost,
      ),
    },
    ...advances(needsOf),

    {
      name: 'firstWaveSetOut',
      when: after(raidDelay, 'secondCampDeployed'),
      then: sendRaid,
    },
    { name: 'firstWaveSeen', when: raiderSeen },
    {
      name: 'campCentreLost',
      when: all(happened('secondCampDeployed'), not(happened('raidDefeated')), centreLost),
    },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(campsGone, not(happened('raidDefeated'))) },
  ],
};
