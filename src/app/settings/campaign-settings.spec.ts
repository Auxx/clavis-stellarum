import { TestBed } from '@angular/core/testing';
import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { Campaign } from '../campaign/campaign';
import { type CampaignSave, readSave, SAVE_VERSION, writeSave } from '../campaign/save';
import { saveFileText } from '../campaign/save-file';
import { SAVE_STORAGE } from '../campaign/save-store';
import afterMission1 from '../campaign/testing/save-0.3.0-after-mission-1.json';
import afterMission2 from '../campaign/testing/save-0.3.0-after-mission-2.json';
import afterMission3 from '../campaign/testing/save-0.3.0-after-mission-3.json';
import { CampaignSettings } from './campaign-settings';

function saveOf(data: unknown): CampaignSave {
  const read = readSave(data);
  if (read.status !== 'found') throw new Error(read.status);
  return read.save;
}
const ONE = saveOf(afterMission1);
const TWO = saveOf(afterMission2);
const THREE = saveOf(afterMission3);

/** Lets everything that was started come to its end. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('CampaignSettings (REQ-SAV-003)', () => {
  /** The section, with this in the browser's storage, after going somewhere. */
  async function open(data?: unknown, go: (campaign: Campaign) => void = () => undefined) {
    const stored = { data };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SAVE_STORAGE,
          useValue: {
            read: () => Promise.resolve(stored.data),
            write: (written: unknown) => Promise.resolve(void (stored.data = written)),
          },
        },
      ],
    });
    const campaign = TestBed.inject(Campaign);
    await vi.waitFor(() => expect(campaign.saved()).toBeDefined());
    go(campaign);
    const fixture = TestBed.createComponent(CampaignSettings);
    const root = fixture.nativeElement as HTMLElement;
    // In the document, so that focus works.
    document.body.append(root);
    let imported = 0;
    fixture.componentInstance.imported.subscribe(() => imported++);
    const update = async () => {
      await settle();
      await fixture.whenStable();
    };
    await update();
    const find = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
      root.querySelector<T>(`[data-testid="${id}"]`);
    const press = async (id: string) => {
      const button = find(id);
      if (!button) throw new Error(`no ${id}`);
      button.click();
      await update();
    };
    /** The player has chosen this file. */
    const choose = async (text: string) => {
      const input = find<HTMLInputElement>('import-file');
      if (!input) throw new Error('no input');
      const files = [new File([text], 'save.json')];
      Object.defineProperty(input, 'files', { configurable: true, value: files });
      input.dispatchEvent(new Event('change'));
      await update();
    };
    const text = () => root.textContent.replace(/\s+/g, ' ').trim();
    return { fixture, root, stored, campaign, find, press, choose, text, imported: () => imported };
  }

  /** Notes the files that the browser is given to download. */
  function watchDownloads() {
    const files: { name: string; blob: Blob }[] = [];
    const blobs = new Map<string, Blob>();
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, {
        createObjectURL: (blob: Blob) => {
          const url = `blob:${blobs.size}`;
          blobs.set(url, blob);
          return url;
        },
        revokeObjectURL: (url: string) => void blobs.delete(url),
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const blob = blobs.get(this.getAttribute('href') ?? '');
      if (blob) files.push({ name: this.download, blob });
    });
    return files;
  }

  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('exporting', () => {
    it('gives a file with the save, named after the day (AC-SAV-003.2)', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 26, 23, 30) });
      const files = watchDownloads();
      const { press, stored } = await open(writeSave(TWO));
      await press('save-export');
      expect(files.map(({ name }) => name)).toEqual(['clavis-stellarum-2026-12-26.json']);
      expect(await files[0]?.blob.text()).toBe(saveFileText(TWO));
      expect(stored.data).toEqual(writeSave(TWO));
    });

    it.each([
      ['nothing is saved', undefined],
      ["the save can't be read", { version: SAVE_VERSION, broken: true }],
    ])('is not there when %s, and importing is (AC-SAV-003.1)', async (_, data) => {
      const { find, text } = await open(data);
      expect(text()).toContain('Campaign');
      expect(find('save-export')).toBeNull();
      expect(find('save-import')).not.toBeNull();
    });
  });

  describe('importing', () => {
    it('opens the choice of a file', async () => {
      const { find, press } = await open();
      const input = find<HTMLInputElement>('import-file');
      expect(input?.type).toBe('file');
      // Tab goes past it, and the button has its place.
      expect(input?.hidden).toBe(true);
      const clicked = vi.fn();
      input?.addEventListener('click', clicked);
      await press('save-import');
      expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('needs no question where nothing is saved (AC-SAV-003.5)', async () => {
      const { choose, stored, campaign, imported } = await open();
      await choose(saveFileText(TWO));
      expect(stored.data).toEqual(writeSave(TWO));
      expect(campaign.saved()).toEqual({ status: 'found', save: TWO });
      expect(imported()).toBe(1);
    });

    it('takes a file of 0.3.0 (AC-SAV-003.3)', async () => {
      const { choose, stored } = await open();
      await choose(JSON.stringify(afterMission3));
      expect(stored.data).toEqual(writeSave(THREE));
    });

    it.each([
      [ONE, THREE, '1 mission', '3 missions'],
      [TWO, ONE, '2 missions', '1 mission'],
    ])(
      'asks first, with the missions won of both (AC-SAV-003.5)',
      async (old, wanted, mine, its) => {
        const { choose, press, find, text, stored, campaign, imported } = await open(
          writeSave(old),
        );
        await choose(saveFileText(wanted));
        const question = document.getElementById(
          find('import-confirm')?.getAttribute('aria-describedby') ?? '',
        );
        const asked = question?.textContent.replace(/\s+/g, ' ') ?? '';
        // The player's own comes first.
        expect(asked).toMatch(new RegExp(`\\b${mine}\\b.*\\b${its}\\b`));
        expect(text()).toContain(asked.trim());
        // The buttons that were there are gone, and the safe one has the focus.
        expect(find('save-import')).toBeNull();
        expect(document.activeElement).toBe(find('import-cancel'));
        expect(stored.data).toEqual(writeSave(old));
        expect(imported()).toBe(0);

        await press('import-confirm');
        expect(stored.data).toEqual(writeSave(wanted));
        expect(campaign.saved()).toEqual({ status: 'found', save: wanted });
        expect(imported()).toBe(1);
      },
    );

    it('has Cancel left of Import, at the right of the dialog (AC-APP-003.6)', async () => {
      const { choose, find } = await open(writeSave(ONE));
      await choose(saveFileText(TWO));
      const row = find('import-confirm')?.parentElement;
      const ids = [...(row?.querySelectorAll('button') ?? [])].map(
        (button) => button.dataset['testid'],
      );
      expect(ids).toEqual(['import-cancel', 'import-confirm']);
      expect(row && getComputedStyle(row).justifyContent).toBe('end');
    });

    it('changes nothing with "Cancel", and can be done again', async () => {
      const { choose, press, find, stored, imported } = await open(writeSave(ONE));
      await choose(saveFileText(TWO));
      await press('import-cancel');
      expect(stored.data).toEqual(writeSave(ONE));
      expect(imported()).toBe(0);
      expect(document.activeElement).toBe(find('save-import'));
      await choose(saveFileText(TWO));
      await press('import-confirm');
      expect(stored.data).toEqual(writeSave(TWO));
    });

    it("asks too when the save there is can't be read (AC-SAV-001.6)", async () => {
      const broken = { version: SAVE_VERSION, broken: true };
      const { choose, press, stored, text } = await open(broken);
      await choose(saveFileText(TWO));
      expect(stored.data).toEqual(broken);
      expect(text()).toContain("can't be read");
      expect(text()).toContain('2 missions');
      await press('import-confirm');
      expect(stored.data).toEqual(writeSave(TWO));
    });

    it('asks too when another tab has saved since the settings were opened', async () => {
      const { choose, find, stored } = await open();
      stored.data = writeSave(ONE);
      await choose(saveFileText(TWO));
      expect(find('import-confirm')).not.toBeNull();
      expect(stored.data).toEqual(writeSave(ONE));
    });

    it.each([
      ['is not a save', 'Dear diary', "isn't a save"],
      ['is newer', JSON.stringify({ version: SAVE_VERSION + 1 }), 'newer version'],
    ])('says why a file %s and changes nothing (AC-SAV-003.4)', async (_, file, why) => {
      const { choose, find, text, stored, imported } = await open(writeSave(ONE));
      await choose(file);
      expect(find('import-refused')?.textContent).toContain(why);
      expect(find('import-refused')?.closest('[role="alert"]')).not.toBeNull();
      expect(find('import-confirm')).toBeNull();
      expect(stored.data).toEqual(writeSave(ONE));
      expect(imported()).toBe(0);
      // Gone with the next file.
      await choose(saveFileText(TWO));
      expect(text()).not.toContain(why);
      expect(find('import-confirm')).not.toBeNull();
    });

    it('takes the same file twice in a row, which needs the input to be emptied', async () => {
      const { find, choose } = await open(writeSave(ONE));
      const input = find<HTMLInputElement>('import-file');
      const set = vi.fn();
      Object.defineProperty(input, 'value', { configurable: true, get: () => 'x', set });
      await choose('Dear diary');
      expect(set).toHaveBeenLastCalledWith('');
    });

    it('does nothing when no file was chosen after all', async () => {
      const { find, stored, imported } = await open();
      find('import-file')?.dispatchEvent(new Event('change'));
      await settle();
      expect(find('import-refused')).toBeNull();
      expect(stored.data).toBeUndefined();
      expect(imported()).toBe(0);
    });

    it('stops when the settings were closed while the file was read', async () => {
      const { fixture, find, stored, campaign } = await open();
      const input = find<HTMLInputElement>('import-file');
      const files = [new File([saveFileText(TWO)], 'save.json')];
      Object.defineProperty(input, 'files', { configurable: true, value: files });
      input?.dispatchEvent(new Event('change'));
      fixture.destroy();
      campaign.startNew();
      await settle();
      expect(stored.data).toBeUndefined();
      expect(campaign.place()).toEqual({ at: 'briefing' });
    });
  });

  describe('in a mission (AC-SAV-003.6)', () => {
    it('exports the save, not the mission, and has no import', async () => {
      const files = watchDownloads();
      const { find, press } = await open(writeSave(TWO), (campaign) => {
        // A new campaign, whose first mission isn't won, beside the save.
        campaign.startNew();
        campaign.startMission();
        expect(campaign.place().at).toBe('mission');
      });
      expect(find('save-import')).toBeNull();
      expect(find('import-file')).toBeNull();
      await press('save-export');
      expect(await files[0]?.blob.text()).toBe(saveFileText(TWO));
    });

    it('is the same in a practice battle', async () => {
      const { find } = await open(writeSave(TWO), (campaign) => campaign.practise(TEST_MISSION));
      expect(find('save-import')).toBeNull();
      expect(find('save-export')).not.toBeNull();
    });

    it('leaves the section out without a save, as nothing would be in it', async () => {
      const { root, text } = await open(undefined, (campaign) => campaign.practise(ARRIVAL_FEE));
      expect(root.querySelector('h3')).toBeNull();
      expect(text()).toBe('');
    });
  });
});
