import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { applyCommands, type Command } from '../commands';
import { type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { TileKind, tileIndex } from '../map/map-data';
import { placeBuilding } from './building';
import { buildingAt, buildingsOf } from './queries';
import { checkDeploy } from './deploy';

const OPEN = [
  'B..........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '..........R',
];

function setUp(rows: string[] = OPEN, x = 5.5, y = 3.5) {
  const state = missionOn(...rows);
  const camp = createUnit(state, 'mobileCamp', 'blue', x, y);
  return { state, camp };
}

/** `OPEN` with the given tiles changed to the given map characters, as `[x, y, char]`. */
function mapWith(changes: [number, number, string][]): string[] {
  return OPEN.map((row, y) =>
    [...row]
      .map((char, x) => changes.find(([cx, cy]) => cx === x && cy === y)?.[2] ?? char)
      .join(''),
  );
}

const deployCommand = (...unitIds: number[]): Command => ({
  type: 'deploy',
  faction: 'blue',
  unitIds,
});

describe('where a mobile camp fits (AC-BLD-001.2)', () => {
  it('takes 3 × 3 tiles centred on the tile the camp stands on', () => {
    const { state, camp } = setUp(OPEN, 5.9, 3.1);
    const check = checkDeploy(state, camp.id);
    expect(check).toEqual({
      footprint: { x: 4, y: 2, width: 3, height: 3 },
      blocked: [],
      cutsMap: false,
      fits: true,
    });
  });

  it('lists rock in the way', () => {
    const { state, camp } = setUp([
      'B..........',
      '...........',
      '...........',
      '.....#.....',
      '...........',
      '.......#...',
      '..........R',
    ]);
    const check = checkDeploy(state, camp.id);
    expect(check?.fits).toBe(false);
    // The rock at (7, 5) is outside the 3 × 3 tiles at (4..6, 2..4).
    expect(check?.blocked).toEqual([{ x: 5, y: 3 }]);
  });

  it('lists buildings in the way, finished or not', () => {
    for (const finished of [true, false]) {
      const { state, camp } = setUp();
      placeBuilding(state, 'gunTurret', 'red', 6, 4, { finished });
      const check = checkDeploy(state, camp.id);
      expect(check?.fits).toBe(false);
      expect(check?.blocked).toEqual([{ x: 6, y: 4 }]);
    }
  });

  it('lists the tiles off the map', () => {
    const { state, camp } = setUp(OPEN, 0.5, 0.5);
    const check = checkDeploy(state, camp.id);
    expect(check?.fits).toBe(false);
    expect(check?.blocked).toHaveLength(5);
    expect(check?.blocked).toContainEqual({ x: -1, y: -1 });
    expect(check?.blocked).not.toContainEqual({ x: 0, y: 0 });
  });

  it("lists ice in the way, and doesn't fit (AC-BLD-001.2, D-18.8)", () => {
    const { state, camp } = setUp(
      mapWith([
        [4, 3, 'i'],
        [6, 2, 'i'],
        [5, 4, 'i'],
        [7, 3, 'i'],
      ]),
    );
    const check = checkDeploy(state, camp.id);
    expect(check?.fits).toBe(false);
    expect(check?.blocked).toHaveLength(3);
    expect(check?.blocked).toEqual(
      expect.arrayContaining([
        { x: 4, y: 3 },
        { x: 6, y: 2 },
        { x: 5, y: 4 },
      ]),
    );
  });

  it('refuses a single tile of ice or substrate at a corner (D-18.8)', () => {
    for (const ground of ['i', 's']) {
      const { state, camp } = setUp(mapWith([[4, 2, ground]]));
      expect(checkDeploy(state, camp.id)).toMatchObject({
        blocked: [{ x: 4, y: 2 }],
        fits: false,
      });
    }
  });

  it("lists substrate in the way, and doesn't fit (AC-BLD-001.2, D-18.8)", () => {
    const { state, camp } = setUp(
      mapWith([
        [4, 3, 's'],
        [6, 4, 's'],
      ]),
    );
    const check = checkDeploy(state, camp.id);
    expect(check?.fits).toBe(false);
    expect(check?.blocked).toHaveLength(2);
    expect(check?.blocked).toEqual(
      expect.arrayContaining([
        { x: 4, y: 3 },
        { x: 6, y: 4 },
      ]),
    );
  });

  it.each([
    ['shelter', 'AC-MAP-004.2', TileKind.Shelter],
    ['a nest', 'AC-WLD-004.1', TileKind.Nest],
    ['the fuel deposit', 'AC-BLD-010.2', TileKind.FuelDeposit],
  ])("lists %s in the way, and doesn't fit (%s)", (_, __, kind) => {
    const { state, camp } = setUp();
    state.map.tiles[tileIndex(state.map, 6, 4)] = kind;
    expect(checkDeploy(state, camp.id)).toMatchObject({ blocked: [{ x: 6, y: 4 }], fits: false });
  });

  it('fits right beside an ice deposit and a substrate field (D-18.8)', () => {
    const { state, camp } = setUp(
      mapWith([
        [7, 3, 'i'],
        [3, 3, 's'],
      ]),
    );
    expect(checkDeploy(state, camp.id)).toMatchObject({ blocked: [], fits: true });
  });

  it('fits on substrate that has become ground (D-19.3)', () => {
    const { state, camp } = setUp(mapWith([[5, 3, 's']]));
    expect(checkDeploy(state, camp.id)?.fits).toBe(false);
    state.map.tiles[tileIndex(state.map, 5, 3)] = TileKind.Ground;
    expect(checkDeploy(state, camp.id)).toMatchObject({ blocked: [], fits: true });
  });

  it("doesn't count units as in the way", () => {
    const { state, camp } = setUp();
    createUnit(state, 'mainTank', 'blue', 5.5, 3.5);
    createUnit(state, 'rifleInfantry', 'red', 4.5, 2.5);
    expect(checkDeploy(state, camp.id)).toMatchObject({ fits: true, blocked: [] });
  });

  it('says nothing for a unit that is not a mobile camp, or is gone', () => {
    const { state } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 2.5, 2.5);
    expect(checkDeploy(state, tank.id)).toBeUndefined();
    expect(checkDeploy(state, 9999)).toBeUndefined();
  });
});

describe('deploying (AC-BLD-001.3, AC-BLD-001.4)', () => {
  it('removes the mobile camp and places an unfinished camp centre on its 3 × 3 tiles', () => {
    const { state, camp } = setUp();
    tick(state, [deployCommand(camp.id)]);
    expect(state.units.some(({ id }) => id === camp.id)).toBe(false);
    const centre = buildingAt(state, { x: 5, y: 3 });
    expect(centre).toMatchObject({
      type: 'campCentre',
      faction: 'blue',
      x: 4,
      y: 2,
      finished: false,
    });
    // One tick has passed, and the command has not been counted twice.
    expect(buildingsOf(state, 'blue')).toHaveLength(1);
    expect(centre?.health).toBe(VALUES.buildings.campCentre.health);
    expect(isBlocked(state.blocked, 4, 2)).toBe(true);
    expect(isBlocked(state.blocked, 6, 4)).toBe(true);
    expect(isBlocked(state.blocked, 7, 4)).toBe(false);
  });

  it("finishes after the camp centre's build time (AC-BLD-001.3)", () => {
    const { state, camp } = setUp();
    tick(state, [deployCommand(camp.id)]);
    const total = secondsToTicks(VALUES.buildings.campCentre.buildTime);
    const [centre] = buildingsOf(state, 'blue');
    for (let i = 1; i < total - 1; i++) tick(state);
    expect(centre?.finished).toBe(false);
    tick(state);
    expect(centre?.finished).toBe(true);
    // Stays as it is.
    tick(state);
    expect(centre?.finished).toBe(true);
    expect(centre?.builtTicks).toBe(total);
  });

  it('is refused where the camp centre does not fit, and the camp stays', () => {
    const { state, camp } = setUp();
    placeBuilding(state, 'gunTurret', 'red', 6, 4, { finished: true });
    const version = state.blocked.version;
    tick(state, [deployCommand(camp.id)]);
    expect(state.units).toContain(camp);
    expect(buildingsOf(state, 'blue')).toEqual([]);
    expect(state.blocked.version).toBe(version);
  });

  it('is refused on ice and on substrate, and the camp stays (AC-BLD-001.2, D-18.8)', () => {
    for (const ground of ['i', 's']) {
      const { state, camp } = setUp(mapWith([[5, 3, ground]]));
      tick(state, [deployCommand(camp.id)]);
      expect(state.units).toContain(camp);
      expect(buildingsOf(state, 'blue')).toEqual([]);
    }
  });

  it('is refused for units of another faction, and for units that are not mobile camps', () => {
    const { state, camp } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 1.5, 1.5);
    applyCommands(state, [{ type: 'deploy', faction: 'red', unitIds: [camp.id] }]);
    applyCommands(state, [deployCommand(tank.id)]);
    expect(state.buildings).toEqual([]);
    expect(state.units).toContain(camp);
    expect(state.units).toContain(tank);
  });

  it('ignores a camp that is gone or destroyed', () => {
    const { state, camp } = setUp();
    camp.health = 0;
    applyCommands(state, [deployCommand(camp.id, 12345)]);
    expect(state.buildings).toEqual([]);
  });

  it('lets a player own several camp centres', () => {
    const { state, camp } = setUp();
    const second = createUnit(state, 'mobileCamp', 'blue', 9.5, 3.5);
    tick(state, [deployCommand(camp.id), deployCommand(second.id)]);
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(2);
    expect(state.units.filter(({ type }) => type === 'mobileCamp')).toEqual([]);
  });

  it('does not let two camps that overlap both deploy', () => {
    const { state, camp } = setUp();
    const second = createUnit(state, 'mobileCamp', 'blue', 6.5, 3.5);
    tick(state, [deployCommand(camp.id, second.id)]);
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(1);
    expect(state.units).toContain(second);
  });

  it('leaves no unit attacking the camp that is gone', () => {
    const { state, camp } = setUp();
    const gunner = createUnit(state, 'rifleInfantry', 'red', 5.5, 5.8);
    gunner.order = { type: 'attack', targetId: camp.id, remembered: null, chase: null };
    gunner.targetId = camp.id;
    // Not a whole tick, in which the attack system drops a missing target too.
    applyCommands(state, [deployCommand(camp.id)]);
    expect(gunner.order).toBeNull();
    expect(gunner.targetId).toBeNull();
    expect(gunner.travel).toBeNull();
  });
});

function ticksOf(state: MissionState, count: number) {
  for (let i = 0; i < count; i++) tick(state);
}

describe('rising', () => {
  it('advances only unfinished buildings', () => {
    const { state } = setUp();
    const rising = placeBuilding(state, 'fuelPlant', 'blue', 0, 5, { finished: false });
    const done = placeBuilding(state, 'fuelPlant', 'blue', 8, 5, { finished: true });
    ticksOf(state, 3);
    expect(rising.builtTicks).toBe(3);
    expect(done.builtTicks).toBe(secondsToTicks(VALUES.buildings.fuelPlant.buildTime));
  });
});

describe('telling that a camp deployed (AC-SND-001.1)', () => {
  const told = (state: MissionState) =>
    state.events.filter(({ type }) => type === 'deployed' || type === 'constructionBegan');

  it('says so once, in the tick in which it deploys, with the middle of the camp centre', () => {
    const { state, camp } = setUp(OPEN, 5.9, 3.1);
    tick(state, [deployCommand(camp.id)]);
    expect(told(state)).toEqual([{ type: 'deployed', faction: 'blue', x: 5.5, y: 3.5 }]);
    tick(state, [deployCommand(camp.id)]);
    expect(told(state)).toEqual([]);
  });

  it('says nothing where it does not fit', () => {
    const { state, camp } = setUp(OPEN, 0.5, 3.5);
    tick(state, [deployCommand(camp.id)]);
    expect(told(state)).toEqual([]);
  });
});
