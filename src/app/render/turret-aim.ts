import { type Building, middleOf } from '../../game/buildings/building';
import { buildingsOf } from '../../game/buildings/queries';
import { canTarget } from '../../game/combat/choose-target';
import { rangeOf } from '../../game/combat/weapons';
import { TICK_RATE } from '../../game/clock';
import { flareFactor } from '../../game/economy/flares';
import { fuelBalance, turretsActive } from '../../game/economy/fuel';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { turnTowards } from '../../game/units/movement';
import type { Unit } from '../../game/units/unit';
import { TURN_RATE } from '../../game/units/unit-sizes';
import { canSee } from '../../game/vision';
import { idleGunAngle } from './building-sprites';
import { blendAngle } from './interpolate';

/** How far a gun turns in one tick, as far as a scout vehicle's (D-9.20). */
const TURN = TURN_RATE.scoutVehicle / TICK_RATE;

/** The gun of one turret that has fired. */
interface Gun {
  /** Where it pointed at the last tick but one, to blend from. */
  prevAngle: number;
  angle: number;
  /** Where it is turning to. */
  goal: number;
  /** What it follows, until it loses it. */
  targetId: number | undefined;
  /** Whether its turret was still there, or remembered, at the last tick. */
  seen: boolean;
}

/**
 * Where the gun of each gun turret points. It is only shown and changes nothing in a fight,
 * so it is kept beside the mission (D-9.20). It tells nothing that the player doesn't know.
 */
export class TurretAim {
  /** Only of turrets that have fired, by the id of the building. */
  private readonly guns = new Map<number, Gun>();
  /** The units that guns follow, by id. Reused in every tick. */
  private readonly targets = new Map<number, Unit | undefined>();
  /** Whether each faction's turrets have fuel, found once in a tick. Reused too. */
  private readonly active: Partial<Record<Faction, boolean | undefined>> = {};

  get size(): number {
    return this.guns.size;
  }

  /**
   * Call after every tick, because the mission only holds the events of the last one. With
   * the fog hidden, all guns are shown as if the player saw them (AC-APP-006.4).
   */
  record(state: MissionState, player: Faction, fogHidden = false): void {
    const { guns, targets, active } = this;
    for (const event of state.events) {
      if (event.type !== 'fired' || event.weapon !== 'gunTurret') continue;
      let gun = guns.get(event.shooterId);
      if (!gun) {
        const angle = idleGunAngle(event.shooterId);
        gun = { prevAngle: angle, angle, goal: angle, targetId: undefined, seen: false };
        guns.set(event.shooterId, gun);
      }
      gun.goal = Math.atan2(event.toY - event.fromY, event.toX - event.fromX);
      gun.targetId = event.targetId;
    }
    if (guns.size === 0) return;

    targets.clear();
    for (const gun of guns.values()) {
      gun.seen = false;
      if (gun.targetId !== undefined) targets.set(gun.targetId, undefined);
    }
    // Once through the units for all guns.
    if (targets.size > 0) {
      for (const unit of state.units) {
        if (targets.has(unit.id)) targets.set(unit.id, unit);
      }
    }
    active.blue = active.red = undefined;
    for (const building of state.buildings) {
      const gun = guns.get(building.id);
      if (!gun) continue;
      gun.seen = true;
      if (gun.targetId !== undefined) this.follow(state, gun, building, player, fogHidden);
    }
    for (const { id } of state.vision[player].remembered) {
      const gun = guns.get(id);
      if (gun) gun.seen = true;
    }
    for (const [id, gun] of guns) {
      if (!gun.seen) {
        guns.delete(id);
        continue;
      }
      gun.prevAngle = gun.angle;
      // Also after the target or the turret is gone, so that it gets to the last place.
      gun.angle = turnTowards(gun.angle, gun.goal, TURN);
    }
  }

  /** The way a turret's gun points in a frame, `alpha` of the way from the last tick. */
  angle(id: number, alpha: number): number {
    const gun = this.guns.get(id);
    return gun ? blendAngle(gun.prevAngle, gun.angle, alpha) : idleGunAngle(id);
  }

  /** Whether a turret has fired, and is still there or remembered. */
  has(id: number): boolean {
    return this.guns.has(id);
  }

  /**
   * Turns a gun's goal to where its target is now, or lets go of the target for good, until
   * the next shot.
   */
  private follow(
    state: MissionState,
    gun: Gun,
    turret: Building,
    player: Faction,
    fogHidden: boolean,
  ): void {
    const { faction } = turret;
    const target = this.targets.get(gun.targetId as number);
    // Following a target would tell that a turret out of sight still stands.
    if (target && (fogHidden || canSee(state, player, turret))) {
      this.active[faction] ??= turretsActive(
        fuelBalance(state, buildingsOf(state, faction), flareFactor(state)),
      );
      const { x, y } = middleOf(turret);
      if (
        this.active[faction] &&
        canTarget(state, { x, y, faction }, target) &&
        Math.hypot(target.x - x, target.y - y) <= rangeOf(state, 'gunTurret')
      ) {
        gun.goal = Math.atan2(target.y - y, target.x - x);
        return;
      }
    }
    gun.targetId = undefined;
  }
}
