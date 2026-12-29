import { buildingHealthOf } from '../bonuses';
import { type Building, middleOf } from '../buildings/building';
import { buildingsOf, destroyedHubBuilding } from '../buildings/queries';
import { HUB_BUILDINGS } from '../campaign/visit';
import { weaponOf } from '../combat/weapons';
import { sendRaidFromEdge, shareOf } from '../enemy/raids';
import { DISPATCH_TOWER } from '../map/run-on-the-bank-map';
import type { MissionState } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import { mutate } from '../units/living';
import { type UnitType, VALUES } from '../values';
import { advances, type Needs } from './advance';
import { mobileCamps } from './camps';
import { newMeans } from './new-means';
import { type MapEdge, sendFromEdge } from './reinforcements';
import type { MissionScript } from './script';
import { timedFlares } from './timed-flares';
import {
  after,
  all,
  buildingFinished,
  type Condition,
  happened,
  not,
  type Trigger,
  unitSeen,
} from './triggers';

const { prepare, harderPrepare, waves, harderWaves, chimeraMutations, firstFlare, flareInterval } =
  VALUES.runOnTheBank;

/** What happens when each wave sets out. Only the harder version has the last. */
const SET_OUT = [
  'firstWaveSetOut',
  'secondWaveSetOut',
  'thirdWaveSetOut',
  'fourthWaveSetOut',
  'fifthWaveSetOut',
  'sixthWaveSetOut',
] as const;
/** Where each wave comes from (AC-WAR-003.5, AC-WAR-010.1). */
const EDGES: readonly (readonly MapEdge[])[] = [
  ['east'],
  ['south'],
  ['east'],
  ['east', 'south'],
  ['east'],
];
const HARDER_EDGES: typeof EDGES = [
  ['east'],
  ['south'],
  ['east', 'south'],
  ['east'],
  ['east', 'south'],
  ['east', 'south'],
];
const wavesOf = ({ harder }: MissionState) => (harder ? harderWaves : waves);

const TOWER_MIDDLE = middleOf({ type: 'dispatchTower', ...DISPATCH_TOWER });
const TOWER: readonly RaidTarget[] = [{ building: 'dispatchTower' }];
const CITY: readonly RaidTarget[] = HUB_BUILDINGS.map((building) => ({ building }));
/** Who comes by the road when nobody is left who can fight and nothing can make anybody. */
const HELP: readonly UnitType[] = ['rocketInfantry', 'rocketInfantry'];

const towerOf = (state: MissionState): Building | undefined =>
  buildingsOf(state, 'blue', 'dispatchTower')[0];
const towerGone: Condition = (state) => towerOf(state) === undefined;

/** The Dispatch tower has less than half its health. Also for the dialogue, until it is repaired. */
export const dispatchTowerWeak: Condition = (state) => {
  const tower = towerOf(state);
  return tower !== undefined && tower.health < buildingHealthOf(state, tower.type, 'blue') / 2;
};

/**
 * Sends a wave of Shinsei's. Each goes for another of the hub buildings that stand, in turn, and the
 * last for the Dispatch tower, as all do once no hub building is left (AC-WAR-003.6).
 */
function sendWave(state: MissionState, index: number): void {
  const wave = wavesOf(state)[index];
  const edges = (state.harder ? HARDER_EDGES : EDGES)[index];
  const tower = towerOf(state);
  if (!wave || !edges || !tower) return;
  const isLast = index === wavesOf(state).length - 1;
  const city = isLast ? [] : HUB_BUILDINGS.flatMap((type) => buildingsOf(state, 'blue', type));
  edges.forEach((edge, part) =>
    sendRaidFromEdge(state, {
      number: index + 1,
      faction: 'green',
      units: shareOf(wave.units, part, edges.length),
      edge,
      at: city[(index + part) % city.length] ?? tower,
      targets: isLast ? TOWER : CITY,
      lastTargets: TOWER,
    }),
  );
}

/** How many waves have come of which nobody is left. */
const wavesBeaten = (state: MissionState): number =>
  SET_OUT.filter(
    (name, index) =>
      happened(name)(state) && state.raids.active.every((raid) => raid.number !== index + 1),
  ).length;

/** The chimeras that came just now, which don't have their mutations yet. */
const newChimeras = ({ units }: MissionState) =>
  units.filter(({ type, living }) => type === 'chimera' && living?.mutations.length === 0);

const chimeraSeen: Condition = unitSeen(({ type }) => type === 'chimera');
/** The one of the last wave is seen, and the player had seen the first before that wave set out (AC-WAR-010.2). */
const secondChimeraSeen: Condition = (state) => {
  const first = state.story?.happened['chimeraSeen'] ?? null;
  const last = state.story?.happened['sixthWaveSetOut'] ?? null;
  if (first === null || last === null || first > last) return false;
  const inLast = state.raids.active
    .filter(({ number }) => number === SET_OUT.length)
    .flatMap(({ unitIds }) => unitIds);
  return unitSeen(({ type, id }) => type === 'chimera' && inLast.includes(id))(state);
};

/** A living unit of Shinsei's gets health back where the player sees it. */
const healingSeen: Condition = unitSeen(({ living }) => living?.healing === true);

const hubBuildingLost: Condition = ({ events }) =>
  events.some((event) => destroyedHubBuilding(event) !== undefined);

/** The player has a camp centre, also one that is still rising. Also for the dialogue. */
export const campCentreStands: Condition = (state) =>
  buildingsOf(state, 'blue', 'campCentre').length > 0;

/** The last camp centre of the player's was destroyed in this tick. */
const campCentreLost: Condition = (state) =>
  !campCentreStands(state) &&
  state.events.some(
    (event) =>
      event.type === 'destroyed' &&
      event.kind === 'building' &&
      event.faction === 'blue' &&
      event.buildingType === 'campCentre',
  );

/** Nobody is left who can fight where they are needed, which a deployed mech can't. */
const nobodyCanFight: Condition = ({ units }) =>
  !units.some((unit) => unit.faction === 'blue' && weaponOf(unit) !== null && !unit.deployed);

/** The player can make units, or get to a camp centre that can construct what makes them. */
const canMakeUnits: Condition = (state) =>
  buildingFinished('campCentre')(state) ||
  mobileCamps(state).length > 0 ||
  (buildingFinished('barracks')(state) && buildingFinished('fuelPlant')(state));

/** What it takes to have somebody who can fight (AC-WAR-003.7). */
function needsOf(state: MissionState): Needs | null {
  if (happened('cityHeld')(state) || !nobodyCanFight(state)) return null;
  const isPaid = buildingsOf(state, 'blue').some(({ production }) =>
    production?.queue.some((unit) => unit === 'rifleInfantry' || unit === 'rocketInfantry'),
  );
  const unit = isPaid ? null : 'rocketInfantry';
  if (buildingFinished('campCentre')(state)) {
    return { buildings: ['fuelPlant', 'substrateRefinery', 'waterPump', 'barracks'], unit };
  }
  // Nothing can be constructed without a camp centre, but a barracks still makes infantry.
  return buildingFinished('barracks')(state) && buildingFinished('fuelPlant')(state)
    ? { buildings: [], unit }
    : null;
}

/** Without a camp centre and a barracks, money is of no use, so somebody comes instead. */
const isHelpless: Condition = all(
  not(happened('cityHeld')),
  nobodyCanFight,
  not(canMakeUnits),
  ({ arrivals }) => arrivals.every(({ faction }) => faction !== 'blue'),
);
const help: readonly Trigger[] = [
  { name: 'helpless', when: isHelpless, until: not(isHelpless) },
  {
    name: 'helpSent',
    when: after(VALUES.encirclement.advance, 'helpless'),
    until: not(happened('helpless')),
    then: (state) =>
      sendFromEdge(state, { faction: 'blue', units: HELP, edge: 'west', to: TOWER_MIDDLE }),
  },
];

/**
 * Run on the bank, which is mission 6 or 7 (REQ-WAR-003) or, harder, mission 7 or 8 (REQ-WAR-010). What is said
 * is in `DIALOGUE`. Both versions follow this script, and what differs is asked of the state.
 */
export const RUN_ON_THE_BANK_SCRIPT: MissionScript = {
  goals: [
    [
      {
        id: 'cityPrepared',
        seconds: ({ harder }) => (harder ? harderPrepare : prepare),
        canEnd: true,
      },
    ],
    [
      {
        id: 'cityHeld',
        place: (state) => (towerGone(state) ? null : TOWER_MIDDLE),
        count: wavesBeaten,
        needed: (state) => wavesOf(state).length,
      },
    ],
  ],
  // And in no other way (AC-WAR-003.7).
  lost: towerGone,
  triggers: [
    { name: 'missionStarted', when: () => true },
    ...newMeans(buildingFinished('vehicleFactory')),

    ...SET_OUT.map((name, index) => ({
      name,
      when: (state: MissionState) => {
        const wave = wavesOf(state)[index];
        return wave !== undefined && after(wave.time, 'cityPrepared')(state);
      },
      then: (state: MissionState) => sendWave(state, index),
    })),
    {
      name: 'chimeraCame',
      when: (state) => newChimeras(state).length > 0,
      // Again for the next one, which the harder version has.
      until: () => true,
      then: (state) => {
        for (const unit of newChimeras(state)) {
          for (const mutation of chimeraMutations) mutate(state, unit, mutation);
        }
      },
    },

    ...timedFlares({
      since: 'missionStarted',
      first: firstFlare,
      interval: flareInterval,
      until: 'cityHeld',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    { name: 'beastSeen', when: unitSeen(({ type }) => type === 'tamedBeast') },
    { name: 'healingSeen', when: healingSeen },
    { name: 'chimeraSeen', when: chimeraSeen },
    { name: 'secondChimeraSeen', when: secondChimeraSeen },
    { name: 'hubBuildingLost', when: hubBuildingLost },
    { name: 'campCentreLost', when: campCentreLost },
    { name: 'towerWeak', when: dispatchTowerWeak },
    ...advances(needsOf),
    ...help,

    // Nothing can lose the mission after the last goal.
    { name: 'towerDestroyed', when: all(towerGone, not(happened('cityHeld'))) },
  ],
};
