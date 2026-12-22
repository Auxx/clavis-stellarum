import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The canvas fills the window; the interface layer sits on top of it. */
@Component({
  selector: 'app-mission-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas></canvas>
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
      /* The page's own touch-action doesn't stop panning inside this element. */
      touch-action: none;
    }

    /* Lets pointer events through to the canvas. styles.css excepts its buttons. */
    .interface-layer {
      position: absolute;
      inset: 0;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      pointer-events: none;
    }
  `,
})
export class MissionScreen {}
