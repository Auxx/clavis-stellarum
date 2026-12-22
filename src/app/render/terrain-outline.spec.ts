import { traceOutlines } from './terrain-outline';

function trace(...rows: string[]) {
  const range = { minX: 0, minY: 0, maxX: (rows[0]?.length ?? 0) - 1, maxY: rows.length - 1 };
  return traceOutlines((x, y) => rows[y]?.[x] === '#', range).map((loop) =>
    loop.map(({ x, y }) => `${x},${y}`).join(' '),
  );
}

describe('traceOutlines', () => {
  it('goes round a tile clockwise, through every grid corner', () => {
    expect(trace('...', '.#.', '...')).toEqual(['1,1 2,1 2,2 1,2']);
    expect(trace('##')).toEqual(['0,0 1,0 2,0 2,1 1,1 0,1']);
  });

  it('gives a hole its own outline, the other way round', () => {
    const loops = trace('###', '#.#', '###');
    expect(loops).toHaveLength(2);
    expect(loops[1]).toBe('1,1 1,2 2,2 2,1');
  });

  it('keeps tiles that only touch at a corner apart', () => {
    expect(trace('#.', '.#')).toEqual(['0,0 1,0 1,1 0,1', '1,1 2,1 2,2 1,2']);
    expect(trace('.#', '#.')).toHaveLength(2);
  });

  it('finds nothing where there are no tiles', () => {
    expect(trace('..', '..')).toEqual([]);
  });
});
