import { expect, type Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/?save');
}

function shows(page: Page, status: 'none' | 'found' | 'unreadable', next = '') {
  return Promise.all([
    expect(page.getByTestId('status')).toHaveText(status),
    expect(page.getByTestId('next')).toHaveText(next),
  ]);
}

/**
 * Puts something in the place of the save, or reads what is there, without the game's help.
 * The game must have opened the database before, which makes it.
 */
function stored(page: Page, put?: { data: unknown }): Promise<unknown> {
  return page.evaluate(
    (put) =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('clavis-stellarum');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const database = opening.result;
          const transaction = database.transaction('save', put ? 'readwrite' : 'readonly');
          const store = transaction.objectStore('save');
          const request = put ? store.put(put.data, 'campaign') : store.get('campaign');
          transaction.oncomplete = () => {
            database.close();
            resolve(request.result);
          };
          transaction.onabort = () => reject(transaction.error);
        };
      }),
    put,
  );
}

test('keeps the save over a reload', async ({ page }) => {
  await open(page);
  await shows(page, 'none');
  await page.getByTestId('save-1').click();
  await shows(page, 'found', 'First instalment');
  await page.reload();
  await shows(page, 'found', 'First instalment');
});

test('has one save, and the last one takes its place (AC-SAV-001.3)', async ({ page }) => {
  await open(page);
  await page.getByTestId('save-1').click();
  await shows(page, 'found', 'First instalment');
  await page.getByTestId('save-2').click();
  await shows(page, 'found', 'Foundation');
  await page.reload();
  await shows(page, 'found', 'Foundation');
});

for (const [name, data] of [
  ['broken data', { version: 1, nextMission: 'nowhere' }],
  ['a newer version', { version: 2, somethingNew: true }],
] as const) {
  test(`can't read ${name}, and leaves it where it is (AC-SAV-001.6)`, async ({ page }) => {
    await open(page);
    await shows(page, 'none');
    await stored(page, { data });
    await page.reload();
    await shows(page, 'unreadable');
    expect(await stored(page)).toEqual(data);
  });
}

test('goes on in memory when the browser refuses, and says so once (AC-SAV-001.5)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // On the prototype, because WebKit forgets what is set on `indexedDB` itself once it has
    // collected garbage.
    IDBFactory.prototype.open = () => {
      throw new DOMException('Refused', 'SecurityError');
    };
  });
  await open(page);
  await shows(page, 'none');
  await expect(page.getByTestId('refused')).toBeHidden();
  await page.getByTestId('save-1').click();
  await shows(page, 'found', 'First instalment');
  await expect(page.getByTestId('refused')).toBeVisible();
  await page.getByTestId('refused-ok').click();
  await expect(page.getByTestId('refused')).toBeHidden();
  await page.getByTestId('save-2').click();
  await shows(page, 'found', 'Foundation');
  await expect(page.getByTestId('refused')).toBeHidden();
});

test('lets the tab that saves last win, and neither breaks', async ({ context, page }) => {
  const other = await context.newPage();
  await open(page);
  await open(other);
  await shows(page, 'none');
  await shows(other, 'none');

  await page.getByTestId('save-1').click();
  await shows(page, 'found', 'First instalment');
  await other.getByTestId('save-2').click();
  await shows(other, 'found', 'Foundation');
  await page.getByTestId('load').click();
  await shows(page, 'found', 'Foundation');

  for (const tab of [page, other]) {
    await tab.reload();
    await shows(tab, 'found', 'Foundation');
    await expect(tab.getByTestId('refused')).toBeHidden();
  }
});
