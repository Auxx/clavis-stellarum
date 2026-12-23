import { TestBed } from '@angular/core/testing';
import { DebugSettings } from './debug-settings';

describe('DebugSettings (D-31.4)', () => {
  it('starts with only the performance section open', () => {
    const { sections } = TestBed.inject(DebugSettings);
    expect(sections.performance()).toBe(true);
    expect(sections.resources()).toBe(false);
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
