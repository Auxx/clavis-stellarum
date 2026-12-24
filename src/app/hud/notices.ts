import type { WallsRefusal } from '../../game/buildings/walls';
import type { FlareStatus } from '../../game/economy/flares';
import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { PlacingStatus } from '../input/placement-mode';
import type { Site } from './hud-state';
import { NAMES } from './names';
import type { Notice, Notifications } from './notifications';

/** How long an alert stays. */
export const ALERT_MS = 5000;

const NO_FIELD_LEFT = 'No known substrate left to gather';

const REFUSALS: Record<WallsRefusal, string> = {
  occupied: 'Something is in the way',
  terrain: "Can't build on this ground",
  notRevealed: 'Not explored yet',
  outOfArea: 'Too far from a camp centre',
  notALine: 'Walls go in a straight line',
  cutsMap: 'Would cut off part of the map',
  unavailable: 'Not available',
  busy: 'The camp centre is already building',
  cost: 'Not enough substrate',
};

/**
 * Tells the player what happened to them in the last tick (AC-UNT-006.3, AC-BLD-004.4,
 * AC-ECO-002.4). Call it after every tick, because the mission only holds the events of the last
 * one.
 */
export function postEvents(
  notifications: Notifications,
  events: readonly MissionEvent[],
  player: Faction,
): void {
  for (const event of events) {
    if (event.type === 'underAttack' && event.faction === player) {
      const name = NAMES[event.kind === 'unit' ? event.unitType : event.buildingType];
      notifications.post({
        urgency: 'alert',
        text: `${name} under attack`,
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'noFieldLeft' && event.faction === player) {
      // Harvesters that work together run out together, and one warning says it for all.
      if (notifications.current().some(({ text }) => text === NO_FIELD_LEFT)) continue;
      notifications.post({
        urgency: 'warning',
        text: NO_FIELD_LEFT,
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    }
  }
}

/** Says how many units are in the open, or nothing for none (AC-ECO-006.4). */
function inTheOpenText(inTheOpen: number): string {
  if (inTheOpen === 0) return '';
  return `, ${inTheOpen} ${inTheOpen === 1 ? 'unit' : 'units'} in the open`;
}

/**
 * Warns of a flare with a countdown, and says so while it lasts (AC-ECO-005.2), and how many
 * of the player's units it will hurt (AC-ECO-006.4). What is spoken says only whether there
 * are any, never how many, so that `Notifications.keep` speaks it again only when the
 * number changes to or from none.
 */
export function flareNotice(status: FlareStatus, inTheOpen: number): Notice | undefined {
  const some = inTheOpen > 0;
  switch (status.phase) {
    case 'none':
      return undefined;
    case 'coming':
      return {
        urgency: 'warning',
        text: `Flare in ${status.seconds} s${inTheOpenText(inTheOpen)}`,
        spoken: some ? 'A flare is coming, and units are in the open' : 'A flare is coming',
      };
    case 'under way':
      return {
        urgency: 'warning',
        // Without "left" when more follows, so that it mostly fits on one line.
        text: `Flare now, ${status.seconds} s${inTheOpenText(inTheOpen) || ' left'}`,
        spoken: some
          ? 'A flare is under way and cuts fuel production, and units in the open are hurt'
          : 'A flare is under way and cuts fuel production',
      };
  }
}

/** How far a selected unfinished building has risen (AC-BLD-002.7). */
export function siteNotice(site: Site | undefined): Notice | undefined {
  if (!site) return undefined;
  const name = NAMES[site.type];
  return {
    urgency: 'info',
    text: `${name} ${site.percent}%`,
    spoken: `${name} under construction`,
    progress: site.percent,
  };
}

/** Why the building that is being placed can't go where it is (AC-BLD-002.4). */
export function placingNotice(placing: PlacingStatus | undefined): Notice | undefined {
  if (!placing?.refusal) return undefined;
  const { type, refusal } = placing;
  const onIce = type === 'waterPump' && refusal === 'terrain';
  return {
    urgency: 'info',
    title: NAMES[type],
    text: onIce ? 'Water pumps go on ice' : REFUSALS[refusal],
  };
}
