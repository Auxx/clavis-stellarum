import { DOCUMENT, inject, Injectable, signal } from '@angular/core';

/** The browser's full screen (REQ-SET-003). The whole page, so that it lasts from screen to screen. */
@Injectable({ providedIn: 'root' })
export class FullScreen {
  private readonly document = inject(DOCUMENT);
  /** Not every browser has it, such as those on some phones. */
  readonly available = this.document.fullscreenEnabled;
  private readonly full = signal(this.isFull());
  /** Whether it is on, however that came about: Escape and the phone's back gesture end it too. */
  readonly on = this.full.asReadonly();

  constructor() {
    this.document.addEventListener('fullscreenchange', () => this.full.set(this.isFull()));
  }

  /** Asks the browser, which may refuse. The game works the same without it. */
  switch(on: boolean): void {
    const done = on
      ? this.document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      : this.document.exitFullscreen();
    done.catch(() => undefined);
  }

  private isFull(): boolean {
    return Boolean(this.document.fullscreenElement);
  }
}
