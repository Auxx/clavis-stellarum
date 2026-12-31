/**
 * The starting values from docs/requirements/values.md, in one typed module, so
 * that changing a number never means changing game logic. Distances are in
 * tiles, times in seconds of mission time, and percentages are written as
 * fractions (0.25 is 25%). A "None" cost is 0.
 */

/** The units in REQ-UNT-001. Every faction has the same ones, but not every faction can make all of them. */
export const UNIT_TYPES = [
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
] as const;

/** The animals (REQ-WLD-002, 003). They follow the same rules as units, but nobody can make them. */
export const ANIMAL_TYPES = ['nipper', 'slab'] as const;

/** Every type a unit can have, whichever side it is on. */
export const ALL_UNIT_TYPES = [...UNIT_TYPES, ...ANIMAL_TYPES] as const;
export type UnitType = (typeof ALL_UNIT_TYPES)[number];

/**
 * What stands in the central city in Run on the bank (AC-WAR-003.4): the Dispatch tower, and the hub
 * buildings of the player, which have the names of `HUB_BUILDINGS`.
 */
export const CITY_BUILDING_TYPES = [
  'dispatchTower',
  'clinic',
  'workshop',
  'market',
  'bar',
] as const;
export type CityBuildingType = (typeof CITY_BUILDING_TYPES)[number];

/**
 * The buildings a camp can hold in this version (REQ-BLD-002), and those that nobody can make: the
 * survey rig of mission 2 (AC-TUT-003.8), red's broadcast tower (REQ-BLD-007), green's gene
 * clinic (REQ-BLD-009), the head office that a city falls with (REQ-BLD-011) and those of the central city.
 */
export const BUILDING_TYPES = [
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
  ...CITY_BUILDING_TYPES,
] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];

/**
 * The weapons in values.md. Each one belongs to the unit or building of the same name, but a mech has another
 * one once it is deployed.
 */
export const WEAPON_TYPES = [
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
] as const;
export type WeaponType = (typeof WEAPON_TYPES)[number];

/** What a living unit of Shinsei's can earn by surviving (REQ-UNT-013). */
export const MUTATIONS = ['thickSkin', 'strongMuscles', 'quickLegs', 'fastHealing'] as const;
export type Mutation = (typeof MUTATIONS)[number];

/** The footprint of a building, in tiles. */
export interface Size {
  width: number;
  height: number;
}

/** How many units of each kind one raid sends. */
export type RaidForce = Record<'rifleInfantry' | 'rocketInfantry' | 'mainTank', number> &
  Partial<Record<'scoutVehicle' | 'augmentedTrooper' | 'tamedBeast' | 'chimera', number>>;

/** A part of a raid that comes at its own time, in seconds. */
export interface Wave {
  time: number;
  units: RaidForce;
}

/** The values of one unit type. Costs of 0 mean "None". */
export interface UnitValues {
  substrate: number;
  water: number;
  buildTime: number;
  health: number;
  speed: number;
  vision: number;
}

/** The values of one building type. Fuel is 0 where the table says "None". */
export interface BuildingValues {
  substrate: number;
  buildTime: number;
  health: number;
  fuelProduced: number;
  fuelNeeded: number;
  size: Size;
  /** How far it sees, in tiles. 0 sees nothing, not even its own tile (a wall). */
  vision: number;
}

/** What a shot can hit. Damage depends on it (REQ-UNT-005). */
export type TargetKind = 'infantry' | 'lightVehicle' | 'heavy' | 'building';

interface AnyWeaponValues {
  /** A whole number of ticks. In a burst, the time between two of its shots. */
  timeBetweenShots: number;
  range: number;
  /** It can't fire at anything nearer than this. Left out for a weapon without a shortest range. */
  shortestRange?: number;
  /** For a weapon that fires shells, which land later and hit all enemies round the place. */
  shell?: ShellValues;
  /** 0 is no damage, and more than 1 more than its own. */
  damageMultiplier: Record<TargetKind, number>;
}

/** How a shell flies and lands (AC-UNT-012.4). */
export interface ShellValues {
  /** From the shot until it lands. A whole number of ticks. */
  flightTime: number;
  /** How far from where it lands it does damage, in tiles. */
  radius: number;
}

/** How a weapon fires that has to recharge (REQ-UNT-009). */
export interface Burst {
  shots: number;
  /** From the last shot until it can fire again. A whole number of ticks. */
  rechargeTime: number;
}

/** The values of one weapon, which fires at a steady rate or in bursts. */
export type WeaponValues = AnyWeaponValues &
  ({ damagePerSecond: number } | { damagePerShot: number; burst: Burst });

/** For the raids that have none of these. */
const NO_FORCE = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 } satisfies RaidForce;

/** A building of the central city that the player has added there (REQ-HUB-007). They are all alike. */
const HUB_BUILDING: BuildingValues = {
  substrate: 0,
  buildTime: 0,
  health: 900,
  fuelProduced: 0,
  fuelNeeded: 0,
  size: { width: 2, height: 2 },
  vision: 4,
};

/** The starting values. Read them from here, never from literals in game logic. */
export const VALUES = {
  start: {
    substrate: 1000,
    water: 200,
  },

  economy: {
    substratePerFieldTile: 200,
    nearFieldTiles: 25,
    middleFieldTiles: 40,
    harvesterLoad: 100,
    gatherTime: 10,
    unloadTime: 3,
    waterPerPumpPerSecond: 1,
  },

  /** The deposit of The big strike and the fuel rigs on it (REQ-BLD-010). */
  fuelDeposit: {
    /** How much is in a full one. */
    fuel: 1200,
    /** What one fuel rig drains, per second. */
    drainPerSecond: 1,
    /** How many fuel rigs it has room for, by the shape it has on the map. */
    room: 3,
  },

  /**
   * What each research and boost multiplies the value it changes by (REQ-HUB-006, REQ-HUB-008).
   * Those of grid rerouting divide the time to construct, and that of faster training the time
   * to make a unit. A stronger boost is that of an upgraded building, in place of the plain one.
   */
  bonuses: {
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
  },

  /**
   * The puzzles of the mini games (REQ-HUB-008), each in a small and a medium size.
   */
  puzzles: {
    /** The mission before which, and from then on, the puzzles are medium (AC-HUB-008.5). */
    mediumFromMission: 6,
    supplyHack: {
      /** In nodes. `deductions` is the fewest that a puzzle takes to solve. */
      sizes: {
        small: { width: 5, height: 6, traps: 7, deductions: 2 },
        medium: { width: 6, height: 7, traps: 11, deductions: 3 },
      },
      /** The trap that loses when it is hit. */
      trapsToLose: 3,
    },
    implantTuning: {
      /** In implants. The signal has `pulses` in the first round, and one more in each after it. */
      sizes: {
        small: { width: 2, height: 2, pulses: 3, rounds: 3 },
        medium: { width: 3, height: 2, pulses: 4, rounds: 3 },
      },
      /** The mistake that loses. */
      mistakesToLose: 3,
    },
    gridRerouting: {
      /** In tiles. `burnt` are the burnt-out ones that can't turn, and `time` is in seconds. */
      sizes: {
        small: { width: 4, height: 5, systems: 3, burnt: 0, time: 60 },
        medium: { width: 5, height: 6, systems: 4, burnt: 2, time: 75 },
      },
      /** The fewest tiles from the reactor to a system, along the lines and counting the system. */
      shortestWay: 3,
      /** The fewest tiles on the ways to the systems that the player can turn. */
      fewestToTurn: 4,
    },
  },

  units: {
    rifleInfantry: { substrate: 0, water: 40, buildTime: 10, health: 120, speed: 1.5, vision: 7 },
    rocketInfantry: { substrate: 0, water: 70, buildTime: 14, health: 100, speed: 1.4, vision: 7 },
    mainTank: { substrate: 200, water: 20, buildTime: 20, health: 400, speed: 2, vision: 7 },
    harvester: { substrate: 200, water: 10, buildTime: 20, health: 500, speed: 1.5, vision: 4 },
    mobileCamp: { substrate: 500, water: 50, buildTime: 40, health: 600, speed: 1, vision: 5 },
    scoutVehicle: {
      substrate: 80,
      water: 15,
      buildTime: 12,
      health: 160,
      speed: 3.5,
      vision: 10,
    },
    repairBot: { substrate: 100, water: 20, buildTime: 15, health: 100, speed: 1.6, vision: 5 },
    arcBot: { substrate: 160, water: 10, buildTime: 18, health: 180, speed: 1.6, vision: 7 },
    mech: { substrate: 350, water: 0, buildTime: 35, health: 450, speed: 1, vision: 7 },
    artillery: { substrate: 300, water: 15, buildTime: 30, health: 150, speed: 1.2, vision: 5 },
    augmentedTrooper: {
      substrate: 0,
      water: 55,
      buildTime: 12,
      health: 100,
      speed: 1.6,
      vision: 7,
    },
    tamedBeast: { substrate: 0, water: 60, buildTime: 14, health: 160, speed: 2.8, vision: 6 },
    // Only a mission brings one, so it has no cost and no time.
    chimera: { substrate: 0, water: 0, buildTime: 0, health: 1400, speed: 1.3, vision: 7 },
    shieldCarrier: {
      substrate: 250,
      water: 20,
      buildTime: 30,
      health: 300,
      speed: 1.6,
      vision: 6,
    },
    // Nor does anybody make workers. Nothing takes their health, which only says that they are there.
    workers: { substrate: 0, water: 0, buildTime: 0, health: 1, speed: 1.4, vision: 5 },
    // Nobody makes an animal, so it has no cost and no time.
    nipper: { substrate: 0, water: 0, buildTime: 0, health: 45, speed: 2.6, vision: 6 },
    slab: { substrate: 0, water: 0, buildTime: 0, health: 400, speed: 0.7, vision: 4 },
  } satisfies Record<UnitType, UnitValues>,

  buildings: {
    campCentre: {
      substrate: 0,
      buildTime: 5,
      health: 1500,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 3, height: 3 },
      vision: 8,
    },
    fuelPlant: {
      substrate: 100,
      buildTime: 10,
      health: 600,
      fuelProduced: 100,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 4,
    },
    substrateRefinery: {
      substrate: 300,
      buildTime: 20,
      health: 900,
      fuelProduced: 0,
      fuelNeeded: 30,
      size: { width: 3, height: 2 },
      vision: 4,
    },
    waterPump: {
      substrate: 150,
      buildTime: 15,
      health: 500,
      fuelProduced: 0,
      fuelNeeded: 20,
      size: { width: 2, height: 2 },
      vision: 4,
    },
    fuelRig: {
      substrate: 300,
      buildTime: 25,
      health: 1000,
      fuelProduced: 50,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 6,
    },
    barracks: {
      substrate: 150,
      buildTime: 15,
      health: 700,
      fuelProduced: 0,
      fuelNeeded: 20,
      size: { width: 2, height: 2 },
      vision: 5,
    },
    vehicleFactory: {
      substrate: 300,
      buildTime: 25,
      health: 1000,
      fuelProduced: 0,
      fuelNeeded: 40,
      size: { width: 3, height: 3 },
      vision: 5,
    },
    radar: {
      substrate: 250,
      buildTime: 20,
      health: 600,
      fuelProduced: 0,
      fuelNeeded: 40,
      size: { width: 2, height: 2 },
      vision: 5,
    },
    capacitorBank: {
      substrate: 200,
      buildTime: 20,
      health: 500,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 4,
    },
    gunTurret: {
      substrate: 120,
      buildTime: 12,
      health: 400,
      fuelProduced: 0,
      fuelNeeded: 20,
      size: { width: 1, height: 1 },
      vision: 8,
    },
    wall: {
      substrate: 20,
      buildTime: 2,
      health: 300,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 1, height: 1 },
      vision: 0,
    },
    // Nobody makes one, so it has no cost and no time.
    surveyRig: {
      substrate: 0,
      buildTime: 0,
      health: 800,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 2, height: 2 },
      vision: 6,
    },
    // Nobody makes one of these either.
    broadcastTower: {
      substrate: 0,
      buildTime: 0,
      health: 900,
      fuelProduced: 0,
      fuelNeeded: 20,
      size: { width: 2, height: 2 },
      vision: 12,
    },
    // And none of these.
    geneClinic: {
      substrate: 0,
      buildTime: 0,
      health: 600,
      fuelProduced: 0,
      fuelNeeded: 30,
      size: { width: 2, height: 2 },
      vision: 5,
    },
    // Nor a head office, which stands in a city from the start (AC-BLD-011.1).
    headOffice: {
      substrate: 0,
      buildTime: 0,
      health: 3000,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 4, height: 4 },
      vision: 10,
    },
    // Nor any of the central city.
    dispatchTower: {
      substrate: 0,
      buildTime: 0,
      health: 2500,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 3, height: 3 },
      vision: 10,
    },
    clinic: HUB_BUILDING,
    workshop: HUB_BUILDING,
    market: HUB_BUILDING,
    bar: HUB_BUILDING,
  } satisfies Record<BuildingType, BuildingValues>,

  /** Blue's capacitor banks and what they are for (REQ-BLD-008). Times are in seconds. */
  overcharge: {
    /** What fills a bank, as spare fuel production times seconds. */
    capacity: 2000,
    length: 25,
    /** What it multiplies the speed of barracks and vehicle factories by. */
    productionFactor: 2,
    /** What it multiplies the damage of gun turrets by. */
    turretDamageFactor: 1.5,
    /** How long a blackout lasts. */
    blackout: 20,
    /** What a full bank does when it is destroyed. The reach is from its edge, in tiles. */
    explosion: { damage: 250, reach: 2.5 },
  },

  /** The shield of a shield carrier (REQ-UNT-017). Times are in seconds. */
  shields: {
    /** The damage that it stops until it goes dark. */
    strength: 400,
    /** How far it reaches, from the middle of the carrier to that of a unit, in tiles. */
    reach: 3,
    /** How long without a hit before it gets strength back. */
    rest: 5,
    strengthPerSecond: 20,
    /** How long it stays dark. */
    dark: 25,
    /** The share of a hit that it loses during an overcharge. */
    overchargedShare: 0.5,
  },

  /** Who has a group of workers, and when it changes sides (REQ-UNT-018). Distances are in tiles. */
  workers: {
    /** An armed unit of the other side is beside them within this distance. */
    beside: 2,
    /** An armed unit of their own side keeps them within this distance. */
    near: 4,
    /** How long the other side has to have them to itself, in seconds. */
    timeToGoOver: 3,
    /** How long the player has to leave them alone until they go back, where they do, in seconds. */
    timeToGoBack: 5,
    /** This near the edge of a camp centre they go inside. More than one unit in the way takes. */
    door: 1.5,
  },

  /** An attack on a city with a head office (REQ-WAR-011). */
  headOffice: {
    /** A raid that would give the city more units than this at once doesn't set out (AC-WAR-011.12). */
    mostUnits: 40,
    /** The most time after the ruins are searched, in seconds, in place of `story.lastWords`: more is said. */
    lastWords: 80,
    /** A unit searches the ruins within this distance from their edge, in tiles (AC-WAR-011.7). */
    searchWithin: 2,
  },

  /** How red's broadcast tower helps red's units (AC-BLD-007.2). */
  broadcastTower: {
    /** How far from the edge of the tower, in tiles. */
    range: 8,
    /** What it multiplies their damage by. */
    damageFactor: 1.15,
  },

  /** How Shinsei's living units heal and earn mutations (REQ-UNT-013). */
  living: {
    /** How long without a fight before a unit heals, or has survived it, in seconds. */
    rest: 5,
    healthPerSecond: 1,
    /** The same for an augmented trooper (AC-UNT-014.2). */
    trooperHealthPerSecond: 3,
    /** The share of full health to lose since the last mutation to earn one. */
    lossPerMutation: 0.5,
    mostMutations: 2,
  },

  /** What green's gene clinic does for living units near it (REQ-BLD-009). */
  geneClinic: {
    /** How far from the edge of the clinic, in tiles. */
    reach: 6,
    /** Added to what a unit gets back, also in a fight. */
    healthPerSecond: 5,
  },

  /** What each mutation multiplies: health, damage, speed and healing. */
  mutations: {
    thickSkin: 1.4,
    strongMuscles: 1.4,
    quickLegs: 1.3,
    fastHealing: 2,
  } satisfies Record<Mutation, number>,

  construction: {
    /** How far from the edge of a camp centre a building can be constructed. */
    range: 8,
    /** The most tiles of the map a building may cut off from the rest (AC-BLD-002.10). */
    maxPocket: 16,
    /** The most walls in one line (AC-BLD-006.2). */
    maxWallLine: 10,
  },

  production: {
    /** The most units in the queue of one building (AC-BLD-003.2). */
    queueLimit: 5,
  },

  alerts: {
    /** The least time between two "under attack" alerts for the same unit. */
    underAttackInterval: 10,
  },

  /**
   * Damage per second is an average, and `damagePerShot` is exact. `damageMultiplier` is the share of that
   * damage that lands on each kind of target; 0 means none.
   */
  weapons: {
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
  } satisfies Record<WeaponType, WeaponValues>,

  /** How a mech turns into a turret (REQ-UNT-011). */
  mech: {
    /** How long it takes, in seconds. */
    deployTime: 4,
    /** How far a deployed one sees, in tiles: like a gun turret, further than its gun reaches. */
    deployedVision: 8,
  },

  /** What a repair bot does (REQ-UNT-008). */
  repair: {
    /** Health it restores per second, to one target. Bots add up. */
    perSecond: 10,
    /** How far from the edge of its target it stands, in tiles. */
    reach: 1,
    /** How far from its place it looks for work of its own, to the edge of the target, in tiles. */
    searchRange: 4,
  },

  /** How a repair bot takes over an enemy building (REQ-UNT-010). It stands as near as for a repair. */
  hijack: {
    /** How long it takes, in seconds. */
    time: 6,
  },

  flares: {
    /** Seconds of mission time before the first flare. */
    first: 300,
    /** The gap between flares is a random time in this range. */
    intervalMin: 180,
    intervalMax: 240,
    /** How long before a flare the player is told, and how long with a working radar (REQ-RAD-004). */
    warning: 20,
    radarWarning: 40,
    length: 30,
    /** The share of fuel production that is kept during a flare. */
    fuelFraction: 0.5,
    /** Health a light unit in the open loses per second of a flare, where flares hurt units. */
    damagePerSecond: 2,
    /** Seconds the light takes to change at the start and at the end of a flare. */
    fade: 2,
  },

  /**
   * A great flare, which stops all fuel production (REQ-ECO-007). What isn't here is as for the
   * other flares.
   */
  greatFlares: {
    /** How long before one the player is told, with a radar or without (AC-ECO-007.2). */
    warning: 60,
    radarWarning: 60,
    length: 75,
    /** The share of fuel production that is kept (AC-ECO-007.1). */
    fuelFraction: 0,
    /** Health a light unit in the open loses per second, lower because it is longer (AC-ECO-007.4). */
    damagePerSecond: 1,
    /** Seconds its light takes to change, more slowly because it is stronger (AC-ECO-007.5). */
    fade: 6,
  },

  story: {
    /** The most time after the last goal for the last radio messages, before the mission ends. */
    lastWords: 30,
    /** While the player watches all of an edge, units from there wait this long, and then come in sight. */
    arrivalPatience: 15,
    /** How long a radio message takes to read, in seconds of real time (AC-STO-002.4). */
    readingTime: { base: 3, perCharacter: 0.06 },
    /** The most characters of a radio message (AC-STO-002.1). */
    maxRadioLength: 90,
    /** The most characters of a goal (AC-STO-003.1). */
    maxGoalLength: 40,
    /** How long a goal that is done stays in the list, in seconds of real time (AC-STO-003.4). */
    goalDoneShown: 4,
  },

  /**
   * The statement of account at the end of a story mission (REQ-STO-004), in credits, which are
   * only story (AC-STO-004.5). The words of the charges are in
   * `src/i18n/en/story.json`.
   */
  statements: {
    /** What the player owes when the campaign starts. */
    openingBalance: 96_400,
    /** The new balance is rounded up to a multiple of this. */
    roundUpTo: 5,
    /** For each minute begun. */
    airPerMinute: 70,
    shadePerFlare: 150,
    terminationPerUnit: 650,
    /** On top of the charges of whichever is mission 6 (AC-WAR-005.4). */
    firstOfWar: {
      // A credit among the charges, which the restructuring takes back.
      charges: { victoryBonus: -20_000, restructuring: 20_000 },
    },
    missions: {
      arrivalFee: {
        /** The share of the old balance that is added to it. */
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
    /** Those of a mission whose harder version has others: it is only ever mission 6, or has a charge of its own. */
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
  },

  /** Mission 1 of the tutorial (REQ-TUT-002). Distances are in tiles, times in seconds. */
  arrivalFee: {
    /** A unit this near a goal's place has reached it. So has one that is this near the rover. */
    reached: 3,
    /** A unit this near the first rock overhang has the first flare announced. */
    firstFlareNear: 8,
    /** When Dietz speaks for the first time. */
    scoutAdvice: 12,
    /**
     * The second flare is announced no sooner than this after the rover was seen, which is the
     * time to read what is said about it (D-34.13).
     */
    roverTalk: 15,
    /** The same after the beacon was reached, which is also spoken about first. */
    beaconTalk: 29,
  },

  /** Mission 2 of the tutorial (REQ-TUT-003). Distances are in tiles, times in seconds. */
  firstInstalment: {
    /** A unit this near the middle of the rig has found the deposit. */
    depositNear: 5,
    /** A unit this near the place on the ridge has reached it. */
    ridgeNear: 3,
    /** The share of its health that the rig starts with. */
    rigHealth: 0.3,
    /** A new repair bot arrives this long after the last one was lost, until the rig is repaired. */
    botReplacement: 20,
    /** The pack on the way to the rig, and how near its place a unit has to come. */
    firstPack: { near: 10, size: 4 },
    /** How long the rig needs for a reading. */
    reading: 240,
    /** The packs that go for the rig, at times from when it was repaired. */
    packs: [
      { time: 20, size: 4 },
      { time: 90, size: 5 },
      { time: 170, size: 6 },
    ],
    /** The flare is announced this long after the rig was repaired. */
    flare: 120,
    /** The patrol comes this long after the help, which has a longer way to the rig. */
    patrolDelay: 30,
    patrol: ['mainTank', 'rifleInfantry', 'rifleInfantry'] satisfies UnitType[],
    /** Who comes to the player's help against the patrol. */
    help: ['rocketInfantry', 'rocketInfantry'] satisfies UnitType[],
  },

  /** Mission 3 of the tutorial (REQ-TUT-004). Times are in seconds. */
  foundation: {
    /** Each time the player has unloaded this much substrate, a pack comes (AC-WLD-005.1). */
    substratePerPack: 400,
    /** The size of each pack in turn. All after the last are as big as that. */
    packSizes: [4, 5, 6],
    /** The most nippers on the map at once (AC-WLD-005.2). */
    maxNippers: 12,
    /** How long the player is without a harvester before a new one arrives (AC-TUT-004.4). */
    newHarvester: 60,
    /**
     * How long the player can't go on for want of substrate before they are given some. Long enough
     * that it brings in about as much as a harvester does (D-34.24).
     */
    substrateAdvance: 60,
    /** The flare is announced no later than this after the camp centre is finished (AC-TUT-004.5). */
    flareAtLatest: 480,
    /** From the end of the flare to the first wave of the raid. */
    raidAfterFlare: 30,
    /** The waves of the raid, at times from the first. */
    waves: [
      { time: 0, units: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 0, scoutVehicle: 1 } },
      { time: 100, units: { rifleInfantry: 2, rocketInfantry: 2, mainTank: 1 } },
    ] satisfies [Wave, Wave] as [Wave, Wave],
  },

  /** The hot edge, a mission 4 or 5 (REQ-ENC-002). Distances are in tiles, times in seconds. */
  hotEdge: {
    /** Without a radar, the first flare on the way is announced this long after the second mobile camp was sent. */
    firstFlare: 40,
    /** From one flare to the next while that camp is on its way. */
    flareInterval: 90,
    /** A mobile camp this near the east site has reached it. */
    siteNear: 5,
    /** A camp centre whose middle is this near the east site is the second camp, and any other the first. */
    siteRange: 12,
    /** From when the second camp stands to the raid. */
    raidDelay: 120,
    /** What the raid sends to each of the two camps. */
    wave: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 } satisfies RaidForce as RaidForce,
    harderWave: {
      rifleInfantry: 3,
      rocketInfantry: 2,
      mainTank: 2,
    } satisfies RaidForce as RaidForce,
    /** How far the guards of the outpost notice an enemy and chase it, from its middle. */
    outpost: { alertRange: 9, chaseLimit: 13 },
    /** The same for those of a shelter that is held in the harder version. */
    heldShelter: { alertRange: 7, chaseLimit: 10 },
  },

  /** The dark edge, a mission 4 or 5 (REQ-ENC-003). Distances are in tiles, times in seconds. */
  darkEdge: {
    /** How many water pumps goal 3 asks for. */
    pumps: 3,
    /** The pack at the ice comes when a unit of the player is this near its middle, or wakes a slab. */
    icePack: { near: 9, size: 5 },
    /** From the first pump to the first pack that goes for the pumps, and from one to the next. */
    packInterval: 100,
    /** The size of each of those packs in turn. All after the last are as big as that. */
    packSizes: [4, 5, 6],
    /** For how long after the third pump they still come. */
    packsAfterThird: 120,
    /** Without a radar, the first flare is announced this long after a camp centre stands, and then one at every interval. */
    firstFlare: 180,
    flareInterval: 240,
    /** In the harder version, from when a camp centre stands to the first raid, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    /** What each raid sends. */
    raid: {
      rifleInfantry: 2,
      rocketInfantry: 1,
      mainTank: 0,
      scoutVehicle: 1,
    } satisfies RaidForce as RaidForce,
    /** How far the guards of the outpost notice an enemy and chase it, from its middle. */
    outpost: { alertRange: 10, chaseLimit: 14 },
    /** The same for those on the ice in the harder version. */
    heldIce: { alertRange: 8, chaseLimit: 11 },
  },

  /** Collateral, mission 5 (REQ-ENC-004). Distances are in tiles, times in seconds. */
  collateral: {
    /** From when the camp centre stands to the first raid at the camp, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    /** What each raid at the camp sends. */
    raid: {
      rifleInfantry: 2,
      rocketInfantry: 1,
      mainTank: 0,
      scoutVehicle: 1,
    } satisfies RaidForce as RaidForce,
    /** Without a radar, the first flare is announced this long after the camp centre stands, and then one at every interval. */
    firstFlare: 300,
    flareInterval: 240,
    /** How long the tower has to be held. */
    hold: 240,
    /** When each wave sets out for the tower, from when it was hijacked. */
    waveTimes: [30, 100, 170],
    /** What each of those sends. */
    wave: { rifleInfantry: 2, rocketInfantry: 2, mainTank: 1 } satisfies RaidForce as RaidForce,
    /** The same two in the harder version (AC-WAR-004.3). */
    harderRaid: {
      rifleInfantry: 2,
      rocketInfantry: 1,
      mainTank: 1,
      scoutVehicle: 1,
    } satisfies RaidForce as RaidForce,
    harderWave: {
      rifleInfantry: 3,
      rocketInfantry: 2,
      mainTank: 2,
    } satisfies RaidForce as RaidForce,
    /** How far its patrols notice an enemy and chase it, from where they are on their way. */
    patrol: { alertRange: 6, chaseLimit: 9 },
    /** How far the guards of the tower notice an enemy and chase it, from the middle of the ridge. */
    guards: { alertRange: 10, chaseLimit: 14 },
  },

  /** Hostile takeover, a mission 6 (REQ-WAR-002). Distances are in tiles, times in seconds. */
  hostileTakeover: {
    start: { substrate: 1200, water: 250 },
    /** From when the camp centre stands to the first raid at the camp, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    raid: {
      ...NO_FORCE,
      augmentedTrooper: 2,
      rocketInfantry: 1,
      tamedBeast: 2,
    } satisfies RaidForce as RaidForce,
    /** The first raid whose living units set out with a mutation, counting from 1 (AC-WAR-002.8, AC-WAR-009.2). */
    mutatedFrom: 3,
    harderMutatedFrom: 1,
    /** How long after each hijacking Shinsei set out for that pump, and with whom (AC-WAR-002.6). */
    takeBackDelay: 40,
    takeBack: { ...NO_FORCE, augmentedTrooper: 1, tamedBeast: 2 } satisfies RaidForce as RaidForce,
    /** When each wave of the counter-attack sets out, from when the three pumps were taken. */
    waveTimes: [60, 130],
    /** What each of those sends. */
    wave: {
      ...NO_FORCE,
      augmentedTrooper: 3,
      rocketInfantry: 2,
      tamedBeast: 3,
      mainTank: 1,
    } satisfies RaidForce as RaidForce,
    /** The same three in the harder version (AC-WAR-009.3). */
    harderRaid: {
      ...NO_FORCE,
      augmentedTrooper: 3,
      rocketInfantry: 1,
      tamedBeast: 2,
    } satisfies RaidForce as RaidForce,
    harderTakeBack: {
      ...NO_FORCE,
      augmentedTrooper: 2,
      tamedBeast: 3,
    } satisfies RaidForce as RaidForce,
    harderWave: {
      ...NO_FORCE,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 4,
      mainTank: 2,
    } satisfies RaidForce as RaidForce,
    /** Without a radar, the first flare is announced this long after the camp centre stands, and then one at every interval. */
    firstFlare: 240,
    flareInterval: 210,
    /** How far the guards of a pump notice an enemy and chase it, from the pump. */
    pumpGuards: { alertRange: 7, chaseLimit: 11 },
    /** The same for those of the camp. */
    campGuards: { alertRange: 10, chaseLimit: 14 },
  },

  /** What every chimera has that comes in a mission (values.md). */
  chimeraMutations: ['thickSkin', 'fastHealing'] satisfies Mutation[] as Mutation[],

  /** Run on the bank, a mission 6 (REQ-WAR-003). Times are in seconds. */
  runOnTheBank: {
    start: { substrate: 1200, water: 250 },
    /** How long the player has to prepare, unless they start the attack themselves. */
    prepare: 240,
    /** The waves, at times from the start of the attack. */
    waves: [
      { time: 0, units: { ...NO_FORCE, tamedBeast: 4 } },
      { time: 90, units: { ...NO_FORCE, augmentedTrooper: 2, tamedBeast: 4 } },
      {
        time: 190,
        units: {
          ...NO_FORCE,
          augmentedTrooper: 1,
          rocketInfantry: 1,
          tamedBeast: 5,
          mainTank: 1,
        },
      },
      {
        time: 290,
        units: { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 2, tamedBeast: 6 },
      },
      {
        time: 420,
        units: {
          ...NO_FORCE,
          augmentedTrooper: 3,
          rocketInfantry: 1,
          tamedBeast: 6,
          mainTank: 2,
          chimera: 1,
        },
      },
    ] satisfies Wave[] as Wave[],
    /** The same two in the harder version (AC-WAR-010.1). */
    harderPrepare: 180,
    harderWaves: [
      { time: 0, units: { ...NO_FORCE, tamedBeast: 5 } },
      { time: 80, units: { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 5 } },
      {
        time: 170,
        units: { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 2, tamedBeast: 6, mainTank: 1 },
      },
      {
        time: 260,
        units: {
          ...NO_FORCE,
          augmentedTrooper: 3,
          rocketInfantry: 1,
          tamedBeast: 6,
          mainTank: 2,
          chimera: 1,
        },
      },
      {
        time: 350,
        units: { ...NO_FORCE, augmentedTrooper: 4, rocketInfantry: 2, tamedBeast: 8, mainTank: 2 },
      },
      {
        time: 470,
        units: {
          ...NO_FORCE,
          augmentedTrooper: 4,
          rocketInfantry: 2,
          tamedBeast: 8,
          mainTank: 3,
          chimera: 1,
        },
      },
    ] satisfies Wave[] as Wave[],
    /** Without a radar, the first flare is announced this long after the start, and then one at every interval. */
    firstFlare: 330,
    flareInterval: 240,
  },

  /** Asset recovery, a mission 7 or 8 (REQ-WAR-006). Distances are in tiles, times in seconds. */
  assetRecovery: {
    start: { substrate: 1200, water: 250 },
    /** From when the camp centre stands to the first raid at the camp, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    raid: {
      ...NO_FORCE,
      augmentedTrooper: 2,
      rocketInfantry: 1,
      tamedBeast: 2,
    } satisfies RaidForce as RaidForce,
    /** A settlement that isn't found gets a mark this long after the camp centre stands. */
    markDelay: 300,
    /** How long after a group first joins the player Shinsei set out for it, and with whom. */
    forGroupDelay: 30,
    forGroup: { ...NO_FORCE, augmentedTrooper: 1, tamedBeast: 2 } satisfies RaidForce as RaidForce,
    /** How long after the last group is safe the last attack sets out, and with whom. */
    lastAttackDelay: 30,
    lastAttack: {
      ...NO_FORCE,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 4,
      mainTank: 2,
    } satisfies RaidForce as RaidForce,
    /** The same three in the harder version (AC-WAR-006.9). */
    harderRaid: {
      ...NO_FORCE,
      augmentedTrooper: 3,
      rocketInfantry: 1,
      tamedBeast: 2,
      mainTank: 1,
    } satisfies RaidForce as RaidForce,
    harderForGroup: {
      ...NO_FORCE,
      augmentedTrooper: 2,
      tamedBeast: 3,
    } satisfies RaidForce as RaidForce,
    harderLastAttack: {
      ...NO_FORCE,
      augmentedTrooper: 5,
      rocketInfantry: 3,
      tamedBeast: 5,
      mainTank: 3,
      chimera: 1,
    } satisfies RaidForce as RaidForce,
    /** Without a radar, the first flare is announced this long after the camp centre stands, and then one at every interval. */
    firstFlare: 240,
    flareInterval: 210,
    /** How far the guards of a settlement notice an enemy and chase it, from its middle. */
    settlementGuards: { alertRange: 7, chaseLimit: 11 },
    /** The same for those of the camp. */
    campGuards: { alertRange: 10, chaseLimit: 14 },
  },

  /** The big strike, a mission 8 (REQ-WAR-007). Times are in seconds. How fast it goes is in `fuelDeposit`. */
  bigStrike: {
    start: { substrate: 1500, water: 300 },
    /** What Shinsei send each time so many percent of the deposit are drained. */
    attacks: [
      { percent: 10, units: { ...NO_FORCE, augmentedTrooper: 2, tamedBeast: 3 } },
      {
        percent: 30,
        units: { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 3, mainTank: 1 },
      },
      {
        percent: 50,
        units: { ...NO_FORCE, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 4, mainTank: 1 },
      },
      {
        percent: 70,
        units: { ...NO_FORCE, augmentedTrooper: 3, rocketInfantry: 2, tamedBeast: 4, mainTank: 2 },
      },
    ] satisfies { percent: number; units: RaidForce }[] as { percent: number; units: RaidForce }[],
    /** How long after the deposit is empty the last attack sets out, and with whom. */
    lastAttackDelay: 30,
    lastAttack: {
      ...NO_FORCE,
      augmentedTrooper: 4,
      rocketInfantry: 2,
      tamedBeast: 5,
      mainTank: 2,
      chimera: 1,
    } satisfies RaidForce as RaidForce,
    /** The nippers of each pack that comes for the fuel rigs, each time so many percent are drained. */
    packs: [
      { percent: 20, sizes: [5] },
      { percent: 40, sizes: [6] },
      { percent: 60, sizes: [5, 5] },
      { percent: 80, sizes: [6, 6] },
    ] satisfies { percent: number; sizes: number[] }[] as { percent: number; sizes: number[] }[],
    /** The pack at the deposit rests until a unit of the player's is this near to one of them, in tiles. */
    restingPack: { size: 5, wakesWithin: 6 },
    /** Without a radar, the first flare is announced this long after the camp centre stands, and then one at every interval. */
    firstFlare: 240,
    flareInterval: 200,
  },

  /** What both attacks on Shinsei's city share (REQ-WAR-011). */
  shinseiCity: {
    /** How the guards of a part of the city notice and chase, in tiles from its middle. */
    guards: { alertRange: 9, chaseLimit: 13 },
  },

  /**
   * Through the gardens, mission 9 of 0.8.0 (REQ-WAR-013). Times are in seconds, and distances in tiles. The gardens
   * and their fall back are in `story/gardens.ts`.
   */
  throughTheGardens: {
    start: { substrate: 1500, water: 300 },
    /** From when the first camp centre stands to the first raid out of the city, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    /** By how many gardens the player has taken. The last also for more. */
    raids: [
      { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2, mainTank: 1 },
      { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 3, mainTank: 2 },
      { ...NO_FORCE, augmentedTrooper: 3, rocketInfantry: 2, tamedBeast: 3, mainTank: 2 },
    ] satisfies RaidForce[] as [RaidForce, RaidForce, RaidForce],
    /** Without a radar, the first flare is announced this long after the first camp centre stands, and then one at every interval. */
    firstFlare: 240,
    flareInterval: 210,
    /** How the guards of a garden notice and chase. */
    guards: { alertRange: 8, chaseLimit: 12 },
    /** A camp centre takes a garden if its middle is this near the garden's middle (AC-WAR-013.4). */
    takenWithin: 8,
    /** The packs that come for a garden: from when it is taken, and their sizes, for each garden taken in turn. */
    packs: { delay: 40, sizes: [[5], [6], [5, 5]] },
  },

  /** Shock treatment, a mission of 0.8.0 (REQ-WAR-012). Times are in seconds, all from when the camp centre stands. */
  shockTreatment: {
    start: { substrate: 2000, water: 350 },
    /** When the first great flare starts, and how long it is from the start of one to the next. */
    firstFlare: 510,
    flareInterval: 270,
    /** The raid before the first great flare, and the one that sets out when each is announced (AC-WAR-012.5). */
    earlyRaid: { time: 200, units: { ...NO_FORCE, augmentedTrooper: 2, tamedBeast: 2 } },
    flareRaid: {
      ...NO_FORCE,
      augmentedTrooper: 3,
      rocketInfantry: 1,
      tamedBeast: 4,
    } satisfies RaidForce as RaidForce,
    /** The beasts of that raid are faster, so they set out this much later and get there with the others. */
    beastsAfter: 25,
    /** How many of the six places for fuel plants in the city have one. Its radar stops with the first that is lost. */
    fuelPlants: 4,
    /** A unit this near the middle of the shade by a way in has reached it, in tiles. */
    inShade: 4,
  },

  /** Short supply, a mission of 0.7.0 (REQ-WAR-008). Times are in seconds. */
  shortSupply: {
    /** How long after a harvester of Shinsei's is lost a new one comes out of the vehicle factory (AC-WAR-008.4). */
    newHarvester: 90,
    start: { substrate: 1200, water: 250 },
    /** From when the camp centre stands to the first raid at the camp, and from one to the next. */
    firstRaid: 240,
    raidInterval: 180,
    /** The raids by how many refineries Shinsei have when one sets out, from one to all three (AC-WAR-008.7). */
    raids: [
      { ...NO_FORCE, augmentedTrooper: 2, tamedBeast: 1 },
      { ...NO_FORCE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2 },
      { ...NO_FORCE, augmentedTrooper: 3, rocketInfantry: 1, tamedBeast: 3, mainTank: 1 },
    ] satisfies RaidForce[] as [RaidForce, RaidForce, RaidForce],
    /** Without a radar, the first flare is announced this long after the camp centre stands, and then one at every interval. */
    firstFlare: 240,
    flareInterval: 210,
    /** How far the guards of a refinery notice an enemy and chase it, from the refinery. */
    refineryGuards: { alertRange: 7, chaseLimit: 11 },
    /** The same for a patrol, from where it is on its way. */
    patrol: { alertRange: 6, chaseLimit: 9 },
    /** The same for the guards of the camp, from its middle. */
    campGuards: { alertRange: 10, chaseLimit: 14 },
  },

  /** What missions 4 to 8 share (REQ-ENC-001, REQ-WAR-001, REQ-WAR-005). */
  encirclement: {
    /** How long the player can't go on for want of substrate or water before they are given some. */
    advance: 60,
  },

  guards: {
    /** The practice battle's guards attack an enemy unit that red sees this near the middle of red's camp centre. */
    alertRange: 10,
    /** They give up a chase of a unit that gets this far from it. Beyond the alert range. */
    chaseLimit: 15,
  },

  /**
   * How near the middles of two groups of guards have to be, in tiles, for one to come to help the other
   * while a radar calls them (AC-RAD-005.1). The range itself counts.
   */
  guardCalls: { range: 30 },

  /** Guards that walk a way (AC-WAR-004.2). The same three as for packs below. */
  patrols: { spread: 2.5, reached: 1.5, patience: 10 },

  packs: {
    /** How many nippers come together (AC-WLD-002.1). */
    size: { min: 4, max: 6 },
    /** A nipper more than this many tiles ahead of another waits for it, until the pack attacks. */
    spread: 2.5,
    /**
     * A pack that has a nipper within this many tiles of a place on its way goes on to the next.
     * More would let packs cut corners, which in the trial of the way round the ice (AC-ENC-003.8)
     * brought them near a turret.
     */
    reached: 1.5,
    /** The longest the first wait, in seconds, because one that is stuck never comes. */
    patience: 10,
    /** How many seconds a pack is after somebody who attacked it, since they last hit it. */
    grudge: 5,
  },

  slabs: {
    /** A slab is provoked by a unit that comes this near, in tiles (AC-WLD-003.1). */
    provokeRange: 2,
    /** It gives up when it is farther than this from its place, in tiles (AC-WLD-003.4). */
    leash: 8,
    /**
     * After that, nobody provokes it until it is this much nearer to its place than the limit,
     * in tiles. Otherwise it would turn round at the limit for ever while somebody stands there.
     */
    retreat: 2,
    /** It gives up when nobody has been in its sight for this many seconds (AC-WLD-003.4). */
    patience: 5,
    /**
     * Somebody who hits it again within this many seconds goes on with the same attack, and
     * doesn't provoke it anew. More than any weapon takes to fire again, an arc bot's included.
     */
    memory: 7,
  },

  raids: {
    /** Raids 1 to 4, at times in seconds from when the player first has a target for them. */
    scheduled: [
      { time: 240, units: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 0 } },
      { time: 390, units: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 0 } },
      { time: 540, units: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 } },
      { time: 690, units: { rifleInfantry: 3, rocketInfantry: 2, mainTank: 1 } },
    ] satisfies { time: number; units: RaidForce }[],
    /** Raid 5 and later: each comes this many seconds after the previous one. */
    repeating: {
      interval: 150,
      units: { rifleInfantry: 3, rocketInfantry: 2, mainTank: 2 } satisfies RaidForce,
    },
  },
};
