import { BIG_STRIKE_MAP } from '../map/big-strike-map';
import { type UnitType, VALUES } from '../values';
import { canMakeInWar } from './encirclement';
import type { CanMake, Scenario, ScenarioUnit } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 33 };

const { start, attacks, lastAttack } = VALUES.bigStrike;

const unit =
  (faction: 'blue' | 'wildlife') =>
  ([type, x, y]: readonly [UnitType, number, number]): ScenarioUnit => ({
    type,
    faction,
    dx: x - START.x,
    dy: y - START.y,
    ...(faction === 'wildlife' && { angle: Math.PI }),
  });

/** Everything of mission 8, and the fuel rig, which no other mission has (REQ-BLD-010). */
function canMakeHere(missionNumber: number | null): CanMake {
  const { buildings, units } = canMakeInWar(missionNumber);
  return { buildings: [...buildings, 'fuelRig'], units };
}

/**
 * The big strike, a mission 8 of the Hartmann-Valois campaign (REQ-WAR-007). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const BIG_STRIKE: Scenario = {
  name: 'bigStrike',
  map: BIG_STRIKE_MAP,
  story: 'bigStrike',
  resources: start,
  units: [
    ...(
      [
        ['mobileCamp', 9, 33],
        ['mainTank', 12, 32],
        ['mainTank', 12, 35],
        ['rifleInfantry', 10, 35],
        ['rifleInfantry', 9, 31],
        ['rocketInfantry', 8, 35],
        ['repairBot', 7, 33],
      ] as const
    ).map(unit('blue')),
    // At the deposit. The script makes a pack of the nippers (AC-WAR-007.3).
    ...(
      [
        ['slab', 46, 30],
        ['slab', 49, 33],
        ['nipper', 51, 34],
        ['nipper', 52, 34],
        ['nipper', 51, 35],
        ['nipper', 52, 35],
        ['nipper', 53, 35],
      ] as const
    ).map(unit('wildlife')),
  ],
  flares: 'announced',
  flaresHurtUnits: true,
  harvestingDrawsPacks: true,
  canMake: canMakeHere,
  sends: {
    drained: { attacks: attacks.map(({ units }) => units), drawsPacks: true },
    waves: [lastAttack],
  },
};
