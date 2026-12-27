import { TestBed } from '@angular/core/testing';
import { RESEARCH_BUILDINGS, NEW_VISIT } from '../../game/campaign/visit';
import type { ShownOffers, ShownVisit } from './shown';
import { VisitBar } from './visit-bar';

const NOTHING: ShownOffers = { research: [], buildings: [], miniGames: [] };
const RESEARCH_ONLY: ShownOffers = { ...NOTHING, research: ['flareProtection', 'strongerWalls'] };

describe('VisitBar', () => {
  function open(offers: ShownOffers, visit: Partial<ShownVisit> = {}) {
    const fixture = TestBed.createComponent(VisitBar);
    fixture.componentRef.setInput('offers', offers);
    fixture.componentRef.setInput('visit', { ...NEW_VISIT, ...visit });
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe((id) => opened.push(id));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = () => [...root.querySelectorAll('button')];
    return { buttons, opened };
  }
  const ids = (buttons: HTMLElement[]) => buttons.map((button) => button.dataset['testid']);

  it('has a button only for what is open (AC-HUB-005.2)', () => {
    expect(open(NOTHING).buttons()).toEqual([]);
    expect(ids(open(RESEARCH_ONLY).buttons())).toEqual(['visit-research']);
    const all = open({ ...RESEARCH_ONLY, buildings: RESEARCH_BUILDINGS });
    expect(ids(all.buttons())).toEqual(['visit-research', 'visit-build']);
    all.buttons().forEach((button) => button.click());
    expect(all.opened).toEqual(['research', 'build']);
  });

  it('marks what is still to do, and then names what was chosen (AC-HUB-005.2, 005.5)', () => {
    const offers = { ...RESEARCH_ONLY, buildings: RESEARCH_BUILDINGS };
    const [research, build] = open(offers, { building: 'clinic' }).buttons();
    expect(research?.querySelector('.sign')?.textContent).toBe('!');
    expect(research?.querySelector('.spoken')?.textContent).toBe('Research, choose one');
    expect(build?.querySelector('.sign')).toBeNull();
    expect(build?.querySelector('.state')?.textContent).toBe('Clinic');
    expect(build?.querySelector('.spoken')?.textContent).toBe('Build, chosen: Clinic');
  });

  it.each([
    [null, 'One attempt', 'Mini game, one attempt', true],
    [
      { game: 'implantTuning', won: true },
      'Boost won',
      'Mini game, boost won: All units do 10% more damage in the next mission.',
      false,
    ],
    [{ game: 'supplyHack', won: false }, 'No boost', 'Mini game, no boost this time', false],
  ] as const)(
    'shows the one attempt at a mini game, and what came of it: %o (AC-HUB-005.2, 008.2)',
    (miniGame, state, spoken, toDo) => {
      // None is offered once one was started.
      const offers: ShownOffers = { ...NOTHING, miniGames: miniGame ? [] : ['supplyHack'] };
      const { buttons, opened } = open(offers, { miniGame });
      expect(ids(buttons())).toEqual(['visit-game']);
      const [game] = buttons();
      expect(game?.querySelector('.state')?.textContent).toBe(state);
      expect(game?.querySelector('.spoken')?.textContent).toBe(spoken);
      expect(game?.querySelector('.sign') !== null).toBe(toDo);
      game?.click();
      expect(opened).toEqual(['game']);
    },
  );
});
