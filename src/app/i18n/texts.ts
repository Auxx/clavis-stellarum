import {
  computed,
  DOCUMENT,
  effect,
  type EnvironmentProviders,
  inject,
  Injectable,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
  type Type,
} from '@angular/core';
import {
  provideTransloco,
  provideTranslocoMissingHandler,
  type TranslocoLoader,
  type TranslocoMissingHandler,
  TranslocoService,
} from '@jsverse/transloco';
import type { StoryKey, StoryMission } from '../../game/story/dialogue';
import type english from './english';
import { LANGUAGE_CODES, TextLoader } from './text-loader';

/** The forms of a text with a number in it. English has these two, other languages may have more. */
interface Forms {
  one: string;
  other: string;
}

/** The keys of all plain texts in `T`, such as `start.practice`. */
export type TextKeyOf<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends Forms
      ? never
      : `${K}.${TextKeyOf<T[K]>}`;
}[keyof T & string];

/** The keys of all groups of forms in `T`, such as `statement.flares`. */
export type PluralKeyOf<T> = {
  [K in keyof T & string]: T[K] extends string
    ? never
    : T[K] extends Forms
      ? K
      : `${K}.${PluralKeyOf<T[K]>}`;
}[keyof T & string];

/**
 * What is said in the missions and between them is left out, because its keys are made from the place of
 * each line in the dialogue, and `StoryKey` has them. A test of the dialogue sees to it that each has a text.
 * With both, the keys become too many for TypeScript to compare.
 */
type PlainText = Omit<typeof english, StoryMission | 'byNumber' | 'damage' | 'rebuilding'>;

export type TextKey = TextKeyOf<PlainText> | StoryKey;
export type PluralKey = PluralKeyOf<PlainText>;

/** Values to put in a text. A number goes through `Texts.number` first. */
export type TextParams = Readonly<Record<string, string>>;

const DEFAULT_LANGUAGE = 'en';

/** What to call a language to the browser, where its own code isn't exact enough (D-35.13). */
const LOCALES = new Map([['en', 'en-GB']]);

/**
 * All text for the player (D-38.3). Its methods read the chosen language from a signal, so a
 * template or `computed` that calls them follows a change of language. Load a language before
 * making it the active one, because nothing here notices when a load finishes.
 */
@Injectable({ providedIn: 'root' })
export class Texts {
  private readonly transloco = inject(TranslocoService);
  private readonly locale = computed(() => {
    const language = this.transloco.activeLang();
    return LOCALES.get(language) ?? language;
  });
  private readonly numbers = computed(() => new Intl.NumberFormat(this.locale()));
  private readonly plurals = computed(() => new Intl.PluralRules(this.locale()));

  constructor() {
    const { documentElement } = inject(DOCUMENT);
    effect(() => {
      documentElement.lang = this.locale();
    });
  }

  text(key: TextKey, params: TextParams = {}): string {
    return this.translate(key, params);
  }

  /** The form of a text that fits `n`, which the text calls `count`. */
  count(key: PluralKey, n: number, params: TextParams = {}): string {
    const form = this.plurals().select(n);
    return this.translate(`${key as string}.${form}`, { ...params, count: this.number(n) });
  }

  /** A number as written in the chosen language, with as many decimals as asked for. */
  number(n: number, decimals?: number): string {
    if (decimals === undefined) return this.numbers().format(n);
    return n.toLocaleString(this.locale(), {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  /** A share in percent, where 1 is 100%. */
  percent(share: number): string {
    return share.toLocaleString(this.locale(), { style: 'percent' });
  }

  /** Names one after the other, without an "and". */
  list(names: readonly string[]): string {
    return new Intl.ListFormat(this.locale(), { type: 'unit', style: 'short' }).format(names);
  }

  private translate(key: string, params: TextParams): string {
    const language = this.transloco.activeLang();
    if (isDevMode()) checkValues(key, this.transloco.getTranslation(language)[key], params);
    return this.transloco.translate(key, params, language);
  }
}

/** Makes a forgotten value impossible to miss. Transloco leaves its place in the text empty. */
function checkValues(key: string, text: unknown, params: TextParams): void {
  if (typeof text !== 'string') return;
  for (const [, name = ''] of text.matchAll(/{{\s*(.*?)\s*}}/g)) {
    if (!Object.hasOwn(params, name)) throw new Error(`The text "${key}" needs a value "${name}".`);
  }
}

/** Makes a forgotten text impossible to miss. */
class ThrowOnMissingText implements TranslocoMissingHandler {
  handle(key: string): never {
    throw new Error(`There is no text "${key}".`);
  }
}

/** Loads the text before the first screen shows. Without it, the app doesn't start (D-38.2). */
export function provideTexts(loader: Type<TranslocoLoader> = TextLoader): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTransloco({
      config: { availableLangs: [...LANGUAGE_CODES], defaultLang: DEFAULT_LANGUAGE },
      loader,
    }),
    // In production Transloco's own handler shows the key instead.
    isDevMode() ? provideTranslocoMissingHandler(ThrowOnMissingText) : [],
    provideAppInitializer(() => inject(TranslocoService).load(DEFAULT_LANGUAGE)),
  ]);
}
