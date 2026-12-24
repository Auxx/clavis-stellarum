import { describe, expect, it } from 'vitest';
import { PEOPLE } from './people';

describe('people', () => {
  it('puts the four of the story in their places in the hub (AC-HUB-002.4)', () => {
    const places = Object.entries(PEOPLE).flatMap(([id, { place }]) =>
      place === null ? [] : [[id, place]],
    );

    expect(places).toEqual([
      ['brandt', 'Dispatch'],
      ['penrose', 'Stores'],
      ['dietz', 'Airlock 4'],
      ['roux', 'Survey'],
    ]);
  });

  it('names the protagonist only by their account number (D-32.2)', () => {
    expect(PEOPLE.you).toEqual({
      name: 'You',
      role: 'Account 7741, recon squad leader',
      place: null,
    });
  });
});
