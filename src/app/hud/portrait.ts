import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { PersonId } from '../../game/story/people';
import { Texts } from '../i18n/texts';
import { personName } from './names';

/** A closed helmet: the protagonist's is blue, and the patrol's red. */
const HELMETS = {
  you: { light: '#7db8f0', middle: '#3a86d6', dark: '#245c9c', glint: '#f2a154' },
  mandato: { light: '#ff9c86', middle: '#e2513f', dark: '#a02f27', glint: '#ffb39f' },
};

interface Face {
  skin: string;
  shade: string;
  /** How far down the eyes are. */
  eyes: number;
  /** Where the eyebrows begin, how they slope and their colour. */
  brow?: { y: number; slope: number; colour: string };
  mouth: string;
}

const FACES: Record<Exclude<PersonId, keyof typeof HELMETS | 'broadcast'>, Face> = {
  brandt: {
    skin: '#f1cfb4',
    shade: '#d9a98a',
    eyes: -3,
    brow: { y: -9, slope: 0.6, colour: '#6f6a74' },
    mouth: 'M-5 11h10',
  },
  penrose: { skin: '#8d5b3e', shade: '#6d432c', eyes: -2, mouth: 'M-4 13c3 2 5 2 8 0' },
  dietz: {
    skin: '#dba783',
    shade: '#b97f5c',
    eyes: -3,
    brow: { y: -9, slope: 1.6, colour: '#5d4334' },
    mouth: 'M-5 12c3-1 7-1 10 1',
  },
  roux: {
    skin: '#c58c66',
    shade: '#a06b49',
    eyes: -1,
    brow: { y: -6.4, slope: -0.6, colour: '#2c1c22' },
    mouth: 'M-5 11c3 2 7 2 10-1',
  },
  seo: {
    skin: '#f0c8a4',
    shade: '#d3a07a',
    eyes: -2,
    brow: { y: -7.6, slope: -0.4, colour: '#2a2228' },
    mouth: 'M-6 10c3 4 9 4 12 0',
  },
  vik: {
    skin: '#e6b795',
    shade: '#c48d6c',
    eyes: -2,
    brow: { y: -8, slope: -0.4, colour: '#77747c' },
    mouth: 'M-5 11c2 2 6 2 10-1.500',
  },
  marsh: {
    skin: '#d2a07c',
    shade: '#ad7b59',
    eyes: 0.5,
    brow: { y: -4.2, slope: -1.2, colour: '#8a7f78' },
    mouth: 'M-5 12c3-1 7-1 10 0',
  },
};

/** The main colour of a person's coat, and the one of its shaded side. */
const COATS: Record<Exclude<PersonId, 'broadcast'>, readonly [string, string]> = {
  you: ['#3a86d6', '#245c9c'],
  mandato: ['#e2513f', '#a02f27'],
  brandt: ['#2f4a6e', '#22364f'],
  penrose: ['#c98a45', '#a26b30'],
  dietz: ['#3a86d6', '#245c9c'],
  roux: ['#e9dcc6', '#c8b69b'],
  seo: ['#f4f1ea', '#d5d0c4'],
  vik: ['#7c4a52', '#5c343c'],
  // A work suit that the star has bleached.
  marsh: ['#a9b9c4', '#8494a1'],
};

/** What is behind those who aren't of Hartmann-Valois, in the colour of their faction. */
const BACKGROUNDS: Partial<Record<PersonId, string>> = {
  mandato: '#6e2925',
  broadcast: '#6e2925',
  seo: '#1d5a44',
};

/** Roux's curls, as the middle and the radius of each. */
const CURLS = [
  [-17, -12, 10],
  [-10, -22, 10],
  [2, -26, 11],
  [13, -20, 10],
  [18, -9, 9],
  [-20, 1, 8],
  [20, 3, 8],
  [-18, 12, 7],
  [18, 13, 7],
] as const;

/**
 * A person of the story, drawn as in `prototypes/tutorial/faces.js`, with no image files
 * (AC-STO-005.4). The protagonist and the patrol have closed helmets, and the voice of a broadcast
 * tower is a loudspeaker. As wide as the place it is given, and square.
 */
@Component({
  selector: 'app-portrait',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="-42 -38 84 84" role="img" [attr.aria-label]="name()">
      <!-- Red for El Mandato, green for Shinsei and grey for everybody else (AC-STO-002.9). -->
      <rect
        class="background"
        x="-42"
        y="-38"
        width="84"
        height="84"
        rx="7"
        [attr.fill]="background()"
      />

      <!-- The upper body, below a head at (0, 0). -->
      @if (coat(); as coat) {
        <path [attr.fill]="coat[0]" d="M-39 66c0-26 7-36 28-41h22c21 5 28 15 28 41z" />
        <path [attr.fill]="coat[1]" d="M39 66c0-26-7-36-28-41H6c14 8 17 20 17 41z" />
      }
      @switch (who()) {
        @case ('you') {
          <path fill="#e9e4d8" d="M-13 27h26v7h-26z" />
          <path fill="#ffdf87" d="M12 44h12v5H12z" />
        }
        @case ('mandato') {
          <path fill="#403a32" d="M-13 27h26v7h-26z" />
          <path stroke="#f0b93a" stroke-width="3" d="M-30 40l12 6M30 40l-12 6" />
        }
        @case ('brandt') {
          <path fill="#e9e4d8" d="M-9 25L0 42l9-17 5 3L0 54-14 28z" />
          <path fill="#7db8f0" d="M16 44h12v4H16z" />
        }
        @case ('penrose') {
          <path fill="#3a86d6" d="M-15 32h30v40h-30z" />
          <path stroke="#245c9c" stroke-width="4" d="M-12 24v12M12 24v12" />
          <path stroke="#ffdf87" stroke-width="2.4" d="M4 42v10M9 42v10" />
        }
        @case ('dietz') {
          <ellipse cy="27" rx="17" ry="6" fill="#e9e4d8" />
          <ellipse cy="25.6" rx="12" ry="4" fill="#403a32" />
          <path fill="#7d7568" d="M-33 38h10v7h-10zM23 38h10v7H23z" />
        }
        @case ('broadcast') {
          <!-- A loudspeaker on its mast, turned to the left, and what it sends out. -->
          <path fill="#403a32" d="M3 8h9v44H3z" />
          <path fill="#2a2622" d="M8 8h4v44H8z" />
          <path fill="#a02f27" d="M10-9h13c4 0 6 3 6 9s-2 9-6 9H10z" />
          <path fill="#e2513f" d="M12-6L-14-21v42L12 6z" />
          <path fill="#a02f27" d="M12 1l-26 12v8L12 6z" />
          <ellipse cx="-14" cy="0" rx="7" ry="21" fill="#ff9c86" />
          <ellipse cx="-14.5" cy="0" rx="4.6" ry="16.5" fill="#1f1a22" />
          <ellipse cx="-13" cy="0" rx="2" ry="6" fill="#e2513f" />
          <path
            d="M-26-10c-3 6-3 14 0 20M-33-16c-5 10-5 22 0 32"
            fill="none"
            stroke="#f0b93a"
            stroke-width="3"
            stroke-linecap="round"
          />
        }
        @case ('roux') {
          <path fill="#c9561f" d="M-15 21c10 7 20 7 30 0l3 8c-12 9-24 9-36 0z" />
          <path fill="#a8441a" d="M5 32l9 0 3 24-9 1z" />
        }
        @case ('seo') {
          <!-- A high collar, closed to the neck, with a leaf on it. -->
          <path fill="#fbf9f4" d="M-14 21c9 6 19 6 28 0l3 11c-11 6-23 6-34 0z" />
          <path fill="#d5d0c4" d="M0 25h2v41H0z" />
          <path fill="#1cb277" d="M13 50c-1-8 5-12 13-12 0 8-5 13-13 12z" />
          <path stroke="#0b6648" stroke-width="1.4" d="M12 52l9-9" />
        }
        @case ('vik') {
          <!-- An open collar, bare arms below rolled-up sleeves, and a cloth over one shoulder. -->
          <path fill="#c48d6c" d="M-9 25L0 38l9-13z" />
          <path fill="#94606a" d="M-10 24L0 40l-7 4-9-17zM10 24L0 40l7 4 9-17z" />
          <path fill="#e6b795" d="M-37 47h11v19h-13zM26 47h11l2 19H26z" />
          <path fill="#94606a" d="M-38 42h13v6h-13zM25 42h13v6H25z" />
          <path fill="#e9dcc6" d="M14 26l12 4 2 26H15z" />
          <path stroke="#7db8f0" stroke-width="2" d="M15 47h12.500M15 51h12.800" />
        }
        @case ('marsh') {
          <!-- A worn collar, and the darker cloth where the badge was cut off, with its loose threads. -->
          <path fill="#c3d0d8" d="M-15 24L0 38l15-14 4 6L2 46h-4l-17-16z" />
          <path fill="#ad7b59" d="M-8 25L0 33l8-8z" />
          <path fill="#5f7f99" d="M12 40h15v9H12z" />
          <path
            stroke="#dfe7ea"
            stroke-width="1.4"
            d="M12 42l-3-2M27 41l3-2M12 48l-3 2M27 48l3 3"
          />
        }
      }

      @if (helmet(); as helmet) {
        <path
          [attr.fill]="helmet.dark"
          d="M-23 4C-25-16-13-27 0-27S25-16 23 4c-1 13-9 20-23 20S-22 17-23 4z"
        />
        <path
          [attr.fill]="helmet.middle"
          d="M-23 2C-24-16-13-27 0-27 10-27 18-21 21-10 10-19-10-14-14 6c-2 9 0 14 3 17C-19 20-22 13-23 2z"
        />
        <path class="visor" fill="#1f1a22" d="M-15-5c6-6 27-6 33 0 1 12-3 18-16 18S-16 8-15-5z" />
        <path
          [attr.fill]="helmet.glint"
          opacity=".75"
          d="M-11-4c5-3 11-4 17-3L-4 9c-5-2-7-6-7-13z"
        />
        <path [attr.fill]="helmet.light" d="M-14-19c6-6 14-7 21-5-8 0-14 3-19 9z" />
        @if (who() === 'mandato') {
          <path fill="#f0b93a" d="M0-27l3 5 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z" />
        }
      }

      @if (face(); as face) {
        <!-- What is behind the head. -->
        @switch (who()) {
          @case ('brandt') {
            <path fill="#8f8a94" d="M-21 14C-25-14-17-30 0-30s25 16 21 44l-7 1V-8h-28v23z" />
          }
          @case ('seo') {
            <path fill="#2a2228" d="M-20 17c-4-31 4-46 20-46s24 15 20 46l-9 2V-8h-22v27z" />
          }
          @case ('roux') {
            <g fill="#2c1c22">
              @for (curl of curls; track $index) {
                <circle [attr.cx]="curl[0]" [attr.cy]="curl[1]" [attr.r]="curl[2]" />
              }
            </g>
          }
        }

        <path [attr.fill]="face.shade" d="M-7 14h14v14H-7z" />
        <path
          [attr.fill]="face.skin"
          d="M-16-6c0-13 7-19 16-19s16 6 16 19c0 14-7 25-16 25S-16 8-16-6z"
        />
        <path
          [attr.fill]="face.shade"
          opacity=".75"
          d="M16-6c0 14-7 25-16 25 7-5 10-13 10-24 0-8-1-14-4-18 7 3 10 9 10 17z"
        />

        <!-- Hair, and what is worn on the head. -->
        @switch (who()) {
          @case ('brandt') {
            <path
              fill="#b9b4bd"
              d="M-19-3c-1-17 6-26 19-26 12 0 20 8 19 26-3-8-6-12-9-14-8 5-18 6-24 5-2 2-4 5-5 9z"
            />
          }
          @case ('penrose') {
            <path fill="#5a4a42" d="M-16-8l2 9-3-2zM16-8l-2 9 3-2z" />
            <path fill="#245c9c" d="M-19-11c0-13 9-18 19-18s19 5 19 18z" />
            <path fill="#3a86d6" d="M-19-11c0-13 9-18 19-18 4 0 8 1 11 3C-2-26-9-20-10-11z" />
            <path fill="#1c4675" d="M-21-12h34c6 0 11 2 13 5-10-2-36-1-47 0z" />
          }
          @case ('dietz') {
            <path
              fill="#8a6a55"
              opacity=".55"
              d="M-16-7c0-12 7-18 16-18s16 6 16 18c-3-6-6-9-16-9s-13 3-16 9z"
            />
            <path
              fill="#8a6a55"
              opacity=".4"
              d="M-13 6c3 4 7 3 13 3s10 1 13-3c-2 8-7 13-13 13S-11 14-13 6z"
            />
          }
          @case ('seo') {
            <path
              fill="#2a2228"
              d="M-18 2c-3-20 5-30 18-30s21 10 18 30c-3-9-6-14-10-18-6 3-14 3-19 1-3 4-6 9-7 17z"
            />
            <path fill="#4c4250" d="M-9-19c4-5 12-7 18-3-6 0-11 1-15 4z" />
          }
          @case ('vik') {
            <path
              fill="#a9a6ae"
              d="M-18 1c-3-19 4-29 17-29 14 0 22 9 19 29l-3-1c0-7-1-11-4-14-8 1-15-1-19-5-2 5-6 8-7 19z"
            />
            <path fill="#c9c6cd" d="M-8-19c4-6 13-8 20-3-6-1-10 0-13 4-3 0-5 0-7-1z" />
          }
          @case ('marsh') {
            <!-- Grey hair below a straw hat with a wide brim. -->
            <path fill="#8a7f78" d="M-17-10h5l-2 16-4 5zM17-10h-5l2 16 4 5z" />
            <path fill="#d9b566" d="M-15-13c0-13 5-19 15-19s15 6 15 19z" />
            <path fill="#8d6a2c" d="M-15.500-17h31l.5 5h-32z" />
            <ellipse cy="-12" rx="29" ry="5" fill="#e6c67c" />
            <path fill="#b8924a" d="M-29-12c6 4 16 5 29 5s23-1 29-5c-2 5-13 7-29 7s-27-2-29-7z" />
            <path
              d="M-10-28l-2 10M-3-31l-1 13M4-31l1 13M10-28l2 10"
              stroke="#b8924a"
              stroke-width="1.2"
            />
          }
          @case ('roux') {
            <path fill="#2c1c22" d="M-16-8c1-11 7-17 16-17s15 6 16 17c-6-7-10-8-16-8s-10 1-16 8z" />
            <path d="M-18-13h36" stroke="#4a3138" stroke-width="4" />
            <g fill="#f2a154" stroke="#4a3138" stroke-width="2">
              <rect x="-15" y="-20" width="13" height="9" rx="4" />
              <rect x="2" y="-20" width="13" height="9" rx="4" />
            </g>
            <path d="M-12-18l4 0M5-18l4 0" stroke="#e9dcbc" stroke-width="1.6" />
          }
        }

        @for (x of [-6.5, 6.5]; track x) {
          <ellipse class="eye" [attr.cx]="x" [attr.cy]="face.eyes" rx="2" ry="2.3" fill="#2a1c1a" />
        }
        @if (face.brow; as brow) {
          <path
            [attr.d]="
              'M-10.5 ' + brow.y + 'l7 ' + brow.slope + 'M10.5 ' + brow.y + 'l-7 ' + brow.slope
            "
            [attr.stroke]="brow.colour"
            stroke-width="2"
            stroke-linecap="round"
          />
        }
        @if (who() === 'penrose') {
          <g fill="rgb(191 224 238 / 25%)" stroke="#e9d39b" stroke-width="1.8">
            <circle cx="-7" cy="-2" r="6" />
            <circle cx="7" cy="-2" r="6" />
            <path d="M-1-2h2" />
          </g>
        }
        <!-- The nose. -->
        <path
          d="M0-2l-2.4 6.5h3"
          fill="none"
          [attr.stroke]="face.shade"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        @switch (who()) {
          @case ('penrose') {
            <path fill="#e4ddd6" d="M0 6c4-2 10 0 12 5-5-1-8 1-12 0-4 1-7-1-12 0 2-5 8-7 12-5z" />
          }
          @case ('marsh') {
            <!-- Tired: the lines below the eyes. -->
            <path
              d="M-9.500 3c2 1.500 4 1.500 6 0M3.500 3c2 1.500 4 1.500 6 0"
              fill="none"
              stroke="#ad7b59"
              stroke-width="1.500"
              stroke-linecap="round"
            />
          }
          @case ('dietz') {
            <path d="M4-14l7 12" stroke="#e9c4aa" stroke-width="1.8" stroke-linecap="round" />
          }
        }
        <path
          [attr.d]="face.mouth"
          fill="none"
          stroke="#6b2f2a"
          stroke-width="2"
          stroke-linecap="round"
        />
        @if (who() === 'seo') {
          <!-- A headset that is hardly there. -->
          <circle cx="-18" cy="1" r="3" fill="#97f0c4" />
          <path d="M-18 4c1 6 5 8 9 8" fill="none" stroke="#e9e4d8" stroke-width="1.6" />
          <circle cx="-8.5" cy="12" r="1.6" fill="#97f0c4" />
        }
        @if (who() === 'brandt') {
          <!-- The headset. -->
          <path
            d="M-19-2C-20-24-10-32 0-32S20-24 19-2"
            fill="none"
            stroke="#33292d"
            stroke-width="3"
          />
          <rect x="-23" y="-6" width="7" height="13" rx="3" fill="#33292d" />
          <path d="M-19 7c1 7 6 9 12 9" fill="none" stroke="#33292d" stroke-width="2" />
          <circle cx="-6" cy="16" r="2.4" fill="#7db8f0" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }

    svg {
      display: block;
      width: 100%;
      aspect-ratio: 1;
    }
  `,
})
export class Portrait {
  private readonly texts = inject(Texts);
  readonly who = input.required<PersonId>();

  protected readonly curls = CURLS;
  protected readonly background = computed(() => BACKGROUNDS[this.who()] ?? '#4b515c');
  protected readonly name = computed(() => personName(this.who(), this.texts));
  protected readonly coat = computed(() => {
    const who = this.who();
    return who === 'broadcast' ? undefined : COATS[who];
  });
  protected readonly helmet = computed(() => {
    const who = this.who();
    return who === 'you' || who === 'mandato' ? HELMETS[who] : undefined;
  });
  protected readonly face = computed(() => {
    const who = this.who();
    return who === 'you' || who === 'mandato' || who === 'broadcast' ? undefined : FACES[who];
  });
}
