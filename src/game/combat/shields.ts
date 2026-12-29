import { TICK_RATE, secondsToTicks } from '../clock';
import { isOvercharged } from '../economy/overcharge';
import { type Faction, isFaction, type Side } from '../faction';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';

/** The shield of a shield carrier (REQ-UNT-017). Plain data (A-1.13). */
export interface Shield {
  /** The damage that it can still stop. */
  strength: number;
  /** The tick in which it last took a hit, or null if it never did. */
  hitTick: number | null;
  /** While it is dark, the tick in which it comes back. Null while it isn't dark. */
  darkUntil: number | null;
}

/** A shield at full strength, as a new carrier has it. */
export function newShield(): Shield {
  return { strength: VALUES.shields.strength, hitTick: null, darkUntil: null };
}

/** Whether it covers nobody, because it was used up or an overcharge ended (AC-UNT-017.4, 017.5). */
export function isDark(shield: Shield): boolean {
  return shield.darkUntil !== null;
}

/** The shields that may stop a hit now. */
export interface ShieldCover {
  state: MissionState;
  carriers: Unit[];
}

/** Rounding must not keep a shield from being used up. */
const CRUMB = 1e-6;

/** The carriers whose shields are up, or null without any, so that a mission without one costs nothing. */
export function shieldCoverOf(state: MissionState): ShieldCover | null {
  let carriers: Unit[] | undefined;
  for (const unit of state.units) {
    if (!unit.shield || unit.health <= 0 || isDark(unit.shield)) continue;
    (carriers ??= []).push(unit);
  }
  return carriers ? { state, carriers } : null;
}

/**
 * The carrier whose shield takes a hit on a unit: of those of its side that reach it, the one with
 * the most strength left, and the one made first if both have as much (AC-UNT-017.6). So the order
 * of the units in the state never matters.
 */
function carrierOver(carriers: readonly Unit[], target: Unit): Unit | undefined {
  let best: Unit | undefined;
  let most = 0;
  for (const carrier of carriers) {
    const { shield, faction, x, y, id } = carrier;
    // One may have gone dark since the cover was worked out.
    if (!shield || isDark(shield) || faction !== target.faction) continue;
    if (Math.hypot(x - target.x, y - target.y) > VALUES.shields.reach) continue;
    if (best && (shield.strength < most || (shield.strength === most && id > best.id))) continue;
    best = carrier;
    most = shield.strength;
  }
  return best;
}

/**
 * Takes the damage of a weapon off a unit's health. This is the one way by which a weapon does that,
 * so that a shield can stop it first (AC-UNT-017.3): what is more than the shield has left hits the
 * unit. During an overcharge the shield loses only a share of what it stops (AC-UNT-017.5).
 */
export function hitUnit(target: Unit, damage: number, cover: ShieldCover | null): void {
  if (damage <= 0 || target.health <= 0) return;
  const rest = cover ? damage - stopped(cover, target, damage) : damage;
  target.health = Math.max(0, target.health - rest);
}

/** What a shield over the target stops of the damage, which it loses strength for. */
function stopped({ state, carriers }: ShieldCover, target: Unit, damage: number): number {
  const carrier = carrierOver(carriers, target);
  const shield = carrier?.shield;
  if (!carrier || !shield) return 0;
  const { faction } = carrier;
  const share =
    isFaction(faction) && isOvercharged(state, faction) ? VALUES.shields.overchargedShare : 1;
  const taken = Math.min(damage, shield.strength / share);
  shield.strength -= taken * share;
  shield.hitTick = state.tick;
  const { x, y } = target;
  state.events.push({
    type: 'shieldHit',
    carrierId: carrier.id,
    targetId: target.id,
    faction,
    x,
    y,
  });
  if (shield.strength < CRUMB) goDark(state, carrier, shield);
  return taken;
}

/** Makes a shield dark for the full time from now, and tells of one that wasn't dark before. */
function goDark(state: MissionState, carrier: Unit, shield: Shield): void {
  const wasDark = isDark(shield);
  shield.strength = 0;
  shield.darkUntil = state.tick + secondsToTicks(VALUES.shields.dark);
  if (!wasDark) tell(state, 'shieldDown', carrier);
}

/** Puts a shield up at full strength, and tells of one that was dark. */
function comeBack(state: MissionState, carrier: Unit, shield: Shield): void {
  const wasDark = isDark(shield);
  shield.strength = VALUES.shields.strength;
  shield.darkUntil = null;
  if (wasDark) tell(state, 'shieldUp', carrier);
}

function tell(state: MissionState, type: 'shieldDown' | 'shieldUp', carrier: Unit): void {
  const { id, faction, x, y } = carrier;
  state.events.push({ type, id, faction, x, y });
}

function eachShieldOf(
  state: MissionState,
  side: Side,
  change: (state: MissionState, carrier: Unit, shield: Shield) => void,
): void {
  for (const unit of state.units) {
    if (unit.shield && unit.faction === side) change(state, unit, unit.shield);
  }
}

/** Brings all shields of a faction back at full strength, as an overcharge does (AC-UNT-017.5). */
export function restoreShields(state: MissionState, faction: Faction): void {
  eachShieldOf(state, faction, comeBack);
}

/** Makes all shields of a faction dark, as the end of an overcharge does (AC-UNT-017.5). */
export function darkenShields(state: MissionState, faction: Faction): void {
  eachShieldOf(state, faction, goDark);
}

/**
 * Brings back the shields that have been dark long enough, and gives strength to those that nothing
 * has hit for a while (AC-UNT-017.4).
 */
export function advanceShields(state: MissionState): void {
  const { strength, rest, strengthPerSecond } = VALUES.shields;
  for (const unit of state.units) {
    const { shield } = unit;
    if (!shield) continue;
    if (shield.darkUntil !== null) {
      if (state.tick >= shield.darkUntil) comeBack(state, unit, shield);
    } else if (shield.hitTick !== null && state.tick - shield.hitTick >= secondsToTicks(rest)) {
      shield.strength = Math.min(strength, shield.strength + strengthPerSecond / TICK_RATE);
    }
  }
}
