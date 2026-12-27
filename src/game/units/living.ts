/**
 * Shinsei's living units (REQ-UNT-013): they heal, earn mutations by surviving, and get them at a
 * gene clinic (REQ-BLD-009). What a mutation changes is asked for in `bonuses.ts`.
 */
import { fullHealthOf, healingFactorOf, unitHealthOf } from '../bonuses';
import { distanceToBuilding, type Building } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { nextInt } from '../random';
import { type Mutation, MUTATIONS, VALUES } from '../values';
import type { Living, Unit } from './unit';
import { isShowpiece } from './unit-traits';

const REST_TICKS = secondsToTicks(VALUES.living.rest);

/**
 * Gives a living unit a mutation. More health from it is added to what the unit has
 * (AC-UNT-013.7). It is an error for a unit that isn't living, for a mutation that it has already,
 * and beyond the most that a unit can have (AC-UNT-013.5).
 */
export function mutate(state: MissionState, unit: Unit, mutation: Mutation): void {
  const { living } = unit;
  if (!living) throw new Error(`A ${unit.type} of ${unit.faction} can't mutate`);
  if (living.mutations.includes(mutation)) throw new Error(`It has ${mutation} already`);
  if (living.mutations.length >= VALUES.living.mostMutations) {
    throw new Error(`It can't have another mutation: ${mutation}`);
  }
  living.mutations.push(mutation);
  if (mutation !== 'thickSkin') return;
  const more = unitHealthOf(state, unit.type, unit.faction) * (VALUES.mutations.thickSkin - 1);
  unit.health += more;
  // More health is not a change that `live` has to see.
  living.lastHealth += more;
}

/** Gives a living unit one of the mutations that it doesn't have, from the mission's own random numbers. */
export function mutateByChance(state: MissionState, unit: Unit, living: Living): void {
  const left = MUTATIONS.filter((mutation) => !living.mutations.includes(mutation));
  mutate(state, unit, left[nextInt(state.random, left.length)] as Mutation);
}

/** Whether a unit is within reach of one of the clinics, from the edge of the clinic. */
function isNear(clinics: readonly Building[], unit: Unit): boolean {
  const { reach } = VALUES.geneClinic;
  for (const clinic of clinics) if (distanceToBuilding(clinic, unit) <= reach) return true;
  return false;
}

/** What a unit gets back by itself, per second. */
function ownHealingOf({ type }: Unit): number {
  const { healthPerSecond, trooperHealthPerSecond } = VALUES.living;
  return type === 'augmentedTrooper' ? trooperHealthPerSecond : healthPerSecond;
}

/** One tick of one living unit. */
function liveOne(
  state: MissionState,
  unit: Unit,
  living: Living,
  clinics: readonly Building[],
): void {
  if (unit.health < living.lastHealth) {
    living.lostHealth += living.lastHealth - unit.health;
    living.foughtTick = state.tick;
  }
  const rested = living.foughtTick === null || state.tick - living.foughtTick >= REST_TICKS;
  const { lossPerMutation, mostMutations } = VALUES.living;
  if (
    rested &&
    // A showpiece comes with its mutations and earns no more (AC-UNT-016.3).
    !isShowpiece(unit.type) &&
    living.mutations.length + living.earned < mostMutations &&
    living.lostHealth >= fullHealthOf(state, unit) * lossPerMutation
  ) {
    living.earned++;
    living.lostHealth = 0;
  }
  const near = isNear(clinics, unit);
  if (near) {
    for (; living.earned > 0; living.earned--) mutateByChance(state, unit, living);
  }
  const perSecond =
    ((rested ? ownHealingOf(unit) : 0) + (near ? VALUES.geneClinic.healthPerSecond : 0)) *
    healingFactorOf(unit);
  const full = fullHealthOf(state, unit);
  living.healing = perSecond > 0 && unit.health < full;
  if (living.healing) unit.health = Math.min(full, unit.health + perSecond / TICK_RATE);
  living.lastHealth = unit.health;
}

/**
 * Heals the living units, counts what they lose and gives them the mutations they have earned.
 * Must run after everything that damages, so that it sees every hit of the tick.
 */
export function live(state: MissionState): void {
  // Looked up once, and only when there is somebody to ask.
  let clinics: readonly Building[] | undefined;
  for (const unit of state.units) {
    const { living } = unit;
    if (!living || unit.health <= 0) continue;
    clinics ??= workingClinics(state);
    liveOne(state, unit, living, clinics);
  }
}
