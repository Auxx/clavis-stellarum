import { TestBed } from '@angular/core/testing';
import { ALL_UNIT_TYPES, BUILDING_TYPES } from '../../game/values';
import { Texts } from '../i18n/texts';
import { nameInSentenceKey, nameKey } from './names';

describe('the names of units and buildings', () => {
  const types = [...ALL_UNIT_TYPES, ...BUILDING_TYPES];

  it('come from the text of the language, also as written inside a sentence (AC-APP-007.1)', () => {
    const texts = TestBed.inject(Texts);
    expect(texts.text(nameKey('rifleInfantry'))).toBe('Rifle infantry');
    expect(texts.text(nameInSentenceKey('rifleInfantry'))).toBe('rifle infantry');
    for (const type of types) {
      const name = texts.text(nameKey(type));
      // The Dispatch tower is the name of a place, so it keeps its capital.
      const inSentence = type === 'dispatchTower' ? name : name.toLowerCase();
      expect(texts.text(nameInSentenceKey(type)), type).toBe(inSentence);
    }
  });
});
