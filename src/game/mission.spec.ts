import { describe, expect, it } from 'vitest';
import { loadMap } from './map/load-map';
import { type MapData, TileKind } from './map/map-data';
import { createMission, tick } from './mission';
import { createRandom } from './random';
import { runTicks } from './testing/run-ticks';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

function smallMap(): MapData {
  return loadMap({ name: 'Small', rows: ['B.s', '.#.', 'i.R'] }, 200);
}

describe('createMission', () => {
  it('starts at tick 0 on the given map, with chance coming from the seed', () => {
    const map = smallMap();
    const state = createMission({ map, seed: 42 });
    expect(state.tick).toBe(0);
    expect(state.map).toEqual(map);
    expect(state.random).toEqual(createRandom(42));
    expect(state.random).not.toEqual(createMission({ map, seed: 43 }).random);
  });

  it('is plain data that can be cloned', () => {
    const state = createMission({ map: smallMap(), seed: 42 });
    // toStrictEqual also compares types, so a class instance would fail.
    expect(structuredClone(state)).toStrictEqual(state);
  });

  it('keeps its own tiles and substrate, so harvesting leaves the given map as it was', () => {
    const map = smallMap();
    const state = createMission({ map, seed: 42 });
    state.map.substrate[2] = 0;
    state.map.tiles[2] = TileKind.Ground;
    expect(map).toEqual(smallMap());
  });
});

describe('tick', () => {
  it('advances the tick count by one', () => {
    const state = createMission({ map: smallMap(), seed: 42 });
    tick(state);
    expect(state.tick).toBe(1);
    tick(state);
    expect(state.tick).toBe(2);
  });

  it('gives the same mission for the same seed', () => {
    const first = createMission({ map: smallMap(), seed: 42 });
    const second = createMission({ map: smallMap(), seed: 42 });
    runTicks(first, 1000);
    runTicks(second, 1000);
    expect(first.tick).toBe(1000);
    expect(first).toEqual(second);
  });
});
