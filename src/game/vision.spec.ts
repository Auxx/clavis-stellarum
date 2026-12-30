import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from './buildings/building';
import { secondsToTicks } from './clock';
import type { Faction } from './faction';
import { redStartOf } from './map/map-data';
import { createMission, type MissionState, tick } from './mission';
import { TEST_MISSION } from './scenarios/test-mission';
import { runTicks } from './testing/run-ticks';
import { coveredMissionOn, missionOn } from './testing/units';
import { standDeployed } from './units/mech';
import { createUnit, type Unit } from './units/unit';
import { BUILDING_TYPES, UNIT_TYPES, VALUES, WEAPON_TYPES } from './values';
import {
  canSee,
  changeSides,
  isRevealed,
  isTileInSight,
  look,
  rememberBuildings,
  uncover,
} from './vision';

/** 40 by 24 tiles of open ground, with the starts in two corners. */
const OPEN = [
  `B${'.'.repeat(39)}`,
  ...Array<string>(22).fill('.'.repeat(40)),
  `${'.'.repeat(39)}R`,
];

const setUp = () => coveredMissionOn(...OPEN);

/** Moves a unit there at once, and has everyone look. */
function jump(state: MissionState, unit: Unit, x: number, y = unit.y): void {
  unit.x = unit.prevX = unit.hold.x = x;
  unit.y = unit.prevY = unit.hold.y = y;
  look(state);
  rememberBuildings(state);
}

function put(state: MissionState, type: Building['type'], faction: Faction, x: number, y: number) {
  return placeBuilding(state, type, faction, x, y, { finished: true });
}

const remembered = (state: MissionState) => state.vision.blue.remembered;

describe('seeing (AC-MAP-003.1)', () => {
  it.each(UNIT_TYPES)('reveals the tiles within the vision of a %s', (type) => {
    const state = setUp();
    createUnit(state, type, 'blue', 20.5, 12.5);
    look(state);
    const { vision } = VALUES.units[type];
    for (const [x, y] of [
      [20 + vision, 12],
      [20 - vision, 12],
      [20, 12 + vision],
      [20, 12 - vision],
    ] as const) {
      expect(isTileInSight(state, 'blue', x, y)).toBe(true);
      expect(isRevealed(state, 'blue', { x, y })).toBe(true);
    }
    expect(isTileInSight(state, 'blue', 20 + vision + 1, 12)).toBe(false);
    expect(isRevealed(state, 'blue', { x: 20, y: 12 - vision - 1 })).toBe(false);
    // Round, and not square.
    expect(isTileInSight(state, 'blue', 20 + vision, 12 + vision)).toBe(false);
  });

  // A broadcast tower sees only with fuel, which its own spec is about.
  it.each(BUILDING_TYPES.filter((type) => type !== 'wall' && type !== 'broadcastTower'))(
    'reveals the tiles within the vision of a %s from its edges',
    (type) => {
      const state = setUp();
      put(state, type, 'blue', 18, 10);
      look(state);
      const { vision, size } = VALUES.buildings[type];
      const right = 18 + size.width - 1;
      const bottom = 10 + size.height - 1;
      expect(isTileInSight(state, 'blue', 18 - vision, 10)).toBe(true);
      expect(isTileInSight(state, 'blue', 18 - vision - 1, 10)).toBe(false);
      expect(isTileInSight(state, 'blue', right + vision, bottom)).toBe(true);
      expect(isTileInSight(state, 'blue', right + vision + 1, bottom)).toBe(false);
      expect(isTileInSight(state, 'blue', right, bottom + vision)).toBe(true);
      expect(isTileInSight(state, 'blue', right, bottom + vision + 1)).toBe(false);
    },
  );

  it('sees nothing from a wall, not even its own tile (AC-BLD-006.4)', () => {
    const state = setUp();
    put(state, 'wall', 'blue', 18, 10);
    look(state);
    expect(state.watching).toHaveProperty(String(state.buildings[0]?.id));
    expect(state.vision.blue.watchers.every((count) => count === 0)).toBe(true);
    expect(state.vision.blue.revealed.some(Boolean)).toBe(false);
    expect(state.vision.blue.version).toBe(0);
    state.buildings = [];
    look(state);
    expect(state.vision.blue.watchers.every((count) => count === 0)).toBe(true);
  });

  it('is not blocked by a wall: a unit sees an enemy on the other side (AC-BLD-006.4)', () => {
    const state = setUp();
    for (let y = 5; y <= 15; y++) put(state, 'wall', 'blue', 20, y);
    createUnit(state, 'rifleInfantry', 'blue', 18.5, 10.5);
    const enemy = createUnit(state, 'rifleInfantry', 'red', 22.5, 10.5);
    look(state);
    expect(canSee(state, 'blue', enemy)).toBe(true);
  });

  it('keeps tiles revealed after the unit leaves, but no longer in sight', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    look(state);
    jump(state, squad, 30.5);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(false);
    expect(isRevealed(state, 'blue', { x: 5, y: 12 })).toBe(true);
    expect(isTileInSight(state, 'blue', 30, 12)).toBe(true);
  });

  it('keeps a tile in sight while one of its watchers is left', () => {
    const state = setUp();
    const one = createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    const other = createUnit(state, 'rifleInfantry', 'blue', 6.5, 12.5);
    look(state);
    jump(state, one, 30.5);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(true);
    jump(state, other, 30.5);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(false);
  });

  it('sees through a building that is still rising (D-27.2)', () => {
    const state = setUp();
    placeBuilding(state, 'campCentre', 'blue', 18, 10, { finished: false });
    look(state);
    expect(isTileInSight(state, 'blue', 18 - VALUES.buildings.campCentre.vision, 10)).toBe(true);
  });

  it('stops seeing through units and buildings that are gone', () => {
    const state = setUp();
    createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    put(state, 'gunTurret', 'blue', 30, 12);
    look(state);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(true);
    expect(isTileInSight(state, 'blue', 30, 12)).toBe(true);
    state.units = [];
    state.buildings = [];
    // Somebody new in the same tick must not hide that others are gone.
    createUnit(state, 'rifleInfantry', 'blue', 20.5, 3.5);
    look(state);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(false);
    expect(isTileInSight(state, 'blue', 30, 12)).toBe(false);
    state.units = [];
    look(state);
    expect(state.vision.blue.watchers.every((count) => count === 0)).toBe(true);
  });

  it('is separate for each faction', () => {
    const state = setUp();
    createUnit(state, 'rifleInfantry', 'red', 5.5, 12.5);
    look(state);
    expect(isTileInSight(state, 'red', 5, 12)).toBe(true);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(false);
    expect(isRevealed(state, 'blue', { x: 5, y: 12 })).toBe(false);
  });

  it('ends at the edge of the map', () => {
    const state = setUp();
    createUnit(state, 'mainTank', 'blue', 39.5, 0.5);
    look(state);
    // Not on the other side of the next row, where a careless index would end up.
    expect(isTileInSight(state, 'blue', 0, 1)).toBe(false);
    expect(isTileInSight(state, 'blue', 40, 0)).toBe(false);
    expect(isTileInSight(state, 'blue', 39, -1)).toBe(false);
    expect(isRevealed(state, 'blue', { x: 40, y: 0 })).toBe(false);
  });

  it('changes nothing until a unit crosses into another tile', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.1, 12.5);
    look(state);
    const { version } = state.vision.blue;
    jump(state, squad, 5.9);
    expect(state.vision.blue.version).toBe(version);
    jump(state, squad, 6.1);
    expect(state.vision.blue.version).toBeGreaterThan(version);
  });

  it('starts a mission with what is there already seen, and the rest covered', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const { blueStart } = state.map;
    const redStart = redStartOf(state.map);
    expect(isTileInSight(state, 'blue', blueStart.x, blueStart.y)).toBe(true);
    expect(isRevealed(state, 'blue', redStart)).toBe(false);
    expect(isRevealed(state, 'red', redStart)).toBe(true);
  });

  it('follows units as they move in a mission', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    const move = {
      type: 'move',
      faction: 'blue',
      unitIds: [squad.id],
      x: 25.5,
      y: 12.5,
    } as const;
    runTicks(state, secondsToTicks(20), [{ tick: 1, command: move }]);
    expect(isTileInSight(state, 'blue', 30, 12)).toBe(true);
    expect(isTileInSight(state, 'blue', 5, 12)).toBe(false);
    expect(isRevealed(state, 'blue', { x: 5, y: 12 })).toBe(true);
  });

  it('sees everything in a scenario that says so', () => {
    const state = missionOn(...OPEN);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 39.5, 23.5);
    look(state);
    jump(state, squad, 5.5, 5.5);
    expect(isTileInSight(state, 'blue', 39, 23)).toBe(true);
    expect(isRevealed(state, 'blue', { x: 39, y: 23 })).toBe(true);
    expect(isTileInSight(state, 'red', 39, 23)).toBe(true);
  });

  it('is plain data that can be copied and carried on', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    runTicks(state, 5);
    const copy = JSON.parse(JSON.stringify(state)) as MissionState;
    expect(copy).toEqual(state);
    runTicks(state, 50);
    runTicks(copy, 50);
    expect(copy.vision).toEqual(state.vision);
  });
});

describe('uncovering a part of the map (AC-TUT-003.6)', () => {
  const rect = { x: 30, y: 10, width: 5, height: 4 };

  it('has one side see it from now on, and nothing around it', () => {
    const state = setUp();
    const { version } = state.vision.blue;
    uncover(state, 'blue', rect);
    expect(state.vision.blue.version).toBeGreaterThan(version);
    for (const [x, y, isIn] of [
      [30, 10, true],
      [34, 13, true],
      [29, 10, false],
      [35, 13, false],
      [30, 9, false],
      [34, 14, false],
    ] as const) {
      expect(isTileInSight(state, 'blue', x, y), `${x}, ${y}`).toBe(isIn);
      expect(isRevealed(state, 'blue', { x, y }), `${x}, ${y}`).toBe(isIn);
      expect(isTileInSight(state, 'red', x, y)).toBe(false);
    }
  });

  it('lasts, also after a unit was there and left', () => {
    const state = setUp();
    uncover(state, 'blue', rect);
    const squad = createUnit(state, 'rifleInfantry', 'blue', 31.5, 11.5);
    runTicks(state, 1);
    jump(state, squad, 5.5, 20.5);
    runTicks(state, 5);
    expect(isTileInSight(state, 'blue', 31, 11)).toBe(true);
    expect(isTileInSight(state, 'blue', 28, 11)).toBe(false);
  });

  it('ignores the part outside the map', () => {
    const state = setUp();
    const { length } = state.vision.blue.watchers;
    uncover(state, 'blue', { x: 38, y: -2, width: 10, height: 4 });
    expect(state.vision.blue.watchers).toHaveLength(length);
    expect(isTileInSight(state, 'blue', 39, 1)).toBe(true);
    // Not on the other side.
    expect(isTileInSight(state, 'blue', 0, 1)).toBe(false);
  });
});

describe('canSee (AC-MAP-003.2)', () => {
  it('is true for an enemy unit only while it is on a tile in sight', () => {
    const state = setUp();
    createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    const enemy = createUnit(state, 'mainTank', 'red', 12.5, 12.5);
    look(state);
    expect(canSee(state, 'blue', enemy)).toBe(true);
    jump(state, enemy, 13.5);
    expect(canSee(state, 'blue', enemy)).toBe(false);
    // Revealed ground is not enough.
    jump(state, enemy, 5.5, 23.5);
    expect(canSee(state, 'blue', enemy)).toBe(false);
  });

  it("is always true for a faction's own", () => {
    const state = setUp();
    const own = createUnit(state, 'mainTank', 'blue', 12.5, 12.5);
    expect(canSee(state, 'blue', own)).toBe(true);
  });

  it('is true for a building of which any part is in sight', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    const factory = put(state, 'vehicleFactory', 'red', 12, 12);
    look(state);
    expect(canSee(state, 'blue', factory)).toBe(true);
    jump(state, squad, 4.5);
    expect(canSee(state, 'blue', factory)).toBe(false);
  });

  it('never ends short of the range of a weapon but that of artillery, wherever in their tiles the two stand', () => {
    for (const weapon of WEAPON_TYPES) {
      // It fires at what others see (D-54.2).
      if (weapon === 'artillery') continue;
      const { range } = VALUES.weapons[weapon];
      for (let degrees = 0; degrees < 360; degrees++) {
        const state = setUp();
        const angle = (degrees * Math.PI) / 180;
        // The worst corner of the shooter's tile for this direction. What can't move is in the middle.
        const inMiddle = weapon === 'gunTurret' || weapon === 'deployedMech';
        const corner = (part: number) => (inMiddle ? 0.5 : part > 0 ? 0.999 : 0.001);
        const x = 20 + corner(Math.cos(angle));
        const y = 12 + corner(Math.sin(angle));
        if (weapon === 'gunTurret') put(state, 'gunTurret', 'blue', 20, 12);
        else {
          const shooter = createUnit(
            state,
            weapon === 'deployedMech' ? 'mech' : weapon,
            'blue',
            x,
            y,
          );
          if (weapon === 'deployedMech') standDeployed(state, shooter);
        }
        const enemy = createUnit(
          state,
          'mainTank',
          'red',
          x + range * Math.cos(angle),
          y + range * Math.sin(angle),
        );
        look(state);
        expect(canSee(state, 'blue', enemy), `${weapon} at ${degrees}`).toBe(true);
      }
    }
  });
});

describe('remembered buildings (AC-MAP-003.3)', () => {
  function seen() {
    const state = setUp();
    const scout = createUnit(state, 'harvester', 'blue', 10.5, 12.5);
    const plant = placeBuilding(state, 'fuelPlant', 'red', 13, 12, { finished: false });
    tick(state);
    return { state, scout, plant };
  }

  it('knows nothing of an enemy building that has not been seen', () => {
    const state = setUp();
    createUnit(state, 'harvester', 'blue', 10.5, 12.5);
    put(state, 'fuelPlant', 'red', 30, 12);
    tick(state);
    expect(remembered(state)).toEqual([]);
  });

  it('follows a building in sight, and keeps its last look once it is out of sight', () => {
    const { state, scout, plant } = seen();
    const { id } = plant;
    expect(remembered(state)).toMatchObject([
      { id, type: 'fuelPlant', faction: 'red', x: 13, y: 12, builtTicks: 1, finished: false },
    ]);
    runTicks(state, 9);
    expect(remembered(state)).toMatchObject([{ builtTicks: 10 }]);
    jump(state, scout, 30.5);
    runTicks(state, secondsToTicks(VALUES.buildings.fuelPlant.buildTime));
    expect(plant.finished).toBe(true);
    expect(remembered(state)).toMatchObject([{ id, builtTicks: 10, finished: false }]);
    jump(state, scout, 10.5);
    expect(remembered(state)).toMatchObject([{ id, finished: true }]);
  });

  it('keeps one that was destroyed out of sight until its place is seen again', () => {
    const { state, scout, plant } = seen();
    jump(state, scout, 30.5);
    plant.health = 0;
    tick(state);
    expect(state.buildings).toEqual([]);
    expect(remembered(state)).toHaveLength(1);
    jump(state, scout, 10.5);
    expect(remembered(state)).toEqual([]);
  });

  it('forgets one that is destroyed in sight in the same tick, also if the last to see it falls too', () => {
    const { state, scout, plant } = seen();
    plant.health = 0;
    scout.health = 0;
    tick(state);
    expect(remembered(state)).toEqual([]);
  });

  it('forgets one in whose place another is seen', () => {
    const { state, scout, plant } = seen();
    jump(state, scout, 30.5);
    state.buildings = state.buildings.filter((building) => building !== plant);
    // Overlaps the old one, of which nothing is seen from here.
    state.blocked.tiles.fill(0);
    const other = put(state, 'barracks', 'red', 14, 13);
    jump(state, scout, 19.5, 14.5);
    expect(remembered(state)).toMatchObject([{ id: other.id }]);
  });

  it('remembers how damaged it was (AC-BLD-011.3)', () => {
    const state = setUp();
    const office = put(state, 'headOffice', 'green', 13, 12);
    const scout = createUnit(state, 'harvester', 'blue', 10.5, 12.5);
    const healthLeft = () => remembered(state)[0]?.healthLeft;
    jump(state, scout, 10.5);
    expect(healthLeft()).toBe(1);
    office.health /= 2;
    jump(state, scout, 10.5);
    expect(healthLeft()).toBe(0.5);
    // Out of sight, it stays as it was.
    jump(state, scout, 30.5);
    office.health /= 2;
    jump(state, scout, 31.5);
    expect(healthLeft()).toBe(0.5);
  });

  it('remembers how much fuel it got', () => {
    const state = setUp();
    const scout = createUnit(state, 'harvester', 'blue', 10.5, 12.5);
    put(state, 'barracks', 'red', 13, 12);
    tick(state);
    expect(remembered(state)).toMatchObject([{ fuel: { efficiency: 0 } }]);
    jump(state, scout, 30.5);
    put(state, 'fuelPlant', 'red', 20, 2);
    runTicks(state, 2);
    expect(remembered(state)).toMatchObject([{ fuel: { efficiency: 0 } }]);
    jump(state, scout, 10.5);
    expect(remembered(state)).toMatchObject([{ fuel: { efficiency: 1 } }]);
  });

  it('has two enemies remember what they see of each other, and of a third (D-53.1)', () => {
    const state = setUp();
    const red = put(state, 'barracks', 'red', 12, 12);
    const green = put(state, 'barracks', 'green', 16, 12);
    put(state, 'fuelPlant', 'green', 16, 15);
    const own = put(state, 'campCentre', 'blue', 14, 8);
    const known = (faction: Faction) =>
      state.vision[faction].remembered.map(({ id, fuel }) => [id, fuel.efficiency]);
    tick(state);
    // Each with the fuel of its own faction.
    expect(known('blue')).toEqual([
      [red.id, 0],
      [green.id, 1],
      [green.id + 1, 1],
    ]);
    expect(known('green').map(([id]) => id)).toEqual([red.id, own.id]);
    expect(known('red').map(([id]) => id)).toEqual([green.id, green.id + 1, own.id]);
  });

  it('notes whose a building is now that one enemy took from another', () => {
    const state = setUp();
    createUnit(state, 'harvester', 'green', 10.5, 12.5);
    const plant = put(state, 'fuelPlant', 'red', 13, 12);
    tick(state);
    expect(state.vision.green.remembered).toMatchObject([{ id: plant.id, faction: 'red' }]);
    changeSides(state, plant, 'blue');
    tick(state);
    expect(state.vision.green.remembered).toMatchObject([{ id: plant.id, faction: 'blue' }]);
  });

  it("leaves out the faction's own buildings", () => {
    const state = setUp();
    put(state, 'barracks', 'blue', 13, 12);
    tick(state);
    expect(remembered(state)).toEqual([]);
  });
});
