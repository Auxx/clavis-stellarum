import alert from '../../sounds/alert.mp3';
import arcBot from '../../sounds/arcBot.mp3';
import attack from '../../sounds/attack.mp3';
import buildingLost from '../../sounds/buildingLost.mp3';
import button from '../../sounds/button.mp3';
import construction from '../../sounds/construction.mp3';
import deploy from '../../sounds/deploy.mp3';
import flare from '../../sounds/flare.mp3';
import gunTurret from '../../sounds/gunTurret.mp3';
import hit from '../../sounds/hit.mp3';
import implant1 from '../../sounds/implant1.mp3';
import implant2 from '../../sounds/implant2.mp3';
import implant3 from '../../sounds/implant3.mp3';
import implant4 from '../../sounds/implant4.mp3';
import mainTank from '../../sounds/mainTank.mp3';
import move from '../../sounds/move.mp3';
import nipper from '../../sounds/nipper.mp3';
import radio from '../../sounds/radio.mp3';
import refused from '../../sounds/refused.mp3';
import rifleInfantry from '../../sounds/rifleInfantry.mp3';
import rocketInfantry from '../../sounds/rocketInfantry.mp3';
import scoutVehicle from '../../sounds/scoutVehicle.mp3';
import selectedInfantry from '../../sounds/selectedInfantry.mp3';
import selectedRobot from '../../sounds/selectedRobot.mp3';
import selectedVehicle from '../../sounds/selectedVehicle.mp3';
import slab from '../../sounds/slab.mp3';
import unitLost from '../../sounds/unitLost.mp3';
import warning from '../../sounds/warning.mp3';

/** Each group has a volume of its own (AC-SET-002.1). */
export const SOUND_GROUPS = ['game', 'interface', 'notifications'] as const;
export type SoundGroup = (typeof SOUND_GROUPS)[number];

export interface SoundEntry {
  /** The address of the file. */
  readonly file: string;
  readonly group: SoundGroup;
  /** Whether it sounds a little different each time (AC-SND-003.3). */
  readonly varies?: true;
  /** When too much is heard at once, an explosion takes the place of a shot (AC-SND-003.4). */
  readonly kind?: 'shot' | 'explosion';
}

const shot = (file: string) => ({ file, group: 'game', varies: true, kind: 'shot' }) as const;
const explosion = (file: string) =>
  ({ file, group: 'game', varies: true, kind: 'explosion' }) as const;

/** Every sound of the game (AC-SND-001.1). Where the files come from is in `src/sounds/README.md`. */
export const SOUNDS = {
  // Shots, named after what fires them.
  rifleInfantry: shot(rifleInfantry),
  scoutVehicle: shot(scoutVehicle),
  rocketInfantry: shot(rocketInfantry),
  mainTank: shot(mainTank),
  gunTurret: shot(gunTurret),
  arcBot: shot(arcBot),
  hit: { file: hit, group: 'game', varies: true },
  unitLost: explosion(unitLost),
  buildingLost: explosion(buildingLost),
  nipper: { file: nipper, group: 'game', varies: true },
  slab: { file: slab, group: 'game', varies: true },
  construction: { file: construction, group: 'game' },
  deploy: { file: deploy, group: 'game' },
  flare: { file: flare, group: 'game' },
  selectedInfantry: { file: selectedInfantry, group: 'game' },
  selectedVehicle: { file: selectedVehicle, group: 'game' },
  selectedRobot: { file: selectedRobot, group: 'game' },
  move: { file: move, group: 'interface' },
  attack: { file: attack, group: 'interface' },
  refused: { file: refused, group: 'interface' },
  button: { file: button, group: 'interface' },
  implant1: { file: implant1, group: 'interface' },
  implant2: { file: implant2, group: 'interface' },
  implant3: { file: implant3, group: 'interface' },
  implant4: { file: implant4, group: 'interface' },
  alert: { file: alert, group: 'notifications' },
  warning: { file: warning, group: 'notifications' },
  radio: { file: radio, group: 'notifications' },
} as const satisfies Record<string, SoundEntry>;

export type SoundName = keyof typeof SOUNDS;

/** The sounds of orders (AC-SND-001.1). `move` is that of every order but an attack. */
export type OrderSound = Extract<SoundName, 'move' | 'attack' | 'refused'>;

export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];
