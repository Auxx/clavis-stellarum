import { DeferBlockState, TestBed } from '@angular/core/testing';
import { type LoadedSave, NEW_SAVE } from '../campaign/save';
import { fakeFullScreen } from '../settings/testing/fake-full-screen';
import { StartScreen } from './start-screen';
import { TEST_MODE } from './test-mode';

const FOUND: LoadedSave = {
  status: 'found',
  save: NEW_SAVE,
};

function open(saved: LoadedSave = { status: 'none' }, next?: string) {
  const fixture = TestBed.createComponent(StartScreen);
  fixture.componentRef.setInput('saved', saved);
  fixture.componentRef.setInput('next', next);
  const chosen: string[] = [];
  fixture.componentInstance.resumed.subscribe(() => chosen.push('resumed'));
  fixture.componentInstance.startedNew.subscribe(() => chosen.push('new'));
  fixture.componentInstance.practised.subscribe(({ scenario }) => chosen.push(scenario.name));
  fixture.componentInstance.artworkOpened.subscribe(() => chosen.push('artwork'));
  fixture.componentInstance.settingsOpened.subscribe(() => chosen.push('settings'));
  fixture.componentInstance.updated.subscribe(() => chosen.push('update'));
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const labels = () => [...root.querySelectorAll('button')].map((one) => one.textContent.trim());
  const press = (id: string) => {
    root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
    fixture.detectChanges();
  };
  return { fixture, root, chosen, labels, press };
}

describe('StartScreen', () => {
  it('shows the game name, and without a save only a new campaign (AC-APP-002.1, AC-SAV-002.1)', () => {
    const { root, labels, press, chosen } = open();
    expect(root.querySelector('h1')?.textContent).toContain('Clavis Stellarum');
    expect(labels()).toEqual(['New campaign', 'Settings']);
    // With nothing to replace, nothing is asked.
    press('new-campaign');
    expect(chosen).toEqual(['new']);
  });

  it('offers to continue a save first, and names the next mission (AC-SAV-002.1)', () => {
    const { labels, press, chosen } = open(FOUND, 'First instalment');
    expect(labels()).toEqual(['Continue: First instalment', 'New campaign', 'Settings']);
    press('continue');
    expect(chosen).toEqual(['resumed']);
  });

  it('offers a new version only when there is one (AC-OFF-002.2)', () => {
    const { fixture, labels, press, chosen } = open(FOUND);
    expect(labels()).not.toContain('Update');
    fixture.componentRef.setInput('updateReady', true);
    fixture.detectChanges();
    expect(labels()).toEqual(['Continue', 'New campaign', 'Settings', 'Update']);
    press('update');
    expect(chosen).toEqual(['update']);
    // Nothing else is asked while the question about the save is.
    press('new-campaign');
    expect(labels()).not.toContain('Update');
  });

  it('says that there is a choice, in place of a name (REQ-HUB-009)', () => {
    const { fixture, labels } = open(FOUND, 'The hot edge');
    fixture.componentRef.setInput('choice', true);
    fixture.detectChanges();
    expect(labels()[0]).toBe('Continue: choose a mission');
  });

  it('names no mission after the last one', () => {
    expect(open(FOUND).labels()[0]).toBe('Continue');
  });

  it('shows no choice until the save is loaded, so that none is wrong or moves', () => {
    const { root, fixture, labels } = open();
    fixture.componentRef.setInput('saved', undefined);
    fixture.detectChanges();
    expect(labels()).toEqual([]);
    expect(root.querySelector('h1')).not.toBeNull();
  });

  it.each([
    ['a save', FOUND],
    ["one that can't be read", { status: 'unreadable' }],
  ] as const)('asks before a new campaign replaces %s (AC-SAV-002.3, AC-SAV-001.6)', (_, saved) => {
    const { root, labels, press, chosen } = open(saved);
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
    const { root, labels } = open({ status: 'unreadable' });
    expect(root.querySelector('[data-testid="save-unreadable"]')?.textContent).toContain(
      "can't be read",
    );
    expect(labels()).toEqual(['New campaign', 'Settings']);
    expect(open(FOUND).root.querySelector('[data-testid="save-unreadable"]')).toBeNull();
  });

  it('has "Settings" last, and no button for full screen (AC-SET-001.1, AC-SET-003.4)', () => {
    fakeFullScreen();
    const { labels, press, chosen } = open(FOUND);
    expect(labels()).toEqual(['Continue', 'New campaign', 'Settings']);
    press('settings');
    expect(chosen).toEqual(['settings']);
  });

  it('replaces the choices with the play tests and back, when the address asks for them (REQ-APP-008)', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: TEST_MODE, useValue: true }] });
    const { fixture, root, labels, press, chosen } = open(FOUND);
    const choices = ['Continue', 'New campaign', 'Practice battle', 'Artwork', 'Settings'];
    expect(labels()).toEqual(choices);
    // The list is a part of its own, which the test loads as the browser does.
    const openList = async () => {
      press('practice-battle');
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(root.querySelector('app-play-test-list')).not.toBeNull();
      });
    };
    await openList();
    expect(root.querySelector('[data-testid="new-campaign"]')).toBeNull();
    press('play-back');
    expect(labels()).toEqual(choices);
    expect(chosen).toEqual([]);
    await openList();
    press('play-arrival-fee');
    expect(chosen).toEqual(['arrival-fee']);
  });

  it('says that the play tests could not be loaded, and goes back to the choices', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: TEST_MODE, useValue: true }] });
    const { fixture, root, press, labels } = open();
    press('practice-battle');
    const [block] = await fixture.getDeferBlocks();
    await block?.render(DeferBlockState.Error);
    expect(root.textContent).toContain("couldn't be loaded");
    press('goal-start');
    expect(labels()).toContain('Practice battle');
  });

  it('opens the artwork, when the address asks for it (AC-APP-009.1)', () => {
    TestBed.configureTestingModule({ providers: [{ provide: TEST_MODE, useValue: true }] });
    const { press, chosen } = open();
    press('artwork');
    expect(chosen).toEqual(['artwork']);
  });
});
