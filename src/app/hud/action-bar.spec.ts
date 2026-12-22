import { TestBed } from '@angular/core/testing';
import { ActionBar, TOUCH_DEVICE } from './action-bar';

describe('ActionBar', () => {
  function open(inputs: { hasSelection?: boolean; boxNext?: boolean; touch?: boolean } = {}) {
    TestBed.overrideProvider(TOUCH_DEVICE, { useValue: inputs.touch ?? true });
    const fixture = TestBed.createComponent(ActionBar);
    fixture.componentRef.setInput('hasSelection', inputs.hasSelection ?? false);
    fixture.componentRef.setInput('boxNext', inputs.boxNext ?? false);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="action-${name}"]`);
    return { fixture, button };
  }

  it('has buttons to clear the selection, stop, draw a box and go home', () => {
    const { button } = open();
    for (const name of ['clear', 'stop', 'box', 'home']) expect(button(name)).not.toBeNull();
  });

  it('disables the selection buttons with nothing selected (AC-CTL-001.6, AC-CTL-002.5)', () => {
    const { button } = open({ hasSelection: false });
    expect(button('clear')?.disabled).toBe(true);
    expect(button('stop')?.disabled).toBe(true);
    expect(button('home')?.disabled).toBe(false);
    expect(button('box')?.disabled).toBe(false);
  });

  it('enables them once something is selected', () => {
    const { fixture, button } = open({ hasSelection: false });
    fixture.componentRef.setInput('hasSelection', true);
    fixture.detectChanges();
    expect(button('clear')?.disabled).toBe(false);
    expect(button('stop')?.disabled).toBe(false);
  });

  it('says what each button does', () => {
    const { button } = open();
    expect(button('clear')?.getAttribute('aria-label')).toBe('Clear selection');
    expect(button('stop')?.getAttribute('aria-label')).toBe('Stop');
    expect(button('box')?.getAttribute('aria-label')).toBe('Select with a box');
    expect(button('home')?.getAttribute('aria-label')).toBe('Go to camp');
  });

  it('tells what each button asks for when pressed', () => {
    const { fixture, button } = open({ hasSelection: true });
    const pressed: string[] = [];
    const bar = fixture.componentInstance;
    bar.clear.subscribe(() => pressed.push('clear'));
    bar.stop.subscribe(() => pressed.push('stop'));
    bar.box.subscribe(() => pressed.push('box'));
    bar.home.subscribe(() => pressed.push('home'));
    for (const name of ['clear', 'stop', 'box', 'home']) button(name)?.click();
    expect(pressed).toEqual(['clear', 'stop', 'box', 'home']);
  });

  it('shows whether box selection is on (AC-CTL-001.3)', () => {
    const { fixture, button } = open({ boxNext: false });
    expect(button('box')?.getAttribute('aria-pressed')).toBe('false');
    fixture.componentRef.setInput('boxNext', true);
    fixture.detectChanges();
    expect(button('box')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the box button only on touch devices', () => {
    const { button } = open({ touch: false });
    expect(button('box')).toBeNull();
    for (const name of ['clear', 'stop', 'home']) expect(button(name)).not.toBeNull();
  });

  it('keeps every button at least 44 × 44 CSS pixels (AC-APP-003.4)', () => {
    const { fixture } = open();
    const root = fixture.nativeElement as HTMLElement;
    // jsdom has no layout, so the rule is read from the styles.
    const css = Array.from(document.head.querySelectorAll('style'))
      .map((style) => style.textContent)
      .join('');
    expect(css).toMatch(/min-width:\s*44px/);
    expect(css).toMatch(/min-height:\s*44px/);
    expect(root.querySelectorAll('button').length).toBeGreaterThan(0);
  });
});

describe('TOUCH_DEVICE', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([true, false])('follows whether any pointer is coarse (%s)', (coarse) => {
    const matchMedia = vi.fn(() => ({ matches: coarse }));
    vi.stubGlobal('matchMedia', matchMedia);
    expect(TestBed.inject(TOUCH_DEVICE)).toBe(coarse);
    expect(matchMedia).toHaveBeenCalledWith('(any-pointer: coarse)');
  });
});
