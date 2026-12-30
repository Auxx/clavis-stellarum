import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import type { Bonus } from '../../game/bonuses';
import {
  type CampaignMission,
  earliestNumberOf,
  missionsAfter,
  type OfferedMission,
} from '../../game/campaign/missions';
import {
  bonusesOf,
  buildingAtRiskOf,
  hasInformant,
  boostsOf,
  type HubBuilding,
  type MiniGame,
  NO_OFFERS,
  offersOf,
  type Research,
  standingBuildingsOf,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withRebuild,
  withResearch,
  withUpgrade,
} from '../../game/campaign/visit';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { type Forces, forcesOf } from '../../game/campaign/forces';
import type { PersonId } from '../../game/story/people';
import { VALUES } from '../../game/values';
import { type CampaignSave, type LoadedSave, NEW_SAVE, type SavedStatement } from './save';
import { SaveStore } from './save-store';

/**
 * The scenarios in which the campaign finds its missions, by their `story` and whether they are the
 * `harder` version. A mission without one isn't in the game yet and isn't offered. If none is
 * left, the campaign ends before it (AC-STO-001.5).
 */
export const CAMPAIGN_SCENARIOS = new InjectionToken<readonly Scenario[]>('CampaignScenarios', {
  providedIn: 'root',
  factory: () => Object.values(SCENARIOS),
});

/** A mission that is played. Each time it starts anew it is another object. */
export interface PlayedMission {
  at: 'mission';
  scenario: Scenario;
  /** Which mission of the campaign it is, for what is new by that. Null for what isn't one. */
  missionNumber: number | null;
  /** What the player owes before it. */
  balance: number;
  /**
   * The player's research and boost. Undefined for a practice battle (AC-HUB-006.5) and a
   * development scenario, which may have its own.
   */
  bonuses: readonly Bonus[] | undefined;
  /** The player's hub buildings that stand, which are on the map of a mission in the city (AC-WAR-003.4). */
  hubBuildings: readonly HubBuilding[];
  /** Outside the campaign, where nothing changes the save (AC-SAV-002.4). */
  practice: boolean;
}

/** What is on the screen. A statement is a part of the mission that it ends. */
export type Place =
  { at: 'start' } | { at: 'briefing' } | { at: 'hub' } | { at: 'artwork' } | PlayedMission;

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
  /** The campaign that is played. It is only stored once its first mission is won. */
  private readonly progress = signal(NEW_SAVE);

  readonly place = this.current.asReadonly();
  /** The save that the start screen offers to continue. Undefined until it is loaded. */
  readonly saved = this.found.asReadonly();
  /** The missions that the save goes on with. */
  readonly savedMissions = computed(() => {
    const saved = this.found();
    return saved?.status === 'found' ? this.playable(saved.save) : [];
  });
  /** The missions to choose from (REQ-HUB-009). None after the last one there is. */
  readonly missions = computed(() => this.playable(this.progress()));
  /** The number of the mission that is next, from 1, whichever it is. */
  readonly missionNumber = computed(() => this.progress().statements.length + 1);
  /** The next mission. Where there is a choice, the first of them. */
  readonly next = computed(() => this.missions()[0]?.mission);
  /** The mission that was won last, which people in the hub talk about. */
  readonly lastWon = computed(() => this.progress().statements.at(-1)?.mission);
  /** All that were won, in that order. */
  readonly wonMissions = computed(() => this.progress().statements.map(({ mission }) => mission));
  /** The missions that can start without their briefing (AC-HUB-003.2). */
  readonly briefingsSeen = computed(() => this.progress().briefingsSeen);

  /** What the player owes, after the last statement. */
  readonly balance = computed(
    () => this.progress().statements.at(-1)?.newBalance ?? VALUES.statements.openingBalance,
  );
  /** Whose conversations were read to the end since the last mission (AC-HUB-002.2). */
  readonly conversationsRead = computed(() => this.progress().conversationsRead);

  /**
   * What can be researched, constructed and played in this visit (REQ-HUB-005). Nothing while the
   * next mission isn't in the game (AC-HUB-005.6).
   */
  readonly offers = computed(() =>
    this.missions().length > 0 ? offersOf(this.progress()) : NO_OFFERS,
  );
  /** What was done in this visit. */
  readonly visit = computed(() => this.progress().visit);
  /** What winning each mini game gives now. */
  readonly boosts = computed(() => boostsOf(this.progress()));
  /** What was researched in the visits before, and the finished buildings. */
  readonly research = computed(() => this.progress().research);
  readonly buildings = computed(() => this.progress().buildings);
  /** The finished buildings that are upgraded, and those that are damaged. */
  readonly upgrades = computed(() => this.progress().upgrades);
  readonly damaged = computed(() => this.progress().damaged);
  /** The building that is damaged if an attack on the city is turned down now (AC-HUB-012.2). */
  readonly atRisk = computed(() => buildingAtRiskOf(this.progress()));

  /** How many missions were won when the player was last asked about going on without a choice. */
  private readonly warnedAfter = signal<number | undefined>(undefined);
  /**
   * Whether that was in this visit (AC-HUB-005.3). It isn't saved, so after closing the page the
   * player is asked again.
   */
  readonly warned = computed(() => this.warnedAfter() === this.progress().statements.length);

  constructor() {
    this.toStart();
  }

  /** Leads to the start screen, which offers what is saved now, also by another tab. */
  toStart(): void {
    this.current.set({ at: 'start' });
    this.found.set(undefined);
    void this.store.load().then((loaded) => this.found.set(loaded));
  }

  /**
   * Puts an imported save in the place of the one there is, and leads to the start screen, which
   * offers it (AC-SAV-003.5). Not in a mission, which would go on in a campaign that is gone
   * (AC-SAV-003.6). Never rejects.
   */
  async importSave(save: CampaignSave): Promise<void> {
    if (this.current().at === 'mission') return;
    this.warnedAfter.set(undefined);
    // Before it is stored, so that nothing the player does in the meantime is undone. Not loaded
    // anew, or the buttons of the start screen would go away and come back.
    this.current.set({ at: 'start' });
    this.found.set({ status: 'found', save });
    await this.store.save(save);
    // Again, because a load that `toStart` was still waiting for has given the save before.
    this.found.set({ status: 'found', save });
  }

  /** Leads to the briefing of mission 1. A save stays until that is won (AC-SAV-002.3). */
  startNew(): void {
    this.progress.set(NEW_SAVE);
    this.warnedAfter.set(undefined);
    this.current.set({ at: 'briefing' });
  }

  /** Leads to the hub of the saved campaign (AC-SAV-002.2). */
  resume(): void {
    const saved = this.found();
    if (saved?.status !== 'found') return;
    this.progress.set(saved.save);
    this.current.set({ at: 'hub' });
  }

  /**
   * Plays a scenario outside the campaign, at once (REQ-APP-008), with the research, boost and hub
   * buildings that were chosen for it (AC-APP-010.5, AC-WAR-003.9).
   */
  practise(
    scenario: Scenario,
    bonuses?: readonly Bonus[],
    hubBuildings: readonly HubBuilding[] = [],
  ): void {
    const balance = VALUES.statements.openingBalance;
    this.current.set({
      at: 'mission',
      scenario,
      // The earliest that it can be (AC-WAR-005.6).
      missionNumber: earliestNumberOf(scenario.story, scenario.harder),
      balance,
      bonuses,
      hubBuildings,
      practice: true,
    });
  }

  /** Leads to the page that shows all artwork (REQ-APP-009). `toStart` leads back. */
  showArtwork(): void {
    this.current.set({ at: 'artwork' });
  }

  /** Starts one of the missions on offer, for a player who has seen its briefing to the end. */
  startMission(mission: CampaignMission | undefined = this.next()): void {
    const offered = this.missions().find((other) => other.mission === mission);
    const scenario = offered && this.scenarioOf(offered);
    if (!scenario) return;
    const progress = this.progress();
    const { briefingsSeen } = progress;
    if (!briefingsSeen.includes(offered.mission)) {
      void this.save({ ...progress, briefingsSeen: [...briefingsSeen, offered.mission] });
    }
    this.current.set({
      at: 'mission',
      scenario,
      missionNumber: this.missionNumber(),
      balance: this.balance(),
      bonuses: bonusesOf(progress),
      hubBuildings: standingBuildingsOf(progress),
      practice: false,
    });
  }

  /** Chooses the research of this visit, which can be changed until a mission is won. */
  chooseResearch(research: Research): void {
    void this.change(withResearch(this.progress(), research));
  }

  /** The same for the building. */
  chooseBuilding(building: HubBuilding): void {
    void this.change(withBuilding(this.progress(), building));
  }

  /** Upgrades a finished building in this visit, in place of any other build. */
  chooseUpgrade(building: HubBuilding): void {
    void this.change(withUpgrade(this.progress(), building));
  }

  /** Rebuilds a damaged building in this visit, in place of any other build. */
  chooseRebuild(building: HubBuilding): void {
    void this.change(withRebuild(this.progress(), building));
  }

  /** The player is asked whether to go on without research or a building, once per visit. */
  warn(): void {
    this.warnedAfter.set(this.progress().statements.length);
  }

  /**
   * Uses the one attempt of this visit. Show the game only once this gives true, so that closing the
   * page can't bring the attempt back (AC-HUB-008.4). Gives false if there is no attempt left or the
   * game isn't open. Never rejects.
   */
  async startMiniGame(game: MiniGame): Promise<boolean> {
    if (this.missions().length === 0) return false;
    const before = this.progress();
    const started = withMiniGameStarted(before, game);
    if (started === before) return false;
    await this.save(started);
    return true;
  }

  /** The mini game that was started is won. A lost one is saved already, as one without a boost. */
  winMiniGame(): void {
    void this.change(withMiniGameWon(this.progress()));
  }

  /** A conversation in the hub was read to the end. */
  talked(person: PersonId): void {
    const progress = this.progress();
    if (progress.conversationsRead.includes(person)) return;
    void this.save({ ...progress, conversationsRead: [...progress.conversationsRead, person] });
  }

  /** The mission that is played was won. These hub buildings were destroyed in it (AC-HUB-012.1). */
  won(statement: SavedStatement, destroyed: readonly HubBuilding[]): void {
    const place = this.current();
    if (place.at !== 'mission' || place.practice) return;
    const progress = this.progress();
    // Now there is a campaign to lose (AC-OFF-003.4).
    if (progress.statements.length === 0) void this.store.keepForGood();
    void this.save({
      ...withMissionWon(progress, statement.mission, destroyed),
      statements: [...progress.statements, statement],
      conversationsRead: [],
      briefingsSeen: [],
    });
  }

  /** Starts the mission that is played anew, with the same research and boost. */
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
    else this.current.set({ at: this.lastWon() ? 'hub' : 'briefing' });
  }

  /** What the informant tells of a mission on offer, if there is one (AC-HUB-011.4). */
  forcesIn(offered: OfferedMission): Forces | undefined {
    const scenario = hasInformant(this.progress()) && this.scenarioOf(offered);
    return scenario ? forcesOf(scenario) : undefined;
  }

  private playable({ statements }: CampaignSave): readonly OfferedMission[] {
    return missionsAfter(statements.map(({ mission }) => mission)).filter((offered) =>
      this.scenarioOf(offered),
    );
  }

  private scenarioOf({ mission, harder }: OfferedMission): Scenario | undefined {
    return this.scenarios.find(
      (scenario) => scenario.story === mission && (scenario.harder ?? false) === harder,
    );
  }

  /**
   * Saves what a rule made of the campaign, unless it left it as it was. Nothing changes while the next
   * mission isn't in the game, which the rules don't know (AC-HUB-005.6).
   */
  private async change(progress: CampaignSave): Promise<void> {
    if (this.missions().length === 0) return;
    if (progress !== this.progress()) await this.save(progress);
  }

  /**
   * There is no save before mission 1 is won (AC-SAV-001.4). Never rejects, because the store
   * tells the player itself if the browser refuses.
   */
  private async save(progress: CampaignSave): Promise<void> {
    this.progress.set(progress);
    if (progress.statements.length > 0) await this.store.save(progress);
  }
}
