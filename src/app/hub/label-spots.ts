import type { HubBuilding } from '../../game/campaign/visit';
import type { PlaceId } from './city-places';

/** Where a label lies, in CSS pixels from the point of its marker. */
export interface LabelSpot {
  /** How far its anchor is to the right of the point. */
  readonly right: number;
  /** How far its lower edge is above the point. */
  readonly up: number;
  /** The part of the label that is to the left of the anchor, from 0 to 1. */
  readonly anchor: number;
}

/** The spots of a label on a high screen, and on a low one, where the places are close together. */
export interface LabelSpots {
  readonly high: LabelSpot;
  readonly low: LabelSpot;
}

const HIGH: LabelSpot = { right: 20, up: 50, anchor: 0.5 };
const LOW: LabelSpot = { right: 11, up: 20, anchor: 0.5 };

/**
 * Where the label of each place lies, so that none covers another with all four buildings there
 * (AC-HUB-002.5). The sizes that this is checked at are in `e2e/city.spec.ts`.
 */
export const LABEL_SPOTS: Readonly<Record<PlaceId | HubBuilding, LabelSpots>> = {
  // Out of the way of the bar.
  airlock: { high: HIGH, low: { right: -27, up: 20, anchor: 1 } },
  // Over the bar and the clinic.
  stores: { high: HIGH, low: { right: 11, up: 106, anchor: 0.5 } },
  dispatch: { high: HIGH, low: LOW },
  survey: { high: HIGH, low: LOW },
  // Between Stores and the workshop.
  clinic: { high: HIGH, low: { right: 8, up: 20, anchor: 1 } },
  workshop: { high: HIGH, low: { right: 11, up: 20, anchor: 1 } },
  // To the right, clear of the point of the workshop. On a low screen that is beside its own point.
  market: { high: { right: 20, up: 42, anchor: 0 }, low: { right: 20, up: -2, anchor: 0 } },
  // Under Airlock 4, clear of the point of Stores. On a low screen it is to the right of both.
  bar: { high: { right: 20, up: 32, anchor: 1 }, low: { right: 36, up: -12, anchor: 0 } },
};
