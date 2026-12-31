import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { flareValuesOf } from '../economy/flare-strength';
import { factionFuel, turretsActive } from '../economy/fuel';
import { sendRaidFromOutpost } from '../enemy/raids';
import type { TilePosition } from '../map/map-data';
import {
  CAMP_MARK,
  CITY_PLACES,
  EAST_NEST,
  GARDEN_PLACES,
  WEST_NEST,
} from '../map/through-the-gardens-map';
import type { MissionState } from '../mission';
import { type RaidForce, VALUES } from '../values';
import { advances, isPaid, type Needs, needsToFight } from './advance';
import { campCentreStands, mobileCamps, noCampLeft } from './camps';
import { cityGoals, lostBeforeFall } from './city-falls';
import {
  GARDEN_PACK,
  type GardenWay,
  gardensGoal,
  gardensWithoutCamp,
  gardenTriggers,
} from './gardens';
import { garrisonSeen } from './garrison';
import type { MissionScript } from './script';
import { cityTriggers, hasRoomFor, shinseiGaveUp } from './shinsei-city';
import { timedFlares } from './timed-flares';
import {
  all,
  any,
  buildingFinished,
  buildingLost,
  type Condition,
  every,
  happened,
  not,
  turnOf,
  unitSeen,
} from './triggers';

const { firstRaid, raidInterval, raids, firstFlare, flareInterval } = VALUES.throughTheGardens;

/** The guard group of the head office. It has everything that raids come from, and whoever falls back last joins it. */
const OFFICE = 'city';
/** The parts of the city, by the names of their guard groups. */
export type CityPart = 'cityWest' | 'cityEast' | typeof OFFICE;
/**
 * The tile in the middle of each, measured from the corner of the city. Every building there is within the chase
 * limit of one of them, or nobody would defend it (D-23.5).
 */
export const CITY_PARTS: readonly { name: CityPart; middle: TilePosition }[] = [
  { name: 'cityWest', middle: { x: 12, y: 29 } },
  { name: 'cityEast', middle: { x: 28, y: 28 } },
  { name: OFFICE, middle: { x: 20, y: 13 } },
];
const PART_NAMES = CITY_PARTS.map(({ name }) => name);

/** The nests that the packs for each garden come from in turn, the nearest first. */
const NESTS = {
  first: [EAST_NEST, WEST_NEST],
  second: [WEST_NEST, EAST_NEST],
  third: [EAST_NEST, WEST_NEST],
} as const;

export const GARDEN_WAY: GardenWay = {
  faction: 'green',
  gardens: GARDEN_PLACES.map(({ name }) => ({ name, nests: NESTS[name] })),
  last: OFFICE,
};
const GARDEN_NAMES = GARDEN_PLACES.map(({ name }) => name);

const isHappened = (state: MissionState, name: string) => happened(name)(state);

/** How many gardens the player has taken, in any order. */
const takenCount = (state: MissionState) =>
  GARDEN_NAMES.filter((name) => isHappened(state, `${name}Taken`)).length;
const gardensTaken =
  (count: number): Condition =>
  (state) =>
    takenCount(state) >= count;

/**
 * Who the city sends now: more, the nearer the player has come. A smaller raid comes if Shinsei would have too many
 * units with that one, and undefined is given if none fits. So nobody is spared raids by letting guards go.
 */
const nextRaid = (state: MissionState): RaidForce | undefined =>
  raids
    .slice(0, takenCount(state) + 1)
    .reverse()
    .find((raid) => hasRoomFor(state, raid));

/** The gene clinic of any garden is lost. Also for the dialogue. */
export const clinicLost: Condition = any(
  ...GARDEN_NAMES.map((name) => happened(`${name}ClinicLost`)),
);

/** A garden has lost its gene clinic and isn't taken yet. Also for the dialogue. */
export const gardenWaits: Condition = (state) =>
  GARDEN_NAMES.some(
    (name) => isHappened(state, `${name}ClinicLost`) && !isHappened(state, `${name}Taken`),
  );

/** Somebody is on their way back from a garden that was lost. Also for the dialogue. */
export const guardsFallBack: Condition = ({ units }) =>
  units.some(({ guardPost, health }) => health > 0 && guardPost?.fallingBack !== undefined);

/**
 * An ordinary flare stops Shinsei's gun turrets, with the fuel plants and buildings that they have now
 * (AC-WAR-013.10). Also for the dialogue.
 */
export const flareStopsTurrets: Condition = (state) => {
  const { need } = factionFuel(state, 'green');
  const plants = buildingsOf(state, 'green', 'fuelPlant').filter(({ finished }) => finished);
  const production =
    plants.length *
    VALUES.buildings.fuelPlant.fuelProduced *
    flareValuesOf('ordinary').fuelFraction;
  return !turretsActive({ production, need, efficiency: 0 });
};

/** One is destroyed or hijacked in this tick. What was lost long ago isn't news once fewer gardens need fuel. */
const plantLost: Condition = any(buildingLost('green', 'fuelPlant'), ({ events }) =>
  events.some(
    (event) =>
      event.type === 'hijacked' && event.buildingType === 'fuelPlant' && event.faction === 'blue',
  ),
);

const barracksGone: Condition = (state) => buildingsOf(state, 'green', 'barracks').length === 0;

/** The player sees a nipper of a pack that didn't come for a camp. All others come for harvesters. */
const harvestPackSeen: Condition = (state) => {
  const nippers = new Set(
    state.packs.flatMap(({ name, unitIds }) => (name === GARDEN_PACK ? [] : unitIds)),
  );
  return nippers.size > 0 && unitSeen(({ id }) => nippers.has(id))(state);
};

/** Sends a raid out of the city for the player's camp centre that is nearest to the head office (AC-WAR-013.8). */
function sendRaid(state: MissionState): void {
  const units = nextRaid(state);
  if (!units) return;
  sendRaidFromOutpost(state, {
    number: turnOf(state, 'campDeployed', firstRaid, raidInterval) + 1,
    units,
    outpost: OFFICE,
    at: middleOf({ type: 'headOffice', ...CITY_PLACES.headOffice }),
    targets: [{ building: 'campCentre' }],
    lastTargets: [{ building: 'any' }],
  });
}

/** The player has something that a raid can go for. Without it nobody would come out, so nobody may speak of one. */
const raidHasTarget: Condition = (state) =>
  buildingsOf(state, 'blue').some(({ type, finished }) => finished && type !== 'wall');

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  if (shinseiGaveUp(state)) return null;
  // Nobody can construct anything without one, but a mobile camp is still there, or it is lost.
  if (!buildingFinished('campCentre')(state)) return null;
  // Without a pump, because no camp may have ice in reach: the water is given with the rest.
  const toFight = needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
  if (toFight) return toFight;
  if (gardensWithoutCamp(state, GARDEN_WAY).length === 0 || mobileCamps(state).length > 0) {
    return null;
  }
  return {
    buildings: ['fuelPlant', 'substrateRefinery', 'vehicleFactory'],
    unit: isPaid(state, 'mobileCamp') ? null : 'mobileCamp',
  };
}

/** Through the gardens, which is only ever mission 9 (REQ-WAR-013). What is said is in `DIALOGUE`. */
export const THROUGH_THE_GARDENS_SCRIPT: MissionScript = {
  lastWords: VALUES.headOffice.lastWords,
  goals: cityGoals('green', [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [gardensGoal(GARDEN_WAY)],
  ]),
  lost: lostBeforeFall('green'),
  triggers: [
    { name: 'missionStarted', when: () => true },
    ...advances(needsOf),

    {
      name: 'raidSent',
      when: all(
        every(raidInterval, firstRaid, 'campDeployed'),
        not(shinseiGaveUp),
        not(barracksGone),
        raidHasTarget,
        (state) => nextRaid(state) !== undefined,
      ),
      until: () => true,
      then: sendRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },
    { name: 'barracksLost', when: all(barracksGone, not(shinseiGaveUp)) },

    ...timedFlares({
      since: 'campDeployed',
      first: firstFlare,
      interval: flareInterval,
      until: 'headOfficeDestroyed',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    { name: 'firstPackSeen', when: harvestPackSeen },
    { name: 'slabSeen', when: unitSeen(({ type }) => type === 'slab') },
    {
      name: 'gardenSeen',
      when: garrisonSeen(GARDEN_NAMES),
    },

    ...gardenTriggers(GARDEN_WAY),
    { name: 'guardsFellBack', when: guardsFallBack },
    { name: 'clinicLostFirst', when: all(gardenWaits, not(shinseiGaveUp)) },
    { name: 'oneGardenTaken', when: gardensTaken(1) },
    { name: 'twoGardensTaken', when: gardensTaken(2) },

    { name: 'plantLost', when: all(plantLost, not(flareStopsTurrets), not(shinseiGaveUp)) },
    ...cityTriggers(PART_NAMES),

    {
      name: 'campCentreLost',
      when: all(buildingLost('blue', 'campCentre'), campCentreStands, not(shinseiGaveUp)),
    },
    // Nothing can lose the mission once the city has given up.
    { name: 'missionLost', when: all(noCampLeft, not(shinseiGaveUp)) },
  ],
};
