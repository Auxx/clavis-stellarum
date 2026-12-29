import { TestBed } from '@angular/core/testing';
import { CONSTRUCTIBLE_TYPES } from '../../game/buildings/availability';
import type { Resources } from '../../game/economy/resources';
import { VALUES } from '../../game/values';
import type { PlacingStatus } from '../input/placement-mode';
import { isHeardButton } from '../sound/button-sounds';
import { TOUCH_DEVICE } from './action-bar';
import { ConstructionMenu } from './construction-menu';
import type { Construction, Needs } from './hud-state';

const NEEDS: Needs = {
  fuelPlant: null,
  substrateRefinery: 'fuelPlant',
  waterPump: 'fuelPlant',
  fuelRig: 'fuelPlant',
  capacitorBank: 'vehicleFactory',
  barracks: 'fuelPlant',
  vehicleFactory: 'substrateRefinery',
  radar: 'barracks',
  gunTurret: 'barracks',
  wall: null,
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

  it('plays no button sound for confirming the place of a building (AC-SND-001.4)', () => {
    const { root, set, button } = open({ touch: true });
    expect(isHeardButton(button('fuelPlant'))).toBe(true);
    set('placing', { type: 'fuelPlant', byTouch: true, refusal: null });
    const found = (id: string) => root.querySelector(`[data-testid="build-${id}"]`);
    expect(isHeardButton(found('confirm'))).toBe(false);
    expect(isHeardButton(found('cancel'))).toBe(true);
  });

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

  it('lists only the buildings that the mission offers, in the usual order (AC-TUT-001.2)', () => {
    const { set, listed, root } = open();
    set('needs', { barracks: 'fuelPlant', fuelPlant: null } satisfies Needs);
    expect(listed()).toEqual(['fuelPlant', 'barracks']);
    expect(root.querySelectorAll('.option')).toHaveLength(2);
  });

  describe('the space between the groups (AC-BLD-002.15)', () => {
    /** The buildings that have a space above them, with only the given ones on offer. */
    function spaced(...offered: (keyof Needs)[]) {
      const { set, listed, button } = open();
      set('needs', Object.fromEntries(offered.map((type) => [type, null])) satisfies Needs);
      return listed().filter((type) => button(type)?.closest('li')?.matches('.set-apart'));
    }

    it('is above the first building for units and the first for defence', () => {
      expect(spaced(...CONSTRUCTIBLE_TYPES)).toEqual(['barracks', 'radar']);
    });

    it('moves to the next building of the group when a mission leaves the radar out', () => {
      const offered = CONSTRUCTIBLE_TYPES.filter((type) => type !== 'radar');
      expect(spaced(...offered)).toEqual(['barracks', 'gunTurret']);
    });

    it('is above the wall when it is all that a mission has for defence', () => {
      expect(spaced('fuelPlant', 'barracks', 'wall')).toEqual(['barracks', 'wall']);
    });

    it('is not there for a whole group that a mission leaves out', () => {
      expect(spaced('fuelPlant', 'waterPump', 'gunTurret', 'wall')).toEqual(['gunTurret']);
    });

    it('is never above the first building', () => {
      expect(spaced('vehicleFactory', 'wall')).toEqual(['wall']);
    });
  });

  it('lists walls with the cost of one', () => {
    const { button, text, click, events } = open();
    expect(text(button('wall'))).toBe(`Wall ${VALUES.buildings.wall.substrate} substrate`);
    click('wall', 'touch');
    expect(events).toEqual([{ type: 'wall', byTouch: true }]);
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
    const PLANT: Construction = { type: 'fuelPlant', percent: 25, count: undefined, id: 7 };

    /** Opens the menu, with what gets the row below the buildings. */
    function busy(constructing: Construction = PLANT) {
      const menu = open();
      menu.set('constructing', constructing);
      const row = () => menu.root.querySelector<HTMLElement>('.constructing');
      const cancel = () =>
        menu.root.querySelector<HTMLButtonElement>('[data-testid="constructing-cancel"]');
      const bar = () => menu.root.querySelector<HTMLProgressElement>('progress');
      const cancelled: number[] = [];
      menu.fixture.componentInstance.cancelConstruction.subscribe((id) => cancelled.push(id));
      return { ...menu, row, cancel, bar, cancelled };
    }

    it('disables every building', () => {
      const { button } = busy();
      for (const type of CONSTRUCTIBLE_TYPES) expect(button(type)?.disabled).toBe(true);
    });

    it('has a row below the buildings only while the camp centre is busy (AC-BLD-002.14)', () => {
      const { set, row, bar, root, text } = busy();
      expect(row()?.previousElementSibling).toBe(root.querySelector('ul'));
      expect(text(row())).toBe('Fuel plant ×');
      expect(bar()?.getAttribute('aria-label')).toBe('Fuel plant progress');
      set('constructing', undefined);
      expect(row()).toBeNull();
      expect(bar()).toBeNull();
    });

    it('fills up as the building rises', () => {
      const { set, bar } = busy();
      expect(bar()?.value).toBe(25);
      expect(bar()?.max).toBe(100);
      set('constructing', { ...PLANT, percent: 80 });
      expect(bar()?.value).toBe(80);
    });

    it('says how many walls are left (D-47.1)', () => {
      const { set, row, cancel, bar, text } = busy({ type: 'wall', percent: 0, count: 3, id: 9 });
      expect(text(row())).toBe('3 walls ×');
      expect(cancel()?.getAttribute('aria-label')).toBe('Cancel 3 walls');
      expect(bar()?.getAttribute('aria-label')).toBe('Wall progress');
      set('constructing', { type: 'wall', percent: 50, count: 1, id: 9 });
      expect(text(row())).toBe('1 wall ×');
    });

    it('has no line of text to see, but still says it to a screen reader', () => {
      const { root, text } = busy();
      expect(root.querySelector('.busy')).toBeNull();
      expect(text(root.querySelector('section'))).not.toContain('Constructing');
      expect(text(root.querySelector('[role="status"]'))).toBe('Constructing: fuel plant');
    });

    it('announces it after placing, in the element that was there before', () => {
      const { set, root, text } = open();
      const status = root.querySelector('[role="status"]');
      set('placing', { type: 'fuelPlant', byTouch: false, refusal: null });
      set('constructing', PLANT);
      set('placing', undefined);
      expect(root.querySelector('[role="status"]')).toBe(status);
      expect(text(status)).toBe('Constructing: fuel plant');
      set('constructing', undefined);
      expect(text(status)).toBe('');
    });

    it('still shows costs and what is needed first', () => {
      const { button, text } = busy();
      expect(text(button('fuelPlant'))).toContain(
        `${VALUES.buildings.fuelPlant.substrate} substrate`,
      );
      expect(text(button('barracks'))).toContain('Needs fuel plant first');
    });

    it('chooses nothing', () => {
      const { press, events } = busy();
      press('fuelPlant');
      expect(events).toEqual([]);
    });

    it('works again when it is finished, cancelled or destroyed, without selecting anew', () => {
      const { button, set, row } = busy({ ...PLANT, type: 'barracks' });
      set('constructing', undefined);
      expect(button('fuelPlant')?.disabled).toBe(false);
      expect(button('barracks')?.disabled).toBe(true);
      expect(row()).toBeNull();
    });

    it('cancels when the row is pressed (AC-BLD-002.14)', () => {
      const { cancel, cancelled } = busy();
      expect(cancel()?.getAttribute('aria-label')).toBe('Cancel fuel plant');
      cancel()?.click();
      expect(cancelled).toEqual([7]);
    });

    it('cannot cancel what waits for the next tick (D-22.7)', () => {
      const { cancel, cancelled, bar } = busy({ ...PLANT, percent: 0, id: undefined });
      expect(cancel()?.disabled).toBe(true);
      cancel()?.click();
      expect(cancelled).toEqual([]);
      expect(bar()?.value).toBe(0);
    });

    describe('the keyboard focus', () => {
      afterEach(() => document.body.replaceChildren());

      it('moves to the panel when the building that had it is disabled', () => {
        const { set, button, root } = open();
        document.body.append(root);
        button('fuelPlant')?.focus();
        set('constructing', PLANT);
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('moves to the panel after confirming a building, and is not lost', () => {
        const { set, button, root, press } = open();
        document.body.append(root);
        button('fuelPlant')?.focus();
        press('fuelPlant');
        set('placing', { type: 'fuelPlant', byTouch: false, refusal: null });
        expect(document.activeElement).toBe(button('cancel'));
        set('constructing', PLANT);
        set('placing', undefined);
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('moves to a building that can be chosen after cancelling', () => {
        const { set, button, root, cancel } = busy();
        document.body.append(root);
        cancel()?.focus();
        set('constructing', undefined);
        expect(document.activeElement).toBe(button('fuelPlant'));
      });

      it('stays in the menu when the row goes and nothing can be chosen', () => {
        const { set, root, cancel } = busy();
        set('resources', { substrate: 0, water: 0 });
        document.body.append(root);
        cancel()?.focus();
        set('constructing', undefined);
        expect(document.activeElement).toBe(root.querySelector('section'));
      });

      it('is not taken when it was elsewhere', () => {
        const { set, root } = open();
        const other = document.createElement('button');
        document.body.append(root, other);
        other.focus();
        set('constructing', PLANT);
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

    it('cannot be confirmed where the building may not go', () => {
      const { button, set } = open();
      set('placing', { ...placing, refusal: 'occupied' });
      expect(button('confirm')?.disabled).toBe(true);
    });

    describe('a line of walls (AC-BLD-006.2)', () => {
      const walls: PlacingStatus = {
        type: 'wall',
        byTouch: true,
        refusal: null,
        walls: 4,
        substrate: 80,
      };

      it('has the number of walls and the total cost on the confirm button', () => {
        const { button, set, text } = open();
        set('placing', walls);
        expect(text(button('confirm'))).toBe('Confirm 4 walls 80 substrate');
        // The name for screen readers is the text, so it says the same.
        expect(button('confirm')?.hasAttribute('aria-label')).toBe(false);
        set('placing', { ...walls, walls: 1, substrate: 20 });
        expect(text(button('confirm'))).toBe('Confirm 1 wall 20 substrate');
      });

      it('shows them beside the cancel button with a mouse, which has no confirm button', () => {
        const { button, set, root, text } = open();
        set('placing', { ...walls, byTouch: false });
        expect(button('confirm')).toBeNull();
        expect(text(root.querySelector('.placing'))).toBe('4 walls 80 substrate Cancel');
      });

      it('has only Confirm, disabled, where no wall can go', () => {
        const { button, set, text } = open();
        set('placing', { ...walls, refusal: 'occupied', walls: 0, substrate: 0 });
        expect(button('confirm')?.disabled).toBe(true);
        expect(text(button('confirm'))).toBe('Confirm');
      });

      it('still shows the cost that the player cannot pay', () => {
        const { button, set, text } = open({ resources: { substrate: 50, water: 0 } });
        set('placing', { ...walls, refusal: 'cost' });
        expect(button('confirm')?.disabled).toBe(true);
        expect(text(button('confirm'))).toContain('4 walls 80 substrate');
      });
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
  });
});
