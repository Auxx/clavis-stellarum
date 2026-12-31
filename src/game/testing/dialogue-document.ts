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
/** Those that mean something else in another mission, or are only in one, by the mission's name. */
const OWN_WHEN_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'The hot edge': {
    'The first camp centre is finished': 'campDeployed',
    'Goal 2 is done': 'barracksAndFactoryBuilt',
    'The first flare on the way is announced': 'firstFlareAnnounced',
    'The first flare on the way starts, and a unit is in the open': 'firstFlareStartedUnitInOpen',
    'The first flare on the way ends': 'firstFlareEnded',
    'The outpost is seen': 'outpostSeen',
    'The outpost fires at a unit, or is fired at': 'outpostFought',
    "All of the outpost's guards are destroyed": 'outpostGuardsDestroyed',
    'A held shelter is seen _(harder)_': 'heldShelterSeen',
    'Both held shelters are taken _(harder)_': 'heldSheltersTaken',
    'The mobile camp is destroyed before it deploys': 'secondCampLost',
    'A mobile camp reaches the east site': 'siteReached',
    'The second camp centre is finished': 'secondCampDeployed',
    'The first wave sets out': 'firstWaveSetOut',
    'A camp centre is lost during goal 5': 'campCentreLost',
  },
  'The dark edge': {
    'The camp centre is finished out of reach of the ice': 'campTooFar',
    'The camp centre is finished in reach of the ice': 'campDeployed',
    'A slab is seen': 'slabSeen',
    'A slab is provoked': 'slabProvoked',
    "El Mandato's pump is seen _(harder)_": 'enemyPumpSeen',
    'A pump is hijacked _(harder)_': 'pumpHijacked',
    'Goal 2 is done': 'iceCleared',
    'The first pump is finished': 'firstPumpFinished',
    'The first pack that goes for the pumps is seen': 'pumpPackSeen',
    'A pump is lost before three stand': 'pumpLost',
    'Goal 3 is done': 'pumpsBuilt',
    'A raid from the outpost sets out _(harder)_': 'firstRaidSetOut',
    'The outpost is seen': 'outpostSeen',
    'The outpost is attacked': 'outpostAttacked',
    "The outpost's camp centre is destroyed": 'outpostCentreDestroyed',
    'Goal 4 is done': 'outpostDestroyed',
  },
  Collateral: {
    'The first raid at the camp sets out': 'firstRaidSetOut',
    'The vehicle factory is finished': 'factoryBuilt',
    'The tower is seen': 'towerSeen',
    'A guard near the tower is destroyed': 'guardLostAtTower',
    'The last repair bot is lost before the hijacking': 'lastBotLost',
    'A repair bot starts to hijack the tower': 'hijackStarted',
    'Goal 3 is done': 'towerHijacked',
    'The second wave is seen': 'secondWaveSeen',
    'Half of the time is over': 'holdHalfway',
    'The tower has less than half its health': 'towerWeak',
    'The third wave is seen': 'thirdWaveSeen',
    'Goal 4 is done': 'towerHeld',
    'The tower is destroyed': 'towerDestroyed',
  },
  'Collateral, when it comes back': {
    'A patrol is seen': 'patrolSeen',
    'A deployed mech is seen': 'mechSeen',
    'The first deployed mech is destroyed': 'mechDestroyed',
  },
  'Mission 6': {
    'The vehicle factory is finished': 'newMeansOffered',
  },
  'Mission 7': {
    'The vehicle factory is finished': 'shieldCarrierOffered',
  },
  'Hostile takeover': {
    'The vehicle factory is finished': 'factoryBuilt',
    'The first raid sets out': 'firstRaidSetOut',
    'A tamed beast is seen': 'beastSeen',
    "A unit of Shinsei's heals in sight": 'healingSeen',
    'The gene clinic is seen': 'clinicSeen',
    'A mutated unit is seen': 'mutantSeen',
    'Shinsei lose the gene clinic': 'clinicLost',
    'The first pump is hijacked': 'firstPumpHijacked',
    'A pump is lost before three are held': 'pumpLost',
    'The last repair bot is lost before three are held': 'lastBotLost',
    "Shinsei's camp centre is destroyed": 'shinseiCentreDestroyed',
    'Goal 3 is done': 'pumpsTaken',
    'The camp centre is lost during goal 4': 'campCentreLost',
    'Goal 4 is done': 'counterAttackBeaten',
  },
  'Mission 9': {
    'The city is seen': 'citySeen',
    "Shinsei's radar is seen": 'radarSeen',
    'Shinsei lose the radar': 'radarLost',
    'The chimera is seen': 'chimeraSeen',
    'The head office has less than half its health': 'headOfficeWeak',
    'The city gives up': 'headOfficeDestroyed',
    'The ruins are searched': 'ruinsSearched',
  },
  'Shock treatment': {
    'The first raid sets out': 'firstRaidSetOut',
    'A unit reaches a shelter near the city before the first great flare': 'waitingPlaceReached',
    'The first great flare is announced': 'firstFlareAnnounced',
    'The raid with the first great flare sets out': 'firstFlareRaidSetOut',
    'The first great flare starts': 'firstFlareStarted',
    'The first great flare ends': 'firstFlareEnded',
    'The second great flare is announced': 'secondFlareAnnounced',
    'The camp centre is lost': 'campCentreLost',
  },
  'Hostile takeover, when it comes back': {
    'A tamed beast is seen': 'beastSeen',
    "A unit of Shinsei's heals in sight": 'healingSeen',
    'A mutated unit is seen': 'mutantSeen',
    'The first gene clinic is lost, and others are left': 'firstClinicLost',
    'The gene clinic in the camp is lost': 'campClinicLost',
  },
  'Asset recovery': {
    'The first settlement is seen': 'firstSettlementSeen',
    "A settlement gets a mark because it isn't found": 'settlementsTraced',
    'The first raid sets out': 'firstRaidSetOut',
    'Goal 2 is done': 'settlementsFound',
    'The first group comes over to the player': 'firstGroupJoined',
    'Units set out for a group for the first time': 'pursuersSetOut',
    'A group goes back to Shinsei for the first time': 'groupTakenBack',
    'The first group is safe': 'firstGroupSafe',
    'The second group is safe': 'secondGroupSafe',
    "Shinsei's barracks is destroyed": 'barracksLost',
    'The camp centre is lost during goal 3': 'centreLostBringingBack',
    'Goal 3 is done': 'groupsBack',
    'The last attack is seen': 'lastAttackSeen',
    'The camp centre is lost during goal 4': 'centreLostDefending',
    'Goal 4 is done': 'lastAttackBeaten',
    // Only when it comes back.
    'A group is alone for the first time': 'groupAlone',
    'The chimera is seen': 'chimeraSeen',
  },
  'The big strike': {
    'The deposit is seen': 'depositSeen',
    'Goal 2 is done': 'rigBuilt',
    'The first attack sets out, at 10%': 'firstAttackSetOut',
    'The first pack for the fuel rigs is seen': 'firstRigPackSeen',
    'The second attack sets out, at 30%': 'secondAttackSetOut',
    'Wildlife and Shinsei fight in sight': 'wildlifeFought',
    'The second pack for the fuel rigs is seen': 'secondRigPackSeen',
    'The third attack sets out, at 50%': 'thirdAttackSetOut',
    'The fourth attack sets out, at 70%': 'fourthAttackSetOut',
    'The last packs for the fuel rigs are seen': 'lastRigPacksSeen',
    'A fuel rig is lost before the deposit is empty': 'rigLost',
    'The camp centre is lost': 'campCentreLost',
    'Goal 3 is done': 'depositDrained',
    'The chimera is seen': 'chimeraSeen',
    'Goal 4 is done': 'lastAttackBeaten',
  },
  'Short supply': {
    'The first raid sets out': 'firstRaidSetOut',
    'A patrol is seen': 'patrolSeen',
    'A harvester is destroyed while the vehicle factory stands': 'harvesterLost',
    'The first refinery is destroyed': 'refineryDestroyed',
    'The first refinery is hijacked': 'refineryHijacked',
    'The first smaller raid sets out': 'smallerRaidSetOut',
    'The vehicle factory is lost during goal 2': 'factoryLost',
    'Goal 2 is done, and harvesters are left': 'harvestersFled',
    'Goal 2 is done, and only the vehicle factory is left': 'onlyFactoryLeft',
    "Shinsei's camp is seen": 'campSeen',
    'The camp centre is lost': 'campCentreLost',
    'Goal 3 is done': 'suppliesCut',
  },
  'Through the gardens': {
    'The first pack that goes for a harvester is seen': 'firstPackSeen',
    'A slab is seen': 'slabSeen',
    'The first garden is seen': 'gardenSeen',
    'The first raid sets out': 'firstRaidSetOut',
    'Guards fall back for the first time': 'guardsFellBack',
    'The first gene clinic of a garden is lost before the garden is taken': 'clinicLostFirst',
    'The first garden is taken': 'oneGardenTaken',
    'The second garden is taken': 'twoGardensTaken',
    'Shinsei lose the barracks': 'barracksLost',
    'The third garden is taken': 'gardensTaken',
    'The city loses a fuel plant': 'plantLost',
    'A camp centre is lost while another one stands': 'campCentreLost',
  },
  'Run on the bank': {
    'Goal 1 is done': 'cityPrepared',
    'A tamed beast is seen': 'beastSeen',
    "A unit of Shinsei's heals in sight": 'healingSeen',
    'The third wave sets out': 'thirdWaveSetOut',
    'The fourth wave sets out': 'fourthWaveSetOut',
    'The fifth wave sets out': 'fifthWaveSetOut',
    'The chimera is seen': 'chimeraSeen',
    'The first hub building is destroyed': 'hubBuildingLost',
    'The camp centre is lost': 'campCentreLost',
    'The Dispatch tower has less than half its health': 'towerWeak',
    'Goal 2 is done': 'cityHeld',
    'The Dispatch tower is destroyed': 'towerDestroyed',
  },
  'Run on the bank, when it comes back': {
    'A tamed beast is seen': 'beastSeen',
    "A unit of Shinsei's heals in sight": 'healingSeen',
    'The third wave sets out': 'thirdWaveSetOut',
    'The fourth wave sets out': 'fourthWaveSetOut',
    'The fifth wave sets out': 'fifthWaveSetOut',
    'The sixth wave sets out': 'sixthWaveSetOut',
    'The second chimera is seen': 'secondChimeraSeen',
  },
};

/** A further message of the entry above it, rather than one with a time of its own. */
const RIGHT_AFTER = 'Right after';

/** What the table of people says of somebody who has no place in the hub. The game doesn't tell the two apart. */
const NOT_IN_THE_HUB = ['Never shown', 'Only on the radio'];

/** The remarks that a conversation may start with, which nobody says. */
const REMARK = /^In place of a briefing, |^He says this before /;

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

/** What a document calls a mission: by its number in the tutorial, and by its name after that. */
type Labelled = readonly [label: string, mission: MissionDialogue];

/** The missions of the tutorial, as its document calls them. */
export const numbered = (missions: readonly MissionDialogue[]): Labelled[] =>
  missions.map((mission, index) => [`Mission ${index + 1}`, mission]);

/**
 * The dialogue in the game, in the parts of the document: who speaks and when from the code, and
 * the words from the English file. With `people`, also the table of them.
 */
export function gameScript(
  missions: readonly Labelled[],
  english: object,
  { people }: { people?: readonly PersonId[] } = {},
): Script {
  const texts = textsByKey(english);
  const text = (key: string): string => {
    const found = texts.get(key);
    if (found === undefined) throw new Error(`There is no text "${key}"`);
    return found;
  };
  const nameOf = (who: PersonId) => PEOPLE[who].name ?? text(`people.${who}.name`);
  const line = ({ who, key }: Line) => spoken(nameOf(who), text(key));
  const script: Script = [];
  if (people) {
    script.push([
      'People',
      people.map((who) =>
        personRow(
          nameOf(who),
          text(`people.${who}.role`),
          PEOPLE[who].inHub ? text(`people.${who}.place`) : null,
        ),
      ),
    ]);
  }
  for (const [label, { name, briefing, harderBriefing, goals, radio, hub }] of missions) {
    script.push([`${label}, name`, [text(name)]], [`${label}, briefing`, briefing.map(line)]);
    if (harderBriefing) script.push([`${label}, harder briefing`, harderBriefing.map(line)]);
    script.push(
      [`${label}, goals`, goals.map(({ key }) => text(key))],
      [
        `${label}, radio`,
        radio.flatMap(({ when, lines }) =>
          lines.map(({ who, key }, at) =>
            radioRow(at === 0 ? when : RIGHT_AFTER, nameOf(who), text(key)),
          ),
        ),
      ],
    );
    for (const [who, lines] of Object.entries(hub)) {
      script.push([`${label}, after it, ${nameOf(who as PersonId)}`, lines.map(line)]);
    }
  }
  return script;
}

/** The part of the document that a line is in. */
type Place =
  | { in: 'prose' | 'mission' | 'hub' | 'bar' }
  | { in: 'people' | 'briefing' | 'conversation' | 'goals' | 'radio'; lines: string[] };

interface ReadOptions {
  /** The names of people who are in the table of another document. */
  known?: readonly string[];
  /**
   * The missions that aren't in the game yet, whose chapters are passed over, by what the document calls
   * them in `Hub after ...`.
   */
  notYet?: readonly string[];
}

/** Reads a dialogue document. Throws at the first line that it doesn't understand. */
export function readDocument(text: string, { known = [], notYet = [] }: ReadOptions = {}): Script {
  const script: Script = [];
  const names = new Set<string>(known);
  let place: Place = { in: 'prose' };
  /** How many missions have begun that have a number. */
  let mission = 0;
  /** What the document calls the mission that it is at, such as `mission 2` or `The hot edge`. */
  let called = '';
  /** The same at the start of the name of a part. */
  let label = '';
  /** Which of `OWN_WHEN_NAMES` counts, if not those of the mission's name. */
  let times = '';
  /** The labels of the missions with a name or shared by several that have begun, whose hub can come much later. */
  const begun = new Map<string, string>();
  /** Whether the chapter is one of `notYet`. */
  let passing = false;
  /** Whether the lines being read are a remark on the conversation below them. */
  let remark = false;
  /** Whether a radio table may have something said about it above. */
  let introduced = false;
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
    const thisMission = (name: string | undefined) => {
      if (name !== called) fail(`this is in ${called || 'no mission'}`);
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
      remark = false;
      let match: RegExpExecArray | null;
      if (index === 0 && line.startsWith('# ')) return;
      if (line.startsWith('## ')) {
        passing = notYet.some((name) =>
          ['', 'Hub after ', 'Bar after '].some((before) => line === `## ${before}${name}`),
        );
        place = { in: 'prose' };
        times = '';
      }
      if (passing) return;
      if (line === '## Writing rules' || line === '## How it fits together') {
        place = { in: 'prose' };
      } else if (line === '## People') {
        place = { in: 'people', lines: part('People') };
      } else if ((match = /^## Mission (\d+): (.+)$/.exec(line))) {
        mission++;
        if (Number(match[1]) !== mission) fail(`this should be mission ${mission}`);
        called = `mission ${mission}`;
        label = `Mission ${mission}`;
        part(`${label}, name`).push(match[2] ?? '');
        place = { in: 'mission' };
      } else if ((match = /^## Mission (\d+), whichever it is$/.exec(line))) {
        // What is new by the number of the mission (D-58.2).
        called = `mission ${match[1]}`;
        label = times = `Mission ${match[1]}`;
        begun.set(called, label);
        place = { in: 'prose' };
      } else if ((match = /^### Opening before (.+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'briefing', lines: part(`${label}, opening`) };
      } else if ((match = /^## Hub after (.+)$/.exec(line))) {
        const before = begun.get(match[1] ?? '');
        if (before) {
          called = match[1] ?? '';
          label = before;
        }
        thisMission(match[1]);
        place = { in: 'hub' };
      } else if ((match = /^### Briefing before (.+?)(, when it comes back)?$/.exec(line))) {
        thisMission(match[1]);
        place = {
          in: 'briefing',
          lines: part(`${label}, ${match[2] ? 'harder briefing' : 'briefing'}`),
        };
      } else if ((match = /^### Goals of (.+)$/.exec(line))) {
        thisMission(match[1]);
        place = { in: 'goals', lines: part(`${label}, goals`) };
      } else if ((match = /^### Radio in (.+?)(, when it comes back)?$/.exec(line))) {
        thisMission(match[1]);
        introduced = times !== '' || match[2] !== undefined;
        place = { in: 'radio', lines: part(`${label}, ${match[2] ? 'harder radio' : 'radio'}`) };
      } else if (
        /^## Bar after mission(s 4 and 5| 6|s 7 and 8| 9)$/.test(line) ||
        line === '## A damaged building' ||
        line === '## Rebuilding'
      ) {
        called = '';
        place = { in: 'bar' };
      } else if ((match = /^### (.+), while a building is damaged$/.exec(line))) {
        place = { in: 'conversation', lines: part(`Damage, ${speaker(match[1] ?? '')}`) };
      } else if ((match = /^### (.+), while a building is rebuilt$/.exec(line))) {
        place = { in: 'conversation', lines: part(`Rebuilding, ${speaker(match[1] ?? '')}`) };
      } else if ((match = /^### (.+), after (.+)$/.exec(line))) {
        // At the bar, the conversations after several missions are in one chapter.
        if (!called && notYet.includes(match[2] ?? '')) {
          place = { in: 'prose' };
          return;
        }
        if (called) thisMission(match[2]);
        else label = match[2] ?? '';
        const name = speaker(match[1] ?? '');
        place = { in: 'conversation', lines: part(`${label}, after it, ${name}`) };
      } else if ((match = /^## (.+), when it comes back$/.exec(line))) {
        // Only what is new in the harder version of a mission of another document.
        called = label = match[1] ?? '';
        times = `${label}, when it comes back`;
        place = { in: 'mission' };
      } else if (
        (match = /^## (.+)$/.exec(line)) &&
        Object.hasOwn(OWN_WHEN_NAMES, match[1] ?? '')
      ) {
        called = label = match[1] ?? '';
        begun.set(called, label);
        part(`${label}, name`).push(label);
        place = { in: 'mission' };
      } else {
        fail('unknown heading');
      }
      return;
    }

    switch (place.in) {
      case 'prose':
      case 'bar':
        return;
      case 'people': {
        // What is said about the table, above or below it.
        if (!line.startsWith('|')) return;
        const row = cells(['Person', 'Role', 'Where in the hub']);
        if (!row) return;
        const [name = '', role = '', where = ''] = row;
        names.add(name);
        place.lines.push(personRow(name, role, NOT_IN_THE_HUB.includes(where) ? null : where));
        return;
      }
      case 'briefing':
      case 'conversation': {
        if (place.in === 'conversation' && place.lines.length === 0) {
          remark = REMARK.test(line) || (remark && !line.startsWith('- '));
          if (remark) return;
        }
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
        // What is said above the table about a mission that comes back.
        if (introduced && rows === 0 && !line.startsWith('|')) return;
        const row = cells(['When', 'Who', 'Message']);
        if (!row) return;
        const [when = '', who = '', message = ''] = row;
        const after = when === RIGHT_AFTER;
        if (after && place.lines.length === 0) fail('there is nothing for this to come after');
        const name = after
          ? RIGHT_AFTER
          : (OWN_WHEN_NAMES[times || label]?.[when] ?? WHEN_NAMES[when]);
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
