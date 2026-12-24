import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../../game/buildings/building';
import { TICK_RATE } from '../../game/clock';
import { type Harvest, orderUnload } from '../../game/economy/harvesting';
import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { busySignAngle, busySignSize, drawBusySigns, isBusy, SIGN_SIZE } from './busy-signs';
import { INTERFACE_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

describe('busy signs (REQ-BLD-005)', () => {
  function fresh(): MissionState {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings.length = 0;
    return state;
  }
  /** Adds a building on the first free ground, one after another along the map. */
  function add(
    state: MissionState,
    type: Building['type'],
    options: { finished?: boolean; faction?: Building['faction']; campId?: number } = {},
  ): Building {
    const { finished = true, faction = 'blue', campId } = options;
    for (let y = 1; y < state.map.height - 4; y += 4) {
      for (let x = 1; x < state.map.width - 4; x += 4) {
        try {
          return placeBuilding(state, type, faction, x, y, {
            finished,
            ...(campId === undefined ? {} : { campId }),
          });
        } catch {
          // Not free here. Try the next place.
        }
      }
    }
    throw new Error('no room');
  }

  describe('which buildings are busy', () => {
    it('is a camp centre with an unfinished building of its own', () => {
      const state = fresh();
      const camp = add(state, 'campCentre');
      expect(isBusy(state, camp)).toBe(false);
      add(state, 'fuelPlant', { finished: false, campId: camp.id });
      expect(isBusy(state, camp)).toBe(true);
    });

    it('is not a camp centre whose building belongs to another camp', () => {
      const state = fresh();
      const camp = add(state, 'campCentre');
      const other = add(state, 'campCentre');
      add(state, 'fuelPlant', { finished: false, campId: other.id });
      expect(isBusy(state, camp)).toBe(false);
    });

    it('is not a camp centre whose unfinished building was destroyed', () => {
      const state = fresh();
      const camp = add(state, 'campCentre');
      const site = add(state, 'fuelPlant', { finished: false, campId: camp.id });
      site.health = 0;
      expect(isBusy(state, camp)).toBe(false);
    });

    it('is a barracks or vehicle factory with a unit in its queue', () => {
      const state = fresh();
      for (const type of ['barracks', 'vehicleFactory'] as const) {
        const building = add(state, type);
        expect(isBusy(state, building), `${type} idle`).toBe(false);
        building.production = { queue: [], progress: 0, rally: null };
        expect(isBusy(state, building), `${type} empty queue`).toBe(false);
        building.production.queue.push('rifleInfantry');
        expect(isBusy(state, building), `${type} queued`).toBe(true);
      }
    });

    it('is not one that is still rising or destroyed', () => {
      const state = fresh();
      const rising = add(state, 'barracks', { finished: false });
      rising.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
      expect(isBusy(state, rising)).toBe(false);
      const wrecked = add(state, 'barracks');
      wrecked.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
      wrecked.health = 0;
      expect(isBusy(state, wrecked)).toBe(false);
    });

    it('is not any other type, such as a fuel plant', () => {
      const state = fresh();
      const plant = add(state, 'fuelPlant');
      expect(isBusy(state, plant)).toBe(false);
    });
  });

  describe('the sign', () => {
    // 20 pixels to a tile, the middle of the screen is tile (24, 24).
    const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

    function busyBarracks(state: MissionState, faction: Building['faction'] = 'blue'): Building {
      const building = placeBuilding(state, 'barracks', faction, 24, 24, { finished: true });
      building.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
      return building;
    }

    function draw(
      state: MissionState,
      options: { zoom?: number; tick?: number; alpha?: number; pixelRatio?: number } = {},
    ) {
      const { zoom = camera.zoom, tick = 0, alpha = 0, pixelRatio = 1 } = options;
      const screen = fakeCanvas();
      const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
      state.tick = tick;
      drawBusySigns(context, state, 'blue', { ...camera, zoom }, alpha, pixelRatio);
      return screen;
    }

    it('is a disc and an arc, drawn for a busy building of the player only', () => {
      const state = fresh();
      busyBarracks(state);
      expect(draw(state).shapes.length).toBe(2);
      const enemy = fresh();
      busyBarracks(enemy, 'red');
      expect(draw(enemy).shapes.length).toBe(0);
    });

    it('draws none for an idle building', () => {
      const state = fresh();
      placeBuilding(state, 'barracks', 'blue', 24, 24, { finished: true });
      expect(draw(state).shapes.length).toBe(0);
    });

    it('is inside the upper right corner of the footprint', () => {
      const state = fresh();
      const building = busyBarracks(state);
      const { width, height } = VALUES.buildings[building.type].size;
      const { shapes } = draw(state);
      const [, , , , x = NaN, y = NaN] = shapes[0]?.transform ?? [];
      const radius = Number(shapes[0]?.steps[0]?.split(' ')[3]);
      // The footprint is on screen from (80, 60) to (80 + 20 w, 60 + 20 h).
      const right = 80 + width * 20;
      const top = 60;
      expect(x + radius).toBeLessThanOrEqual(right);
      expect(x - radius).toBeGreaterThan(right - (width * 20) / 2);
      expect(y - radius).toBeGreaterThanOrEqual(top);
      expect(y + radius).toBeLessThan(top + (height * 20) / 2);
    });

    it('is 16 CSS pixels across at every zoom, though never over half the shorter side', () => {
      const { width, height } = VALUES.buildings.barracks.size;
      const shorter = Math.min(width, height);
      expect(SIGN_SIZE).toBe(16);
      expect(busySignSize(40, 3)).toBe(16);
      expect(busySignSize(100, 3)).toBe(16);
      expect(busySignSize(10, 3)).toBe(15);
      expect(busySignSize(4, 2)).toBe(4);
      const state = fresh();
      busyBarracks(state);
      for (const zoom of [10, 20, 60]) {
        const { shapes } = draw(state, { zoom });
        const radius = Number(shapes[0]?.steps[0]?.split(' ')[3]);
        expect(radius * 2).toBeCloseTo(Math.min(16, (shorter * zoom) / 2));
      }
    });

    it('scales with the pixel ratio through the transform, not the size', () => {
      const state = fresh();
      busyBarracks(state);
      const { shapes } = draw(state, { pixelRatio: 2 });
      expect(shapes[0]?.transform[0]).toBe(2);
    });

    it('is drawn only for a building that reaches the screen', () => {
      const state = fresh();
      const building = busyBarracks(state);
      // The screen shows tiles 20 to 28 across and 21 to 27 down.
      for (const [x, y] of [
        [29, 24],
        [17, 24],
        [24, 28],
        [24, 18],
      ] as const) {
        Object.assign(building, { x, y });
        expect(draw(state).shapes.length, `off at ${x}, ${y}`).toBe(0);
      }
      for (const [x, y] of [
        [27, 24],
        [19, 24],
        [24, 26],
        [24, 20],
      ] as const) {
        Object.assign(building, { x, y });
        expect(draw(state).shapes.length, `partly on at ${x}, ${y}`).toBe(2);
      }
    });

    it('is a light arc on a dark disc, the disc first', () => {
      const state = fresh();
      busyBarracks(state);
      const { shapes } = draw(state);
      expect(shapes[0]?.steps[0]).toMatch(/^arc 0 0 [\d.]+ 0 6\.28/);
      expect(shapes[1]?.steps[0]).not.toMatch(/^arc 0 0 [\d.]+ 0 6\.28/);

      const context = fakeCanvas().canvas.getContext('2d') as CanvasRenderingContext2D;
      const inks: unknown[] = [];
      context.fill = () => void inks.push(['fill', context.fillStyle]);
      context.stroke = () => void inks.push(['stroke', context.strokeStyle]);
      drawBusySigns(context, state, 'blue', camera, 0, 1);
      expect(inks).toEqual([
        ['fill', INTERFACE_INK.busyDisc],
        ['stroke', INTERFACE_INK.busyArc],
      ]);
    });

    it('leaves the ends of lines as they were, for what is drawn after it', () => {
      const state = fresh();
      busyBarracks(state);
      const context = fakeCanvas().canvas.getContext('2d') as CanvasRenderingContext2D;
      context.lineCap = 'butt';
      drawBusySigns(context, state, 'blue', camera, 0, 1);
      expect(context.lineCap).toBe('butt');
    });
  });

  describe('a refinery (AC-BLD-005.1, D-20.5)', () => {
    /** A refinery, and a harvester of its faction that is unloading at it. */
    function unloading(state: MissionState, faction: Building['faction'] = 'blue') {
      const refinery = add(state, 'substrateRefinery', { faction });
      const harvester = createUnit(state, 'harvester', faction, refinery.x, refinery.y);
      orderUnload(state, harvester, refinery.id);
      const work = harvester.harvest as Harvest;
      work.phase = 'unloading';
      return { refinery, harvester, work };
    }

    it('is busy while a harvester is unloading at it', () => {
      const state = fresh();
      const { refinery } = unloading(state);
      expect(isBusy(state, refinery)).toBe(true);
    });

    it('is not busy while harvesters are only on their way or waiting for their turn', () => {
      const state = fresh();
      const { refinery, work } = unloading(state);
      for (const phase of ['returning', 'waiting', 'goingToField', 'stopped'] as const) {
        work.phase = phase;
        expect(isBusy(state, refinery), phase).toBe(false);
      }
    });

    it('is not busy while the one unloading has another order', () => {
      const state = fresh();
      const { refinery, harvester } = unloading(state);
      harvester.order = { type: 'move', x: 1, y: 1 };
      expect(isBusy(state, refinery)).toBe(false);
    });

    it('is not busy when the one unloading was destroyed', () => {
      const state = fresh();
      const { refinery, harvester } = unloading(state);
      harvester.health = 0;
      expect(isBusy(state, refinery)).toBe(false);
    });

    it('is not busy when it is destroyed or still rising itself', () => {
      const state = fresh();
      const { refinery } = unloading(state);
      refinery.health = 0;
      expect(isBusy(state, refinery)).toBe(false);
      refinery.health = 1;
      refinery.finished = false;
      expect(isBusy(state, refinery)).toBe(false);
    });

    it('is the only one that is busy: the one that is used', () => {
      const state = fresh();
      const idle = add(state, 'substrateRefinery');
      const { refinery } = unloading(state);
      expect(isBusy(state, idle)).toBe(false);
      expect(isBusy(state, refinery)).toBe(true);
    });

    it('has the spinner drawn, for the player only', () => {
      for (const [faction, shapes] of [
        ['blue', 2],
        ['red', 0],
      ] as const) {
        const state = fresh();
        const { refinery } = unloading(state, faction);
        Object.assign(refinery, { x: 24, y: 24 });
        const screen = fakeCanvas();
        const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
        const camera = {
          centre: { x: 24, y: 24 },
          zoom: 20,
          viewport: { width: 160, height: 120 },
        };
        drawBusySigns(context, state, 'blue', camera, 0, 1);
        expect(screen.shapes.length, faction).toBe(shapes);
      }
    });

    it('looks through the units for refineries only', () => {
      const state = fresh();
      const others = (['campCentre', 'barracks', 'vehicleFactory', 'fuelPlant'] as const).map(
        (type) => add(state, type),
      );
      const refinery = add(state, 'substrateRefinery');
      let looks = 0;
      const watched = {
        buildings: state.buildings,
        get units() {
          looks++;
          return state.units;
        },
      };
      for (const building of others) isBusy(watched, building);
      expect(looks).toBe(0);
      isBusy(watched, refinery);
      expect(looks).toBeGreaterThan(0);
    });
  });

  describe('turning (AC-BLD-005.2)', () => {
    it('makes one turn a second of ticks', () => {
      expect(busySignAngle(0, 0)).toBe(0);
      expect(busySignAngle(TICK_RATE / 4, 0)).toBeCloseTo(Math.PI / 2);
      expect(busySignAngle(TICK_RATE, 0)).toBeCloseTo(Math.PI * 2);
    });

    it('moves on between ticks with alpha', () => {
      expect(busySignAngle(1, 0.5)).toBeCloseTo((1.5 / TICK_RATE) * Math.PI * 2);
    });

    it('is the same on every frame while the tick and alpha are the same, as when paused', () => {
      const state = fresh();
      const building = placeBuilding(state, 'barracks', 'blue', 24, 24, { finished: true });
      building.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
      const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
      const arcs = [0, 1].map(() => {
        const screen = fakeCanvas();
        const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
        state.tick = 37;
        drawBusySigns(context, state, 'blue', camera, 0.25, 1);
        return screen.shapes[1]?.steps[0];
      });
      expect(arcs[0]).toBe(arcs[1]);
      const later = fakeCanvas();
      state.tick = 38;
      drawBusySigns(
        later.canvas.getContext('2d') as CanvasRenderingContext2D,
        state,
        'blue',
        camera,
        0.25,
        1,
      );
      expect(later.shapes[1]?.steps[0]).not.toBe(arcs[0]);
    });
  });
});
