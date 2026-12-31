import type { ConstructibleType } from '../../game/buildings/availability';
import type { FlareStatus } from '../../game/economy/flares';
import type { SurgeStatus } from '../../game/economy/overcharge';
import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { Texts } from '../i18n/texts';
import type { PlacingStatus } from '../input/placement-mode';
import type { Site } from './hud-state';
import { nameInSentenceKey, nameKey } from './names';
import type { Notice, Notifications } from './notifications';

/** How long an alert stays. */
export const ALERT_MS = 5000;

/**
 * Tells the player what happened to them in the last tick (AC-UNT-006.3, AC-BLD-004.4,
 * AC-ECO-002.4, AC-UNT-010.3, AC-UNT-011.3, AC-ENC-004.4, AC-BLD-008.3). Call it after every tick, because the mission only holds the events
 * of the last one.
 */
export function postEvents(
  notifications: Notifications,
  events: readonly MissionEvent[],
  player: Faction,
  texts: Texts,
): void {
  let toldOfBank = false;
  for (const event of events) {
    if (event.type === 'underAttack' && event.faction === player) {
      const type = event.kind === 'unit' ? event.unitType : event.buildingType;
      notifications.post({
        urgency: 'alert',
        text: texts.text('notices.underAttack', { name: texts.text(nameKey(type)) }),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'hijacked' && event.faction === player) {
      notifications.post({
        urgency: 'info',
        text: texts.text('notices.hijacked', { name: texts.text(nameKey(event.buildingType)) }),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'workersWentOver' && event.faction !== player) {
      // Each time, because the player can still go after them (AC-UNT-018.8).
      notifications.post({
        urgency: 'alert',
        text: texts.text('notices.workersLost'),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'attackRefused' && event.faction === player) {
      // The latest order counts, however often it is given.
      notifications.keep('attackRefused', {
        urgency: 'warning',
        text: texts.text('notices.attackRefused', {
          name: texts.text(nameInSentenceKey(event.buildingType)),
        }),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
        // The order has been heard as refused (AC-SND-002.4).
        silent: true,
      });
    } else if (event.type === 'targetGaveUp' && event.faction === player) {
      notifications.keep('targetGaveUp', {
        urgency: 'warning',
        text: texts.text('notices.targetGaveUp'),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
        // As above.
        silent: true,
      });
    } else if (event.type === 'mechsNotDeployed' && event.faction === player) {
      // The latest order counts, as above.
      notifications.keep('mechsNotDeployed', {
        urgency: 'warning',
        text: texts.count('notices.mechsNotDeployed', event.count),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'noFieldLeft' && event.faction === player) {
      // Harvesters that work together run out together, and one warning says it for all.
      if (notifications.has('noField')) continue;
      notifications.keep('noField', {
        urgency: 'warning',
        text: texts.text('notices.noField'),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    } else if (event.type === 'bankFull' && event.faction === player) {
      // One notice says it for banks that fill together. A later one takes its place.
      if (toldOfBank) continue;
      toldOfBank = true;
      notifications.keep('bankFull', undefined);
      notifications.keep('bankFull', {
        urgency: 'info',
        text: texts.text('notices.bankFull'),
        place: { x: event.x, y: event.y },
        lifetimeMs: ALERT_MS,
      });
    }
  }
}

/**
 * Warns of a flare with a countdown, and says so while it lasts (AC-ECO-005.2), and how many
 * of the player's units it will hurt (AC-ECO-006.4). What is spoken says only whether there
 * are any, never how many, so that `Notifications.keep` speaks it again only when the
 * number changes to or from none. Between two great flares it counts down to the next one (AC-ECO-007.3).
 */
export function flareNotice(
  status: FlareStatus,
  inTheOpen: number,
  texts: Texts,
): Notice | undefined {
  if (status.phase === 'none') return undefined;
  const seconds = texts.number(status.seconds);
  if (status.phase === 'later') {
    return {
      urgency: 'info',
      text: texts.text('notices.greatFlare.later', { seconds }),
      spoken: texts.text('notices.greatFlare.laterSpoken'),
    };
  }
  const flare = status.strength === 'great' ? 'notices.greatFlare' : 'notices.flare';
  const some = inTheOpen > 0;
  if (status.phase === 'coming') {
    return {
      urgency: 'warning',
      text: some
        ? texts.count(`${flare}.comingInTheOpen`, inTheOpen, { seconds })
        : texts.text(`${flare}.coming`, { seconds }),
      spoken: texts.text(some ? `${flare}.comingSpokenInTheOpen` : `${flare}.comingSpoken`),
    };
  }
  return {
    urgency: 'warning',
    // Without "left" when more follows, so that it mostly fits on one line.
    text: some
      ? texts.count(`${flare}.underWayInTheOpen`, inTheOpen, { seconds })
      : texts.text(`${flare}.underWay`, { seconds }),
    spoken: texts.text(some ? `${flare}.underWaySpokenInTheOpen` : `${flare}.underWaySpoken`),
  };
}

/**
 * Counts down an overcharge or a blackout (AC-BLD-008.4, 008.7). What is spoken of an overcharge tells of
 * shields too, if the player has one (AC-UNT-017.5).
 */
export function surgeNotice(
  status: SurgeStatus,
  texts: Texts,
  hasShield: boolean,
  /** Whether the flare that is on, if any, is a great one (AC-ECO-007.7). */
  greatFlare: boolean,
): Notice | undefined {
  if (status.phase === 'none') return undefined;
  const seconds = texts.number(status.seconds);
  return {
    urgency: status.phase === 'blackout' ? 'alert' : 'info',
    text: texts.text(`notices.${status.phase}`, { seconds }),
    spoken: texts.text(
      status.phase === 'overcharge' && hasShield
        ? 'notices.overchargeSpokenShields'
        : status.phase === 'blackout' && greatFlare
          ? 'notices.blackoutSpokenGreat'
          : `notices.${status.phase}Spoken`,
    ),
  };
}

/** How far a selected unfinished building has risen (AC-BLD-002.7). */
export function siteNotice(site: Site | undefined, texts: Texts): Notice | undefined {
  if (!site) return undefined;
  const name = texts.text(nameKey(site.type));
  return {
    urgency: 'info',
    text: texts.text('notices.site', { name, percent: texts.number(site.percent) }),
    spoken: texts.text('notices.siteSpoken', { name }),
    progress: site.percent,
  };
}

/** What to say instead of "Can't build on this ground" for a building that stands on one kind of it. */
const ON_GROUND: Partial<
  Record<ConstructibleType, 'notices.refusal.waterPumpOnIce' | 'notices.refusal.fuelRigOnDeposit'>
> = {
  waterPump: 'notices.refusal.waterPumpOnIce',
  fuelRig: 'notices.refusal.fuelRigOnDeposit',
};

/** Why the building that is being placed can't go where it is (AC-BLD-002.4). */
export function placingNotice(
  placing: PlacingStatus | undefined,
  texts: Texts,
): Notice | undefined {
  if (!placing?.refusal) return undefined;
  const { type, refusal } = placing;
  const onGround = refusal === 'terrain' ? ON_GROUND[type] : undefined;
  return {
    urgency: 'info',
    title: texts.text(nameKey(type)),
    text: texts.text(onGround ?? `notices.refusal.${refusal}`),
  };
}
