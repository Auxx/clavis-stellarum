import { TestBed } from '@angular/core/testing';
import type { Resources } from '../../game/economy/resources';
import type { FuelLevel } from './hud-state';
import { ResourceBar } from './resource-bar';

describe('ResourceBar', () => {
  function open(resources: Resources, fuel: FuelLevel, waterRate?: number) {
    const fixture = TestBed.createComponent(ResourceBar);
    const set = (nextResources: Resources, nextFuel: FuelLevel) => {
      fixture.componentRef.setInput('resources', nextResources);
      fixture.componentRef.setInput('fuel', nextFuel);
      fixture.detectChanges();
    };
    const setRate = (rate: number | undefined) => {
      fixture.componentRef.setInput('waterRate', rate);
      fixture.detectChanges();
    };
    fixture.componentRef.setInput('waterRate', waterRate);
    set(resources, fuel);
    const root = fixture.nativeElement as HTMLElement;
    const text = (testId: string) =>
      root.querySelector(`[data-testid="${testId}"]`)?.textContent.replace(/\s+/g, ' ').trim();
    const warning = () => root.querySelector('[data-testid="fuel-warning"]');
    const rate = () => root.querySelector('[data-testid="resource-water-rate"]');
    /** What the player sees of the rate, and what a screen reader says of it. */
    const shown = () => rate()?.querySelector('[aria-hidden="true"]')?.textContent.trim();
    const spoken = () => rate()?.querySelector(':not([aria-hidden])')?.textContent.trim();
    return { root, set, setRate, text, warning, rate, shown, spoken };
  }

  it('shows substrate, water, and fuel as production against need (AC-APP-003.3)', () => {
    const { root, text, warning } = open(
      { substrate: 1000, water: 200 },
      { production: 100, need: 50 },
    );
    // What a screen reader says, without what is only there to be seen on narrow screens.
    const labels = [...root.querySelectorAll('dt')].map((term) => {
      const copy = term.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
      return copy.textContent.trim();
    });
    expect(labels).toEqual(['Substrate', 'Water', 'Fuel']);
    // The one long word has a short form for narrow screens.
    expect(root.querySelector('dt [aria-hidden="true"]')?.textContent.trim()).toBe('Sub.');
    expect(text('resource-substrate')).toBe('1,000');
    expect(text('resource-water')).toBe('200');
    expect(text('resource-fuel')).toBe('100 / 50');
    expect(warning()).toBeNull();
  });

  it('follows the amounts as they change', () => {
    const { set, text } = open({ substrate: 1000, water: 200 }, { production: 0, need: 0 });
    set({ substrate: 850, water: 213 }, { production: 200, need: 120 });
    expect(text('resource-substrate')).toBe('850');
    expect(text('resource-water')).toBe('213');
    expect(text('resource-fuel')).toBe('200 / 120');
  });

  it('warns when the need is higher than production (AC-ECO-004.1)', () => {
    const { set, text, warning } = open({ substrate: 0, water: 0 }, { production: 60, need: 100 });
    expect(text('resource-fuel')).toBe('60 / 100 Low');
    expect(warning()?.textContent.trim()).toBe('Low');
    // Exactly enough is no shortage.
    set({ substrate: 0, water: 0 }, { production: 100, need: 100 });
    expect(warning()).toBeNull();
  });

  it('shows whole numbers, and never more fuel than there is', () => {
    const { text, warning } = open(
      { substrate: 99.7, water: 12.5 },
      { production: 79.9, need: 80 },
    );
    expect(text('resource-substrate')).toBe('99');
    expect(text('resource-water')).toBe('12');
    expect(text('resource-fuel')).toBe('79 / 80 Low');
    expect(warning()).not.toBeNull();
  });

  it('shows the water per second after the stored water, with one decimal (AC-ECO-003.3)', () => {
    const { root, setRate, text, shown, spoken, rate } = open(
      { substrate: 0, water: 200 },
      { production: 100, need: 40 },
      2,
    );
    expect(shown()).toBe('+2.0/s');
    expect(spoken()).toBe('2.0 water per second');
    // In the water's own place, and not part of the stored amount.
    expect(text('resource-water')).toBe('200');
    expect(root.querySelector('[data-testid="resource-water"]')?.nextElementSibling).toBe(rate());
    // A share of the need that is covered.
    setRate((2 * 100) / 140);
    expect(shown()).toBe('+1.4/s');
    expect(spoken()).toBe('1.4 water per second');
  });

  it('shows zero when the pumps stand still for lack of fuel', () => {
    const { shown, spoken } = open({ substrate: 0, water: 0 }, { production: 0, need: 20 }, 0);
    expect(shown()).toBe('+0.0/s');
    expect(spoken()).toBe('0.0 water per second');
  });

  it('shows no water per second without a finished pump (D-25.3)', () => {
    const { setRate, rate } = open({ substrate: 0, water: 0 }, { production: 0, need: 0 });
    expect(rate()).toBeNull();
    setRate(1);
    expect(rate()).not.toBeNull();
    setRate(undefined);
    expect(rate()).toBeNull();
  });
});
