import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type LoadedSave, NEW_SAVE } from '../campaign/save';
import { TEST_MODE } from './play-test-list';
import { StartScreen } from './start-screen';

const FOUND: LoadedSave = {
  status: 'found',
  save: NEW_SAVE,
};

/** jsdom has no full screen, so this adds one to the document. */
function open(fullscreenEnabled: boolean, saved: LoadedSave = { status: 'none' }, next?: string) {
  const document = TestBed.inject(DOCUMENT);
  let element: Element | null = null;
  const change = (to: Element | null) => {
    element = to;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  const define = (target: object, name: string, value: PropertyDescriptor) => {
    Object.defineProperty(target, name, { configurable: true, ...value });
    onTestFinished(() => void Reflect.deleteProperty(target, name));
  };
  define(document, 'fullscreenEnabled', { value: fullscreenEnabled });
  define(document, 'fullscreenElement', { get: () => element });
  define(document, 'exitFullscreen', { value: () => change(null) });
  define(document.documentElement, 'requestFullscreen', {
    value: () => change(document.documentElement),
  });
  const fixture = TestBed.createComponent(StartScreen);
  fixture.componentRef.setInput('saved', saved);
  fixture.componentRef.setInput('next', next);
  const chosen: string[] = [];
  fixture.componentInstance.resumed.subscribe(() => chosen.push('resumed'));
  fixture.componentInstance.startedNew.subscribe(() => chosen.push('new'));
  fixture.componentInstance.practised.subscribe(({ scenario }) => chosen.push(scenario.name));
  fixture.componentInstance.artworkOpened.subscribe(() => chosen.push('artwork'));
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const full = () => root.querySelector<HTMLButtonElement>('[data-testid="full-screen"]');
  const labels = () => [...root.querySelectorAll('button')].map((one) => one.textContent.trim());
  const press = (id: string) => {
    root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
    fixture.detectChanges();
  };
  return { fixture, root, full, change, chosen, labels, press };
}

describe('StartScreen', () => {
  it('shows the game name, and without a save only a new campaign (AC-APP-002.1, AC-SAV-002.1)', () => {
    const { root, labels, press, chosen } = open(false);
    expect(root.querySelector('h1')?.textContent).toContain('Clavis Stellarum');
    expect(labels()).toEqual(['New campaign']);
    // With nothing to replace, nothing is asked.
    press('new-campaign');
    expect(chosen).toEqual(['new']);
  });

  it('offers to continue a save first, and names the next mission (AC-SAV-002.1)', () => {
    const { labels, press, chosen } = open(false, FOUND, 'First instalment');
    expect(labels()).toEqual(['Continue: First instalment', 'New campaign']);
    press('continue');
    expect(chosen).toEqual(['resumed']);
  });

  it('says that there is a choice, in place of a name (REQ-HUB-009)', () => {
    const { fixture, labels } = open(false, FOUND, 'The hot edge');
    fixture.componentRef.setInput('choice', true);
    fixture.detectChanges();
    expect(labels()[0]).toBe('Continue: choose a mission');
  });

  it('names no mission after the last one', () => {
    expect(open(false, FOUND).labels()[0]).toBe('Continue');
  });

  it('shows no choice until the save is loaded, so that none is wrong or moves', () => {
    const { root, fixture, labels } = open(true);
    fixture.componentRef.setInput('saved', undefined);
    fixture.detectChanges();
    expect(labels()).toEqual([]);
    expect(root.querySelector('h1')).not.toBeNull();
  });

  it.each([
    ['a save', FOUND],
    ["one that can't be read", { status: 'unreadable' }],
  ] as const)('asks before a new campaign replaces %s (AC-SAV-002.3, AC-SAV-001.6)', (_, saved) => {
    const { root, labels, press, chosen } = open(false, saved);
    press('new-campaign');
    expect(chosen).toEqual([]);
    expect(root.textContent).toContain('Start a new campaign?');
    // The safe one is first, where the button was that asked.
    expect(labels()).toEqual(['Cancel', 'New campaign']);
    press('new-cancel');
    expect(chosen).toEqual([]);
    expect(root.textContent).not.toContain('Start a new campaign?');
    press('new-campaign');
    press('new-confirm');
    expect(chosen).toEqual(['new']);
  });

  it("tells of a save that can't be read, and doesn't offer to continue it (AC-SAV-001.6)", () => {
    const { root, labels } = open(false, { status: 'unreadable' });
    expect(root.querySelector('[data-testid="save-unreadable"]')?.textContent).toContain(
      "can't be read",
    );
    expect(labels()).toEqual(['New campaign']);
    expect(open(false, FOUND).root.querySelector('[data-testid="save-unreadable"]')).toBeNull();
  });

  it('switches to full screen and back, and follows other ways out (AC-APP-002.3)', () => {
    const { fixture, full, change } = open(true);
    const text = () => {
      fixture.detectChanges();
      return full()?.textContent.trim();
    };
    expect(text()).toBe('Full screen');
    full()?.click();
    expect(text()).toBe('Exit full screen');
    full()?.click();
    expect(text()).toBe('Full screen');
    full()?.click();
    void change(null);
    expect(text()).toBe('Full screen');
  });

  it('has no full screen button where the browser has no full screen (AC-APP-002.3)', () => {
    expect(open(false).full()).toBeNull();
  });

  it('replaces the choices with the play tests and back, when the address asks for them (REQ-APP-008)', () => {
    TestBed.configureTestingModule({ providers: [{ provide: TEST_MODE, useValue: true }] });
    const { root, labels, press, chosen } = open(false, FOUND);
    const choices = ['Continue', 'New campaign', 'Practice battle', 'Artwork'];
    expect(labels()).toEqual(choices);
    press('practice-battle');
    expect(root.querySelector('[data-testid="new-campaign"]')).toBeNull();
    press('play-back');
    expect(labels()).toEqual(choices);
    expect(chosen).toEqual([]);
    press('practice-battle');
    press('play-arrival-fee');
    expect(chosen).toEqual(['arrival-fee']);
  });

  it('opens the artwork, when the address asks for it (AC-APP-009.1)', () => {
    TestBed.configureTestingModule({ providers: [{ provide: TEST_MODE, useValue: true }] });
    const { press, chosen } = open(false);
    press('artwork');
    expect(chosen).toEqual(['artwork']);
  });
});
