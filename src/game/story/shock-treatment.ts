import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { flareValuesOf } from '../economy/flare-strength';
import { buildingsOfOutpost } from '../enemy/guards';
import { sendRaidFromOutpost } from '../enemy/raids';
import { CAMP_MARK, WAITING_PLACES } from '../map/shock-treatment-map';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { type RaidForce, VALUES } from '../values';
import { advances, type Needs, needsToFight } from './advance';
import { campCentreLost, noCampLeft } from './camps';
import { chimeraCame } from './chimeras';
import { cityGoals, lostBeforeFall } from './city-falls';
import type { MissionScript } from './script';
import { cityTriggers, hasRoomFor, shinseiGaveUp } from './shinsei-city';
import { timedFlares } from './timed-flares';
import {
  after,
  all,
  any,
  buildingFinished,
  type Condition,
  flareUnderWay,
  happened,
  justHappened,
  noFlareComing,
  noFlareUnderWay,
  not,
  turnOf,
  unitNear,
} from './triggers';

const { firstFlare, flareInterval, earlyRaid, flareRaid, beastsAfter } = VALUES.shockTreatment;
/** The two parts of the raid that comes with each great flare, which leave one after the other. */
const { tamedBeast = 0, ...ON_FOOT } = flareRaid;
const BEASTS: RaidForce = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0, tamedBeast };
/** From when the camp centre stands to the announcement of the first great flare. */
const FIRST_TOLD = firstFlare - flareValuesOf('great').warning;

/** The guard groups of the city, by the names that the scenario gives them: each way in, and the middle. */
export const WAY_GUARDS = { west: 'northWestWay', east: 'northEastWay' } as const;
export const OFFICE_GUARDS = 'headOffice';
export const CITY_GUARDS = [WAY_GUARDS.west, WAY_GUARDS.east, OFFICE_GUARDS] as const;

/** How near the middle of the shade a unit has to be to have reached it, in tiles. */
const IN_SHADE = 4;
const middleOfTile = ({ x, y }: TilePosition) => ({ x: x + 0.5, y: y + 0.5 });
const WAITING = {
  west: middleOfTile(WAITING_PLACES.west),
  east: middleOfTile(WAITING_PLACES.east),
};

/**
 * The part of the city that the barracks belongs to, which everybody whom Shinsei send comes out of. Without
 * one nobody does.
 */
const barracksPart = (state: MissionState): string | undefined =>
  CITY_GUARDS.find((name) =>
    buildingsOfOutpost(state, name).some(({ type }) => type === 'barracks'),
  );

/** The player has something that a raid can go for. Without it nobody would come out, so nobody may speak of one. */
const raidHasTarget: Condition = (state) =>
  buildingsOf(state, 'blue').some(({ type, finished }) => finished && type !== 'wall');

const canSend = (units: RaidForce): Condition =>
  all(
    not(shinseiGaveUp),
    (state) => barracksPart(state) !== undefined,
    raidHasTarget,
    (state) => hasRoomFor(state, units),
  );

/** Sends a raid out of the city for the building nearest to the player's camp centre, wherever that is by now. */
function sendRaid(state: MissionState, number: number, units: RaidForce): void {
  const outpost = barracksPart(state);
  if (outpost === undefined) return;
  const [camp] = buildingsOf(state, 'blue', 'campCentre');
  sendRaidFromOutpost(state, {
    number,
    units,
    outpost,
    at: camp ? middleOf(camp) : CAMP_MARK,
    targets: [{ building: 'any' }],
  });
}

/** The raid before the first great flare has the number 1. */
const flareRaidNumber = (state: MissionState): number =>
  turnOf(state, 'campDeployed', FIRST_TOLD, flareInterval) + 2;

/** What the player has to make themselves to go on. */
function needsOf(state: MissionState): Needs | null {
  if (shinseiGaveUp(state)) return null;
  // Nobody can construct anything without one, but a mobile camp is still there, or it is lost.
  if (!buildingFinished('campCentre')(state)) return null;
  // Without a pump, because the camp may have no ice in reach: the water is given with the rest.
  return needsToFight(state, ['fuelPlant', 'substrateRefinery', 'barracks']);
}

/** Shock treatment, which is only ever mission 9 (REQ-WAR-012). What is said is in `DIALOGUE`. */
export const SHOCK_TREATMENT_SCRIPT: MissionScript = {
  goals: cityGoals('green', [
    [{ id: 'campDeployed', place: () => CAMP_MARK, done: buildingFinished('campCentre') }],
    [
      {
        id: 'flareAwaited',
        seconds: firstFlare,
        place: () => WAITING.west,
        otherPlaces: () => [WAITING.east],
      },
    ],
  ]),
  lost: lostBeforeFall('green'),
  lastWords: VALUES.headOffice.lastWords,
  triggers: [
    { name: 'missionStarted', when: () => true },
    chimeraCame,
    ...advances(needsOf),

    ...timedFlares({
      since: 'campDeployed',
      first: FIRST_TOLD,
      interval: flareInterval,
      until: 'headOfficeDestroyed',
      strength: 'great',
    }),
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },
    {
      name: 'secondFlareAnnounced',
      when: all(
        justHappened('flareCalled'),
        happened('firstFlareAnnounced'),
        not(justHappened('firstFlareAnnounced')),
      ),
    },
    { name: 'firstFlareStarted', when: flareUnderWay },
    { name: 'firstFlareEnded', when: all(happened('firstFlareStarted'), noFlareUnderWay) },

    {
      name: 'firstRaidSetOut',
      when: all(
        after(earlyRaid.time, 'campDeployed'),
        not(happened('firstFlareAnnounced')),
        canSend(earlyRaid.units),
      ),
      then: (state) => sendRaid(state, 1, earlyRaid.units),
    },
    {
      name: 'flareRaidSent',
      when: all(justHappened('flareCalled'), canSend(flareRaid)),
      until: noFlareComing,
      then: (state) => sendRaid(state, flareRaidNumber(state), ON_FOOT),
    },
    {
      name: 'raidBeastsSent',
      when: all(after(beastsAfter, 'flareRaidSent'), canSend(BEASTS)),
      until: not(happened('flareRaidSent')),
      then: (state) => sendRaid(state, flareRaidNumber(state), BEASTS),
    },
    {
      name: 'firstFlareRaidSetOut',
      when: all(justHappened('flareRaidSent'), justHappened('firstFlareAnnounced')),
    },

    {
      name: 'waitingPlaceReached',
      when: all(
        not(happened('firstFlareStarted')),
        any(unitNear(WAITING.west, IN_SHADE), unitNear(WAITING.east, IN_SHADE)),
      ),
    },
    ...cityTriggers(CITY_GUARDS),

    // Nothing can lose the mission once the city has given up.
    { name: 'campCentreLost', when: all(campCentreLost, not(shinseiGaveUp)) },
    { name: 'missionLost', when: all(noCampLeft, not(shinseiGaveUp)) },
  ],
};
