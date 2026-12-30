import { Injectable, signal } from '@angular/core';

const KEY = 'clavis-stellarum.low-resolution';

/** The most device pixels to a CSS pixel with the lower resolution (AC-SET-005.2). */
export const LOW_PIXEL_RATIO = 2;

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    // The browser refuses storage.
    return false;
  }
}

/**
 * How sharp the map of a mission is drawn (REQ-SET-005). With the lower resolution a phone has less to
 * draw, and so stays cooler. The browser keeps the choice, apart from the campaign.
 */
@Injectable({ providedIn: 'root' })
export class Resolution {
  private readonly lower = signal(stored());
  readonly low = this.lower.asReadonly();

  /** Whether the choice makes a difference on the screen that the game is on now. */
  get matters(): boolean {
    return window.devicePixelRatio > LOW_PIXEL_RATIO;
  }

  /** How many pixels are drawn to a CSS pixel. */
  pixelRatio(): number {
    const { devicePixelRatio } = window;
    return this.low() ? Math.min(devicePixelRatio, LOW_PIXEL_RATIO) : devicePixelRatio;
  }

  setLow(low: boolean): void {
    this.lower.set(low);
    try {
      localStorage.setItem(KEY, String(low));
    } catch {
      // It counts until the page is closed.
    }
  }
}
