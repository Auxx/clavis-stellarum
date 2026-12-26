import { TestBed } from '@angular/core/testing';
import type { Resources } from '../../game/economy/resources';
import { VALUES, type UnitType } from '../../game/values';
import type { Production } from './hud-state';
import { ProductionPanel } from './production-panel';

const BARRACKS: Production = {
  id: 7,
  type: 'barracks',
  options: ['rifleInfantry', 'rocketInfantry'],
  queue: [],
  percent: 0,
  settingPoint: false,
};

describe('ProductionPanel', () => {
  function open(production: Production | undefined, resources: Resources = RICH) {
    const fixture = TestBed.createComponent(ProductionPanel);
    const set = (name: string, value: unknown) => {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('resources', resources);
    set('production', production);
    const root = fixture.nativeElement as HTMLElement;
    const make = (type: UnitType) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="make-${type}"]`);
    const queued = () => [...root.querySelectorAll<HTMLButtonElement>('[data-testid^="queued-"]')];
    const point = () => root.querySelector<HTMLButtonElement>('[data-testid="rally-start"]');
    const text = (element: Element | null | undefined) =>
      element?.textContent?.replace(/\s+/g, ' ').trim();
    const events: unknown[] = [];
    const panel = fixture.componentInstance;
    panel.make.subscribe((type) => events.push({ make: type }));
    panel.unmake.subscribe((choice) => events.push({ unmake: choice }));
    panel.setPoint.subscribe(() => events.push('point'));
    return { root, set, make, queued, point, text, events, fixture };
  }
  const RICH: Resources = { substrate: 1000, water: 200 };

  it('shows nothing without a production building', () => {
    const { root } = open(undefined);
    expect(root.textContent?.trim()).toBe('');
  });

  it('lists what the building can make, each with its cost (AC-BLD-003.1)', () => {
    const { make, text, root } = open(BARRACKS);
    expect(root.textContent).toContain('Barracks');
    expect(text(make('rifleInfantry'))).toContain('Rifle infantry');
    expect(text(make('rifleInfantry'))).toContain(`${VALUES.units.rifleInfantry.water} water`);
    expect(text(make('rocketInfantry'))).toContain('Rocket infantry');
    expect(make('mainTank')).toBeNull();
  });

  it('lists the vehicles of a vehicle factory with both costs', () => {
    const { make, text } = open({
      ...BARRACKS,
      type: 'vehicleFactory',
      options: ['mainTank', 'harvester', 'mobileCamp', 'scoutVehicle'],
    });
    expect(text(make('mainTank'))).toContain(`${VALUES.units.mainTank.substrate} substrate`);
    expect(text(make('mainTank'))).toContain(`${VALUES.units.mainTank.water} water`);
    expect(make('mobileCamp')).not.toBeNull();
    expect(text(make('scoutVehicle'))).toContain('Scout vehicle');
    expect(text(make('scoutVehicle'))).toContain('80 substrate');
    expect(text(make('scoutVehicle'))).toContain('15 water');
  });

  it('says what is missing, and cannot be pressed then (AC-BLD-003.1, AC-ECO-001.3)', () => {
    const { make, text, events } = open(BARRACKS, { substrate: 0, water: 50 });
    expect(make('rifleInfantry')?.disabled).toBe(false);
    expect(text(make('rifleInfantry'))).not.toContain('Not enough');
    expect(make('rocketInfantry')?.disabled).toBe(true);
    expect(text(make('rocketInfantry'))).toContain('Not enough water');
    make('rocketInfantry')?.click();
    expect(events).toEqual([]);
  });

  it('sends the type of the unit that is pressed (AC-BLD-003.2)', () => {
    const { make, events } = open(BARRACKS);
    make('rocketInfantry')?.click();
    expect(events).toEqual([{ make: 'rocketInfantry' }]);
  });

  it('cannot be pressed when the queue is full, and says so', () => {
    const queue = Array<UnitType>(VALUES.production.queueLimit).fill('rifleInfantry');
    const { make, text, root } = open({ ...BARRACKS, queue });
    expect(make('rifleInfantry')?.disabled).toBe(true);
    expect(text(root)).toContain('Queue full');
  });

  it('shows the queue with the progress of the first unit (AC-BLD-003.4)', () => {
    const { queued, root, set, text } = open({
      ...BARRACKS,
      queue: ['rocketInfantry', 'rifleInfantry', 'rifleInfantry'],
      percent: 40,
    });
    expect(queued().map(text)).toEqual([
      'Rocket infantry ×',
      'Rifle infantry ×',
      'Rifle infantry ×',
    ]);
    const bar = root.querySelector('progress');
    expect(bar?.value).toBe(40);
    expect(bar?.getAttribute('aria-label')).toBe('Rocket infantry progress');
    expect(root.querySelectorAll('progress')).toHaveLength(1);
    set('production', {
      ...BARRACKS,
      queue: ['rocketInfantry', 'rifleInfantry', 'rifleInfantry'],
      percent: 75,
    });
    expect(root.querySelector('progress')?.value).toBe(75);
  });

  it('shows an empty queue as such, with no progress', () => {
    const { queued, root } = open(BARRACKS);
    expect(queued()).toEqual([]);
    expect(root.querySelector('progress')).toBeNull();
  });

  it('sends the place and the type of a queued unit that is pressed (AC-BLD-003.3)', () => {
    const { queued, events } = open({
      ...BARRACKS,
      queue: ['rocketInfantry', 'rifleInfantry'],
    });
    queued()[1]?.click();
    queued()[0]?.click();
    expect(events).toEqual([
      { unmake: { index: 1, unitType: 'rifleInfantry' } },
      { unmake: { index: 0, unitType: 'rocketInfantry' } },
    ]);
  });

  it('has a rally point button that says it waits for a place on the map (AC-BLD-003.5)', () => {
    const { point, events, set } = open(BARRACKS);
    expect(point()?.getAttribute('aria-pressed')).toBe('false');
    expect(point()?.textContent?.trim()).toBe('Rally point');
    point()?.click();
    expect(events).toEqual(['point']);
    set('production', { ...BARRACKS, settingPoint: true });
    expect(point()?.getAttribute('aria-pressed')).toBe('true');
    expect(point()?.textContent).toContain('on the map');
  });

  it('leaves the map free while it waits for a place on it', () => {
    const { point, make, queued, set } = open({ ...BARRACKS, queue: ['rifleInfantry'] });
    const button = point();
    set('production', { ...BARRACKS, queue: ['rifleInfantry'], settingPoint: true });
    expect(make('rifleInfantry')).toBeNull();
    expect(queued()).toEqual([]);
    // The same button, so that it keeps the focus.
    expect(point()).toBe(button);
    set('production', { ...BARRACKS, queue: ['rifleInfantry'] });
    expect(make('rifleInfantry')).not.toBeNull();
    expect(queued()).toHaveLength(1);
  });
});
