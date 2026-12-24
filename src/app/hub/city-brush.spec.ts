import { CityBrush, ringOf } from './city-brush';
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
