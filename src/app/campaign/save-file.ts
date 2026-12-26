/** The save as a file, to keep or to take to another browser (REQ-SAV-003, D-51.4). */
import { type CampaignSave, readSave, SAVE_VERSION, writeSave } from './save';

/** Far more than any save needs. A larger file isn't read at all. */
export const MAX_SAVE_FILE_BYTES = 1_000_000;

export type SaveFile =
  { status: 'found'; save: CampaignSave } | { status: 'newer' } | { status: 'notASave' };

/** Named after the day where the player is, which `toISOString` wouldn't give (AC-SAV-003.2). */
export function saveFileName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `clavis-stellarum-${day}.json`;
}

export function saveFileText(save: CampaignSave): string {
  return JSON.stringify(writeSave(save), null, 2);
}

/**
 * What is in a file that the player chose, checked as a save that is loaded (AC-SAV-003.3). A newer
 * version is told apart from what isn't a save (AC-SAV-003.4). Never rejects.
 */
export async function readSaveFile(file: File): Promise<SaveFile> {
  if (file.size > MAX_SAVE_FILE_BYTES) return { status: 'notASave' };
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { status: 'notASave' };
  }
  // Looked at first, because `readSave` calls a newer version unreadable like anything else.
  const version = (data as { version?: unknown } | null)?.version;
  if (Number.isInteger(version) && (version as number) > SAVE_VERSION) return { status: 'newer' };
  const read = readSave(data);
  return read.status === 'found' ? read : { status: 'notASave' };
}
