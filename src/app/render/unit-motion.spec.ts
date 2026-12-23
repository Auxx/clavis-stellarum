import { createUnit, type Unit, type UnitStore } from '../../game/units/unit';
import { UnitMotion } from './unit-motion';

/** Moves a unit in one tick. */
function step(unit: Unit, dx: number, dy = 0): void {
  unit.prevX = unit.x;
  unit.prevY = unit.y;
  unit.x += dx;
  unit.y += dy;
}

function setUp() {
  const store: UnitStore = { units: [], nextId: 1 };
  const unit = createUnit(store, 'mainTank', 'blue', 10, 10);
  return { store, unit, motion: new UnitMotion() };
}

describe('UnitMotion', () => {
  it('adds up how far a unit goes, in every direction it faces', () => {
    const { store, unit, motion } = setUp();
    step(unit, 0.1);
    motion.record(store.units);
    unit.hullAngle = Math.PI / 2;
    step(unit, 0, 0.2);
    motion.record(store.units);
    expect(motion.distance(unit.id, 1)).toBeCloseTo(0.3);
  });

  it('counts the whole way of a unit that goes at an angle to its hull', () => {
    const { store, unit, motion } = setUp();
    step(unit, 0.3, 0.4);
    motion.record(store.units);
    expect(motion.distance(unit.id, 1)).toBeCloseTo(0.5);
  });

  it('counts back when a unit goes against the way its hull faces', () => {
    const { store, unit, motion } = setUp();
    step(unit, 0.3);
    motion.record(store.units);
    step(unit, -0.1);
    motion.record(store.units);
    expect(motion.distance(unit.id, 1)).toBeCloseTo(0.2);
    unit.hullAngle = Math.PI;
    step(unit, 0.5);
    motion.record(store.units);
    expect(motion.distance(unit.id, 1)).toBeCloseTo(-0.3);
  });

  it('blends the distance between two ticks, like the position', () => {
    const { store, unit, motion } = setUp();
    step(unit, 0.2);
    motion.record(store.units);
    step(unit, 0.4);
    motion.record(store.units);
    expect(motion.distance(unit.id, 0)).toBeCloseTo(0.2);
    expect(motion.distance(unit.id, 0.5)).toBeCloseTo(0.4);
    expect(motion.distance(unit.id, 1)).toBeCloseTo(0.6);
  });

  it('knows whether a unit moved in the last tick', () => {
    const { store, unit, motion } = setUp();
    step(unit, 0.2);
    motion.record(store.units);
    expect(motion.moved(unit.id)).toBe(true);
    step(unit, 0);
    motion.record(store.units);
    expect(motion.moved(unit.id)).toBe(false);
    // It stays where it was, at any point between the ticks.
    expect(motion.distance(unit.id, 0)).toBeCloseTo(0.2);
    expect(motion.distance(unit.id, 0.7)).toBeCloseTo(0.2);
  });

  it('says that a unit it has not seen has gone nowhere', () => {
    const { motion } = setUp();
    expect(motion.distance(99, 0.5)).toBe(0);
    expect(motion.moved(99)).toBe(false);
  });

  it('keeps units apart, and forgets those that are gone', () => {
    const { store, unit, motion } = setUp();
    const other = createUnit(store, 'harvester', 'red', 5, 5);
    step(unit, 0.2);
    step(other, 0.3);
    motion.record(store.units);
    store.units = [other];
    // A new unit in the same tick must not hide that one is gone.
    const third = createUnit(store, 'harvester', 'red', 7, 7);
    step(other, 0.3);
    motion.record(store.units);
    expect(motion.distance(unit.id, 1)).toBe(0);
    expect(motion.moved(unit.id)).toBe(false);
    expect(motion.distance(other.id, 1)).toBeCloseTo(0.6);
    expect(motion.distance(third.id, 1)).toBe(0);
  });
});
