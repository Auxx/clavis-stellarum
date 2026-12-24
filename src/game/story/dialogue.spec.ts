import { describe, expect, it } from 'vitest';
import document from '../../../docs/product/dialogue/hartmann-valois-tutorial.md?raw';
import { differences, gameScript, readDocument } from '../testing/dialogue-document';
import { VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { PEOPLE } from './people';
import { noFlareComing, noFlareUnderWay } from './triggers';

const missions = Object.values(DIALOGUE);

describe('dialogue', () => {
  it('has the three missions of the tutorial, in order', () => {
    expect(Object.keys(DIALOGUE)).toEqual(['arrivalFee', 'firstInstalment', 'foundation']);
  });

  it('names each time for a radio message once in a mission', () => {
    for (const { radio } of missions) {
      const names = radio.map(({ when }) => when);
      expect(names).toEqual([...new Set(names)]);
      expect(radio.every(({ lines }) => lines.length > 0)).toBe(true);
    }
  });

  it('names each goal once in a mission', () => {
    for (const { goals } of missions) {
      const ids = goals.map(({ id }) => id);
      expect(ids).toEqual([...new Set(ids)]);
    }
  });

  it('keeps what is said about losing off the radio', () => {
    const onLoss = missions.map(({ radio }) =>
      radio.filter((entry) => entry.onLoss).map(({ when }) => when),
    );
    expect(onLoss).toEqual([['missionLost'], ['rigDestroyed', 'everyUnitLost'], ['campLost']]);
  });

  it('drops the announcement of a flare that has started (AC-STO-002.5)', () => {
    const dropped = missions.map(({ radio }) =>
      radio.filter(({ tooLate }) => tooLate === noFlareComing).map(({ when }) => when),
    );
    expect(dropped).toEqual([
      ['firstFlareAnnounced', 'secondFlareAnnounced'],
      [],
      ['firstFlareAnnounced'],
    ]);
  });

  it('drops what is said about a flare that is over (AC-STO-002.5)', () => {
    const dropped = missions.map(({ radio }) =>
      radio.filter(({ tooLate }) => tooLate === noFlareUnderWay).map(({ when }) => when),
    );
    expect(dropped).toEqual([
      ['firstFlareStartedAllInShade', 'firstFlareStartedUnitInOpen'],
      [],
      ['turretsStopped'],
    ]);
  });

  // A script records a goal that is done under the goal's id, so a message that is sent then
  // has to wait for that name.
  it('sends what is said when a goal is done under the name of the goal', () => {
    const shared = missions.map(({ goals, radio }) =>
      goals.map(({ id }) => id).filter((id) => radio.some(({ when }) => when === id)),
    );

    expect(shared).toEqual([
      ['beaconReached', 'teamFound', 'recorderDelivered'],
      ['depositFound', 'rigRepaired', 'readingDone', 'patrolDefeated', 'ridgeReached'],
      ['campDeployed', 'raidDefeated'],
    ]);
  });
});

/** What differs between a text of the document and the dialogue in the game. */
function compare(text: string): string[] {
  return differences(readDocument(text), gameScript(PEOPLE, Object.values(DIALOGUE)));
}

/** The document with one place changed. Fails if the place isn't there, or is there twice. */
function altered(from: string, to: string): string {
  expect(document.split(from)).toHaveLength(2);
  return document.replace(from, () => to);
}

describe('the dialogue and its document (D-32.4)', () => {
  it('has the same people, lines, speakers and order', () => {
    expect(compare(document)).toEqual([]);
  });

  it('reads a document with Windows line ends', () => {
    expect(compare(document.replace(/\r?\n/g, '\r\n'))).toEqual([]);
  });

  it('keeps the messages that are sent right after another with it', () => {
    const rover = DIALOGUE.arrivalFee.radio.find(({ when }) => when === 'roverSeen');

    expect(rover?.lines.map(({ who }) => who)).toEqual(['dietz', 'roux']);
  });

  it('says which line has a changed word', () => {
    expect(compare(altered('Then be quick.', 'Then be fast.'))).toEqual([
      'Mission 1, briefing, line 9: the document has "Ilse Brandt: Then be fast.", ' +
        'the game has "Ilse Brandt: Then be quick."',
    ]);
  });

  it('says which radio message has another speaker', () => {
    const changed = altered("| Anselm Dietz      | It's up!", "| Ilse Brandt       | It's up!");

    expect(compare(changed)).toEqual([
      expect.stringMatching(/^Mission 2, radio, line 3: .*"slabProvoked \| Ilse Brandt/),
    ]);
  });

  it('notices two lines that have changed places', () => {
    const first = '- **Dr Amélie Roux:** I think we took something, and they noticed.\n';
    const second = '- **Dr Amélie Roux:** Officially, I think it is an excellent field.\n';
    const text = document.replace(/\r\n/g, '\n');

    expect(text).toContain(first + second);
    expect(compare(text.replace(first + second, second + first))).toEqual([
      expect.stringMatching(/^After mission 3, Dr Amélie Roux, line 3: /),
      expect.stringMatching(/^After mission 3, Dr Amélie Roux, line 4: /),
    ]);
  });

  it('notices a line that is only in the game', () => {
    expect(compare(altered('- **You:** What did it record?', ''))).toContainEqual(
      expect.stringMatching(/^After mission 1, Dr Amélie Roux, line 7: the document has nothing/),
    );
  });

  it('notices a line that is only in the document', () => {
    const changed = altered('2. Find the survey team', '2. Find the survey team\n3. Wave').replace(
      '3. Take the recorder',
      '4. Take the recorder',
    );

    expect(compare(changed)).toContainEqual(
      expect.stringMatching(/^Mission 1, goals, line 4: .*the game has nothing$/),
    );
  });

  it.each([
    ['a person', '| Airlock 4         |', '| Airlock 5         |', /^People, line 4: /],
    ['a mission name', '## Mission 3: Foundation', '## Mission 3: Cellar', /^Mission 3, name/],
    ['the time of a message', '| 12 seconds later ', '| Right after      ', /radio, line 2: /],
  ])('notices a change to %s', (_, from, to, message) => {
    expect(compare(altered(from, to))).toContainEqual(expect.stringMatching(message));
  });

  it('notices a conversation that is missing', () => {
    const from = document.indexOf('### Ilse Brandt, after mission 3');

    expect(compare(document.slice(0, from))).toContainEqual(
      expect.stringContaining('After mission 3, Ilse Brandt'),
    );
  });

  it.each([
    ['an unknown heading', '### Goals of mission 1', '### Aims of mission 1'],
    ['a line that is none of its forms', '- **You:** And the bad news?', '**You:** And then?'],
    ['an unknown speaker', '- **You:** And the bad news?', '- **Nobody:** And the bad news?'],
    ['an unknown time for a message', '| A unit sees the slab ', '| A unit hears the slab'],
    ['a goal out of its number', '2. Find the survey team', '5. Find the survey team'],
  ])('refuses %s', (_, from, to) => {
    expect(() => readDocument(altered(from, to))).toThrow(/line \d+/);
  });
});

describe('lengths', () => {
  const tooLong = (texts: readonly string[], most: number) =>
    texts.filter((text) => text.length > most);

  it('has at most 90 characters in a radio message (AC-STO-002.1)', () => {
    const texts = missions.flatMap(({ radio }) =>
      radio.flatMap(({ lines }) => lines.map(({ text }) => text)),
    );

    expect(VALUES.story.maxRadioLength).toBe(90);
    expect(tooLong(texts, VALUES.story.maxRadioLength)).toEqual([]);
  });

  it('has at most 40 characters in a goal (AC-STO-003.1)', () => {
    const texts = missions.flatMap(({ goals }) => goals.map(({ text }) => text));

    expect(VALUES.story.maxGoalLength).toBe(40);
    expect(tooLong(texts, VALUES.story.maxGoalLength)).toEqual([]);
  });
});
