import { TestBed } from '@angular/core/testing';
import type { Resources } from '../../game/economy/resources';
import type { FuelLevel } from './hud-state';
import { ResourceBar } from './resource-bar';

describe('ResourceBar', () => {
  function open(resources: Resources, fuel: FuelLevel) {
    const fixture = TestBed.createComponent(ResourceBar);
    const set = (nextResources: Resources, nextFuel: FuelLevel) => {
      fixture.componentRef.setInput('resources', nextResources);
      fixture.componentRef.setInput('fuel', nextFuel);
      fixture.detectChanges();
    };
    set(resources, fuel);
    const root = fixture.nativeElement as HTMLElement;
    const text = (testId: string) =>
      root.querySelector(`[data-testid="${testId}"]`)?.textContent.replace(/\s+/g, ' ').trim();
    const warning = () => root.querySelector('[data-testid="fuel-warning"]');
    return { root, set, text, warning };
  }

  it('shows substrate, water, and fuel as production against need (AC-APP-003.3)', () => {
    const { root, text, warning } = open(
      { substrate: 1000, water: 200 },
      { production: 100, need: 50 },
    );
    const labels = [...root.querySelectorAll('dt')].map((term) => term.textContent.trim());
    expect(labels).toEqual(['Substrate', 'Water', 'Fuel']);
    expect(text('resource-substrate')).toBe('1000');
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
});
