import { TestBed } from '@angular/core/testing';
import { type Translation, TranslocoService } from '@jsverse/transloco';
import english from '../../i18n/en/interface.json';

/** What stands around every marked text. */
export const OPEN = '⟦';
export const CLOSE = '⟧';

function mark(texts: object): Translation {
  return Object.fromEntries(
    Object.entries(texts).map(([key, value]) => [
      key,
      typeof value === 'string' ? `${OPEN}${value}${CLOSE}` : mark(value as object),
    ]),
  );
}

/**
 * Puts marks around every text of the language, so that a test can tell what comes from the
 * language's files from what is in the code.
 */
export function useMarkedTexts(): void {
  TestBed.inject(TranslocoService).setTranslation(mark(english), 'en', { merge: false });
}

/** What is left of a text without its marked parts. */
export function outsideMarks(text: string): string {
  const inner = new RegExp(`${OPEN}[^${OPEN}${CLOSE}]*${CLOSE}`, 'g');
  let rest = text;
  let before: string;
  do {
    before = rest;
    rest = rest.replace(inner, '');
  } while (rest !== before);
  return rest.trim();
}

/** The attributes that are read out or shown. */
const ATTRIBUTES = [
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-valuetext',
  'alt',
  'title',
  'placeholder',
];

/**
 * The text and attributes in an element that have letters which come neither from the language's
 * files nor from the list of what may stand in the code.
 */
export function unmarkedIn(root: Element, allowed: ReadonlySet<string>): string[] {
  const found: string[] = [];
  const check = (text: string, where: string) => {
    const rest = outsideMarks(text);
    if (/\p{L}/u.test(rest) && !allowed.has(rest)) found.push(`${where}: ${text.trim()}`);
  };
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value !== null) check(value, `${element.localName}[${name}]`);
    }
    if (element.localName === 'style') continue;
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) check(node.textContent ?? '', element.localName);
    }
  }
  return found;
}
