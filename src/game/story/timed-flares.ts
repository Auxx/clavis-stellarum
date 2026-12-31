import { type FlareStrength, flareValuesOf } from '../economy/flare-strength';
import { isTimeToTell, tellOfFlare } from '../economy/flare-warnings';
import { dropFlare, planFlare } from '../economy/flares';
import { after, all, type Condition, every, happened, not, type Trigger } from './triggers';

interface TimedFlares {
  /** The goal or trigger that the times are counted from. */
  since: string;
  /** From then until the player is told of the first flare without a radar, in seconds. */
  first: number;
  /** From one flare to the next, in seconds. */
  interval: number;
  /** The goal after which no more are announced. */
  until: string;
  /** How strong they are. Ordinary if left out. */
  strength?: FlareStrength;
}

/** A flare is planned that the player doesn't know of. */
const flareUntold: Condition = ({ flare }) => flare !== null && !flare.told;

/**
 * The triggers for flares that come by time. Each is planned as long ahead as a radar can warn of
 * it, and `flareCalled` happens when the player is told (REQ-RAD-004). One that they don't know of
 * yet when the last goal for them is done never comes. After a great one, the next is planned as soon as
 * it is over, because the player can always see how long it is until then (AC-ECO-007.3).
 * So a mission with great ones can't announce others in between.
 */
export function timedFlares({
  since,
  first,
  interval,
  until,
  strength = 'ordinary',
}: TimedFlares): Trigger[] {
  const { warning, radarWarning, length } = flareValuesOf(strength);
  const planned = first - (radarWarning - warning);
  if (planned < 0) throw new Error(`The first flare after "${since}" is too early to plan`);
  // Only one can be planned or under way at a time.
  if (interval < radarWarning + length) {
    throw new Error(`The flares after "${since}" are too close together`);
  }
  const plans: Trigger[] =
    strength === 'great'
      ? [
          {
            name: 'flarePlanned',
            when: all(not(happened(until)), after(planned, since)),
            then: (state) => planFlare(state, strength),
          },
          {
            name: 'nextFlarePlanned',
            when: all(not(happened(until)), every(interval, first + warning + length, since)),
            until: () => true,
            then: (state) => planFlare(state, strength, interval - length),
          },
        ]
      : [
          {
            name: 'flarePlanned',
            when: all(not(happened(until)), every(interval, planned, since)),
            until: () => true,
            then: (state) => planFlare(state, strength),
          },
        ];
  return [
    ...plans,
    // Before the next one, so that none is told in the tick in which the goal is done.
    {
      name: 'flareDropped',
      when: all(happened(until), flareUntold),
      until: () => true,
      then: dropFlare,
    },
    { name: 'flareCalled', when: isTimeToTell, until: () => true, then: tellOfFlare },
  ];
}
