/**
 * Who speaks in the story, as the dialogue has them
 * (docs/product/dialogue/hartmann-valois-tutorial.md), in its order. A test keeps the two the same.
 */

/** The protagonist, the four people of D-32.1 and the officer of the El Mandato patrol. */
export type PersonId = 'you' | 'brandt' | 'penrose' | 'dietz' | 'roux' | 'mandato';

export interface Person {
  name: string;
  role: string;
  /** Where the person can be talked to in the hub, or null if they are never there. */
  place: string | null;
}

export const PEOPLE: Readonly<Record<PersonId, Readonly<Person>>> = {
  you: { name: 'You', role: 'Account 7741, recon squad leader', place: null },
  brandt: { name: 'Ilse Brandt', role: 'Dispatcher', place: 'Dispatch' },
  penrose: { name: 'Tobiah Penrose', role: 'Quartermaster', place: 'Stores' },
  dietz: { name: 'Anselm Dietz', role: 'Leads the second rifle squad', place: 'Airlock 4' },
  roux: { name: 'Dr Amélie Roux', role: 'Survey scientist', place: 'Survey' },
  mandato: {
    name: 'El Mandato patrol',
    role: 'An officer whose name the player never learns',
    place: null,
  },
};
