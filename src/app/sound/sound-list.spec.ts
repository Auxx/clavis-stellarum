import { readdirSync, readFileSync } from 'node:fs';
import { SOUND_NAMES, SOUNDS, type SoundEntry } from './sound-list';
import { WEAPON_SOUND } from './weapon-sound';

/** The rows of the table in `sound.md`: the names of the files, and the group. */
function rowsOfTheRequirements() {
  const text = readFileSync('docs/requirements/sound.md', 'utf8');
  const rows = [
    ...text.matchAll(/^ *\| (.+?) *\| (.+?) *\| (Game|Interface|Notifications) *\|$/gm),
  ];
  return rows.map(([, , files, group]) => ({
    names: [...(files ?? '').matchAll(/`(\w+)`/g)].map(([, name]) => name),
    group: group?.toLowerCase(),
  }));
}

describe('SOUNDS', () => {
  const list: Record<string, SoundEntry> = SOUNDS;

  it('has every file, and no file is left over', () => {
    const files = readdirSync('src/sounds').filter((name) => name.endsWith('.mp3'));
    expect(SOUND_NAMES.map((name) => `${name}.mp3`).sort()).toEqual(files.sort());
    for (const name of SOUND_NAMES) expect(SOUNDS[name].file).toMatch(new RegExp(`\\b${name}\\b`));
  });

  it('has what the requirements name, in its group (AC-SND-001.1)', () => {
    const rows = rowsOfTheRequirements();
    expect(rows).toHaveLength(13);
    for (const { names, group } of rows) {
      for (const name of names) expect([name, list[name ?? '']?.group]).toEqual([name, group]);
    }
  });

  it('has the sounds outside the table, in their groups (AC-SND-001.4, 001.5, REQ-SND-002)', () => {
    const inGroup = (group: string) => SOUND_NAMES.filter((name) => SOUNDS[name].group === group);
    expect(inGroup('notifications')).toEqual(['alert', 'warning', 'radio']);
    const implants = ['implant1', 'implant2', 'implant3', 'implant4'];
    expect(inGroup('interface')).toEqual(['move', 'attack', 'refused', 'button', ...implants]);
  });

  it('has a sound for every weapon, and an own one for each that does not borrow it', () => {
    const borrows = [
      'mech',
      'deployedMech',
      'artillery',
      'augmentedTrooper',
      'tamedBeast',
      'chimera',
    ];
    for (const [weapon, sound] of Object.entries(WEAPON_SOUND)) {
      expect(SOUND_NAMES).toContain(sound);
      expect(sound === weapon, weapon).toBe(!borrows.includes(weapon));
    }
  });

  it('has the rifle for an augmented trooper (AC-SND-001.6)', () => {
    expect(WEAPON_SOUND.augmentedTrooper).toBe('rifleInfantry');
  });

  it('varies shots, hits, bites and explosions, and nothing else (AC-SND-003.3)', () => {
    const steady = SOUND_NAMES.filter(
      (name) => SOUNDS[name].group === 'game' && !list[name]?.varies,
    );
    expect(steady).toEqual([
      'construction',
      'deploy',
      'flare',
      'selectedInfantry',
      'selectedVehicle',
      'selectedRobot',
    ]);
    const varied = SOUND_NAMES.filter((name) => list[name]?.varies);
    expect(varied.every((name) => SOUNDS[name].group === 'game')).toBe(true);
  });
});
