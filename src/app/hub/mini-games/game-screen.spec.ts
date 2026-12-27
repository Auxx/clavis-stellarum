import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { Boost, MiniGame, PuzzleSize } from '../../../game/campaign/visit';
import { SETTLE_MS } from '../../hud/settle';
import { GameScreen } from './game-screen';
import { GridReroutingGame } from './grid-rerouting';
import { ImplantTuningGame } from './implant-tuning';
import { SupplyHackGame } from './supply-hack';

/** Stands for each game, and ends as asked. */
@Component({
  selector: 'app-supply-hack, app-implant-tuning, app-grid-rerouting',
  template: `
    <button type="button" data-testid="win" (click)="finished.emit(true)">Win</button>
    <button type="button" data-testid="lose" (click)="finished.emit(false)">Lose</button>
  `,
})
class PlainGame {
  readonly seed = input.required<number>();
  readonly size = input.required<PuzzleSize>();
  readonly finished = output<boolean>();
}

describe('GameScreen', () => {
  beforeEach(() => {
    TestBed.overrideComponent(GameScreen, {
      remove: { imports: [GridReroutingGame, ImplantTuningGame, SupplyHackGame] },
      add: { imports: [PlainGame] },
    });
  });

  function open(game: MiniGame = 'supplyHack', boost: Boost = game, size: PuzzleSize = 'small') {
    const fixture = TestBed.createComponent(GameScreen);
    fixture.componentRef.setInput('game', game);
    fixture.componentRef.setInput('seed', 1);
    fixture.componentRef.setInput('boost', boost);
    fixture.componentRef.setInput('size', size);
    const heard: string[] = [];
    fixture.componentInstance.won.subscribe(() => heard.push('won'));
    fixture.componentInstance.left.subscribe(() => heard.push('left'));
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    onTestFinished(() => root.remove());
    fixture.detectChanges();
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const escape = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();
    };
    const result = () => find('game-result')?.textContent.replace(/\s+/g, ' ').trim();
    return { fixture, root, find, press, escape, result, heard };
  }

  it.each(['supplyHack', 'implantTuning', 'gridRerouting'] as const)(
    'gives %s its size (AC-HUB-008.5)',
    (game) => {
      const { fixture } = open(game, game, 'medium');
      const played = fixture.debugElement.query(By.directive(PlainGame));
      expect((played.componentInstance as PlainGame).size()).toBe('medium');
    },
  );

  it('names the stronger boost of an upgraded building (AC-HUB-010.3)', () => {
    const { press, result } = open('supplyHack', 'strongerSupplyHack');
    press('win');
    expect(result()).toContain('35% faster');
  });

  it.each([
    ['supplyHack', 'Harvesters gather 25% faster in the next mission.', 'Alarm raised'],
    ['implantTuning', 'All units do 10% more damage in the next mission.', 'Implants burnt out'],
    [
      'gridRerouting',
      'Buildings are constructed 25% faster in the next mission.',
      'The flare hit first',
    ],
  ] as const)('says how %s ended, with the boost (AC-HUB-008.3)', (game, boost, lost) => {
    const won = open(game);
    won.press('win');
    expect(won.result()).toBe(`Boost won ${boost}`);
    // At once, so that closing the page can't lose it.
    expect(won.heard).toEqual(['won']);
    won.press('game-close');
    expect(won.heard).toEqual(['won', 'left']);
    const other = open(game);
    other.press('lose');
    expect(other.result()).toBe(`${lost} No boost this time. Nothing else is lost.`);
    other.escape();
    expect(other.heard).toEqual(['left']);
  });

  it.each(['button', 'Escape'])('asks before giving up with %s (AC-HUB-008.4)', (how) => {
    const { find, press, escape, heard } = open();
    find('win')?.focus();
    if (how === 'button') press('game-give-up');
    else escape();
    expect(heard).toEqual([]);
    expect(document.activeElement).toBe(find('game-stay'));
    // Escape doesn't give up, as it leaves only the question.
    if (how === 'button') press('game-stay');
    else escape();
    expect(heard).toEqual([]);
    expect(find('game-give-up')).not.toBeNull();
    expect(document.activeElement).toBe(find('win'));
    escape();
    press('game-leave');
    expect(heard).toEqual(['left']);
  });

  it('ignores a second press of a double one with a pointer on giving up (AC-APP-003.7)', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    onTestFinished(() => now.mockRestore());
    const { find, press, heard } = open();
    press('game-give-up');
    const tapAfter = (ms: number) => {
      now.mockReturnValue(1000 + ms);
      const event = new PointerEvent('click', { pointerType: 'touch', cancelable: true });
      find('game-leave')?.dispatchEvent(event);
      return event;
    };
    // Prevented, so that it isn't heard either.
    expect(tapAfter(100).defaultPrevented).toBe(true);
    expect(heard).toEqual([]);
    expect(tapAfter(SETTLE_MS).defaultPrevented).toBe(false);
    expect(heard).toEqual(['left']);
  });

  it('gives up at once with the keyboard, whose click has no pointer', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    onTestFinished(() => now.mockRestore());
    const { press, heard } = open();
    press('game-give-up');
    press('game-leave');
    expect(heard).toEqual(['left']);
  });

  it('shows the end in place of the question, if the game ends meanwhile', () => {
    const { find, press, root } = open('gridRerouting');
    press('game-give-up');
    press('lose');
    expect(find('game-leave')).toBeNull();
    expect(find('game-close')).not.toBeNull();
    // Not on the button, so that a press meant for the game doesn't close it.
    expect(document.activeElement).toBe(root.querySelector('[role="dialog"]'));
  });
});
