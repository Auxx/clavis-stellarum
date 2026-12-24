import { middleOf } from '../buildings/building';
import { buildingsOf, hasCamp } from '../buildings/queries';
import { announceFlare, flareFactor } from '../economy/flares';
import { fuelBalance, turretsActive } from '../economy/fuel';
import { sendRaidFromEdge } from '../enemy/raids';
import { LARGE_FIELD, ROAD_START, SMALL_FIELD } from '../map/foundation-map';
import { distanceToRect } from '../map/map-checks';
import type { MissionState } from '../mission';
import { type BuildingType, VALUES } from '../values';
import { gatherRound, tileAtIndex } from '../wildlife/harvest-packs';
import { sendFromEdge } from './reinforcements';
import type { MissionScript } from './script';
import {
  after,
  all,
  buildingFinished,
  type Condition,
  flareUnderWay,
  happened,
  justHappened,
  noFlareUnderWay,
  not,
  unitSeen,
} from './triggers';

const { newHarvester, substrateAdvance, flareAtLatest, raidAfterFlare, waves } = VALUES.foundation;

/** How many gun turrets the goal asks for. */
const TURRETS = 2;

/** How many of some kinds of building the player has finished, however many of each. */
const kindsFinished =
  (...types: BuildingType[]) =>
  (state: MissionState) =>
    types.filter((type) => buildingFinished(type)(state)).length;

const turretsFinished = (state: MissionState) =>
  buildingsOf(state, 'blue', 'gunTurret').filter(({ finished }) => finished).length;

const campGone: Condition = (state) => !hasCamp(state, 'blue');

/** The one flare of the mission has come and gone. */
const flareOver: Condition = (state) => state.flaresBegun > 0 && noFlareUnderWay(state);

/** Gun turrets that don't fire for want of fuel. */
const turretsDead: Condition = (state) =>
  turretsFinished(state) > 0 &&
  !turretsActive(fuelBalance(buildingsOf(state, 'blue'), flareFactor(state)));

/** A refinery that nobody brings anything to, because there is no vehicle factory yet. */
const noHarvester: Condition = (state) =>
  buildingFinished('substrateRefinery')(state) &&
  !state.units.some(({ faction, type }) => faction === 'blue' && type === 'harvester');

/** Both waves have come, and nobody of them is left. */
const raidGone: Condition = (state) =>
  happened('secondWaveSetOut')(state) &&
  state.raids.active.every(({ waiting }) => waiting.length === 0) &&
  !state.units.some(({ faction }) => faction === 'red');

/** The player sees a nipper of a pack that harvesting drew, counted from 1, or of a later one. */
const packSeen =
  (number: number): Condition =>
  (state) => {
    const firstId = state.harvestPacks?.firstIds[number - 1];
    if (firstId === undefined) return false;
    return unitSeen(({ type, id }) => type === 'nipper' && id >= firstId)(state);
  };

function sendHarvester(state: MissionState): void {
  // One may still wait for a place out of sight, although the refinery it was for is gone.
  const isOnItsWay = state.arrivals.some(
    ({ faction, units }) => faction === 'blue' && units.includes('harvester'),
  );
  if (isOnItsWay) return;
  const refinery = buildingsOf(state, 'blue', 'substrateRefinery').find(({ finished }) => finished);
  if (!refinery) return;
  const to = middleOf(refinery);
  sendFromEdge(state, { faction: 'blue', units: ['harvester'], edge: 'west', to });
}

/** Sends a wave of the raid down the road (AC-TUT-004.6). */
const sendWave = (index: 0 | 1) => (state: MissionState) =>
  sendRaidFromEdge(state, {
    number: index + 1,
    units: waves[index].units,
    edge: 'east',
    from: ROAD_START,
    targets: [{ building: 'any' }],
  });

/** Has the animals gather round the field that was harvested last. */
function gatherAtField(state: MissionState): void {
  const last = state.harvestPacks?.lastField ?? null;
  const away = (field: typeof SMALL_FIELD) =>
    last === null ? 0 : distanceToRect(tileAtIndex(state, last), field);
  gatherRound(state, away(LARGE_FIELD) < away(SMALL_FIELD) ? LARGE_FIELD : SMALL_FIELD);
}

/** All that the goals ask for, in an order in which it can be constructed. */
const TO_BUILD: readonly BuildingType[] = [
  'fuelPlant',
  'substrateRefinery',
  'waterPump',
  'barracks',
  ...Array<BuildingType>(TURRETS).fill('gunTurret'),
];

/**
 * What the next building for the goals costs, if the player can't pay it and nothing brings in
 * substrate any more. Otherwise 0.
 */
function substrateLacking(state: MissionState): number {
  const own = buildingsOf(state, 'blue');
  const count = (type: BuildingType) => own.filter((building) => building.type === type).length;
  const next = TO_BUILD.find(
    (type, i) => count(type) < TO_BUILD.slice(0, i + 1).filter((other) => other === type).length,
  );
  const cost = next ? VALUES.buildings[next].substrate : 0;
  if (state.resources.blue.substrate >= cost) return 0;
  // One that is still rising will do so soon. A lost harvester is replaced.
  const isHarvesting =
    count('fuelPlant') > 0 &&
    count('substrateRefinery') > 0 &&
    state.map.substrate.some((amount) => amount > 0);
  return isHarvesting ? 0 : cost;
}

/**
 * Mission 3 of the tutorial, "Foundation" (REQ-TUT-004). What is said is in `DIALOGUE`. The flare
 * and the raid come however little the player has built, so that the mission always goes on.
 */
export const FOUNDATION_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'campDeployed', done: buildingFinished('campCentre') }],
    [
      {
        id: 'plantAndRefineryBuilt',
        count: kindsFinished('fuelPlant', 'substrateRefinery'),
        needed: 2,
      },
    ],
    [{ id: 'pumpAndBarracksBuilt', count: kindsFinished('waterPump', 'barracks'), needed: 2 }],
    [{ id: 'turretsBuilt', count: turretsFinished, needed: TURRETS }],
    [{ id: 'flareSurvived', done: flareOver }],
    [{ id: 'raidDefeated', done: raidGone }],
  ],
  lost: campGone,
  triggers: [
    { name: 'missionStarted', when: () => true },
    { name: 'refineryFinished', when: buildingFinished('substrateRefinery') },

    // Both hold again and again, for each harvester that is lost.
    { name: 'onlyHarvesterLost', when: noHarvester, lasting: true },
    {
      name: 'harvesterSent',
      when: after(newHarvester, 'onlyHarvesterLost'),
      lasting: true,
      then: sendHarvester,
    },
    {
      name: 'outOfSubstrate',
      when: all(
        happened('campDeployed'),
        not(happened('turretsBuilt')),
        // So that the wait begins anew after each time, also when it was spent at once.
        not(happened('substrateAdvanced')),
        (state) => substrateLacking(state) > 0,
      ),
      lasting: true,
    },
    {
      name: 'substrateAdvanced',
      when: after(substrateAdvance, 'outOfSubstrate'),
      lasting: true,
      then: (state) => {
        state.resources.blue.substrate = substrateLacking(state);
      },
    },

    { name: 'firstPackSeen', when: packSeen(1) },
    { name: 'thirdPackSeen', when: packSeen(3) },

    {
      name: 'firstFlareAnnounced',
      when: (state) =>
        turretsFinished(state) >= TURRETS || after(flareAtLatest, 'campDeployed')(state),
      then: announceFlare,
    },
    { name: 'turretsStopped', when: all(flareUnderWay, turretsDead) },
    { name: 'flareEnded', when: flareOver },
    // Decided when the flare ends, or turrets built later would be praised for it.
    {
      name: 'flareEndedTurretsRunning',
      when: all(
        justHappened('flareEnded'),
        not(happened('turretsStopped')),
        buildingFinished('gunTurret'),
      ),
    },

    {
      name: 'firstWaveSetOut',
      when: after(raidAfterFlare, 'flareEnded'),
      then: sendWave(0),
    },
    { name: 'firstWaveSeen', when: unitSeen(({ faction }) => faction === 'red') },
    {
      name: 'secondWaveSetOut',
      when: after(waves[1].time, 'firstWaveSetOut'),
      then: sendWave(1),
    },
    { name: 'animalsGathered', when: happened('raidDefeated'), then: gatherAtField },

    { name: 'campLost', when: all(campGone, not(happened('raidDefeated'))) },
  ],
};
