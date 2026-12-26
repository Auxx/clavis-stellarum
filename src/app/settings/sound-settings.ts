import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Texts } from '../i18n/texts';
import { SOUND_GROUPS, type SoundGroup, type SoundName } from '../sound/sound-list';
import { Sounds } from '../sound/sounds';
import { Volumes } from '../sound/volumes';

/** What is played to hear the volume of each group (AC-SET-002.2). */
const SAMPLES: Readonly<Record<SoundGroup, SoundName>> = {
  game: 'rifleInfantry',
  interface: 'button',
  notifications: 'alert',
};

/** The section "Sound" of the settings (REQ-SET-002). */
@Component({
  selector: 'app-sound-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups; track group) {
      <div class="volume">
        <label [for]="'volume-' + group">{{ name(group) }}</label>
        <!-- A screen reader gets the value from the slider. -->
        <span class="value" aria-hidden="true">{{ percent(group) }}</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          [id]="'volume-' + group"
          [attr.data-testid]="'volume-' + group"
          [value]="volumes.volume(group)"
          [style.--volume]="volumes.volume(group) / 100"
          [attr.aria-valuetext]="percent(group)"
          (input)="move(group, $event)"
          (change)="playSample(group)"
        />
      </div>
    }
    <button
      type="button"
      class="button mute"
      data-testid="mute-all"
      [attr.aria-pressed]="volumes.muted()"
      (click)="volumes.setMuted(!volumes.muted())"
    >
      <!-- The box is ticked while it is pressed, so that colour isn't all that says so. -->
      <span class="box" aria-hidden="true">
        @if (volumes.muted()) {
          <svg class="tick" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" /></svg>
        }
      </span>
      {{ texts.text('settings.sound.muteAll') }}
    </button>
  `,
  styles: `
    .volume {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: 0.75rem;
      padding-top: 0.25rem;
    }

    .value {
      color: rgb(var(--ui-light) / 80%);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }

    /*
     * 44 pixels high, so that a finger finds it. Drawn here, because browsers make the empty part of
     * the track white, which is brighter than anything in the interface may be.
     */
    input {
      --thumb: 1.25rem;
      /* The middle of the thumb, which stays inside the track at both ends. */
      --filled: calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--volume));

      grid-column: 1 / -1;
      width: 100%;
      height: 44px;
      margin: 0;
      background: none;
      appearance: none;
      cursor: pointer;
    }

    /* One rule for each browser, because one that a browser doesn't know makes it drop the rule. */
    input::-webkit-slider-runnable-track {
      height: 6px;
      border-radius: 3px;
      background: linear-gradient(
        to right,
        var(--ui-accent-light) var(--filled),
        rgb(var(--ui-light) / 25%) var(--filled)
      );
    }

    input::-moz-range-track {
      height: 6px;
      border-radius: 3px;
      background: linear-gradient(
        to right,
        var(--ui-accent-light) var(--filled),
        rgb(var(--ui-light) / 25%) var(--filled)
      );
    }

    input::-webkit-slider-thumb {
      box-sizing: border-box;
      width: var(--thumb);
      height: var(--thumb);
      border: 0;
      border-radius: 50%;
      background: var(--ui-text);
      margin-top: calc((6px - var(--thumb)) / 2);
      appearance: none;
    }

    input::-moz-range-thumb {
      box-sizing: border-box;
      width: var(--thumb);
      height: var(--thumb);
      border: 0;
      border-radius: 50%;
      background: var(--ui-text);
    }

    input:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -2px;
    }

    .mute {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }

    .box {
      box-sizing: border-box;
      display: grid;
      width: 1.25rem;
      height: 1.25rem;
      border: 2px solid currentColor;
      border-radius: 4px;
    }

    .tick {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* A phone held sideways has the width for one line each, and not the height for two. */
    @media (max-height: 30rem) {
      .volume {
        grid-template-columns: 8.5rem minmax(0, 1fr) 3rem;
        align-items: center;
        padding-top: 0;
      }

      input {
        grid-area: 1 / 2;
      }

      .value {
        grid-area: 1 / 3;
      }
    }
  `,
})
export class SoundSettings {
  protected readonly texts = inject(Texts);
  protected readonly volumes = inject(Volumes);
  private readonly sounds = inject(Sounds);
  protected readonly groups = SOUND_GROUPS;

  protected name(group: SoundGroup): string {
    return this.texts.text(`settings.sound.${group}`);
  }

  protected percent(group: SoundGroup): string {
    const percent = this.texts.number(this.volumes.volume(group));
    return this.texts.text('settings.sound.percent', { percent });
  }

  /** The volume follows the slider at once (AC-SET-001.3). */
  protected move(group: SoundGroup, { target }: Event): void {
    this.volumes.setVolume(group, Number((target as HTMLInputElement).value));
  }

  /** Only once the slider is let go, or a key has moved it. */
  protected playSample(group: SoundGroup): void {
    if (!this.volumes.muted()) this.sounds.play(SAMPLES[group]);
  }
}
