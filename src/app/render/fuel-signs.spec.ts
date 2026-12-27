import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../../game/buildings/building';
import { fuelBalance } from '../../game/economy/fuel';
import type { Faction } from '../../game/faction';
import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { type BuildingType, VALUES } from '../../game/values';
import { MAX_ZOOM } from './camera';
import { drawFuelSigns, FUEL_SIGN_SIZE, fuelSignSize } from './fuel-signs';
import { INTERFACE_INK } from './palette';
import { collectShownBuildings, type ShownBuilding } from './remembered-buildings';
import { fakeCanvas } from './testing/fake-canvas';

describe('fuel signs (AC-ECO-004.7)', () => {
  // 20 pixels to a tile, the middle of the screen is tile (24, 24).
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function fresh(): MissionState {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings.length = 0;
    return state;
  }

  /** Adds buildings on the first free ground, one after another along the map. */
  function add(
    state: MissionState,
    type: BuildingType,
    { count = 1, finished = true, faction = 'blue' as Faction } = {},
  ) {
    const added = [];
    for (let y = 1; y < state.map.height - 4 && added.length < count; y += 4) {
      for (let x = 1; x < state.map.width - 4 && added.length < count; x += 4) {
        try {
          added.push(placeBuilding(state, type, faction, x, y, { finished }));
        } catch {
          // Not free here. Try the next place.
        }
      }
    }
    if (added.length < count) throw new Error('no room');
    return added;
  }

  /** The types of the buildings that get a sign, for the fuel their faction has. */
  function signed(state: MissionState, shown?: ShownBuilding[]): BuildingType[] {
    const byFaction = { blue: [], red: [], green: [] };
    const all: ShownBuilding[] = [];
    collectShownBuildings(state, 'blue', all, byFaction);
    const fuel = {
      blue: fuelBalance(state, byFaction.blue, 1),
      red: fuelBalance(state, byFaction.red, 1),
      green: fuelBalance(state, byFaction.green, 1),
    };
    const types: BuildingType[] = [];
    for (const building of shown ?? all) {
      const screen = fakeCanvas();
      const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
      drawFuelSigns(context, [building], fuel, camera, 1);
      if (screen.shapeInks.includes(INTERFACE_INK.noFuelBolt)) types.push(building.type);
    }
    return types;
  }

  it('draws none with enough fuel', () => {
    const state = fresh();
    for (const type of ['fuelPlant', 'vehicleFactory', 'gunTurret'] as const) add(state, type);
    expect(signed(state)).toEqual([]);
  });

  it('marks what a shortage slows, and neither a turret with half the need nor a fuel plant', () => {
    const state = fresh();
    add(state, 'fuelPlant');
    add(state, 'vehicleFactory', { count: 2 });
    for (const type of ['substrateRefinery', 'waterPump', 'barracks', 'gunTurret'] as const) {
      add(state, type);
    }
    // 100 of 170.
    expect(signed(state).sort()).toEqual([
      'barracks',
      'substrateRefinery',
      'vehicleFactory',
      'vehicleFactory',
      'waterPump',
    ]);
  });

  it('marks a turret, a broadcast tower and a gene clinic below half the need', () => {
    const state = fresh();
    add(state, 'fuelPlant');
    add(state, 'vehicleFactory', { count: 5 });
    add(state, 'gunTurret');
    add(state, 'broadcastTower');
    add(state, 'geneClinic');
    // 100 of 270.
    expect(signed(state)).toContain('gunTurret');
    expect(signed(state)).toContain('broadcastTower');
    expect(signed(state)).toContain('geneClinic');
  });

  it('marks all that needs fuel with none at all, and nothing that needs none', () => {
    const state = fresh();
    const need = [
      'substrateRefinery',
      'waterPump',
      'barracks',
      'vehicleFactory',
      'gunTurret',
      'broadcastTower',
      'geneClinic',
    ] as const;
    for (const type of [...need, 'campCentre', 'wall'] as const) add(state, type);
    expect(signed(state).sort()).toEqual([...need].sort());
  });

  it('marks no building that is still rising', () => {
    const state = fresh();
    add(state, 'barracks', { finished: false });
    add(state, 'vehicleFactory');
    expect(signed(state)).toEqual(['vehicleFactory']);
  });

  it('marks no survey rig, however damaged', () => {
    const state = fresh();
    const [rig] = add(state, 'surveyRig');
    if (rig) rig.health = 1;
    add(state, 'barracks');
    expect(signed(state)).toEqual(['barracks']);
  });

  it('marks an enemy building by the fuel it was last seen with', () => {
    const state = fresh();
    add(state, 'barracks', { faction: 'red' });
    const [barracks] = state.buildings;
    if (!barracks) throw new Error('no barracks');
    // Short of fuel as remembered, though its faction has no need now.
    const remembered = {
      ...barracks,
      fuel: { production: 0, need: 20, efficiency: 0 },
    };
    state.buildings.length = 0;
    expect(signed(state, [remembered])).toEqual(['barracks']);
    expect(signed(state, [{ ...remembered, fuel: { ...remembered.fuel, efficiency: 1 } }])).toEqual(
      [],
    );
  });

  /** How wide the disc on a building of a type is at a zoom, in CSS pixels. */
  function width(type: BuildingType, zoom: number): number {
    const state = fresh();
    add(state, type);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const fuel = { production: 0, need: 20, efficiency: 0 };
    drawFuelSigns(
      context,
      state.buildings,
      { blue: fuel, red: fuel, green: fuel },
      { ...camera, zoom },
      1,
    );
    return Number(screen.shapes[0]?.steps[0]?.split(' ')[3]) * 2;
  }

  it('is 20 CSS pixels across at the closest zoom', () => {
    expect(FUEL_SIGN_SIZE).toBe(20);
    expect(width('gunTurret', MAX_ZOOM)).toBe(20);
    expect(width('vehicleFactory', MAX_ZOOM)).toBe(20);
  });

  it('is never over half the shorter side of its building, as when zoomed far out', () => {
    // The whole of a 48 tile map across a narrow phone, and farther still.
    for (const zoom of [8, 4]) {
      for (const type of ['gunTurret', 'barracks', 'vehicleFactory'] as const) {
        const { size } = VALUES.buildings[type];
        const shorter = Math.min(size.width, size.height) * zoom;
        expect(width(type, zoom), `${type} at ${zoom}`).toBeCloseTo(Math.min(20, shorter / 2));
      }
    }
    expect(fuelSignSize(4, 1)).toBe(2);
    expect(fuelSignSize(8, 3)).toBe(12);
  });

  it('is a yellow bolt on a dark disc in the middle of the building', () => {
    const state = fresh();
    placeBuilding(state, 'barracks', 'blue', 24, 24, { finished: true });
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const fuel = { production: 0, need: 20, efficiency: 0 };
    drawFuelSigns(context, state.buildings, { blue: fuel, red: fuel, green: fuel }, camera, 2);
    expect(screen.shapeInks).toEqual([INTERFACE_INK.busyDisc, INTERFACE_INK.noFuelBolt]);
    const [disc, bolt] = screen.shapes;
    // A 2 x 2 building at (24, 24) has its middle 20 pixels right and down of (80, 60).
    expect(disc?.transform).toEqual([2, 0, 0, 2, 200, 160]);
    expect(bolt?.transform).toEqual(disc?.transform);
    expect(disc?.steps[0]).toMatch(/^arc 0 0 /);
    expect(bolt?.steps.map((step) => step.split(' ')[0])).toEqual([
      'moveTo',
      'lineTo',
      'lineTo',
      'lineTo',
      'lineTo',
      'lineTo',
      'closePath',
    ]);
  });
});
