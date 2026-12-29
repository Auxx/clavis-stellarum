import type { CampaignMission } from '../../game/campaign/missions';
import { type CampaignSave, NEW_SAVE, SAVE_VERSION, type SavedStatement, writeSave } from './save';
import { MAX_SAVE_FILE_BYTES, readSaveFile, saveFileName, saveFileText } from './save-file';
import afterMission1 from './testing/save-0.3.0-after-mission-1.json';
import afterMission2 from './testing/save-0.3.0-after-mission-2.json';
import afterMission3 from './testing/save-0.3.0-after-mission-3.json';

const statement: SavedStatement = {
  mission: 'arrivalFee',
  oldBalance: 96_400,
  lines: [{ charge: 'air', count: 8, amount: 560 }],
  newBalance: 96_960,
  seconds: 431.5,
  unitsLost: 1,
  enemiesDestroyed: 0,
};
const won = (...missions: CampaignMission[]): SavedStatement[] =>
  missions.map((mission) => ({ ...statement, mission }));

const FIRST: CampaignSave = { ...NEW_SAVE, statements: won('arrivalFee') };
/** After mission 4, with something of everything. */
const RICH: CampaignSave = {
  statements: won('arrivalFee', 'firstInstalment', 'foundation', 'darkEdge'),
  turnedDown: 'hotEdge',
  research: ['strongerWalls', 'flareProtection'],
  buildings: ['clinic'],
  visit: {
    research: 'sharperInfantry',
    building: 'market',
    upgrade: null,
    rebuild: null,
    miniGame: { game: 'implantTuning', won: true },
  },
  conversationsRead: ['dietz'],
  briefingsSeen: ['collateral', 'hotEdge'],
  upgrades: [],
  damaged: [],
};

const fileOf = (text: string) => new File([text], 'save.json', { type: 'application/json' });
const NOT_A_SAVE = { status: 'notASave' };

describe('the file with a save (REQ-SAV-003)', () => {
  it('is named after the game and the day of the player (AC-SAV-003.2)', () => {
    // Already the next day in UTC. Made by hand, because the tests may run in UTC themselves.
    const evening = Object.assign(new Date(Date.UTC(2026, 11, 27, 0, 30)), {
      getFullYear: () => 2026,
      getMonth: () => 11,
      getDate: () => 26,
    });
    expect(saveFileName(evening)).toBe('clavis-stellarum-2026-12-26.json');
    expect(saveFileName(new Date(2026, 11, 26, 0, 1))).toBe('clavis-stellarum-2026-12-26.json');
    expect(saveFileName(new Date(2026, 11, 26, 23, 59))).toBe('clavis-stellarum-2026-12-26.json');
    expect(saveFileName(new Date(2027, 0, 5, 12))).toBe('clavis-stellarum-2027-01-05.json');
  });

  it('holds the save itself, and nothing else (AC-SAV-003.2, D-51.4)', () => {
    expect(JSON.parse(saveFileText(RICH))).toEqual(writeSave(RICH));
  });

  it.each([
    ['after mission 1', FIRST],
    ['with something of everything', RICH],
  ])('reads back the same: %s', async (_, save) => {
    expect(await readSaveFile(fileOf(saveFileText(save)))).toEqual({ status: 'found', save });
  });

  it.each([
    [1, afterMission1],
    [2, afterMission2],
    [3, afterMission3],
  ])('is read from 0.3.0 too, after mission %i (AC-SAV-003.3)', async (count, old) => {
    const read = await readSaveFile(fileOf(JSON.stringify(old)));
    if (read.status !== 'found') throw new Error(read.status);
    expect(read.save.statements).toHaveLength(count);
    // And what is exported after that reads back the same.
    expect(await readSaveFile(fileOf(saveFileText(read.save)))).toEqual(read);
  });

  it('is read with a byte order mark, which some editors add', async () => {
    const file = fileOf(`\uFEFF${saveFileText(FIRST)}`);
    expect(await readSaveFile(file)).toEqual({ status: 'found', save: FIRST });
  });

  const played = writeSave(FIRST) as object;
  it.each([
    ['nothing', ''],
    ['text that is not JSON', 'Dear diary'],
    ['half a file', saveFileText(FIRST).slice(0, 100)],
    ['null', 'null'],
    ['a list', '[]'],
    ['JSON of something else', '{"name":"clavis-stellarum"}'],
    ['a version in words', JSON.stringify({ ...played, version: '99' })],
    ['a version that never was', JSON.stringify({ ...played, version: 0 })],
    ['no missions', JSON.stringify(writeSave(NEW_SAVE))],
    [
      "a campaign that can't have been played",
      JSON.stringify({ ...played, statements: won('foundation') }),
    ],
  ])("isn't a save with %s (AC-SAV-003.4)", async (_, text) => {
    expect(await readSaveFile(fileOf(text))).toEqual(NOT_A_SAVE);
  });

  it('is told apart when it comes from a newer version (AC-SAV-003.4)', async () => {
    const newer = JSON.stringify({ version: SAVE_VERSION + 1, somethingNew: true });
    expect(await readSaveFile(fileOf(newer))).toEqual({ status: 'newer' });
  });

  it('is refused by its size, without being read (AC-SAV-003.4)', async () => {
    const file = fileOf(saveFileText(FIRST));
    const read = vi.spyOn(file, 'text');
    Object.defineProperty(file, 'size', { value: MAX_SAVE_FILE_BYTES + 1 });
    expect(await readSaveFile(file)).toEqual(NOT_A_SAVE);
    expect(read).not.toHaveBeenCalled();
    // A save is far smaller than what is allowed.
    expect(saveFileText(RICH).length * 20).toBeLessThan(MAX_SAVE_FILE_BYTES);
    expect(MAX_SAVE_FILE_BYTES).toBeLessThanOrEqual(5_000_000);
  });

  it("isn't a save when the browser can't read it, such as one that was deleted", async () => {
    const file = fileOf('');
    vi.spyOn(file, 'text').mockRejectedValue(new DOMException('Gone', 'NotFoundError'));
    expect(await readSaveFile(file)).toEqual(NOT_A_SAVE);
  });
});
