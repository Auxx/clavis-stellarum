import { orderForTarget } from './order-for-target';

describe('orderForTarget', () => {
  it('has the units attack an enemy unit, with the attack mark (REQ-CTL-002)', () => {
    expect(
      orderForTarget({ kind: 'enemy', id: 9, x: 3.2, y: 4.7 }, 'blue', [{ id: 5 }, { id: 2 }]),
    ).toEqual({
      mark: 'attack',
      commands: [{ type: 'attack', faction: 'blue', unitIds: [5, 2], targetId: 9 }],
    });
  });

  it('moves the units to free ground (REQ-CTL-002)', () => {
    expect(
      orderForTarget({ kind: 'ground', x: 3.2, y: 4.7 }, 'blue', [{ id: 5 }, { id: 2 }]),
    ).toEqual({
      mark: 'move',
      commands: [{ type: 'move', faction: 'blue', unitIds: [5, 2], x: 3.2, y: 4.7 }],
    });
  });
});
