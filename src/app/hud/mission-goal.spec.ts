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
      "Set up a camp, survive El Mandato's raids and destroy its camp centre.",
    );
    expect(root.textContent).toContain(
      "Set up a camp, survive El Mandato's raids and destroy its camp centre.",
    );
    button()?.click();
    expect(started).toHaveLength(1);
  });

  it('shows nothing when there is no goal to tell', () => {
    const { root, button } = open(undefined);
    expect(button()).toBeNull();
    expect(root.textContent.trim()).toBe('');
  });

  it('is a modal dialog that is read out when it opens, with the button as the one thing to do', () => {
    const { root } = open('Goal');
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
  });

  it('gives the focus back when it is taken away', () => {
    const under = document.createElement('button');
    document.body.append(under);
    under.focus();
    const { fixture, root, button } = open('Not saved');
    document.body.append(root);
    button()?.focus();
    expect(document.activeElement).toBe(button());
    fixture.destroy();
    expect(document.activeElement).toBe(under);
    under.remove();
  });

  it('is named by its own title while another one is open', () => {
    const names = ['Arrival fee', 'Not saved'].map((title) => {
      const { fixture, root } = open('Text');
      fixture.componentRef.setInput('title', title);
      fixture.detectChanges();
      document.body.append(root);
      const id = root.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby') ?? '';
      return document.getElementById(id)?.textContent;
    });
    expect(names).toEqual(['Arrival fee', 'Not saved']);
  });

  it('takes no press beside the dialog, which would take the focus from the button', () => {
    const { root } = open('Goal');
    // The browser moves the focus and opens its menu by default.
    for (const type of ['mousedown', 'contextmenu']) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      root.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
  });

  it('covers nothing when there is no goal to tell', () => {
    const { fixture, root } = open(undefined);
    expect(root.classList).not.toContain('open');
    fixture.componentRef.setInput('text', 'Goal');
    fixture.detectChanges();
    expect(root.classList).toContain('open');
  });

  it('puts the focus on the button when the goal comes, so that Enter starts the mission', () => {
    // The mission screen is there before it knows the goal.
    const { fixture, button } = open(undefined);
    fixture.componentRef.setInput('text', 'Goal');
    fixture.detectChanges();
    expect(button()).not.toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('is not closed by the Enter that opened the mission, while it is held down', () => {
    const { button } = open('Goal');
    const press = (repeat: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true,
      });
      button()?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press(true)).toBe(true);
    expect(press(false)).toBe(false);
  });

  it('takes no press at first where it may come in the middle of play', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => void vi.useRealTimers());
    const fixture = TestBed.createComponent(MissionGoal);
    fixture.componentRef.setInput('text', 'Not saved');
    fixture.componentRef.setInput('delayMs', 600);
    document.body.append(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    vi.advanceTimersByTime(599);
    fixture.detectChanges();
    expect(button?.disabled).toBe(true);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(button?.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
  });
});
