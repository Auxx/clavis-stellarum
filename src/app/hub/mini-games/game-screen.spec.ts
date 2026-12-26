import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MiniGame } from '../../../game/campaign/visit';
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
  readonly finished = output<boolean>();
}

describe('GameScreen', () => {
  beforeEach(() => {
    TestBed.overrideComponent(GameScreen, {
      remove: { imports: [GridReroutingGame, ImplantTuningGame, SupplyHackGame] },
      add: { imports: [PlainGame] },
    });
  });

  function open(game: MiniGame = 'supplyHack') {
    const fixture = TestBed.createComponent(GameScreen);
    fixture.componentRef.setInput('game', game);
    fixture.componentRef.setInput('seed', 1);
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
    return { root, find, press, escape, result, heard };
  }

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
