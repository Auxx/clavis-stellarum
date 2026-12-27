import { TestBed } from '@angular/core/testing';
import type { Forces } from '../../game/campaign/forces';
import { InformantList } from './informant-list';

const NOTHING: Forces = {
  units: [],
  buildings: [],
  raid: [],
  takeBack: [],
  waves: { count: 0, units: [] },
  animals: [],
  packs: false,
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

  it('leaves out what does not come, but says that there is no wildlife', () => {
    expect(rowsOf({})).toEqual(['Wildlife: none', 'Flares: only cut fuel production']);
  });
});
