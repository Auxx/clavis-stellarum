import type { Faction } from '../../game/faction';
import { drawDusk } from '../render/lighting';
import type { FrameInput } from '../render/renderer';
import { type CanvasFactory, createCanvas, get2d } from '../render/terrain-cache';
import { MinimapGround } from './minimap-ground';
import { MinimapMarks } from './minimap-marks';
import { MinimapNoise } from './minimap-noise';
import { drawRings, drawViewFrame, type MinimapRings } from './minimap-view';

/** What the minimap needs to know of a frame of the mission. */
export type MinimapFrame = Pick<
  FrameInput,
  'camera' | 'state' | 'alpha' | 'fogHidden' | 'lessMotion'
>;

/** What stands and moves is drawn at most 10 times a second, and the ground 4 times. */
const MARKS_MS = 100;
const GROUND_MS = 250;

/**
 * Draws the minimap on two canvases over each other, so that a frame costs little (AC-RAD-002.6): the
 * ground with the marks on it a few times a second, and the frame of the view and the rings of
 * alerts whenever they move.
 */
export class MinimapPainter {
  private readonly mapContext: CanvasRenderingContext2D;
  private readonly viewContext: CanvasRenderingContext2D;
  private readonly ground: MinimapGround;
  private readonly marks: MinimapMarks;
  private readonly noise: MinimapNoise;
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  /** Whether what is on the canvases can't be kept: they are new, or it was noise. */
  private stale = true;
  private hadSignal = true;
  private fogHidden = false;
  private marksAge = 0;
  private groundAge = 0;
  private groundCanvas: HTMLCanvasElement | undefined;
  /** What the frame and the rings were drawn from last. */
  private drawnView: number[] = [];
  private nextView: number[] = [];

  constructor(
    private readonly map: HTMLCanvasElement,
    private readonly view: HTMLCanvasElement,
    player: Faction,
    canvasFactory: CanvasFactory = createCanvas,
  ) {
    this.mapContext = get2d(map);
    const context = view.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available');
    this.viewContext = context;
    this.ground = new MinimapGround(canvasFactory, player);
    this.marks = new MinimapMarks(player);
    this.noise = new MinimapNoise(canvasFactory);
  }

  /** Sets the size in CSS pixels. Clears the canvases, so follow with `draw`. */
  resize(width: number, height: number, pixelRatio: number): void {
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    for (const canvas of [this.map, this.view]) {
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
    }
    this.stale = true;
  }

  /** Call once per frame, with the time since the frame before. Draws only what is due. */
  draw(frame: MinimapFrame, rings: MinimapRings, hasSignal: boolean, elapsedMs: number): void {
    const { width, height, pixelRatio } = this;
    const fogHidden = frame.fogHidden === true;
    const fresh = this.stale || hasSignal !== this.hadSignal || fogHidden !== this.fogHidden;
    this.stale = false;
    this.hadSignal = hasSignal;
    this.fogHidden = fogHidden;
    if (!hasSignal) {
      if (fresh) this.clearView();
      const still = frame.lessMotion === true;
      this.noise.draw(this.mapContext, width, height, pixelRatio, elapsedMs, still, fresh);
      return;
    }
    this.marksAge += elapsedMs;
    this.groundAge += elapsedMs;
    if (fresh || this.marksAge >= MARKS_MS) this.drawMap(frame, fresh);
    this.drawView(frame, rings, fresh);
  }

  private drawMap({ state, fogHidden }: MinimapFrame, fresh: boolean): void {
    const { mapContext: context, map } = this;
    this.marksAge = 0;
    if (fresh || !this.groundCanvas || this.groundAge >= GROUND_MS) {
      this.groundAge = 0;
      this.groundCanvas = this.ground.update(state, fogHidden);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    // Tiles have sharp edges.
    context.imageSmoothingEnabled = false;
    context.drawImage(this.groundCanvas, 0, 0, map.width, map.height);
    drawDusk(context, state.map.dark, map.width, map.height);
    this.marks.draw(context, state, this.width / state.map.width, this.pixelRatio, fogHidden);
  }

  private drawView(frame: MinimapFrame, rings: MinimapRings, fresh: boolean): void {
    const { camera, state, alpha } = frame;
    const time = state.tick + alpha;
    const { nextView: next, drawnView: drawn } = this;
    const { centre, zoom, viewport } = camera;
    next[0] = centre.x;
    next[1] = centre.y;
    next[2] = zoom;
    next[3] = viewport.width;
    next[4] = viewport.height;
    next[5] = viewport.top ?? 0;
    // The time moves the rings, unless there are none or they stand still.
    const latest = rings.current.at(-1);
    next[6] = latest && !frame.lessMotion ? time : -1;
    next[7] = rings.current.length;
    next[8] = latest?.tick ?? -1;
    if (!fresh && next.every((value, i) => value === drawn[i])) return;
    this.drawnView = next;
    this.nextView = drawn;
    this.clearView();
    const { viewContext: context, pixelRatio } = this;
    const scale = this.width / state.map.width;
    drawViewFrame(context, camera, state.map, scale, pixelRatio);
    drawRings(context, rings.current, time, scale, pixelRatio, frame.lessMotion === true);
  }

  private clearView(): void {
    this.viewContext.setTransform(1, 0, 0, 1, 0, 0);
    this.viewContext.clearRect(0, 0, this.view.width, this.view.height);
  }
}
