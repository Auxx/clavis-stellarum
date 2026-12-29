import { TestBed } from '@angular/core/testing';
import { HUB_BUILDINGS, NEW_CAMPAIGN, NEW_VISIT, withMissionWon } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { CityBrush } from './city-brush';
import {
  type BuildingStates,
  buildingStatesOf,
  CITY_BUILDINGS,
  NO_BUILDINGS,
} from './city-buildings';
import { type Area, CITY_LAYERS, isWindowLit } from './city-drawing';
import { FIRST_SECOND } from './city-view';
import { CITY_PLACES } from './city-places';
import { cityTextOf } from './city-text';
import { CITY_HEIGHT, CITY_MAX_WIDTH, CITY_MIN_WIDTH, fitCity, project } from './perspective';
import { recordingContext, type Step } from './testing/recording-context';

const WHOLE: Area = {
  left: -CITY_MAX_WIDTH / 2,
  top: 0,
  right: CITY_MAX_WIDTH / 2,
  bottom: CITY_HEIGHT,
};
const NARROW: Area = { ...WHOLE, left: -CITY_MIN_WIDTH / 2, right: CITY_MIN_WIDTH / 2 };

const PAINTING = ['moveTo', 'lineTo', 'fillRect'];

interface Shown {
  debt?: number;
  seconds?: number | undefined;
  seen?: Area;
  buildings?: BuildingStates;
}

function draw(
  id: string,
  { debt = 411_440, seconds = 0, seen = WHOLE, buildings = NO_BUILDINGS }: Shown = {},
) {
  const layer = CITY_LAYERS.find((one) => one.id === id);
  if (!layer) throw new Error(`no layer ${id}`);
  const recording = recordingContext();
  const text = cityTextOf(TestBed.inject(Texts));
  layer.draw(new CityBrush(recording.context), { debt, seconds, text, buildings }, seen);
  return recording;
}

/** Every building is there, and damaged, so that every layer has something to draw. */
const DAMAGED = buildingStatesOf(HUB_BUILDINGS, null, { damaged: HUB_BUILDINGS });

describe('the drawing of the city', () => {
  it('is the same every time', () => {
    for (const { id } of CITY_LAYERS) {
      const first = draw(id, { buildings: DAMAGED }).steps;
      expect(first.length, id).toBeGreaterThan(5);
      expect(draw(id, { buildings: DAMAGED }).steps, id).toEqual(first);
    }
  });

  it('shows what the player owes on the board of the Dispatch tower (AC-HUB-001.2)', () => {
    const before = draw('square', { debt: 411_440 }).texts();
    const after = draw('square', { debt: 1_413_925 }).texts();
    const row = before.indexOf('7741') + 1;
    expect(before[row]).toBe('411,440');
    expect(after[row]).toBe('1,413,925');
    // The other accounts are not the player's.
    const others = (texts: string[]) => texts.filter((_, index) => index !== row);
    expect(others(after)).toEqual(others(before));
  });

  it('moves only what has a layer of its own (AC-HUB-001.7)', () => {
    for (const { id, moves } of CITY_LAYERS.filter((layer) => !layer.id.startsWith('window'))) {
      const [now, later] = [25, 26].map((seconds) => draw(id, { seconds, buildings: DAMAGED }));
      if (!now || !later) throw new Error('no drawing');
      if (moves) expect(later.steps, id).not.toEqual(now.steps);
      else expect(later.steps, id).toEqual(now.steps);
    }
  });

  it('keeps what moves inside its small layer', () => {
    // The fan is clipped to its opening, and the strings of lamps go on outside it.
    // So are the windows, for the haze over them.
    for (const { id, area, moves } of CITY_LAYERS.filter(({ id }) => /tram|steam|smoke/.test(id))) {
      if (!moves) continue;
      const height = area.bottom - area.top;
      expect(height, id).toBeLessThan(CITY_HEIGHT / 4);
      for (let seconds = 0; seconds < 60; seconds += 0.9) {
        const beyond = draw(id, { seconds, buildings: DAMAGED })
          .steps.filter(({ name }) => PAINTING.includes(name))
          .map(({ values }: Step) => values as number[])
          .filter(([, y = 0, , h = 0]) => y < area.top - 0.5 || y + h > area.bottom + 0.5);
        expect(beyond, `${id} at ${seconds}`).toEqual([]);
      }
    }
  });

  it('draws what is nearer over what is further away (AC-HUB-001.1)', () => {
    // The signs tell which building is drawn when: Dispatch is the furthest, the airlock the nearest.
    const signs = ['Hartmann-Valois', 'STORES', 'AIRLOCK 4'];
    const drawn = draw('square').texts();
    expect(drawn.filter((text) => signs.includes(text))).toEqual(signs);
  });

  it('has room for the whole opening of the fan in its layer', () => {
    const { steps } = draw('fan');
    const rim = steps
      .slice(
        0,
        steps.findIndex(({ name }) => name === 'clip'),
      )
      .filter(({ name }) => name === 'moveTo' || name === 'lineTo')
      .map(({ values }) => values as [number, number]);
    const area = CITY_LAYERS.find(({ id }) => id === 'fan')?.area ?? WHOLE;
    expect(rim.length).toBeGreaterThan(30);
    for (const [x, y] of rim) {
      expect(x).toBeGreaterThan(area.left);
      expect(x).toBeLessThan(area.right);
      expect(y).toBeGreaterThan(area.top);
      expect(y).toBeLessThan(area.bottom);
    }
  });

  it('has six windows whose light fails for a moment now and then, not all at once', () => {
    const windows = CITY_LAYERS.filter(({ id }) => id.startsWith('window'));
    expect(windows).toHaveLength(6);
    // In a minute, in steps of a twentieth of a second.
    const moments = Array.from({ length: 1200 }, (_, step) => step / 20);
    const dark = windows.map((_, index) => moments.filter((at) => !isWindowLit(index, at)));
    for (const times of dark) {
      expect(times.length).toBeGreaterThan(20);
      expect(times.length).toBeLessThan(moments.length / 5);
    }
    expect(moments.filter((at) => dark.every((times) => times.includes(at)))).toEqual([]);
    // The still picture for who asks for less motion shows none that has failed.
    expect(windows.every((_, index) => isWindowLit(index, FIRST_SECOND))).toBe(true);
    // What is drawn follows it.
    windows.forEach(({ id }, index) => {
      const lit = moments.find((at) => isWindowLit(index, at));
      expect(draw(id, { seconds: dark[index]?.[0] }).steps, id).not.toEqual(
        draw(id, { seconds: lit }).steps,
      );
    });
  });

  it('leaves out the towers that a narrow screen does not show', () => {
    for (const id of ['back', 'square']) {
      const all = draw(id).steps.length;
      expect(draw(id, { seen: NARROW }).steps.length, id).toBeLessThan(0.8 * all);
    }
  });
});

describe('the places of the buildings (AC-HUB-007.2)', () => {
  const NAMES = ['WORKSHOP', 'CLINIC', 'MARKET'];
  const names = (buildings: BuildingStates) =>
    draw('square', { buildings })
      .texts()
      .filter((text) => NAMES.includes(text));
  /** How often something is painted in a colour. */
  const painted = (colour: string, buildings: BuildingStates) =>
    draw('square', { buildings }).steps.filter(
      ({ name, values }) => name === 'fillStyle' && values[0] === colour,
    ).length;
  const AWNING = '#7a5a8a';
  const BOARD = '#ffd257';

  it('have the name of a building on it once it is finished, the furthest first', () => {
    expect(names(NO_BUILDINGS)).toEqual([]);
    expect(names(buildingStatesOf([], 'clinic'))).toEqual([]);
    expect(names(buildingStatesOf(['clinic'], 'market'))).toEqual(['CLINIC']);
    expect(names(buildingStatesOf(['market', 'clinic', 'workshop'], null))).toEqual(NAMES);
  });

  it('look different in each state, on the square and in the shadows behind it', () => {
    for (const id of HUB_BUILDINGS) {
      for (const layer of ['back', 'square']) {
        const [empty, started, finished] = [
          NO_BUILDINGS,
          buildingStatesOf([], id),
          buildingStatesOf([id], null),
        ].map((buildings) => JSON.stringify(draw(layer, { buildings }).steps));
        expect(started, `${id}, ${layer}`).not.toBe(empty);
        expect(finished, `${id}, ${layer}`).not.toBe(empty);
        expect(finished, `${id}, ${layer}`).not.toBe(started);
      }
    }
  });

  it('have boards in front while a building is under construction', () => {
    for (const id of HUB_BUILDINGS) {
      const boards = painted(BOARD, buildingStatesOf([], id)) - painted(BOARD, NO_BUILDINGS);
      expect(boards, id).toBe(4);
      expect(painted(BOARD, buildingStatesOf([id], null)), id).toBe(painted(BOARD, NO_BUILDINGS));
    }
  });

  it('are cleared for the building, and only for that one', () => {
    // One stall on the right has this awning.
    expect(painted(AWNING, NO_BUILDINGS)).toBeGreaterThan(0);
    expect(painted(AWNING, buildingStatesOf([], 'market'))).toBe(0);
    expect(painted(AWNING, buildingStatesOf(['clinic', 'workshop'], null))).toBe(
      painted(AWNING, NO_BUILDINGS),
    );
    // Those on the left stay.
    expect(painted('#f0c08a', buildingStatesOf([], 'market'))).toBeGreaterThan(0);
    // The ribs of the containers: five on each, with three on one side of the stores and six on
    // the other.
    const ribs = (buildings: BuildingStates) =>
      draw('square', { buildings }).steps.filter(
        ({ name, values }) => name === 'strokeStyle' && values[0] === 'rgba(29,14,18,.45)',
      ).length;
    expect(ribs(buildingStatesOf(['market'], 'workshop'))).toBe(45);
    expect(ribs(buildingStatesOf([], 'clinic'))).toBe(15);
    expect(ribs(buildingStatesOf(['clinic'], null))).toBe(15);
  });

  it('has stalls on the left until the bar is chosen (AC-HUB-011.1)', () => {
    // The awning of one of those stalls and of one on the right, which stay for the other buildings.
    const awnings = (buildings: BuildingStates) => painted('#f0c08a', buildings);
    const right = buildingStatesOf([], 'market');
    expect(awnings(buildingStatesOf(['clinic', 'workshop'], null))).toBe(awnings(NO_BUILDINGS));
    expect(awnings(right)).toBeGreaterThan(0);
    for (const bar of [
      buildingStatesOf(['market'], 'bar'),
      buildingStatesOf(['bar', 'market'], null),
    ]) {
      expect(awnings(bar)).toBe(0);
    }
  });

  it('change nothing in the layers that move', () => {
    const all = buildingStatesOf(HUB_BUILDINGS, null);
    for (const { id } of CITY_LAYERS.filter(({ moves }) => moves)) {
      expect(draw(id, { buildings: all }).steps, id).toEqual(draw(id).steps);
    }
  });
});

describe('upgrades (AC-HUB-010.5)', () => {
  const drawn = (buildings: BuildingStates, layer = 'square') => draw(layer, { buildings });

  it('are seen on the building itself, first with scaffolding and then finished', () => {
    for (const id of HUB_BUILDINGS) {
      const plain = buildingStatesOf([id], null);
      const upgrading = buildingStatesOf([id], null, { upgrade: id });
      const upgraded = buildingStatesOf([id], null, { upgrades: [id] });
      const looks = [plain, upgrading, upgraded].map((states) => drawn(states));
      expect(new Set(looks.map(({ steps }) => JSON.stringify(steps))).size, id).toBe(3);
      // The building stands there all the time (AC-HUB-010.2).
      for (const { texts } of looks) expect(texts(), id).toEqual(looks[0]?.texts());
      // The new part throws a shadow, too.
      expect(drawn(upgraded, 'back').steps, id).not.toEqual(drawn(plain, 'back').steps);
    }
  });

  it('change nothing on the other buildings', () => {
    const plain = buildingStatesOf(HUB_BUILDINGS, null);
    for (const id of HUB_BUILDINGS) {
      const upgraded = drawn(buildingStatesOf(HUB_BUILDINGS, null, { upgrades: [id] })).steps;
      const before = drawn(plain).steps;
      // Something was added in one place, and all that was drawn before it and after it is as it was.
      const as = (steps: Step[]) => steps.map((step) => JSON.stringify(step));
      const [old, now] = [as(before), as(upgraded)];
      const start = old.findIndex((step, index) => step !== now[index]);
      const added = now.length - old.length;
      expect(added, id).toBeGreaterThan(0);
      expect(now.slice(start + added), id).toEqual(old.slice(start));
    }
  });
});

describe('damage (AC-HUB-012.4)', () => {
  it('changes the building, and puts out its lights', () => {
    /** How much light is drawn on the square: every glow is added to what is there. */
    const lights = (buildings: BuildingStates) =>
      draw('square', { buildings }).steps.filter(
        ({ name, values }) => name === 'globalCompositeOperation' && values[0] === 'lighter',
      ).length;
    const none = lights(NO_BUILDINGS);
    for (const id of HUB_BUILDINGS) {
      for (const upgrades of [[], [id]]) {
        const whole = buildingStatesOf([id], null, { upgrades });
        const damaged = buildingStatesOf([id], null, { upgrades, damaged: [id] });
        expect(lights(damaged), id).toBeLessThan(lights(whole));
        // Stalls that made way for it had lights, so there can be fewer than before it was there.
        expect(lights(damaged), id).toBeLessThanOrEqual(none);
      }
    }
  });

  it('still shows the upgrade, which is not lost (AC-HUB-012.3)', () => {
    for (const id of HUB_BUILDINGS) {
      const [plain, upgraded] = [[], [id]].map((upgrades) =>
        draw('square', { buildings: buildingStatesOf([id], null, { upgrades, damaged: [id] }) }),
      );
      expect(upgraded?.steps, id).not.toEqual(plain?.steps);
    }
  });

  it('breaks a part of the building, and leaves pieces in front', () => {
    // The colour of the edge of a hole. Nothing else on the square has it.
    const edges = (buildings: BuildingStates) =>
      draw('square', { buildings }).steps.filter(
        ({ name, values }) => name === 'strokeStyle' && values[0] === '#b98568',
      ).length;
    expect(edges(buildingStatesOf(HUB_BUILDINGS, null))).toBe(0);
    for (const id of HUB_BUILDINGS) {
      expect(edges(buildingStatesOf([id], null, { damaged: [id] })), id).toBeGreaterThan(0);
    }
  });

  it.each([
    ['clinic', ['#dffaf5', '#8fe8e0'], ['#b5f5ec']],
    ['workshop', ['#ffcf80', '#ffae57'], []],
    ['market', ['#ffc777'], []],
    ['bar', ['#f2a04a', '#e8872e', '#fff3d6'], ['#ff8f6a']],
  ] as const)('leaves the windows and the sign of the %s dark', (id, lit, litAdded) => {
    /** How often the building adds a colour to the square. */
    const added = (colour: string, damaged: boolean) => {
      const count = (buildings: BuildingStates) =>
        draw('square', { buildings }).steps.filter(
          ({ name, values }) => name === 'fillStyle' && values[0] === colour,
        ).length;
      const changes = { upgrades: [id], damaged: damaged ? [id] : [] };
      return count(buildingStatesOf([id], null, changes)) - count(NO_BUILDINGS);
    };
    for (const colour of [...lit, ...litAdded]) {
      expect(added(colour, false), colour).toBeGreaterThan(0);
      expect(added(colour, true), colour).toBeLessThanOrEqual(0);
    }
  });

  it('has one mug on the bar, whole or damaged', () => {
    const foam = (damaged: boolean, colour: string) =>
      draw('square', {
        buildings: buildingStatesOf(['bar'], null, { damaged: damaged ? ['bar'] : [] }),
      }).steps.filter(({ name, values }) => name === 'fillStyle' && values[0] === colour).length;
    expect(foam(false, '#fff3d6')).toBe(3);
    expect(foam(true, '#b09c94')).toBe(3);
  });

  it('has smoke over the damaged building alone, which moves in a layer of its own', () => {
    for (const id of HUB_BUILDINGS) {
      const damaged = buildingStatesOf(HUB_BUILDINGS, null, { damaged: [id] });
      const smoke = CITY_LAYERS.filter((layer) => layer.isNeeded?.(damaged));
      expect(smoke.map((layer) => layer.id)).toEqual([`smoke-${id}`]);
      expect(smoke[0]?.moves).toBe(true);
    }
  });
});

describe('rebuilding (AC-HUB-013.5)', () => {
  /** The colour of the poles in front, which only scaffolding and a frame have. */
  const POLE = '#d9a066';
  const poles = (buildings: BuildingStates) =>
    draw('square', { buildings }).steps.filter(
      ({ name, values }) => name === 'strokeStyle' && values[0] === POLE,
    ).length;
  const cases = HUB_BUILDINGS.flatMap((id) =>
    [[], [id]].map((upgrades) => [id, { upgrades, damaged: [id] }] as const),
  );

  it.each(cases)('puts scaffolding over the damage of the %s (%o)', (id, changes) => {
    const damaged = buildingStatesOf([id], null, changes);
    const rebuilding = buildingStatesOf([id], null, { ...changes, rebuild: id });
    const as = (buildings: BuildingStates) =>
      draw('square', { buildings }).steps.map((step) => JSON.stringify(step));
    const [before, now] = [as(damaged), as(rebuilding)];
    expect(poles(damaged)).toBe(0);
    expect(poles(rebuilding)).toBeGreaterThan(0);
    // The damaged building is all there, and dark, with something in front of it.
    const start = before.findIndex((step, index) => step !== now[index]);
    const added = now.length - before.length;
    expect(added).toBeGreaterThan(0);
    expect(now.slice(start + added)).toEqual(before.slice(start));
  });

  it('has no smoke any more, but leaves that of another damaged building', () => {
    const both = buildingStatesOf(['clinic', 'market'], null, {
      damaged: ['clinic', 'market'],
      rebuild: 'clinic',
    });
    const smoke = CITY_LAYERS.filter((layer) => layer.isNeeded?.(both));
    expect(smoke.map((layer) => layer.id)).toEqual(['smoke-market']);
  });

  it('leaves no trace once the building is whole', () => {
    for (const id of HUB_BUILDINGS) {
      const had = { buildings: [id], upgrades: [id] };
      const visit = { ...NEW_VISIT, rebuild: id };
      const won = withMissionWon(
        { ...NEW_CAMPAIGN, ...had, damaged: [id], visit },
        'assetRecovery',
      );
      const { buildings, upgrades, damaged } = won;
      const { building, upgrade, rebuild } = won.visit;
      const after = buildingStatesOf(buildings, building, { upgrades, upgrade, damaged, rebuild });
      const never = buildingStatesOf([id], null, { upgrades: [id] });
      for (const layer of ['back', 'square']) {
        const [now, whole] = [after, never].map(
          (states) => draw(layer, { buildings: states }).steps,
        );
        expect(now, `${id}, ${layer}`).toEqual(whole);
      }
      expect(CITY_LAYERS.filter((layer) => layer.isNeeded?.(after))).toEqual([]);
    }
  });
});

describe('the places', () => {
  it('are the four that the player can visit (AC-HUB-002.4)', () => {
    expect(CITY_PLACES.map(({ id }) => id)).toEqual(['airlock', 'stores', 'dispatch', 'survey']);
  });

  it('have their markers in the part of the picture that every screen can reach', () => {
    for (const { id, marker } of [...CITY_PLACES, ...CITY_BUILDINGS]) {
      const { x, y } = project(...marker);
      expect(Math.abs(x), id).toBeLessThan(CITY_MIN_WIDTH / 2 - 50);
      expect(y, id).toBeGreaterThan(200);
      // On a screen 360 pixels high, the buttons at the bottom take this much of the city.
      expect(y, id).toBeLessThan(CITY_HEIGHT - 165);
    }
  });
  it('have points that are apart from each other on the lowest screen (AC-HUB-011.1)', () => {
    // 360 pixels high, of which the bar at the top takes about 50.
    const { scale } = fitCity(640, 310);
    const points = [...CITY_PLACES, ...CITY_BUILDINGS].map(({ id, marker }) => ({
      id,
      ...project(...marker),
    }));
    points.forEach((one, index) => {
      for (const other of points.slice(index + 1)) {
        // Each is a circle of 22 pixels with a ring of 3 round it.
        const apart = Math.hypot(one.x - other.x, one.y - other.y) * scale;
        expect(apart, `${one.id} and ${other.id}`).toBeGreaterThan(28);
      }
    });
  });
});
