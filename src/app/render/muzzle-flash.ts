import { type FiringWeapon, hasTurret } from '../../game/combat/weapons';
import { soldiersShown, type Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { blend, blendAngle } from './interpolate';
import { FLASH_INK } from './palette';
import type { Shot } from './shots';
import { ART_SCALE, isSquad, MUZZLE, soldierSlots } from './unit-sprites';

/** How long a flash shows. */
const FLASH_MS = 80;

/**
 * A gun turret's muzzle. Its gun doesn't aim yet (D-9.14), so the flash is at the edge of its
 * tile, the way the shot goes, and as large as a tank's, in the same units.
 */
const TURRET_EDGE = VALUES.buildings.gunTurret.size.width / 2;

/** How far each weapon's flash reaches, in the art set's units. */
const RADIUS: Record<FiringWeapon, number> = {
  rifleInfantry: 2.6,
  rocketInfantry: 5,
  mainTank: 5,
  gunTurret: 5,
  scoutVehicle: 3,
};

/** The art set's star: 16 points, every second one nearer the middle. */
const STAR = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2;
  const reach = i % 2 ? 0.55 : 1;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
});

/** The shots whose shooter hasn't been found. Reused in every frame. */
const waiting = new Map<number, Shot>();

/**
 * Draws a flash at the muzzle of each weapon whose shot has just been fired. A flash shows
 * whenever its shot does, so one whose shooter is gone is drawn where the shot was fired.
 * Leaves the transform changed.
 */
export function drawMuzzleFlashes(
  context: CanvasRenderingContext2D,
  shots: readonly Shot[],
  units: readonly Unit[],
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  waiting.clear();
  for (const shot of shots) {
    if (shot.ageMs < FLASH_MS) waiting.set(shot.event.shooterId, shot);
  }
  if (waiting.size === 0) return;
  context.fillStyle = FLASH_INK;
  // Once through the units for all flashes.
  for (const unit of units) {
    const shot = waiting.get(unit.id);
    if (!shot) continue;
    waiting.delete(unit.id);
    const angle = hasTurret(unit.type)
      ? blendAngle(unit.prevTurretAngle, unit.turretAngle, alpha)
      : blendAngle(unit.prevHullAngle, unit.hullAngle, alpha);
    drawFlash(
      context,
      shot.event.weapon,
      blend(unit.prevX, unit.x, alpha),
      blend(unit.prevY, unit.y, alpha),
      angle,
      isSquad(unit.type) ? soldiersShown(unit) : 0,
      camera,
      pixelRatio,
    );
  }
  // Gun turrets, which are no units, and units that are gone.
  for (const { event } of waiting.values()) {
    const angle = Math.atan2(event.toY - event.fromY, event.toX - event.fromX);
    drawFlash(context, event.weapon, event.fromX, event.fromY, angle, 0, camera, pixelRatio);
  }
}

/**
 * Draws the flash of one weapon of a shooter at a place in tiles. A squad's is at its first
 * soldier; with no soldiers, the place is that of the one who holds the weapon, or the middle
 * of a gun turret.
 */
function drawFlash(
  context: CanvasRenderingContext2D,
  weapon: FiringWeapon,
  x: number,
  y: number,
  angle: number,
  soldiers: number,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  const slot = soldierSlots(soldiers)[0];
  const turret = weapon === 'gunTurret';
  const ahead = (slot?.x ?? 0) + (turret ? TURRET_EDGE : MUZZLE[weapon].x);
  const aside = (slot?.y ?? 0) + (turret ? 0 : MUZZLE[weapon].y);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // In CSS pixels.
  const screenX = (x + ahead * cos - aside * sin - centre.x) * zoom + viewport.width / 2;
  const screenY = (y + ahead * sin + aside * cos - centre.y) * zoom + viewport.height / 2;
  const radius = RADIUS[weapon];
  const scale = ART_SCALE[turret ? 'mainTank' : weapon] * zoom;
  const reach = radius * scale;
  if (
    screenX + reach < 0 ||
    screenX - reach > viewport.width ||
    screenY + reach < 0 ||
    screenY - reach > viewport.height
  ) {
    return;
  }
  const k = scale * pixelRatio;
  context.setTransform(
    cos * k,
    sin * k,
    -sin * k,
    cos * k,
    screenX * pixelRatio,
    screenY * pixelRatio,
  );
  context.beginPath();
  for (const point of STAR) context.lineTo(point.x * radius, point.y * radius);
  context.fill();
}
