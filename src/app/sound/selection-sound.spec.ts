import { UNIT_TYPES } from '../../game/values';
import { selectionSound } from './selection-sound';

const units = (...types: string[]) => types.map((type) => ({ kind: 'unit' as const, type }));

describe('selectionSound (AC-SND-001.2)', () => {
  it.each([
    ['rifleInfantry', 'selectedInfantry'],
    ['rocketInfantry', 'selectedInfantry'],
    ['mainTank', 'selectedVehicle'],
    ['harvester', 'selectedVehicle'],
    ['mobileCamp', 'selectedVehicle'],
    ['scoutVehicle', 'selectedVehicle'],
    ['repairBot', 'selectedRobot'],
    ['arcBot', 'selectedRobot'],
    ['augmentedTrooper', 'selectedInfantry'],
    ['mech', 'selectedRobot'],
    ['artillery', 'selectedVehicle'],
    ['shieldCarrier', 'selectedVehicle'],
    ['workers', 'selectedInfantry'],
  ])('has a %s answer with %s', (type, sound) => {
    expect(selectionSound(units(type))).toBe(sound);
  });

  it('knows every unit that a faction has, and is silent for beasts, as for wildlife', () => {
    const silent = UNIT_TYPES.filter((type) => selectionSound(units(type)) === undefined);
    expect(silent).toEqual(['tamedBeast', 'chimera']);
  });

  it('has those answer that there are most of, whatever their order', () => {
    expect(selectionSound(units('mainTank', 'arcBot', 'repairBot'))).toBe('selectedRobot');
    // More soldiers than vehicles, although there are more tanks than squads of either kind.
    expect(
      selectionSound(
        units('mainTank', 'mainTank', 'rifleInfantry', 'rifleInfantry', 'rocketInfantry'),
      ),
    ).toBe('selectedInfantry');
    expect(selectionSound(units('rifleInfantry', 'mainTank', 'harvester'))).toBe('selectedVehicle');
  });

  it('chooses the same for as many of each, in whatever order they come', () => {
    expect(selectionSound(units('mainTank', 'rifleInfantry'))).toBe(
      selectionSound(units('rifleInfantry', 'mainTank')),
    );
  });

  it('is silent for a building, and for nothing', () => {
    expect(selectionSound([{ kind: 'building', type: 'barracks' }])).toBeUndefined();
    expect(selectionSound([])).toBeUndefined();
  });
});
