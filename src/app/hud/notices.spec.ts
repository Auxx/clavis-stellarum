import { TestBed } from '@angular/core/testing';
import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { FlareStatus } from '../../game/economy/flares';
import { Texts } from '../i18n/texts';
import { outsideMarks, useMarkedTexts } from '../i18n/testing-marks';
import {
  ALERT_MS,
  flareNotice,
  placingNotice,
  postEvents,
  siteNotice,
  surgeNotice,
} from './notices';
import { Notifications } from './notifications';

let texts: Texts;
beforeEach(() => (texts = TestBed.inject(Texts)));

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

describe('surgeNotice (AC-BLD-008.4, 008.7)', () => {
  it('counts down an overcharge, and a blackout as an alert', () => {
    expect(surgeNotice({ phase: 'none' }, texts, false, false)).toBeUndefined();
    expect(surgeNotice({ phase: 'overcharge', seconds: 12 }, texts, false, false)).toMatchObject({
      urgency: 'info',
      text: 'Overcharge, 12 s left',
    });
    expect(surgeNotice({ phase: 'blackout', seconds: 9 }, texts, false, false)).toMatchObject({
      urgency: 'alert',
      text: 'Blackout, 9 s left',
    });
  });

  it('is spoken without the number, so that the countdown is not read out', () => {
    const spoken = (seconds: number) =>
      surgeNotice({ phase: 'blackout', seconds }, texts, false, false)?.spoken;
    expect(spoken(9)).toBe(spoken(8));
  });

  it('blames a great flare for the blackout that it causes (AC-ECO-007.7)', () => {
    const spoken = (great: boolean) =>
      surgeNotice({ phase: 'blackout', seconds: 9 }, texts, false, great)?.spoken;
    expect(spoken(true)).toContain('A great flare has caused a blackout');
    expect(spoken(false)).toContain('A flare has caused a blackout');
  });

  it('tells of shields in what is spoken, if the player has one (AC-UNT-017.5)', () => {
    const spoken = (hasShield: boolean) =>
      surgeNotice({ phase: 'overcharge', seconds: 9 }, texts, hasShield, false)?.spoken;
    expect(spoken(true)).toContain('gun turrets and shields are stronger');
    expect(spoken(false)).not.toContain('shield');
  });
});

describe('postEvents', () => {
  it("tells once of the player's banks that are full, with the place (AC-BLD-008.3)", () => {
    const notifications = new Notifications();
    const full = (id: number, faction: Faction): MissionEvent => ({
      type: 'bankFull',
      id,
      faction,
      x: 6,
      y: 7,
    });
    postEvents(notifications, [full(1, 'red')], 'blue', texts);
    expect(notifications.current()).toEqual([]);
    postEvents(notifications, [full(2, 'blue'), full(3, 'blue')], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      { urgency: 'info', text: 'Capacitor bank full', place: { x: 6, y: 7 } },
    ]);
    // Another one a little later is news, and "Show" leads to it.
    postEvents(notifications, [{ ...full(4, 'blue'), x: 20 } as MissionEvent], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      { text: 'Capacitor bank full', place: { x: 20, y: 7 } },
    ]);
  });

  it('alerts the player to attacks on their own units and buildings, with the place (AC-UNT-006.3, AC-BLD-004.4)', () => {
    const notifications = new Notifications();
    const events = [
      unitAttacked(),
      unitAttacked('red'),
      buildingAttacked(),
      buildingAttacked('red'),
    ];
    postEvents(notifications, events, 'blue', texts);
    expect(notifications.current()).toMatchObject([
      { urgency: 'alert', text: 'Gun turret under attack', place: { x: 6, y: 7 } },
      { urgency: 'alert', text: 'Harvester under attack', place: { x: 3.5, y: 4.5 } },
    ]);
  });

  it('tells the player of a building that is theirs now, and not of one that is lost (AC-UNT-010.3)', () => {
    const notifications = new Notifications();
    const hijacked = (faction: Faction): MissionEvent => ({
      type: 'hijacked',
      id: 3,
      buildingType: 'waterPump',
      faction,
      x: 6,
      y: 7,
    });
    postEvents(notifications, [hijacked('red'), hijacked('blue')], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      { urgency: 'info', text: 'Water pump hijacked', place: { x: 6, y: 7 } },
    ]);
  });

  it('tells the player of workers who go over to Shinsei, and not of those who join (AC-UNT-018.8)', () => {
    const notifications = new Notifications();
    const wentOver = (faction: Faction): MissionEvent => ({
      type: 'workersWentOver',
      id: 3,
      faction,
      x: 6,
      y: 7,
    });
    postEvents(notifications, [wentOver('blue')], 'blue', texts);
    expect(notifications.current()).toEqual([]);
    postEvents(notifications, [wentOver('green')], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      { urgency: 'alert', text: 'Workers have gone over to Shinsei', place: { x: 6, y: 7 } },
    ]);
  });

  it('says once why an attack was refused, and what to do instead (AC-ENC-004.4)', () => {
    const notifications = new Notifications();
    const refused = (faction: Faction): MissionEvent => ({
      type: 'attackRefused',
      id: 3,
      buildingType: 'broadcastTower',
      faction,
      x: 6,
      y: 7,
    });
    const text = 'Spare the broadcast tower. Send only repair bots, to hijack it.';
    postEvents(notifications, [refused('red')], 'blue', texts);
    expect(notifications.current()).toEqual([]);
    postEvents(notifications, [refused('blue')], 'blue', texts);
    postEvents(notifications, [refused('blue')], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      // The order that was refused has a sound of its own (AC-SND-002.4).
      { urgency: 'warning', text, place: { x: 6, y: 7 }, silent: true },
    ]);
  });

  it('says once that an attack was refused because the target has given up (AC-WAR-011.6)', () => {
    const notifications = new Notifications();
    const refused = (faction: Faction): MissionEvent => ({
      type: 'targetGaveUp',
      id: 3,
      faction,
      x: 6,
      y: 7,
    });
    postEvents(notifications, [refused('red')], 'blue', texts);
    expect(notifications.current()).toEqual([]);
    postEvents(notifications, [refused('blue')], 'blue', texts);
    postEvents(notifications, [refused('blue')], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      {
        urgency: 'warning',
        text: "They have given up. Your units don't fire at them any more.",
        place: { x: 6, y: 7 },
        silent: true,
      },
    ]);
  });

  it('warns once how many mechs could not deploy, with the place (AC-UNT-011.3)', () => {
    const notifications = new Notifications();
    const skipped = (count: number, faction: Faction = 'blue'): MissionEvent => ({
      type: 'mechsNotDeployed',
      faction,
      count,
      x: 3,
      y: 2,
    });
    postEvents(notifications, [skipped(1, 'red')], 'blue', texts);
    expect(notifications.current()).toEqual([]);
    postEvents(notifications, [skipped(1)], 'blue', texts);
    postEvents(notifications, [skipped(2)], 'blue', texts);
    expect(notifications.current()).toMatchObject([
      {
        urgency: 'warning',
        text: "2 mechs can't deploy where they stand",
        place: { x: 3, y: 2 },
      },
    ]);
  });

  it('warns once that there is no field left, while that is shown (AC-ECO-002.4)', () => {
    const notifications = new Notifications();
    postEvents(notifications, [noField(1, 'red'), noField(3), noField(4)], 'blue', texts);
    expect(notifications.current()).toMatchObject([{ urgency: 'warning', place: { x: 3, y: 2 } }]);
    notifications.update(0);
    notifications.update(ALERT_MS);
    postEvents(notifications, [noField(5)], 'blue', texts);
    expect(notifications.current()).toMatchObject([{ place: { x: 5, y: 2 } }]);
  });
});

describe('flareNotice (AC-ECO-005.2)', () => {
  it('counts down to the flare and through it, as a warning', () => {
    expect(flareNotice({ phase: 'none' }, 0, texts)).toBeUndefined();
    expect(
      flareNotice({ phase: 'coming', seconds: 7, strength: 'ordinary' }, 0, texts),
    ).toMatchObject({
      urgency: 'warning',
      text: 'Flare in 7 s',
      spoken: 'A flare is coming',
    });
    expect(
      flareNotice({ phase: 'under way', seconds: 30, strength: 'ordinary' }, 0, texts)?.text,
    ).toBe('Flare now, 30 s left');
  });

  it('says how many units are in the open, in both phases (AC-ECO-006.4)', () => {
    expect(
      flareNotice({ phase: 'coming', seconds: 12, strength: 'ordinary' }, 2, texts)?.text,
    ).toBe('Flare in 12 s, 2 units in the open');
    expect(
      flareNotice({ phase: 'coming', seconds: 12, strength: 'ordinary' }, 1, texts)?.text,
    ).toBe('Flare in 12 s, 1 unit in the open');
    expect(
      flareNotice({ phase: 'under way', seconds: 30, strength: 'ordinary' }, 3, texts)?.text,
    ).toBe('Flare now, 30 s, 3 units in the open');
  });

  it.each([
    ['coming', 0, 'Flare in 12 s', 'A flare is coming'],
    [
      'coming',
      1,
      'Flare in 12 s, 1 unit in the open',
      'A flare is coming, and units are in the open',
    ],
    [
      'coming',
      2,
      'Flare in 12 s, 2 units in the open',
      'A flare is coming, and units are in the open',
    ],
    ['under way', 0, 'Flare now, 12 s left', 'A flare is under way and cuts fuel production'],
    [
      'under way',
      1,
      'Flare now, 12 s, 1 unit in the open',
      'A flare is under way and cuts fuel production, and units in the open are hurt',
    ],
    [
      'under way',
      2,
      'Flare now, 12 s, 2 units in the open',
      'A flare is under way and cuts fuel production, and units in the open are hurt',
    ],
  ] as const)(
    'has a whole sentence for each form: %s, %i in the open',
    (phase, n, text, spoken) => {
      expect(flareNotice({ phase, seconds: 12, strength: 'ordinary' }, n, texts)).toMatchObject({
        text,
        spoken,
      });
    },
  );

  it('speaks the number of units in the open only when it changes to or from none', () => {
    const notifications = new Notifications();
    const keep = (status: FlareStatus, inTheOpen: number) =>
      notifications.keep('flare', flareNotice(status, inTheOpen, texts));
    const id = () => notifications.current()[0]?.id;
    keep({ phase: 'coming', seconds: 12, strength: 'ordinary' }, 2);
    const first = id();
    keep({ phase: 'coming', seconds: 11, strength: 'ordinary' }, 3);
    expect(id()).toBe(first);
    expect(notifications.current()[0]?.text).toBe('Flare in 11 s, 3 units in the open');
    keep({ phase: 'coming', seconds: 10, strength: 'ordinary' }, 0);
    expect(id()).not.toBe(first);
    const none = id();
    keep({ phase: 'coming', seconds: 9, strength: 'ordinary' }, 0);
    expect(id()).toBe(none);
    keep({ phase: 'coming', seconds: 8, strength: 'ordinary' }, 1);
    expect(id()).not.toBe(none);
  });
});

describe('flareNotice of a great flare (AC-ECO-007.3, 007.7)', () => {
  const COMING = 'A great flare is coming';
  const UNDER_WAY = 'A great flare is under way and stops all fuel production';

  it.each([
    ['coming', 0, 'Great flare in 12 s', COMING],
    [
      'coming',
      1,
      'Great flare in 12 s, 1 unit in the open',
      `${COMING}, and units are in the open`,
    ],
    [
      'coming',
      2,
      'Great flare in 12 s, 2 units in the open',
      `${COMING}, and units are in the open`,
    ],
    ['under way', 0, 'Great flare now, 12 s left', UNDER_WAY],
    [
      'under way',
      1,
      'Great flare now, 12 s, 1 unit in the open',
      `${UNDER_WAY}, and units in the open are hurt`,
    ],
    [
      'under way',
      2,
      'Great flare now, 12 s, 2 units in the open',
      `${UNDER_WAY}, and units in the open are hurt`,
    ],
  ] as const)('calls it so: %s, %i in the open', (phase, n, text, spoken) => {
    const notice = flareNotice({ phase, seconds: 12, strength: 'great' }, n, texts);
    expect(notice).toMatchObject({ urgency: 'warning', text, spoken });
  });

  it('says how long it is until the next one, as information', () => {
    expect(flareNotice({ phase: 'later', seconds: 165, strength: 'great' }, 0, texts)).toEqual({
      urgency: 'info',
      text: 'Next great flare in 165 s',
      spoken: 'The great flare is over. Another one will come',
    });
  });

  it('is one notification that is spoken once in each phase, and not every second', () => {
    const notifications = new Notifications();
    const ids: (number | undefined)[] = [];
    for (const phase of ['coming', 'under way', 'later'] as const) {
      for (let seconds = 60; seconds > 0; seconds--) {
        const status = { phase, seconds, strength: 'great' } as FlareStatus;
        notifications.keep('flare', flareNotice(status, 0, texts));
        expect(notifications.current()).toHaveLength(1);
        ids.push(notifications.current()[0]?.id);
      }
    }
    // A screen reader says it again when the id changes.
    expect(new Set(ids).size).toBe(3);
  });
});

describe('siteNotice (AC-BLD-002.7)', () => {
  it('shows how far a building has risen', () => {
    expect(siteNotice(undefined, texts)).toBeUndefined();
    expect(
      siteNotice({ id: 4, type: 'fuelPlant', percent: 25, cancellable: true }, texts),
    ).toMatchObject({
      urgency: 'info',
      text: 'Fuel plant 25%',
      progress: 25,
    });
  });
});

describe('placingNotice (AC-BLD-002.4)', () => {
  it('says nothing where the building may go', () => {
    expect(placingNotice(undefined, texts)).toBeUndefined();
    expect(
      placingNotice({ type: 'barracks', byTouch: true, refusal: null }, texts),
    ).toBeUndefined();
  });

  it.each([
    ['occupied', 'Something is in the way'],
    ['terrain', "Can't build on this ground"],
    ['outOfArea', 'Too far from a camp centre'],
    ['cutsMap', 'Would cut off part of the map'],
    ['busy', 'The camp centre is already building'],
    ['cost', 'Not enough substrate'],
  ] as const)('says why it may not: %s', (refusal, text) => {
    const notice = placingNotice({ type: 'barracks', byTouch: true, refusal }, texts);
    expect(notice).toEqual({ urgency: 'info', title: 'Barracks', text });
  });

  it('says nothing about tiles that a line of walls leaves out', () => {
    const status = { type: 'wall', byTouch: true, refusal: null, walls: 3, substrate: 60 } as const;
    expect(placingNotice(status, texts)).toBeUndefined();
  });

  it('says that a water pump goes on ice', () => {
    const notice = placingNotice({ type: 'waterPump', byTouch: true, refusal: 'terrain' }, texts);
    expect(notice?.text).toBe('Water pumps go on ice');
  });

  it('says where a fuel rig goes (AC-BLD-010.2)', () => {
    const notice = placingNotice({ type: 'fuelRig', byTouch: true, refusal: 'terrain' }, texts);
    expect(notice?.text).toBe('Fuel rigs go on the fuel deposit');
  });
});

describe('the text of the notices (AC-APP-007.1)', () => {
  it('all comes from the files of the language', () => {
    useMarkedTexts();
    const notifications = new Notifications();
    postEvents(notifications, [unitAttacked(), buildingAttacked(), noField(1)], 'blue', texts);
    const notices = [
      ...notifications.current(),
      ...[0, 1, 2].flatMap((n) => [
        flareNotice({ phase: 'coming', seconds: 12, strength: 'ordinary' }, n, texts),
        flareNotice({ phase: 'under way', seconds: 12, strength: 'ordinary' }, n, texts),
        flareNotice({ phase: 'coming', seconds: 12, strength: 'great' }, n, texts),
        flareNotice({ phase: 'under way', seconds: 12, strength: 'great' }, n, texts),
        flareNotice({ phase: 'later', seconds: 12, strength: 'great' }, n, texts),
      ]),
      siteNotice({ id: 4, type: 'fuelPlant', percent: 25, cancellable: true }, texts),
      placingNotice({ type: 'barracks', byTouch: true, refusal: 'cost' }, texts),
      placingNotice({ type: 'waterPump', byTouch: true, refusal: 'terrain' }, texts),
      placingNotice({ type: 'fuelRig', byTouch: true, refusal: 'terrain' }, texts),
    ];
    const all = notices
      .flatMap((n) => [n?.title, n?.text, n?.spoken])
      .filter((t) => t !== undefined);
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((text) => outsideMarks(text).match(/\p{L}/u))).toEqual([]);
  });

  it('warns once that there is no field left, even if the language changes meanwhile', () => {
    const notifications = new Notifications();
    postEvents(notifications, [noField(3)], 'blue', texts);
    useMarkedTexts();
    postEvents(notifications, [noField(4)], 'blue', texts);
    expect(notifications.current()).toHaveLength(1);
  });
});
