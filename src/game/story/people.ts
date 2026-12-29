/**
 * Who speaks in the story, as the dialogue has them
 * (docs/product/dialogue/), in its order. A test keeps the two the same.
 * Their roles and places in the hub are in the language's files, under `people`.
 */

/**
 * The protagonist, the four people of D-32.1, the officer of the El Mandato patrol, the voice of their
 * towers, who speaks for Shinsei, who runs the bar, and a worker who fled to Shinsei.
 */
export type PersonId =
  | 'you'
  | 'brandt'
  | 'penrose'
  | 'dietz'
  | 'roux'
  | 'mandato'
  | 'broadcast'
  | 'seo'
  | 'vik'
  | 'marsh';

/** Those who can be talked to in the hub. */
export type HubPersonId = Exclude<PersonId, 'you' | 'mandato' | 'broadcast' | 'seo' | 'marsh'>;

export interface Person {
  /**
   * The same in every language (D-38.7). Null for somebody whose name isn't known, such as "You".
   * What to call them is text, and is in the language's files.
   */
  name: string | null;
  inHub: boolean;
}

export const PEOPLE = {
  you: { name: null, inHub: false },
  brandt: { name: 'Ilse Brandt', inHub: true },
  penrose: { name: 'Tobiah Penrose', inHub: true },
  dietz: { name: 'Anselm Dietz', inHub: true },
  roux: { name: 'Dr Amélie Roux', inHub: true },
  mandato: { name: null, inHub: false },
  broadcast: { name: null, inHub: false },
  seo: { name: 'Mina Seo', inHub: false },
  vik: { name: 'Jonna Vik', inHub: true },
  marsh: { name: 'Edda Marsh', inHub: false },
} as const satisfies Readonly<
  Record<HubPersonId, Person & { inHub: true }> &
    Record<Exclude<PersonId, HubPersonId>, Person & { inHub: false }>
>;
