import { flareNotice } from '../hud/notices';
import { Notifications } from '../hud/notifications';
import type { Texts } from '../i18n/texts';
import { NotificationSounds } from './notification-sounds';
import type { SoundName } from './sound-list';

describe('NotificationSounds (REQ-SND-002)', () => {
  let now: number;
  let played: SoundName[];
  let notifications: Notifications;

  beforeEach(() => {
    now = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    played = [];
    const sounds = new NotificationSounds({ play: (name) => void played.push(name) });
    notifications = new Notifications((notice) => sounds.hear(notice));
  });

  afterEach(() => vi.restoreAllMocks());

  const alert = () => notifications.post({ urgency: 'alert', text: 'under attack' });
  const warning = () => notifications.post({ urgency: 'warning', text: 'no field left' });

  it('plays one sound for each kind (AC-SND-002.1)', () => {
    alert();
    warning();
    notifications.post({ urgency: 'info', who: 'dietz', text: 'hello' });
    expect(played).toEqual(['alert', 'warning', 'radio']);
  });

  it('is silent for other information (AC-SND-002.1)', () => {
    notifications.post({ urgency: 'info', text: 'a hint' });
    notifications.post({ urgency: 'info', title: 'Barracks', text: '40%' });
    expect(played).toEqual([]);
  });

  it('plays every radio message, however soon it comes (AC-SND-002.1)', () => {
    notifications.post({ urgency: 'info', who: 'dietz', text: 'one' });
    notifications.post({ urgency: 'info', who: 'dietz', text: 'two' });
    expect(played).toEqual(['radio', 'radio']);
  });

  it.each([
    ['alert', alert],
    ['warning', warning],
  ] as const)('plays %s at most once in 2 seconds (AC-SND-002.2)', (name, post) => {
    post();
    now += 1999;
    post();
    expect(played).toEqual([name]);
    now += 1;
    post();
    expect(played).toEqual([name, name]);
  });

  it('counts the 2 seconds of alerts and warnings each on its own (AC-SND-002.2)', () => {
    alert();
    warning();
    alert();
    warning();
    expect(played).toEqual(['alert', 'warning']);
  });

  it('is silent for a notice that a sound has told of already (AC-SND-002.4)', () => {
    notifications.post({ urgency: 'warning', text: 'spared', silent: true });
    expect(played).toEqual([]);
    // It doesn't count towards the 2 seconds either.
    warning();
    expect(played).toEqual(['warning']);
  });

  it('is silent when a great flare is over and the wait for the next one begins', () => {
    const texts = { text: (key: string) => key, number: String } as unknown as Texts;
    const later = { phase: 'later', seconds: 90, strength: 'great' } as const;
    notifications.keep('flare', flareNotice(later, 0, texts));
    expect(played).toEqual([]);
  });

  it('plays nothing again while a countdown goes on (AC-SND-002.3)', () => {
    const texts = {
      text: (key: string) => key,
      count: (key: string) => key,
      number: (n: number) => String(n),
    } as unknown as Texts;
    const flare = (phase: 'coming' | 'under way', seconds: number, inTheOpen: number) =>
      notifications.keep(
        'flare',
        flareNotice({ phase, seconds, strength: 'ordinary' }, inTheOpen, texts),
      );
    flare('coming', 20, 0);
    expect(played).toEqual(['warning']);
    now += 3000;
    flare('coming', 17, 0);
    // Units come into the open, and then the flare begins, which has a sound of its own.
    flare('coming', 16, 2);
    now += 3000;
    flare('under way', 10, 2);
    flare('under way', 9, 0);
    expect(played).toEqual(['warning']);
    notifications.keep('flare', undefined);
    now += 3000;
    flare('coming', 20, 0);
    expect(played).toEqual(['warning', 'warning']);
  });
});
