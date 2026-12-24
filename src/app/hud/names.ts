import type { BuildingType, UnitType } from '../../game/values';

/** What units and buildings are called in the interface. */
export const NAMES: Record<UnitType | BuildingType, string> = {
  rifleInfantry: 'Rifle infantry',
  rocketInfantry: 'Rocket infantry',
  mainTank: 'Main tank',
  harvester: 'Harvester',
  mobileCamp: 'Mobile camp',
  scoutVehicle: 'Scout vehicle',
  repairBot: 'Repair bot',
  nipper: 'Nipper',
  slab: 'Slab',
  campCentre: 'Camp centre',
  fuelPlant: 'Fuel plant',
  substrateRefinery: 'Substrate refinery',
  waterPump: 'Water pump',
  barracks: 'Barracks',
  vehicleFactory: 'Vehicle factory',
  gunTurret: 'Gun turret',
  wall: 'Wall',
  surveyRig: 'Survey rig',
};
