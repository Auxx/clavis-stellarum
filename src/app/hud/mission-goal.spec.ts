import { TestBed } from '@angular/core/testing';
import { MissionGoal } from './mission-goal';

describe('MissionGoal', () => {
  function open(text: string | undefined) {
    const fixture = TestBed.createComponent(MissionGoal);
    fixture.componentRef.setInput('text', text);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const started: number[] = [];
    fixture.componentInstance.start.subscribe(() => started.push(1));
    const button = () => root.querySelector<HTMLButtonElement>('[data-testid="goal-start"]');
    return { fixture, root, started, button };
  }

  it('tells the goal, and has a button that starts the mission (AC-MIS-001.4)', () => {
    const { root, button, started } = open(
      "Set up a camp, survive red's raids and destroy its camp centre.",
    );
    expect(root.textContent).toContain(
      "Set up a camp, survive red's raids and destroy its camp centre.",
    );
    button()?.click();
    expect(started).toHaveLength(1);
  });

  it('shows nothing when there is no goal to tell', () => {
    const { root, button } = open(undefined);
    expect(button()).toBeNull();
    expect(root.textContent.trim()).toBe('');
  });

  it('is a dialog that is read out when it opens, with the button as the one thing to do', () => {
    const { root } = open('Goal');
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).not.toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
  });

  it('keeps the focus on the button, so that Enter starts the mission', () => {
    const { fixture, button } = open('Goal');
    fixture.detectChanges();
    expect(document.activeElement).toBe(button());
  });
});
