import { TestBed } from '@angular/core/testing';
import { DIALOGUE, type TutorialMission } from '../../game/story/dialogue';
import { HubScreen } from './hub-screen';

describe('HubScreen', () => {
  function open(last: TutorialMission, next?: TutorialMission, briefingSeen = false) {
    const fixture = TestBed.createComponent(HubScreen);
    fixture.componentRef.setInput('last', last);
    fixture.componentRef.setInput('next', next);
    fixture.componentRef.setInput('briefingSeen', briefingSeen);
    const chosen: string[] = [];
    fixture.componentInstance.talked.subscribe((person) => chosen.push(person));
    fixture.componentInstance.started.subscribe(() => chosen.push('started'));
    fixture.componentInstance.left.subscribe(() => chosen.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const text = () =>
      root.querySelector('[data-testid="conversation-text"] > .current')?.textContent.trim();
    const goOn = (times: number) => {
      for (let i = 0; i < times; i++) press('conversation-next');
    };
    return { root, find, press, text, goOn, chosen };
  }

  it('has a button for each place, which opens what is said after the last mission', () => {
    const { press, text, find, root } = open('firstInstalment', 'foundation');
    for (const person of ['dietz', 'penrose', 'roux'] as const) {
      press(`hub-${person}`);
      expect(text()).toBe(DIALOGUE.firstInstalment.hub[person]?.[0]?.text);
      expect(root.querySelector('main')?.hasAttribute('inert')).toBe(true);
      press('conversation-leave');
    }
    expect(find('hub-dietz')?.textContent.trim()).toBe('Anselm Dietz, Airlock 4');
  });

  it('says that a conversation was read only at its end (AC-SAV-001.1)', () => {
    const { press, goOn, chosen, text } = open('arrivalFee', 'firstInstalment');
    const lines = DIALOGUE.arrivalFee.hub.roux?.length ?? 0;
    press('hub-roux');
    goOn(lines - 1);
    press('conversation-leave');
    expect(chosen).toEqual([]);
    press('hub-roux');
    goOn(lines);
    expect(chosen).toEqual(['roux']);
    expect(text()).toBeUndefined();
  });

  it.each(['hub-next', 'hub-brandt'])(
    'opens the briefing with %s, and starts the mission from its end (AC-HUB-003.1, 003.2)',
    (button) => {
      const { find, press, text, goOn, chosen } = open('arrivalFee', 'firstInstalment');
      expect(find('hub-next')?.textContent.trim()).toBe('Next mission: First instalment');
      expect(find('hub-start')).toBeNull();
      expect(find('hub-end')).toBeNull();
      press(button);
      expect(text()).toBe(DIALOGUE.firstInstalment.briefing[0]?.text);
      goOn(DIALOGUE.firstInstalment.briefing.length);
      expect(chosen).toEqual(['started']);
    },
  );

  it('starts the mission at once for a player who has seen the briefing (AC-HUB-003.2)', () => {
    const { press, chosen } = open('arrivalFee', 'firstInstalment', true);
    press('hub-start');
    expect(chosen).toEqual(['started']);
  });

  it('says that the story goes on later in place of the next mission (AC-STO-001.5)', () => {
    const { find, press, text } = open('foundation');
    expect(find('hub-next')).toBeNull();
    expect(find('hub-end')?.textContent).toContain('later version');
    // Brandt has something else to say then.
    press('hub-brandt');
    expect(text()).toBe(DIALOGUE.foundation.hub.brandt?.[0]?.text);
  });

  it('has nobody at Dispatch while there is neither a briefing nor anything to say', () => {
    expect(open('arrivalFee').find('hub-brandt')).toBeNull();
  });

  it('leads back to the start screen (AC-HUB-001.4)', () => {
    const { press, chosen } = open('arrivalFee');
    press('hub-leave');
    expect(chosen).toEqual(['left']);
  });
});
