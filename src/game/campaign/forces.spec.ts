import { describe, expect, it } from 'vitest';
import { COLLATERAL, COLLATERAL_HARDER } from '../scenarios/collateral';
import { DARK_EDGE } from '../scenarios/dark-edge';
import { HOSTILE_TAKEOVER } from '../scenarios/hostile-takeover';
import { type Scenario, SCENARIOS } from '../scenarios/scenario';
import { forcesOf } from './forces';

const START = { dx: 0, dy: 0 };
/** A mission against Shinsei, with something of the player's in it. */
const JUNGLE: Scenario = {
  name: 'jungle',
  map: COLLATERAL.map,
  units: [
    { type: 'rifleInfantry', faction: 'blue', ...START },
    { type: 'mainTank', faction: 'green', ...START },
    { type: 'tamedBeast', faction: 'green', ...START },
    { type: 'augmentedTrooper', faction: 'green', ...START },
    { type: 'tamedBeast', faction: 'green', ...START },
  ],
  buildings: [
    { type: 'gunTurret', faction: 'green', ...START },
    { type: 'fuelPlant', faction: 'blue', ...START },
    { type: 'campCentre', faction: 'green', ...START },
    { type: 'gunTurret', faction: 'green', ...START },
  ],
  sends: {},
};

describe('forcesOf', () => {
  it("counts the opponent's units and buildings, and not the player's (AC-HUB-011.4)", () => {
    expect(forcesOf(JUNGLE)).toEqual({
      units: [
        { type: 'mainTank', count: 1 },
        { type: 'augmentedTrooper', count: 1 },
        { type: 'tamedBeast', count: 2 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'gunTurret', count: 2 },
      ],
      raid: [],
      takeBack: [],
      waves: { count: 0, units: [] },
      animals: [],
      packs: false,
      flares: 'cutFuel',
    });
  });

  it('has the units of one raid, and those of all waves together', () => {
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    const forces = forcesOf({
      ...JUNGLE,
      sends: {
        raid: { ...none, rocketInfantry: 1, tamedBeast: 2 },
        waves: [
          { ...none, tamedBeast: 4 },
          { ...none, mainTank: 1, tamedBeast: 5, chimera: 1 },
        ],
      },
    });
    expect(forces?.raid).toEqual([
      { type: 'rocketInfantry', count: 1 },
      { type: 'tamedBeast', count: 2 },
    ]);
    expect(forces?.waves).toEqual({
      count: 2,
      units: [
        { type: 'mainTank', count: 1 },
        { type: 'tamedBeast', count: 9 },
        { type: 'chimera', count: 1 },
      ],
    });
  });

  it('tells wildlife from tamed beasts, and says whether packs come for harvesters', () => {
    const slabs = forcesOf({ ...DARK_EDGE, sends: {}, harvestingDrawsPacks: true });
    expect(slabs?.animals).toEqual([{ type: 'slab', count: 2 }]);
    expect(slabs?.packs).toBe(true);
    expect(slabs?.units.map(({ type }) => type)).not.toContain('slab');
  });

  it('says whether flares hurt units', () => {
    expect(forcesOf({ ...JUNGLE, flaresHurtUnits: true })?.flares).toBe('hurtUnits');
  });

  it('tells a deployed mech from one that walks, and leaves out who is only there to be seen', () => {
    const mech = { type: 'mech', faction: 'red', ...START } as const;
    const units = [mech, { ...mech, deployed: true }, { ...mech, bystander: true }] as const;
    expect(forcesOf({ ...JUNGLE, units: [...units] })?.units).toEqual([
      { type: 'mech', count: 1 },
      { type: 'deployedMech', count: 1 },
    ]);
  });

  it('knows nothing of a mission that does not say what is sent later', () => {
    const { sends, ...silent } = JUNGLE;
    expect(sends).toBeDefined();
    expect(forcesOf(silent)).toBeUndefined();
  });

  it('has everything of the harder Collateral that is in values.md (REQ-WAR-004)', () => {
    expect(forcesOf(COLLATERAL_HARDER)).toEqual({
      units: [
        { type: 'rifleInfantry', count: 5 },
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 2 },
        { type: 'scoutVehicle', count: 2 },
        { type: 'deployedMech', count: 2 },
      ],
      buildings: [
        { type: 'fuelPlant', count: 2 },
        { type: 'gunTurret', count: 5 },
        { type: 'wall', count: 5 },
        { type: 'broadcastTower', count: 1 },
      ],
      raid: [
        { type: 'rifleInfantry', count: 2 },
        { type: 'rocketInfantry', count: 1 },
        { type: 'mainTank', count: 1 },
        { type: 'scoutVehicle', count: 1 },
      ],
      takeBack: [],
      waves: {
        count: 3,
        units: [
          { type: 'rifleInfantry', count: 9 },
          { type: 'rocketInfantry', count: 6 },
          { type: 'mainTank', count: 6 },
        ],
      },
      animals: [],
      packs: false,
      flares: 'hurtUnits',
    });
  });

  it('has everything of Hostile takeover that is in values.md (REQ-WAR-002)', () => {
    expect(forcesOf(HOSTILE_TAKEOVER)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 3 },
        { type: 'augmentedTrooper', count: 10 },
        { type: 'tamedBeast', count: 6 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'fuelPlant', count: 3 },
        { type: 'waterPump', count: 3 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'gunTurret', count: 4 },
        { type: 'geneClinic', count: 1 },
      ],
      raid: [
        { type: 'rocketInfantry', count: 1 },
        { type: 'augmentedTrooper', count: 2 },
        { type: 'tamedBeast', count: 2 },
      ],
      takeBack: [
        { type: 'augmentedTrooper', count: 1 },
        { type: 'tamedBeast', count: 2 },
      ],
      waves: {
        count: 2,
        units: [
          { type: 'rocketInfantry', count: 4 },
          { type: 'mainTank', count: 2 },
          { type: 'augmentedTrooper', count: 6 },
          { type: 'tamedBeast', count: 6 },
        ],
      },
      animals: [],
      packs: true,
      flares: 'cutFuel',
    });
  });

  it('knows each mission 6 that is in the game, the first with an informant', () => {
    const sixth = Object.values(SCENARIOS).filter(
      ({ story, harder }) =>
        story === 'hostileTakeover' ||
        story === 'runOnTheBank' ||
        (story === 'collateral' && harder),
    );
    expect(sixth).toHaveLength(3);
    expect(sixth.filter((scenario) => !forcesOf(scenario))).toEqual([]);
  });
});
