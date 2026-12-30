import { tileIndex, TileKind } from '../../game/map/map-data';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { look } from '../../game/vision';
import { GROUND_INK, MINIMAP_INK } from '../render/palette';
import { type FakeCanvas, fakeCanvas } from '../render/testing/fake-canvas';
import { MinimapGround } from './minimap-ground';

describe('the ground of the minimap (AC-RAD-002.1, AC-RAD-002.2)', () => {
  const ROWS = [
    `B#si${'.'.repeat(36)}`,
    ...Array<string>(6).fill('.'.repeat(40)),
    `${'.'.repeat(39)}R`,
  ];

  /** How light a colour is, from 0 to 255. */
  const light = (ink: string) =>
    [0.2126, 0.7152, 0.0722].reduce(
      (sum, part, i) => sum + part * parseInt(ink.slice(1 + 2 * i, 3 + 2 * i), 16),
      0,
    );

  function setUp(state = missionOn(...ROWS)) {
    const made: FakeCanvas[] = [];
    const ground = new MinimapGround((width, height) => {
      const canvas = fakeCanvas(width, height);
      made.push(canvas);
      return canvas.canvas;
    }, 'blue');
    const canvas = () => {
      const [first] = made;
      if (!first) throw new Error('nothing drawn');
      return first;
    };
    /** The colour of a tile, as in the palette. */
    const inkAt = (x: number, y = 0) => {
      const from = tileIndex(state.map, x, y) * 4;
      const [red = 0, green = 0, blue = 0, alpha] = canvas()
        .pixels()
        .slice(from, from + 4);
      expect(alpha).toBe(255);
      return `#${[red, green, blue].map((one) => one.toString(16).padStart(2, '0')).join('')}`;
    };
    return { state, ground, made, canvas, inkAt };
  }

  it('has one pixel for each tile, in the colour of its kind', () => {
    const { state, ground, made, canvas, inkAt } = setUp();
    state.map.tiles[tileIndex(state.map, 5, 0)] = TileKind.Shelter;
    state.map.tiles[tileIndex(state.map, 6, 0)] = TileKind.Nest;
    expect(ground.update(state)).toBe(canvas().canvas);
    expect(canvas().canvas).toMatchObject({ width: 40, height: 8 });
    expect(made).toHaveLength(1);
    expect([0, 1, 2, 3, 5, 6].map((x) => inkAt(x))).toEqual([
      GROUND_INK.sand.ground,
      MINIMAP_INK.rock,
      MINIMAP_INK.substrate,
      MINIMAP_INK.ice,
      MINIMAP_INK.shelter,
      GROUND_INK.sand.ground,
    ]);
  });

  it('is moss near the dark side', () => {
    const { state, ground, inkAt } = setUp();
    state.map.dark = true;
    ground.update(state);
    expect(inkAt(0)).toBe(GROUND_INK.moss.ground);
  });

  it('tells the kinds of ground apart by how light they are, on sand and on moss', () => {
    for (const dark of [false, true]) {
      const { state, ground, inkAt } = setUp();
      state.map.dark = dark;
      state.map.tiles[tileIndex(state.map, 5, 0)] = TileKind.Shelter;
      state.map.tiles[tileIndex(state.map, 6, 0)] = TileKind.Thicket;
      state.map.tiles[tileIndex(state.map, 7, 0)] = TileKind.FuelDeposit;
      state.map.fuelLeft = VALUES.fuelDeposit.fuel;
      ground.update(state);
      const inks = [MINIMAP_INK.undiscovered, ...[0, 1, 2, 3, 5, 6, 7].map((x) => inkAt(x))];
      const kinds = inks.map(light).sort((a, b) => a - b);
      kinds.slice(1).forEach((one, i) => expect(one - (kinds[i] ?? 0)).toBeGreaterThan(12));
    }
  });

  it('shows thicket, much darker than rock (AC-MAP-005.4)', () => {
    const { state, ground, inkAt } = setUp();
    state.map.tiles[tileIndex(state.map, 5, 0)] = TileKind.Thicket;
    ground.update(state);
    expect(inkAt(5)).toBe(MINIMAP_INK.thicket);
    expect(light(MINIMAP_INK.rock) - light(MINIMAP_INK.thicket)).toBeGreaterThan(40);
  });

  it('shows the houses of a city apart from rock and everything else, by how light they are (AC-WAR-011.4)', () => {
    for (const dark of [false, true]) {
      const { state, ground, inkAt } = setUp();
      state.map.dark = dark;
      state.map.objects.push({ kind: 'flats', x: 10, y: 2 }, { kind: 'settlement', x: 20, y: 2 });
      for (const [x, kind] of [
        [5, TileKind.Shelter],
        [6, TileKind.Thicket],
        [7, TileKind.FuelDeposit],
        [10, TileKind.Rock],
        [20, TileKind.Rock],
      ] as const) {
        state.map.tiles[tileIndex(state.map, x, x < 10 ? 0 : 2)] = kind;
      }
      state.map.fuelLeft = VALUES.fuelDeposit.fuel;
      ground.update(state);
      const house = light(inkAt(10, 2));
      const others = [0, 1, 2, 3, 5, 6, 7].map((x) => light(inkAt(x)));
      for (const other of others) expect(Math.abs(house - other)).toBeGreaterThan(12);
      // A settlement stays as it was.
      expect(inkAt(20, 2)).toBe(MINIMAP_INK.rock);
    }
  });

  it('shows open ground where a field has run out', () => {
    const { state, ground, inkAt } = setUp();
    ground.update(state);
    state.map.substrate[tileIndex(state.map, 2, 0)] = 0;
    ground.update(state);
    expect(inkAt(2)).toBe(GROUND_INK.sand.ground);
  });

  it('shows the fuel deposit, which shrinks as it is drained and is open ground when empty (AC-BLD-010.5)', () => {
    const rows = ['B...fff.', '....fff.', '....fff.', '........'];
    const { state, ground, inkAt } = setUp(missionOn(...rows));
    const yellow = () =>
      [0, 1, 2]
        .flatMap((y) => [4, 5, 6].map((x) => inkAt(x, y)))
        .filter((ink) => ink === MINIMAP_INK.fuel);
    ground.update(state);
    expect(yellow()).toHaveLength(9);
    for (const [share, tiles] of [
      [0.5, 5],
      [0.01, 1],
      [0, 0],
    ] as const) {
      state.map.fuelLeft = VALUES.fuelDeposit.fuel * share;
      ground.update(state);
      expect(yellow(), `${share}`).toHaveLength(tiles);
    }
    expect(inkAt(5, 1)).toBe(GROUND_INK.sand.ground);
  });

  it('hides what the player has not discovered, unless debug hides the fog', () => {
    const { state, ground, inkAt } = setUp(coveredMissionOn(...ROWS));
    const scout = createUnit(state, 'harvester', 'blue', 20.5, 4.5);
    createUnit(state, 'harvester', 'red', 35.5, 4.5);
    look(state);
    ground.update(state);
    expect(inkAt(20, 4)).toBe(GROUND_INK.sand.ground);
    // Also where only the enemy looks.
    expect([inkAt(1), inkAt(35, 4)]).toEqual([MINIMAP_INK.undiscovered, MINIMAP_INK.undiscovered]);
    // What was seen once stays.
    scout.x = 1.5;
    look(state);
    ground.update(state);
    expect([inkAt(1), inkAt(20, 4)]).toEqual([MINIMAP_INK.rock, GROUND_INK.sand.ground]);
    ground.update(state, true);
    expect(inkAt(35, 4)).toBe(GROUND_INK.sand.ground);
    ground.update(state, false);
    expect(inkAt(35, 4)).toBe(MINIMAP_INK.undiscovered);
  });

  it('is drawn anew only after a change of the ground', () => {
    const { state, ground, canvas } = setUp(coveredMissionOn(...ROWS));
    const scout = createUnit(state, 'harvester', 'blue', 20.5, 4.5);
    look(state);
    ground.update(state);
    ground.update(state);
    expect(canvas().puts()).toBe(1);
    // Taking from a field that has more left changes nothing to see.
    const field = tileIndex(state.map, 2, 0);
    state.map.substrate[field] = (state.map.substrate[field] as number) - 1;
    ground.update(state);
    expect(canvas().puts()).toBe(1);
    scout.x = 21.5;
    look(state);
    ground.update(state);
    expect(canvas().puts()).toBe(2);
    // Back over ground that is known already.
    scout.x = 20.5;
    look(state);
    ground.update(state);
    expect(canvas().puts()).toBe(2);
  });
});
