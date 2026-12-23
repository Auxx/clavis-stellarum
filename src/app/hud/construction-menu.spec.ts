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
  function open({
    touch = false,
    shown = true,
    resources = { substrate: 1000, water: 200 } as Resources,
  } = {}) {
    TestBed.configureTestingModule({ providers: [{ provide: TOUCH_DEVICE, useValue: touch }] });
    const fixture = TestBed.createComponent(ConstructionMenu);
    const set = (name: string, value: unknown) => {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('shown', shown);
    fixture.componentRef.setInput('needs', NEEDS);
    fixture.componentRef.setInput('placing', undefined);
    fixture.componentRef.setInput('constructing', undefined);
    set('resources', resources);
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="build-${name}"]`);
    const text = (element: Element | null | undefined) =>
      element?.textContent?.replace(/\s+/g, ' ').trim();
    const events: unknown[] = [];
    const menu = fixture.componentInstance;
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

  it('shows nothing and has no build button without a camp centre selected', () => {
    const { root, button, listed } = open({ shown: false });
    expect(listed()).toEqual([]);
    expect(button('menu')).toBeNull();
    expect(root.querySelector('button')).toBeNull();
    expect(root.textContent?.trim()).toBe('');
  });

  it('is headed Camp centre and lists every building with its cost, without a press (AC-BLD-002.1)', () => {
    const { root, button, listed, text } = open();
    expect(text(root.querySelector('h2'))).toBe('Camp centre');
    expect(button('menu')).toBeNull();
    expect(listed()).toEqual(CONSTRUCTIBLE_TYPES);
    for (const type of CONSTRUCTIBLE_TYPES) {
      expect(text(button(type))).toContain(`${VALUES.buildings[type].substrate} substrate`);
    }
    expect(text(button('substrateRefinery'))).toContain('Substrate refinery');
  });

  it('says what is needed first for a building that is not available (AC-BLD-002.1)', () => {
    const { button, text } = open();
    expect(button('fuelPlant')?.disabled).toBe(false);
    expect(text(button('fuelPlant'))).not.toContain('Needs');
    expect(button('gunTurret')?.disabled).toBe(true);
    expect(text(button('gunTurret'))).toContain('Needs barracks first');
    expect(text(button('vehicleFactory'))).toContain('Needs substrate refinery first');
  });

  it('says which resource is missing, and cannot be chosen (AC-ECO-001.3)', () => {
    const { button, press, text, events } = open({ resources: { substrate: 99, water: 0 } });
    expect(text(button('fuelPlant'))).toContain('Not enough substrate');
    expect(button('fuelPlant')?.disabled).toBe(true);
    press('fuelPlant');
    expect(events).toEqual([]);
  });

  describe('while a building is constructed (AC-BLD-002.11)', () => {
    it('disables every building and says what is being constructed', () => {
      const { button, set, root, text } = open();
      const line = () => root.querySelector('.busy');
      expect(line()).toBeNull();
      set('constructing', 'fuelPlant');
      for (const type of CONSTRUCTIBLE_TYPES) expect(button(type)?.disabled).toBe(true);
      expect(text(line())).toBe('Constructing: fuel plant');
      expect(root.querySelector('h2')?.nextElementSibling).toBe(line());
    });

    it('announces it after placing, in the element that was there before', () => {
      const { set, root, text } = open();
      const status = root.querySelector('[role="status"]');
      set('placing', { type: 'fuelPlant', byTouch: false, refusal: null });
      set('constructing', 'fuelPlant');
      set('placing', undefined);
      expect(root.querySelector('[role="status"]')).toBe(status);
      expect(text(status)).toBe('Constructing: fuel plant');
      set('constructing', undefined);
      expect(text(status)).toBe('');
    });

    it('still shows costs and what is needed first', () => {
      const { button, set, text } = open();
      set('constructing', 'fuelPlant');
      expect(text(button('fuelPlant'))).toContain(
        `${VALUES.buildings.fuelPlant.substrate} substrate`,
      );
      expect(text(button('barracks'))).toContain('Needs fuel plant first');
    });

    it('chooses nothing', () => {
      const { set, press, events } = open();
      set('constructing', 'fuelPlant');
      press('fuelPlant');
      expect(events).toEqual([]);
    });

    it('works again when it is finished, cancelled or destroyed, without selecting anew', () => {
      const { button, set, text, root } = open();
      set('constructing', 'barracks');
      set('constructing', undefined);
      expect(button('fuelPlant')?.disabled).toBe(false);
      expect(button('barracks')?.disabled).toBe(true);
      expect(root.querySelector('.busy')).toBeNull();
    });

    describe('the keyboard focus', () => {
      afterEach(() => document.body.replaceChildren());

      it('moves to the panel when the building that had it is disabled', () => {
        const { set, button, root } = open();
        document.body.append(root);
        button('fuelPlant')?.focus();
        set('constructing', 'fuelPlant');
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('moves to the panel after confirming a building, and is not lost', () => {
        const { set, button, root, press } = open();
        document.body.append(root);
        button('fuelPlant')?.focus();
        press('fuelPlant');
        set('placing', { type: 'fuelPlant', byTouch: false, refusal: null });
        expect(document.activeElement).toBe(button('cancel'));
        set('constructing', 'fuelPlant');
        set('placing', undefined);
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('is not taken when it was elsewhere', () => {
        const { set, root } = open();
        const other = document.createElement('button');
        document.body.append(root, other);
        other.focus();
        set('constructing', 'fuelPlant');
        expect(document.activeElement).toBe(other);
      });
    });
  });

  it('stays up to date while it is shown', () => {
    const { button, set, text } = open({ resources: { substrate: 0, water: 0 } });
    set('resources', { substrate: 100, water: 0 });
    expect(button('fuelPlant')?.disabled).toBe(false);
    expect(text(button('fuelPlant'))).not.toContain('Not enough');
    set('needs', { ...NEEDS, fuelPlant: 'campCentre' });
    expect(button('fuelPlant')?.disabled).toBe(true);
    expect(text(button('fuelPlant'))).toContain('Needs camp centre first');
  });

  it('says what was chosen and with what', () => {
    const { click, events } = open();
    click('fuelPlant', 'mouse');
    expect(events).toEqual([{ type: 'fuelPlant', byTouch: false, mouse: { x: 0, y: 0 } }]);
    click('fuelPlant', 'touch');
    expect(events.at(-1)).toEqual({ type: 'fuelPlant', byTouch: true });
  });

  it.each([true, false])(
    'goes by the device when chosen by keyboard (touchscreen: %s)',
    (touch) => {
      const { click, events } = open({ touch });
      click('fuelPlant', '');
      expect(events.at(-1)).toEqual({ type: 'fuelPlant', byTouch: touch });
    },
  );

  describe('while a building is being placed', () => {
    const placing: PlacingStatus = { type: 'fuelPlant', byTouch: true, refusal: null };

    it('has confirm and cancel buttons instead of the menu, by touch (AC-BLD-002.4)', () => {
      const { root, press, set, events, listed } = open();
      set('placing', placing);
      expect(listed()).toEqual([]);
      expect(root.querySelector('h2')).toBeNull();
      press('confirm');
      press('cancel');
      expect(events).toEqual(['confirm', 'cancel']);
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

    describe('the keyboard focus', () => {
      /** Opens the menu in the document, so that it can have the focus. */
      function choose(type: string) {
        const menu = open();
        document.body.append(menu.root);
        menu.set('needs', { ...NEEDS, barracks: null });
        menu.button(type)?.focus();
        menu.press(type);
        menu.set('placing', placing);
        return menu;
      }

      afterEach(() => document.body.replaceChildren());

      it('goes to the cancel button while placing, and back to the chosen building', () => {
        const { set, button } = choose('barracks');
        expect(document.activeElement).toBe(button('cancel'));
        set('placing', undefined);
        expect(document.activeElement).toBe(button('barracks'));
      });

      it('goes to the first building that can be chosen if the last one cannot', () => {
        const { set, button } = choose('barracks');
        set('needs', NEEDS);
        set('placing', undefined);
        expect(document.activeElement).toBe(button('fuelPlant'));
      });

      it('stays in the menu when no building can be chosen', () => {
        const { set, root } = choose('barracks');
        set('resources', { substrate: 0, water: 0 });
        set('placing', undefined);
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('moves on when the building it returned to can no longer be paid for', () => {
        const { set, button, root } = choose('barracks');
        set('placing', undefined);
        expect(document.activeElement).toBe(button('barracks'));
        // The cost is taken a moment after the menu is back.
        set('resources', { substrate: 100, water: 0 });
        expect(document.activeElement).toBe(button('fuelPlant'));
        set('resources', { substrate: 0, water: 0 });
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('is taken from nothing else', () => {
        const { set } = open();
        set('placing', placing);
        expect(document.activeElement).toBe(document.body);
        set('placing', undefined);
        expect(document.activeElement).toBe(document.body);
      });

      it('is let go when the menu goes', () => {
        const { set, button, root } = open();
        document.body.append(root);
        button('fuelPlant')?.focus();
        set('shown', false);
        expect(document.activeElement).toBe(document.body);
      });
    });

    describe('just after it', () => {
      afterEach(() => vi.restoreAllMocks());

      /** Finishes placing, and gives a way to press the menu some time after that. */
      function finish() {
        const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
        const menu = open();
        menu.set('placing', placing);
        now.mockReturnValue(5000);
        menu.set('placing', undefined);
        const clickAfter = (ms: number, pointerType: string) => {
          now.mockReturnValue(5000 + ms);
          menu.click('fuelPlant', pointerType);
        };
        return { ...menu, clickAfter };
      }

      it.each(['touch', 'mouse'])(
        'ignores the second press of a double one, which lands on the menu (%s)',
        (pointerType) => {
          const { clickAfter, events } = finish();
          clickAfter(100, pointerType);
          expect(events).toEqual([]);
          clickAfter(400, pointerType);
          expect(events).toHaveLength(1);
        },
      );

      it('takes a key press at once', () => {
        const { clickAfter, events } = finish();
        clickAfter(0, '');
        expect(events).toHaveLength(1);
      });
    });

    it('says that a water pump goes on ice', () => {
      const { set, root, text } = open();
      set('placing', { type: 'waterPump', byTouch: true, refusal: 'terrain' });
      expect(text(root.querySelector('[role="status"]'))).toContain('Water pumps go on ice');
    });
  });
});
