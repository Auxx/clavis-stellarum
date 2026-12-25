import { TestBed } from '@angular/core/testing';
import type { CampaignMission } from '../../game/campaign/missions';
import { DIALOGUE } from '../../game/story/dialogue';
import { MissionDialog } from './mission-dialog';
import type { NextMission } from './next-mission';

/** A mission on offer. Not all are in the game yet, so the name is that of another. */
const offer = (mission: CampaignMission, more: Partial<NextMission> = {}): NextMission => ({
  mission,
  harder: false,
  name: DIALOGUE.hotEdge.name,
  briefing: DIALOGUE.hotEdge.briefing,
  seen: false,
  ...more,
});

describe('MissionDialog', () => {
  function open(
    offered: readonly NextMission[],
    current: CampaignMission | null = null,
    won: readonly CampaignMission[] = ['arrivalFee', 'firstInstalment', 'foundation'],
  ) {
    const fixture = TestBed.createComponent(MissionDialog);
    fixture.componentRef.setInput('offered', offered);
    fixture.componentRef.setInput('current', current);
    fixture.componentRef.setInput('won', won);
    const heard: string[] = [];
    fixture.componentInstance.briefed.subscribe(({ mission }) => heard.push(`brief ${mission}`));
    fixture.componentInstance.started.subscribe(({ mission }) => heard.push(`start ${mission}`));
    fixture.componentInstance.left.subscribe(() => heard.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const label = (id: string) => find(id)?.textContent.trim();
    const lead = () => root.querySelector('#choice-lead')?.textContent;
    return { root, find, press, label, lead, heard };
  }

  it('says what each mission is called, is about and brings (AC-HUB-009.1)', () => {
    const { find, lead } = open([offer('hotEdge'), offer('darkEdge')]);
    const hot = find('mission-hotEdge')?.textContent;
    expect(hot).toContain('The hot edge');
    expect(hot).toContain('Take a second camp past El Mandato along the hot side');
    expect(hot).toContain('Many flares');
    expect(hot).not.toContain('Harder');
    expect(find('mission-darkEdge')?.textContent).toMatch(/large ice deposit.*Much wildlife/s);
    expect(lead()).toContain('comes back once, harder');
  });

  it('says what has changed in one that comes back, and only there (AC-HUB-009.2)', () => {
    const { find, lead } = open([offer('collateral'), offer('darkEdge', { harder: true })]);
    expect(find('mission-darkEdge')?.textContent).toContain('Harder now: El Mandato have taken');
    expect(find('mission-collateral')?.textContent).not.toContain('Harder');
    expect(lead()).toContain('the mission you turned down');
  });

  it('shows the land held from the choices before, not from the tutorial', () => {
    const { find } = open([offer('collateral'), offer('darkEdge')], null, [
      'foundation',
      'hotEdge',
    ]);
    const held = [
      ...(find('mission-collateral')?.querySelectorAll<SVGElement>('[data-held]') ?? []),
    ];
    expect(held.map((place) => place.dataset['held'])).toEqual(['city', 'hotEdge']);
  });

  it('leads to the briefing of the picked one, once one is picked', () => {
    const { find, press, label, heard } = open([offer('hotEdge'), offer('darkEdge')]);
    expect(find('choice-confirm')?.disabled).toBe(true);
    press('mission-hotEdge');
    press('mission-darkEdge');
    expect(find('mission-hotEdge')?.getAttribute('aria-pressed')).toBe('false');
    expect(label('choice-confirm')).toBe('Hear the briefing');
    expect(find('choice-other')).toBeNull();
    press('choice-confirm');
    expect(heard).toEqual(['brief darkEdge']);
  });

  it('starts one whose briefing was heard at once, or tells it again (AC-HUB-003.2)', () => {
    const { press, label, heard } = open(
      [offer('hotEdge', { seen: true }), offer('darkEdge')],
      'hotEdge',
    );
    expect(label('choice-confirm')).toBe('Start mission');
    press('choice-confirm');
    press('choice-other');
    press('choice-cancel');
    expect(heard).toEqual(['start hotEdge', 'brief hotEdge', 'left']);
  });
});
