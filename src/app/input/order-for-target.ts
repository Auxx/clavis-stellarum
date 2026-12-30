import type { Command } from '../../game/commands';
import type { Faction } from '../../game/faction';
import type { UnitType } from '../../game/values';
import type { TargetMarkKind } from '../render/target-marks';

/** What the player points at when giving an order. Positions are in tiles. */
export type OrderTarget =
  | { kind: 'ground'; x: number; y: number }
  /**
   * An enemy unit that the player can see, and where it is drawn. `isSpared` if an order to attack it is
   * refused, because its side has given up.
   */
  | { kind: 'enemy'; id: number; x: number; y: number; isSpared: boolean }
  /**
   * An enemy building that the player sees or remembers, its middle, and whether repair bots can
   * hijack it as far as the player knows. `isSpared` if the mission refuses to attack it, or if its side has
   * given up.
   */
  | {
      kind: 'enemyBuilding';
      id: number;
      x: number;
      y: number;
      isHijackable: boolean;
      isSpared: boolean;
    }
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

/** What to send for an order, and the mark that shows its target, or null for one that is refused. */
export interface TargetOrder {
  mark: TargetMarkKind | null;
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

const attack: OrderRule<{ id: number } & OrderTarget> = ({ id: targetId }, faction, units) => ({
  mark: 'attack',
  commands: [{ type: 'attack', faction, unitIds: units.map(({ id }) => id), targetId }],
});

/** Sent also where it is refused, without a mark, because the mission is what tells the player why not. */
const attackUnlessSpared: OrderRule<TargetOf<'enemy'>> = (target, faction, units) => {
  const order = attack(target, faction, units);
  return target.isSpared ? { ...order, mark: null } : order;
};

/**
 * Repair bots hijack a building only when nobody else is selected. Otherwise the others attack it and
 * the bots come along, so that nobody destroys what a bot is about to take (AC-UNT-010.1). If the
 * building is to be spared, nobody goes, or the bots would arrive there alone (AC-ENC-004.4).
 */
const attackOrHijack: OrderRule<TargetOf<'enemyBuilding'>> = (target, faction, units) => {
  const bots = units.filter(({ type }) => type === 'repairBot');
  const others = units.filter(({ type }) => type !== 'repairBot');
  if (target.isSpared && others.length > 0) {
    // Sent all the same, because the mission is what tells the player why not.
    return { mark: null, commands: attack(target, faction, others).commands };
  }
  if (bots.length === 0) return attack(target, faction, others);
  const along = moveThere(target, faction, bots);
  if (others.length > 0) {
    const { mark, commands } = attack(target, faction, others);
    return { mark, commands: [...commands, ...along.commands] };
  }
  if (!target.isHijackable) return along;
  const unitIds = bots.map(({ id }) => id);
  return {
    mark: 'hijack',
    commands: [{ type: 'hijack', faction, unitIds, targetId: target.id }],
  };
};

/** The table of REQ-CTL-002: the order that fits each kind of target. */
const ORDERS: {
  [Kind in OrderTarget['kind']]: OrderRule<TargetOf<Kind>>;
} = {
  ground: moveThere,
  enemy: attackUnlessSpared,
  enemyBuilding: attackOrHijack,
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
