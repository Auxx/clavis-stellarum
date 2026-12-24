import { CITY_INK, CityBrush, hazy, ringOf } from './city-brush';
import { recordingContext } from './testing/recording-context';

describe('CityBrush', () => {
  it('draws a round wall as far round as the viewer can see it, on both sides', () => {
    for (const x of [-80, 0, 80]) {
      const { context, steps } = recordingContext();
      new CityBrush(context).drum(x, 120, 20, 0, 10, 'steel');
      // The roof is drawn last and has 40 corners. The rest is wall.
      const corners = steps.filter(({ name }) => name === 'moveTo' || name === 'lineTo');
      const wall = corners.slice(0, -40).map(({ values }) => Number(values[0]));
      const foot = ringOf(x, 0, 120, 20).map((point) => point.x);
      expect(Math.min(...wall), `left at ${x}`).toBeLessThanOrEqual(Math.min(...foot) + 1);
      expect(Math.max(...wall), `right at ${x}`).toBeGreaterThanOrEqual(Math.max(...foot) - 1);
      // Half of the 40 pieces face away.
      expect(wall.length / 4).toBeLessThan(22);
    }
  });
});

describe('hazy', () => {
  it('brings colours closer to that of the haze the further away they are (AC-HUB-001.1)', () => {
    const red = (colour: string) => parseInt(colour.slice(1, 3), 16);
    const distances = [160, 200, 250, 300, 370];
    const reds = distances.map((z) => red(hazy('#22344f', z)));
    expect(reds).toEqual([...reds].sort((a, b) => a - b));
    expect(new Set(reds).size).toBe(distances.length);
    expect(red(CITY_INK.haze) - (reds.at(-1) ?? 0)).toBeLessThan(60);
  });
});
