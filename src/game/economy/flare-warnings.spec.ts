import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { VALUES } from '../values';
import { flareStatus, isFlareOn } from './flares';

const { first, warning, radarWarning, length } = VALUES.flares;
const MAP = ['B.........', '..........', '..........', '..........', '.........R'];

/** A mission with random flares, in which the player has the fuel for a radar. */
function setUp() {
  const state = missionOn(...MAP);
  placeBuilding(state, 'fuelPlant', 'blue', 1, 1, { finished: true });
  return { state, addRadar: () => placeBuilding(state, 'radar', 'blue', 4, 1, { finished: true }) };
}
/** Runs up to so many seconds before the first flare. */
const runUpTo = (state: MissionState, before: number) =>
  runTicks(state, secondsToTicks(first - before) - state.tick);

describe('the warning of a flare that comes by itself (REQ-RAD-004)', () => {
  it('comes 20 seconds ahead without a radar', () => {
    const { state } = setUp();
    runTicks(state, secondsToTicks(first - warning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 20, strength: 'ordinary' });
  });

  it('comes 40 seconds ahead with one, for every flare, and starts none earlier', () => {
    const { state, addRadar } = setUp();
    addRadar();
    runTicks(state, secondsToTicks(first - radarWarning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 40, strength: 'ordinary' });
    runTicks(state, secondsToTicks(radarWarning) - 1);
    expect(isFlareOn(state)).toBe(false);
    runTicks(state, 1);
    expect(isFlareOn(state)).toBe(true);
    runTicks(state, secondsToTicks(length));
    const next = state.flare?.startTick ?? NaN;
    runTicks(state, next - state.tick - secondsToTicks(radarWarning) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 40, strength: 'ordinary' });
  });

  it('comes at once when a radar starts to work in between', () => {
    const { state, addRadar } = setUp();
    runUpTo(state, 30);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    addRadar();
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 30, strength: 'ordinary' });
  });

  it('goes on when the radar is destroyed', () => {
    const { state, addRadar } = setUp();
    const radar: Building = addRadar();
    runUpTo(state, 35);
    radar.health = 0;
    runTicks(state, 1);
    expect(state.buildings).not.toContain(radar);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 35, strength: 'ordinary' });
  });

  it('is not early with a radar of red, or one that is destroyed in that very tick', () => {
    const { state, addRadar } = setUp();
    placeBuilding(state, 'fuelPlant', 'red', 7, 1, { finished: true });
    placeBuilding(state, 'radar', 'red', 7, 3, { finished: true });
    const radar = addRadar();
    runTicks(state, secondsToTicks(first - radarWarning) - 1);
    radar.health = 0;
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    runUpTo(state, warning);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 20, strength: 'ordinary' });
  });
});
