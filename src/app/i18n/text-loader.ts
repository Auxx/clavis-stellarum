import { Injectable } from '@angular/core';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';

/** The files of each language. Each language is a part of the build of its own (D-38.2). */
const LANGUAGES = new Map<string, () => Promise<Translation>>([
  ['en', async () => (await import('../../i18n/en/interface.json')).default],
]);

/** The codes of all languages there are. */
export const LANGUAGE_CODES: readonly string[] = [...LANGUAGES.keys()];

/** Gets the text of a language from the build, without an HTTP client. */
@Injectable({ providedIn: 'root' })
export class TextLoader implements TranslocoLoader {
  async getTranslation(language: string): Promise<Translation> {
    const load = LANGUAGES.get(language);
    if (!load) throw new Error(`There is no text in the language "${language}".`);
    return load();
  }
}
