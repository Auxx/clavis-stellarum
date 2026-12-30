/**
 * What the campaign's save holds (AC-SAV-001.2), and the check it goes through when it is
 * loaded (AC-SAV-001.6, A-1.20). Two things follow from the statements and aren't stored on their
 * own (D-36.5, D-36.7): the debt is the `newBalance` of the last one, and which missions come next
 * depends on which were won.
 */
import * as z from 'zod';
import { CAMPAIGN_MISSIONS, isTheirCityNext } from '../../game/campaign/missions';
import {
  ADVANCED_RESEARCH,
  HUB_BUILDINGS,
  isPossible,
  MINI_GAMES,
  type MiniGame,
  NEW_CAMPAIGN,
  NEW_VISIT,
  RESEARCH,
  type Research,
} from '../../game/campaign/visit';
import { PEOPLE, type PersonId } from '../../game/story/people';
import { COUNTED_CHARGES, PLAIN_CHARGES } from '../../game/story/statement';

/**
 * Goes up when the shape of the save changes. Version 1 is that of the game's version 0.3.0, version 2
 * that of 0.4.0 and 0.5.0, version 3 that of 0.6.0, version 4 that of 0.7.0. Version 5 has the same shape
 * as 4, but can hold mission 9, which 0.7.0 doesn't know.
 */
export const SAVE_VERSION = 5;

const mission = z.enum(CAMPAIGN_MISSIONS);
const person = z.enum(Object.keys(PEOPLE) as PersonId[]);
const amount = z.int();
const count = z.int().min(0);

/**
 * What a charge is for, by its name, so that the save fits every language (AC-APP-007.4). Version
 * 0.3.0 saved the words instead. Nothing shows an old line again, so it stays as it is.
 */
const line = z.union([
  z.object({ charge: z.enum(PLAIN_CHARGES), amount }),
  z.object({ charge: z.enum(COUNTED_CHARGES), count, amount }),
  z.object({ text: z.string(), amount }),
]);

/** One bill at the end of a story mission. */
const statement = z
  .object({
    mission,
    oldBalance: amount,
    lines: z.array(line.readonly()).readonly(),
    newBalance: amount,
    seconds: z.number().min(0),
    unitsLost: count,
    enemiesDestroyed: count,
  })
  .readonly();

const research = z.enum([
  ...Object.keys(RESEARCH),
  ...Object.keys(ADVANCED_RESEARCH),
] as Research[]);
const building = z.enum(HUB_BUILDINGS);
const miniGame = z.enum(Object.keys(MINI_GAMES) as MiniGame[]);

/** One for each mission that was won. At least one, because the first save is made then. */
const statements = z.array(statement).min(1).readonly();
/** The people whose conversations were read since the last mission. */
const conversationsRead = z.array(person).readonly();

const visit = z.object({
  research: research.nullable(),
  building: building.nullable(),
  upgrade: building.nullable(),
  rebuild: building.nullable(),
  miniGame: z.object({ game: miniGame, won: z.boolean() }).readonly().nullable(),
});

/** The rest is explained at `CampaignProgress`, whose rules it has to follow. */
const content = z.object({
  statements,
  turnedDown: mission.nullable(),
  research: z.array(research).readonly(),
  buildings: z.array(building).readonly(),
  upgrades: z.array(building).readonly(),
  damaged: z.array(building).readonly(),
  visit: visit.readonly(),
  conversationsRead,
  /** The missions whose briefing was seen to the end since the last mission (AC-HUB-003.2). */
  briefingsSeen: z.array(mission).readonly(),
});

/** What version 0.7.0 wrote. It remembered what was turned down for mission 8, which never comes back (AC-SAV-001.10). */
const fourthVersion = content.transform((save): CampaignSave => {
  const won = save.statements.map(({ mission }) => mission);
  return isTheirCityNext(won) ? { ...save, turnedDown: null } : save;
});

/** What version 0.6.0 wrote. Nothing could be rebuilt (AC-SAV-001.9). */
const thirdVersion = content
  .extend({ visit: visit.omit({ rebuild: true }).readonly() })
  .transform(({ visit, ...kept }): CampaignSave => ({
    ...kept,
    visit: { ...NEW_VISIT, ...visit },
  }));

/** What versions 0.4.0 and 0.5.0 wrote. Nothing could be upgraded or damaged (AC-SAV-001.8). */
const secondVersion = content
  .omit({ upgrades: true, damaged: true })
  .extend({ visit: visit.omit({ upgrade: true, rebuild: true }).readonly() })
  .transform(({ visit, ...kept }): CampaignSave => ({
    ...NEW_SAVE,
    ...kept,
    visit: { ...NEW_VISIT, ...visit },
  }));

/** What version 0.3.0 wrote. It had one mission after another, and nothing to choose. */
const firstVersion = z
  .object({
    /** Null after mission 3, which was the last. */
    nextMission: mission.nullable(),
    statements,
    conversationsRead,
    briefingSeen: z.boolean(),
  })
  .transform(({ nextMission, briefingSeen, ...kept }): CampaignSave => ({
    ...NEW_SAVE,
    ...kept,
    briefingsSeen: nextMission && briefingSeen ? [nextMission] : [],
  }));

/** How to read each version there was. */
const VERSIONS: ReadonlyMap<unknown, z.ZodType<CampaignSave>> = new Map<
  unknown,
  z.ZodType<CampaignSave>
>([
  [1, firstVersion],
  [2, secondVersion],
  [3, thirdVersion],
  [4, fourthVersion],
  [SAVE_VERSION, content],
]);

const versioned = z.object({ version: z.int() });

export type SavedStatement = z.infer<typeof statement>;
export type CampaignSave = Readonly<z.infer<typeof content>>;

/** A campaign before mission 1 is won, which is never stored. */
export const NEW_SAVE: CampaignSave = {
  ...NEW_CAMPAIGN,
  statements: [],
  visit: NEW_VISIT,
  conversationsRead: [],
  briefingsSeen: [],
};

export type LoadedSave =
  { status: 'none' } | { status: 'found'; save: CampaignSave } | { status: 'unreadable' };

/** The save as it is stored, with its version. */
export function writeSave(save: CampaignSave): unknown {
  return { ...save, version: SAVE_VERSION };
}

/**
 * Checks what was stored, where `undefined` means nothing was, and gives an older version the
 * shape of this one (AC-SAV-001.7). Anything that doesn't fit or can't have been played is
 * unreadable, a newer version included (AC-SAV-001.6).
 */
export function readSave(data: unknown): LoadedSave {
  if (data === undefined) return { status: 'none' };
  const version = versioned.safeParse(data).data?.version;
  const save = VERSIONS.get(version)?.safeParse(data).data;
  return save && isPossible(save) ? { status: 'found', save } : { status: 'unreadable' };
}
