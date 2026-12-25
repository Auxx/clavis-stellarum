import type { Scenario } from './scenario';

/** What the player can make in missions 4 and 5 (AC-ENC-001.2). */
export const ENCIRCLEMENT_CAN_MAKE = {
  buildings: [
    'fuelPlant',
    'substrateRefinery',
    'waterPump',
    'barracks',
    'vehicleFactory',
    'gunTurret',
    'wall',
  ],
  units: [
    'rifleInfantry',
    'rocketInfantry',
    'mainTank',
    'harvester',
    'mobileCamp',
    'scoutVehicle',
    'repairBot',
    'arcBot',
  ],
} as const satisfies Scenario['canMake'];
