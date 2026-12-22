import { blend, blendAngle } from './interpolate';

const deg = (degrees: number) => (degrees * Math.PI) / 180;

describe('blend', () => {
  it('goes from the old value to the new one by alpha', () => {
    expect(blend(10, 20, 0)).toBe(10);
    expect(blend(10, 20, 0.25)).toBe(12.5);
    expect(blend(20, 10, 0.5)).toBe(15);
  });
});

describe('blendAngle', () => {
  it('goes from the old angle to the new one by alpha', () => {
    expect(blendAngle(deg(10), deg(50), 0)).toBeCloseTo(deg(10));
    expect(blendAngle(deg(10), deg(50), 0.5)).toBeCloseTo(deg(30));
  });

  it('takes the shorter way round, past 0 (350° to 10°)', () => {
    expect(Math.cos(blendAngle(deg(350), deg(10), 0.5))).toBeCloseTo(1);
    expect(Math.sin(blendAngle(deg(350), deg(10), 0.5))).toBeCloseTo(0);
    expect(Math.sin(blendAngle(deg(350), deg(10), 0.25))).toBeCloseTo(Math.sin(deg(-5)));
    expect(Math.sin(blendAngle(deg(10), deg(350), 0.25))).toBeCloseTo(Math.sin(deg(5)));
  });

  it('takes the shorter way when the angles are negative', () => {
    const angle = blendAngle(deg(-170), deg(170), 0.5);
    expect(Math.cos(angle)).toBeCloseTo(-1);
    expect(Math.sin(angle)).toBeCloseTo(0);
  });
});
