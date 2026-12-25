/**
 * What the campaign's save holds (AC-SAV-001.2), and the check it goes through when it is
 * loaded (AC-SAV-001.6, A-1.20). The debt isn't stored on its own: it is the `newBalance` of
 * the last statement.
 */
import { z } from 'zod';
import { DIALOGUE, type TutorialMission } from '../../game/story/dialogue';
import { PEOPLE, type PersonId } from '../../game/story/people';
import { COUNTED_CHARGES, PLAIN_CHARGES } from '../../game/story/statement';

/**
 * Goes up when the shape of the save changes. Plan 0.4.0-09 makes it 2, also for the lines of a
 * statement, which have two shapes in version 1.
 */
export const SAVE_VERSION = 1;

const mission = z.enum(Object.keys(DIALOGUE) as TutorialMission[]);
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

const content = z.object({
  /** Null after the last mission. */
  nextMission: mission.nullable(),
  /** At least one, because the first save is made when mission 1 is won. */
  statements: z.array(statement).min(1).readonly(),
  /** The people whose conversations were read since the last mission. */
  conversationsRead: z.array(person).readonly(),
  /** Whether the next mission's briefing was seen to the end (AC-HUB-003.2). */
  briefingSeen: z.boolean(),
});

const stored = content.extend({ version: z.literal(SAVE_VERSION) });

export type SavedStatement = z.infer<typeof statement>;
export type CampaignSave = Readonly<z.infer<typeof content>>;

export type LoadedSave =
  { status: 'none' } | { status: 'found'; save: CampaignSave } | { status: 'unreadable' };

/** The save as it is stored, with its version. */
export function writeSave(save: CampaignSave): unknown {
  return { ...save, version: SAVE_VERSION };
}

/**
 * Checks what was stored, where `undefined` means nothing was. Anything that doesn't fit is
 * unreadable, a newer version included (AC-SAV-001.6).
 */
export function readSave(data: unknown): LoadedSave {
  if (data === undefined) return { status: 'none' };
  if (!stored.safeParse(data).success) return { status: 'unreadable' };
  // Parsed again without the version, which is no part of the save.
  return { status: 'found', save: content.parse(data) };
}
