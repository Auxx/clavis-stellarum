import { TestBed } from '@angular/core/testing';
import { CancelSite } from './cancel-site';
import type { Site } from './hud-state';

describe('CancelSite', () => {
  function open(site: Site | undefined) {
    const fixture = TestBed.createComponent(CancelSite);
    fixture.componentRef.setInput('site', site);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const cancelled: number[] = [];
    fixture.componentInstance.cancelSite.subscribe((id) => cancelled.push(id));
    return { button: root.querySelector('button'), cancelled };
  }
  const plant: Site = { id: 4, type: 'fuelPlant', percent: 25, cancellable: true };

  it('shows nothing without a site', () => {
    expect(open(undefined).button).toBeNull();
  });

  it('cancels the building (AC-BLD-002.7)', () => {
    const { button, cancelled } = open(plant);
    button?.click();
    expect(cancelled).toEqual([4]);
  });

  it('has no button for a camp centre that is deploying (AC-BLD-001.3)', () => {
    expect(open({ ...plant, type: 'campCentre', cancellable: false }).button).toBeNull();
  });
});
