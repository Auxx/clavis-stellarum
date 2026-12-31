import { TestBed } from '@angular/core/testing';
import { BankPanel } from './bank-panel';
import type { Bank } from './hud-state';

const READY: Bank = {
  id: 7,
  percent: 100,
  refusal: null,
  seconds: 0,
  flareComing: false,
  greatFlare: false,
  shieldsDark: 0,
};

describe('BankPanel (REQ-BLD-008)', () => {
  function open(bank: Bank | undefined) {
    const fixture = TestBed.createComponent(BankPanel);
    fixture.componentRef.setInput('bank', bank);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const pressed: number[] = [];
    fixture.componentInstance.overcharge.subscribe((id) => pressed.push(id));
    const find = <T extends HTMLElement>(testId: string) =>
      root.querySelector<T>(`[data-testid="${testId}"]`);
    return {
      root,
      pressed,
      button: () => find<HTMLButtonElement>('overcharge'),
      state: () => find('bank-state')?.textContent,
      charge: () => find('bank-charge')?.textContent,
      shields: () => find('bank-shields')?.textContent,
    };
  }

  it('shows nothing without a bank', () => {
    expect(open(undefined).root.textContent?.trim()).toBe('');
  });

  it('shows how full it is, in words and as a bar (AC-BLD-008.3)', () => {
    const { root, charge } = open({ ...READY, percent: 43, refusal: 'not full' });
    expect(charge()).toBe('43% full');
    expect(root.querySelector('progress')?.value).toBe(43);
  });

  it('sends the id of a full bank when it is pressed (AC-BLD-008.4)', () => {
    const { button, pressed, state } = open(READY);
    button()?.click();
    expect(pressed).toEqual([7]);
    expect(state()).toBe('Ready');
  });

  it('can be pressed when a flare is coming, and says what that risks (AC-BLD-008.8)', () => {
    const { button, state } = open({ ...READY, flareComing: true });
    expect(button()?.disabled).toBe(false);
    expect(state()).toBe(
      'A flare is coming. If it starts during the overcharge, there is a blackout.',
    );
  });

  it('calls a great flare by its name (AC-ECO-007.7)', () => {
    expect(open({ ...READY, flareComing: true, greatFlare: true }).state()).toBe(
      'A great flare is coming. If it starts during the overcharge, there is a blackout.',
    );
    expect(open({ ...READY, refusal: 'flare', greatFlare: true }).state()).toBe(
      'Not during a great flare',
    );
  });

  it.each([
    ['not full', 'It must be full first'],
    ['flare', 'Not during a flare'],
    ['under way', 'Overcharging, 12 s left'],
    ['blackout', 'Blackout, 12 s left'],
  ] as const)('is off and says why: %s (AC-BLD-008.4, 008.6, 008.8)', (refusal, text) => {
    const { button, state, pressed } = open({ ...READY, refusal, seconds: 12 });
    expect(button()?.disabled).toBe(true);
    button()?.click();
    expect(pressed).toEqual([]);
    expect(state()).toBe(text);
  });

  it('says that shields go dark afterwards while the player has a carrier (AC-UNT-017.5)', () => {
    expect(open(READY).shields()).toBeUndefined();
    const { button, state, shields, root } = open({ ...READY, shieldsDark: 25 });
    expect(shields()).toBe('Afterwards all shields go dark for 25 s');
    expect(state()).toBe('Ready');
    // It is part of what is said of the button, too.
    const ids = button()?.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(ids.map((id) => root.querySelector(`#${id}`)?.textContent)).toEqual([
      'Ready',
      'Afterwards all shields go dark for 25 s',
    ]);
  });
});
