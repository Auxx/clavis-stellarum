import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from './clock';
import { burstOf } from './combat/weapons';
import {
  ALL_UNIT_TYPES,
  ANIMAL_TYPES,
  BUILDING_TYPES,
  UNIT_TYPES,
  VALUES,
  WEAPON_TYPES,
} from './values';

describe('value types', () => {
  it('lists exactly the unit types there are so far in values.md', () => {
    expect(UNIT_TYPES).toEqual([
      'rifleInfantry',
      'rocketInfantry',
      'mainTank',
      'harvester',
      'mobileCamp',
      'scoutVehicle',
      'repairBot',
      'arcBot',
      'mech',
      'artillery',
      'augmentedTrooper',
      'tamedBeast',
      'chimera',
      'shieldCarrier',
      'workers',
    ]);
  });

  it('lists the animals apart from the units that factions have', () => {
    expect(ANIMAL_TYPES).toEqual(['nipper', 'slab']);
  });

  it('lists the eleven building types in REQ-BLD-002, the survey rig, the tower, the clinic, the head office and the city', () => {
    expect(BUILDING_TYPES).toEqual([
      'campCentre',
      'fuelPlant',
      'substrateRefinery',
      'waterPump',
      'fuelRig',
      'barracks',
      'vehicleFactory',
      'radar',
      'capacitorBank',
      'gunTurret',
      'wall',
      'surveyRig',
      'broadcastTower',
      'geneClinic',
      'headOffice',
      'dispatchTower',
      'clinic',
      'workshop',
      'market',
      'bar',
    ]);
  });

  it('lists exactly the fourteen weapons in values.md', () => {
    expect(WEAPON_TYPES).toEqual([
      'rifleInfantry',
      'rocketInfantry',
      'mainTank',
      'gunTurret',
      'scoutVehicle',
      'arcBot',
      'mech',
      'deployedMech',
      'artillery',
      'augmentedTrooper',
      'tamedBeast',
      'chimera',
      'nipper',
      'slab',
    ]);
  });
});

describe('value tables', () => {
  it('has the starting substrate and water', () => {
    expect(VALUES.start).toEqual({ substrate: 1000, water: 200 });
  });

  it('has the economy values', () => {
    expect(VALUES.economy.substratePerFieldTile).toBe(200);
    expect(VALUES.economy.nearFieldTiles).toBe(25);
    expect(VALUES.economy.middleFieldTiles).toBe(40);
    expect(VALUES.economy.harvesterLoad).toBe(100);
    expect(VALUES.economy.gatherTime).toBe(10);
    expect(VALUES.economy.unloadTime).toBe(3);
    expect(VALUES.economy.waterPerPumpPerSecond).toBe(1);
  });

  it('has what research and boosts multiply', () => {
    expect(VALUES.bonuses).toEqual({
      flareProtection: 0.5,
      strongerWalls: 1.5,
      tougherInfantry: 1.2,
      sharperInfantry: 1.15,
      strongerTurrets: 1.2,
      productivePlants: 1.2,
      largerLoads: 1.3,
      fasterPumps: 1.25,
      tougherVehicles: 1.15,
      fasterTraining: 1.25,
      tougherBuildings: 1.2,
      longerOvercharge: 1.4,
      betterRefining: 1.15,
      fasterHarvesters: 1.2,
      supplyHack: 1.25,
      implantTuning: 1.1,
      gridRerouting: 1.25,
      strongerSupplyHack: 1.35,
      strongerImplantTuning: 1.15,
      strongerGridRerouting: 1.35,
    });
  });

  it('has the values of a capacitor bank and of overcharging', () => {
    expect(VALUES.buildings.capacitorBank).toEqual({
      substrate: 200,
      buildTime: 20,
      health: 500,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 4,
    });
    expect(VALUES.overcharge).toEqual({
      capacity: 2000,
      length: 25,
      productionFactor: 2,
      turretDamageFactor: 1.5,
      blackout: 20,
      explosion: { damage: 250, reach: 2.5 },
    });
  });

  it('has the values of a fuel rig and the deposit', () => {
    expect(VALUES.buildings.fuelRig).toEqual({
      substrate: 300,
      buildTime: 25,
      health: 1000,
      fuelProduced: 50,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 6,
    });
    expect(VALUES.fuelDeposit).toEqual({ fuel: 1200, drainPerSecond: 1, room: 3 });
  });

  it('has unit values, with a main tank at 400 health', () => {
    expect(VALUES.units.mainTank).toEqual({
      substrate: 200,
      water: 20,
      buildTime: 20,
      health: 400,
      speed: 2,
      vision: 7,
    });
    expect(VALUES.units.rifleInfantry.water).toBe(40);
    expect(VALUES.units.scoutVehicle).toEqual({
      substrate: 80,
      water: 15,
      buildTime: 12,
      health: 160,
      speed: 3.5,
      vision: 10,
    });
    expect(VALUES.units.repairBot).toEqual({
      substrate: 100,
      water: 20,
      buildTime: 15,
      health: 100,
      speed: 1.6,
      vision: 5,
    });
    expect(VALUES.units.arcBot).toEqual({
      substrate: 160,
      water: 10,
      buildTime: 18,
      health: 180,
      speed: 1.6,
      vision: 7,
    });
    expect(VALUES.units.mech).toEqual({
      substrate: 350,
      water: 0,
      buildTime: 35,
      health: 450,
      speed: 1,
      vision: 7,
    });
    expect(VALUES.mech).toEqual({ deployTime: 4, deployedVision: 8 });
    expect(VALUES.units.mobileCamp.substrate).toBe(500);
  });

  it('has the values of artillery (REQ-UNT-012)', () => {
    expect(VALUES.units.artillery).toEqual({
      substrate: 300,
      water: 15,
      buildTime: 30,
      health: 150,
      speed: 1.2,
      vision: 5,
    });
  });

  it('has the values of the workers (REQ-UNT-018)', () => {
    expect(VALUES.units.workers).toMatchObject({ substrate: 0, water: 0, speed: 1.4, vision: 5 });
    expect(VALUES.workers).toEqual({
      beside: 2,
      near: 4,
      timeToGoOver: 3,
      timeToGoBack: 5,
      door: 1.5,
    });
  });

  it("has the values of Shinsei's own units (REQ-UNT-014 to 016)", () => {
    const { augmentedTrooper, tamedBeast, chimera } = VALUES.units;
    const free = { substrate: 0, water: 0, buildTime: 0 };
    expect(augmentedTrooper).toEqual({
      ...free,
      water: 55,
      buildTime: 12,
      health: 100,
      speed: 1.6,
      vision: 7,
    });
    expect(tamedBeast).toEqual({
      ...free,
      water: 60,
      buildTime: 14,
      health: 160,
      speed: 2.8,
      vision: 6,
    });
    expect(chimera).toEqual({ ...free, health: 1400, speed: 1.3, vision: 7 });
  });

  it('has a tamed beast that only the scout vehicle outruns (AC-UNT-015.1)', () => {
    const { speed } = VALUES.units.tamedBeast;
    const faster = ALL_UNIT_TYPES.filter((type) => VALUES.units[type].speed >= speed);
    expect(faster.sort()).toEqual(['scoutVehicle', 'tamedBeast']);
  });

  it('has the values of the nipper', () => {
    expect(VALUES.units.nipper).toMatchObject({ health: 45, speed: 2.6, vision: 6 });
    expect(VALUES.packs.size).toEqual({ min: 4, max: 6 });
  });

  it('has the values of the slab', () => {
    expect(VALUES.units.slab).toMatchObject({ health: 400, speed: 0.7, vision: 4 });
    expect(VALUES.slabs).toEqual({
      provokeRange: 2,
      leash: 8,
      retreat: 2,
      patience: 5,
      memory: 7,
    });
  });

  it('has a small and a medium size of each puzzle, the medium one from mission 6 (AC-HUB-008.5)', () => {
    const { supplyHack, implantTuning, gridRerouting, mediumFromMission } = VALUES.puzzles;
    expect(mediumFromMission).toBe(6);
    expect(supplyHack.sizes).toEqual({
      small: { width: 5, height: 6, traps: 7, deductions: 2 },
      medium: { width: 6, height: 7, traps: 11, deductions: 3 },
    });
    expect(implantTuning.sizes).toEqual({
      small: { width: 2, height: 2, pulses: 3, rounds: 3 },
      medium: { width: 3, height: 2, pulses: 4, rounds: 3 },
    });
    expect(gridRerouting.sizes).toEqual({
      small: { width: 4, height: 5, systems: 3, burnt: 0, time: 60 },
      medium: { width: 5, height: 6, systems: 4, burnt: 2, time: 75 },
    });
  });

  it('has building values, with a refinery of size 3 × 2', () => {
    expect(VALUES.buildings.substrateRefinery).toEqual({
      substrate: 300,
      buildTime: 20,
      health: 900,
      fuelProduced: 0,
      fuelNeeded: 30,
      size: { width: 3, height: 2 },
      vision: 4,
    });
    expect(VALUES.buildings.radar).toEqual({
      substrate: 250,
      buildTime: 20,
      health: 600,
      fuelProduced: 0,
      fuelNeeded: 40,
      size: { width: 2, height: 2 },
      vision: 5,
    });
    expect(VALUES.buildings.fuelPlant.fuelProduced).toBe(100);
    expect(VALUES.buildings.campCentre.fuelNeeded).toBe(0);
  });

  it('allows construction within 8 tiles of a camp centre', () => {
    expect(VALUES.construction.range).toBe(8);
  });

  it('has a wall that costs 20 substrate, takes 2 seconds and has 300 health (values.md)', () => {
    expect(VALUES.buildings.wall).toEqual({
      substrate: 20,
      buildTime: 2,
      health: 300,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 1, height: 1 },
      vision: 0,
    });
    expect(VALUES.construction.maxWallLine).toBe(10);
  });

  it('has the weapon values, with a gun turret that does nothing to buildings', () => {
    expect(VALUES.weapons).toEqual({
      rifleInfantry: {
        damagePerSecond: 12,
        timeBetweenShots: 0.5,
        range: 5,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 0.25, building: 0.25 },
      },
      rocketInfantry: {
        damagePerSecond: 24,
        timeBetweenShots: 1.5,
        range: 6,
        damageMultiplier: { infantry: 0.4, lightVehicle: 1, heavy: 1, building: 1 },
      },
      mainTank: {
        damagePerSecond: 30,
        timeBetweenShots: 1,
        range: 5.5,
        damageMultiplier: { infantry: 0.5, lightVehicle: 1, heavy: 1, building: 1 },
      },
      gunTurret: {
        damagePerSecond: 25,
        timeBetweenShots: 0.8,
        range: 7,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 1, building: 0 },
      },
      scoutVehicle: {
        damagePerSecond: 14,
        timeBetweenShots: 0.2,
        range: 4.5,
        damageMultiplier: { infantry: 1, lightVehicle: 0.6, heavy: 0.15, building: 0.15 },
      },
      arcBot: {
        damagePerShot: 40,
        timeBetweenShots: 0.4,
        burst: { shots: 3, rechargeTime: 6 },
        range: 5.5,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 0.75, building: 0.5 },
      },
      mech: {
        damagePerSecond: 10,
        timeBetweenShots: 0.25,
        range: 4.5,
        damageMultiplier: { infantry: 1, lightVehicle: 0.75, heavy: 0.2, building: 0.2 },
      },
      deployedMech: {
        damagePerSecond: 40,
        timeBetweenShots: 1.25,
        range: 7,
        damageMultiplier: { infantry: 0.5, lightVehicle: 1, heavy: 1, building: 1 },
      },
      artillery: {
        damagePerSecond: 24,
        timeBetweenShots: 4,
        range: 10,
        shortestRange: 3,
        shell: { flightTime: 1, radius: 1.25 },
        damageMultiplier: { infantry: 0.75, lightVehicle: 0.75, heavy: 0.5, building: 1.5 },
      },
      augmentedTrooper: {
        damagePerSecond: 11,
        timeBetweenShots: 0.5,
        range: 5,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 0.25, building: 0.25 },
      },
      tamedBeast: {
        damagePerSecond: 30,
        timeBetweenShots: 0.5,
        range: 1,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 0.3, building: 0.4 },
      },
      chimera: {
        damagePerSecond: 90,
        timeBetweenShots: 1,
        range: 1.5,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 1, building: 1 },
      },
      nipper: {
        damagePerSecond: 8,
        timeBetweenShots: 0.5,
        range: 1,
        damageMultiplier: { infantry: 1, lightVehicle: 0.5, heavy: 0.25, building: 0.25 },
      },
      slab: {
        damagePerSecond: 40,
        timeBetweenShots: 1,
        range: 1.5,
        damageMultiplier: { infantry: 1, lightVehicle: 1, heavy: 1, building: 1 },
      },
    });
  });

  it('has flare values, with the first flare at 300 seconds', () => {
    expect(VALUES.flares.first).toBe(300);
    expect(VALUES.flares.intervalMin).toBe(180);
    expect(VALUES.flares.intervalMax).toBe(240);
    expect(VALUES.flares.warning).toBe(20);
    expect(VALUES.flares.radarWarning).toBe(40);
    expect(VALUES.flares.length).toBe(30);
    expect(VALUES.flares.fuelFraction).toBe(0.5);
    expect(VALUES.flares.damagePerSecond).toBe(2);
  });

  it('has great flares, which are told as early without a radar as with one', () => {
    expect(VALUES.greatFlares).toEqual({
      warning: 60,
      radarWarning: 60,
      length: 75,
      fuelFraction: 0,
      damagePerSecond: 1,
      fade: 6,
    });
  });

  it('has raids 1 to 4 at their times, with raid 3 at 540 seconds', () => {
    expect(VALUES.raids.scheduled.map((raid) => raid.time)).toEqual([240, 390, 540, 690]);
    expect(VALUES.raids.scheduled[2]).toEqual({
      time: 540,
      units: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 },
    });
    expect(VALUES.raids.scheduled[0]?.units).toEqual({
      rifleInfantry: 2,
      rocketInfantry: 0,
      mainTank: 0,
    });
  });

  it("has red's guards' alert range of 10 and chase limit of 15 tiles", () => {
    expect(VALUES.guards).toEqual({ alertRange: 10, chaseLimit: 15 });
  });

  it('has guards come to help within 30 tiles while the radar works', () => {
    expect(VALUES.guardCalls).toEqual({ range: 30 });
  });

  it('has the repeating raid of 5 and later, every 150 seconds', () => {
    expect(VALUES.raids.repeating).toEqual({
      interval: 150,
      units: { rifleInfantry: 3, rocketInfantry: 2, mainTank: 2 },
    });
  });
});

describe('mission 3', () => {
  it('has the values in values.md', () => {
    expect(VALUES.foundation).toEqual({
      substratePerPack: 400,
      packSizes: [4, 5, 6],
      maxNippers: 12,
      newHarvester: 60,
      substrateAdvance: 60,
      flareAtLatest: 480,
      raidAfterFlare: 30,
      waves: [
        { time: 0, units: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 0, scoutVehicle: 1 } },
        { time: 100, units: { rifleInfantry: 2, rocketInfantry: 2, mainTank: 1 } },
      ],
    });
  });
});

describe('missions 4 and 5', () => {
  it('have the values in values.md', () => {
    expect(VALUES.encirclement).toEqual({ advance: 60 });
    expect(VALUES.hotEdge).toEqual({
      firstFlare: 40,
      flareInterval: 90,
      siteNear: 5,
      siteRange: 12,
      raidDelay: 120,
      wave: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 },
      harderWave: { rifleInfantry: 3, rocketInfantry: 2, mainTank: 2 },
      outpost: { alertRange: 9, chaseLimit: 13 },
      heldShelter: { alertRange: 7, chaseLimit: 10 },
    });
    expect(VALUES.darkEdge).toEqual({
      pumps: 3,
      icePack: { near: 9, size: 5 },
      packInterval: 100,
      packSizes: [4, 5, 6],
      packsAfterThird: 120,
      firstFlare: 180,
      flareInterval: 240,
      firstRaid: 240,
      raidInterval: 180,
      raid: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 0, scoutVehicle: 1 },
      outpost: { alertRange: 10, chaseLimit: 14 },
      heldIce: { alertRange: 8, chaseLimit: 11 },
    });
    expect(VALUES.collateral).toEqual({
      firstRaid: 240,
      raidInterval: 180,
      raid: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 0, scoutVehicle: 1 },
      firstFlare: 300,
      flareInterval: 240,
      hold: 240,
      waveTimes: [30, 100, 170],
      wave: { rifleInfantry: 2, rocketInfantry: 2, mainTank: 1 },
      harderRaid: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1, scoutVehicle: 1 },
      harderWave: { rifleInfantry: 3, rocketInfantry: 2, mainTank: 2 },
      patrol: { alertRange: 6, chaseLimit: 9 },
      guards: { alertRange: 10, chaseLimit: 14 },
    });
  });
});

describe('statements of account', () => {
  it('has the charges and the pay in values.md', () => {
    expect(VALUES.statements).toEqual({
      openingBalance: 96_400,
      roundUpTo: 5,
      airPerMinute: 70,
      shadePerFlare: 150,
      terminationPerUnit: 650,
      firstOfWar: { charges: { victoryBonus: -20_000, restructuring: 20_000 } },
      missions: {
        arrivalFee: {
          interest: 0,
          charges: { passage: 310_000, arrivalFee: 950, suitHire: 4_200, surveyRecorder: 530 },
          pay: 1_500,
        },
        firstInstalment: {
          interest: 0.012,
          charges: { rocketTransport: 1_200, surveyRig: 428 },
          pay: 5_000,
        },
        foundation: { interest: 0.012, charges: { campCentre: 18_000 }, pay: 7_000 },
        hotEdge: {
          interest: 0.012,
          charges: { twoCampCentres: 34_000, managerRoom: 3_900, roomWindow: 900 },
          pay: 14_000,
        },
        darkEdge: {
          interest: 0.012,
          charges: { campCentre: 18_000, managerRoom: 3_900, roomWindow: 900, waterLicence: 9_600 },
          pay: 14_000,
        },
        collateral: {
          interest: 0.012,
          charges: {
            campCentre: 18_000,
            managerRoom: 3_900,
            roomWindow: 900,
            towerStorage: 7_500,
            broadcastLicence: 240,
          },
          pay: 14_000,
        },
        hostileTakeover: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            waterLicence: 9_600,
            takeoverCosts: 3_300,
          },
          pay: 21_000,
        },
        runOnTheBank: {
          interest: 0.014,
          charges: {
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            cityDefence: 24_000,
            doors: 1_180,
          },
          pay: 21_000,
        },
        assetRecovery: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            workerTransport: 7_200,
            accountReopening: 1_440,
          },
          pay: 21_000,
        },
        bigStrike: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            drainLicence: 14_500,
            holeLease: 2_300,
          },
          pay: 21_000,
        },
        shortSupply: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            propertyDamage: 9_900,
            stocktaking: 860,
          },
          pay: 21_000,
        },
        shockTreatment: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            greatFlare: 8_800,
            confidentiality: 4_900,
            victoryParty: 260,
          },
          pay: 21_000,
        },
        throughTheGardens: {
          interest: 0.014,
          charges: {
            fourCampCentres: 64_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            plantDamage: 3_100,
            confidentiality: 4_900,
            victoryParty: 260,
          },
          pay: 21_000,
        },
      },
      harderMissions: {
        collateral: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            towerStorage: 7_500,
            broadcastLicence: 240,
          },
          pay: 21_000,
        },
        hostileTakeover: {
          interest: 0.014,
          charges: {
            campCentre: 18_000,
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            waterLicence: 9_600,
            takeoverCosts: 3_300,
            patientComplaints: 4_100,
          },
          pay: 21_000,
        },
        runOnTheBank: {
          interest: 0.014,
          charges: {
            managerRoom: 5_200,
            roomWindow: 1_200,
            largerDesk: 640,
            cityDefence: 28_000,
            doors: 1_180,
            animalRemoval: 2_600,
          },
          pay: 21_000,
        },
      },
    });
  });
});

describe('the values of Run on the bank', () => {
  it('has the Dispatch tower and the hub buildings (values.md)', () => {
    const { dispatchTower, clinic, workshop, market, bar } = VALUES.buildings;
    const { health, size, vision } = dispatchTower;
    expect({ health, size, vision }).toEqual({
      health: 2500,
      size: { width: 3, height: 3 },
      vision: 10,
    });
    for (const building of [clinic, workshop, market, bar]) {
      expect(building).toMatchObject({ health: 900, size: { width: 2, height: 2 }, vision: 4 });
    }
    for (const { fuelNeeded, fuelProduced } of [dispatchTower, clinic, workshop, market, bar]) {
      expect([fuelNeeded, fuelProduced]).toEqual([0, 0]);
    }
  });

  it('has the times and the waves (values.md)', () => {
    const { start, prepare, waves, firstFlare, flareInterval } = VALUES.runOnTheBank;
    expect(start).toEqual({ substrate: 1200, water: 250 });
    expect([prepare, firstFlare, flareInterval]).toEqual([240, 330, 240]);
    expect(waves.map(({ time }) => time)).toEqual([0, 90, 190, 290, 420]);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank', 'chimera'];
    expect(
      waves.map(({ units }) => types.map((type) => units[type as keyof typeof units] ?? 0)),
    ).toEqual([
      [0, 0, 4, 0, 0],
      [2, 0, 4, 0, 0],
      [1, 1, 5, 1, 0],
      [2, 2, 6, 0, 0],
      [3, 1, 6, 2, 1],
    ]);
    expect(VALUES.chimeraMutations).toEqual(['thickSkin', 'fastHealing']);
  });

  it('has the times and the waves of the harder version (values.md)', () => {
    const { harderPrepare, harderWaves } = VALUES.runOnTheBank;
    expect(harderPrepare).toBe(180);
    expect(harderWaves.map(({ time }) => time)).toEqual([0, 80, 170, 260, 350, 470]);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank', 'chimera'];
    expect(
      harderWaves.map(({ units }) => types.map((type) => units[type as keyof typeof units] ?? 0)),
    ).toEqual([
      [0, 0, 5, 0, 0],
      [2, 1, 5, 0, 0],
      [2, 2, 6, 1, 0],
      [3, 1, 6, 2, 1],
      [4, 2, 8, 2, 0],
      [4, 2, 8, 3, 1],
    ]);
  });
});

describe('the values of Hostile takeover (values.md)', () => {
  const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
  const { hostileTakeover } = VALUES;

  it('has the start and the times', () => {
    const { start, firstRaid, raidInterval, takeBackDelay, waveTimes } = hostileTakeover;
    expect(start).toEqual({ substrate: 1200, water: 250 });
    expect([firstRaid, raidInterval, takeBackDelay]).toEqual([240, 180, 40]);
    expect(waveTimes).toEqual([60, 130]);
    expect([hostileTakeover.firstFlare, hostileTakeover.flareInterval]).toEqual([240, 210]);
    expect(hostileTakeover.mutatedFrom).toBe(3);
    expect(hostileTakeover.harderMutatedFrom).toBe(1);
  });

  it('has who is sent, and when', () => {
    const { raid, takeBack, wave } = hostileTakeover;
    expect(raid).toEqual({ ...none, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2 });
    expect(takeBack).toEqual({ ...none, augmentedTrooper: 1, tamedBeast: 2 });
    expect(wave).toEqual({
      ...none,
      augmentedTrooper: 3,
      rocketInfantry: 2,
      tamedBeast: 3,
      mainTank: 1,
    });
  });
});

describe('the values of the harder Hostile takeover (values.md)', () => {
  it('has who is sent', () => {
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    const { harderRaid, harderTakeBack, harderWave } = VALUES.hostileTakeover;
    expect(harderRaid).toEqual({ ...none, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 2 });
    expect(harderTakeBack).toEqual({ ...none, augmentedTrooper: 2, tamedBeast: 3 });
    expect(harderWave).toEqual({
      ...none,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 4,
      mainTank: 2,
    });
  });
});

describe('the values of Asset recovery (values.md)', () => {
  const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
  const { assetRecovery } = VALUES;

  it('has the start, the times and the guards', () => {
    const { start, firstRaid, raidInterval, firstFlare, flareInterval } = assetRecovery;
    expect(start).toEqual({ substrate: 1200, water: 250 });
    expect([firstRaid, raidInterval, firstFlare, flareInterval]).toEqual([240, 180, 240, 210]);
    const { markDelay, forGroupDelay, lastAttackDelay } = assetRecovery;
    expect([markDelay, forGroupDelay, lastAttackDelay]).toEqual([300, 30, 30]);
    expect(assetRecovery.settlementGuards).toEqual({ alertRange: 7, chaseLimit: 11 });
    expect(assetRecovery.campGuards).toEqual({ alertRange: 10, chaseLimit: 14 });
  });

  it('has who is sent', () => {
    const { raid, forGroup, lastAttack } = assetRecovery;
    expect(raid).toEqual({ ...none, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2 });
    expect(forGroup).toEqual({ ...none, augmentedTrooper: 1, tamedBeast: 2 });
    expect(lastAttack).toEqual({
      ...none,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 4,
      mainTank: 2,
    });
  });

  it('has more who are sent in the harder version (AC-WAR-006.9)', () => {
    const { harderRaid, harderForGroup, harderLastAttack } = assetRecovery;
    expect(harderRaid).toEqual({
      ...none,
      augmentedTrooper: 3,
      rocketInfantry: 1,
      tamedBeast: 2,
      mainTank: 1,
    });
    expect(harderForGroup).toEqual({ ...none, augmentedTrooper: 2, tamedBeast: 3 });
    expect(harderLastAttack).toEqual({
      ...none,
      augmentedTrooper: 5,
      rocketInfantry: 3,
      tamedBeast: 5,
      mainTank: 3,
      chimera: 1,
    });
  });
});

describe('the values of The big strike (values.md)', () => {
  const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
  const { bigStrike } = VALUES;

  it('has the start and the times', () => {
    const { start, lastAttackDelay, firstFlare, flareInterval } = bigStrike;
    expect(start).toEqual({ substrate: 1500, water: 300 });
    expect([lastAttackDelay, firstFlare, flareInterval]).toEqual([30, 240, 200]);
  });

  it('has who comes when how much is drained', () => {
    expect(bigStrike.attacks).toEqual([
      { percent: 10, units: { ...none, augmentedTrooper: 2, tamedBeast: 3 } },
      {
        percent: 30,
        units: { ...none, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 3, mainTank: 1 },
      },
      {
        percent: 50,
        units: { ...none, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 4, mainTank: 1 },
      },
      {
        percent: 70,
        units: { ...none, augmentedTrooper: 3, rocketInfantry: 2, tamedBeast: 4, mainTank: 2 },
      },
    ]);
    expect(bigStrike.lastAttack).toEqual({
      ...none,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 5,
      mainTank: 2,
      chimera: 1,
    });
    expect(bigStrike.packs).toEqual([
      { percent: 20, sizes: [5] },
      { percent: 40, sizes: [6] },
      { percent: 60, sizes: [5, 5] },
      { percent: 80, sizes: [6, 6] },
    ]);
    expect(bigStrike.restingPack).toEqual({ size: 5, wakesWithin: 6 });
  });
});

describe('the values of Short supply (values.md)', () => {
  it('has when a lost harvester is replaced', () => {
    expect(VALUES.shortSupply.newHarvester).toBe(90);
  });

  it('has the start, the times, the guards and the raids', () => {
    const { start, firstRaid, raidInterval, firstFlare, flareInterval, raids } = VALUES.shortSupply;
    expect(start).toEqual({ substrate: 1200, water: 250 });
    expect([firstRaid, raidInterval, firstFlare, flareInterval]).toEqual([240, 180, 240, 210]);
    const { refineryGuards, patrol, campGuards } = VALUES.shortSupply;
    expect(refineryGuards).toEqual({ alertRange: 7, chaseLimit: 11 });
    expect(patrol).toEqual({ alertRange: 6, chaseLimit: 9 });
    expect(campGuards).toEqual({ alertRange: 10, chaseLimit: 14 });
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    // With one refinery, two and three.
    expect(raids).toEqual([
      { ...none, augmentedTrooper: 2, tamedBeast: 1 },
      { ...none, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2 },
      { ...none, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 3, mainTank: 1 },
    ]);
  });
});

describe('the values of Shock treatment (values.md)', () => {
  it('has them', () => {
    const none = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
    expect(VALUES.shockTreatment).toEqual({
      start: { substrate: 2000, water: 350 },
      firstFlare: 510,
      flareInterval: 270,
      earlyRaid: { time: 200, units: { ...none, augmentedTrooper: 2, tamedBeast: 2 } },
      flareRaid: { ...none, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 4 },
      beastsAfter: 25,
      fuelPlants: 4,
      inShade: 4,
    });
    expect(VALUES.headOffice).toEqual({ mostUnits: 40, lastWords: 80, searchWithin: 2 });
  });
});

describe('the values of Through the gardens (values.md)', () => {
  it('has the start, the times, the guards of the city and the raids', () => {
    const { start, firstRaid, raidInterval, firstFlare, flareInterval, raids } =
      VALUES.throughTheGardens;
    expect(start).toEqual({ substrate: 1500, water: 300 });
    expect([firstRaid, raidInterval, firstFlare, flareInterval]).toEqual([240, 180, 240, 210]);
    expect(VALUES.shinseiCity).toEqual({ guards: { alertRange: 9, chaseLimit: 13 } });
    // With no garden taken, one, and more.
    expect(raids).toEqual([
      { rifleInfantry: 0, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2, mainTank: 1 },
      { rifleInfantry: 0, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 3, mainTank: 2 },
      { rifleInfantry: 0, augmentedTrooper: 3, rocketInfantry: 2, tamedBeast: 3, mainTank: 2 },
    ]);
  });
});

describe('the values of mission 2', () => {
  it('has a survey rig that costs nothing and needs no fuel (values.md)', () => {
    expect(VALUES.buildings.surveyRig).toEqual({
      substrate: 0,
      buildTime: 0,
      health: 800,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 6,
    });
  });

  it('has the distances, times and groups of the mission (values.md)', () => {
    expect(VALUES.firstInstalment).toEqual({
      depositNear: 5,
      ridgeNear: 3,
      rigHealth: 0.3,
      botReplacement: 20,
      firstPack: { near: 10, size: 4 },
      reading: 240,
      packs: [
        { time: 20, size: 4 },
        { time: 90, size: 5 },
        { time: 170, size: 6 },
      ],
      flare: 120,
      patrolDelay: 30,
      patrol: ['mainTank', 'rifleInfantry', 'rifleInfantry'],
      help: ['rocketInfantry', 'rocketInfantry'],
    });
  });
});

describe('the times to read the radio and the talk of mission 1', () => {
  it('takes 3 seconds and 0.06 for each character to read a message (values.md)', () => {
    expect(VALUES.story.readingTime).toEqual({ base: 3, perCharacter: 0.06 });
  });

  it('waits 15 seconds after the rover, and 29 after the beacon, before the second flare (values.md)', () => {
    expect(VALUES.arrivalFee.roverTalk).toBe(15);
    expect(VALUES.arrivalFee.beaconTalk).toBe(29);
  });
});

describe('value consistency', () => {
  it('makes the scout vehicle the fastest unit, which sees the furthest (AC-UNT-007.1)', () => {
    const { speed, vision } = VALUES.units.scoutVehicle;
    for (const type of UNIT_TYPES.filter((type) => type !== 'scoutVehicle')) {
      expect(VALUES.units[type].speed, type).toBeLessThan(speed);
      expect(VALUES.units[type].vision, type).toBeLessThan(vision);
    }
  });

  it('makes a nipper faster than every unit except the scout vehicle and the tamed beast (AC-WLD-002.3)', () => {
    const { speed } = VALUES.units.nipper;
    for (const type of UNIT_TYPES) {
      const isFaster = type === 'scoutVehicle' || type === 'tamedBeast';
      if (isFaster) expect(VALUES.units[type].speed).toBeGreaterThan(speed);
      else expect(VALUES.units[type].speed, type).toBeLessThan(speed);
    }
  });

  it('lets the starting substrate pay for exactly one of each starting building', () => {
    const starting = [
      'fuelPlant',
      'substrateRefinery',
      'waterPump',
      'barracks',
      'vehicleFactory',
    ] as const;
    const cost = starting.reduce((sum, type) => sum + VALUES.buildings[type].substrate, 0);
    expect(cost).toBe(VALUES.start.substrate);
  });

  it('keeps every damage multiplier between 0 and 1, but for artillery against buildings', () => {
    for (const weapon of WEAPON_TYPES) {
      for (const [kind, multiplier] of Object.entries(VALUES.weapons[weapon].damageMultiplier)) {
        expect(multiplier).toBeGreaterThanOrEqual(0);
        const most = weapon === 'artillery' && kind === 'building' ? 1.5 : 1;
        expect(multiplier).toBeLessThanOrEqual(most);
      }
    }
  });

  it('makes the time between shots a whole number of ticks, so it is not rounded', () => {
    for (const weapon of WEAPON_TYPES) {
      const { timeBetweenShots } = VALUES.weapons[weapon];
      expect(timeBetweenShots).toBeGreaterThan(0);
      expect(secondsToTicks(timeBetweenShots) / TICK_RATE).toBeCloseTo(timeBetweenShots, 8);
    }
  });

  it('has a slab remember who hit it for longer than any weapon takes to fire again', () => {
    for (const weapon of WEAPON_TYPES) {
      const { timeBetweenShots } = VALUES.weapons[weapon];
      const longest = Math.max(timeBetweenShots, burstOf(weapon)?.rechargeTime ?? 0);
      expect(VALUES.slabs.memory, weapon).toBeGreaterThan(longest);
    }
  });

  it('keeps the guards chase limit beyond their alert range', () => {
    expect(VALUES.guards.chaseLimit).toBeGreaterThan(VALUES.guards.alertRange);
  });

  it('keeps raid times increasing, and the repeating interval positive', () => {
    const times = VALUES.raids.scheduled.map((raid) => raid.time);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]).toBeGreaterThan(times[i - 1] ?? Infinity);
    }
    expect(VALUES.raids.repeating.interval).toBeGreaterThan(0);
  });

  it('keeps the flare interval range the right way round', () => {
    expect(VALUES.flares.intervalMin).toBeLessThanOrEqual(VALUES.flares.intervalMax);
  });
});
