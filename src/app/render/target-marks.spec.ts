import { TargetMarks } from './target-marks';

describe('TargetMarks', () => {
  it('shows a mark for half a second (AC-CTL-002.3)', () => {
    const marks = new TargetMarks();
    marks.add('move', 3, 4);
    expect(marks.current).toEqual([{ kind: 'move', x: 3, y: 4, ageMs: 0 }]);
    marks.update(16);
    marks.update(499);
    expect(marks.current).toMatchObject([{ ageMs: 499 }]);
    marks.update(1);
    expect(marks.current).toEqual([]);
  });

  it('shows a new mark in the next frame, even after a slow one (AC-CTL-002.4)', () => {
    const marks = new TargetMarks();
    marks.add('move', 3, 4);
    marks.update(2000);
    expect(marks.current).toMatchObject([{ ageMs: 0 }]);
  });

  it('ages each mark on its own, in one list that can be kept', () => {
    const marks = new TargetMarks();
    const { current } = marks;
    marks.add('move', 1, 1);
    marks.update(16);
    marks.update(300);
    marks.add('attack', 2, 2);
    marks.update(100);
    expect(current).toMatchObject([
      { kind: 'move', ageMs: 400 },
      { kind: 'attack', ageMs: 0 },
    ]);
    marks.update(100);
    expect(current).toMatchObject([{ kind: 'attack', ageMs: 100 }]);
  });
});
