import { TestBed } from '@angular/core/testing';
import { StartScreen } from './start-screen';

describe('StartScreen', () => {
  it('shows the game name and one button, and pressing it emits an event', async () => {
    const fixture = TestBed.createComponent(StartScreen);
    let started = 0;
    fixture.componentInstance.started.subscribe(() => started++);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Clavis Stellarum');
    const buttons = el.querySelectorAll('button');
    expect(buttons.length).toBe(1);
    buttons[0]?.click();
    expect(started).toBe(1);
  });
});
