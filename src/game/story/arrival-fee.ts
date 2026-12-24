import { announceFlare, flareStatus, unitsInTheOpen } from '../economy/flares';
import { BEACON, FIRST_SHELTER, PICKUP_POINT, ROVER, SURVEY_TEAM } from '../map/arrival-fee-map';
import { distance } from '../map/map-checks';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { isTileInSight } from '../vision';
import type { MissionScript } from './script';
import { after, type Condition, happened, noFlareUnderWay, unitNear } from './triggers';

const { reached, firstFlareNear, scoutAdvice, roverTalk } = VALUES.arrivalFee;

const flareComing: Condition = (state) => flareStatus(state).phase === 'coming';
const flareUnderWay: Condition = (state) => flareStatus(state).phase === 'under way';
const everyUnitInShade: Condition = (state) => unitsInTheOpen(state, 'blue') === 0;
const noUnitLeft: Condition = ({ units }) => !units.some(({ faction }) => faction === 'blue');
const roverInSight: Condition = (state) =>
  isTileInSight(state, 'blue', Math.floor(ROVER.x), Math.floor(ROVER.y));

/** All of these are true. Asked in this order, and not further than the first that isn't. */
const all =
  (...conditions: Condition[]): Condition =>
  (state: MissionState) =>
    conditions.every((condition) => condition(state));
const not =
  (condition: Condition): Condition =>
  (state) =>
    !condition(state);

const nearTeam = unitNear(SURVEY_TEAM, reached);

/** Mission 1 of the tutorial, "Arrival fee" (REQ-TUT-002). What is said is in `DIALOGUE`. */
export const ARRIVAL_FEE_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'beaconReached', place: () => BEACON, done: unitNear(BEACON, reached) }],
    [
      {
        id: 'teamFound',
        place: () => SURVEY_TEAM,
        // Someone may have been there before the beacon was reached (AC-TUT-001.4).
        done: (state) => nearTeam(state) || happened('teamVisited')(state),
      },
    ],
    [
      {
        id: 'recorderDelivered',
        place: () => PICKUP_POINT,
        done: unitNear(PICKUP_POINT, reached),
      },
    ],
  ],
  lost: noUnitLeft,
  triggers: [
    { name: 'missionStarted', when: () => true },
    { name: 'scoutAdvised', when: after(scoutAdvice, 'missionStarted') },
    { name: 'teamVisited', when: nearTeam },

    // Every way leads past the first overhang, so this flare always comes, and comes first.
    {
      name: 'firstFlareAnnounced',
      when: unitNear(FIRST_SHELTER, firstFlareNear),
      then: announceFlare,
    },
    // Decided in the tick the flare starts, so only one of these two ever happens.
    {
      name: 'firstFlareStartedAllInShade',
      when: all(flareUnderWay, not(happened('firstFlareStartedUnitInOpen')), everyUnitInShade),
    },
    {
      name: 'firstFlareStartedUnitInOpen',
      when: all(flareUnderWay, not(happened('firstFlareStartedAllInShade'))),
    },
    {
      name: 'firstFlareEnded',
      when: (state) =>
        noFlareUnderWay(state) &&
        (happened('firstFlareStartedAllInShade')(state) ||
          happened('firstFlareStartedUnitInOpen')(state)),
    },

    { name: 'roverSeen', when: roverInSight },
    { name: 'roverReached', when: unitNear(ROVER, reached) },
    {
      name: 'secondFlareCalled',
      when: all(happened('roverReached'), after(roverTalk, 'roverSeen')),
      then: announceFlare,
    },
    // It waits if the first one isn't over yet, and is spoken of when its own warning starts (D-34.10).
    {
      name: 'secondFlareAnnounced',
      when: all(happened('secondFlareCalled'), happened('firstFlareEnded'), flareComing),
    },

    {
      name: 'halfwayToPickup',
      when: all(
        happened('teamFound'),
        not(happened('recorderDelivered')),
        unitNear(PICKUP_POINT, distance(SURVEY_TEAM, PICKUP_POINT) / 2),
      ),
    },
    { name: 'missionLost', when: all(noUnitLeft, not(happened('recorderDelivered'))) },
  ],
};
