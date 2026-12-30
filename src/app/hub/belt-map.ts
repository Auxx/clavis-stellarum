import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ChoiceMission } from '../../game/campaign/missions';

interface Way {
  path: string;
  /** The place that the mission is about, which the player holds once it is won. */
  end?: { x: number; y: number };
  /** The head of an arrow, for a way that ends at the player's city. */
  head?: string;
}

/** Where each mission leads in the map. */
const WAYS: Readonly<Record<ChoiceMission, Way>> = {
  hotEdge: { path: 'M52 82C84 34 140 34 214 48', end: { x: 214, y: 48 } },
  darkEdge: { path: 'M52 100C84 150 140 146 214 132', end: { x: 214, y: 132 } },
  collateral: { path: 'M62 90H112', end: { x: 118, y: 90 } },
  // Past El Mandato, into the jungle.
  hostileTakeover: { path: 'M52 100C84 156 210 156 268 116', end: { x: 276, y: 110 } },
  // Shinsei come to the city.
  runOnTheBank: { path: 'M262 118C210 156 100 156 66 114', head: 'M64 127 62 109 79 116' },
  // The settlements are further into the jungle.
  assetRecovery: { path: 'M52 100C84 150 220 152 291 133', end: { x: 300, y: 130 } },
  // The deposit lies on the hot side, halfway to Shinsei.
  bigStrike: { path: 'M52 82C70 56 104 46 141 46', end: { x: 151, y: 46 } },
  // Over the hot side, to the fields north of the pumps.
  shortSupply: { path: 'M52 82C84 30 210 28 283 61', end: { x: 292, y: 66 } },
  // Down on the city of Shinsei from the hot side, and up from the dark side through the jungle.
  shockTreatment: { path: 'M52 82C84 22 296 22 296 82', end: { x: 296, y: 92 } },
  throughTheGardens: { path: 'M52 100C84 156 296 156 296 102', end: { x: 296, y: 92 } },
};
/** The player's city, in the west of the belt. */
const CITY = { x: 40, y: 91, size: 13 };
/** The size of the mark of a camp that a mission left there. */
const CAMP = 9;

/** The outline of a house around the middle of a place. */
function houseAt({ x, y, size }: typeof CITY): string {
  const [half, wall, roof] = [size * 0.7, size * 0.8, size * 0.6];
  return `M${x - half} ${y + size / 2}v${-wall}l${half} ${-roof} ${half} ${roof}v${wall}z`;
}

/**
 * A small map of the belt for the card of a mission (D-5.15): the hot side at the top, the dark side
 * at the bottom and El Mandato in the middle, with the way that the mission takes and the land that
 * the player holds from those won before. Shinsei's jungle is in the east once they are in the war.
 * It is only a picture, and the card says the rest.
 */
@Component({
  selector: 'app-belt-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <!-- As high as the widest card needs. A flatter one cuts off some of the sky and the ground. -->
    <svg viewBox="0 10 320 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient [attr.id]="'belt-' + mission()" x2="0" y2="1">
          <stop stop-color="#e07b3c" />
          <stop offset="0.3" stop-color="#b8735a" />
          <stop offset="0.68" stop-color="#6f4a5c" />
          <stop offset="1" stop-color="#26304f" />
        </linearGradient>
      </defs>
      <path d="M0 0h320v180H0z" [attr.fill]="'url(#belt-' + mission() + ')'" />
      <path
        fill="#14181f"
        opacity="0.14"
        d="M0 40q80-20 160 0t160-6v14q-80 14-160 0T0 52zM0 134q80 18 160 0t160 6v12q-80-16-160 0T0 146z"
      />
      <path
        class="outlined"
        fill="#a33a34"
        opacity="0.85"
        d="M118 62l44-18 50 12 14 34-16 34-48 12-42-16-10-30z"
      />
      <path fill="#33191c" d="M158 76h26v24h-26zM150 86h8v14h-8zM184 82h9v18h-9z" />
      @if (war()) {
        <g data-shinsei>
          <path
            class="outlined"
            fill="#1a7d57"
            opacity="0.9"
            d="M262 74l30-14 40 6v84l-46-4-32-16-6-30z"
          />
          <path fill="#0b3f2d" d="M288 82h14v18h-14zM304 90h12v10h-12zM290 124h18v10h-18z" />
        </g>
      }
      <!-- The broadcast tower, on the edge of their land. -->
      <circle class="outlined" cx="118" cy="90" r="5" fill="#e9e9e9" />
      @for (place of held(); track place.id) {
        <g [attr.data-held]="place.id" fill="#3a86d6">
          <circle [attr.cx]="place.x" [attr.cy]="place.y" [attr.r]="place.size + 7" opacity="0.3" />
          <path class="outlined" [attr.d]="place.house" />
        </g>
      }
      <path class="way" stroke-dasharray="1 9" [attr.d]="way().path" />
      @if (way().end; as end) {
        <circle class="way" r="10" [attr.cx]="end.x" [attr.cy]="end.y" />
      }
      @if (way().head; as head) {
        <path class="way head" [attr.d]="head" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 2;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }

    .outlined {
      stroke: #14181f;
      stroke-width: 2;
      stroke-linejoin: round;
    }

    .way {
      fill: none;
      stroke: #ffd24d;
      stroke-width: 4;
      stroke-linecap: round;
    }

    .head {
      stroke-linejoin: round;
    }

    @media (max-width: 35rem), (max-height: 30rem) {
      :host {
        aspect-ratio: 2.75;
      }
    }
  `,
})
export class BeltMap {
  /** The mission whose way is shown. */
  readonly mission = input.required<ChoiceMission>();
  /** The missions of a choice that were won before, whose land the player holds. */
  readonly won = input.required<readonly ChoiceMission[]>();
  /** Whether Shinsei are in the war. */
  readonly war = input(false);

  protected readonly way = computed(() => WAYS[this.mission()]);
  protected readonly held = computed(() =>
    [
      { id: 'city', ...CITY },
      ...this.won().flatMap((mission) => {
        const { end } = WAYS[mission];
        return end ? [{ id: mission, ...end, size: CAMP }] : [];
      }),
    ].map((place) => ({ ...place, house: houseAt(place) })),
  );
}
