import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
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
    expect(flareNotice({ phase: 'none' })).toBeUndefined();
    expect(flareNotice({ phase: 'coming', seconds: 7 })).toMatchObject({
      urgency: 'warning',
      text: 'Flare in 7 s',
      spoken: 'A flare is coming',
    });
    expect(flareNotice({ phase: 'under way', seconds: 30 })?.text).toBe('Flare now, 30 s left');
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

  it('says that a water pump goes on ice', () => {
    const notice = placingNotice({ type: 'waterPump', byTouch: true, refusal: 'terrain' });
    expect(notice?.text).toBe('Water pumps go on ice');
  });
});
