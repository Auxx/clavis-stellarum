import {
  type Camera,
  clampCamera,
  type MapSize,
  pan,
  type Point,
  roundZoom,
  zoomAt,
} from '../render/camera';
import { GestureRecogniser, type Intent } from './gesture-recogniser';
import { KeyboardPan } from './keyboard-pan';
import type { PointerKind } from './pointer-tracker';

/** The bit in `PointerEvent.buttons` for each value of `PointerEvent.button`. */
const BUTTON_BITS = [1, 4, 2, 8, 16];

/** A zoom counts as settled after this long without a change. */
const ZOOM_SETTLE_MS = 100;

type CameraIntent = Extract<Intent, { type: 'pan' | 'zoom' }>;
/** An intent that is about the mission and not about the camera. */
export type MissionIntent = Exclude<Intent, CameraIntent>;

/** A building that is being placed, which the pointer moves instead of the map. */
export interface PlacingPointer {
  /** Whether one is being placed. Fingers then draw no box, and that of a mouse is a line of walls. */
  readonly active: boolean;
  /** Whether a finger that goes down here drags the building. */
  grabs(screen: Point): boolean;
  /** The mouse is here. */
  follow(screen: Point): void;
  /** A finger went down, anywhere on the map. */
  touch(): void;
}

/**
 * Moves the camera when the player drags, pinches, turns the wheel or holds keys
 * (REQ-MAP-002). The element must start at the window's upper left corner, so that
 * the browser's positions are also positions on the element.
 */
export class CameraInput {
  private readonly recogniser = new GestureRecogniser();
  private readonly keys = new KeyboardPan();
  private readonly listeners = new AbortController();
  /** Time since the last zoom, until it has settled. */
  private zoomAgeMs: number | undefined;
  /**
   * Set while nothing but the goal may be used (AC-MIS-001.5). Keys are listened for on the
   * window, which a cover over the screen doesn't stop. A key that goes up is still noticed.
   */
  ignoreKeys = false;

  constructor(
    private readonly element: HTMLElement,
    private readonly map: MapSize,
    /** Replaces the camera with what the function makes of it, once there is a camera. */
    private readonly changeCamera: (change: (camera: Camera) => Camera) => void,
    /** Gets the intents that aren't about the camera, such as taps. */
    private readonly onMissionIntent: (intent: MissionIntent) => void = () => undefined,
    private readonly placing?: PlacingPointer,
    /** How many pixels are drawn to a CSS pixel. */
    private readonly pixelRatio: () => number = () => window.devicePixelRatio,
  ) {
    const { signal } = this.listeners;
    if (placing) this.recogniser.grabs = (point) => placing.grabs(point);
    element.addEventListener('pointerdown', this.onPointerDown, { signal });
    element.addEventListener('pointermove', this.onPointerMove, { signal });
    element.addEventListener('pointerup', (event) => this.onPointer('up', event), { signal });
    // The capture also ends after every up. Then the pointer is already forgotten.
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      element.addEventListener(type, (event) => this.onPointer('cancel', event), { signal });
    }
    element.addEventListener('mousedown', this.onMouseDown, { signal });
    // The right button gives orders, and a long press draws a box.
    element.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    element.addEventListener('wheel', this.onWheel, { signal, passive: false });
    // On their way down, because a focused heading of an accordion stops the arrow keys on
    // their way up.
    window.addEventListener('keydown', this.onKeyDown, { signal, capture: true });
    window.addEventListener('keyup', this.onKeyUp, { signal, capture: true });
    window.addEventListener('blur', () => this.keys.releaseAll(), { signal });
  }

  /**
   * Whether the next drag draws a box (AC-CTL-001.3), as after a long press. The
   * recogniser turns it off when a box is finished, so read it again then.
   */
  get boxNext(): boolean {
    return this.recogniser.boxNext;
  }

  set boxNext(on: boolean) {
    this.recogniser.boxNext = on;
  }

  /**
   * Applies pinches and held keys, notices long presses and settles the zoom. Call
   * it once per frame.
   */
  update(elapsedMs: number): void {
    this.allowBoxes();
    this.apply(this.recogniser.frame(performance.now()));
    if (this.zoomAgeMs !== undefined) {
      this.zoomAgeMs += elapsedMs;
      if (this.zoomAgeMs >= ZOOM_SETTLE_MS) {
        this.zoomAgeMs = undefined;
        this.changeCamera((camera) => clampCamera(roundZoom(camera, this.pixelRatio()), this.map));
      }
    }
    const distance = this.keys.distance(elapsedMs);
    if (!distance) return;
    this.changeCamera((camera) => clampCamera(pan(camera, distance.dx, distance.dy), this.map));
  }

  disconnect(): void {
    this.listeners.abort();
    this.keys.releaseAll();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') this.follow(event);
    else this.placing?.touch();
    this.element.setPointerCapture(event.pointerId);
    this.onPointer('down', event);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.follow(event);
    // While one mouse button is held, others go down and up as moves.
    const bit = event.button < 0 ? undefined : BUTTON_BITS[event.button];
    if (bit === undefined) this.onPointer('move', event);
    else this.onPointer(event.buttons & bit ? 'down' : 'up', event);
  };

  private follow({ pointerType, clientX, clientY }: PointerEvent): void {
    if (pointerType === 'mouse') this.placing?.follow({ x: clientX, y: clientY });
  }

  private allowBoxes(): void {
    this.recogniser.boxes = !this.placing?.active;
  }

  private onPointer(kind: PointerKind, event: PointerEvent): void {
    this.allowBoxes();
    this.apply(
      this.recogniser.pointer({
        kind,
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        button: event.button,
        pointerType: event.pointerType,
        timeMs: event.timeStamp,
      }),
    );
  }

  /** Stops the middle button from starting the browser's own scrolling. */
  private readonly onMouseDown = (event: MouseEvent): void => {
    if (event.button === 1) event.preventDefault();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    // The unit first: Firefox otherwise gives pixels, and fewer than other browsers.
    const { deltaMode } = event;
    const { clientX: x, clientY: y, deltaY, ctrlKey } = event;
    this.apply(this.recogniser.wheel({ x, y, deltaY, deltaMode, ctrlKey }));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.ignoreKeys) return;
    // Ctrl + S and the like belong to the browser.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The arrow keys move a focused slider, or the cursor in a text field.
    if (event.code.startsWith('Arrow') && isField(event.target)) return;
    this.keys.press(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    // macOS doesn't report other keys going up while Command is held.
    if (event.code.startsWith('Meta')) this.keys.releaseAll();
    else this.keys.release(event.code);
  };

  /**
   * Applies the intents of one event together, then brings the view back onto the
   * map. Passes on those that aren't about the camera.
   */
  private apply(all: readonly Intent[]): void {
    if (all.length === 0) return;
    this.moveCamera(all.filter(isCameraIntent));
    for (const intent of all) if (!isCameraIntent(intent)) this.onMissionIntent(intent);
  }

  private moveCamera(intents: readonly CameraIntent[]): void {
    if (intents.length === 0) return;
    if (intents.some(({ type }) => type === 'zoom')) this.zoomAgeMs = 0;
    this.changeCamera((camera) => {
      const moved = intents.reduce((view, intent) => this.applyOne(view, intent), camera);
      return clampCamera(moved, this.map);
    });
  }

  private applyOne(camera: Camera, intent: CameraIntent): Camera {
    switch (intent.type) {
      case 'pan':
        // The view moves the other way, so that the map follows the pointer.
        return pan(camera, -intent.dx, -intent.dy);
      case 'zoom':
        return zoomAt(camera, intent.factor, intent, this.map);
    }
  }
}

function isField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

function isCameraIntent(intent: Intent): intent is CameraIntent {
  return intent.type === 'pan' || intent.type === 'zoom';
}
