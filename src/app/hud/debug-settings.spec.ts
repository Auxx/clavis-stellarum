import { TestBed } from '@angular/core/testing';
import { startingRanges } from '../../game/combat/weapons';
import { DebugSettings } from './debug-settings';

describe('DebugSettings (D-31.4)', () => {
  it('starts with only the performance section open, no ranges shown and the fog drawn', () => {
    const { sections, showRanges, hideFog, weaponRanges, speed } = TestBed.inject(DebugSettings);
    expect(sections.performance()).toBe(true);
    expect(sections.resources()).toBe(false);
    expect(sections.view()).toBe(false);
    expect(sections.raids()).toBe(false);
    expect(sections.weaponRanges()).toBe(false);
    expect(sections.speed()).toBe(false);
    expect(speed()).toBe(1);
    expect(weaponRanges()).toEqual(startingRanges());
    expect(showRanges()).toBe(false);
    expect(hideFog()).toBe(false);
  });

  it('is one and the same for the whole page, and writes nothing to storage', () => {
    const write = vi.spyOn(Storage.prototype, 'setItem');
    TestBed.inject(DebugSettings).sections.resources.set(true);
    TestBed.tick();
    expect(TestBed.inject(DebugSettings).sections.resources()).toBe(true);
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });
});
