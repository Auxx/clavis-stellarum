import {
  computed,
  type EnvironmentProviders,
  inject,
  Injectable,
  provideEnvironmentInitializer,
  signal,
} from '@angular/core';

/** Only browsers built on Chromium have it, so TypeScript doesn't know it. */
interface InstallOffer extends Event {
  /** Asks the player. Works once for each offer, and only after a press. */
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<unknown>;
}

/** With a button, or by hand in Safari, which has another place for it on each device. */
export type InstallWay = 'button' | 'homeScreen' | 'dock';

const KEY = 'clavis-stellarum.install-hint';
const CLOSED = 'closed';
/** The first Safari with "Add to Dock". */
const DOCK_SINCE = 17;

/** How the game can be installed, and whether the hub suggests it (REQ-OFF-003). */
@Injectable({ providedIn: 'root' })
export class Install {
  /** The game runs in a window of its own already. */
  private readonly installed = window.matchMedia('(display-mode: standalone)').matches;
  private readonly byHand = safariWay();
  private readonly offer = signal<InstallOffer | undefined>(undefined);
  /** The offer that the player is asked about. */
  private asking: InstallOffer | undefined;
  private readonly hintClosed = signal(wasClosed());

  /** Undefined where there is none, and once the game is installed (AC-OFF-003.2). */
  readonly way = computed((): InstallWay | undefined => {
    if (this.installed) return undefined;
    return this.offer() ? 'button' : this.byHand;
  });
  /** Whether the hub suggests to install the game (AC-OFF-003.3). */
  readonly hint = computed(() => this.way() !== undefined && !this.hintClosed());

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      // The game asks when the player wants it, and not the browser over a mission.
      event.preventDefault();
      this.offer.set(event as InstallOffer);
    });
    window.addEventListener('appinstalled', () => this.offer.set(undefined));
  }

  /** Has the browser ask the player, and waits for the answer. Never rejects. */
  async ask(): Promise<void> {
    const offer = this.offer();
    if (!offer || offer === this.asking) return;
    this.asking = offer;
    try {
      await offer.prompt();
      await offer.userChoice;
    } catch {
      // There is nothing to tell the player, who can still use the browser's menu.
    }
    // The browser may have made another one, for a player who said no.
    if (this.offer() === offer) this.offer.set(undefined);
  }

  /** The browser remembers it and not the save, so that an imported one doesn't bring it back. */
  closeHint(): void {
    this.hintClosed.set(true);
    try {
      localStorage.setItem(KEY, CLOSED);
    } catch {
      // It stays closed until the page is.
    }
  }
}

/** Listens from the start, because the browser makes its offer only once and maybe early. */
export function provideInstall(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => void inject(Install));
}

function wasClosed(): boolean {
  try {
    return localStorage.getItem(KEY) === CLOSED;
  } catch {
    return false;
  }
}

/**
 * The way in Safari, which can only be told by its name. The other browsers on an iPhone put their
 * own names into it.
 */
function safariWay(): 'homeScreen' | 'dock' | undefined {
  const { userAgent, maxTouchPoints } = navigator;
  const version = /Version\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari\/[\d.]+$/.exec(userAgent)?.[1];
  if (!version) return undefined;
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'homeScreen';
  if (!userAgent.includes('Macintosh')) return undefined;
  // An iPad says that it is a Mac, but no Mac has a touchscreen.
  if (maxTouchPoints > 1) return 'homeScreen';
  return Number(version) >= DOCK_SINCE ? 'dock' : undefined;
}
