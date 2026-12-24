import { TestBed } from '@angular/core/testing';
import { DIALOGUE } from '../../game/story/dialogue';
import { BriefingScreen } from './briefing-screen';

describe('BriefingScreen', () => {
  function open(seen: boolean) {
    const fixture = TestBed.createComponent(BriefingScreen);
    fixture.componentRef.setInput('mission', 'arrivalFee');
    fixture.componentRef.setInput('seen', seen);
    const chosen: string[] = [];
    fixture.componentInstance.started.subscribe(() => chosen.push('started'));
    fixture.componentInstance.left.subscribe(() => chosen.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const talking = () => root.querySelector('app-conversation') !== null;
    const page = () => root.querySelector('main');
    return { find, press, talking, chosen, page };
  }

  it('begins with the briefing, and starts the mission from its end (AC-STO-001.1, AC-HUB-003.2)', () => {
    const { press, talking, chosen, page } = open(false);
    expect(talking()).toBe(true);
    expect(page()?.hasAttribute('inert')).toBe(true);
    for (const line of DIALOGUE.arrivalFee.briefing) {
      expect(chosen, line.text).toEqual([]);
      press('conversation-next');
    }
    expect(chosen).toEqual(['started']);
  });

  it('can be left and heard again, but starts nothing before its end was seen (AC-STO-005.2)', () => {
    const { find, press, talking, chosen, page } = open(false);
    press('conversation-next');
    press('conversation-leave');
    expect(talking()).toBe(false);
    expect(page()?.hasAttribute('inert')).toBe(false);
    expect(page()?.querySelector('h1')?.textContent).toBe('Arrival fee');
    expect(find('briefing-start')).toBeNull();
    press('briefing-open');
    expect(find('conversation-count')?.textContent.trim()).toMatch(/^1 of/);
    press('conversation-leave');
    press('briefing-leave');
    expect(chosen).toEqual(['left']);
  });

  it('starts at once for a player who has seen it (AC-HUB-003.2)', () => {
    const { press, talking, chosen } = open(true);
    expect(talking()).toBe(false);
    press('briefing-start');
    expect(chosen).toEqual(['started']);
    press('briefing-open');
    expect(talking()).toBe(true);
  });
});
