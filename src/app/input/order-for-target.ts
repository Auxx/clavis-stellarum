import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import type { UnitType } from '../../game/values';
import type { TargetMarkKind } from '../render/target-marks';

/** What the player points at when giving an order. Positions are in tiles. */
export type OrderTarget =
  | { kind: 'ground'; x: number; y: number }
  /**
   * An enemy unit that the player can see, or an enemy building that they see or remember,
   * and where it is drawn, in tiles.
   */
  | { kind: 'enemy'; id: number; x: number; y: number }
  /** A known tile that has substrate left. */
  | { kind: 'field'; x: number; y: number }
  /** A finished refinery of the player, and its middle. */
  | { kind: 'refinery'; id: number; x: number; y: number };

/** What the rules need to know about a unit that gets the order. */
export interface OrderedUnit {
  id: number;
  type: UnitType;
}

/** What to send for an order, and the mark that shows its target. */
export interface TargetOrder {
  mark: TargetMarkKind;
  /** More than one if the units don't all do the same. */
  commands: Command[];
}

type OrderRule<Target extends OrderTarget> = (
  target: Target,
  faction: Faction,
  units: readonly OrderedUnit[],
) => TargetOrder;

const moveThere: OrderRule<OrderTarget> = ({ x, y }, faction, units) => ({
  mark: 'move',
  commands: [{ type: 'move', faction, unitIds: units.map(({ id }) => id), x, y }],
});

/** Gives the harvesters an order of their own, and moves the others to the target. */
function harvestersDo<Target extends OrderTarget>(
  order: (target: Target, faction: Faction, unitIds: number[]) => Command,
): OrderRule<Target> {
  return (target, faction, units) => {
    const harvesters = units.filter(({ type }) => type === 'harvester').map(({ id }) => id);
    const others = units.filter(({ type }) => type !== 'harvester');
    return {
      mark: 'move',
      commands: [
        ...(harvesters.length > 0 ? [order(target, faction, harvesters)] : []),
        ...(others.length > 0 ? moveThere(target, faction, others).commands : []),
      ],
    };
  };
}

/** The table of REQ-CTL-002: the order that fits each kind of target. */
const ORDERS: {
  [Kind in OrderTarget['kind']]: OrderRule<Extract<OrderTarget, { kind: Kind }>>;
} = {
  ground: moveThere,
  enemy: ({ id: targetId }, faction, units) => ({
    mark: 'attack',
    commands: [{ type: 'attack', faction, unitIds: units.map(({ id }) => id), targetId }],
  }),
  field: harvestersDo(({ x, y }, faction, unitIds) => ({ type: 'gather', faction, unitIds, x, y })),
  refinery: harvestersDo(({ id: buildingId }, faction, unitIds) => ({
    type: 'unload',
    faction,
    unitIds,
    buildingId,
  })),
};

/** The order that a tap or right click on a target gives to the player's units. */
export function orderForTarget(
  target: OrderTarget,
  faction: Faction,
  units: readonly OrderedUnit[],
): TargetOrder {
  // The table's type says that each rule takes its own kind, which TypeScript can't
  // follow through the lookup.
  const rule = ORDERS[target.kind] as OrderRule<OrderTarget>;
  return rule(target, faction, units);
}
