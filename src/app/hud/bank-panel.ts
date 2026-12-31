import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Texts } from '../i18n/texts';
import type { Bank } from './hud-state';
import { nameKey } from './names';

/**
 * How full the selected capacitor bank is (AC-BLD-008.3), and the button that starts an overcharge,
 * with why it can't be pressed or what to mind (AC-BLD-008.4, 008.8, AC-UNT-017.5). It only shows what it is given
 * and says what was pressed.
 */
@Component({
  selector: 'app-bank-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (bank(); as now) {
      <div class="corner">
        <section
          animate.enter="slide-in"
          animate.leave="slide-out"
          [attr.aria-label]="texts.text(nameKey('capacitorBank'))"
        >
          <h2>{{ texts.text(nameKey('capacitorBank')) }}</h2>
          <div class="filling">
            <progress
              max="100"
              [value]="now.percent"
              [attr.aria-label]="texts.text('hud.bank.progress')"
            ></progress>
            <span class="charge" data-testid="bank-charge">{{
              texts.text('hud.bank.charge', { percent: texts.number(now.percent) })
            }}</span>
          </div>
          <button
            type="button"
            class="button"
            data-testid="overcharge"
            [attr.aria-describedby]="now.shieldsDark > 0 ? 'bank-state bank-shields' : 'bank-state'"
            [disabled]="now.refusal !== null"
            (click)="overcharge.emit(now.id)"
          >
            {{ texts.text('hud.bank.overcharge') }}
          </button>
          <p id="bank-state" data-testid="bank-state">{{ state() }}</p>
          @if (now.shieldsDark > 0) {
            <p id="bank-shields" data-testid="bank-shields">{{ shields() }}</p>
          }
        </section>
      </div>
    }
  `,
  styleUrl: './panel.css',
  styles: `
    .charge {
      position: relative;
      display: block;
      padding: 0.5rem 0.75rem;
    }

    p {
      margin: 0;
    }
  `,
})
export class BankPanel {
  /** The selected capacitor bank, if there is one. */
  readonly bank = input.required<Bank | undefined>();
  /** The button was pressed, for the bank with this id. */
  readonly overcharge = output<number>();

  protected readonly texts = inject(Texts);
  protected readonly nameKey = nameKey;

  /** What an overcharge does to shields once it ends. */
  protected readonly shields = computed(() =>
    this.texts.text('hud.bank.shieldsDark', {
      seconds: this.texts.number(this.bank()?.shieldsDark ?? 0),
    }),
  );

  /** Why it can't start an overcharge, or that it can. */
  protected readonly state = computed(() => {
    const bank = this.bank();
    if (!bank) return '';
    const seconds = this.texts.number(bank.seconds);
    switch (bank.refusal) {
      case 'blackout':
        return this.texts.text('hud.bank.blackout', { seconds });
      case 'under way':
        return this.texts.text('hud.bank.underWay', { seconds });
      case 'flare':
        return this.texts.text(bank.greatFlare ? 'hud.bank.greatFlare' : 'hud.bank.flare');
      case 'not full':
        return this.texts.text('hud.bank.notFull');
      case null:
        if (!bank.flareComing) return this.texts.text('hud.bank.ready');
        return this.texts.text(
          bank.greatFlare ? 'hud.bank.greatFlareComing' : 'hud.bank.flareComing',
        );
    }
  });
}
