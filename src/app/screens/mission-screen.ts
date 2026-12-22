import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The canvas fills the window; the interface layer sits on top of it. */
@Component({
  selector: 'app-mission-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas (wheel)="$event.preventDefault()"></canvas>
    <div class="interface-layer"></div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      display: block;
      overflow: hidden;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }

    /* Lets pointer events through to the canvas, except on its buttons. */
    .interface-layer {
      position: absolute;
      inset: 0;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      pointer-events: none;
    }

    .interface-layer :is(button, a, input, select) {
      pointer-events: auto;
    }
  `,
})
export class MissionScreen {}
