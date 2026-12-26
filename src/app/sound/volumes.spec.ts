import { TestBed } from '@angular/core/testing';
import { SOUND_GROUPS } from './sound-list';
import { Volumes } from './volumes';

const KEY = 'clavis-stellarum.sound';

describe('Volumes', () => {
  /** The game after a reload. */
  function open(): Volumes {
    TestBed.resetTestingModule();
    return TestBed.inject(Volumes);
  }
  const all = (volumes: Volumes) => SOUND_GROUPS.map((group) => volumes.volume(group));
  const START = [80, 70, 80];

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts at 80%, 70% and 80%, and not muted (AC-SND-004.4)', () => {
    const volumes = open();
    expect(all(volumes)).toEqual(START);
    expect(volumes.muted()).toBe(false);
  });

  it('multiplies a sound by 1.6 × (v / 100)² (AC-SND-004.4)', () => {
    const volumes = open();
    expect(volumes.gain('game')).toBeCloseTo(1.024);
    expect(volumes.gain('interface')).toBeCloseTo(0.784);
    volumes.setVolume('game', 100);
    expect(volumes.gain('game')).toBeCloseTo(1.6);
    volumes.setVolume('game', 0);
    expect(volumes.gain('game')).toBe(0);
  });

  it('remembers them (AC-SET-002.4)', () => {
    const volumes = open();
    volumes.setVolume('interface', 25);
    volumes.setMuted(true);
    const later = open();
    expect(all(later)).toEqual([80, 25, 80]);
    expect(later.muted()).toBe(true);
  });

  it('keeps the volumes while muted (AC-SET-002.3)', () => {
    const volumes = open();
    volumes.setVolume('game', 40);
    volumes.setMuted(true);
    expect(all(volumes)).toEqual([40, 70, 80]);
    volumes.setMuted(false);
    expect(all(volumes)).toEqual([40, 70, 80]);
  });

  it.each(['', '{', 'null', '7', '"loud"', '[]', '{"volumes":null}', '{"volumes":7,"muted":1}'])(
    'starts as new when %j was stored',
    (stored) => {
      localStorage.setItem(KEY, stored);
      const volumes = open();
      expect(all(volumes)).toEqual(START);
      expect(volumes.muted()).toBe(false);
    },
  );

  it('replaces only the values that make no sense', () => {
    const stored = { volumes: { game: 101, interface: 5, notifications: '50' }, muted: true };
    localStorage.setItem(KEY, JSON.stringify(stored));
    const volumes = open();
    expect(all(volumes)).toEqual([80, 5, 80]);
    expect(volumes.muted()).toBe(true);
    localStorage.setItem(KEY, JSON.stringify({ volumes: { game: -1, interface: null } }));
    expect(all(open())).toEqual(START);
  });

  it('works without being remembered when the browser refuses storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('No storage', 'SecurityError');
    });
    const volumes = open();
    expect(all(volumes)).toEqual(START);
    volumes.setVolume('game', 10);
    volumes.setMuted(true);
    expect(volumes.volume('game')).toBe(10);
    expect(volumes.muted()).toBe(true);
  });
});
