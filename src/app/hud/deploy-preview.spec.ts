import { TestBed } from '@angular/core/testing';
import { isHeardButton } from '../sound/button-sounds';
import { DeployBar } from './deploy-preview';

describe('DeployBar', () => {
  function open(stage: 'none' | 'available' | 'previewing', fits = true) {
    const fixture = TestBed.createComponent(DeployBar);
    fixture.componentRef.setInput('stage', stage);
    fixture.componentRef.setInput('fits', fits);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="deploy-${name}"]`);
    const pressed: string[] = [];
    fixture.componentInstance.start.subscribe(() => pressed.push('start'));
    fixture.componentInstance.confirm.subscribe(() => pressed.push('confirm'));
    fixture.componentInstance.dismiss.subscribe(() => pressed.push('cancel'));
    return { fixture, button, pressed };
  }

  it('has no button with no mobile camp selected', () => {
    const { button } = open('none');
    for (const name of ['start', 'confirm', 'cancel']) expect(button(name)).toBeNull();
  });

  it('has a deploy button for a selected mobile camp (AC-BLD-001.1)', () => {
    const { button, pressed } = open('available');
    expect(button('start')?.getAttribute('aria-label')).toBe('Deploy camp');
    expect(button('confirm')).toBeNull();
    expect(button('cancel')).toBeNull();
    button('start')?.click();
    expect(pressed).toEqual(['start']);
  });

  it('says that it deploys mechs, and how many (AC-UNT-011.2)', () => {
    const { fixture, button } = open('available');
    const label = (mechs: number) => {
      fixture.componentRef.setInput('mechs', mechs);
      fixture.detectChanges();
      return button('start')?.getAttribute('aria-label');
    };
    expect(label(1)).toBe('Deploy mech');
    expect(label(3)).toBe('Deploy 3 mechs');
    expect(button('start')?.textContent.trim()).toBe('Deploy');
  });

  it('has confirm and cancel buttons while previewing, and no deploy button', () => {
    const { button, pressed } = open('previewing');
    expect(button('start')).toBeNull();
    expect(button('confirm')?.disabled).toBe(false);
    button('confirm')?.click();
    button('cancel')?.click();
    expect(pressed).toEqual(['confirm', 'cancel']);
  });

  it("can't confirm where the camp centre doesn't fit, but can cancel (AC-BLD-001.2)", () => {
    const { button, pressed } = open('previewing', false);
    expect(button('confirm')?.disabled).toBe(true);
    button('confirm')?.click();
    button('cancel')?.click();
    expect(pressed).toEqual(['cancel']);
  });

  it('plays no button sound for Confirm, which gives an order (AC-SND-001.4)', () => {
    expect(isHeardButton(open('available').button('start'))).toBe(true);
    const { button } = open('previewing');
    expect(isHeardButton(button('confirm'))).toBe(false);
    expect(isHeardButton(button('cancel'))).toBe(true);
  });

  it('changes with the stage', () => {
    const { fixture, button } = open('available');
    fixture.componentRef.setInput('stage', 'previewing');
    fixture.detectChanges();
    expect(button('start')).toBeNull();
    expect(button('confirm')).not.toBeNull();
    fixture.componentRef.setInput('stage', 'none');
    fixture.detectChanges();
    expect(button('confirm')).toBeNull();
  });
});
