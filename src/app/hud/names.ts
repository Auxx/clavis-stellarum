import type { BuildingType, UnitType } from '../../game/values';
import type { TextKey } from '../i18n/texts';

// The key is put together from the type, so a type without a name in the text fails the build.

/** The key of what a unit or building is called in the interface. */
export function nameKey(type: UnitType | BuildingType): TextKey {
  return `names.${type}`;
}

/**
 * The key of its name as it is written inside a sentence. A text of its own, because not every
 * language writes a noun in small letters.
 */
export function nameInSentenceKey(type: UnitType | BuildingType): TextKey {
  return `namesInSentence.${type}`;
}
