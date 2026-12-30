import { TestBed } from '@angular/core/testing';
import { Resolution } from './resolution';

describe('Resolution (REQ-SET-005)', () => {
  const open = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(Resolution);
  };

  beforeEach(() => vi.stubGlobal('devicePixelRatio', 3));

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is that of the screen until the player lowers it (AC-SET-005.1)', () => {
    const resolution = open();
    expect(resolution.low()).toBe(false);
    expect(resolution.pixelRatio()).toBe(3);
    resolution.setLow(true);
    expect(resolution.pixelRatio()).toBe(2);
    resolution.setLow(false);
    expect(resolution.pixelRatio()).toBe(3);
  });

  it('never raises it, and matters only on a sharper screen (AC-SET-005.2, 005.4)', () => {
    const resolution = open();
    resolution.setLow(true);
    expect(resolution.matters).toBe(true);
    for (const ratio of [1, 1.5, 2]) {
      vi.stubGlobal('devicePixelRatio', ratio);
      expect(resolution.pixelRatio()).toBe(ratio);
      expect(resolution.matters).toBe(false);
    }
  });

  it('is remembered, and ignores what makes no sense (AC-SET-005.3)', () => {
    open().setLow(true);
    expect(open().low()).toBe(true);
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, '{');
    expect(open().low()).toBe(false);
  });

  it('works in a browser that refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    const resolution = open();
    resolution.setLow(true);
    expect(resolution.low()).toBe(true);
  });
});
