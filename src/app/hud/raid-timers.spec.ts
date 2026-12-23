import { TestBed } from '@angular/core/testing';
import type { NextRaid } from '../../game/enemy/raids';
import { secondsToTicks } from '../../game/clock';
import { type RaidReading, RaidTimers } from './raid-timers';

const raid = (number: number, seconds: number, rest: Partial<NextRaid> = {}): NextRaid => ({
  number,
  route: number % 2 === 0 ? 2 : 1,
  units: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 0 },
  ticks: secondsToTicks(seconds),
  ...rest,
});

type OnTheWay = RaidReading['onTheWay'][number];

const out = (number: number, rest: Partial<OnTheWay> = {}): OnTheWay => ({
  key: number,
  number,
  route: number % 2 === 0 ? 2 : 1,
  byHand: false,
  left: 2,
  waiting: 0,
  ...rest,
});

const reading = (
  raids: NextRaid[] = [],
  waitingFor: RaidReading['next']['waitingFor'] = null,
  onTheWay: RaidReading['onTheWay'] = [],
): RaidReading => ({ next: { waitingFor, raids }, onTheWay });

describe('RaidTimers (AC-APP-006.5)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function open(first: RaidReading | undefined) {
    let current = first;
    const read = vi.fn(() => current);
    const fixture = TestBed.createComponent(RaidTimers);
    fixture.componentRef.setInput('read', read);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = (element: Element) => element.textContent.replace(/\s+/g, ' ').trim();
    const rows = (label: string) => [...root.querySelectorAll(`ul[aria-label="${label}"] li`)];
    const next = () => rows('Next raids').map((row) => text(row.querySelector('span') as Element));
    const buttons = () => [...root.querySelectorAll('button')];
    const sent: number[] = [];
    fixture.componentInstance.sendNow.subscribe((number) => sent.push(number));
    const onTheWay = () => rows('Raids on their way').map(text);
    /** Changes what the mission says, which shows at the next reading. */
    const change = (to: RaidReading) => (current = to);
    const pass = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    return { fixture, root, read, text, rows, next, onTheWay, buttons, sent, change, pass };
  }

  it('lists the next raids with their route, units and countdown', () => {
    const { next, root } = open(
      reading([
        raid(3, 105, { units: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 } }),
        raid(4, 660, { units: { rifleInfantry: 0, rocketInfantry: 0, mainTank: 2 } }),
      ]),
    );
    expect(next()).toEqual([
      'Raid 3, route 1: 2 rifle infantry, 1 rocket infantry, 1 main tank, in 1:45',
      'Raid 4, route 2: 2 main tanks, in 11:00',
    ]);
    expect(root.textContent).not.toContain('Waiting');
    expect(root.textContent).not.toContain('No raids');
  });

  it('counts a started second as a whole one, so that 0:00 shows only when it is due', () => {
    const { next, change, pass } = open(reading([raid(1, 0, { ticks: 21 })]));
    expect(next()[0]).toContain('in 0:02');
    change(reading([raid(1, 0, { ticks: 20 })]));
    pass(250);
    expect(next()[0]).toContain('in 0:01');
    change(reading([raid(1, 0, { ticks: 1 })]));
    pass(250);
    expect(next()[0]).toContain('in 0:01');
  });

  it.each([
    [[{ building: 'substrateRefinery' }], 'Waiting for a substrate refinery'],
    [[{ building: 'any' }], 'Waiting for a building'],
    [[{ unit: 'harvester' }, { building: 'any' }], 'Waiting for a harvester or a building'],
    [[{ unit: 'any' }], 'Waiting for a unit'],
    [[{ unit: 'rifleInfantry' }], 'Waiting for rifle infantry'],
  ] as const)('says above the list what the raids wait for: %j', (targets, expected) => {
    const { root, next, text } = open(reading([raid(1, 240)], [...targets]));
    const line = root.querySelector('p');
    expect(line && text(line)).toBe(expected);
    expect(line?.nextElementSibling?.getAttribute('aria-label')).toBe('Next raids');
    expect(next()).toEqual(['Raid 1, route 1: 2 rifle infantry, in 4:00']);
  });

  it('says "No raids in this mission" without raids', () => {
    const { root, text, next, onTheWay } = open(reading());
    expect(text(root)).toBe('No raids in this mission');
    expect(next()).toEqual([]);
    expect(onTheWay()).toEqual([]);
  });

  it('lists the raids on their way below, with the units left and those still waiting', () => {
    const { root, onTheWay } = open(
      reading([raid(3, 60)], null, [out(1, { left: 1 }), out(2, { left: 3, waiting: 2 })]),
    );
    expect(onTheWay()).toEqual([
      'Raid 1, route 1: 1 unit left',
      'Raid 2, route 2: 3 units left, 2 of them waiting for a free exit',
    ]);
    const lists = [...root.querySelectorAll('ul')].map((list) => list.getAttribute('aria-label'));
    expect(lists).toEqual(['Next raids', 'Raids on their way']);
  });

  it('shows nothing before the mission has started', () => {
    const { root, text } = open(undefined);
    expect(text(root)).toBe('');
  });

  it('reads at once, and then four times a second (A-1.11)', () => {
    const { read, next, change, pass } = open(reading([raid(1, 10)]));
    expect(read).toHaveBeenCalledTimes(1);
    change(reading([raid(1, 9)]));
    pass(249);
    expect(next()[0]).toContain('in 0:10');
    pass(1);
    expect(next()[0]).toContain('in 0:09');
    expect(read).toHaveBeenCalledTimes(2);
    pass(750);
    expect(read).toHaveBeenCalledTimes(5);
  });

  it('stops reading when it is destroyed', () => {
    const { fixture, read } = open(reading());
    fixture.destroy();
    read.mockClear();
    vi.advanceTimersByTime(1000);
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps a row when only its time or units change, and when a raid before it starts', () => {
    const onTheWay = (left: number) => [out(1, { left })];
    const { rows, change, pass } = open(reading([raid(2, 10), raid(3, 160)], null, onTheWay(2)));
    const [second, third] = rows('Next raids');
    const [first] = rows('Raids on their way');
    change(reading([raid(2, 9), raid(3, 159)], null, onTheWay(1)));
    pass(250);
    expect(rows('Next raids')[0]).toBe(second);
    expect(rows('Next raids')[1]).toBe(third);
    expect(rows('Raids on their way')[0]).toBe(first);
    change(reading([raid(3, 150), raid(4, 300)]));
    pass(250);
    expect(rows('Next raids')[0]).toBe(third);
  });

  describe('the buttons that send a raid at once (AC-APP-006.6)', () => {
    it('are beside each raid that has not started, with its number in their name', () => {
      const { rows, buttons } = open(reading([raid(3, 60), raid(4, 210)], null, [out(1)]));
      expect(buttons().map((button) => button.textContent.trim())).toEqual([
        'Send now',
        'Send now',
      ]);
      expect(buttons().map((button) => button.getAttribute('aria-label'))).toEqual([
        'Send now, raid 3',
        'Send now, raid 4',
      ]);
      expect(buttons().map((button) => button.parentElement)).toEqual(rows('Next raids'));
      expect(buttons().map((button) => button.type)).toEqual(['button', 'button']);
    });

    it('send the number of their raid, once for each press', () => {
      const { buttons, sent } = open(reading([raid(3, 60), raid(4, 210)]));
      buttons()[1]?.click();
      buttons()[1]?.click();
      buttons()[0]?.click();
      expect(sent).toEqual([4, 4, 3]);
    });

    it('are disabled while the raids wait for a target', () => {
      const { buttons, sent, change, pass } = open(reading([raid(1, 240)], [{ building: 'any' }]));
      expect(buttons()[0]?.disabled).toBe(true);
      buttons()[0]?.click();
      expect(sent).toEqual([]);
      change(reading([raid(1, 240)]));
      pass(250);
      expect(buttons()[0]?.disabled).toBe(false);
    });

    it('stay where they are when a raid is sent', () => {
      const { root, buttons, change, pass } = open(reading([raid(1, 240), raid(2, 390)]));
      const before = buttons();
      change(reading([raid(1, 239), raid(2, 389)], null, [out(1, { byHand: true })]));
      pass(250);
      expect(buttons()).toEqual(before);
      // What a raid sent by hand adds comes after them.
      const lists = [...root.querySelectorAll('ul')].map((list) => list.getAttribute('aria-label'));
      expect(lists).toEqual(['Next raids', 'Raids on their way']);
    });
  });

  it('says which raids on their way were sent by hand, also beside one with the same number', () => {
    const { onTheWay, change, pass } = open(reading([], null, [out(1)]));
    change(reading([], null, [out(1), out(1, { key: 2, byHand: true })]));
    pass(250);
    expect(onTheWay()).toEqual([
      'Raid 1, route 1: 2 units left',
      'Raid 1, route 1, sent by hand: 2 units left',
    ]);
  });
});
