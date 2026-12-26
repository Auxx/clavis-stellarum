import { DestroyRef, ElementRef, inject } from '@angular/core';

/**
 * The keyboard of a dialog that covers the whole screen. Call it in the constructor of its
 * component, before the dialog takes the focus: Tab goes round its controls and never leaves the
 * dialog, Escape leaves it, and the focus goes back to where it came from.
 */
export function modalKeys(leave: () => void): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const opener = document.activeElement;
  const listeners = new AbortController();
  const onKeyDown = (event: KeyboardEvent) => {
    // Held down, Enter would press the button again and again, or close the dialog unread if it
    // is the Enter that opened it.
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) leave();
    }
    if (event.key === 'Tab') moveFocus(host, event);
  };
  window.addEventListener('keydown', onKeyDown, { capture: true, signal: listeners.signal });
  inject(DestroyRef).onDestroy(() => {
    listeners.abort();
    ignoreHeldEnter();
    if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
  });
}

/** Done here, because Safari passes over buttons with Tab by itself. */
function moveFocus(host: HTMLElement, event: KeyboardEvent): void {
  event.preventDefault();
  // Not what is hidden, such as the input for a file, which can't take the focus.
  const all = ':is(button, input):enabled:not([hidden])';
  const controls = [...host.querySelectorAll<HTMLElement>(all)];
  const from = controls.indexOf(document.activeElement as HTMLElement);
  // From the dialog itself, it goes to the first control or the last.
  const to = event.shiftKey ? (from < 0 ? -1 : from - 1) : (from + 1) % controls.length;
  controls.at(to)?.focus();
}

/**
 * The Enter that closes the dialog may still be down, and would press the button that has the
 * focus again, which would open the dialog anew. Its repeats are dropped until it goes up, or
 * until it is pressed again.
 */
function ignoreHeldEnter(): void {
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter') return;
      if (event.repeat) event.preventDefault();
      else listeners.abort();
    },
    options,
  );
  window.addEventListener(
    'keyup',
    (event) => {
      if (event.key === 'Enter') listeners.abort();
    },
    options,
  );
}
