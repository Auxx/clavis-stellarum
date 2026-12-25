import { TestBed } from '@angular/core/testing';
import { HUB_BUILDINGS, NEW_VISIT, type Offers, type Visit } from '../../game/campaign/visit';
import { VisitBar } from './visit-bar';

const NOTHING: Offers = { research: [], buildings: [], miniGames: [] };
const RESEARCH_ONLY: Offers = { ...NOTHING, research: ['flareProtection', 'strongerWalls'] };

describe('VisitBar', () => {
  function open(offers: Offers, visit: Partial<Visit> = {}) {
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
    const all = open({ ...RESEARCH_ONLY, buildings: HUB_BUILDINGS });
    expect(ids(all.buttons())).toEqual(['visit-research', 'visit-build']);
    all.buttons().forEach((button) => button.click());
    expect(all.opened).toEqual(['research', 'build']);
  });

  it('marks what is still to do, and then names what was chosen (AC-HUB-005.2, 005.5)', () => {
    const offers = { ...RESEARCH_ONLY, buildings: HUB_BUILDINGS };
    const [research, build] = open(offers, { building: 'clinic' }).buttons();
    expect(research?.querySelector('.sign')?.textContent).toBe('!');
    expect(research?.querySelector('.spoken')?.textContent).toBe('Research, choose one');
    expect(build?.querySelector('.sign')).toBeNull();
    expect(build?.querySelector('.state')?.textContent).toBe('Clinic');
    expect(build?.querySelector('.spoken')?.textContent).toBe('Build, chosen: Clinic');
  });
});
