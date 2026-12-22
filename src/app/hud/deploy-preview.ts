import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { checkDeploy } from '../../game/buildings/deploy';
import type { MissionState } from '../../game/mission';
import { VALUES } from '../../game/values';
import type { FootprintOverlay } from '../render/footprint-overlay';

/** Where the player is in deploying a mobile camp. */
export type DeployStage = 'none' | 'available' | 'previewing';

/** What the player sees before confirming a deployment. */
export interface DeployPreview {
  overlay: FootprintOverlay;
  /** Whether the camp centre fits. */
  fits: boolean;
}

/**
 * The space a mobile camp's camp centre would take and the area round it where it allows
 * construction, within the map (AC-BLD-001.1). Nothing for a unit that is gone or is no
 * mobile camp. Read from the mission each time, so it follows the camp.
 */
export function deployPreviewOf(state: MissionState, unitId: number): DeployPreview | undefined {
  const check = checkDeploy(state, unitId);
  if (!check) return undefined;
  const { footprint, blocked, fits } = check;
  const { range } = VALUES.construction;
  const left = Math.max(footprint.x - range, 0);
  const top = Math.max(footprint.y - range, 0);
  const right = Math.min(footprint.x + footprint.width + range, state.map.width);
  const bottom = Math.min(footprint.y + footprint.height + range, state.map.height);
  const tiles: { x: number; y: number; allowed: boolean }[] = [];
  for (let y = footprint.y; y < footprint.y + footprint.height; y++) {
    for (let x = footprint.x; x < footprint.x + footprint.width; x++) {
      tiles.push({ x, y, allowed: !blocked.some((tile) => tile.x === x && tile.y === y) });
    }
  }
  return {
    overlay: { tiles, area: { x: left, y: top, width: right - left, height: bottom - top } },
    fits,
  };
}

/**
 * The buttons for deploying: one to start while a mobile camp is selected, then confirm and
 * cancel while the player looks at the place. It only shows what it is given and says what
 * was pressed.
 */
@Component({
  selector: 'app-deploy-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @switch (stage()) {
      @case ('available') {
        <button
          type="button"
          data-testid="deploy-start"
          aria-label="Deploy camp"
          (click)="start.emit()"
        >
          Deploy
        </button>
      }
      @case ('previewing') {
        <button
          type="button"
          data-testid="deploy-confirm"
          aria-label="Confirm deploying"
          [disabled]="!fits()"
          (click)="confirm.emit()"
        >
          Confirm
        </button>
        <button
          type="button"
          data-testid="deploy-cancel"
          aria-label="Cancel deploying"
          (click)="dismiss.emit()"
        >
          Cancel
        </button>
      }
    }
  `,
  styles: `
    /* Above the action bar, which is placed by hand in the same way. */
    :host {
      position: absolute;
      left: var(--safe-left);
      bottom: calc(var(--safe-bottom) + 3.75rem);
      display: flex;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.75rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
      font-size: 0.875rem;
    }

    button:disabled {
      opacity: 0.4;
    }
  `,
})
export class DeployBar {
  readonly stage = input.required<DeployStage>();
  /** Whether the camp centre fits where the mobile camp stands. */
  readonly fits = input.required<boolean>();
  readonly start = output();
  readonly confirm = output();
  readonly dismiss = output();
}
