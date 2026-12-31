import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import { type Play, playShockTreatment } from '../testing/shock-treatment-player';
import { type BuildingType, VALUES } from '../values';

const { shockTreatment, greatFlares, buildings: COSTS } = VALUES;
const { firstFlare, flareInterval } = shockTreatment;
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));

// Apart from the other tests of the mission, so that both run at the same time.
describe('Shock treatment, played to its end (AC-WAR-012.6, AC-WAR-012.7)', () => {
  /** Enough with the turrets off, and not enough with them on. */
  const TANKS = 12;
  /** They come to the first turrets just when those stop. */
  const AT_ONCE = -5;
  /** Half-way between the end of the first great flare and the start of the second. */
  const BETWEEN = (greatFlares.length + flareInterval) / 2;
  const minutes = secondsToTicks(60);

  function play(options: Pick<Play, 'attackAt'> & Partial<Play>) {
    const seen = new Set<string>();
    const state = playShockTreatment({ tanks: TANKS, ticks: 20 * minutes, ...options }, (one) => {
      for (const event of one.events) if (event.type === 'happened') seen.add(event.name);
    });
    return { state, seen, length: (state.result?.ticks ?? 0) / minutes };
  }

  // The script wastes no time, so its times lie round the 12 to 15 minutes of a player (D-60.29).
  it.each([
    ['first', AT_ONCE, 10, 12],
    ['second', flareInterval + AT_ONCE, 14.5, 16],
  ])(
    'is won with the %s great flare, without research, boosts or hub buildings',
    (_, attackAt, from, to) => {
      const { state, seen, length } = play({ attackAt });
      expect(state.result?.outcome).toBe('won');
      expect(length).toBeGreaterThan(from);
      expect(length).toBeLessThan(to);
      const told = ['waitingPlaceReached', 'firstRaidSetOut', 'firstFlareRaidSetOut', 'citySeen'];
      for (const name of [...told, 'chimeraSeen', 'headOfficeWeak']) {
        expect(seen, name).toContain(name);
      }
      expect(seen).not.toContain('suppliesAdvanced');
      // The camp was held by the mechs alone.
      expect(seen).not.toContain('campCentreLost');
    },
    20_000,
  );

  it('fails with the same force and the same orders between the two (AC-WAR-012.6)', () => {
    const { state } = play({
      attackAt: BETWEEN,
      ticks: secondsToTicks(firstFlare + flareInterval),
    });
    expect(state.result).toBeUndefined();
    const tanks = state.units.filter(
      ({ faction, type }) => faction === 'blue' && type === 'mainTank',
    );
    expect(tanks).toEqual([]);
    const [office] = buildings(state, 'green', 'headOffice');
    expect(office?.health).toBe(COSTS.headOffice.health);
  }, 20_000);

  it('costs the camp some of its buildings when nobody defends it', () => {
    const until = (seconds: number) =>
      buildings(
        play({ attackAt: flareInterval, mechs: 0, ticks: secondsToTicks(seconds) }).state,
        'blue',
      ).length;
    // Before the raid gets there, and after it.
    expect(until(firstFlare + greatFlares.length)).toBeLessThan(until(firstFlare - 30));
  }, 20_000);
});
