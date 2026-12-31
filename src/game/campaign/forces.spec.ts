import { describe, expect, it } from 'vitest';
import { ASSET_RECOVERY, ASSET_RECOVERY_HARDER } from '../scenarios/asset-recovery';
import { BIG_STRIKE } from '../scenarios/big-strike';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import { SHORT_SUPPLY } from '../scenarios/short-supply';
import { THROUGH_THE_GARDENS } from '../scenarios/through-the-gardens';
import { COLLATERAL, COLLATERAL_HARDER } from '../scenarios/collateral';
import { DARK_EDGE } from '../scenarios/dark-edge';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from '../scenarios/hostile-takeover';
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
      raidVaries: false,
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
    });
  });

  it('leaves out workers, who fight for nobody (REQ-UNT-018)', () => {
    const units = [...JUNGLE.units, { type: 'workers', faction: 'green', ...START } as const];
    expect(forcesOf({ ...JUNGLE, units })).toEqual(forcesOf(JUNGLE));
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

  it('has who comes for a group of workers, apart from those for a hijacked pump', () => {
    const forGroup = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0, tamedBeast: 2 };
    const forces = forcesOf({ ...JUNGLE, sends: { forGroup } });
    expect(forces?.forGroup).toEqual([{ type: 'tamedBeast', count: 2 }]);
    expect(forces?.takeBack).toEqual([]);
  });

  it("counts the opponent's harvesters, and not the player's", () => {
    const harvester = { type: 'harvester', ...START } as const;
    const units = [
      { ...harvester, faction: 'green' },
      { ...harvester, faction: 'green' },
      { ...harvester, faction: 'blue' },
    ] as const;
    expect(forcesOf({ ...JUNGLE, units: [...units] })?.units).toEqual([
      { type: 'harvester', count: 2 },
    ]);
  });

  it('has the attacks that come by what is drained, apart from the waves at the end', () => {
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    const attacks = [
      { ...none, tamedBeast: 3 },
      { ...none, tamedBeast: 3, mainTank: 1 },
    ];
    const forces = forcesOf({
      ...JUNGLE,
      sends: { drained: { attacks, drawsPacks: true }, waves: [{ ...none, chimera: 1 }] },
    });
    expect(forces?.drained).toEqual({
      count: 2,
      units: [
        { type: 'mainTank', count: 1 },
        { type: 'tamedBeast', count: 6 },
      ],
    });
    expect(forces?.waves).toEqual({ count: 1, units: [{ type: 'chimera', count: 1 }] });
    // Those that come for harvesters are another matter.
    expect(forces).toMatchObject({ rigPacks: true, packs: false });
  });

  it('has great flares, and the raids before the first and with each of them (REQ-WAR-012)', () => {
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    const before = { ...none, augmentedTrooper: 2 };
    const each = { ...none, rocketInfantry: 1, tamedBeast: 4 };
    const shock = { ...JUNGLE, flaresHurtUnits: true };
    const forces = forcesOf({ ...shock, sends: { greatFlares: { before, each } } });
    expect(forces).toMatchObject({
      flares: 'great',
      raid: [],
      greatFlares: {
        before: [{ type: 'augmentedTrooper', count: 2 }],
        each: [
          { type: 'rocketInfantry', count: 1 },
          { type: 'tamedBeast', count: 4 },
        ],
      },
    });
    const without = forcesOf({ ...shock, sends: { greatFlares: { each } } });
    expect(without?.greatFlares.before).toEqual([]);
  });

  it('tells of great flares only where flares hurt units, as it says', () => {
    const wrong = Object.values(SCENARIOS).filter(
      ({ sends, flaresHurtUnits }) => sends?.greatFlares && !flaresHurtUnits,
    );
    expect(wrong.map(({ name }) => name)).toEqual([]);
  });

  it("says whether an opponent's radar calls guards, and not the player's (REQ-RAD-005)", () => {
    expect(forcesOf({ ...JUNGLE, radarCallsGuards: 'green' })?.radarCallsGuards).toBe(true);
    expect(forcesOf({ ...JUNGLE, radarCallsGuards: 'blue' })?.radarCallsGuards).toBe(false);
  });

  it('has the nippers of all packs that come for gardens together (AC-WAR-013.9)', () => {
    const forces = forcesOf({ ...JUNGLE, sends: { gardenPacks: [[5], [6], [5, 5]] } });
    expect(forces).toMatchObject({ gardenPacks: 21, packs: false, rigPacks: false });
  });

  it('says whether raids get smaller or larger', () => {
    const raid = { rifleInfantry: 0, rocketInfantry: 1, mainTank: 0 };
    const forces = forcesOf({ ...JUNGLE, sends: { raid, raidVaries: true } });
    expect(forces).toMatchObject({
      raid: [{ type: 'rocketInfantry', count: 1 }],
      raidVaries: true,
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
      raidVaries: false,
      takeBack: [],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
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
      rigPacks: false,
      gardenPacks: 0,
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
      raidVaries: false,
      takeBack: [
        { type: 'augmentedTrooper', count: 1 },
        { type: 'tamedBeast', count: 2 },
      ],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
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
      rigPacks: false,
      gardenPacks: 0,
      flares: 'cutFuel',
    });
  });

  it('has everything of the harder Hostile takeover that is in values.md (REQ-WAR-009)', () => {
    expect(forcesOf(HOSTILE_TAKEOVER_HARDER)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 5 },
        { type: 'mainTank', count: 4 },
        { type: 'augmentedTrooper', count: 12 },
        { type: 'tamedBeast', count: 9 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'fuelPlant', count: 4 },
        { type: 'waterPump', count: 3 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'gunTurret', count: 6 },
        { type: 'geneClinic', count: 3 },
      ],
      raid: [
        { type: 'rocketInfantry', count: 1 },
        { type: 'augmentedTrooper', count: 3 },
        { type: 'tamedBeast', count: 2 },
      ],
      raidVaries: false,
      takeBack: [
        { type: 'augmentedTrooper', count: 2 },
        { type: 'tamedBeast', count: 3 },
      ],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
      waves: {
        count: 2,
        units: [
          { type: 'rocketInfantry', count: 4 },
          { type: 'mainTank', count: 4 },
          { type: 'augmentedTrooper', count: 8 },
          { type: 'tamedBeast', count: 8 },
        ],
      },
      animals: [],
      packs: true,
      rigPacks: false,
      gardenPacks: 0,
      flares: 'cutFuel',
    });
  });

  it('has everything of Asset recovery that is in values.md, but not the workers (REQ-WAR-006)', () => {
    expect(forcesOf(ASSET_RECOVERY)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 3 },
        { type: 'augmentedTrooper', count: 10 },
        { type: 'tamedBeast', count: 5 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'fuelPlant', count: 3 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'gunTurret', count: 3 },
        { type: 'geneClinic', count: 1 },
      ],
      raid: [
        { type: 'rocketInfantry', count: 1 },
        { type: 'augmentedTrooper', count: 2 },
        { type: 'tamedBeast', count: 2 },
      ],
      raidVaries: false,
      takeBack: [],
      forGroup: [
        { type: 'augmentedTrooper', count: 1 },
        { type: 'tamedBeast', count: 2 },
      ],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
      waves: {
        count: 1,
        units: [
          { type: 'rocketInfantry', count: 2 },
          { type: 'mainTank', count: 2 },
          { type: 'augmentedTrooper', count: 4 },
          { type: 'tamedBeast', count: 4 },
        ],
      },
      animals: [],
      packs: true,
      rigPacks: false,
      gardenPacks: 0,
      flares: 'cutFuel',
    });
  });

  it('has everything of Through the gardens that is in values.md (REQ-WAR-013)', () => {
    expect(forcesOf(THROUGH_THE_GARDENS)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 9 },
        { type: 'augmentedTrooper', count: 12 },
        { type: 'tamedBeast', count: 8 },
        { type: 'chimera', count: 1 },
      ],
      buildings: [
        { type: 'fuelPlant', count: 6 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'radar', count: 1 },
        { type: 'gunTurret', count: 19 },
        { type: 'geneClinic', count: 4 },
        { type: 'headOffice', count: 1 },
      ],
      // From when two gardens are taken. It grows with them.
      raid: [
        { type: 'rocketInfantry', count: 2 },
        { type: 'mainTank', count: 2 },
        { type: 'augmentedTrooper', count: 3 },
        { type: 'tamedBeast', count: 3 },
      ],
      raidVaries: true,
      takeBack: [],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: true,
      drained: { count: 0, units: [] },
      waves: { count: 0, units: [] },
      animals: [{ type: 'slab', count: 2 }],
      packs: true,
      rigPacks: false,
      gardenPacks: 21,
      flares: 'cutFuel',
    });
  });

  it('has everything of Short supply that is in values.md (REQ-WAR-008)', () => {
    expect(forcesOf(SHORT_SUPPLY)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 6 },
        { type: 'harvester', count: 6 },
        { type: 'augmentedTrooper', count: 12 },
        { type: 'tamedBeast', count: 11 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'fuelPlant', count: 4 },
        { type: 'substrateRefinery', count: 3 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'gunTurret', count: 10 },
      ],
      // With all three refineries. It shrinks with each that is lost.
      raid: [
        { type: 'rocketInfantry', count: 1 },
        { type: 'mainTank', count: 1 },
        { type: 'augmentedTrooper', count: 3 },
        { type: 'tamedBeast', count: 3 },
      ],
      raidVaries: true,
      takeBack: [],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
      waves: { count: 0, units: [] },
      animals: [],
      packs: true,
      rigPacks: false,
      gardenPacks: 0,
      flares: 'cutFuel',
    });
  });

  it('has everything of the harder Asset recovery that is in values.md (AC-WAR-006.9)', () => {
    expect(forcesOf(ASSET_RECOVERY_HARDER)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 6 },
        { type: 'mainTank', count: 5 },
        { type: 'augmentedTrooper', count: 12 },
        { type: 'tamedBeast', count: 6 },
      ],
      buildings: [
        { type: 'campCentre', count: 1 },
        { type: 'fuelPlant', count: 3 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'gunTurret', count: 7 },
        { type: 'geneClinic', count: 1 },
      ],
      raid: [
        { type: 'rocketInfantry', count: 1 },
        { type: 'mainTank', count: 1 },
        { type: 'augmentedTrooper', count: 3 },
        { type: 'tamedBeast', count: 2 },
      ],
      raidVaries: false,
      takeBack: [],
      forGroup: [
        { type: 'augmentedTrooper', count: 2 },
        { type: 'tamedBeast', count: 3 },
      ],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: { count: 0, units: [] },
      waves: {
        count: 1,
        units: [
          { type: 'rocketInfantry', count: 3 },
          { type: 'mainTank', count: 3 },
          { type: 'augmentedTrooper', count: 5 },
          { type: 'tamedBeast', count: 5 },
          { type: 'chimera', count: 1 },
        ],
      },
      animals: [],
      packs: true,
      rigPacks: false,
      gardenPacks: 0,
      flares: 'cutFuel',
    });
  });

  it('has everything of The big strike that is in values.md, also the attacks while it is drained (REQ-WAR-007)', () => {
    expect(forcesOf(BIG_STRIKE)).toEqual({
      units: [],
      buildings: [],
      raid: [],
      raidVaries: false,
      takeBack: [],
      forGroup: [],
      greatFlares: { before: [], each: [] },
      radarCallsGuards: false,
      drained: {
        count: 4,
        units: [
          { type: 'rocketInfantry', count: 4 },
          { type: 'mainTank', count: 4 },
          { type: 'augmentedTrooper', count: 10 },
          { type: 'tamedBeast', count: 14 },
        ],
      },
      waves: {
        count: 1,
        units: [
          { type: 'rocketInfantry', count: 2 },
          { type: 'mainTank', count: 2 },
          { type: 'augmentedTrooper', count: 4 },
          { type: 'tamedBeast', count: 5 },
          { type: 'chimera', count: 1 },
        ],
      },
      animals: [
        { type: 'nipper', count: 5 },
        { type: 'slab', count: 2 },
      ],
      packs: true,
      rigPacks: true,
      gardenPacks: 0,
      flares: 'hurtUnits',
    });
  });

  it('has everything of Shock treatment that is in values.md, also the raid with each great flare (REQ-WAR-012)', () => {
    expect(forcesOf(SHOCK_TREATMENT)).toEqual({
      units: [
        { type: 'rocketInfantry', count: 4 },
        { type: 'mainTank', count: 6 },
        { type: 'augmentedTrooper', count: 10 },
        { type: 'tamedBeast', count: 7 },
        { type: 'chimera', count: 1 },
      ],
      buildings: [
        { type: 'fuelPlant', count: 4 },
        { type: 'barracks', count: 1 },
        { type: 'vehicleFactory', count: 1 },
        { type: 'radar', count: 1 },
        { type: 'gunTurret', count: 12 },
        { type: 'geneClinic', count: 1 },
        { type: 'headOffice', count: 1 },
      ],
      raid: [],
      raidVaries: false,
      takeBack: [],
      forGroup: [],
      greatFlares: {
        before: [
          { type: 'augmentedTrooper', count: 2 },
          { type: 'tamedBeast', count: 2 },
        ],
        each: [
          { type: 'rocketInfantry', count: 1 },
          { type: 'augmentedTrooper', count: 3 },
          { type: 'tamedBeast', count: 4 },
        ],
      },
      radarCallsGuards: true,
      drained: { count: 0, units: [] },
      waves: { count: 0, units: [] },
      animals: [],
      packs: false,
      rigPacks: false,
      gardenPacks: 0,
      flares: 'great',
    });
  });

  it('knows each mission 6 that is in the game, the first with an informant', () => {
    const sixth = Object.values(SCENARIOS).filter(
      ({ story, harder }) =>
        (story === 'hostileTakeover' && !harder) ||
        (story === 'runOnTheBank' && !harder) ||
        (story === 'collateral' && harder),
    );
    expect(sixth).toHaveLength(3);
    expect(sixth.filter((scenario) => !forcesOf(scenario))).toEqual([]);
  });
});
