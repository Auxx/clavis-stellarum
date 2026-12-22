import { TestBed } from '@angular/core/testing';
import { FrameStats } from '../render/frame-stats';
import { DEBUG_MODE, DebugOverlay } from './debug-overlay';

describe('DEBUG_MODE', () => {
  afterEach(() => window.history.replaceState(null, '', window.location.pathname));

  it.each([
    ['', false],
    ['?debugger=1', false],
    ['?debug', true],
    ['?debug=', true],
    ['?other=2&debug=0', true],
  ])('reads "%s" in the address as %s', (query, expected) => {
    window.history.replaceState(null, '', window.location.pathname + query);
    expect(TestBed.inject(DEBUG_MODE)).toBe(expected);
  });
});

describe('DebugOverlay', () => {
  let now: number;

  beforeEach(() => {
    now = 1000;
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function open(stats: FrameStats) {
    const fixture = TestBed.createComponent(DebugOverlay);
    fixture.componentRef.setInput('stats', stats);
    fixture.detectChanges();
    const value = (name: string) =>
      (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="debug-${name}"]`)
        ?.textContent;
    const values = () =>
      ['fps', 'tick-average', 'tick-worst', 'behind', 'dropped', 'units'].map(value);
    /** Lets time pass, for the timers and for `performance.now`. */
    const pass = (ms: number) => {
      now += ms;
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    return { fixture, value, values, pass };
  }

  it('shows how long the mission took to start, once it has (AC-APP-002.2)', () => {
    const stats = new FrameStats();
    const { value, pass } = open(stats);
    expect(value('start')).toBe('-');
    stats.recordStart(123.4);
    pass(250);
    expect(value('start')).toBe('123');
  });

  it('shows the frame rate, tick time, time behind, time dropped and units (AC-APP-004.3)', () => {
    const stats = new FrameStats();
    stats.recordTick(960, 1.5);
    stats.recordTick(980, 4);
    stats.recordFrame(960, 0, 100, 0);
    stats.recordFrame(980, 250.4, 33.6, 7);
    const { values } = open(stats);
    expect(values()).toEqual(['50.0', '2.75', '4.00', '250', '134', '7']);
  });

  it('shows zeros before anything is measured', () => {
    const { values } = open(new FrameStats());
    expect(values()).toEqual(['0.0', '0.00', '0.00', '0', '0', '0']);
  });

  it('updates four times a second, not with every frame (A-1.11)', () => {
    const stats = new FrameStats();
    const { value, pass } = open(stats);
    stats.recordFrame(1000, 0, 0, 1);
    pass(249);
    expect(value('units')).toBe('0');
    pass(1);
    expect(value('units')).toBe('1');
    stats.recordFrame(1250, 0, 0, 2);
    pass(250);
    expect(value('units')).toBe('2');
  });

  it('stops its timer when it is destroyed', () => {
    const stats = new FrameStats();
    const read = vi.spyOn(stats, 'read');
    const { fixture, pass } = open(stats);
    fixture.destroy();
    read.mockClear();
    pass(1000);
    expect(read).not.toHaveBeenCalled();
  });
});
