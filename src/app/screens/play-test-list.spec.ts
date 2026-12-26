import { TestBed } from '@angular/core/testing';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { SCENARIOS } from '../../game/scenarios/scenario';
import { PlayTestList } from './play-test-list';
import { TEST_MODE } from './test-mode';

describe('TEST_MODE', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it.each([
    ['/', false],
    ['/?debug', false],
    ['/?test', true],
    ['/?debug&test', true],
  ])('of %s is %s (AC-APP-008.1)', (address, expected) => {
    window.history.replaceState(null, '', address);
    expect(TestBed.inject(TEST_MODE)).toBe(expected);
  });
});

describe('PlayTestList', () => {
  it('has every mission and development scenario once, by its name (AC-APP-008.2)', () => {
    const fixture = TestBed.createComponent(PlayTestList);
    const picked: string[] = [];
    fixture.componentInstance.picked.subscribe(({ name }) => picked.push(name));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.list button')];
    for (const button of buttons) button.click();
    expect(picked).toEqual([...Object.keys(SCENARIOS), ...Object.keys(DEV_SCENARIOS)]);
    expect(new Set(picked).size).toBe(picked.length);

    const labels = buttons.map((button) => button.textContent.trim());
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(
      expect.arrayContaining([
        'Practice battle',
        'Arrival fee',
        'The hot edge',
        'The hot edge, harder',
        'Collateral',
        'Unit gallery',
      ]),
    );
  });
});
