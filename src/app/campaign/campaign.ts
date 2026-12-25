import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { DIALOGUE, type TutorialMission } from '../../game/story/dialogue';
import type { PersonId } from '../../game/story/people';
import type { Statement } from '../../game/story/statement';
import { VALUES } from '../../game/values';
import type { CampaignSave, LoadedSave } from './save';
import { SaveStore } from './save-store';

/** The missions of the campaign, in the order in which they are played. */
const MISSIONS = Object.keys(DIALOGUE) as TutorialMission[];
const FIRST_MISSION: TutorialMission = 'arrivalFee';

/**
 * How each mission of the campaign starts. One that isn't in the game yet has none, and the
 * campaign ends before it (AC-STO-001.5).
 */
export const CAMPAIGN_SCENARIOS = new InjectionToken<Partial<Record<TutorialMission, Scenario>>>(
  'CampaignScenarios',
  {
    providedIn: 'root',
    factory: () =>
      Object.fromEntries(
        MISSIONS.flatMap((mission) => {
          const scenario = Object.values(SCENARIOS).find(({ story }) => story === mission);
          return scenario ? [[mission, scenario]] : [];
        }),
      ),
  },
);

/**
 * What the practice battle plays: the scenario named by `?scenario=name`, or the test mission. The
 * production build replaces the development scenarios with none (see `angular.json`).
 */
export function practiceScenario(search: string): Scenario {
  const name = new URLSearchParams(search).get('scenario') ?? '';
  const development = Object.hasOwn(DEV_SCENARIOS, name) ? DEV_SCENARIOS[name] : undefined;
  return development ?? TEST_MISSION;
}

/** A mission that is played. Each time it starts anew it is another object. */
export interface PlayedMission {
  at: 'mission';
  scenario: Scenario;
  /** What the player owes before it. */
  balance: number;
  /** Outside the campaign, where nothing changes the save (AC-SAV-002.4). */
  practice: boolean;
}

/** What is on the screen. A statement is a part of the mission that it ends. */
export type Place = { at: 'start' } | { at: 'briefing' } | { at: 'hub' } | PlayedMission;

/**
 * The way through the campaign (REQ-STO-001): where the player is, and where each button leads.
 * It saves on the way (AC-SAV-001.1).
 */
@Injectable({ providedIn: 'root' })
export class Campaign {
  private readonly store = inject(SaveStore);
  private readonly scenarios = inject(CAMPAIGN_SCENARIOS);
  private readonly current = signal<Place>({ at: 'start' });
  private readonly found = signal<LoadedSave | undefined>(undefined);
  /** The campaign that is played. Nothing before its first mission is won, as in a save. */
  private readonly progress = signal<CampaignSave | undefined>(undefined);
  /** Whether the briefing of mission 1 was seen to the end, for which there is no save yet. */
  private readonly firstBriefingSeen = signal(false);

  readonly place = this.current.asReadonly();
  /** The save that the start screen offers to continue. Undefined until it is loaded. */
  readonly saved = this.found.asReadonly();
  /** The mission that the save goes on with, if there is one. */
  readonly savedNext = computed(() => {
    const saved = this.found();
    return saved?.status === 'found' ? this.playable(saved.save.nextMission) : undefined;
  });
  /** The next mission, or nothing after the last one there is. */
  readonly next = computed(() => {
    const progress = this.progress();
    return this.playable(progress ? progress.nextMission : FIRST_MISSION);
  });
  /** The mission that was won last, which people in the hub talk about. */
  readonly lastWon = computed(() => this.progress()?.statements.at(-1)?.mission);
  /** Whether the next mission can start without its briefing (AC-HUB-003.2). */
  readonly briefingSeen = computed(() => this.progress()?.briefingSeen ?? this.firstBriefingSeen());

  /** What the player owes, after the last statement. */
  readonly balance = computed(
    () => this.progress()?.statements.at(-1)?.newBalance ?? VALUES.statements.openingBalance,
  );
  /** Whose conversations were read to the end since the last mission (AC-HUB-002.2). */
  readonly conversationsRead = computed(() => this.progress()?.conversationsRead ?? []);

  constructor() {
    this.toStart();
  }

  /** Leads to the start screen, which offers what is saved now, also by another tab. */
  toStart(): void {
    this.current.set({ at: 'start' });
    this.found.set(undefined);
    void this.store.load().then((loaded) => this.found.set(loaded));
  }

  /** Leads to the briefing of mission 1. A save stays until that is won (AC-SAV-002.3). */
  startNew(): void {
    this.progress.set(undefined);
    this.firstBriefingSeen.set(false);
    this.current.set({ at: 'briefing' });
  }

  /** Leads to the hub of the saved campaign (AC-SAV-002.2). */
  resume(): void {
    const saved = this.found();
    if (saved?.status !== 'found') return;
    this.progress.set(saved.save);
    this.current.set({ at: 'hub' });
  }

  practise(scenario: Scenario): void {
    const balance = VALUES.statements.openingBalance;
    this.current.set({ at: 'mission', scenario, balance, practice: true });
  }

  /** Starts the next mission, for a player who has seen its briefing to the end. */
  startMission(): void {
    const mission = this.next();
    const scenario = mission && this.scenarios[mission];
    if (!scenario) return;
    this.firstBriefingSeen.set(true);
    const progress = this.progress();
    if (progress && !progress.briefingSeen) this.save({ ...progress, briefingSeen: true });
    this.current.set({ at: 'mission', scenario, balance: this.balance(), practice: false });
  }

  /** A conversation in the hub was read to the end. */
  talked(person: PersonId): void {
    const progress = this.progress();
    if (!progress || progress.conversationsRead.includes(person)) return;
    this.save({ ...progress, conversationsRead: [...progress.conversationsRead, person] });
  }

  /** The mission that is played was won. */
  won(statement: Statement): void {
    const place = this.current();
    if (place.at !== 'mission' || place.practice) return;
    this.save({
      nextMission: MISSIONS[MISSIONS.indexOf(statement.mission) + 1] ?? null,
      statements: [...(this.progress()?.statements ?? []), statement],
      conversationsRead: [],
      briefingSeen: false,
    });
  }

  /** Starts the mission that is played anew. */
  restart(): void {
    const place = this.current();
    if (place.at === 'mission') this.current.set({ ...place });
  }

  /**
   * Leaves the mission, whether it was won, lost or neither (AC-STO-001.2 to 001.4). The hub is
   * open once mission 1 is won.
   */
  leaveMission(): void {
    const place = this.current();
    if (place.at !== 'mission') return;
    if (place.practice) this.toStart();
    else this.current.set({ at: this.progress() ? 'hub' : 'briefing' });
  }

  private playable(mission: TutorialMission | null): TutorialMission | undefined {
    return mission && this.scenarios[mission] ? mission : undefined;
  }

  private save(progress: CampaignSave): void {
    this.progress.set(progress);
    // Never rejects, and tells the player itself if the browser refuses.
    void this.store.save(progress);
  }
}
