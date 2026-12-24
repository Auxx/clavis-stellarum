import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
  DOCUMENT,
} from '@angular/core';

@Component({
  selector: 'app-start-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>Clavis Stellarum</h1>
      <button type="button" class="button primary" (click)="started.emit()">
        Start test mission
      </button>
      @if (canFill) {
        <button type="button" class="button" data-testid="full-screen" (click)="toggleFull()">
          {{ full() ? 'Exit full screen' : 'Full screen' }}
        </button>
      }
    </main>
  `,
  host: { '(document:fullscreenchange)': 'full.set(isFull())' },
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
      gap: 0.75rem;
      height: 100%;
      padding: max(1rem, var(--safe-top)) max(1rem, var(--safe-right)) max(1rem, var(--safe-bottom))
        max(1rem, var(--safe-left));
    }

    h1 {
      margin: 0 0 0.75rem;
      font-weight: 700;
      text-align: center;
    }

    button {
      min-width: 12rem;
      padding: 0.5rem 1.5rem;
    }
  `,
})
export class StartScreen {
  readonly started = output();

  private readonly document = inject(DOCUMENT);
  /** Not every browser can, such as those on some phones. */
  protected readonly canFill = this.document.fullscreenEnabled;
  /** Also changes without the button: with Escape, F11 or the phone's back gesture. */
  protected readonly full = signal(this.isFull());

  protected isFull(): boolean {
    return Boolean(this.document.fullscreenElement);
  }

  /** The whole page, so that it stays full screen in a mission. */
  protected toggleFull(): void {
    const done = this.isFull()
      ? this.document.exitFullscreen()
      : this.document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // The browser may refuse. The game works the same without it.
    done.catch(() => undefined);
  }
}
