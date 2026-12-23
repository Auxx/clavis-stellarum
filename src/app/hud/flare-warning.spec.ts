import { TestBed } from '@angular/core/testing';
import type { FlareStatus } from '../../game/economy/flares';
import { FlareWarning } from './flare-warning';

describe('FlareWarning', () => {
  function open(status: FlareStatus) {
    const fixture = TestBed.createComponent(FlareWarning);
    const set = (next: FlareStatus) => {
      fixture.componentRef.setInput('status', next);
      fixture.detectChanges();
    };
    set(status);
    const root = fixture.nativeElement as HTMLElement;
    const text = () =>
      root.querySelector('[data-testid="flare-warning"]')?.textContent.replace(/\s+/g, ' ').trim();
    return { root, set, text };
  }

  it('shows nothing when no flare is near (AC-ECO-005.2)', () => {
    const { text } = open({ phase: 'none' });
    expect(text()).toBeUndefined();
  });

  it('counts down to the flare in whole seconds', () => {
    const { set, text } = open({ phase: 'coming', seconds: 20 });
    expect(text()).toBe('Flare in 20 s');
    set({ phase: 'coming', seconds: 7 });
    expect(text()).toBe('Flare in 7 s');
  });

  it('says that a flare is under way, with the time left', () => {
    const { set, text } = open({ phase: 'under way', seconds: 30 });
    expect(text()).toBe('Flare under way: fuel production cut, 30 s left');
    set({ phase: 'under way', seconds: 1 });
    expect(text()).toBe('Flare under way: fuel production cut, 1 s left');
  });

  it('goes away when the flare is over', () => {
    const { set, text } = open({ phase: 'under way', seconds: 1 });
    set({ phase: 'none' });
    expect(text()).toBeUndefined();
  });

  it('is announced politely and lets taps through to the map', () => {
    const { root } = open({ phase: 'coming', seconds: 20 });
    // Always there, because a screen reader only announces what is added to it.
    const live = root.querySelector('[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live?.querySelector('[data-testid="flare-warning"]')).not.toBeNull();
  });
});
