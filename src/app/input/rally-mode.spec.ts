import { type Building, placeBuilding } from '../../game/buildings/building';
import { defaultRally } from '../../game/buildings/exit';
import type { Command } from '../../game/commands';
import { missionOn } from '../../game/testing/units';
import { type Point, worldToScreen } from '../render/camera';
import type { FrameInput } from '../render/renderer';
import { Recoil } from '../render/recoil';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import { RallyMode, selectedProduction } from './rally-mode';

describe('RallyMode', () => {
  let frame: FrameInput;
  let sent: Command[];
  let mode: RallyMode;
  let barracks: Building;
  let plant: Building;
  let selected: Set<number>;

  beforeEach(() => {
    const row = '.'.repeat(39);
    const state = missionOn(`B${row}`, ...Array<string>(22).fill(`.${row}`), `${row}R`);
    barracks = placeBuilding(state, 'barracks', 'blue', 10, 8, { finished: true });
    plant = placeBuilding(state, 'fuelPlant', 'blue', 14, 8, { finished: true });
    // Shows x from 6 to 26 and y from 4.5 to 19.5.
    const camera = { centre: { x: 16, y: 12 }, zoom: 20, viewport: { width: 400, height: 300 } };
    frame = {
      camera,
      state,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set(),
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
    selected = new Set([barracks.id]);
    sent = [];
    mode = new RallyMode(
      () => frame,
      (command) => sent.push(command),
      () => selected,
      'blue',
    );
  });

  const at = (place: Point) => worldToScreen(frame.camera, place);
  const tap = (place: Point, pointerType = 'touch') =>
    mode.handle({ type: 'tap', ...at(place), pointerType });
  const setRally = (x: number, y: number, id = barracks.id): Command => ({
    type: 'setRally',
    faction: 'blue',
    buildingId: id,
    x,
    y,
  });

  it('waits for a place after it starts, and then sends it and ends (AC-BLD-003.5)', () => {
    expect(mode.start()).toBe(true);
    expect(mode.active).toBe(true);
    expect(tap({ x: 20, y: 14 })).toBe(true);
    expect(sent).toEqual([setRally(20, 14)]);
    expect(mode.active).toBe(false);
  });

  it('takes a click with the mouse in the same way', () => {
    mode.start();
    tap({ x: 8, y: 15 }, 'mouse');
    expect(sent).toEqual([setRally(8, 15)]);
  });

  it('does not take a tap when it has not started', () => {
    expect(tap({ x: 20, y: 14 })).toBe(false);
    expect(sent).toEqual([]);
  });

  it('does not start for a building that cannot make units, or for units', () => {
    selected = new Set([plant.id]);
    expect(mode.start()).toBe(false);
    selected = new Set([barracks.id, plant.id]);
    expect(mode.start()).toBe(false);
    selected = new Set();
    expect(mode.start()).toBe(false);
    expect(mode.active).toBe(false);
  });

  it('keeps waiting when the tap is off the map', () => {
    mode.start();
    // Zoomed far out, the map doesn't fill the screen.
    frame.camera = { ...frame.camera, centre: { x: 0, y: 0 } };
    tap({ x: -3, y: 2 });
    expect(sent).toEqual([]);
    expect(mode.active).toBe(true);
  });

  it('can be cancelled, and ends when the building is not selected any more', () => {
    mode.start();
    mode.cancel();
    expect(mode.active).toBe(false);
    mode.start();
    selected = new Set();
    mode.update();
    expect(mode.active).toBe(false);
    expect(tap({ x: 20, y: 14 })).toBe(false);
  });

  it('treats the second click of a double click, if the first was off the map, as one', () => {
    mode.start();
    mode.handle({ type: 'doubleTap', ...at({ x: 20, y: 14 }), pointerType: 'mouse' });
    expect(sent).toEqual([setRally(20, 14)]);
  });

  it('sets the point by a right click without starting, with only the building selected (AC-BLD-003.5)', () => {
    expect(mode.handle({ type: 'order', ...at({ x: 22, y: 16 }) })).toBe(true);
    expect(sent).toEqual([setRally(22, 16)]);
    expect(mode.active).toBe(false);
  });

  it('stops waiting after a right click, so that the next tap does not move the point', () => {
    mode.start();
    mode.handle({ type: 'order', ...at({ x: 22, y: 16 }) });
    expect(mode.active).toBe(false);
    expect(tap({ x: 20, y: 14 })).toBe(false);
    expect(sent).toEqual([setRally(22, 16)]);
  });

  it('leaves a right click alone when something else is selected', () => {
    selected = new Set([plant.id]);
    expect(mode.handle({ type: 'order', ...at({ x: 22, y: 16 }) })).toBe(false);
    selected = new Set();
    expect(mode.handle({ type: 'order', ...at({ x: 22, y: 16 }) })).toBe(false);
    expect(sent).toEqual([]);
  });

  it('leaves other gestures alone', () => {
    mode.start();
    expect(mode.handle({ type: 'boxCancel' })).toBe(false);
    expect(mode.active).toBe(true);
  });

  it('shows the point of the selected building, or the default one', () => {
    expect(mode.point()).toEqual(defaultRally(barracks));
    barracks.production = { queue: [], progress: 0, rally: { x: 3, y: 4 } };
    expect(mode.point()).toEqual({ x: 3, y: 4 });
    selected = new Set([plant.id]);
    expect(mode.point()).toBeUndefined();
  });
});

describe('selectedProduction', () => {
  it('is the building of the faction that makes units, if it is the only one selected', () => {
    const row = '.'.repeat(19);
    const state = missionOn(`B${row}`, ...Array<string>(18).fill(`.${row}`), `${row}R`);
    const barracks = placeBuilding(state, 'barracks', 'blue', 2, 2, { finished: true });
    const unfinished = placeBuilding(state, 'vehicleFactory', 'blue', 8, 2, { finished: false });
    const red = placeBuilding(state, 'barracks', 'red', 8, 8, { finished: true });
    expect(selectedProduction(state, 'blue', new Set([barracks.id]))).toBe(barracks);
    expect(selectedProduction(state, 'blue', new Set([unfinished.id]))).toBeUndefined();
    expect(selectedProduction(state, 'blue', new Set([red.id]))).toBeUndefined();
    expect(selectedProduction(state, 'blue', new Set([barracks.id, red.id]))).toBeUndefined();
    expect(selectedProduction(state, 'blue', new Set())).toBeUndefined();
    barracks.health = 0;
    expect(selectedProduction(state, 'blue', new Set([barracks.id]))).toBeUndefined();
  });
});
