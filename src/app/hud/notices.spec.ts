import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { FlareStatus } from '../../game/economy/flares';
import { ALERT_MS, flareNotice, placingNotice, postEvents, siteNotice } from './notices';
import { Notifications } from './notifications';

const unitAttacked = (faction: Faction = 'blue'): MissionEvent => ({
  type: 'underAttack',
  kind: 'unit',
  id: 1,
  unitType: 'harvester',
  faction,
  x: 3.5,
  y: 4.5,
});
const buildingAttacked = (faction: Faction = 'blue'): MissionEvent => ({
  type: 'underAttack',
  kind: 'building',
  id: 2,
  buildingType: 'gunTurret',
  faction,
  x: 6,
  y: 7,
});
const noField = (x: number, faction: Faction = 'blue'): MissionEvent => ({
  type: 'noFieldLeft',
  id: x,
  faction,
  x,
  y: 2,
});

describe('postEvents', () => {
  it('alerts the player to attacks on their own units and buildings, with the place (AC-UNT-006.3, AC-BLD-004.4)', () => {
    const notifications = new Notifications();
    const events = [
      unitAttacked(),
      unitAttacked('red'),
      buildingAttacked(),
      buildingAttacked('red'),
    ];
    postEvents(notifications, events, 'blue');
    expect(notifications.current()).toMatchObject([
      { urgency: 'alert', text: 'Gun turret under attack', place: { x: 6, y: 7 } },
      { urgency: 'alert', text: 'Harvester under attack', place: { x: 3.5, y: 4.5 } },
    ]);
  });

  it('warns once that there is no field left, while that is shown (AC-ECO-002.4)', () => {
    const notifications = new Notifications();
    postEvents(notifications, [noField(1, 'red'), noField(3), noField(4)], 'blue');
    expect(notifications.current()).toMatchObject([{ urgency: 'warning', place: { x: 3, y: 2 } }]);
    notifications.update(0);
    notifications.update(ALERT_MS);
    postEvents(notifications, [noField(5)], 'blue');
    expect(notifications.current()).toMatchObject([{ place: { x: 5, y: 2 } }]);
  });
});

describe('flareNotice (AC-ECO-005.2)', () => {
  it('counts down to the flare and through it, as a warning', () => {
    expect(flareNotice({ phase: 'none' }, 0)).toBeUndefined();
    expect(flareNotice({ phase: 'coming', seconds: 7 }, 0)).toMatchObject({
      urgency: 'warning',
      text: 'Flare in 7 s',
      spoken: 'A flare is coming',
    });
    expect(flareNotice({ phase: 'under way', seconds: 30 }, 0)?.text).toBe('Flare now, 30 s left');
  });

  it('says how many units are in the open, in both phases (AC-ECO-006.4)', () => {
    expect(flareNotice({ phase: 'coming', seconds: 12 }, 2)?.text).toBe(
      'Flare in 12 s, 2 units in the open',
    );
    expect(flareNotice({ phase: 'coming', seconds: 12 }, 1)?.text).toBe(
      'Flare in 12 s, 1 unit in the open',
    );
    expect(flareNotice({ phase: 'under way', seconds: 30 }, 3)?.text).toBe(
      'Flare now, 30 s, 3 units in the open',
    );
  });

  it('speaks the number of units in the open only when it changes to or from none', () => {
    const notifications = new Notifications();
    const keep = (status: FlareStatus, inTheOpen: number) =>
      notifications.keep('flare', flareNotice(status, inTheOpen));
    const id = () => notifications.current()[0]?.id;
    keep({ phase: 'coming', seconds: 12 }, 2);
    const first = id();
    keep({ phase: 'coming', seconds: 11 }, 3);
    expect(id()).toBe(first);
    expect(notifications.current()[0]?.text).toBe('Flare in 11 s, 3 units in the open');
    keep({ phase: 'coming', seconds: 10 }, 0);
    expect(id()).not.toBe(first);
    const none = id();
    keep({ phase: 'coming', seconds: 9 }, 0);
    expect(id()).toBe(none);
    keep({ phase: 'coming', seconds: 8 }, 1);
    expect(id()).not.toBe(none);
  });
});

describe('siteNotice (AC-BLD-002.7)', () => {
  it('shows how far a building has risen', () => {
    expect(siteNotice(undefined)).toBeUndefined();
    expect(siteNotice({ id: 4, type: 'fuelPlant', percent: 25, cancellable: true })).toMatchObject({
      urgency: 'info',
      text: 'Fuel plant 25%',
      progress: 25,
    });
  });
});

describe('placingNotice (AC-BLD-002.4)', () => {
  it('says nothing where the building may go', () => {
    expect(placingNotice(undefined)).toBeUndefined();
    expect(placingNotice({ type: 'barracks', byTouch: true, refusal: null })).toBeUndefined();
  });

  it.each([
    ['occupied', 'Something is in the way'],
    ['terrain', "Can't build on this ground"],
    ['outOfArea', 'Too far from a camp centre'],
    ['cutsMap', 'Would cut off part of the map'],
    ['busy', 'The camp centre is already building'],
    ['cost', 'Not enough substrate'],
  ] as const)('says why it may not: %s', (refusal, text) => {
    const notice = placingNotice({ type: 'barracks', byTouch: true, refusal });
    expect(notice).toEqual({ urgency: 'info', title: 'Barracks', text });
  });

  it('says nothing about tiles that a line of walls leaves out', () => {
    const status = { type: 'wall', byTouch: true, refusal: null, walls: 3, substrate: 60 } as const;
    expect(placingNotice(status)).toBeUndefined();
  });

  it('says that a water pump goes on ice', () => {
    const notice = placingNotice({ type: 'waterPump', byTouch: true, refusal: 'terrain' });
    expect(notice?.text).toBe('Water pumps go on ice');
  });
});
