import { announceFlare, flareStatus, unitsInTheOpen } from '../economy/flares';
import { BEACON, FIRST_SHELTER, PICKUP_POINT, ROVER, SURVEY_TEAM } from '../map/arrival-fee-map';
import { distance } from '../map/map-checks';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { isTileInSight } from '../vision';
import type { MissionScript } from './script';
import { after, type Condition, happened, noFlareUnderWay, unitNear } from './triggers';

const { reached, firstFlareNear, scoutAdvice, roverTalk, beaconTalk } = VALUES.arrivalFee;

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

/**
 * A unit that is on its way is nearer to the pickup point than halfway from the team. One that was
 * left in a shade there doesn't count, because it brings nothing.
 */
const onTheWayBack: Condition = ({ units }) =>
  units.some(
    (unit) =>
      unit.faction === 'blue' &&
      unit.order?.type === 'move' &&
      distance(unit, PICKUP_POINT) <= distance(SURVEY_TEAM, PICKUP_POINT) / 2,
  );

const nearTeam = unitNear(SURVEY_TEAM, reached);

/**
 * Mission 1 of the tutorial, "Arrival fee" (REQ-TUT-002). What is said is in `DIALOGUE`. Only the
 * last goal has a place, because the first two are a search (D-34.16).
 */
export const ARRIVAL_FEE_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'beaconReached', done: unitNear(BEACON, reached) }],
    [
      {
        id: 'teamFound',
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

    // Nobody has to be told to try the wreck who has been there.
    { name: 'roverSeen', when: all(roverInSight, not(happened('teamVisited'))) },
    { name: 'roverReached', when: unitNear(ROVER, reached) },
    {
      name: 'secondFlareCalled',
      // Not before there was time to hear about the beacon and the rover (D-34.13).
      when: all(
        happened('roverReached'),
        after(roverTalk, 'roverSeen'),
        (state) => !happened('beaconReached')(state) || after(beaconTalk, 'beaconReached')(state),
      ),
      then: announceFlare,
    },
    // It waits if the first one isn't over yet, and is spoken of when its own warning starts (D-34.10).
    {
      name: 'secondFlareAnnounced',
      when: all(happened('secondFlareCalled'), happened('firstFlareEnded'), flareComing),
    },

    {
      name: 'halfwayToPickup',
      when: all(happened('teamFound'), not(happened('recorderDelivered')), onTheWayBack),
    },
    { name: 'missionLost', when: all(noUnitLeft, not(happened('recorderDelivered'))) },
  ],
};
