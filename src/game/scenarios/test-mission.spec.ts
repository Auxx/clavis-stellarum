import { describe, expect, it } from 'vitest';
import { type Building, footprintOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { aimTurrets } from '../combat/turrets';
import { fuelBalance } from '../economy/fuel';
import { createMission } from '../mission';
import { indexUnits } from '../units/unit-index';
import { createUnit } from '../units/unit';
import { tilesOfRect } from '../map/map-checks';
import { TileKind, tileAt } from '../map/map-data';
import { SCENARIOS } from './scenario';
import { TEST_MISSION } from './test-mission';

describe('the test mission', () => {
  const state = createMission({ scenario: TEST_MISSION, seed: 1 });
  const blue = state.units.filter((unit) => unit.faction === 'blue');

  it('is in the scenario list under its name', () => {
    expect(SCENARIOS[TEST_MISSION.name]).toBe(TEST_MISSION);
  });

  it('starts blue with one mobile camp, two squads of rifle infantry and one main tank (AC-MIS-001.1)', () => {
    const count = (type: string) => blue.filter((unit) => unit.type === type).length;
    expect(blue).toHaveLength(4);
    expect(count('mobileCamp')).toBe(1);
    expect(count('rifleInfantry')).toBe(2);
    expect(count('mainTank')).toBe(1);
  });

  it('puts them on free ground near B, each on its own tile', () => {
    const { blueStart } = state.map;
    const tiles = new Set<string>();
    for (const unit of blue) {
      const x = Math.floor(unit.x);
      const y = Math.floor(unit.y);
      expect(tileAt(state.map, x, y)).toBe(TileKind.Ground);
      expect(Math.abs(x - blueStart.x)).toBeLessThanOrEqual(3);
      expect(Math.abs(y - blueStart.y)).toBeLessThanOrEqual(3);
      tiles.add(`${x},${y}`);
    }
    expect(tiles.size).toBe(blue.length);
  });

  describe("red's camp (AC-MIS-001.2)", () => {
    const red = buildingsOf(state, 'red');
    const count = (type: string) => red.filter((building) => building.type === type).length;

    it('has a finished camp centre, two fuel plants, a barracks, a vehicle factory and three gun turrets', () => {
      expect(red).toHaveLength(8);
      expect(count('campCentre')).toBe(1);
      expect(count('fuelPlant')).toBe(2);
      expect(count('barracks')).toBe(1);
      expect(count('vehicleFactory')).toBe(1);
      expect(count('gunTurret')).toBe(3);
      expect(red.every(({ finished }) => finished)).toBe(true);
    });

    it('stands on free tiles round R, with the camp centre on R', () => {
      const { redStart } = state.map;
      const [centre] = buildingsOf(state, 'red', 'campCentre');
      expect(centre).toMatchObject({ x: redStart.x - 1, y: redStart.y - 1 });
      for (const building of red) {
        for (const { x, y } of tilesOfRect(footprintOf(building))) {
          expect(tileAt(state.map, x, y)).toBe(TileKind.Ground);
          expect(Math.abs(x - redStart.x)).toBeLessThanOrEqual(8);
          expect(Math.abs(y - redStart.y)).toBeLessThanOrEqual(8);
        }
      }
    });

    it('has a gun turret in the way of each route in, north and south of the camp', () => {
      const { redStart } = state.map;
      const turrets = buildingsOf(state, 'red', 'gunTurret');
      expect(turrets.some(({ y }) => y < redStart.y - 4)).toBe(true);
      expect(turrets.some(({ y }) => y > redStart.y + 4)).toBe(true);
    });

    it('has two fuel plants that cover all its buildings (AC-ECO-004.6)', () => {
      const balance = fuelBalance(red, 1);
      expect(balance.production).toBe(200);
      expect(balance.need).toBe(120);
      expect(balance.efficiency).toBe(1);
    });

    it('fires its gun turrets while the fuel plants stand, and stops without them, as blue does', () => {
      const fresh = createMission({ scenario: TEST_MISSION, seed: 1 });
      const turret = buildingsOf(fresh, 'red', 'gunTurret')[0] as Building;
      const intruder = createUnit(fresh, 'rifleInfantry', 'blue', turret.x + 0.5, turret.y + 3);
      expect(aimTurrets(fresh, indexUnits(fresh)).map((shot) => shot.target)).toContain(intruder);
      fresh.buildings = fresh.buildings.filter(({ type }) => type !== 'fuelPlant');
      expect(aimTurrets(fresh, indexUnits(fresh))).toEqual([]);
    });
  });

  describe("red's guards (AC-MIS-001.3)", () => {
    const guards = state.units.filter((unit) => unit.faction === 'red');
    const count = (type: string) => guards.filter((unit) => unit.type === type).length;

    it('are two main tanks, two squads of rifle infantry and two squads of rocket infantry', () => {
      expect(guards).toHaveLength(6);
      expect(count('mainTank')).toBe(2);
      expect(count('rifleInfantry')).toBe(2);
      expect(count('rocketInfantry')).toBe(2);
    });

    it('each have a post near the camp, on free ground and not in the way of a building', () => {
      const { redStart } = state.map;
      const taken = new Set(
        state.buildings.flatMap((building) =>
          tilesOfRect(footprintOf(building)).map(({ x, y }) => `${x},${y}`),
        ),
      );
      const places = new Set<string>();
      for (const guard of guards) {
        expect(guard.guardPost).toEqual({ x: guard.x, y: guard.y });
        const x = Math.floor(guard.x);
        const y = Math.floor(guard.y);
        expect(tileAt(state.map, x, y)).toBe(TileKind.Ground);
        expect(taken.has(`${x},${y}`)).toBe(false);
        expect(Math.hypot(guard.x - redStart.x, guard.y - redStart.y)).toBeLessThanOrEqual(8);
        places.add(`${x},${y}`);
      }
      expect(places.size).toBe(guards.length);
    });
  });
});
