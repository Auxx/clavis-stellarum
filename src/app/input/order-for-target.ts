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
  | { kind: 'refinery'; id: number; x: number; y: number }
  /**
   * A damaged vehicle or finished building of the player that a selected repair bot can
   * repair, and where it is drawn or its middle. Harvesters unload too at a damaged refinery.
   */
  | { kind: 'damaged'; id: number; x: number; y: number; isRefinery: boolean };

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

type TargetOf<Kind extends OrderTarget['kind']> = Extract<OrderTarget, { kind: Kind }>;

/** An order of its own for the units of one type. */
interface OwnOrder<Target> {
  type: UnitType;
  order: (target: Target, faction: Faction, unitIds: number[]) => Command;
}

/** Gives the units of some types orders of their own, and moves the others to the target. */
function someDo<Target extends OrderTarget>(
  ownOrders: (target: Target) => readonly OwnOrder<Target>[],
): OrderRule<Target> {
  return (target, faction, units) => {
    let others = units;
    const commands: Command[] = [];
    for (const { type, order } of ownOrders(target)) {
      const ids = others.filter((unit) => unit.type === type).map(({ id }) => id);
      others = others.filter((unit) => unit.type !== type);
      if (ids.length > 0) commands.push(order(target, faction, ids));
    }
    if (others.length > 0) commands.push(...moveThere(target, faction, others).commands);
    return { mark: 'move', commands };
  };
}

const gather: OwnOrder<TargetOf<'field'>> = {
  type: 'harvester',
  order: ({ x, y }, faction, unitIds) => ({ type: 'gather', faction, unitIds, x, y }),
};

const unload: OwnOrder<{ id: number }> = {
  type: 'harvester',
  order: ({ id: buildingId }, faction, unitIds) => ({
    type: 'unload',
    faction,
    unitIds,
    buildingId,
  }),
};

const repair: OwnOrder<{ id: number }> = {
  type: 'repairBot',
  order: ({ id: targetId }, faction, unitIds) => ({ type: 'repair', faction, unitIds, targetId }),
};

/** The table of REQ-CTL-002: the order that fits each kind of target. */
const ORDERS: {
  [Kind in OrderTarget['kind']]: OrderRule<TargetOf<Kind>>;
} = {
  ground: moveThere,
  enemy: ({ id: targetId }, faction, units) => ({
    mark: 'attack',
    commands: [{ type: 'attack', faction, unitIds: units.map(({ id }) => id), targetId }],
  }),
  field: someDo<TargetOf<'field'>>(() => [gather]),
  refinery: someDo<TargetOf<'refinery'>>(() => [unload]),
  damaged: someDo<TargetOf<'damaged'>>(({ isRefinery }) =>
    isRefinery ? [repair, unload] : [repair],
  ),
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
