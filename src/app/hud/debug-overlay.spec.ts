import { TestBed } from '@angular/core/testing';
import type { Command } from '../../game/commands';
import type { WeaponType } from '../../game/values';
import { FrameStats } from '../render/frame-stats';
import { DEBUG_MODE, DebugOverlay } from './debug-overlay';
import { DebugSettings } from './debug-settings';
import type { RaidReading } from './raid-timers';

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

  function open(
    stats: FrameStats,
    readRaids: () => RaidReading | undefined = () => undefined,
    readWeapons: () => readonly WeaponType[] = () => [],
  ) {
    const fixture = TestBed.createComponent(DebugOverlay);
    fixture.componentRef.setInput('stats', stats);
    fixture.componentRef.setInput('player', 'blue');
    fixture.componentRef.setInput('readRaids', readRaids);
    fixture.componentRef.setInput('readWeapons', readWeapons);
    const sent: Command[] = [];
    fixture.componentInstance.send.subscribe((command) => sent.push(command));
    fixture.detectChanges();
    const find = (name: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `[data-testid="debug-${name}"]`,
      );
    const value = (name: string) => find(name)?.textContent;
    const press = (name: string) => {
      find(name)?.click();
      fixture.detectChanges();
    };
    const heading = (name: string) => find(`section-${name}`);
    /** Whether a section says that it is open, and lets its content be used. */
    const isOpen = (name: string) => {
      const expanded = heading(name)?.getAttribute('aria-expanded') === 'true';
      const panel = document.getElementById(heading(name)?.getAttribute('aria-controls') ?? '');
      expect(panel?.hasAttribute('inert')).toBe(!expanded);
      return expanded;
    };
    const values = () =>
      ['fps', 'tick-average', 'tick-worst', 'behind', 'dropped', 'units'].map(value);
    /** Lets time pass, for the timers and for `performance.now`. */
    const pass = (ms: number) => {
      now += ms;
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    return { fixture, find, value, values, pass, press, heading, isOpen, sent };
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

  describe('the sections (AC-APP-006.1)', () => {
    it('has Performance open and Resources closed at first', () => {
      const { heading, isOpen, find } = open(new FrameStats());
      expect(heading('performance')?.textContent.trim()).toBe('Performance');
      expect(heading('resources')?.textContent.trim()).toBe('Resources');
      expect(isOpen('performance')).toBe(true);
      expect(isOpen('resources')).toBe(false);
      expect(find('add-substrate')).toBeNull();
    });

    it('opens or closes only the section whose heading is pressed', () => {
      const { press, isOpen } = open(new FrameStats());
      const both = () => [isOpen('performance'), isOpen('resources')];
      press('section-resources');
      expect(both()).toEqual([true, true]);
      press('section-performance');
      expect(both()).toEqual([false, true]);
      press('section-resources');
      expect(both()).toEqual([false, false]);
      press('section-performance');
      expect(both()).toEqual([true, false]);
    });

    it('keeps the numbers in the page, and up to date, while Performance is closed', () => {
      const stats = new FrameStats();
      const { press, value, pass } = open(stats);
      press('section-performance');
      stats.recordFrame(1000, 0, 0, 3);
      pass(250);
      expect(value('units')).toBe('3');
    });

    it('is as it was when it is opened again, as after a restart (D-31.4)', () => {
      const first = open(new FrameStats());
      first.press('section-performance');
      first.press('section-resources');
      first.fixture.destroy();
      const { isOpen } = open(new FrameStats());
      expect(isOpen('performance')).toBe(false);
      expect(isOpen('resources')).toBe(true);
    });
  });

  it('sends one command for the player for each press of a button (AC-APP-006.2)', () => {
    const { press, find, sent } = open(new FrameStats());
    press('section-resources');
    expect(find('add-substrate')?.textContent.trim()).toBe('Add 1,000 substrate');
    expect(find('add-water')?.textContent.trim()).toBe('Add 1,000 water');
    expect(sent).toEqual([]);
    const add = (substrate: number, water: number) => ({
      type: 'debugAddResources',
      faction: 'blue',
      substrate,
      water,
    });
    press('add-substrate');
    expect(sent).toEqual([add(1000, 0)]);
    press('add-water');
    press('add-water');
    expect(sent).toEqual([add(1000, 0), add(0, 1000), add(0, 1000)]);
  });

  describe('the View section (AC-APP-006.3)', () => {
    it('is closed at first', () => {
      const { heading, isOpen, find } = open(new FrameStats());
      expect(heading('view')?.textContent.trim()).toBe('View');
      expect(isOpen('view')).toBe(false);
      expect(find('show-ranges')).toBeNull();
    });

    it('has a toggle "Show ranges", off at first, that each press turns on or off', () => {
      const { press, find } = open(new FrameStats());
      press('section-view');
      const toggle = find('show-ranges');
      expect(toggle?.tagName).toBe('BUTTON');
      expect(toggle?.textContent.trim()).toBe('Show ranges');
      const state = () => [
        toggle?.getAttribute('aria-pressed'),
        TestBed.inject(DebugSettings).showRanges(),
      ];
      expect(state()).toEqual(['false', false]);
      press('show-ranges');
      expect(state()).toEqual(['true', true]);
      press('show-ranges');
      expect(state()).toEqual(['false', false]);
    });
  });

  describe('hiding the fog (AC-APP-006.4)', () => {
    it('has a toggle "Hide fog" in the View section, off at first', () => {
      const { press, find } = open(new FrameStats());
      expect(find('hide-fog')).toBeNull();
      press('section-view');
      const toggle = find('hide-fog');
      expect(toggle?.tagName).toBe('BUTTON');
      expect(toggle?.textContent.trim()).toBe('Hide fog');
      const state = () => [
        toggle?.getAttribute('aria-pressed'),
        TestBed.inject(DebugSettings).hideFog(),
      ];
      expect(state()).toEqual(['false', false]);
      press('hide-fog');
      expect(state()).toEqual(['true', true]);
      press('hide-fog');
      expect(state()).toEqual(['false', false]);
    });
  });

  describe('the Weapon ranges section (AC-APP-006.7)', () => {
    it('is closed at first, and reads nothing while it is', () => {
      const read = vi.fn(() => []);
      const { heading, isOpen, pass, fixture } = open(new FrameStats(), undefined, read);
      expect(heading('weapon-ranges')?.textContent.trim()).toBe('Weapon ranges');
      expect(isOpen('weapon-ranges')).toBe(false);
      expect(fixture.nativeElement.querySelector('app-weapon-ranges')).toBeNull();
      pass(1000);
      expect(read).not.toHaveBeenCalled();
    });

    it('has a slider for what is selected once it is opened, and reads no more once closed', () => {
      const read = vi.fn(() => ['mainTank'] as const);
      const { press, find, pass } = open(new FrameStats(), undefined, read);
      press('section-weapon-ranges');
      expect(find('range-mainTank')).not.toBeNull();
      press('section-weapon-ranges');
      read.mockClear();
      pass(1000);
      expect(read).not.toHaveBeenCalled();
    });

    it('is open again after a restart, if it was left open (D-31.4)', () => {
      const first = open(new FrameStats());
      first.press('section-weapon-ranges');
      first.fixture.destroy();
      expect(open(new FrameStats()).isOpen('weapon-ranges')).toBe(true);
    });
  });

  describe('the Speed section (AC-APP-006.8)', () => {
    const SPEEDS = ['0.25', '0.5', '1', '2', '4'];

    function openSpeed() {
      const opened = open(new FrameStats());
      const title = () => opened.heading('speed')?.textContent.trim();
      const pressed = () =>
        SPEEDS.map((speed) => opened.find(`speed-${speed}`)?.getAttribute('aria-pressed'));
      return { ...opened, title, pressed };
    }

    it('is closed at first', () => {
      const { title, isOpen, find } = openSpeed();
      expect(title()).toBe('Speed');
      expect(isOpen('speed')).toBe(false);
      expect(find('speed-1')).toBeNull();
    });

    it('has the five speeds as a named group of buttons, with 1× marked at first', () => {
      const { press, find, pressed, fixture } = openSpeed();
      press('section-speed');
      const group = (fixture.nativeElement as HTMLElement).querySelector('[role="group"]');
      expect(group?.getAttribute('aria-label')).toBe('Mission speed');
      const buttons = [...(group?.querySelectorAll('button') ?? [])];
      expect(buttons.map((button) => button.textContent.trim())).toEqual(
        SPEEDS.map((speed) => `${speed}×`),
      );
      expect(buttons).toEqual(SPEEDS.map((speed) => find(`speed-${speed}`)));
      expect(pressed()).toEqual(['false', 'false', 'true', 'false', 'false']);
    });

    it('sets the speed that is pressed, and marks only that one', () => {
      const { press, pressed } = openSpeed();
      press('section-speed');
      const { speed } = TestBed.inject(DebugSettings);
      press('speed-4');
      expect(speed()).toBe(4);
      expect(pressed()).toEqual(['false', 'false', 'false', 'false', 'true']);
      // Pressing it again doesn't turn it off.
      press('speed-4');
      expect(speed()).toBe(4);
      press('speed-0.5');
      expect(speed()).toBe(0.5);
      expect(pressed()).toEqual(['false', 'true', 'false', 'false', 'false']);
    });

    it('shows another speed than 1× in its heading, also while it is closed', () => {
      const { press, title, isOpen } = openSpeed();
      press('section-speed');
      press('speed-0.25');
      expect(title()).toBe('Speed 0.25×');
      press('section-speed');
      expect(isOpen('speed')).toBe(false);
      expect(title()).toBe('Speed 0.25×');
      press('section-speed');
      press('speed-1');
      expect(title()).toBe('Speed');
    });

    it('is as it was after a restart (D-31.4)', () => {
      const first = openSpeed();
      first.press('section-speed');
      first.press('speed-2');
      first.fixture.destroy();
      const { title, pressed } = openSpeed();
      expect(title()).toBe('Speed 2×');
      expect(pressed()).toEqual(['false', 'false', 'false', 'true', 'false']);
    });
  });

  describe('the Raids section (AC-APP-006.5)', () => {
    const none: RaidReading = { next: { waitingFor: null, raids: [] }, onTheWay: [] };

    it('is closed at first, and reads nothing while it is', () => {
      const read = vi.fn(() => none);
      const { heading, isOpen, pass, fixture } = open(new FrameStats(), read);
      expect(heading('raids')?.textContent.trim()).toBe('Raids');
      expect(isOpen('raids')).toBe(false);
      expect(fixture.nativeElement.querySelector('app-raid-timers')).toBeNull();
      pass(1000);
      expect(read).not.toHaveBeenCalled();
    });

    it('reads the raids at once when it is opened, and not after it is closed', () => {
      const read = vi.fn(() => none);
      const { press, pass, fixture } = open(new FrameStats(), read);
      press('section-raids');
      expect(read).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.textContent).toContain('No raids in this mission');
      pass(500);
      expect(read).toHaveBeenCalledTimes(3);
      press('section-raids');
      read.mockClear();
      pass(1000);
      expect(read).not.toHaveBeenCalled();
    });

    it('sends a command for the raid whose button is pressed (D-31.3)', () => {
      const raid = {
        number: 3,
        route: 1 as const,
        units: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 0 },
        ticks: 20,
      };
      const read = () => ({ next: { waitingFor: null, raids: [raid] }, onTheWay: [] });
      const { press, fixture } = open(new FrameStats(), read);
      const sent: Command[] = [];
      fixture.componentInstance.send.subscribe((command) => sent.push(command));
      press('section-raids');
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('app-raid-timers button')
        ?.click();
      expect(sent).toEqual([{ type: 'debugSendRaid', number: 3 }]);
    });

    it('is open again after a restart, if it was left open (D-31.4)', () => {
      const first = open(new FrameStats());
      first.press('section-raids');
      first.fixture.destroy();
      expect(open(new FrameStats()).isOpen('raids')).toBe(true);
    });
  });

  it('opens no menu on a right click', () => {
    const { fixture } = open(new FrameStats());
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    (fixture.nativeElement as HTMLElement).querySelector('button')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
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
