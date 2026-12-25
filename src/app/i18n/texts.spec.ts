import { ChangeDetectionStrategy, Component, inject, mergeApplicationConfig } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication } from '@angular/platform-browser';
import { TRANSLOCO_LOADER, TranslocoService } from '@jsverse/transloco';
import english from './english';
import { appConfig } from '../app.config';
import { type PluralKey, type PluralKeyOf, type TextKey, type TextKeyOf, Texts } from './texts';

@Component({
  selector: 'app-probe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ texts.text('start.practice') }}`,
})
class Probe {
  protected readonly texts = inject(Texts);
}

// Texts that exist only here.
const PLACE = 'test.place' as string as TextKey;
const FLARES = 'test.flares' as string as PluralKey;

function setUp() {
  const transloco = TestBed.inject(TranslocoService);
  transloco.setAvailableLangs(['en', 'pl']);
  transloco.setTranslation(
    {
      test: {
        place: '{{ unit }} at {{ place }}',
        flares: {
          one: '{{ count }} flare on {{ place }}',
          other: '{{ count }} flares on {{ place }}',
        },
      },
    },
    'en',
  );
  transloco.setTranslation(
    {
      start: { practice: 'Bitwa próbna' },
      test: {
        flares: {
          one: '{{ count }} rozbłysk',
          few: '{{ count }} rozbłyski',
          many: '{{ count }} rozbłysków',
        },
      },
    },
    'pl',
  );
  return { transloco, texts: TestBed.inject(Texts) };
}

describe('Texts', () => {
  it('gives a text by its key', () => {
    expect(setUp().texts.text('start.practice')).toBe('Practice battle');
  });

  it('puts values in a text', () => {
    expect(setUp().texts.text(PLACE, { unit: 'Slab', place: 'the ridge' })).toBe(
      'Slab at the ridge',
    );
  });

  it.each([
    [0, '0 flares on Proxima b'],
    [1, '1 flare on Proxima b'],
    [2, '2 flares on Proxima b'],
    [1200, '1,200 flares on Proxima b'],
  ])('chooses the form for %i (AC-APP-007.3)', (count, expected) => {
    expect(setUp().texts.count(FLARES, count, { place: 'Proxima b' })).toBe(expected);
  });

  it('chooses among the forms of another language (AC-APP-007.3)', () => {
    const { transloco, texts } = setUp();
    transloco.setActiveLang('pl');
    expect([1, 2, 5].map((n) => texts.count(FLARES, n))).toEqual([
      '1 rozbłysk',
      '2 rozbłyski',
      '5 rozbłysków',
    ]);
  });

  it('writes percents and lists as in the chosen language (AC-APP-007.3)', () => {
    const { transloco, texts } = setUp();
    expect(texts.percent(1.15)).toBe('115%');
    expect(texts.list(['Clinic'])).toBe('Clinic');
    expect(texts.list(['Clinic', 'Workshop', 'Market'])).toBe('Clinic, Workshop, Market');
    transloco.setActiveLang('fr');
    expect(texts.percent(1.15)).toBe((1.15).toLocaleString('fr', { style: 'percent' }));
    expect(texts.percent(1.15)).not.toBe('115%');
  });

  it('writes numbers as in the chosen language (AC-APP-007.3)', () => {
    const { transloco, texts } = setUp();
    expect(texts.number(1234567)).toBe('1,234,567');
    transloco.setActiveLang('pl');
    expect(texts.number(1234567)).toBe(new Intl.NumberFormat('pl').format(1234567));
    expect(texts.number(1234567)).not.toBe('1,234,567');
  });

  it('throws when a text is missing, in development and tests', () => {
    const { texts } = setUp();
    expect(() => texts.text('start.nothing' as string as TextKey)).toThrow('start.nothing');
    expect(() => texts.count('test.nothing' as string as PluralKey, 1)).toThrow('test.nothing.one');
  });

  it('throws when a value is missing or misspelt, in development and tests', () => {
    const { texts } = setUp();
    expect(() => texts.text(PLACE, { unit: 'Slab' })).toThrow('"place"');
    expect(() => texts.count(FLARES, 1, { plaec: 'the ridge' })).toThrow('"place"');
  });

  it('shows the new text in a template when the language changes, and tells the browser', async () => {
    const { transloco } = setUp();
    const fixture = TestBed.createComponent(Probe);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(el.textContent).toBe('Practice battle');
    expect(document.documentElement.lang).toBe('en-GB');
    transloco.setActiveLang('pl');
    await fixture.whenStable();
    expect(el.textContent).toBe('Bitwa próbna');
    expect(document.documentElement.lang).toBe('pl');
  });

  it('knows the keys, so that a wrong one fails the build', () => {
    interface Sample {
      screen: { title: string; flares: { one: string; other: string } };
    }
    expectTypeOf<TextKeyOf<Sample>>().toEqualTypeOf<'screen.title'>();
    expectTypeOf<PluralKeyOf<Sample>>().toEqualTypeOf<'screen.flares'>();
    const { texts } = setUp();
    // @ts-expect-error There is no such text.
    expect(() => texts.text('start.nothing')).toThrow();
    // @ts-expect-error A group of texts is not a text.
    expect(() => texts.text('start')).toThrow();
  });
});

describe('appConfig', () => {
  /** Starts an app whose text comes from the given promise. */
  function start(translation: Promise<object>) {
    const host = document.createElement('app-probe');
    document.body.append(host);
    onTestFinished(() => host.remove());
    const app = bootstrapApplication(
      Probe,
      mergeApplicationConfig(appConfig, {
        providers: [{ provide: TRANSLOCO_LOADER, useValue: { getTranslation: () => translation } }],
      }),
    );
    return { host, app };
  }

  it('shows nothing until the text is loaded (AC-APP-007.2)', async () => {
    let load: (translation: object) => void = () => undefined;
    const { host, app } = start(new Promise((resolve) => (load = resolve)));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(host.textContent).toBe('');
    load(english);
    const started = await app;
    expect(host.textContent).toBe('Practice battle');
    started.destroy();
  });

  it("doesn't start without its text", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    onTestFinished(() => void vi.restoreAllMocks());
    const { host, app } = start(Promise.reject(new Error('offline')));
    await expect(app).rejects.toThrow();
    expect(host.textContent).toBe('');
  });
});
