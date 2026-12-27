import { TestBed } from '@angular/core/testing';
import { placeBuilding } from '../../game/buildings/building';
import { startingRanges } from '../../game/combat/weapons';
import { missionOn } from '../../game/testing/units';
import { standDeployed } from '../../game/units/mech';
import { createUnit } from '../../game/units/unit';
import { VALUES, type WeaponType } from '../../game/values';
import { DebugSettings } from './debug-settings';
import { selectedWeapons, WeaponRangesPanel } from './weapon-ranges';

describe('selectedWeapons (AC-APP-006.7)', () => {
  const newMission = () => missionOn('B...........', '............', '...........R');

  it('gives the weapons of the selected units and gun turrets, each once, in one order', () => {
    const state = newMission();
    const turret = placeBuilding(state, 'gunTurret', 'blue', 4, 1, { finished: true });
    const units = (['mainTank', 'rifleInfantry', 'mainTank'] as const).map((type, i) =>
      createUnit(state, type, i === 1 ? 'red' : 'blue', 1.5 + i, 1.5),
    );
    const selected = new Set([turret.id, ...units.map(({ id }) => id)]);
    expect(selectedWeapons(state, selected)).toEqual(['rifleInfantry', 'mainTank', 'gunTurret']);
  });

  it('tells a mech that walks from one that is deployed', () => {
    const state = newMission();
    const mechs = [1.5, 5.5].map((x) => createUnit(state, 'mech', 'blue', x, 1.5));
    if (mechs[1]) standDeployed(state, mechs[1]);
    const weapons = mechs.map(({ id }) => selectedWeapons(state, new Set([id])));
    expect(weapons).toEqual([['mech'], ['deployedMech']]);
  });

  it('gives none for what has no weapon, or is not selected', () => {
    const state = newMission();
    const harvester = createUnit(state, 'harvester', 'blue', 1.5, 1.5);
    const pump = placeBuilding(state, 'fuelPlant', 'blue', 4, 0, { finished: true });
    createUnit(state, 'mainTank', 'blue', 2.5, 1.5);
    placeBuilding(state, 'gunTurret', 'blue', 8, 1, { finished: true });
    expect(selectedWeapons(state, new Set([harvester.id, pump.id]))).toEqual([]);
    expect(selectedWeapons(state, new Set())).toEqual([]);
  });
});

describe('WeaponRangesPanel (AC-APP-006.7)', () => {
  let write: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;

  beforeEach(() => {
    vi.useFakeTimers();
    write = vi.fn(() => Promise.resolve());
    setClipboard({ writeText: write });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  function setClipboard(value: unknown) {
    Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
  }

  function open(first: readonly WeaponType[] = []) {
    let current = first;
    const read = vi.fn(() => current);
    const fixture = TestBed.createComponent(WeaponRangesPanel);
    fixture.componentRef.setInput('read', read);
    // In the page, so that focus works.
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(name: string) =>
      root.querySelector<T>(`[data-testid="debug-${name}"]`);
    const slider = (weapon: WeaponType) => find<HTMLInputElement>(`range-${weapon}`);
    const sliders = () => [...root.querySelectorAll('input')];
    const text = () => root.textContent.replace(/\s+/g, ' ').trim();
    const rows = () =>
      [...root.querySelectorAll('li')].map((row) => row.textContent.replace(/\s+/g, ' ').trim());
    const settings = TestBed.inject(DebugSettings);
    const drag = (weapon: WeaponType, value: number) => {
      const input = slider(weapon);
      if (!input) throw new Error('no slider');
      input.value = String(value);
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const press = async (name: string) => {
      find(name)?.click();
      // The clipboard answers later.
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const pass = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    const change = (to: readonly WeaponType[]) => (current = to);
    const field = () => root.querySelector('textarea');
    return {
      root,
      read,
      find,
      slider,
      sliders,
      text,
      rows,
      settings,
      drag,
      press,
      pass,
      change,
      field,
      fixture,
    };
  }

  it('has a named slider for each kind of weapon it reads, from 1 to 12 in steps of 0.5', () => {
    const { sliders, slider, root } = open(['rifleInfantry', 'gunTurret']);
    expect(sliders()).toEqual([slider('rifleInfantry'), slider('gunTurret')]);
    for (const input of sliders()) {
      expect([input.type, input.min, input.max, input.step]).toEqual(['range', '1', '12', '0.5']);
    }
    expect(
      [...root.querySelectorAll('label')].map((l) => [l.htmlFor, l.textContent.trim()]),
    ).toEqual([
      [slider('rifleInfantry')?.id, 'Rifle infantry'],
      [slider('gunTurret')?.id, 'Gun turret'],
    ]);
    expect(sliders().map(({ value }) => value)).toEqual(['5', '7']);
  });

  it('shows each number with its starting value', () => {
    const { rows, drag, slider } = open(['mainTank']);
    expect(rows()).toEqual(['Main tank 5.5 (starts at 5.5)']);
    drag('mainTank', 6);
    expect(rows()).toEqual(['Main tank 6 (starts at 5.5)']);
    expect(slider('mainTank')?.value).toBe('6');
  });

  it('changes the settings as the slider moves, replacing the ranges', () => {
    const { drag, settings } = open(['mainTank']);
    const before = settings.weaponRanges();
    drag('mainTank', 9.5);
    expect(settings.weaponRanges()).toEqual({ ...startingRanges(), mainTank: 9.5 });
    expect(settings.weaponRanges()).not.toBe(before);
    expect(before).toEqual(startingRanges());
  });

  it('says to select a unit with a weapon when none is', () => {
    const { text, sliders, find } = open();
    expect(text()).toContain('Select a unit with a weapon');
    expect(sliders()).toEqual([]);
    expect(find('copy-ranges')).not.toBeNull();
    expect(find('reset-ranges')).not.toBeNull();
  });

  it('says that a change counts for both sides', () => {
    expect(open().text()).toContain('A change counts for both sides');
    expect(open(['mainTank']).text()).toContain('A change counts for both sides');
  });

  it.each(['rifleInfantry', 'rocketInfantry', 'mainTank', 'gunTurret'] as const)(
    'notes when %s reaches farther than it sees',
    (weapon) => {
      const sees =
        weapon === 'gunTurret' ? VALUES.buildings.gunTurret.vision : VALUES.units[weapon].vision;
      const { drag, text } = open([weapon]);
      drag(weapon, sees);
      expect(text()).not.toContain('Longer than it sees');
      drag(weapon, sees + 0.5);
      expect(text()).toContain(`Longer than it sees (${sees})`);
    },
  );

  it('reads at once and 4 times a second, and keeps its sliders while doing so (A-1.11)', () => {
    const { read, sliders, pass, change, fixture } = open(['mainTank']);
    expect(read).toHaveBeenCalledTimes(1);
    const [before] = sliders();
    before?.focus();
    change(['mainTank']);
    pass(250);
    expect(read).toHaveBeenCalledTimes(2);
    expect(sliders()[0]).toBe(before);
    change(['rifleInfantry', 'mainTank']);
    pass(250);
    expect(sliders()).toHaveLength(2);
    expect(sliders()[1]).toBe(before);
    fixture.destroy();
    read.mockClear();
    vi.advanceTimersByTime(1000);
    expect(read).not.toHaveBeenCalled();
  });

  it('puts all the starting values back', async () => {
    const { drag, press, settings, slider } = open(['mainTank']);
    drag('mainTank', 9);
    settings.weaponRanges.update((now) => ({ ...now, gunTurret: 3 }));
    await press('reset-ranges');
    expect(settings.weaponRanges()).toEqual(startingRanges());
    expect(slider('mainTank')?.value).toBe('5.5');
  });

  const COPIED = [
    'Rifle infantry: 6 (was 5)',
    'Rocket infantry: 6',
    'Main tank: 5.5',
    'Gun turret: 7',
    'Scout vehicle: 4.5',
    'Arc bot: 5.5',
    'Mech: 4.5',
    'Mech, deployed: 7',
    'Artillery: 10',
    'Augmented trooper: 5',
    'Tamed beast: 1',
    'Chimera: 1.5',
    'Nipper: 1',
    'Slab: 1.5',
  ].join('\n');

  it('copies one line for each weapon, and says so until the ranges change', async () => {
    const { drag, press, find, field } = open(['rifleInfantry']);
    const label = () => find('copy-ranges')?.textContent.trim();
    drag('rifleInfantry', 6);
    expect(label()).toBe('Copy ranges');
    await press('copy-ranges');
    expect(write).toHaveBeenCalledExactlyOnceWith(COPIED);
    expect(label()).toBe('Copied');
    expect(field()).toBeNull();
    drag('rifleInfantry', 6.5);
    expect(label()).toBe('Copy ranges');
  });

  it.each([
    ['is missing, as on http', undefined],
    ['refuses', { writeText: () => Promise.reject(new Error('refused')) }],
  ])('shows the text selected in a field when the clipboard %s', async (_, clipboard) => {
    setClipboard(clipboard);
    const { drag, press, find, field, root } = open(['rifleInfantry']);
    drag('rifleInfantry', 6);
    await press('copy-ranges');
    const shown = field();
    expect(shown?.value).toBe(COPIED);
    expect(shown?.readOnly).toBe(true);
    expect(root.querySelector(`label[for="${shown?.id}"]`)).not.toBeNull();
    expect(document.activeElement).toBe(shown);
    const selected = () => [shown?.selectionStart, shown?.selectionEnd];
    expect(selected()).toEqual([0, COPIED.length]);
    expect(find('copy-ranges')?.textContent.trim()).toBe('Copy ranges');
    // Pressing again selects it again.
    find('copy-ranges')?.focus();
    shown?.setSelectionRange(0, 0);
    await press('copy-ranges');
    expect(document.activeElement).toBe(shown);
    expect(selected()).toEqual([0, COPIED.length]);
    // It never shows old numbers.
    drag('rifleInfantry', 6.5);
    expect(field()).toBeNull();
  });

  it('keeps the menu of a long press on the field, to copy from it', async () => {
    setClipboard(undefined);
    const { press, field, root } = open();
    await press('copy-ranges');
    const reached = vi.fn();
    root.addEventListener('contextmenu', reached);
    field()?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
    expect(reached).not.toHaveBeenCalled();
  });
});
