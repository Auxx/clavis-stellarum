import { TestBed } from '@angular/core/testing';
import type { Forces } from '../../game/campaign/forces';
import { InformantList } from './informant-list';

const NOTHING: Forces = {
  units: [],
  buildings: [],
  raid: [],
  raidShrinks: false,
  takeBack: [],
  forGroup: [],
  greatFlares: { before: [], each: [] },
  radarCallsGuards: false,
  drained: { count: 0, units: [] },
  waves: { count: 0, units: [] },
  animals: [],
  packs: false,
  rigPacks: false,
  gardenPacks: 0,
  flares: 'cutFuel',
};

describe('InformantList', () => {
  /** What each row says after its label. */
  function rowsOf(forces: Partial<Forces>) {
    const fixture = TestBed.createComponent(InformantList);
    fixture.componentRef.setInput('forces', { ...NOTHING, ...forces });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return [...root.querySelectorAll<HTMLElement>('[data-row]')].map((row) =>
      [...row.children].map((part) => part.textContent.replaceAll('\u00a0', ' ')).join(': '),
    );
  }

  it('lists forces, wildlife and flares (AC-HUB-011.4)', () => {
    expect(
      rowsOf({
        units: [
          { type: 'mainTank', count: 2 },
          { type: 'deployedMech', count: 1 },
        ],
        buildings: [{ type: 'gunTurret', count: 5 }],
        raid: [{ type: 'rifleInfantry', count: 2 }],
        takeBack: [{ type: 'augmentedTrooper', count: 1 }],
        waves: { count: 3, units: [{ type: 'tamedBeast', count: 13 }] },
        animals: [{ type: 'slab', count: 2 }],
        packs: true,
        flares: 'hurtUnits',
      }),
    ).toEqual([
      'Units there: 2 × main tank, 1 × deployed mech',
      'Buildings: 5 × gun turret',
      'Each raid: 2 × rifle infantry',
      'For each hijacked pump: 1 × augmented trooper',
      'All 3 waves: 13 × tamed beast',
      'Wildlife: 2 × slab, packs of nippers that come for harvesters',
      'Flares: hurt units in the open',
    ]);
  });

  it('knows who comes for workers, by what is drained, and in raids that shrink', () => {
    expect(
      rowsOf({
        units: [{ type: 'harvester', count: 6 }],
        raid: [{ type: 'tamedBeast', count: 3 }],
        raidShrinks: true,
        forGroup: [{ type: 'tamedBeast', count: 2 }],
        drained: { count: 4, units: [{ type: 'augmentedTrooper', count: 10 }] },
        packs: true,
        rigPacks: true,
      }),
    ).toEqual([
      'Units there: 6 × harvester',
      'Largest raid: 3 × tamed beast',
      'For each group of workers: 2 × tamed beast',
      'All 4 attacks while you drain the deposit: 10 × augmented trooper',
      'Wildlife: packs of nippers that come for harvesters, packs of nippers that come for fuel rigs',
      'Flares: only cut fuel production',
    ]);
  });

  it('knows of great flares, what comes with them, and a radar that calls guards', () => {
    expect(
      rowsOf({
        greatFlares: {
          before: [{ type: 'augmentedTrooper', count: 2 }],
          each: [{ type: 'tamedBeast', count: 4 }],
        },
        radarCallsGuards: true,
        flares: 'great',
      }),
    ).toEqual([
      'Before the first great flare: 2 × augmented trooper',
      'With each great flare: 4 × tamed beast',
      'Radar: calls guards from other places to help',
      'Wildlife: none',
      'Flares: great ones, which stop all fuel production and hurt units in the open',
    ]);
  });

  it('knows of packs for each garden', () => {
    expect(rowsOf({ gardenPacks: 21 })).toEqual([
      'Wildlife: packs of nippers that come for each garden you take (21 nippers in all)',
      'Flares: only cut fuel production',
    ]);
  });

  it('leaves out what does not come, but says that there is no wildlife', () => {
    expect(rowsOf({})).toEqual(['Wildlife: none', 'Flares: only cut fuel production']);
  });
});
