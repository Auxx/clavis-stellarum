import { describe, expect, it } from 'vitest';
import type { BuildingType } from '../values';
import { fuelBalance, turretsActive } from './fuel';

const NONE = { bonuses: [] };

/** A building of the given type, finished or not. */
function building(type: BuildingType, finished = true) {
  return { type, faction: 'blue' as const, finished };
}

describe('fuelBalance', () => {
  it('adds up production from finished fuel plants', () => {
    const balance = fuelBalance(NONE, [building('fuelPlant'), building('fuelPlant')], 1);
    expect(balance.production).toBe(200);
  });

  it('adds up need from finished fuelled buildings', () => {
    // A vehicle factory needs 40 and a water pump 20.
    const balance = fuelBalance(NONE, [building('vehicleFactory'), building('waterPump')], 1);
    expect(balance.need).toBe(60);
  });

  it('counts the need of every fuelled building type, gun turrets included', () => {
    const fuelled = [
      'substrateRefinery',
      'waterPump',
      'barracks',
      'vehicleFactory',
      'gunTurret',
    ] as const;
    const balance = fuelBalance(
      NONE,
      fuelled.map((type) => building(type)),
      1,
    );
    // 30 + 20 + 20 + 40 + 20, as in values.md.
    expect(balance).toEqual({ production: 0, need: 130, efficiency: 0 });
  });

  it('ignores buildings that are not finished, both for production and for need', () => {
    const balance = fuelBalance(
      NONE,
      [building('fuelPlant', false), building('vehicleFactory', false)],
      1,
    );
    expect(balance).toEqual({ production: 0, need: 0, efficiency: 1 });
  });

  it('gives efficiency as production over need', () => {
    // Two vehicle factories need 80 and one water pump needs 20: 100 in all.
    // Half of that is 50 fuel, so the efficiency is 0.5 at a production factor of 0.5.
    const buildings = [
      building('fuelPlant'),
      building('vehicleFactory'),
      building('vehicleFactory'),
      building('waterPump'),
    ];
    expect(fuelBalance(NONE, buildings, 1).efficiency).toBe(1);
    expect(fuelBalance(NONE, buildings, 0.5).efficiency).toBe(0.5);
  });

  it('gives 0.6 when 60 fuel covers a need of 100', () => {
    const buildings = [
      building('fuelPlant'),
      building('vehicleFactory'),
      building('vehicleFactory'),
      building('waterPump'),
    ];
    const balance = fuelBalance(NONE, buildings, 0.6);
    expect(balance.production).toBe(60);
    expect(balance.need).toBe(100);
    expect(balance.efficiency).toBe(0.6);
  });

  it('is at most 1 when production is more than the need', () => {
    const balance = fuelBalance(
      NONE,
      [building('fuelPlant'), building('fuelPlant'), building('waterPump')],
      1,
    );
    expect(balance.production).toBe(200);
    expect(balance.efficiency).toBe(1);
  });

  it('is exactly 1 with no need, even with no production', () => {
    expect(fuelBalance(NONE, [], 1).efficiency).toBe(1);
    expect(fuelBalance(NONE, [building('fuelPlant', false)], 0.5).efficiency).toBe(1);
    expect(fuelBalance(NONE, [building('fuelPlant')], 0).efficiency).toBe(1);
  });

  it('scales production by the production factor, and leaves the need alone', () => {
    const balance = fuelBalance(NONE, [building('fuelPlant'), building('waterPump')], 0.5);
    expect(balance.production).toBe(50);
    expect(balance.need).toBe(20);
  });
});

describe('turretsActive', () => {
  it('is false when less than half the need is covered', () => {
    // 49 fuel covers 49 of a need of 100, which is less than half.
    expect(turretsActive({ production: 49, need: 100, efficiency: 0.49 })).toBe(false);
  });

  it('is true at exactly half the need', () => {
    // A plant at a factor of 0.5 gives 50 fuel, against a need of 100 from two factories and a pump.
    const buildings = [
      building('fuelPlant'),
      building('vehicleFactory'),
      building('vehicleFactory'),
      building('waterPump'),
    ];
    expect(fuelBalance(NONE, buildings, 0.5).need).toBe(100);
    expect(turretsActive(fuelBalance(NONE, buildings, 0.5))).toBe(true);
    expect(turretsActive(fuelBalance(NONE, buildings, 0.49))).toBe(false);
    expect(turretsActive({ production: 50, need: 100, efficiency: 0.5 })).toBe(true);
  });

  it('is true when there is no need', () => {
    expect(turretsActive(fuelBalance(NONE, [], 1))).toBe(true);
    expect(turretsActive(fuelBalance(NONE, [], 0))).toBe(true);
  });
});

describe('both factions', () => {
  it('counts red and blue separately, each from its own buildings', () => {
    const blue = [building('fuelPlant'), building('waterPump')];
    // Red has a plant and five vehicle factories: 200 need against 100 fuel.
    const red = [
      building('fuelPlant'),
      ...Array.from({ length: 5 }, () => building('vehicleFactory')),
    ];
    expect(fuelBalance(NONE, blue, 1)).toEqual({ production: 100, need: 20, efficiency: 1 });
    expect(fuelBalance(NONE, red, 1)).toEqual({ production: 100, need: 200, efficiency: 0.5 });
  });
});
