import type { Locator, Page } from '@playwright/test';

/** The element's box, failing the test if it has none. */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element has no box');
  return box;
}

export function viewportOf(page: Page) {
  const size = page.viewportSize();
  if (!size) throw new Error('The page has no viewport size');
  return size;
}
