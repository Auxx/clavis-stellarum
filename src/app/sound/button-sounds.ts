/**
 * Whether a click on something is heard as `button` (AC-SND-001.4). Not one on a button that is
 * disabled or looks it, or that has a sound of its own, such as one that gives an order.
 */
export function isHeardButton(target: EventTarget | null): boolean {
  const button = target instanceof Element ? target.closest('button') : null;
  return !!button && !button.matches(':disabled, [aria-disabled="true"], [data-sound="none"]');
}
