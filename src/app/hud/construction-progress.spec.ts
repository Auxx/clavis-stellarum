import { TestBed } from '@angular/core/testing';
import { ConstructionProgress } from './construction-progress';
import type { Site } from './hud-state';

describe('ConstructionProgress', () => {
  function open(site: Site | undefined) {
    const fixture = TestBed.createComponent(ConstructionProgress);
    const set = (value: Site | undefined) => {
      fixture.componentRef.setInput('site', value);
      fixture.detectChanges();
    };
    set(site);
    const root = fixture.nativeElement as HTMLElement;
    const bar = () => root.querySelector('progress');
    const cancel = () => root.querySelector<HTMLButtonElement>('[data-testid="site-cancel"]');
    const cancelled: number[] = [];
    fixture.componentInstance.cancelSite.subscribe((id) => cancelled.push(id));
    return { root, set, bar, cancel, cancelled };
  }
  const plant: Site = { id: 4, type: 'fuelPlant', percent: 25, cancellable: true };

  it('shows nothing without a site', () => {
    const { root } = open(undefined);
    expect(root.textContent?.trim()).toBe('');
  });

  it('shows the progress of the building, and a cancel button (AC-BLD-002.7)', () => {
    const { root, bar, cancel, cancelled, set } = open(plant);
    expect(root.textContent).toContain('Fuel plant');
    expect(root.textContent).toContain('25%');
    expect(bar()?.value).toBe(25);
    expect(bar()?.getAttribute('aria-label')).toBe('Fuel plant construction');
    cancel()?.click();
    expect(cancelled).toEqual([4]);
    set({ ...plant, percent: 60 });
    expect(bar()?.value).toBe(60);
  });

  it('has no cancel button for a camp centre that is deploying (AC-BLD-001.3)', () => {
    const { bar, cancel } = open({ ...plant, type: 'campCentre', cancellable: false });
    expect(bar()?.value).toBe(25);
    expect(cancel()).toBeNull();
  });
});
