import { describe, expect, it } from 'vitest';
import story from '../../i18n/en/story.json';
import { PEOPLE } from './people';

describe('people', () => {
  it('puts those of the story in their places in the hub (AC-HUB-002.4)', () => {
    const inHub = Object.entries(PEOPLE).flatMap(([id, person]) => (person.inHub ? [id] : []));
    const places = Object.entries(story.people).flatMap(([id, texts]) =>
      'place' in texts ? [[id, texts.place]] : [],
    );

    expect(inHub).toEqual(['brandt', 'penrose', 'dietz', 'roux', 'vik']);
    expect(places).toEqual([
      ['brandt', 'Dispatch'],
      ['penrose', 'Stores'],
      ['dietz', 'Airlock 4'],
      ['roux', 'Survey'],
      ['vik', 'Bar'],
    ]);
  });

  it('names the protagonist only by their account number (D-32.2)', () => {
    expect(PEOPLE.you).toEqual({ name: null, inHub: false });
    expect(story.people.you).toEqual({
      name: 'You',
      role: 'Account 7741, recon squad leader',
      promotedRole: 'Account 7741, camp manager',
      fieldRole: 'Account 7741, field manager',
    });
  });
});
