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

  it('opens no menu on a right click', () => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    open(attack).find('notice-open')?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
