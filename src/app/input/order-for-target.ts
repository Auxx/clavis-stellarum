import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import type { TargetMarkKind } from '../render/target-marks';

/** What the player points at when giving an order. Positions are in tiles. */
export type OrderTarget =
  | { kind: 'ground'; x: number; y: number }
  /** An enemy unit or building that the player can see, and where it is drawn, in tiles. */
  | { kind: 'enemy'; id: number; x: number; y: number };

/** What the rules need to know about a unit that gets the order. */
export interface OrderedUnit {
  id: number;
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

/** The table of REQ-CTL-002: the order that fits each kind of target. */
const ORDERS: {
  [Kind in OrderTarget['kind']]: OrderRule<Extract<OrderTarget, { kind: Kind }>>;
} = {
  ground: ({ x, y }, faction, units) => ({
    mark: 'move',
    commands: [{ type: 'move', faction, unitIds: units.map(({ id }) => id), x, y }],
  }),
  enemy: ({ id: targetId }, faction, units) => ({
    mark: 'attack',
    commands: [{ type: 'attack', faction, unitIds: units.map(({ id }) => id), targetId }],
  }),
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
