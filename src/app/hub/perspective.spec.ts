import {
  CITY_HEIGHT,
  CITY_MAX_WIDTH,
  CITY_MIN_WIDTH,
  farToNear,
  fitCity,
  project,
} from './perspective';

describe('project', () => {
  it('draws nearer things larger', () => {
    const near = project(0, 0, 100);
    const far = project(0, 0, 300);
    expect(near.scale).toBeGreaterThan(2 * far.scale);
  });

  it('puts a known point where it should be', () => {
    // Straight ahead at the height of the eye, the picture only depends on the tilt.
    const { x, y } = project(0, 74, 200);
    expect(x).toBe(0);
    expect(y).toBeCloseTo(520 - 950 * Math.tan(0.42), 6);
    // The foot of the Dispatch tower's left corner.
    const foot = project(16, 0, 134);
    expect(foot.x).toBeCloseTo(99.66, 1);
    expect(foot.y).toBeCloseTo(600.52, 1);
  });

  it('puts what is higher, or further along the ground, higher in the picture', () => {
    expect(project(0, 20, 150).y).toBeLessThan(project(0, 0, 150).y);
    expect(project(0, 0, 200).y).toBeLessThan(project(0, 0, 150).y);
  });

  it('keeps left and right alike', () => {
    expect(project(-40, 5, 120).x).toBeCloseTo(-project(40, 5, 120).x, 9);
  });
});

describe('farToNear', () => {
  const box = (name: string, x: number, z: number, w = 20) => ({ name, x, z, w });
  const order = (...boxes: ReturnType<typeof box>[]) =>
    boxes.sort(farToNear).map(({ name }) => name);

  it('sorts boxes from far to near', () => {
    expect(order(box('near', 0, 100), box('far', 0, 300), box('middle', 0, 200))).toEqual([
      'far',
      'middle',
      'near',
    ]);
  });

  it('sorts a row from its ends to its middle, on both sides', () => {
    // -30 to -10 is nearer to the middle than 15 to 35, though it starts further from it.
    expect(
      order(
        box('left', -30, 100),
        box('right', 15, 100),
        box('ahead', -5, 100),
        box('end', -90, 100),
      ),
    ).toEqual(['end', 'right', 'left', 'ahead']);
  });
});

describe('fitCity', () => {
  /** The part of the picture that is seen, in its own units. */
  const seen = (width: number, height: number) => {
    const { scale, x, y } = fitCity(width, height);
    return {
      left: -x / scale,
      right: (width - x) / scale,
      top: -y / scale,
      bottom: (height - y) / scale,
    };
  };

  it('shows the whole height, with the middle in the middle', () => {
    for (const [width, height] of [
      [1920, 1080],
      [3440, 1440],
      [5120, 1440],
      [1053, 640],
    ] as const) {
      const { left, right, top, bottom } = seen(width, height);
      expect(top).toBeCloseTo(0);
      expect(bottom).toBeCloseTo(CITY_HEIGHT);
      expect(left).toBeCloseTo(-right);
      expect(right - left).toBeGreaterThanOrEqual(CITY_MIN_WIDTH);
    }
  });

  it('never shows what is beyond the edges of the picture', () => {
    for (const [width, height] of [
      [3000, 400],
      [5120, 1000],
      [2560, 300],
    ] as const) {
      const { left, right, top, bottom } = seen(width, height);
      expect(right - left).toBeLessThanOrEqual(CITY_MAX_WIDTH + 1e-6);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(CITY_HEIGHT);
    }
  });
});
