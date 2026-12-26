import { TestBed } from '@angular/core/testing';
import { isHeardButton } from '../sound/button-sounds';
import { UnitActions } from './unit-actions';

describe('UnitActions', () => {
  function open(hasSelection: boolean, hasUnits: boolean) {
    const fixture = TestBed.createComponent(UnitActions);
    fixture.componentRef.setInput('hasSelection', hasSelection);
    fixture.componentRef.setInput('hasUnits', hasUnits);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="action-${name}"]`);
    return { fixture, root, button };
  }

  it('shows nothing without a selection (D-35.4)', () => {
    expect(open(false, false).root.querySelector('button')).toBeNull();
  });

  it('only clears a selected building, which has nothing to stop (AC-CTL-001.6)', () => {
    const { button } = open(true, false);
    expect(button('clear')?.getAttribute('aria-label')).toBe('Clear selection');
    expect(button('stop')).toBeNull();
  });

  it('stops selected units and clears the selection (AC-CTL-001.6, AC-CTL-002.5)', () => {
    const { fixture, button } = open(true, true);
    const pressed: string[] = [];
    fixture.componentInstance.clear.subscribe(() => pressed.push('clear'));
    fixture.componentInstance.stop.subscribe(() => pressed.push('stop'));
    button('stop')?.click();
    button('clear')?.click();
    expect(pressed).toEqual(['stop', 'clear']);
  });

  it('plays no button sound for Stop, which is an order (AC-SND-001.4)', () => {
    const { button } = open(true, true);
    expect(isHeardButton(button('stop'))).toBe(false);
    expect(isHeardButton(button('clear'))).toBe(true);
  });

  it('takes no press of a double one on Cancel, which was in its place (D-35.4)', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const { fixture, button } = open(true, true);
    const cleared = vi.fn();
    fixture.componentInstance.clear.subscribe(cleared);
    const tap = () =>
      button('clear')?.dispatchEvent(
        new PointerEvent('click', { pointerType: 'touch', cancelable: true }),
      );
    now.mockReturnValue(1300);
    // Prevented, so that it isn't heard.
    expect(tap()).toBe(false);
    expect(cleared).not.toHaveBeenCalled();
    now.mockReturnValue(1500);
    expect(tap()).toBe(true);
    expect(cleared).toHaveBeenCalledOnce();
    now.mockRestore();
  });

  it('opens no menu on a right click', () => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    open(true, true).button('clear')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
