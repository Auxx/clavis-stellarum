import { TestBed } from '@angular/core/testing';
import { devSavePageFor } from './dev-save';
import { SAVE_STORAGE, type SaveStorage } from './save-store';

describe('the development page of saving', () => {
  it('is only there when the address asks for it', () => {
    expect(devSavePageFor('?save')).toBeDefined();
    for (const search of ['', '?saved', '?conversation=save']) {
      expect(devSavePageFor(search), search).toBeUndefined();
    }
  });

  async function open(storage: SaveStorage) {
    TestBed.configureTestingModule({ providers: [{ provide: SAVE_STORAGE, useValue: storage }] });
    const page = devSavePageFor('?save');
    if (!page) throw new Error('no page');
    const fixture = TestBed.createComponent(page);
    const root = fixture.nativeElement as HTMLElement;
    const element = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const text = (id: string) => element(id)?.textContent.trim();
    const press = (id: string) => element(id)?.click();
    const shows = async (status: string, next: string) => {
      await vi.waitFor(() => {
        expect(text('status')).toBe(status);
        expect(text('next')).toBe(next);
      });
    };
    return { element, press, shows };
  }

  it('saves as after a mission, and shows what is loaded', async () => {
    let data: unknown;
    const { press, shows, element } = await open({
      read: () => Promise.resolve(data),
      write: (written) => Promise.resolve(void (data = written)),
    });
    await shows('none', '');
    press('save-1');
    await shows('found', 'First instalment');
    press('save-2');
    await shows('found', 'Foundation');
    expect(element('refused')).toBeNull();
    data = 'broken';
    press('load');
    await shows('unreadable', '');
  });

  it('says that the browser refused to save, until OK is pressed', async () => {
    const refuse = () => Promise.reject(new Error('refused'));
    const { press, shows, element } = await open({ read: refuse, write: refuse });
    await shows('none', '');
    press('save-1');
    await shows('found', 'First instalment');
    expect(element('refused')).not.toBeNull();
    press('refused-ok');
    await vi.waitFor(() => expect(element('refused')).toBeNull());
  });
});
