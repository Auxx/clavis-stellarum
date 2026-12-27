import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { startingRanges, type WeaponRanges, weaponOf } from '../../game/combat/weapons';
import { RANGE_LIMITS } from '../../game/debug/debug-commands';
import type { MissionState } from '../../game/mission';
import { VALUES, WEAPON_TYPES, type WeaponType } from '../../game/values';
import { Texts } from '../i18n/texts';
import { nameKey } from './names';
import { DebugSettings } from './debug-settings';

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/** The kinds of weapon among the selected units and gun turrets, each once. */
export function selectedWeapons(
  { units, buildings }: Pick<MissionState, 'units' | 'buildings'>,
  selected: ReadonlySet<number>,
): WeaponType[] {
  const found = new Set<WeaponType | null>();
  for (const unit of units) if (selected.has(unit.id)) found.add(weaponOf(unit));
  for (const { id, type } of buildings) {
    if (selected.has(id) && type === 'gunTurret') found.add(type);
  }
  return WEAPON_TYPES.filter((weapon) => found.has(weapon));
}

/** How far the unit or gun turret with a weapon sees. */
function visionOf(weapon: WeaponType): number {
  if (weapon === 'gunTurret') return VALUES.buildings[weapon].vision;
  if (weapon === 'deployedMech') return VALUES.mech.deployedVision;
  return VALUES.units[weapon].vision;
}

/** The ranges as text, one line for each weapon, changed or not. */
function asText(ranges: Readonly<WeaponRanges>, texts: Texts): string {
  const starting = startingRanges();
  return WEAPON_TYPES.map((weapon) => {
    const was = ranges[weapon] === starting[weapon] ? '' : ` (was ${starting[weapon]})`;
    return `${texts.text(nameKey(weapon))}: ${ranges[weapon]}${was}`;
  }).join('\n');
}

/**
 * Sliders for the debug panel that change how far the weapons of what is selected reach
 * (AC-APP-006.7). They only change the settings, from which the mission screen tells the
 * mission. It reads what is selected as long as it exists.
 */
@Component({
  selector: 'app-weapon-ranges',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (weapons().length > 0) {
      <ul>
        <!-- By weapon, so that a new reading leaves a slider that is held or focused alone. -->
        @for (weapon of weapons(); track weapon) {
          <li>
            <label [for]="'debug-range-' + weapon">{{ texts.text(nameKey(weapon)) }}</label>&ngsp;
            <input
              type="range"
              [id]="'debug-range-' + weapon"
              [attr.data-testid]="'debug-range-' + weapon"
              [min]="limits.min"
              [max]="limits.max"
              [step]="limits.step"
              [value]="ranges()[weapon]"
              (input)="change(weapon, $event)"
            />
            <span>{{ ranges()[weapon] }} (starts at {{ starting[weapon] }})</span>
            @if (ranges()[weapon] > visionOf(weapon)) {
              <!-- Allowed, but a unit fires only at what its side sees (D-31.8). -->
              <span class="note">Longer than it sees ({{ visionOf(weapon) }})</span>
            }
          </li>
        }
      </ul>
    } @else {
      <p>Select a unit with a weapon</p>
    }
    <p>A change counts for both sides</p>
    <button type="button" data-testid="debug-copy-ranges" (click)="copy()">
      {{ copied() ? 'Copied' : 'Copy ranges' }}
    </button>
    @if (textToCopy(); as text) {
      <label for="debug-ranges-text">Copy this text</label>
      <!-- The menu of a long press is how a phone copies it, so the panel must not stop it. -->
      <textarea
        #field
        id="debug-ranges-text"
        readonly
        rows="6"
        [value]="text"
        (contextmenu)="$event.stopPropagation()"
      ></textarea>
    }
    <button type="button" data-testid="debug-reset-ranges" (click)="reset()">Reset ranges</button>
  `,
  styles: `
    /* The panel is narrow on a phone, so everything wraps. */
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0.25rem;
      padding: 0 0.5rem 0.5rem;
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }

    p,
    ul {
      margin: 0;
      padding: 0;
    }

    ul {
      list-style: none;
    }

    label,
    li span {
      display: block;
    }

    /* At least 44 CSS pixels high, like the buttons (AC-APP-003.4). */
    input {
      width: 100%;
      height: 44px;
      margin: 0;
      accent-color: var(--ui-text);
    }

    .note {
      text-decoration: underline;
    }

    button {
      min-height: 44px;
      padding: 0.25rem 0.5rem;
      border: 1px solid rgb(var(--ui-light) / 60%);
      border-radius: 4px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font: inherit;
      font-size: 0.875rem;
      line-height: 1.35;
      text-align: left;
    }

    textarea {
      box-sizing: border-box;
      width: 100%;
      border: 1px solid rgb(var(--ui-light) / 60%);
      border-radius: 4px;
      background: var(--ui-dark);
      color: var(--ui-text);
      font: inherit;
      /* Safari on a phone zooms in on a smaller field that gets the focus (AC-APP-003.5). */
      font-size: 1rem;
      resize: none;
      user-select: text;
    }

    /* Inside the panel, which would cut off an outline around them. */
    input:focus-visible,
    button:focus-visible,
    textarea:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -2px;
    }
  `,
})
export class WeaponRangesPanel implements OnInit {
  /** Reads the kinds of weapon among what is selected. */
  readonly read = input.required<() => readonly WeaponType[]>();
  protected readonly texts = inject(Texts);
  protected readonly nameKey = nameKey;
  protected readonly limits = RANGE_LIMITS;
  protected readonly starting = startingRanges();
  protected readonly visionOf = visionOf;
  protected readonly ranges = inject(DebugSettings).weaponRanges;
  protected readonly weapons = signal<readonly WeaponType[]>([]);
  /** The ranges that "Copy ranges" was last pressed for, and whether the clipboard took them. */
  private readonly copying = signal<{ ranges: WeaponRanges; taken: boolean } | undefined>(
    undefined,
  );
  /** Only of the ranges as they are now, so that nothing tells of old numbers. */
  private readonly current = computed(() => {
    const copying = this.copying();
    return copying?.ranges === this.ranges() ? copying : undefined;
  });
  protected readonly copied = computed(() => this.current()?.taken === true);
  /** Shown for the player to copy, when the clipboard is not to be had. */
  protected readonly textToCopy = computed(() => {
    const current = this.current();
    return current && !current.taken ? asText(current.ranges, this.texts) : undefined;
  });
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Selects the text when the field appears, and after each further press.
    afterRenderEffect(() => {
      this.copying();
      const field = this.field()?.nativeElement;
      field?.focus();
      field?.select();
    });
  }

  ngOnInit(): void {
    const update = () => this.weapons.set(this.read()());
    update();
    const timer = setInterval(update, UPDATE_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected change(weapon: WeaponType, event: Event): void {
    const range = (event.target as HTMLInputElement).valueAsNumber;
    this.ranges.update((ranges) => ({ ...ranges, [weapon]: range }));
  }

  protected async copy(): Promise<void> {
    const ranges = this.ranges();
    let taken = true;
    try {
      // Missing on a page that is not served over https, which then throws here.
      await navigator.clipboard.writeText(asText(ranges, this.texts));
    } catch {
      taken = false;
    }
    this.copying.set({ ranges, taken });
  }

  protected reset(): void {
    this.ranges.set(startingRanges());
  }
}
