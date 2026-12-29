import { TestBed } from '@angular/core/testing';
import type { GoalView } from './hud-state';
import type { MessageView } from './message-history';
import { PauseMenu } from './pause-menu';
import { SETTLE_MS } from './settle';

describe('PauseMenu', () => {
  function open(paused = false) {
    const fixture = TestBed.createComponent(PauseMenu);
    const set = (value: boolean) => {
      fixture.componentRef.setInput('paused', value);
      fixture.detectChanges();
    };
    set(paused);
    const root = fixture.nativeElement as HTMLElement;
    // In the document, so that focus works.
    document.body.append(root);
    const events: string[] = [];
    const menu = fixture.componentInstance;
    menu.toggled.subscribe(() => events.push('toggle'));
    menu.restart.subscribe(() => events.push('restart'));
    menu.leave.subscribe(() => events.push('leave'));
    menu.settingsOpened.subscribe(() => events.push('settings'));
    const button = (name: string) =>
      root.querySelector<HTMLButtonElement>(`[data-testid="pause-${name}"]`);
    const press = (name: string) => {
      button(name)?.click();
      fixture.detectChanges();
    };
    const key = (type: 'keydown' | 'keyup', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent(type, {
        code: 'Space',
        bubbles: true,
        cancelable: true,
        ...init,
      });
      (document.activeElement ?? document.body).dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    const text = () => root.textContent.replace(/\s+/g, ' ').trim();
    return { fixture, root, set, events, button, press, key, text };
  }

  afterEach(() => document.body.replaceChildren());

  it('does not press one button after another while Enter is held', () => {
    const { button, key } = open(true);
    button('restart')?.focus();
    expect(key('keydown', { code: 'Enter', key: 'Enter' }).defaultPrevented).toBe(false);
    expect(key('keydown', { code: 'Enter', key: 'Enter', repeat: true }).defaultPrevented).toBe(
      true,
    );
  });

  it('leaves Enter to the buttons outside it', () => {
    const { key } = open(true);
    expect(key('keydown', { code: 'Enter', key: 'Enter', repeat: true }).defaultPrevented).toBe(
      false,
    );
  });

  it('leaves the space bar to its buttons after a key that never went up', () => {
    const { button, key } = open(true);
    key('keydown');
    button('restart')?.focus();
    key('keydown');
    expect(key('keyup').defaultPrevented).toBe(false);
  });

  describe('the goals (AC-STO-003.5)', () => {
    const GOALS: GoalView[] = [
      { id: 'a', text: 'Reach the rig', done: true, amount: '2/2', place: undefined },
      { id: 'b', text: 'Hold out', done: false, amount: '1:05', place: { x: 1, y: 2 } },
    ];

    it('lists all so far, with which are done, only while paused', () => {
      const { fixture, root, set } = open();
      fixture.componentRef.setInput('goals', GOALS);
      set(false);
      expect(root.querySelector('ul')).toBeNull();
      set(true);
      const items = [...root.querySelectorAll('.panel ul[aria-label="Goals"] li')];
      expect(items.map(({ textContent }) => textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'Done: Reach the rig',
        'Hold out 1:05',
      ]);
    });

    it('goes on listing them while it asks', () => {
      const { fixture, root, set, press } = open();
      fixture.componentRef.setInput('goals', GOALS);
      set(true);
      press('leave');
      expect(root.querySelectorAll('.panel li')).toHaveLength(2);
    });

    it('has no list in a mission without goals', () => {
      const { root } = open(true);
      expect(root.querySelector('ul')).toBeNull();
      expect(root.querySelector('.panel')?.classList.contains('with-goals')).toBe(false);
    });
  });

  describe('the messages (AC-STO-002.6)', () => {
    const MESSAGES: MessageView[] = [
      { who: 'brandt', text: 'Welcome', tick: 20 },
      { who: 'dietz', text: 'Hold on', tick: 400 },
    ];

    function withMessages(messages: readonly MessageView[] | undefined) {
      const opened = open();
      opened.fixture.componentRef.setInput('messages', messages);
      opened.set(true);
      return opened;
    }

    it('has a button with their number, disabled while there are none', () => {
      const { button } = withMessages(MESSAGES);
      expect(button('messages')?.textContent.replace(/\s+/g, ' ').trim()).toBe('Messages (2)');
      expect(button('messages')?.disabled).toBe(false);
      const none = withMessages([]);
      expect(none.button('messages')?.disabled).toBe(true);
      expect(none.button('messages')?.textContent).toContain('0');
    });

    const order = (root: HTMLElement) =>
      [...root.querySelectorAll<HTMLElement>('.panel button')].map(
        (button) => button.dataset['testid'],
      );

    it('has Continue last, below Restart, Leave, Messages and Settings (AC-MIS-004.6)', () => {
      const { root } = withMessages(MESSAGES);
      expect(order(root)).toEqual([
        'pause-restart',
        'pause-leave',
        'pause-messages',
        'pause-settings',
        'pause-continue',
      ]);
    });

    it('has the same order without messages (AC-MIS-004.6)', () => {
      const { root } = withMessages(undefined);
      expect(order(root)).toEqual([
        'pause-restart',
        'pause-leave',
        'pause-settings',
        'pause-continue',
      ]);
    });

    it('is not in a mission without a story, such as the practice battle', () => {
      const { button } = withMessages(undefined);
      expect(button('messages')).toBeNull();
    });

    it('opens them, and Back returns with the focus on the button', () => {
      const { root, button, press, text, fixture } = withMessages(MESSAGES);
      press('messages');
      expect(root.querySelectorAll('app-message-history li')).toHaveLength(2);
      expect(text()).toContain('Welcome');
      expect(button('continue')).toBeNull();
      root.querySelector<HTMLButtonElement>('[data-testid="messages-back"]')?.click();
      fixture.detectChanges();
      expect(root.querySelector('app-message-history')).toBeNull();
      expect(button('continue')).not.toBeNull();
      expect(document.activeElement).toBe(button('messages'));
    });

    it('goes back with Escape too, and the mission stays paused', () => {
      const { root, button, press, fixture, events } = withMessages(MESSAGES);
      press('messages');
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      (document.activeElement ?? document.body).dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(true);
      expect(root.querySelector('app-message-history')).toBeNull();
      expect(document.activeElement).toBe(button('messages'));
      expect(root.querySelector('.panel')).not.toBeNull();
      expect(events).toEqual([]);
      // Continue leads back to the mission.
      press('continue');
      expect(events).toEqual(['toggle']);
    });

    it('leaves Escape alone when it is not showing them', () => {
      const { fixture } = withMessages(MESSAGES);
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(false);
    });

    it('leaves Escape to the menu that hides the dialog on a narrow phone', () => {
      const { root, press, fixture } = withMessages(MESSAGES);
      press('messages');
      root.querySelector<HTMLElement>('.panel')?.style.setProperty('display', 'none');
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(false);
      expect(root.querySelector('app-message-history')).not.toBeNull();
    });

    it('goes back once while Escape is held down', () => {
      const { root, press, key } = withMessages(MESSAGES);
      press('messages');
      expect(key('keydown', { key: 'Escape', code: 'Escape', repeat: true }).defaultPrevented).toBe(
        false,
      );
      expect(root.querySelector('app-message-history')).not.toBeNull();
    });

    it('shows the dialog again, not the messages, after the game was continued', () => {
      const { root, press, set } = withMessages(MESSAGES);
      press('messages');
      set(false);
      set(true);
      expect(root.querySelector('app-message-history')).toBeNull();
    });
  });

  describe('pausing (AC-MIS-004.1)', () => {
    it('has one button, which says Pause and then Continue, and keeps the focus', () => {
      const { set, button, events, press } = open();
      const toggle = button('toggle');
      expect(toggle?.textContent.trim()).toBe('Pause');
      toggle?.focus();
      press('toggle');
      expect(events).toEqual(['toggle']);
      set(true);
      expect(button('toggle')).toBe(toggle);
      expect(toggle?.textContent.trim()).toBe('Continue');
      expect(document.activeElement).toBe(toggle);
    });

    it('announces that the mission is paused', () => {
      const { root, set } = open();
      // Always there, because a screen reader only announces what is added to it.
      const live = root.querySelector('[aria-live="polite"]');
      expect(live?.textContent.trim()).toBe('');
      set(true);
      expect(live?.textContent.trim()).toBe('Game paused');
      set(false);
      expect(live?.textContent.trim()).toBe('');
    });

    it('toggles with the space bar, and keeps it from doing anything else', () => {
      const { key, events } = open();
      expect(key('keydown').defaultPrevented).toBe(true);
      expect(key('keyup').defaultPrevented).toBe(true);
      expect(events).toEqual(['toggle']);
    });

    it('does not toggle again while the space bar is held down', () => {
      const { key, events } = open();
      key('keydown');
      expect(key('keydown', { repeat: true }).defaultPrevented).toBe(true);
      expect(events).toEqual(['toggle']);
    });

    it('leaves the space bar with Ctrl, Meta or Alt to the browser', () => {
      const { key, events } = open();
      for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
        expect(key('keydown', { [modifier]: true }).defaultPrevented).toBe(false);
      }
      expect(key('keydown', { code: 'KeyS' }).defaultPrevented).toBe(false);
      expect(events).toEqual([]);
    });

    it('takes the space bar from a button of the interface that has the focus', () => {
      const { key, events } = open();
      const other = document.body.appendChild(document.createElement('button'));
      other.focus();
      expect(key('keydown').defaultPrevented).toBe(true);
      expect(key('keyup').defaultPrevented).toBe(true);
      expect(events).toEqual(['toggle']);
    });

    it('takes the space bar before a widget that handles its own keys (D-29.2)', () => {
      const { key, events } = open();
      const other = document.body.appendChild(document.createElement('button'));
      const seen: string[] = [];
      for (const type of ['keydown', 'keyup']) {
        other.addEventListener(type, (event) => {
          seen.push((event as KeyboardEvent).code);
          event.stopPropagation();
        });
      }
      other.focus();
      key('keydown');
      key('keyup');
      expect(events).toEqual(['toggle']);
      expect(seen).toEqual([]);
      key('keydown', { code: 'Enter' });
      expect(seen).toEqual(['Enter']);
    });

    it('stops listening when it is destroyed', () => {
      const { fixture, key, events } = open();
      fixture.destroy();
      expect(key('keydown').defaultPrevented).toBe(false);
      expect(events).toEqual([]);
    });

    it('takes the space bar when its own button has the focus, without pressing it too', () => {
      const { button, key, events } = open(true);
      button('toggle')?.focus();
      expect(key('keydown').defaultPrevented).toBe(true);
      expect(events).toEqual(['toggle']);
    });

    it('leaves the space bar to its other buttons when one has the focus', () => {
      const { button, press, key, events } = open(true);
      const leaveAlone = (name: string) => {
        button(name)?.focus();
        expect(key('keydown').defaultPrevented).toBe(false);
        expect(key('keyup').defaultPrevented).toBe(false);
      };
      leaveAlone('restart');
      leaveAlone('leave');
      press('leave');
      leaveAlone('confirm');
      leaveAlone('cancel');
      expect(events).toEqual([]);
    });
  });

  describe('the menu (AC-MIS-004.4)', () => {
    it('offers to continue, restart or leave only while paused', () => {
      const { set, button } = open();
      expect(button('restart')).toBeNull();
      expect(button('leave')).toBeNull();
      set(true);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(button('restart')?.textContent.trim()).toBe('Restart');
      expect(button('leave')?.textContent.trim()).toBe('Leave');
    });

    for (const [choice, label, question] of [
      ['restart', 'Restart', 'Restart the mission? Your progress will be lost.'],
      ['leave', 'Leave', 'Leave the mission? Your progress will be lost.'],
    ] as const) {
      it(`asks before it does: ${choice}`, () => {
        const { button, press, events, text } = open(true);
        press(choice);
        expect(events).toEqual([]);
        expect(text()).toContain(question);
        expect(button('restart')).toBeNull();
        expect(button('leave')).toBeNull();
        expect(button('confirm')?.textContent.trim()).toBe(label);
        expect(button('cancel')?.textContent.trim()).toBe('Cancel');
        expect(document.activeElement).toBe(button('cancel'));
        press('confirm');
        expect(events).toEqual([choice]);
      });
    }

    it.each(['restart', 'leave'])(
      'has Cancel left of the button that does it, asked about %s (AC-APP-003.6)',
      (choice) => {
        const { root, press } = open(true);
        press(choice);
        const buttons = [...root.querySelectorAll<HTMLElement>('.panel button')];
        expect(buttons.map((button) => button.dataset['testid'])).toEqual([
          'pause-cancel',
          'pause-confirm',
        ]);
        // Nor does CSS move one, or Tab and a screen reader would not follow what is seen.
        expect(buttons.map((button) => getComputedStyle(button).order)).toEqual(['0', '0']);
      },
    );

    describe('and a double press (AC-APP-003.7)', () => {
      it.each(['restart', 'leave'])(
        'ignores one with a pointer right after the question about %s appears',
        (choice) => {
          const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
          onTestFinished(() => now.mockRestore());
          const { button, press, events } = open(true);
          press(choice);
          const tapAfter = (ms: number) => {
            now.mockReturnValue(1000 + ms);
            const event = new PointerEvent('click', { pointerType: 'touch', cancelable: true });
            button('confirm')?.dispatchEvent(event);
            return event;
          };
          // Prevented, so that it isn't heard either.
          expect(tapAfter(100).defaultPrevented).toBe(true);
          expect(events).toEqual([]);
          expect(tapAfter(SETTLE_MS).defaultPrevented).toBe(false);
          expect(events).toEqual([choice]);
        },
      );

      it.each(['restart', 'leave'])('takes the keyboard at once, asked about %s', (choice) => {
        const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
        onTestFinished(() => now.mockRestore());
        const { press, events } = open(true);
        press(choice);
        // A key presses a button with a click that has no pointer.
        press('confirm');
        expect(events).toEqual([choice]);
      });
    });

    describe('and a double press on what was where Continue is (AC-MIS-004.7)', () => {
      const WAYS_BACK = [
        ['Cancel after Restart', 'restart', '[data-testid="pause-cancel"]'],
        ['Cancel after Leave', 'leave', '[data-testid="pause-cancel"]'],
        ['Back from the messages', 'messages', '[data-testid="messages-back"]'],
      ] as const;

      /** Paused with messages, gone into one of the views at 1000 ms, and back at 2000 ms. */
      function goBack(opener: string, back: string) {
        const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
        onTestFinished(() => now.mockRestore());
        const opened = open();
        opened.fixture.componentRef.setInput('messages', [
          { who: 'brandt', text: 'Welcome', tick: 20 },
        ] satisfies MessageView[]);
        opened.set(true);
        opened.press(opener);
        now.mockReturnValue(2000);
        opened.root.querySelector<HTMLButtonElement>(back)?.click();
        opened.fixture.detectChanges();
        const tapAfter = (ms: number) => {
          now.mockReturnValue(2000 + ms);
          const event = new PointerEvent('click', { pointerType: 'touch', cancelable: true });
          opened.button('continue')?.dispatchEvent(event);
          return event;
        };
        return { ...opened, tapAfter };
      }

      it.each(WAYS_BACK)('ignores one with a pointer right after %s', (_, opener, back) => {
        const { tapAfter, events } = goBack(opener, back);
        // Prevented, so that it isn't heard either.
        expect(tapAfter(100).defaultPrevented).toBe(true);
        expect(events).toEqual([]);
        expect(tapAfter(SETTLE_MS).defaultPrevented).toBe(false);
        expect(events).toEqual(['toggle']);
      });

      it.each(WAYS_BACK)('takes the keyboard at once, after %s', (_, opener, back) => {
        const { press, events } = goBack(opener, back);
        // A key presses a button with a click that has no pointer.
        press('continue');
        expect(events).toEqual(['toggle']);
      });

      it('takes a pointer at once after pausing', () => {
        const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
        onTestFinished(() => now.mockRestore());
        const { button, events } = open(true);
        button('continue')?.dispatchEvent(
          new PointerEvent('click', { pointerType: 'touch', cancelable: true }),
        );
        expect(events).toEqual(['toggle']);
      });
    });

    it('opens the settings (AC-SET-001.1)', () => {
      const { button, press, events } = open(true);
      expect(button('settings')?.textContent.trim()).toBe('Settings');
      press('settings');
      expect(events).toEqual(['settings']);
    });

    it('leaves the space bar alone while the settings cover it (AC-SET-001.2)', () => {
      const { fixture, key, events } = open(true);
      fixture.componentRef.setInput('covered', true);
      fixture.detectChanges();
      expect(key('keydown').defaultPrevented).toBe(false);
      key('keyup');
      expect(events).toEqual([]);
      fixture.componentRef.setInput('covered', false);
      fixture.detectChanges();
      key('keydown');
      expect(events).toEqual(['toggle']);
    });

    it('continues from the dialog too, which is not modal (AC-MIS-004.2)', () => {
      const { root, press, events } = open(true);
      expect(root.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBeNull();
      press('continue');
      expect(events).toEqual(['toggle']);
    });

    it('goes back when cancelled, with the focus on Continue', () => {
      const { button, press, events, text } = open(true);
      press('restart');
      press('cancel');
      expect(events).toEqual([]);
      expect(text()).not.toContain('progress');
      expect(button('restart')).not.toBeNull();
      expect(document.activeElement).toBe(button('toggle'));
    });

    describe('and Escape (D-29.7)', () => {
      const ESCAPE = { key: 'Escape', code: 'Escape' };

      it.each(['restart', 'leave'])(
        'goes back from the question about %s, as Cancel does',
        (choice) => {
          const { button, press, key, events } = open(true);
          press(choice);
          expect(key('keydown', ESCAPE).defaultPrevented).toBe(true);
          expect(button('confirm')).toBeNull();
          expect(button(choice)).not.toBeNull();
          expect(document.activeElement).toBe(button('toggle'));
          expect(events).toEqual([]);
        },
      );

      it('keeps it from whatever else listens for it', () => {
        const { press, key } = open(true);
        const seen: string[] = [];
        const listener = () => seen.push('seen');
        window.addEventListener('keydown', listener);
        press('leave');
        key('keydown', ESCAPE);
        expect(seen).toEqual([]);
        key('keydown', ESCAPE);
        expect(seen).toEqual(['seen']);
        window.removeEventListener('keydown', listener);
      });

      it('goes on asking while the key is held down', () => {
        const { button, press, key } = open(true);
        press('leave');
        expect(key('keydown', { ...ESCAPE, repeat: true }).defaultPrevented).toBe(false);
        expect(button('confirm')).not.toBeNull();
      });

      it('leaves it to the menu that hides the dialog on a narrow phone', () => {
        const { root, button, press, key } = open(true);
        press('leave');
        root.querySelector<HTMLElement>('.panel')?.style.setProperty('display', 'none');
        expect(key('keydown', ESCAPE).defaultPrevented).toBe(false);
        expect(button('confirm')).not.toBeNull();
      });
    });

    it('drops the question when the mission continues', () => {
      const { set, button, press } = open(true);
      press('leave');
      set(false);
      expect(button('confirm')).toBeNull();
      set(true);
      expect(button('confirm')).toBeNull();
      expect(button('leave')).not.toBeNull();
    });

    it('opens no menu on a right click', () => {
      const { root } = open(true);
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      root.querySelector('button')?.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });
  });
});
