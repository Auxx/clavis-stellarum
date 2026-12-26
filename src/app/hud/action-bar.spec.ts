import { TestBed } from '@angular/core/testing';
import { ActionBar, TOUCH_DEVICE } from './action-bar';

describe('ActionBar', () => {
  function open(
    inputs: {
      boxNext?: boolean;
      camp?: boolean;
      touch?: boolean;
      minimap?: 'open' | 'closed';
    } = {},
  ) {
    TestBed.overrideProvider(TOUCH_DEVICE, { useValue: inputs.touch ?? true });
    const fixture = TestBed.createComponent(ActionBar);
    fixture.componentRef.setInput('boxNext', inputs.boxNext ?? false);
    fixture.componentRef.setInput('hasCamp', inputs.camp ?? true);
    fixture.componentRef.setInput('minimap', inputs.minimap);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="action-${name}"]`);
    return { fixture, button };
  }

  it('has buttons to go home and to draw a box, which need no selection (D-35.4)', () => {
    const { button } = open();
    for (const name of ['home', 'box']) expect(button(name)?.disabled).toBe(false);
  });

  it('says what each button does', () => {
    const { button } = open();
    expect(button('box')?.textContent.trim()).toBe('Select units');
    expect(button('home')?.textContent.trim()).toBe('Show camp');
  });

  it('tells what each button asks for when pressed', () => {
    const { fixture, button } = open();
    const pressed: string[] = [];
    const bar = fixture.componentInstance;
    bar.box.subscribe(() => pressed.push('box'));
    bar.home.subscribe(() => pressed.push('home'));
    for (const name of ['box', 'home']) button(name)?.click();
    expect(pressed).toEqual(['box', 'home']);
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
    expect(button('home')).not.toBeNull();
  });

  it('shows the camp button only while there is a camp (AC-MAP-002.5)', () => {
    const { fixture, button } = open({ camp: false });
    expect(button('home')).toBeNull();
    expect(button('box')).not.toBeNull();
    fixture.componentRef.setInput('hasCamp', true);
    fixture.detectChanges();
    expect(button('home')).not.toBeNull();
  });

  it('has a button for the minimap only with a radar, which says what it does (AC-RAD-003.1)', () => {
    const { fixture, button } = open();
    expect(button('map')).toBeNull();
    let pressed = 0;
    fixture.componentInstance.map.subscribe(() => pressed++);
    fixture.componentRef.setInput('minimap', 'closed');
    fixture.detectChanges();
    const map = button('map');
    expect(map?.textContent.trim()).toBe('Map');
    map?.click();
    expect(pressed).toBe(1);
    fixture.componentRef.setInput('minimap', 'open');
    fixture.detectChanges();
    // The same one, so that it keeps the focus.
    expect(button('map')).toBe(map);
    expect(map?.textContent.trim()).toBe('Close map');
  });

  it('does not open a menu on a right click or a long press', () => {
    const { button } = open();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    button('home')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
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
