import { TestBed } from '@angular/core/testing';
import { TICK_RATE } from '../../game/clock';
import { type MessageView, MessageHistory } from './message-history';

describe('MessageHistory (AC-STO-002.6)', () => {
  const at = (seconds: number, who: MessageView['who'], text: string): MessageView => ({
    who,
    text,
    tick: seconds * TICK_RATE,
  });

  afterEach(() => document.body.replaceChildren());

  function open(messages: readonly MessageView[]) {
    const fixture = TestBed.createComponent(MessageHistory);
    fixture.componentRef.setInput('messages', messages);
    const root = fixture.nativeElement as HTMLElement;
    // In the document, so that focus works.
    document.body.append(root);
    fixture.detectChanges();
    const backs: unknown[] = [];
    fixture.componentInstance.back.subscribe(() => backs.push('back'));
    return { fixture, root, backs };
  }

  it('lists each with portrait, name, text and the time, the oldest first', () => {
    const { root } = open([at(5, 'brandt', 'Welcome'), at(125, 'mandato', 'Halt')]);
    const items = [...root.querySelectorAll('li')];
    expect(items.map(({ textContent }) => textContent.replace(/\s+/g, ' ').trim())).toEqual([
      '0:05Ilse Brandt Welcome',
      '2:05El Mandato patrol Halt',
    ]);
    expect(items.every((item) => item.querySelector('app-portrait'))).toBe(true);
    // The name is read once, so the portrait is not.
    expect(items[0]?.querySelector('app-portrait')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens scrolled to the newest, with the focus on Back', async () => {
    // There is no layout here, so the list is given a height to scroll to.
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900);
    try {
      const many = Array.from({ length: 40 }, (_, i) => at(i, 'dietz', `Message ${i}`));
      const { fixture, root } = open(many);
      await fixture.whenStable();
      expect(root.querySelector('ul')?.scrollTop).toBe(900);
      expect(document.activeElement).toBe(root.querySelector('[data-testid="messages-back"]'));
    } finally {
      height.mockRestore();
    }
  });

  it('goes back with the button', () => {
    const { root, backs } = open([at(1, 'dietz', 'Hi')]);
    root.querySelector<HTMLButtonElement>('[data-testid="messages-back"]')?.click();
    expect(backs).toEqual(['back']);
  });
});
