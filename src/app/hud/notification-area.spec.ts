import { TestBed } from '@angular/core/testing';
import { NotificationArea } from './notification-area';
import { type Notice, Notifications } from './notifications';

describe('NotificationArea (D-35.8)', () => {
  function open(...notices: Notice[]) {
    const all = new Notifications();
    for (const notice of notices) all.post(notice);
    const fixture = TestBed.createComponent(NotificationArea);
    const set = (collapsed = false) => {
      fixture.componentRef.setInput('notices', all.current());
      fixture.componentRef.setInput('collapsed', collapsed);
      fixture.detectChanges();
    };
    set();
    const root = fixture.nativeElement as HTMLElement;
    const find = (testId: string) => root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    const events: unknown[] = [];
    fixture.componentInstance.show.subscribe((place) => events.push(place));
    fixture.componentInstance.read.subscribe(({ more }) => events.push(more?.title));
    fixture.componentInstance.expand.subscribe(() => events.push('expand'));
    return { all, root, set, find, events };
  }
  const attack: Notice = { urgency: 'alert', text: 'Attack', place: { x: 1, y: 2 } };

  it('shows nothing when there is nothing to tell', () => {
    const { set, find } = open();
    expect(find('notifications')).toBeNull();
    set(true);
    expect(find('notifications-expand')).toBeNull();
  });

  it('shows the place of a notification that has one', () => {
    const { find, events } = open(attack);
    expect(find('notice-open')?.textContent).toContain('Show');
    find('notice-open')?.click();
    expect(events).toEqual([{ x: 1, y: 2 }]);
  });

  it('asks to read one that has more to tell', () => {
    const more = { title: 'Story', text: 'Long' };
    const { find, events } = open({ urgency: 'info', title: 'Mara', text: 'Short', more });
    expect(find('notice-info')?.textContent).toMatch(/Mara\s*Short\s*Read/);
    find('notice-open')?.click();
    expect(events).toEqual(['Story']);
  });

  it('has no button for one with nothing to open, and shows progress', () => {
    const { root } = open({ urgency: 'info', text: 'Fuel plant 25%', progress: 25 });
    expect(root.querySelector('button')).toBeNull();
    expect(root.querySelector('progress')?.value).toBe(25);
  });

  it('is an icon in the colour of the most urgent one while collapsed', () => {
    const { set, find, events } = open({ urgency: 'info', text: 'Hint' }, attack);
    set(true);
    expect(find('notifications')).toBeNull();
    const icon = find('notifications-expand');
    expect(icon?.classList.contains('alert')).toBe(true);
    expect(icon?.getAttribute('aria-label')).toContain('2 notifications');
    icon?.click();
    expect(events).toEqual(['expand']);
  });

  it('says how many there are in the right form while collapsed (AC-APP-007.3)', () => {
    const { set, find } = open(attack);
    set(true);
    expect(find('notifications-expand')?.getAttribute('aria-label')).toMatch(/ 1 notification$/);
  });

  it('announces each one once, in the order they come, and not every second of a countdown', () => {
    const { all, root, set } = open();
    // Always there, because a screen reader only announces what is added to it.
    const log = root.querySelector('[aria-live="polite"]');
    expect(log?.textContent.trim()).toBe('');
    all.keep('flare', { urgency: 'warning', text: 'Flare in 2 s', spoken: 'A flare is coming' });
    set();
    const line = log?.querySelector('p');
    expect(line?.textContent).toBe('A flare is coming');
    all.keep('flare', { urgency: 'warning', text: 'Flare in 1 s', spoken: 'A flare is coming' });
    all.post(attack);
    set();
    expect([...(log?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual([
      'A flare is coming',
      'Attack',
    ]);
    expect(log?.querySelector('p')).toBe(line);
  });

  describe('portraits (AC-STO-002.1, AC-STO-002.9, D-35.10)', () => {
    const says = (who: 'dietz' | 'mandato'): Notice => ({
      urgency: 'info',
      who,
      title: who === 'dietz' ? 'Anselm Dietz' : 'El Mandato patrol',
      text: 'Hold the line',
    });

    it('shows 44 pixels wide on the left, with the name above the text', () => {
      const { root } = open(says('dietz'));
      const portrait = root.querySelector<HTMLElement>('li app-portrait');
      const words = root.querySelector<HTMLElement>('li .words');
      expect(portrait && getComputedStyle(portrait).width).toBe('44px');
      // The portrait comes first, and the name before the text. The end-to-end test measures.
      expect(portrait?.nextElementSibling).toBe(words);
      expect(words?.firstElementChild?.tagName).toBe('STRONG');
      expect(words?.textContent.replace(/\s+/g, ' ').trim()).toBe('Anselm Dietz Hold the line');
    });

    it('is red for El Mandato and grey for others', () => {
      const fill = (who: 'dietz' | 'mandato') =>
        open(says(who)).root.querySelector('li .background')?.getAttribute('fill');
      expect(fill('mandato')).toBe('#6e2925');
      expect(fill('dietz')).toBe('#4b515c');
    });

    it('is not read out, because the name is, once', () => {
      const { root } = open(says('dietz'));
      expect(root.querySelector('li app-portrait')?.getAttribute('aria-hidden')).toBe('true');
      const log = root.querySelector('[aria-live="polite"]')?.textContent;
      expect(log?.match(/Anselm Dietz/g)).toHaveLength(1);
    });

    it('has none for a notification that is not from a person', () => {
      expect(open(attack).root.querySelector('app-portrait')).toBeNull();
    });
  });

  it('opens no menu on a right click', () => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    open(attack).find('notice-open')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
