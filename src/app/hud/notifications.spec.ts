import { Notifications } from './notifications';

describe('Notifications (D-35.8)', () => {
  const texts = (notifications: Notifications) => notifications.current().map(({ text }) => text);

  it('orders by urgency, and then the newest first', () => {
    const all = new Notifications();
    all.post({ urgency: 'info', text: 'hint 1' });
    all.post({ urgency: 'alert', text: 'alert 1' });
    all.post({ urgency: 'warning', text: 'warning' });
    all.post({ urgency: 'info', text: 'hint 2' });
    all.post({ urgency: 'alert', text: 'alert 2' });
    expect(texts(all)).toEqual(['alert 2', 'alert 1', 'warning', 'hint 2', 'hint 1']);
  });

  it('drops one when its time is up, counted from the first frame that shows it', () => {
    const all = new Notifications();
    all.post({ urgency: 'alert', text: 'short', lifetimeMs: 5000 });
    all.post({ urgency: 'info', text: 'stays' });
    // A slow frame before the first showing doesn't use up its time.
    all.update(10_000);
    all.update(4999);
    expect(texts(all)).toEqual(['short', 'stays']);
    all.update(1);
    expect(texts(all)).toEqual(['stays']);
  });

  it('lets only alerts grow older while the list cannot be read', () => {
    const all = new Notifications();
    for (const urgency of ['alert', 'warning', 'info'] as const) {
      all.post({ urgency, text: urgency, lifetimeMs: 1000 });
    }
    all.update(0);
    all.update(1000, false);
    expect(texts(all)).toEqual(['warning', 'info']);
    all.update(1000);
    expect(texts(all)).toEqual([]);
  });

  it('withdraws one, and tells its sender once that it is gone', () => {
    const all = new Notifications();
    const ended = vi.fn();
    const id = all.post({ urgency: 'info', text: 'a', ended });
    all.withdraw(id);
    all.withdraw(id);
    expect(texts(all)).toEqual([]);
    expect(ended).toHaveBeenCalledOnce();
    all.post({ urgency: 'info', text: 'b', lifetimeMs: 1000, ended });
    all.update(0);
    all.update(1000);
    expect(ended).toHaveBeenCalledTimes(2);
  });

  it('lets a sender post the next message when one ends', () => {
    const all = new Notifications();
    const next = () => all.post({ urgency: 'info', text: 'second' });
    all.post({ urgency: 'info', text: 'first', lifetimeMs: 1000, ended: next });
    all.update(0);
    all.update(1000);
    expect(texts(all)).toEqual(['second']);
  });

  it('keeps a named one up to date, as the same one while it says the same', () => {
    const all = new Notifications();
    const flare = (text: string, spoken: string) => ({ urgency: 'warning' as const, text, spoken });
    all.keep('flare', flare('in 2 s', 'coming'));
    const [first] = all.current();
    all.keep('flare', flare('in 1 s', 'coming'));
    expect(all.current()).toMatchObject([{ id: first?.id, text: 'in 1 s' }]);
    const list = all.current();
    all.keep('flare', flare('in 1 s', 'coming'));
    expect(all.current()).toBe(list);
    all.keep('flare', flare('now', 'under way'));
    expect(texts(all)).toEqual(['now']);
    expect(all.current()[0]?.id).not.toBe(first?.id);
    all.keep('flare', undefined);
    expect(texts(all)).toEqual([]);
  });

  it('tells of each new one, and not of a named one that only changes (AC-SND-002.3)', () => {
    const told: string[] = [];
    const all = new Notifications(({ text }) => told.push(text));
    const flare = (urgency: 'warning' | 'alert', text: string, spoken: string) =>
      all.keep('flare', { urgency, text, spoken });
    all.post({ urgency: 'info', text: 'posted' });
    flare('warning', 'in 2 s', 'coming');
    flare('warning', 'in 1 s', 'coming');
    flare('warning', 'now', 'under way');
    expect(told).toEqual(['posted', 'in 2 s']);
    flare('alert', 'worse', 'under way');
    all.keep('flare', undefined);
    flare('warning', 'again', 'coming');
    expect(told).toEqual(['posted', 'in 2 s', 'worse', 'again']);
  });

  it('drops the oldest of the least urgent when there are too many', () => {
    const all = new Notifications();
    all.post({ urgency: 'info', text: 'old hint' });
    all.post({ urgency: 'info', text: 'new hint' });
    for (let i = 0; i < 29; i++) all.post({ urgency: 'alert', text: 'alert' });
    expect(all.current()).toHaveLength(30);
    expect(texts(all).at(-1)).toBe('new hint');
  });
});
