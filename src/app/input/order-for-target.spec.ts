import { orderForTarget } from './order-for-target';

describe('orderForTarget', () => {
  it('moves the units to free ground (REQ-CTL-002)', () => {
    expect(
      orderForTarget({ kind: 'ground', x: 3.2, y: 4.7 }, 'blue', [{ id: 5 }, { id: 2 }]),
    ).toEqual({
      mark: 'move',
      commands: [{ type: 'move', faction: 'blue', unitIds: [5, 2], x: 3.2, y: 4.7 }],
    });
  });
});
