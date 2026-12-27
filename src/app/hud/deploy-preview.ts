import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { DeployStage } from '../input/deploy-preview';
import { Texts } from '../i18n/texts';

/**
 * The buttons for deploying: one to start while a mobile camp or mechs are selected, then confirm and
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
          class="button text"
          data-testid="deploy-start"
          [attr.aria-label]="
            mechs() > 0
              ? texts.count('hud.deploy.deployMechsLabel', mechs())
              : texts.text('hud.deploy.deployLabel')
          "
          (click)="start.emit()"
        >
          {{ texts.text('hud.deploy.deploy') }}
        </button>
      }
      @case ('previewing') {
        <button
          type="button"
          class="button text"
          data-testid="deploy-confirm"
          data-sound="none"
          [attr.aria-label]="texts.text('hud.deploy.confirmLabel')"
          [disabled]="!fits()"
          (click)="confirm.emit()"
        >
          {{ texts.text('hud.deploy.confirm') }}
        </button>
        <button
          type="button"
          class="button text"
          data-testid="deploy-cancel"
          [attr.aria-label]="texts.text('hud.deploy.cancelLabel')"
          (click)="dismiss.emit()"
        >
          {{ texts.text('hud.deploy.cancel') }}
        </button>
      }
    }
  `,
  styles: `
    /* The mission screen places the buttons among the unit actions. */
    :host {
      display: contents;
    }
  `,
})
export class DeployBar {
  protected readonly texts = inject(Texts);
  readonly stage = input.required<DeployStage>();
  /** Whether the camp centre fits where the mobile camp stands, or one of the mechs can deploy. */
  readonly fits = input.required<boolean>();
  /** How many mechs it is about, or 0 if it is about a mobile camp. */
  readonly mechs = input(0);
  readonly start = output();
  readonly confirm = output();
  readonly dismiss = output();
}
