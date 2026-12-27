import { TestBed } from '@angular/core/testing';
import { ADVANCED_RESEARCH, RESEARCH, type Research } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { gainOf, ResearchDialog } from './research-dialog';

describe('gainOf', () => {
  // The table in values.md (AC-HUB-006.1).
  it.each([
    ['flareProtection', '2', '1'],
    ['strongerWalls', '300', '450'],
    ['tougherInfantry', '100%', '120%'],
    ['sharperInfantry', '100%', '115%'],
    ['strongerTurrets', '25', '30'],
    ['productivePlants', '100', '120'],
    ['largerLoads', '100', '130'],
    ['fasterPumps', '1', '1.25'],
    ['tougherVehicles', '100%', '115%'],
    ['fasterTraining', '100%', '125%'],
    ['tougherBuildings', '100%', '120%'],
    ['longerOvercharge', '25', '35'],
    ['betterRefining', '100%', '115%'],
    ['fasterHarvesters', '1.5', '1.8'],
  ] as const)('says what %s changes', (research, from, to) => {
    expect(gainOf(research, TestBed.inject(Texts))).toEqual({ from, to });
  });
});

describe('ResearchDialog', () => {
  function open(offered: readonly Research[], current: Research | null = null) {
    const fixture = TestBed.createComponent(ResearchDialog);
    fixture.componentRef.setInput('offered', offered);
    fixture.componentRef.setInput('current', current);
    const confirmed: Research[] = [];
    fixture.componentInstance.confirmed.subscribe((id) => confirmed.push(id));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const cards = () => [...root.querySelectorAll<HTMLElement>('app-choice-card button')];
    const headings = () => [...root.querySelectorAll('h3')].map((one) => one.textContent);
    const press = (id: string) => {
      root.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();
      fixture.detectChanges();
    };
    return { root, cards, headings, press, confirmed };
  }

  it('has a card for each option, with what changes, also read out (AC-HUB-006.1, 006.2)', () => {
    const { cards, headings } = open(['flareProtection', 'strongerWalls']);
    expect(cards()).toHaveLength(2);
    expect(cards()[1]?.textContent).toContain('Stronger walls');
    expect(cards()[1]?.textContent).toContain('Health of every wall');
    expect(cards()[1]?.querySelector('.spoken')?.textContent).toBe('From 300 to 450');
    // One group needs no name.
    expect(headings()).toEqual([]);
  });

  it('groups them by building once there is one', () => {
    expect(open(Object.keys(RESEARCH) as Research[]).headings()).toEqual([
      'General',
      'Clinic',
      'Workshop',
      'Market',
    ]);
    expect(open(['largerLoads']).headings()).toEqual(['Market']);
  });

  it('puts advanced research after that of its building, and names the upgrade (AC-HUB-010.3)', () => {
    const all = [...Object.keys(RESEARCH), ...Object.keys(ADVANCED_RESEARCH)] as Research[];
    const { headings, cards } = open(all);
    expect(headings()).toEqual([
      'General',
      'Clinic',
      'Clinic, upgraded',
      'Workshop',
      'Workshop, upgraded',
      'Market',
      'Market, upgraded',
    ]);
    expect(cards()).toHaveLength(14);
    expect(cards()[4]?.dataset['testid']).toBe('research-tougherVehicles');
    expect(open(['betterRefining']).headings()).toEqual(['Market, upgraded']);
  });

  it('opens with what was chosen before, and gives what is picked at the end (AC-HUB-005.4)', () => {
    const { cards, press, confirmed } = open(['flareProtection', 'strongerWalls'], 'strongerWalls');
    const pressed = () => cards().map((card) => card.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'true']);
    press('research-flareProtection');
    expect(pressed()).toEqual(['true', 'false']);
    expect(confirmed).toEqual([]);
    press('choice-confirm');
    expect(confirmed).toEqual(['flareProtection']);
  });
});
