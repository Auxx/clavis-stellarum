import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-start-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>Clavis Stellarum</h1>
      <button type="button" (click)="started.emit()">Start test mission</button>
    </main>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    main {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1.5rem;
      height: 100%;
      padding: max(1rem, var(--safe-top)) max(1rem, var(--safe-right)) max(1rem, var(--safe-bottom))
        max(1rem, var(--safe-left));
    }

    h1 {
      margin: 0;
      font-weight: 700;
      text-align: center;
    }

    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0.5rem 1.5rem;
      font: inherit;
      cursor: pointer;
    }
  `,
})
export class StartScreen {
  readonly started = output();
}
