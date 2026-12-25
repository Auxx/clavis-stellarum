import { TestBed } from '@angular/core/testing';
import { DIALOGUE } from '../../game/story/dialogue';
import story from '../../i18n/en/story.json';
import { devPageFor } from './dev-conversations';

describe('the development page of conversations', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('is only there for a mission that has dialogue', () => {
    expect(devPageFor('?conversation=arrivalFee')).toBeDefined();
    for (const search of [
      '',
      '?conversation=',
      '?conversation=nowhere',
      '?conversation=toString',
    ]) {
      expect(devPageFor(search), search).toBeUndefined();
    }
  });

  async function open(mission = 'arrivalFee') {
    window.history.replaceState(null, '', `?conversation=${mission}`);
    const page = devPageFor(window.location.search);
    if (!page) throw new Error('no page');
    const fixture = TestBed.createComponent(page);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const press = async (id: string) => {
      root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    const outcome = () => root.querySelector('[data-testid="outcome"]')?.textContent.trim();
    const shown = () => root.querySelector('app-conversation');
    const label = () =>
      root.querySelector('[data-testid="conversation-next"] > .current')?.textContent.trim();
    const goOn = async (times: number) => {
      for (let time = 0; time < times; time++) await press('conversation-next');
    };
    return { root, press, goOn, outcome, shown, label };
  }

  it('opens the briefing and each hub conversation, and tells how it was closed', async () => {
    const { root, press, goOn, outcome, shown } = await open();
    const { hub } = DIALOGUE.arrivalFee;
    expect(root.querySelectorAll('[data-testid^="open-"]')).toHaveLength(
      1 + Object.keys(hub).length,
    );
    await press('open-dietz');
    expect(shown()?.textContent).toContain(story.arrivalFee.hub.dietz[0]);
    await press('conversation-leave');
    expect(shown()).toBeNull();
    expect(outcome()).toBe('left');
    await press('open-briefing');
    expect(outcome()).toBe('');
    await goOn(DIALOGUE.arrivalFee.briefing.length);
    expect(shown()).toBeNull();
    expect(outcome()).toBe('finished');
  });

  it('has the briefing of a mission that comes back harder', async () => {
    const { press, shown } = await open('hotEdge');
    await press('open-harder-briefing');
    expect(shown()?.textContent).toContain(story.hotEdge.harderBriefing[0]);
  });

  it('gives the briefing and the hub their own last button', async () => {
    const { press, goOn, label } = await open();
    await press('open-briefing');
    await goOn(DIALOGUE.arrivalFee.briefing.length - 1);
    expect(label()).toBe('Start mission');
    await press('conversation-leave');
    await press('open-dietz');
    await goOn((DIALOGUE.arrivalFee.hub.dietz?.length ?? 0) - 1);
    expect(label()).toBe('Done');
  });
});
