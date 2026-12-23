import { TestBed } from '@angular/core/testing';
import { CONSTRUCTIBLE_TYPES } from '../../game/buildings/availability';
import type { Resources } from '../../game/economy/resources';
import { VALUES } from '../../game/values';
import type { PlacingStatus } from '../input/placement-mode';
import { TOUCH_DEVICE } from './action-bar';
import { ConstructionMenu } from './construction-menu';
import type { Needs } from './hud-state';

const NEEDS: Needs = {
  fuelPlant: null,
  substrateRefinery: 'fuelPlant',
  waterPump: 'fuelPlant',
  barracks: 'fuelPlant',
  vehicleFactory: 'substrateRefinery',
  gunTurret: 'barracks',
};

describe('ConstructionMenu', () => {
  function open({ touch = false, resources = { substrate: 1000, water: 200 } as Resources } = {}) {
    TestBed.configureTestingModule({ providers: [{ provide: TOUCH_DEVICE, useValue: touch }] });
    const fixture = TestBed.createComponent(ConstructionMenu);
    const set = (name: string, value: unknown) => {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('needs', NEEDS);
    fixture.componentRef.setInput('placing', undefined);
    set('resources', resources);
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="build-${name}"]`);
    const text = (element: Element | null | undefined) =>
      element?.textContent?.replace(/\s+/g, ' ').trim();
    const events: unknown[] = [];
    const menu = fixture.componentInstance;
    menu.opened.subscribe(() => events.push('opened'));
    menu.choose.subscribe((choice) => events.push(choice));
    menu.confirm.subscribe(() => events.push('confirm'));
    menu.dismiss.subscribe(() => events.push('cancel'));
    const press = (name: string) => {
      button(name)?.click();
      fixture.detectChanges();
    };
    const click = (name: string, pointerType: string) => {
      button(name)?.dispatchEvent(new PointerEvent('click', { pointerType, bubbles: true }));
      fixture.detectChanges();
    };
    const listed = () => CONSTRUCTIBLE_TYPES.filter((type) => button(type));
    return { fixture, root, set, button, press, click, text, events, listed };
  }

  it('has a build button that opens and closes the menu', () => {
    const { button, press, listed, events } = open();
    expect(button('menu')?.getAttribute('aria-expanded')).toBe('false');
    expect(listed()).toEqual([]);
    press('menu');
    expect(button('menu')?.getAttribute('aria-expanded')).toBe('true');
    expect(events).toEqual(['opened']);
    press('menu');
    expect(listed()).toEqual([]);
  });

  it('lists every building with its cost (AC-BLD-002.1)', () => {
    const { button, press, listed, text } = open();
    press('menu');
    expect(listed()).toEqual(CONSTRUCTIBLE_TYPES);
    for (const type of CONSTRUCTIBLE_TYPES) {
      expect(text(button(type))).toContain(`${VALUES.buildings[type].substrate} substrate`);
    }
    expect(text(button('substrateRefinery'))).toContain('Substrate refinery');
  });

  it('says what is needed first for a building that is not available (AC-BLD-002.1)', () => {
    const { button, press, text } = open();
    press('menu');
    expect(button('fuelPlant')?.disabled).toBe(false);
    expect(text(button('fuelPlant'))).not.toContain('Needs');
    expect(button('gunTurret')?.disabled).toBe(true);
    expect(text(button('gunTurret'))).toContain('Needs barracks first');
    expect(text(button('vehicleFactory'))).toContain('Needs substrate refinery first');
  });

  it('says which resource is missing, and cannot be chosen (AC-ECO-001.3)', () => {
    const { button, press, text, events } = open({ resources: { substrate: 99, water: 0 } });
    press('menu');
    expect(text(button('fuelPlant'))).toContain('Not enough substrate');
    expect(button('fuelPlant')?.disabled).toBe(true);
    press('fuelPlant');
    expect(events).toEqual(['opened']);
  });

  it('stays up to date while it is open', () => {
    const { button, press, set, text } = open({ resources: { substrate: 0, water: 0 } });
    press('menu');
    set('resources', { substrate: 100, water: 0 });
    expect(button('fuelPlant')?.disabled).toBe(false);
    expect(text(button('fuelPlant'))).not.toContain('Not enough');
    set('needs', { ...NEEDS, fuelPlant: 'campCentre' });
    expect(button('fuelPlant')?.disabled).toBe(true);
    expect(text(button('fuelPlant'))).toContain('Needs camp centre first');
  });

  it('says what was chosen and with what, and closes', () => {
    const { press, click, listed, events } = open();
    press('menu');
    click('fuelPlant', 'mouse');
    expect(events).toEqual([
      'opened',
      { type: 'fuelPlant', byTouch: false, mouse: { x: 0, y: 0 } },
    ]);
    expect(listed()).toEqual([]);
    press('menu');
    click('fuelPlant', 'touch');
    expect(events.at(-1)).toEqual({ type: 'fuelPlant', byTouch: true });
  });

  it.each([true, false])(
    'goes by the device when chosen by keyboard (touchscreen: %s)',
    (touch) => {
      const { press, click, events } = open({ touch });
      press('menu');
      click('fuelPlant', '');
      expect(events.at(-1)).toEqual({ type: 'fuelPlant', byTouch: touch });
    },
  );

  it('closes with Escape, which goes no further', () => {
    const { press, listed, fixture } = open();
    const further = vi.fn();
    window.addEventListener('keydown', further);
    document.body.append(fixture.nativeElement as HTMLElement);
    const escape = () => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();
    };
    press('menu');
    escape();
    expect(listed()).toEqual([]);
    expect(further).not.toHaveBeenCalled();
    // With nothing to close, the key is for others.
    escape();
    expect(further).toHaveBeenCalledOnce();
    window.removeEventListener('keydown', further);
    (fixture.nativeElement as HTMLElement).remove();
  });

  describe('while a building is being placed', () => {
    const placing: PlacingStatus = { type: 'fuelPlant', byTouch: true, refusal: null };

    it('has confirm and cancel buttons instead of the menu, by touch (AC-BLD-002.4)', () => {
      const { button, press, set, events, listed } = open();
      press('menu');
      set('placing', placing);
      expect(listed()).toEqual([]);
      expect(button('menu')).toBeNull();
      press('confirm');
      press('cancel');
      expect(events).toEqual(['opened', 'confirm', 'cancel']);
    });

    it('has only a cancel button with a mouse, which places by clicking', () => {
      const { button, set } = open();
      set('placing', { ...placing, byTouch: false });
      expect(button('confirm')).toBeNull();
      expect(button('cancel')).not.toBeNull();
    });

    it.each([
      ['occupied', 'Something is in the way'],
      ['terrain', "Can't build on this ground"],
      ['outOfArea', 'Too far from a camp centre'],
      ['cutsMap', 'Would cut off part of the map'],
      ['busy', 'The camp centre is already building'],
      ['cost', 'Not enough substrate'],
    ] as const)('says why it cannot be confirmed: %s', (refusal, words) => {
      const { button, set, root, text } = open();
      set('placing', { ...placing, refusal });
      expect(button('confirm')?.disabled).toBe(true);
      expect(text(root.querySelector('[role="status"]'))).toContain(words);
    });

    it('has its status element before there is anything to announce', () => {
      const { set, root } = open();
      const status = root.querySelector('[role="status"]');
      expect(status?.textContent?.trim()).toBe('');
      set('placing', placing);
      expect(root.querySelector('[role="status"]')).toBe(status);
      expect(status?.textContent).toContain('Fuel plant');
    });

    it('keeps the focus on its buttons as they change', () => {
      const { root, press, set, button } = open();
      document.body.append(root);
      press('menu');
      button('fuelPlant')?.focus();
      press('fuelPlant');
      set('placing', placing);
      expect(document.activeElement).toBe(button('cancel'));
      set('placing', undefined);
      expect(document.activeElement).toBe(button('menu'));
      // But it takes the focus from nothing else.
      button('menu')?.blur();
      set('placing', placing);
      expect(document.activeElement).toBe(document.body);
      root.remove();
    });

    it('says that a water pump goes on ice', () => {
      const { set, root, text } = open();
      set('placing', { type: 'waterPump', byTouch: true, refusal: 'terrain' });
      expect(text(root.querySelector('[role="status"]'))).toContain('Water pumps go on ice');
    });
  });
});
