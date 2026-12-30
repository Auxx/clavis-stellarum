import { overchargeSecondsOf } from '../bonuses';
import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import { darkenShields, restoreShields } from '../combat/shields';
import { hasGivenUp } from '../enemy/gave-up';
import { type Faction, FACTIONS } from '../faction';
import type { MissionState } from '../mission';
import { type BuildingType, VALUES } from '../values';
import { isFlareOn } from './flares';
import { factionFuel } from './fuel';

/** What is under way for a faction: an overcharge, or the blackout that a flare made of one. */
export interface Surge {
  kind: 'overcharge' | 'blackout';
  /** It is on up to, not including, this tick. */
  endTick: number;
}

/** Rounding must not keep a bank from being full. */
const CRUMB = 1e-6;

/** What an overcharge makes faster or stronger (AC-BLD-008.5). */
export function isHelpedByOvercharge(type: BuildingType): boolean {
  return type === 'barracks' || type === 'vehicleFactory' || type === 'gunTurret';
}

function isOn(state: MissionState, faction: Faction, kind: Surge['kind']): boolean {
  const surge = state.surges[faction];
  return surge !== null && surge.kind === kind && state.tick < surge.endTick;
}

export function isOvercharged(state: MissionState, faction: Faction): boolean {
  return isOn(state, faction, 'overcharge');
}

/** What the speed of a faction's barracks and vehicle factories is multiplied by. */
export function overchargedSpeed(state: MissionState, faction: Faction): number {
  return isOvercharged(state, faction) ? VALUES.overcharge.productionFactor : 1;
}

/** What the damage of a faction's gun turrets is multiplied by. */
export function overchargedDamage(state: MissionState, faction: Faction): number {
  return isOvercharged(state, faction) ? VALUES.overcharge.turretDamageFactor : 1;
}

/** What the player is told of an overcharge or a blackout, with the whole seconds that are left. */
export type SurgeStatus = { phase: 'none' } | { phase: Surge['kind']; seconds: number };

export function surgeStatus(state: MissionState, faction: Faction): SurgeStatus {
  const surge = state.surges[faction];
  if (!surge || state.tick >= surge.endTick) return { phase: 'none' };
  return { phase: surge.kind, seconds: Math.ceil((surge.endTick - state.tick) / TICK_RATE) };
}

/** How full a bank is, from 0 to 1. */
export function chargeShare({ charge = 0 }: Pick<Building, 'charge'>): number {
  return charge / VALUES.overcharge.capacity;
}

export function isFull({ charge = 0 }: Pick<Building, 'charge'>): boolean {
  return charge >= VALUES.overcharge.capacity;
}

/** Why a finished bank can't start an overcharge now, or null if it can (AC-BLD-008.4, 008.6, 008.8). */
export type OverchargeRefusal = 'blackout' | 'under way' | 'flare' | 'not full';

export function overchargeRefusal(state: MissionState, bank: Building): OverchargeRefusal | null {
  if (isOn(state, bank.faction, 'blackout')) return 'blackout';
  if (isOvercharged(state, bank.faction)) return 'under way';
  if (isFlareOn(state)) return 'flare';
  return isFull(bank) ? null : 'not full';
}

function begin(state: MissionState, faction: Faction, surge: Surge): void {
  state.surges[faction] = surge;
  state.events.push({ type: 'surgeBegan', kind: surge.kind, faction });
}

/** Empties a full bank to overcharge all buildings of its faction. Ignored if it can't. */
export function startOvercharge(state: MissionState, faction: Faction, buildingId: number): void {
  const bank = state.buildings.find(({ id }) => id === buildingId);
  if (!bank || bank.type !== 'capacitorBank' || bank.faction !== faction) return;
  if (!bank.finished || bank.health <= 0 || overchargeRefusal(state, bank) !== null) return;
  bank.charge = 0;
  const endTick = state.tick + secondsToTicks(overchargeSecondsOf(state, faction));
  begin(state, faction, { kind: 'overcharge', endTick });
  restoreShields(state, faction);
}

function banksOf(state: MissionState, faction: Faction): Building[] {
  return state.buildings.filter(
    (building) =>
      building.type === 'capacitorBank' &&
      building.faction === faction &&
      building.finished &&
      building.health > 0,
  );
}

/**
 * Shares what a faction produces beyond its need evenly between its banks. What one has no more
 * room for goes to the others (AC-BLD-008.2).
 */
function fill(state: MissionState, faction: Faction): void {
  const open = banksOf(state, faction).filter((bank) => !isFull(bank));
  if (open.length === 0) return;
  const { production, need } = factionFuel(state, faction);
  let left = (production - need) / TICK_RATE;
  if (left <= 0) return;
  const { capacity } = VALUES.overcharge;
  // The fullest first, so that what it leaves is shared by all after it.
  open.sort((a, b) => (b.charge ?? 0) - (a.charge ?? 0));
  open.forEach((bank, i) => {
    const before = bank.charge ?? 0;
    const added = Math.min(capacity - before, left / (open.length - i));
    left -= added;
    bank.charge = before + added;
    if (bank.charge < capacity - CRUMB) return;
    bank.charge = capacity;
    state.events.push({ type: 'bankFull', id: bank.id, faction, ...middleOf(bank) });
  });
}

/**
 * Ends what is over, turns an overcharge into a blackout when a flare starts (AC-BLD-008.7), and
 * fills the banks. Must run right after the flares, before everything that uses fuel. As none can
 * be started during a flare, a flare that is on has started since.
 */
export function advanceOvercharges(state: MissionState): void {
  for (const faction of FACTIONS) {
    const surge = state.surges[faction];
    if (surge && state.tick >= surge.endTick) {
      state.surges[faction] = null;
      if (surge.kind === 'overcharge') darkenShields(state, faction);
    }
    if (isOvercharged(state, faction) && isFlareOn(state)) {
      const endTick = state.tick + secondsToTicks(VALUES.overcharge.blackout);
      begin(state, faction, { kind: 'blackout', endTick });
      for (const bank of banksOf(state, faction)) bank.charge = 0;
      darkenShields(state, faction);
    }
    fill(state, faction);
  }
}

/** The distance between the nearest edges of two buildings, in tiles. 0 if they touch. */
function distanceBetween(a: Building, b: Building): number {
  const [sizeA, sizeB] = [VALUES.buildings[a.type].size, VALUES.buildings[b.type].size];
  const dx = Math.max(a.x - (b.x + sizeB.width), 0, b.x - (a.x + sizeA.width));
  const dy = Math.max(a.y - (b.y + sizeB.height), 0, b.y - (a.y + sizeA.height));
  return Math.hypot(dx, dy);
}

/**
 * Has each full bank that was destroyed in this tick damage everything near it, whoever it belongs
 * to (AC-BLD-008.9), but not workers (AC-UNT-018.1) or a side that has
 * given up (AC-WAR-011.6). One that this destroys explodes too, and as each is destroyed only once, it
 * ends. Must run after all other damage, and before what is destroyed is removed.
 */
export function explodeBanks(state: MissionState): void {
  const { damage, reach } = VALUES.overcharge.explosion;
  const explodes = (building: Building) =>
    building.type === 'capacitorBank' && building.finished && isFull(building);
  const exploding = state.buildings.filter((one) => one.health <= 0 && explodes(one));
  // Grows while it is gone through.
  for (const bank of exploding) {
    const { id, faction } = bank;
    state.events.push({ type: 'exploded', id, faction, ...middleOf(bank) });
    for (const unit of state.units) {
      if (unit.workers || hasGivenUp(state, unit.faction)) continue;
      if (distanceToBuilding(bank, unit) <= reach) unit.health = Math.max(0, unit.health - damage);
    }
    for (const building of state.buildings) {
      if (building.health <= 0 || hasGivenUp(state, building.faction)) continue;
      if (distanceBetween(bank, building) > reach) continue;
      building.health = Math.max(0, building.health - damage);
      if (building.health <= 0 && explodes(building)) exploding.push(building);
    }
  }
}
