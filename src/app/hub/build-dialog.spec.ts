import { TestBed } from '@angular/core/testing';
import type { HubBuilding } from '../../game/campaign/visit';
import { BuildDialog } from './build-dialog';
import { BuildingPicture } from './building-picture';
import { recordingContext } from './testing/recording-context';

describe('BuildDialog', () => {
  let resize: (() => void)[];

  beforeEach(() => {
    resize = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize.push(callback);
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function open(
    offered: readonly HubBuilding[],
    current: HubBuilding | null = null,
    upgrades: readonly HubBuilding[] = [],
    { rebuilds = [], upgraded = [] }: Partial<Record<string, readonly HubBuilding[]>> = {},
  ) {
    const fixture = TestBed.createComponent(BuildDialog);
    fixture.componentRef.setInput('offered', offered);
    fixture.componentRef.setInput('upgrades', upgrades);
    fixture.componentRef.setInput('rebuilds', rebuilds);
    fixture.componentRef.setInput('upgraded', upgraded);
    fixture.componentRef.setInput('current', current);
    const confirmed: HubBuilding[] = [];
    fixture.componentInstance.confirmed.subscribe((id) => confirmed.push(id));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const press = (id: string) => {
      root.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();
      fixture.detectChanges();
    };
    return { root, press, confirmed };
  }

  it('says what each building adds (AC-HUB-007.1)', () => {
    const { root } = open(['clinic', 'workshop', 'market', 'bar']);
    const cards = [...root.querySelectorAll('app-choice-card')].map((card) => card.textContent);
    expect(cards).toHaveLength(4);
    expect(cards[0]).toMatch(/Clinic.*Research for infantry.*Mini game: Implant tuning/);
    expect(cards[1]).toMatch(/Workshop.*turrets and fuel plants.*Mini game: Grid rerouting/);
    expect(cards[2]).toMatch(/Market.*harvesters and pumps/);
    // Neither research nor a mini game (AC-HUB-011.3).
    expect(cards[3]).toMatch(/Bar.*talk to.*Rumours/);
    expect(cards[3]).not.toMatch(/research|mini game/i);
    expect(cards.every((card) => card.includes('New building'))).toBe(true);
    expect(root.querySelector('#choice-lead')?.textContent).not.toContain('upgrade');
  });

  it('tells an upgrade from a new building, and says what it adds (AC-HUB-010.4)', () => {
    const { root, press, confirmed } = open(['bar'], null, ['clinic', 'workshop', 'market']);
    const cards = [...root.querySelectorAll('app-choice-card')].map((card) => card.textContent);
    expect(cards[0]).toMatch(/New building.*Bar/);
    expect(cards[1]).toMatch(/Upgrade.*Clinic.*vehicles and training.*boost from Implant tuning/);
    expect(cards[2]).toMatch(/Upgrade.*Workshop.*overcharging.*boost from Grid rerouting/);
    expect(cards[3]).toMatch(/Upgrade.*Market.*refining and harvesters.*boost from Supply hack/);
    expect(root.querySelector('#choice-lead')?.textContent).toContain('building or upgrade');
    const confirm = () => root.querySelector('[data-testid="choice-confirm"]')?.textContent.trim();
    press('build-bar');
    expect(confirm()).toBe('Build it');
    press('build-market');
    expect(confirm()).toBe('Upgrade it');
    press('choice-confirm');
    expect(confirmed).toEqual(['market']);
  });

  it('says what the informant gives (AC-HUB-011.4)', () => {
    expect(open([], null, ['bar']).root.textContent).toMatch(/Upgrade.*Bar.*informant/);
  });

  it('offers to rebuild first, and says what comes back (AC-HUB-013.1, 013.4)', () => {
    const { root, press, confirmed } = open(['bar'], null, ['workshop'], {
      rebuilds: ['market', 'clinic'],
      upgraded: ['clinic'],
    });
    const cards = [...root.querySelectorAll('app-choice-card')].map((card) => card.textContent);
    expect(cards).toHaveLength(4);
    expect(cards[0]).toMatch(/Rebuild.*Market.*harvesters and pumps/);
    expect(cards[0]).not.toMatch(/upgrade|Advanced|Stronger/i);
    expect(cards[1]).toMatch(/Rebuild, with its upgrade.*Clinic.*Research for infantry/);
    expect(cards[1]).toMatch(/Mini game: Implant tuning.*Advanced research.*Stronger boost/);
    expect(cards[2]).toMatch(/New building.*Bar/);
    expect(cards[3]).toMatch(/Upgrade.*Workshop/);
    expect(root.querySelector('#choice-lead')?.textContent).toContain('Choose one of these.');
    press('build-clinic');
    expect(root.querySelector('[data-testid="choice-confirm"]')?.textContent.trim()).toBe(
      'Rebuild it',
    );
    press('choice-confirm');
    expect(confirmed).toEqual(['clinic']);
  });

  it('gives what is picked at the end', () => {
    const { press, confirmed } = open(['clinic', 'market'], 'clinic');
    press('build-market');
    expect(confirmed).toEqual([]);
    press('choice-confirm');
    expect(confirmed).toEqual(['market']);
  });

  it('draws the picture of each once it has a size', () => {
    const recording = recordingContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recording.context as never);
    const { root } = open(['market']);
    resize.forEach((callback) => callback());
    expect(recording.steps).toEqual([]);
    const host = root.querySelector('app-building-picture');
    Object.defineProperties(host, { clientWidth: { value: 200 }, clientHeight: { value: 100 } });
    resize.forEach((callback) => callback());
    expect(recording.texts()).toEqual(['MARKET']);
  });

  it('can draw a building with its upgrade (AC-HUB-010.4)', () => {
    const [plain, upgraded] = [false, true].map((isUpgraded) => {
      const recording = recordingContext();
      const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
      getContext.mockReturnValue(recording.context as never);
      const fixture = TestBed.createComponent(BuildingPicture);
      fixture.componentRef.setInput('building', 'bar');
      fixture.componentRef.setInput('upgraded', isUpgraded);
      Object.defineProperties(fixture.nativeElement, {
        clientWidth: { value: 200 },
        clientHeight: { value: 100 },
      });
      fixture.detectChanges();
      resize.at(-1)?.();
      return recording.steps.length;
    });
    expect(plain).toBeGreaterThan(0);
    expect(upgraded).toBeGreaterThan(plain ?? 0);
  });
});
