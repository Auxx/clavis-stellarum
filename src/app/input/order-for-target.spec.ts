import { type OrderedUnit, orderForTarget } from './order-for-target';

const squad = (id: number): OrderedUnit => ({ id, type: 'rifleInfantry' });
const harvester = (id: number): OrderedUnit => ({ id, type: 'harvester' });

describe('orderForTarget', () => {
  it('has the units attack an enemy unit, with the attack mark (REQ-CTL-002)', () => {
    expect(
      orderForTarget({ kind: 'enemy', id: 9, x: 3.2, y: 4.7, isSpared: false }, 'blue', [
        squad(5),
        squad(2),
      ]),
    ).toEqual({
      mark: 'attack',
      commands: [{ type: 'attack', faction: 'blue', unitIds: [5, 2], targetId: 9 }],
    });
  });

  it('has the units attack an enemy building too, aimed at its middle (REQ-CTL-002)', () => {
    expect(
      orderForTarget(
        { kind: 'enemyBuilding', id: 12, x: 26.5, y: 28.5, isHijackable: true, isSpared: false },
        'blue',
        [squad(5)],
      ),
    ).toEqual({
      mark: 'attack',
      commands: [{ type: 'attack', faction: 'blue', unitIds: [5], targetId: 12 }],
    });
  });

  it('moves the units to free ground (REQ-CTL-002)', () => {
    expect(
      orderForTarget({ kind: 'ground', x: 3.2, y: 4.7 }, 'blue', [squad(5), harvester(2)]),
    ).toEqual({
      mark: 'move',
      commands: [{ type: 'move', faction: 'blue', unitIds: [5, 2], x: 3.2, y: 4.7 }],
    });
  });

  it('has harvesters gather at a substrate field, and moves other units there (REQ-CTL-002)', () => {
    const field = { kind: 'field', x: 3.2, y: 4.7 } as const;
    const gather = { type: 'gather', faction: 'blue', x: 3.2, y: 4.7 };
    const move = { type: 'move', faction: 'blue', x: 3.2, y: 4.7 };
    expect(orderForTarget(field, 'blue', [harvester(5), squad(2), harvester(7)])).toEqual({
      mark: 'move',
      commands: [
        { ...gather, unitIds: [5, 7] },
        { ...move, unitIds: [2] },
      ],
    });
    expect(orderForTarget(field, 'blue', [harvester(5)]).commands).toEqual([
      { ...gather, unitIds: [5] },
    ]);
    expect(orderForTarget(field, 'blue', [squad(2)]).commands).toEqual([{ ...move, unitIds: [2] }]);
  });

  it("has harvesters unload at the player's refinery, and moves other units there (REQ-CTL-002)", () => {
    const refinery = { kind: 'refinery', id: 9, x: 6.5, y: 4 } as const;
    expect(orderForTarget(refinery, 'blue', [squad(2), harvester(5)])).toEqual({
      mark: 'move',
      commands: [
        { type: 'unload', faction: 'blue', unitIds: [5], buildingId: 9 },
        { type: 'move', faction: 'blue', unitIds: [2], x: 6.5, y: 4 },
      ],
    });
  });
});

describe('orderForTarget at something damaged (REQ-CTL-002)', () => {
  const bot = (id: number): OrderedUnit => ({ id, type: 'repairBot' });
  const damaged = { kind: 'damaged', id: 9, x: 6.5, y: 4, isRefinery: false } as const;
  const repair = { type: 'repair', faction: 'blue', targetId: 9 };
  const move = { type: 'move', faction: 'blue', x: 6.5, y: 4 };
  const unload = { type: 'unload', faction: 'blue', buildingId: 9 };

  it('has repair bots repair it, and moves the other units there', () => {
    expect(orderForTarget(damaged, 'blue', [bot(5), squad(2), harvester(3), bot(7)])).toEqual({
      mark: 'move',
      commands: [
        { ...repair, unitIds: [5, 7] },
        { ...move, unitIds: [2, 3] },
      ],
    });
    expect(orderForTarget(damaged, 'blue', [bot(5)]).commands).toEqual([
      { ...repair, unitIds: [5] },
    ]);
  });

  it('has harvesters unload at a damaged refinery while repair bots repair it', () => {
    const refinery = { ...damaged, isRefinery: true };
    expect(orderForTarget(refinery, 'blue', [harvester(3), bot(5), squad(2)])).toEqual({
      mark: 'move',
      commands: [
        { ...repair, unitIds: [5] },
        { ...unload, unitIds: [3] },
        { ...move, unitIds: [2] },
      ],
    });
  });
});

describe('orderForTarget at a unit that gave up (AC-WAR-011.6)', () => {
  it('sends the attack for the notice, without a mark', () => {
    const target = { kind: 'enemy', id: 9, x: 3.2, y: 4.7, isSpared: true } as const;
    expect(orderForTarget(target, 'blue', [squad(5), squad(2)])).toEqual({
      mark: null,
      commands: [{ type: 'attack', faction: 'blue', unitIds: [5, 2], targetId: 9 }],
    });
  });
});

describe('orderForTarget at an enemy building with repair bots (AC-UNT-010.1)', () => {
  const bot = (id: number): OrderedUnit => ({ id, type: 'repairBot' });
  const building = {
    kind: 'enemyBuilding',
    id: 9,
    x: 6.5,
    y: 4,
    isHijackable: true,
    isSpared: false,
  } as const;

  it('has them hijack it when no other units are selected, with a mark of its own', () => {
    expect(orderForTarget(building, 'blue', [bot(5), bot(7)])).toEqual({
      mark: 'hijack',
      commands: [{ type: 'hijack', faction: 'blue', unitIds: [5, 7], targetId: 9 }],
    });
  });

  it.each([true, false])(
    'has other units attack it, and the bots only come along',
    (isHijackable) => {
      expect(orderForTarget({ ...building, isHijackable }, 'blue', [bot(5), squad(2)])).toEqual({
        mark: 'attack',
        commands: [
          { type: 'attack', faction: 'blue', unitIds: [2], targetId: 9 },
          { type: 'move', faction: 'blue', unitIds: [5], x: 6.5, y: 4 },
        ],
      });
    },
  );

  it("sends them there when it can't be hijacked", () => {
    expect(orderForTarget({ ...building, isHijackable: false }, 'blue', [bot(5)])).toEqual({
      mark: 'move',
      commands: [{ type: 'move', faction: 'blue', unitIds: [5], x: 6.5, y: 4 }],
    });
  });

  describe('that the mission has the player spare (AC-ENC-004.4)', () => {
    const spared = { ...building, isSpared: true };

    it('has a mixed group stay, and sends the attack for the notice', () => {
      expect(orderForTarget(spared, 'blue', [bot(5), squad(2)])).toEqual({
        mark: null,
        commands: [{ type: 'attack', faction: 'blue', unitIds: [2], targetId: 9 }],
      });
    });

    it('still has repair bots hijack it on their own', () => {
      expect(orderForTarget(spared, 'blue', [bot(5)])).toEqual({
        mark: 'hijack',
        commands: [{ type: 'hijack', faction: 'blue', unitIds: [5], targetId: 9 }],
      });
    });
  });
});
