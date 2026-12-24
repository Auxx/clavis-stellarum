import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { RENDERER_FACTORY } from './screens/mission-screen';

describe('App', () => {
  beforeEach(async () => {
    // jsdom has neither layout nor a canvas.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: RENDERER_FACTORY, useValue: () => ({}) }],
    }).compileComponents();
  });

  afterEach(() => vi.unstubAllGlobals());

  async function startMission() {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const press = async (selector: string) => {
      el.querySelector<HTMLButtonElement>(selector)?.click();
      await fixture.whenStable();
    };
    const choose = async (choice: 'restart' | 'leave') => {
      await press('[data-testid="pause-toggle"]');
      await press(`[data-testid="pause-${choice}"]`);
      await press('[data-testid="pause-confirm"]');
    };
    await press('button');
    // The mission opens paused behind its goal.
    await press('[data-testid="goal-start"]');
    return { el, press, choose, mission: () => el.querySelector('app-mission-screen') };
  }

  it('starts the mission anew when restart is confirmed (AC-MIS-004.4)', async () => {
    const disconnect = vi.fn();
    const created = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor() {
          created();
        }
        observe = () => undefined;
        disconnect = disconnect;
      },
    );
    const { el, press, choose, mission } = await startMission();
    const first = mission();
    await choose('restart');
    expect(el.querySelectorAll('app-mission-screen')).toHaveLength(1);
    expect(mission()).not.toBe(first);
    expect(created).toHaveBeenCalledTimes(2);
    // The old one was torn down.
    expect(disconnect).toHaveBeenCalledTimes(1);
    // The new one opens with its goal and no pause menu, and runs once that is closed.
    const toggle = () => el.querySelector('[data-testid="pause-toggle"]')?.textContent.trim();
    expect(el.querySelector('[data-testid="goal-start"]')).not.toBeNull();
    expect(toggle()).toBeUndefined();
    const inert = () => el.querySelector('.interface-layer')?.hasAttribute('inert');
    expect(inert()).toBe(true);
    await press('[data-testid="goal-start"]');
    expect(toggle()).toBe('Pause');
    expect(inert()).toBe(false);
  });

  it('returns to the start screen when leaving is confirmed (AC-MIS-004.4)', async () => {
    const { el, choose, mission } = await startMission();
    await choose('leave');
    expect(mission()).toBeNull();
    expect(el.querySelector('app-start-screen')).not.toBeNull();
  });

  it('shows the start screen first and the mission screen after the button is pressed', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-start-screen')).not.toBeNull();
    expect(el.querySelector('app-mission-screen')).toBeNull();

    el.querySelector('button')?.click();
    await fixture.whenStable();
    expect(el.querySelector('app-start-screen')).toBeNull();
    expect(el.querySelector('app-mission-screen')).not.toBeNull();
  });
});
