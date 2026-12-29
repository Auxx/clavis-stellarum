import { describe, expect, it } from 'vitest';
import { CONSTRUCTIBLE_TYPES } from '../buildings/availability';
import { type Building, distanceToBuilding, footprintOf, middleOf } from '../buildings/building';
import { PRODUCES } from '../buildings/production';
import { buildingsOf } from '../buildings/queries';
import { fuelBalance } from '../economy/fuel';
import { createMission } from '../mission';
import { createUnit } from '../units/unit';
import { tilesOfRect } from '../map/map-checks';
import { redStartOf, TileKind, tileAt, type TilePosition } from '../map/map-data';
import { findPath } from '../path/find-path';
import { runTicks } from '../testing/run-ticks';
import { VALUES } from '../values';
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
      const redStart = redStartOf(state.map);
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

    it.each([
      ['north', () => state.map.routeMarkers1[0]],
      ['south', () => state.map.routeMarkers2[0]],
    ])('covers the way in from the %s before a tank there can fire at the camp', (_, marker) => {
      const from = marker() as TilePosition;
      const [centre] = buildingsOf(state, 'red', 'campCentre') as [Building];
      const corners = [
        from,
        ...findPath(state.blocked, from, redStartOf(state.map), footprintOf(centre)),
      ];
      const others = red.filter(({ type }) => type !== 'gunTurret');
      const reach = (type: 'mainTank' | 'gunTurret') => VALUES.weapons[type].range;
      // Along the shortest way, in small steps, to where the first building is in range.
      const steps = corners.slice(1).flatMap((to, i) => {
        const start = corners[i] as TilePosition;
        return Array.from({ length: 50 }, (_, n) => ({
          x: start.x + 0.5 + ((to.x - start.x) * n) / 50,
          y: start.y + 0.5 + ((to.y - start.y) * n) / 50,
        }));
      });
      const first = steps.find((point) =>
        others.some((building) => distanceToBuilding(building, point) <= reach('mainTank')),
      );
      if (!first) throw new Error('the way in never gets near the camp');
      const covering = buildingsOf(state, 'red', 'gunTurret').filter(
        ({ x, y }) => Math.hypot(x + 0.5 - first.x, y + 0.5 - first.y) <= reach('gunTurret'),
      );
      expect(covering.length).toBeGreaterThan(0);
    });

    it('has two fuel plants that cover all its buildings (AC-ECO-004.6)', () => {
      const balance = fuelBalance({ bonuses: [] }, red, 1);
      expect(balance.production).toBe(200);
      expect(balance.need).toBe(120);
      expect(balance.efficiency).toBe(1);
    });

    it('fires its gun turrets while the fuel plants stand, and stops without them, as blue does', () => {
      const damageTaken = (powered: boolean) => {
        const fresh = createMission({ scenario: TEST_MISSION, seed: 1 });
        // Without the guards, only the turrets can do damage.
        fresh.units = [];
        if (!powered) fresh.buildings = fresh.buildings.filter(({ type }) => type !== 'fuelPlant');
        const [turret] = buildingsOf(fresh, 'red', 'gunTurret') as [Building];
        const intruder = createUnit(fresh, 'mainTank', 'blue', turret.x + 0.5, turret.y - 3);
        runTicks(fresh, 20);
        return VALUES.units.mainTank.health - intruder.health;
      };
      expect(damageTaken(true)).toBeGreaterThan(0);
      expect(damageTaken(false)).toBe(0);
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

    it('are one group, round the middle of the camp centre (D-23.1)', () => {
      const centre = state.buildings.find(({ type }) => type === 'campCentre');
      expect(state.guardGroups).toEqual([
        {
          name: 'camp',
          faction: 'red',
          ...middleOf(centre as Building),
          alertRange: 10,
          chaseLimit: 15,
          targetIds: [],
        },
      ]);
    });

    it('each have a post near the camp, on free ground and not in the way of a building', () => {
      const redStart = redStartOf(state.map);
      const taken = new Set(
        state.buildings.flatMap((building) =>
          tilesOfRect(footprintOf(building)).map(({ x, y }) => `${x},${y}`),
        ),
      );
      const places = new Set<string>();
      for (const guard of guards) {
        expect(guard.guardPost).toEqual({ x: guard.x, y: guard.y, group: 'camp' });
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

describe('what the practice battle has (AC-TUT-001.7, AC-TUT-005.2)', () => {
  it('lets the player make everything there is, but no fuel rig without a deposit (AC-BLD-010.2)', () => {
    const { canMake } = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(canMake.buildings).toEqual(CONSTRUCTIBLE_TYPES.filter((type) => type !== 'fuelRig'));
    expect(canMake.units).toEqual(Object.values(PRODUCES).flat());
  });

  it('has random flares', () => {
    expect(createMission({ scenario: TEST_MISSION, seed: 1 }).flare).not.toBeNull();
  });
});
