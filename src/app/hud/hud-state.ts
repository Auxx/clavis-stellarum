import { signal } from '@angular/core';
import { middleOf } from '../../game/buildings/building';
import { buildingsOf } from '../../game/buildings/queries';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { DeployStage } from '../input/deploy-preview';
import type { Point } from '../render/camera';

/** What the interface shows of the mission. */
export interface HudSnapshot {
  /** Whether any unit is selected. */
  hasSelection: boolean;
  /** Whether the next drag draws a box. */
  boxNext: boolean;
  /** The camp centre, or the mobile camp if there is none, in tiles. */
  home: Point | undefined;
  /** Whether a mobile camp is selected to deploy, and whether the player is looking at where. */
  deploy: DeployStage;
  /** Whether the camp centre fits where the mobile camp that is shown stands. */
  deployFits: boolean;
}

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/**
 * The place the camera returns to (AC-MAP-002.5): the middle of the first camp centre, one
 * that is still rising included, or else the first mobile camp.
 */
export function homeOf(state: MissionState, faction: Faction): Point | undefined {
  const [centre] = buildingsOf(state, faction, 'campCentre');
  if (centre) return middleOf(centre);
  const camp = state.units.find((unit) => unit.faction === faction && unit.type === 'mobileCamp');
  return camp && { x: camp.x, y: camp.y };
}

/**
 * A copy of the mission for the interface, as signals. The mission and the selection
 * change every frame; the buttons only need to follow a few times a second (A-1.11).
 */
export class HudState {
  readonly hasSelection = signal(false);
  readonly boxNext = signal(false);
  readonly home = signal<Point | undefined>(undefined);
  readonly deploy = signal<DeployStage>('none');
  readonly deployFits = signal(false);
  /** Time until the next reading. Zero until the first one. */
  private waitMs = 0;

  constructor(private readonly read: () => HudSnapshot) {}

  /** Call once per frame, with the time since the frame before. */
  update(elapsedMs: number): void {
    this.waitMs -= elapsedMs;
    if (this.waitMs <= 0) this.refresh();
  }

  /** Reads now, such as after a button press, and starts counting again. */
  refresh(): void {
    this.waitMs = UPDATE_MS;
    const { hasSelection, boxNext, home, deploy, deployFits } = this.read();
    this.hasSelection.set(hasSelection);
    this.boxNext.set(boxNext);
    this.home.set(home);
    this.deploy.set(deploy);
    this.deployFits.set(deployFits);
  }
}
