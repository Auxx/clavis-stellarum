import type { UnitType } from '../../game/values';
import type { SoundName } from './sound-list';
import { UNIT_KIND } from './unit-kind';

/** In this order where there are as many of two kinds. */
const ANSWERS = [
  ['infantry', 'selectedInfantry'],
  ['vehicle', 'selectedVehicle'],
  ['robot', 'selectedRobot'],
] as const;

/**
 * How the units that the player selects answer: one sound for all of them, that of the kind there
 * is most of (AC-SND-001.2). Nothing for a building.
 */
export function selectionSound(
  selected: readonly { kind: 'unit' | 'building'; type: string }[],
): SoundName | undefined {
  let answer: SoundName | undefined;
  let most = 0;
  for (const [unitKind, sound] of ANSWERS) {
    const count = selected.filter(
      ({ kind, type }) => kind === 'unit' && UNIT_KIND[type as UnitType] === unitKind,
    ).length;
    if (count > most) {
      most = count;
      answer = sound;
    }
  }
  return answer;
}
