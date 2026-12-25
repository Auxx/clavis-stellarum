import { Injectable } from '@angular/core';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';

/** The files of each language. Each language is a part of the build of its own (D-38.2). */
const LANGUAGES = new Map<string, () => Promise<object>>([
  ['en', async () => (await import('./english')).default],
]);

/** The codes of all languages there are. */
export const LANGUAGE_CODES: readonly string[] = [...LANGUAGES.keys()];

/**
 * Gives each text in a list a key of its own, such as `arrivalFee.briefing.0`. Transloco takes a list
 * for a single value.
 */
export function withListsNumbered(texts: object): Translation {
  return Object.fromEntries(
    Object.entries(texts).map(([key, value]: [string, unknown]) => [
      key,
      typeof value === 'object' && value !== null ? withListsNumbered(value) : value,
    ]),
  );
}

/** Gets the text of a language from the build, without an HTTP client. */
@Injectable({ providedIn: 'root' })
export class TextLoader implements TranslocoLoader {
  async getTranslation(language: string): Promise<Translation> {
    const load = LANGUAGES.get(language);
    if (!load) throw new Error(`There is no text in the language "${language}".`);
    return withListsNumbered(await load());
  }
}
