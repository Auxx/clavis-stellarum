import { TestBed } from '@angular/core/testing';
import { DIALOGUE, type Line } from '../../game/story/dialogue';
import { Conversation } from './conversation';

const LINES: Line[] = [
  { who: 'brandt', key: 'arrivalFee.briefing.3' },
  { who: 'you', key: 'arrivalFee.briefing.2' },
  { who: 'brandt', key: 'arrivalFee.briefing.8' },
];

describe('Conversation', () => {
  function open(lines: readonly Line[] = LINES, action = 'Start mission') {
    const fixture = TestBed.createComponent(Conversation);
    fixture.componentRef.setInput('lines', lines);
    fixture.componentRef.setInput('action', action);
    const heard: string[] = [];
    fixture.componentInstance.finished.subscribe(() => heard.push('finished'));
    fixture.componentInstance.left.subscribe(() => heard.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const one = <T extends Element = HTMLElement>(selector: string) => {
      const element = root.querySelector<T>(selector);
      if (!element) throw new Error(`no ${selector}`);
      return element;
    };
    /** What can be seen and heard: not what only holds room for the other lines. */
    const shown = (selector: string) => one(`${selector} > .current`).textContent.trim();
    const next = () => one<HTMLButtonElement>('[data-testid="conversation-next"]');
    const leave = () => one<HTMLButtonElement>('[data-testid="conversation-leave"]');
    const label = () => shown('[data-testid="conversation-next"]');
    const press = (button: HTMLButtonElement) => {
      button.click();
      fixture.detectChanges();
    };
    const key = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      (document.activeElement ?? document.body).dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    const count = () => one('[data-testid="conversation-count"]').textContent.trim();
    const text = () => shown('[data-testid="conversation-text"]');
    const speaker = () => shown('[data-testid="conversation-speaker"]');
    return { fixture, root, heard, one, next, leave, label, press, key, count, text, speaker };
  }

  it('shows one line with portrait, name, role, text and how far along it is (AC-STO-005.1)', () => {
    const { one, speaker, text, count, label } = open();
    expect(one('app-portrait svg').getAttribute('aria-label')).toBe('Ilse Brandt');
    expect(speaker()).toContain('Ilse Brandt');
    expect(speaker()).toContain('Dispatcher');
    expect(text()).toBe('Their contract ended.');
    expect(count()).toBe('1 of 3');
    expect(label()).toBe('Next');
  });

  it('goes on with its button, which has the focus for Enter and the space bar (AC-STO-005.1)', () => {
    const { one, next, press, speaker, text, count } = open();
    expect(next().type).toBe('button');
    expect(document.activeElement).toBe(next());
    press(next());
    expect(one('app-portrait svg').getAttribute('aria-label')).toBe('You');
    expect(speaker()).toContain('Account 7741');
    expect(text()).toBe('What happened to the last one?');
    expect(count()).toBe('2 of 3');
  });

  it('shows the role of the player after the promotion (D-32.15)', () => {
    const { fixture, press, next, speaker } = open();
    fixture.componentRef.setInput('lines', DIALOGUE.hotEdge.briefing);
    fixture.detectChanges();
    press(next());
    expect(speaker()).toContain('Account 7741, camp manager');
    // Collateral is mission 5 or 6, and what is said after it is the same (D-56.25).
    fixture.componentRef.setInput('sixthWon', true);
    fixture.detectChanges();
    expect(speaker()).toContain('Account 7741, field manager');
  });

  it('goes on only once for a key that is held down (AC-STO-005.1)', () => {
    const { key } = open();
    expect(key({ key: 'Enter', repeat: true }).defaultPrevented).toBe(true);
    expect(key({ key: 'Enter' }).defaultPrevented).toBe(false);
  });

  it('reads out each new line with who speaks, and the name only once', () => {
    const { one, next, press } = open();
    const live = one('[aria-live="polite"]');
    expect(live.getAttribute('aria-atomic')).toBe('true');
    press(next());
    // What a screen reader is given: not what is hidden from it.
    const read = live.cloneNode(true) as HTMLElement;
    for (const hidden of read.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    expect(read.textContent.replace(/\s+/g, '')).toBe(
      'YouAccount7741,reconsquadleaderWhathappenedtothelastone?',
    );
    expect(one('app-portrait').getAttribute('aria-hidden')).toBe('true');
  });

  it('is a modal dialog, named by who speaks and described by what they say', () => {
    const { root, one } = open();
    const dialog = one('[role="dialog"]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const referred = (attribute: string) =>
      root.querySelector(`#${dialog.getAttribute(attribute)}`)?.textContent;
    expect(referred('aria-labelledby')).toContain('Ilse Brandt');
    expect(referred('aria-describedby')?.trim()).toBe('Their contract ended.');
  });

  it('holds room for every line and both labels of the button, so that nothing moves', () => {
    const { one } = open();
    const held = (selector: string) =>
      [...one(selector).querySelectorAll(':scope > [aria-hidden="true"]')].map((element) =>
        element.textContent.trim(),
      );
    expect(held('[data-testid="conversation-text"]')).toEqual([
      'Their contract ended.',
      'What happened to the last one?',
      'Then be quick.',
    ]);
    expect(held('[data-testid="conversation-speaker"]')).toHaveLength(LINES.length);
    expect(held('[data-testid="conversation-next"]')).toEqual(['Start mission']);
  });

  const toEnd = ({ next, press }: ReturnType<typeof open>) => {
    for (let line = 1; line < LINES.length; line++) press(next());
  };

  it('can be left at any line, and tells that it was not read to the end (AC-STO-005.2)', () => {
    for (let line = 0; line < LINES.length; line++) {
      const conversation = open();
      for (let gone = 0; gone < line; gone++) conversation.press(conversation.next());
      expect(conversation.leave().textContent.trim()).toBe('Leave');
      conversation.press(conversation.leave());
      expect(conversation.heard, `at line ${line + 1}`).toEqual(['left']);
    }
  });

  it('is left with Escape, once for a key that is held down (AC-STO-005.2)', () => {
    const { key, heard } = open();
    expect(key({ key: 'Escape' }).defaultPrevented).toBe(true);
    key({ key: 'Escape', repeat: true });
    expect(heard).toEqual(['left']);
  });

  it('starts from the beginning when it is opened again (AC-STO-005.2)', () => {
    const first = open();
    first.press(first.next());
    first.press(first.leave());
    first.fixture.destroy();
    expect(open().count()).toBe('1 of 3');
  });

  it('starts from the beginning when the lines change (AC-STO-005.2)', () => {
    const { fixture, next, press, count, text } = open();
    press(next());
    fixture.componentRef.setInput('lines', [
      { who: 'dietz', key: 'arrivalFee.hub.dietz.0' },
      ...LINES,
    ]);
    fixture.detectChanges();
    expect(count()).toBe('1 of 4');
    expect(text()).toBe("Sit down, boss. Sitting's free until six.");
  });

  it('says on the last line what it was given, and only there', () => {
    const conversation = open(LINES, 'Done');
    expect(conversation.label()).toBe('Next');
    conversation.press(conversation.next());
    expect(conversation.label()).toBe('Next');
    conversation.press(conversation.next());
    expect(conversation.label()).toBe('Done');
  });

  it('tells that it was read to the end when the last button is pressed', () => {
    const conversation = open();
    toEnd(conversation);
    expect(conversation.heard).toEqual([]);
    conversation.press(conversation.next());
    expect(conversation.heard).toEqual(['finished']);
  });

  it('keeps the focus in the dialog on Tab and Shift+Tab', () => {
    const { key, next, leave } = open();
    for (const shiftKey of [false, true]) {
      for (const expected of [leave, next, leave]) {
        expect(key({ key: 'Tab', shiftKey }).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(expected());
      }
      next().focus();
    }
  });

  it('takes no press beside the buttons, which would take the focus from them', () => {
    const { root } = open();
    for (const type of ['mousedown', 'contextmenu']) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      root.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
  });

  describe('when it closes', () => {
    let opener: HTMLButtonElement;
    const enter = (init: KeyboardEventInit, type = 'keydown') => {
      const event = new KeyboardEvent(type, {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        ...init,
      });
      opener.dispatchEvent(event);
      return event.defaultPrevented;
    };

    beforeEach(() => {
      opener = document.body.appendChild(document.createElement('button'));
      opener.focus();
    });
    afterEach(() => opener.remove());

    it('gives the focus back to where it came from', () => {
      const { fixture, next } = open();
      expect(document.activeElement).toBe(next());
      fixture.destroy();
      expect(document.activeElement).toBe(opener);
    });

    it('keeps a held Enter from pressing what has the focus then (AC-STO-005.1)', () => {
      open().fixture.destroy();
      expect(enter({ repeat: true })).toBe(true);
      expect(enter({ repeat: true })).toBe(true);
      enter({}, 'keyup');
      expect(enter({})).toBe(false);
    });

    it('takes a new press of Enter at once, also if it saw no key go up', () => {
      open().fixture.destroy();
      expect(enter({})).toBe(false);
      expect(enter({ repeat: true })).toBe(false);
    });

    it('no longer takes Escape or Tab', () => {
      const { fixture, key, heard } = open();
      fixture.destroy();
      expect(key({ key: 'Escape' }).defaultPrevented).toBe(false);
      expect(key({ key: 'Tab' }).defaultPrevented).toBe(false);
      expect(heard).toEqual([]);
    });
  });
});
