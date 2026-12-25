/**
 * Reads a dialogue document of docs/product/dialogue and puts it beside the dialogue in the
 * game, for the test that keeps the two the same (D-32.4). Every line of the document has to
 * be understood, so that nothing in it is passed over.
 */
import type { Line, MissionDialogue } from '../story/dialogue';
import { PEOPLE, type PersonId } from '../story/people';

/** The parts of a dialogue, each with its name and its lines, in order. */
type Script = [part: string, lines: string[]][];

/** The name in the mission scripts for each time that the radio tables give. */
const WHEN_NAMES: Readonly<Record<string, string>> = {
  'The mission starts': 'missionStarted',
  '12 seconds later': 'scoutAdvised',
  'The first flare is announced': 'firstFlareAnnounced',
  'The flare starts, and every unit is in the shade': 'firstFlareStartedAllInShade',
  'The flare starts, and a unit is in the open': 'firstFlareStartedUnitInOpen',
  'The first flare ends': 'firstFlareEnded',
  'A unit reaches the beacon': 'beaconReached',
  'A unit sees the rover': 'roverSeen',
  'The second flare is announced': 'secondFlareAnnounced',
  'A unit reaches the survey team': 'teamFound',
  'Halfway to the pickup point': 'halfwayToPickup',
  'A unit reaches the pickup point': 'recorderDelivered',
  'The mission is lost': 'missionLost',
  'A unit sees the slab': 'slabSeen',
  'The slab is provoked': 'slabProvoked',
  'The first pack is seen': 'firstPackSeen',
  'The first pack is dead': 'firstPackDead',
  'A unit reaches the rig': 'depositFound',
  'The rig is repaired': 'rigRepaired',
  'The second pack is seen': 'secondPackSeen',
  'Halfway through the reading': 'readingHalfway',
  'The reading is done': 'readingDone',
  'The patrol is seen': 'patrolSeen',
  'The patrol is defeated': 'patrolDefeated',
  'A unit reaches the ridge': 'ridgeReached',
  'The rig is destroyed': 'rigDestroyed',
  'Every unit is lost': 'everyUnitLost',
  'The camp centre is finished': 'campDeployed',
  'The refinery is finished': 'refineryFinished',
  'The third pack is seen': 'thirdPackSeen',
  'The turrets stop during the flare': 'turretsStopped',
  'The first flare ends, and the turrets never stopped': 'flareEndedTurretsRunning',
  'The first wave of the raid sets out': 'firstWaveSetOut',
  'The first wave is seen': 'firstWaveSeen',
  'The second wave sets out': 'secondWaveSetOut',
  'The only harvester is lost': 'onlyHarvesterLost',
  'The raid is defeated': 'raidDefeated',
  'The camp is lost': 'campLost',
};

/** A further message of the entry above it, rather than one with a time of its own. */
const RIGHT_AFTER = 'Right after';

/** What the table of people says of somebody who has no place in the hub. The game doesn't tell the two apart. */
const NOT_IN_THE_HUB = ['Never shown', 'Only on the radio'];

/** The one remark that a conversation may start with, which nobody says. */
const REMARK = /^In place of a briefing, /;

const personRow = (name: string, role: string, place: string | null) =>
  `${name} | ${role} | ${place ?? 'not in the hub'}`;
const spoken = (name: string, text: string) => `${name}: ${text}`;
const radioRow = (when: string, name: string, text: string) => `${when} | ${spoken(name, text)}`;

/** Every text of a language's file, by its key, such as `arrivalFee.briefing.0`. */
export function textsByKey(file: object, before = ''): Map<string, string> {
  return new Map(
    Object.entries(file).flatMap(([name, value]: [string, unknown]) => {
      const key = before + name;
      if (typeof value === 'string') return [[key, value] as const];
      return [...textsByKey(value as object, `${key}.`)];
    }),
  );
}

/**
 * The dialogue in the game, in the parts of the document: who speaks and when from the code, and
 * the words from the English file.
 */
export function gameScript(missions: readonly MissionDialogue[], english: object): Script {
  const texts = textsByKey(english);
  const text = (key: string): string => {
    const found = texts.get(key);
    if (found === undefined) throw new Error(`There is no text "${key}"`);
    return found;
  };
  const nameOf = (who: PersonId) => PEOPLE[who].name ?? text(`people.${who}.name`);
  const line = ({ who, key }: Line) => spoken(nameOf(who), text(key));
  const script: Script = [
    [
      'People',
      (Object.keys(PEOPLE) as PersonId[]).map((who) =>
        personRow(
          nameOf(who),
          text(`people.${who}.role`),
          PEOPLE[who].inHub ? text(`people.${who}.place`) : null,
        ),
      ),
    ],
  ];
  missions.forEach(({ name, briefing, goals, radio, hub }, index) => {
    const number = index + 1;
    script.push(
      [`Mission ${number}, name`, [text(name)]],
      [`Mission ${number}, briefing`, briefing.map(line)],
      [`Mission ${number}, goals`, goals.map(({ key }) => text(key))],
      [
        `Mission ${number}, radio`,
        radio.flatMap(({ when, lines }) =>
          lines.map(({ who, key }, at) =>
            radioRow(at === 0 ? when : RIGHT_AFTER, nameOf(who), text(key)),
          ),
        ),
      ],
    );
    for (const [who, lines] of Object.entries(hub)) {
      script.push([`After mission ${number}, ${nameOf(who as PersonId)}`, lines.map(line)]);
    }
  });
  return script;
}

/** The part of the document that a line is in. */
type Place =
  | { in: 'prose' | 'mission' | 'hub' }
  | { in: 'people' | 'briefing' | 'conversation' | 'goals' | 'radio'; lines: string[] };

/** Reads a dialogue document. Throws at the first line that it doesn't understand. */
export function readDocument(text: string): Script {
  const script: Script = [];
  const names = new Set<string>();
  let place: Place = { in: 'prose' };
  /** How many missions have begun. */
  let mission = 0;
  /** The rows of the table being read, with its heading. */
  let rows = 0;

  text.split(/\r?\n/).forEach((line, index) => {
    const fail = (why: string): never => {
      throw new Error(`Dialogue document, line ${index + 1}: ${why}: "${line}"`);
    };
    const part = (name: string): string[] => {
      if (script.some(([other]) => other === name)) fail(`"${name}" is there twice`);
      const lines: string[] = [];
      script.push([name, lines]);
      return lines;
    };
    const thisMission = (number: string | undefined) => {
      if (Number(number) !== mission) fail(`this is in mission ${mission}`);
    };
    const speaker = (name: string): string =>
      names.has(name) ? name : fail(`"${name}" is not in the table of people`);
    /** The cells of a row of a table, or null for its heading and the rule under it. */
    const cells = (heading: string[]): string[] | null => {
      const found = /^\|(.*)\|$/.exec(line)?.[1]?.split('|');
      if (found?.length !== heading.length) return fail('not a row of the table');
      const trimmed = found.map((cell) => cell.trim());
      rows++;
      if (rows === 1 && trimmed.join() !== heading.join()) fail('not the heading of the table');
      if (rows === 2 && !trimmed.every((cell) => /^-+$/.test(cell))) fail('not a rule');
      return rows > 2 ? trimmed : null;
    };

    if (line.trim() === '') return;

    if (line.startsWith('#')) {
      rows = 0;
      let match: RegExpExecArray | null;
      if (index === 0 && line.startsWith('# ')) return;
      if (line === '## Writing rules') {
        place = { in: 'prose' };
      } else if (line === '## People') {
        place = { in: 'people', lines: part('People') };
      } else if ((match = /^## Mission (\d+): (.+)$/.exec(line))) {
        mission++;
        thisMission(match[1]);
        part(`Mission ${mission}, name`).push(match[2] ?? '');
        place = { in: 'mission' };
      } else if ((match = /^## Hub after mission (\d+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'hub' };
      } else if ((match = /^### Briefing before mission (\d+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'briefing', lines: part(`Mission ${mission}, briefing`) };
      } else if ((match = /^### Goals of mission (\d+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'goals', lines: part(`Mission ${mission}, goals`) };
      } else if ((match = /^### Radio in mission (\d+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'radio', lines: part(`Mission ${mission}, radio`) };
      } else if ((match = /^### (.+), after mission (\d+)$/.exec(line))) {
        thisMission(match[2]);
        const name = speaker(match[1] ?? '');
        place = { in: 'conversation', lines: part(`After mission ${mission}, ${name}`) };
      } else {
        fail('unknown heading');
      }
      return;
    }

    switch (place.in) {
      case 'prose':
        return;
      case 'people': {
        const row = cells(['Person', 'Role', 'Where in the hub']);
        if (!row) return;
        const [name = '', role = '', where = ''] = row;
        names.add(name);
        place.lines.push(personRow(name, role, NOT_IN_THE_HUB.includes(where) ? null : where));
        return;
      }
      case 'briefing':
      case 'conversation': {
        if (place.in === 'conversation' && place.lines.length === 0 && REMARK.test(line)) return;
        const match = /^- \*\*(.+?):\*\* (.+)$/.exec(line);
        if (!match) fail('not a line that somebody says');
        place.lines.push(spoken(speaker(match?.[1] ?? ''), match?.[2] ?? ''));
        return;
      }
      case 'goals': {
        const match = /^(\d+)\. (.+)$/.exec(line);
        if (Number(match?.[1]) !== place.lines.length + 1) fail('not the next goal');
        place.lines.push(match?.[2] ?? '');
        return;
      }
      case 'radio': {
        const row = cells(['When', 'Who', 'Message']);
        if (!row) return;
        const [when = '', who = '', message = ''] = row;
        const after = when === RIGHT_AFTER;
        if (after && place.lines.length === 0) fail('there is nothing for this to come after');
        const name = after ? RIGHT_AFTER : WHEN_NAMES[when];
        if (!name) fail(`no name for the time "${when}"`);
        place.lines.push(radioRow(name ?? '', speaker(who), message));
        return;
      }
      default:
        fail('nothing belongs here');
    }
  });
  return script;
}

/** What differs between the document and the game, a sentence for each line that does. */
export function differences(document: Script, game: Script): string[] {
  const found: string[] = [];
  const inGame = new Map(game);
  const inDocument = new Map(document);
  for (const [part, lines] of document) {
    const others = inGame.get(part);
    if (!others) {
      found.push(`${part}: only in the document`);
      continue;
    }
    for (let at = 0; at < Math.max(lines.length, others.length); at++) {
      if (lines[at] === others[at]) continue;
      const quoted = (line: string | undefined) => (line === undefined ? 'nothing' : `"${line}"`);
      found.push(
        `${part}, line ${at + 1}: the document has ${quoted(lines[at])}, ` +
          `the game has ${quoted(others[at])}`,
      );
    }
  }
  for (const [part] of game) {
    if (!inDocument.has(part)) found.push(`${part}: only in the game`);
  }
  const order = (script: Script, other: Map<string, string[]>) =>
    script.flatMap(([part]) => (other.has(part) ? [part] : [])).join('; ');
  if (order(document, inGame) !== order(game, inDocument)) {
    found.push(`The parts are in another order in the game: ${order(game, inDocument)}`);
  }
  return found;
}
