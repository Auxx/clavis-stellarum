import { TestBed } from '@angular/core/testing';
import { RESEARCH_BUILDINGS } from '../../game/campaign/visit';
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
import { CITY_HEIGHT, CITY_MAX_WIDTH, CITY_MIN_WIDTH, project } from './perspective';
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

describe('the drawing of the city', () => {
  it('is the same every time', () => {
    for (const { id } of CITY_LAYERS) {
      const first = draw(id).steps;
      expect(first.length, id).toBeGreaterThan(5);
      expect(draw(id).steps, id).toEqual(first);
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
      const [now, later] = [draw(id, { seconds: 25 }), draw(id, { seconds: 26 })];
      if (moves) expect(later.steps, id).not.toEqual(now.steps);
      else expect(later.steps, id).toEqual(now.steps);
    }
  });

  it('keeps what moves inside its small layer', () => {
    // The fan is clipped to its opening, and the strings of lamps go on outside it.
    // So are the windows, for the haze over them.
    for (const { id, area, moves } of CITY_LAYERS.filter(({ id }) => /tram|steam/.test(id))) {
      if (!moves) continue;
      const height = area.bottom - area.top;
      expect(height, id).toBeLessThan(CITY_HEIGHT / 4);
      for (let seconds = 0; seconds < 60; seconds += 0.9) {
        const beyond = draw(id, { seconds })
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
    for (const id of RESEARCH_BUILDINGS) {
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
    for (const id of RESEARCH_BUILDINGS) {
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

  it('change nothing in the layers that move', () => {
    const all = buildingStatesOf(RESEARCH_BUILDINGS, null);
    for (const { id } of CITY_LAYERS.filter(({ moves }) => moves)) {
      expect(draw(id, { buildings: all }).steps, id).toEqual(draw(id).steps);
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
});
