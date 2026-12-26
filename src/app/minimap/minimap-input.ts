import type { MapSize, Point } from '../render/camera';

/**
 * Says which place of the map the player presses or drags to on the minimap (AC-RAD-003.4), by touch
 * or with the left mouse button. A drag that leaves the minimap goes on along its edge. The element
 * shows the whole map and nothing else.
 */
export class MinimapInput {
  private readonly listeners = new AbortController();
  /** The finger or mouse that is down. Others do nothing until it is up. */
  private pointer: number | undefined;

  constructor(
    private readonly element: HTMLElement,
    private readonly map: MapSize,
    /** Gets the place in tiles. */
    private readonly onMove: (place: Point) => void,
  ) {
    const { signal } = this.listeners;
    element.addEventListener('pointerdown', this.onPointerDown, { signal });
    element.addEventListener('pointermove', this.onPointerMove, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      element.addEventListener(type, this.onPointerUp, { signal });
    }
    // The right button gives orders on the map, so it opens no menu here either.
    element.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  }

  disconnect(): void {
    this.listeners.abort();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.pointer !== undefined || event.button !== 0) return;
    this.pointer = event.pointerId;
    this.element.setPointerCapture(event.pointerId);
    this.move(event);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId === this.pointer) this.move(event);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId === this.pointer) this.pointer = undefined;
  };

  private move({ clientX, clientY }: PointerEvent): void {
    const { left, top, width, height } = this.element.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    this.onMove({
      x: this.map.width * share(clientX - left, width),
      y: this.map.height * share(clientY - top, height),
    });
  }
}

function share(distance: number, size: number): number {
  return Math.min(Math.max(distance / size, 0), 1);
}
