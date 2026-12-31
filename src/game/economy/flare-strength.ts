import { VALUES } from '../values';

/** How strong a flare is. A great one stops all fuel production (REQ-ECO-007). */
export type FlareStrength = 'ordinary' | 'great';

/** What differs between flares of the two strengths. */
interface FlareValues {
  readonly warning: number;
  readonly radarWarning: number;
  readonly length: number;
  readonly fuelFraction: number;
  readonly damagePerSecond: number;
  readonly fade: number;
}

/** The values of a flare of this strength. It allocates nothing. */
export function flareValuesOf(strength: FlareStrength): FlareValues {
  return strength === 'great' ? VALUES.greatFlares : VALUES.flares;
}
