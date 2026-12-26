import type { MapData } from '../../game/map/map-data';

export type MapSize = Pick<MapData, 'width' | 'height'>;

/** The closest zoom, in CSS pixels per tile. The farthest shows the whole map. */
export const MAX_ZOOM = 64;

/** The side of the pieces that terrain is drawn in (A-1.12), in tiles. */
export const CHUNK_TILES = 16;

/** A viewport whose shorter side is under this many CSS pixels is a phone's. */
const PHONE_SHORT_SIDE = 600;
const PHONE_START_ZOOM = 40;
/** Three notches of the mouse wheel closer than 24, rounded (D-9.22). */
const DESKTOP_START_ZOOM = 44;

/**
 * A position, either in map coordinates (tiles) or on the screen (CSS pixels).
 * Tile (x, y) covers map coordinates x to x + 1 and y to y + 1, so its middle is
 * at (x + 0.5, y + 0.5).
 */
export interface Point {
  x: number;
  y: number;
}

/** The size of the drawing area in CSS pixels. */
export interface Viewport {
  width: number;
  height: number;
  /** How much of it is covered along the top, by a bar that the map is never drawn under for good. */
  top?: number;
  /** How much of it is hidden along the bottom, by the open minimap of a phone. The map can move clear of it. */
  hidden?: number;
  /** How much of it the buttons along the bottom lie over. Marks of the interface keep clear of it. */
  bottom?: number;
  /** How much of it is lost on the left and on the right each, to a notch. Marks keep clear of it. */
  sides?: number;
}

/**
 * What part of the map is on screen. Plain data: the functions here return a new
 * camera and never change the one they are given.
 */
export interface Camera {
  /** The map coordinates shown in the middle of the viewport. */
  centre: Point;
  /** CSS pixels per tile. */
  zoom: number;
  viewport: Viewport;
}

/** Where a map position is drawn. Pass `out` to reuse a point in per-frame code. */
export function worldToScreen(camera: Camera, world: Point, out: Point = { x: 0, y: 0 }): Point {
  out.x = (world.x - camera.centre.x) * camera.zoom + camera.viewport.width / 2;
  out.y = (world.y - camera.centre.y) * camera.zoom + camera.viewport.height / 2;
  return out;
}

/** The map position under a screen position, such as the pointer. */
export function screenToWorld(camera: Camera, screen: Point): Point {
  return {
    x: camera.centre.x + (screen.x - camera.viewport.width / 2) / camera.zoom,
    y: camera.centre.y + (screen.y - camera.viewport.height / 2) / camera.zoom,
  };
}

/**
 * Moves the camera by a distance in CSS pixels. To drag the map with a finger or
 * the mouse, pass the pointer's movement negated. Doesn't keep the view on the
 * map; follow with `clampCamera`.
 */
export function pan(camera: Camera, dx: number, dy: number): Camera {
  return {
    ...camera,
    centre: { x: camera.centre.x + dx / camera.zoom, y: camera.centre.y + dy / camera.zoom },
  };
}

/** Keeps a zoom between "the whole map fits" and `MAX_ZOOM`. */
function limitZoom(zoom: number, viewport: Viewport, map: MapSize): number {
  const wholeMap = Math.min(
    viewport.width / map.width,
    (viewport.height - (viewport.top ?? 0)) / map.height,
  );
  return Math.min(Math.max(zoom, wholeMap), MAX_ZOOM);
}

/**
 * Multiplies the zoom by `factor`, within its limits, keeping the map position
 * under the screen position `point` where it is (AC-MAP-002.2). Doesn't keep
 * the view on the map; follow with `clampCamera`.
 */
export function zoomAt(camera: Camera, factor: number, point: Point, map: MapSize): Camera {
  const zoom = limitZoom(camera.zoom * factor, camera.viewport, map);
  const anchor = screenToWorld(camera, point);
  return {
    ...camera,
    zoom,
    centre: {
      x: anchor.x - (point.x - camera.viewport.width / 2) / zoom,
      y: anchor.y - (point.y - camera.viewport.height / 2) / zoom,
    },
  };
}

/**
 * Rounds the zoom, too little to see, so that a chunk of terrain is a whole number
 * of device pixels wide. Otherwise chunks get a pixel wider and narrower while the
 * view moves, and the terrain shimmers. Not for use during a gesture, whose small
 * steps would be lost. Follow with `clampCamera`.
 */
export function roundZoom(camera: Camera, pixelRatio: number): Camera {
  const pixelsPerZoom = CHUNK_TILES * pixelRatio;
  const rounded = Math.round(camera.zoom * pixelsPerZoom);
  // Rounding up past the limit would only be undone by `clampCamera`.
  const closest = Math.floor(MAX_ZOOM * pixelsPerZoom);
  return { ...camera, zoom: Math.min(rounded, closest) / pixelsPerZoom };
}

/** Keeps the view within one axis of the map, or centres a map that is smaller. */
function clampAxis(centre: number, viewTiles: number, mapTiles: number): number {
  if (viewTiles >= mapTiles) {
    return mapTiles / 2;
  }
  return Math.min(Math.max(centre, viewTiles / 2), mapTiles - viewTiles / 2);
}

/**
 * Brings the camera back onto the map (AC-MAP-002.3), with the zoom within its
 * limits. Call it after `pan`, `zoomAt` or a change of viewport.
 */
export function clampCamera(camera: Camera, map: MapSize): Camera {
  const { viewport } = camera;
  const zoom = limitZoom(camera.zoom, viewport, map);
  const { top = 0, hidden = 0 } = viewport;
  const covered = (top + hidden) / zoom;
  // The middle of what isn't covered is this much lower than the middle of the viewport.
  const lower = (top - hidden) / 2 / zoom;
  return {
    viewport,
    zoom,
    centre: {
      x: clampAxis(camera.centre.x, viewport.width / zoom, map.width),
      y: clampAxis(camera.centre.y + lower, viewport.height / zoom - covered, map.height) - lower,
    },
  };
}

/** The zoom a mission starts with: that of a phone or of a desktop (AC-MAP-002.4, NF-1.4). */
export function startZoom({ width, height }: Viewport): number {
  return Math.min(width, height) < PHONE_SHORT_SIDE ? PHONE_START_ZOOM : DESKTOP_START_ZOOM;
}

/**
 * The camera a mission starts with. It doesn't know the map, so follow with `clampCamera`.
 */
export function initialCamera(viewport: Viewport, centre: Point): Camera {
  return {
    centre: { ...centre },
    viewport: { ...viewport },
    zoom: startZoom(viewport),
  };
}

/** A rectangle of tiles. Both ends are included. */
export interface TileRange {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * The tiles on screen and a margin of one around them, clipped to the map, for
 * culling. Pass `out` to reuse a range in per-frame code.
 */
export function visibleTileRange(
  camera: Camera,
  map: MapSize,
  out: TileRange = { minX: 0, minY: 0, maxX: 0, maxY: 0 },
): TileRange {
  const { centre, zoom, viewport } = camera;
  const halfWidth = viewport.width / 2 / zoom;
  const halfHeight = viewport.height / 2 / zoom;
  // Tile x covers x to x + 1, so the last tile on screen is ceil(edge) - 1.
  out.minX = Math.max(Math.floor(centre.x - halfWidth) - 1, 0);
  out.minY = Math.max(Math.floor(centre.y - halfHeight) - 1, 0);
  out.maxX = Math.min(Math.ceil(centre.x + halfWidth), map.width - 1);
  out.maxY = Math.min(Math.ceil(centre.y + halfHeight), map.height - 1);
  return out;
}
