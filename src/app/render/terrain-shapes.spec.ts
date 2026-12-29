import { addPolygon } from './terrain-shapes';

describe('adding a polygon', () => {
  it('ends at its first corner without closePath, which is slow in a long path', () => {
    const steps: [name: string, ...numbers: number[]][] = [];
    const path = {
      moveTo: (x: number, y: number) => steps.push(['moveTo', x, y]),
      lineTo: (x: number, y: number) => steps.push(['lineTo', x, y]),
      closePath: () => steps.push(['closePath']),
    };
    addPolygon(path as unknown as Path2D, 10, 20, 2, [-1, 0, 0, -1, 1, 0]);
    expect(steps).toEqual([
      ['moveTo', 8, 20],
      ['lineTo', 10, 18],
      ['lineTo', 12, 20],
      ['lineTo', 8, 20],
    ]);
  });
});
