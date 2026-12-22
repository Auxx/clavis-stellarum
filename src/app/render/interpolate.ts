/** A value `alpha` of the way from `from` to `to`. */
export function blend(from: number, to: number, alpha: number): number {
  return from + (to - from) * alpha;
}

/**
 * An angle `alpha` of the way from `from` to `to` in radians, turning the shorter
 * way round: from 350° to 10° passes 0°. The result may be outside one turn.
 */
export function blendAngle(from: number, to: number, alpha: number): number {
  const turn = Math.PI * 2;
  let difference = (to - from) % turn;
  if (difference > Math.PI) difference -= turn;
  else if (difference < -Math.PI) difference += turn;
  return from + difference * alpha;
}
