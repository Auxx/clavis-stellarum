import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { secondsToTicks } from '../../game/clock';
import { applyCommands, type Command } from '../../game/commands';
import { createMission, type MissionState } from '../../game/mission';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from '../../game/scenarios/hostile-takeover';
import type { Scenario } from '../../game/scenarios/scenario';
import {
  DIALOGUE,
  type MissionDialogue,
  type RadioEntry,
  type StoryKey,
} from '../../game/story/dialogue';
import { SCRIPTS } from '../../game/story/script';
import { happened, type Trigger } from '../../game/story/triggers';
import { runTicks } from '../../game/testing/run-ticks';
import { missionWithScript } from '../../game/testing/story';
import { createUnit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { Notifications } from '../hud/notifications';
import { Texts } from '../i18n/texts';
import { Radio, radioOf, readingMs } from './radio';

/** Three seconds, and 0.06 more for each of the five characters. */
const READ_MS = 3300;

/** Says the words of the tests themselves, which stand in place of the keys. */
const WORDS: Pick<Texts, 'text'> = { text: (key) => key };

const says = (when: string, ...texts: string[]): RadioEntry => ({
  when,
  lines: texts.map((text) => ({ who: 'dietz', key: text as StoryKey })),
});
const at = (name: string, tick: number): Trigger => ({ name, when: (state) => state.tick >= tick });

describe('Radio (REQ-STO-002)', () => {
  afterEach(() => {
    delete SCRIPTS['test'];
  });

  function setUp(
    entries: RadioEntry[],
    triggers: Trigger[] = [],
    {
      endAt = Infinity,
      lost = () => false,
      texts = WORDS,
    }: { endAt?: number; lost?: Trigger['when']; texts?: Pick<Texts, 'text'> } = {},
  ) {
    const state: MissionState = missionWithScript({
      goals: [[{ id: 'goal', done: ({ tick }) => tick >= endAt }]],
      triggers,
      lost,
    });
    const notifications = new Notifications();
    const sent: Command[] = [];
    const radio = new Radio(state, entries, notifications, texts, (command) => sent.push(command));
    return {
      state,
      radio,
      notifications,
      sent,
      /** Runs one tick at a time, as the frame loop does. */
      run: (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
          runTicks(state, 1);
          radio.afterTick();
        }
      },
      /** Lets real time pass, in short frames. The first one only shows what is new. */
      wait: (ms: number, readable = true) => {
        notifications.update(0, readable);
        for (let left = ms; left > 0; left -= 100) {
          notifications.update(Math.min(100, left), readable);
        }
      },
      shown: () => notifications.current().map(({ text }) => text),
    };
  }

  it('sends the messages of what happened, by name, as from the one who speaks', () => {
    const { run, shown, notifications } = setUp(
      [says('other', 'wrong'), says('it', 'right')],
      [at('it', 2)],
    );
    run(1);
    expect(shown()).toEqual([]);
    run(1);
    expect(notifications.current()).toMatchObject([
      { urgency: 'info', who: 'dietz', title: 'Anselm Dietz', text: 'right' },
    ]);
  });

  it('sends each at most once, also when it happens twice (AC-STO-002.5)', () => {
    const { state, radio, run, wait, shown } = setUp([says('it', 'first')], [at('it', 1)]);
    run(1);
    // Again in the same tick, and again after it was read.
    state.events.push({ type: 'happened', name: 'it' });
    radio.afterTick();
    wait(READ_MS);
    expect(shown()).toEqual([]);
    radio.afterTick();
    expect(shown()).toEqual([]);
    expect(radio.sent()).toHaveLength(1);
  });

  it('takes 3 seconds and 0.06 for each character to read (AC-STO-002.4)', () => {
    expect(readingMs('x'.repeat(50))).toBeCloseTo(6000);
  });

  it('shows a longer translation for longer (AC-STO-002.4)', () => {
    const transloco = TestBed.inject(TranslocoService);
    transloco.setAvailableLangs(['en', 'pl']);
    transloco.setTranslation({ arrivalFee: { radio: { it: { 0: 'x'.repeat(50) } } } }, 'pl');
    transloco.setTranslation({ arrivalFee: { radio: { it: { 0: 'short' } } } }, 'en');
    const texts = TestBed.inject(Texts);
    const shownFor = (language: string) => {
      transloco.setActiveLang(language);
      const lines = [{ who: 'dietz', key: 'arrivalFee.radio.it.0' }] as const;
      const { run, wait, shown } = setUp([{ when: 'it', lines }], [at('it', 1)], { texts });
      run(1);
      let ms = 0;
      for (wait(0); shown().length > 0; ms += 100) wait(100);
      return ms;
    };
    expect(shownFor('en')).toBe(READ_MS);
    expect(shownFor('pl')).toBe(6000);
  });

  it('sends the next one after the time to read the one before (AC-STO-002.3)', () => {
    const { run, wait, shown } = setUp(
      [says('a', 'one a', 'two a'), says('b', 'one b')],
      [at('a', 1), at('b', 2)],
    );
    run(2);
    wait(READ_MS - 1);
    expect(shown()).toEqual(['one a']);
    wait(1);
    expect(shown()).toEqual(['two a']);
    wait(READ_MS);
    expect(shown()).toEqual(['one b']);
    wait(READ_MS);
    expect(shown()).toEqual([]);
  });

  it('waits while the player cannot read (AC-STO-002.4)', () => {
    const { run, wait, shown } = setUp([says('it', 'first', 'later')], [at('it', 1)]);
    run(1);
    wait(READ_MS - 100);
    wait(60_000, false);
    expect(shown()).toEqual(['first']);
    wait(100);
    expect(shown()).toEqual(['later']);
  });

  it('sends the next one at once when one is dismissed', () => {
    const { run, notifications, shown } = setUp([says('it', 'first', 'later')], [at('it', 1)]);
    run(1);
    notifications.withdraw(notifications.current()[0]?.id ?? 0);
    expect(shown()).toEqual(['later']);
  });

  it('drops one that is too late when its turn comes, and sends those after it (AC-STO-002.5)', () => {
    const { radio, run, wait, shown } = setUp(
      [
        says('it', 'first'),
        { ...says('flare', 'flare', 'shade'), tooLate: happened('started') },
        says('last', 'after'),
      ],
      [at('it', 1), at('flare', 2), at('last', 3), at('started', 4)],
    );
    run(4);
    wait(READ_MS);
    expect(shown()).toEqual(['after']);
    expect(radio.sent().map(({ key }) => key)).toEqual(['first', 'after']);
  });

  it('sends one that is in time', () => {
    const { run, wait, shown } = setUp(
      [says('it', 'first'), { ...says('flare', 'flare'), tooLate: happened('started') }],
      [at('it', 1), at('flare', 2), at('started', 4)],
    );
    run(3);
    wait(READ_MS);
    expect(shown()).toEqual(['flare']);
  });

  it('keeps what was sent with its time in the mission, but not what still waits', () => {
    const { radio, run, wait } = setUp([says('it', 'one', 'two', 'three')], [at('it', 2)]);
    run(5);
    wait(READ_MS);
    expect(radio.sent()).toEqual([
      { who: 'dietz', key: 'one', tick: 2 },
      { who: 'dietz', key: 'two', tick: 5 },
    ]);
  });

  it('keeps a message that was dismissed, and sends the next', () => {
    const { radio, run, notifications } = setUp([says('it', 'one', 'two')], [at('it', 1)]);
    run(1);
    const [first] = notifications.current();
    if (first) notifications.withdraw(first.id);
    expect(radio.sent().map(({ key }) => key)).toEqual(['one', 'two']);
  });

  it('has people go on talking when every unit is lost (AC-STO-002.8)', () => {
    const { state, run, shown } = setUp([says('it', 'still here')], [at('it', 3)]);
    createUnit(state, 'rifleInfantry', 'blue', 10.5, 10.5);
    run(1);
    for (const unit of state.units) unit.health = 0;
    run(2);
    expect(state.units).toEqual([]);
    expect(shown()).toEqual(['still here']);
  });

  it('lets a player win who never reads a message (AC-STO-002.7)', () => {
    const { state, run, wait, shown } = setUp([says('it', 'first', 'later')], [at('it', 1)], {
      endAt: 2,
    });
    run(2);
    wait(60_000, false);
    run(secondsToTicks(VALUES.story.lastWords));
    expect(shown()).toEqual(['first']);
    expect(state.result?.outcome).toBe('won');
  });

  /** How long it takes to read what is said when a goal is done. */
  const readingAt = ({ radio }: MissionDialogue, goal: string | undefined) => {
    const texts = TestBed.inject(Texts);
    const lines = radio.find(({ when }) => when === goal)?.lines ?? [];
    return lines.reduce((sum, { key }) => sum + readingMs(texts.text(key)), 0);
  };

  it.each(Object.entries(DIALOGUE))(
    'leaves time to read what is said after the last goal: %s (D-34.8)',
    (name, dialogue) => {
      const ms = readingAt(dialogue, dialogue.goals.at(-1)?.id);
      expect(ms).toBeGreaterThan(0);
      expect(ms).toBeLessThan((SCRIPTS[name]?.lastWords ?? VALUES.story.lastWords) * 1000);
    },
  );

  it('leaves time for what is said when the city gives up too, if its ruins are searched at once', () => {
    const texts = TestBed.inject(Texts);
    const { shockTreatment } = DIALOGUE;
    const goals = ['headOfficeDestroyed', 'ruinsSearched'];
    const ms = goals.reduce((sum, goal) => sum + readingAt(shockTreatment, goal), 0);
    // Whatever is being said at that moment is said to its end first.
    const lines = shockTreatment.radio.flatMap((entry) => entry.lines);
    const longest = Math.max(...lines.map(({ key }) => readingMs(texts.text(key))));
    expect(ms + longest).toBeLessThan((SCRIPTS['shockTreatment']?.lastWords ?? 0) * 1000);
  });

  describe('after the last goal (D-34.8)', () => {
    it('says that all was heard once the last message was read', () => {
      const { run, wait, sent } = setUp([says('goal', 'first', 'later')], [], { endAt: 2 });
      run(3);
      wait(READ_MS);
      expect(sent).toEqual([]);
      wait(READ_MS);
      expect(sent).toEqual([{ type: 'storyHeard' }]);
      run(3);
      expect(sent).toHaveLength(1);
    });

    it('says so at once when nothing is said, but not before the goal is done', () => {
      const { state, run, sent } = setUp([], [], { endAt: 2 });
      run(1);
      expect(sent).toEqual([]);
      run(1);
      expect(sent).toEqual([{ type: 'storyHeard' }]);
      applyCommands(state, sent);
      run(1);
      expect(state.result?.outcome).toBe('won');
    });

    it('says so when the messages are dismissed early', () => {
      const { run, notifications, sent } = setUp([says('goal', 'first', 'later')], [], {
        endAt: 1,
      });
      run(1);
      for (let i = 0; i < 2; i++) notifications.withdraw(notifications.current()[0]?.id ?? 0);
      expect(notifications.current()).toEqual([]);
      expect(sent).toEqual([{ type: 'storyHeard' }]);
    });

    it('says so when the last message is dropped', () => {
      const { run, sent } = setUp([{ ...says('goal', 'first'), tooLate: () => true }], [], {
        endAt: 1,
      });
      run(1);
      expect(sent).toEqual([{ type: 'storyHeard' }]);
    });
  });

  describe('when the mission is lost', () => {
    const LOSSES: RadioEntry[] = [
      says('it', 'first', 'later'),
      { ...says('rig', 'rig gone'), onLoss: true },
      { ...says('units', 'units gone'), onLoss: true },
    ];

    it('gives its message to the result, past the queue', () => {
      const { radio, run, wait, shown } = setUp(LOSSES, [at('it', 1), at('units', 3)], {
        lost: happened('units'),
      });
      run(2);
      expect(radio.lossMessage()).toBeUndefined();
      run(1);
      expect(radio.lossMessage()).toEqual({ who: 'dietz', key: 'units gone' });
      // Nor does anything else come any more.
      wait(READ_MS);
      expect(shown()).toEqual([]);
      expect(radio.sent().map(({ key }) => key)).toEqual(['first']);
    });

    it.each([
      ['rig', 'units'],
      ['units', 'rig'],
    ])('has the one that happened last: %s, then %s', (first, last) => {
      const { radio, run } = setUp(LOSSES, [at(first, 1), at(last, 3)], { lost: happened(last) });
      run(3);
      expect(radio.lossMessage()?.key).toBe(`${last} gone`);
    });

    it('says nothing of it in a mission that goes on or is won', () => {
      const { state, radio, run, shown } = setUp(LOSSES, [at('units', 2)], { endAt: 1 });
      run(2);
      expect(shown()).toEqual([]);
      applyCommands(state, [{ type: 'storyHeard' }]);
      run(1);
      expect(state.result?.outcome).toBe('won');
      expect(radio.lossMessage()).toBeUndefined();
    });
  });

  it('finds what is said in a mission by the name of its script', () => {
    const { state } = setUp([]);
    expect(radioOf(state)).toEqual([]);
    if (state.story) state.story.script = 'foundation';
    expect(radioOf(state)[0]).toMatchObject({ when: 'missionStarted' });
    state.story = null;
    expect(radioOf(state)).toEqual([]);
  });

  it('finds what is said in the harder version, where that differs (REQ-WAR-009)', () => {
    const firstOf = (scenario: Scenario) =>
      radioOf(createMission({ scenario, seed: 1 })).find(({ when }) => when === 'beastSeen')
        ?.lines[0]?.key;
    expect(firstOf(HOSTILE_TAKEOVER)).toBe('hostileTakeover.radio.beastSeen.0');
    expect(firstOf(HOSTILE_TAKEOVER_HARDER)).toBe('hostileTakeover.harderRadio.beastSeen.0');
  });
});
