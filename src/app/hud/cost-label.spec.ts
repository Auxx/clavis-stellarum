import { TestBed } from '@angular/core/testing';
import type { Cost, Resources } from '../../game/economy/resources';
import { CostLabel } from './cost-label';

describe('CostLabel', () => {
  function open(cost: Cost, resources: Resources) {
    const fixture = TestBed.createComponent(CostLabel);
    fixture.componentRef.setInput('cost', cost);
    fixture.componentRef.setInput('resources', resources);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = () => root.textContent?.replace(/\s+/g, ' ').trim();
    return { fixture, text };
  }

  it('shows the cost, and nothing else when it can be paid', () => {
    expect(open({ substrate: 100 }, { substrate: 100, water: 0 }).text()).toBe('100 substrate');
    expect(open({ substrate: 200, water: 20 }, { substrate: 500, water: 50 }).text()).toBe(
      '200 substrate, 20 water',
    );
  });

  it('leaves out what costs nothing', () => {
    expect(open({ substrate: 0, water: 40 }, { substrate: 0, water: 40 }).text()).toBe('40 water');
  });

  it('says which resource is missing (AC-ECO-001.3)', () => {
    expect(open({ substrate: 100 }, { substrate: 99, water: 500 }).text()).toBe(
      '100 substrate Not enough substrate',
    );
    expect(open({ substrate: 200, water: 20 }, { substrate: 0, water: 0 }).text()).toBe(
      '200 substrate, 20 water Not enough substrate and water',
    );
  });

  it('follows the resources', () => {
    const { fixture, text } = open({ substrate: 100 }, { substrate: 0, water: 0 });
    fixture.componentRef.setInput('resources', { substrate: 100, water: 0 });
    fixture.detectChanges();
    expect(text()).toBe('100 substrate');
  });
});
