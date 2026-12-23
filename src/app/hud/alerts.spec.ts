import { TestBed } from '@angular/core/testing';
import type { BuildingUnderAttack, MissionEvent, UnitUnderAttack } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { BuildingType, UnitType } from '../../game/values';
import { AlertLog, Alerts } from './alerts';

function underAttack(
  unitType: UnitType = 'harvester',
  faction: Faction = 'blue',
  x = 3.5,
  y = 4.5,
): UnitUnderAttack {
  return { type: 'underAttack', kind: 'unit', id: 1, unitType, faction, x, y };
}

function buildingUnderAttack(
  buildingType: BuildingType = 'barracks',
  faction: Faction = 'blue',
  x = 6,
  y = 7,
): BuildingUnderAttack {
  return { type: 'underAttack', kind: 'building', id: 2, buildingType, faction, x, y };
}

/** A log that has taken these events, as after the first frame that shows them. */
function logOf(...events: MissionEvent[]): AlertLog {
  const log = new AlertLog('blue');
  log.record(events);
  log.update(0);
  return log;
}

describe('AlertLog', () => {
  it("takes the player's own units under attack from the events, and nothing else", () => {
    const log = logOf(
      underAttack('harvester'),
      underAttack('mobileCamp', 'red'),
      {
        type: 'destroyed',
        kind: 'unit',
        id: 2,
        unitType: 'harvester',
        faction: 'blue',
        x: 1,
        y: 1,
      },
      underAttack('mobileCamp'),
    );
    expect(log.current().map(({ type }) => type)).toEqual(['harvester', 'mobileCamp']);
  });

  it("takes the player's buildings under attack too", () => {
    const log = logOf(
      buildingUnderAttack('barracks'),
      buildingUnderAttack('gunTurret', 'red'),
      underAttack('harvester'),
    );
    expect(log.current().map(({ type }) => type)).toEqual(['barracks', 'harvester']);
  });

  it('takes a harvester of the player that has no field left, once while that is shown (AC-ECO-002.4)', () => {
    const noField = (id: number, faction: Faction = 'blue'): MissionEvent => ({
      type: 'noFieldLeft',
      id,
      faction,
      x: id,
      y: 2,
    });
    const log = logOf(noField(1, 'red'), noField(3), noField(4), underAttack('harvester'));
    expect(log.current()).toMatchObject([
      { about: 'noFieldLeft', type: 'harvester', x: 3, y: 2 },
      { about: 'underAttack', type: 'harvester' },
    ]);
    log.update(5000);
    log.record([noField(5)]);
    expect(log.current()).toMatchObject([{ about: 'noFieldLeft', x: 5 }]);
  });

  it('drops an alert after 5 seconds, counted from the first frame that shows it', () => {
    const log = new AlertLog('blue');
    log.record([underAttack('harvester')]);
    // A slow frame before the first showing doesn't use up its time.
    log.update(10_000);
    expect(log.current()).toHaveLength(1);
    log.update(3000);
    log.record([underAttack('mobileCamp')]);
    log.update(1999);
    expect(log.current()).toHaveLength(2);
    log.update(1);
    expect(log.current().map(({ type }) => type)).toEqual(['mobileCamp']);
    log.update(5000);
    expect(log.current()).toEqual([]);
  });

  it('keeps only the 3 newest, so that alerts never fill the screen', () => {
    const log = logOf(...[1, 2, 3, 4, 5].map((x) => underAttack('harvester', 'blue', x)));
    expect(log.current().map(({ x }) => x)).toEqual([3, 4, 5]);
  });

  it('leaves the list as it is while nothing changes', () => {
    const log = logOf(underAttack());
    const list = log.current();
    log.update(100);
    log.record([]);
    expect(log.current()).toBe(list);
  });
});

describe('Alerts (AC-UNT-006.3)', () => {
  function open(log: AlertLog) {
    const fixture = TestBed.createComponent(Alerts);
    fixture.componentRef.setInput('alerts', log.current());
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = () => [...root.querySelectorAll('button')];
    const show = () => {
      fixture.componentRef.setInput('alerts', log.current());
      fixture.detectChanges();
    };
    return { fixture, root, buttons, show };
  }

  it('names what is under attack, on a button', () => {
    const { buttons } = open(logOf(underAttack('harvester'), underAttack('mobileCamp')));
    expect(buttons().map((button) => button.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      'Harvester under attack Show',
      'Mobile camp under attack Show',
    ]);
    expect(buttons().every((button) => button.type === 'button')).toBe(true);
  });

  it('says that a harvester has nothing left to gather (AC-ECO-002.4)', () => {
    const { buttons } = open(logOf({ type: 'noFieldLeft', id: 1, faction: 'blue', x: 1, y: 2 }));
    expect(buttons().map((button) => button.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      'No known substrate left to gather Show',
    ]);
  });

  it('names a building under attack, and says where to move the camera for it', () => {
    const { fixture, buttons } = open(
      logOf(buildingUnderAttack('gunTurret', 'blue', 4.5, 9.5), buildingUnderAttack('campCentre')),
    );
    expect(buttons().map((button) => button.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      'Gun turret under attack Show',
      'Camp centre under attack Show',
    ]);
    const shown: unknown[] = [];
    fixture.componentInstance.show.subscribe((place) => shown.push(place));
    buttons()[0]?.click();
    expect(shown).toEqual([{ x: 4.5, y: 9.5 }]);
  });

  it('says where to move the camera when its button is pressed', () => {
    const { fixture, buttons } = open(logOf(underAttack('harvester', 'blue', 12.5, 7.5)));
    const shown: unknown[] = [];
    fixture.componentInstance.show.subscribe((place) => shown.push(place));
    buttons()[0]?.click();
    expect(shown).toEqual([{ x: 12.5, y: 7.5 }]);
  });

  it('has its live region there before the first alert, so that each one is announced', () => {
    const log = new AlertLog('blue');
    const { root, buttons, show } = open(log);
    const region = root.querySelector('[aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(buttons()).toEqual([]);
    log.record([underAttack()]);
    show();
    expect(region?.querySelectorAll('button')).toHaveLength(1);
  });

  it('takes an alert away when its time is up', () => {
    const log = logOf(underAttack());
    const { buttons, show } = open(log);
    expect(buttons()).toHaveLength(1);
    log.update(5000);
    show();
    expect(buttons()).toEqual([]);
  });

  it('does not open a menu on a right click or a long press', () => {
    const { buttons } = open(logOf(underAttack()));
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    buttons()[0]?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
