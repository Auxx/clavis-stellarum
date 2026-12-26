import { type Building, middleOf } from '../buildings/building';
import { areaOf } from '../buildings/placement';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { weaponOf } from '../combat/weapons';
import { announceFlare } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { sendRaidFromOutpost } from '../enemy/raids';
import { CAMP_MARKS, ICE, NORTH_NEST, OUTPOST, SOUTH_NEST } from '../map/dark-edge-map';
import { distance } from '../map/map-checks';
import { type MapData, tileAt, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { type BuildingType, VALUES } from '../values';
import { canSee } from '../vision';
import { sendPack } from '../wildlife/packs';
import { advances, type Needs } from './advance';
import { mobileCamps, noCampLeft } from './camps';
import { garrisonAttacked, garrisonOf, garrisonSeen } from './garrison';
import type { MissionScript } from './script';
import {
  after,
  all,
  any,
  buildingFinished,
  type Condition,
  every,
  happened,
  not,
  slabProvoked,
  unitNear,
  unitSeen,
} from './triggers';

const {
  pumps,
  icePack,
  packInterval,
  packSizes,
  packsAfterThird,
  firstFlare,
  flareInterval,
  firstRaid,
  raidInterval,
  raid,
} = VALUES.darkEdge;

/** The guard groups of El Mandato, by the names that the scenario gives them. */
export const OUTPOST_GUARDS = 'outpost';
export const ICE_GUARDS = 'ice';

/** What the script calls the pack at the ice, and those that go for the pumps. */
const ICE_PACK = 'ice';
const PUMP_PACK = 'pumps';

/** Whether the area of a camp centre holds a place for a water pump. All ice belongs to the deposit. */
export function reachesIce(map: MapData, centre: Pick<Building, 'type' | 'x' | 'y'>): boolean {
  const area = areaOf(centre);
  const { width, height } = VALUES.buildings.waterPump.size;
  const isIce = (x: number, y: number) => tileAt(map, x, y) === TileKind.Ice;
  for (let top = area.y; top + height <= area.y + area.height; top++) {
    for (let left = area.x; left + width <= area.x + area.width; left++) {
      let fits = true;
      for (let y = top; fits && y < top + height; y++) {
        for (let x = left; fits && x < left + width; x++) fits = isIce(x, y);
      }
      if (fits) return true;
    }
  }
  return false;
}

const centres = (state: MissionState) => buildingsOf(state, 'blue', 'campCentre');
const centresAtIce = (state: MissionState) =>
  centres(state).filter((centre) => reachesIce(state.map, centre));
const campAtIce: Condition = (state) => centresAtIce(state).some(({ finished }) => finished);

/** A camp centre stands, but none from which the ice can be reached. */
const campTooFar: Condition = (state) =>
  buildingFinished('campCentre')(state) && centresAtIce(state).length === 0;

/** Where a camp can still go, once the nearest mark is given as the goal's place. */
const [firstMark, ...otherMarks] = CAMP_MARKS;

const pumpsFinished = (state: MissionState) =>
  buildingsOf(state, 'blue', 'waterPump').filter(({ finished }) => finished).length;
const hasPumps: Condition = (state) => pumpsFinished(state) >= pumps;

/** Nippers of the packs with a name. */
const nippersOf = ({ packs }: MissionState, name: string): number[] =>
  packs.filter((pack) => pack.name === name).flatMap(({ unitIds }) => unitIds);

/**
 * Nobody is left at the ice: the slabs and the pack, or in the harder version what El Mandato have
 * there. What was hijacked isn't theirs any more.
 */
const iceClear: Condition = (state) => {
  if (state.harder) return garrisonOf(state, [ICE_GUARDS]).length === 0;
  return (
    happened('icePackSent')(state) &&
    nippersOf(state, ICE_PACK).length === 0 &&
    !state.units.some(({ type }) => type === 'slab')
  );
};

/** What is left of the outpost, apart from its walls and its guards. */
const outpostBuildings = (state: MissionState) =>
  buildingsOfOutpost(state, OUTPOST_GUARDS).filter(({ type }) => type !== 'wall');

/** A building of a faction was destroyed in this tick. */
const buildingLost =
  (faction: 'blue' | 'red', type: BuildingType): Condition =>
  (state) =>
    state.events.some(
      (event) =>
        event.type === 'destroyed' &&
        event.kind === 'building' &&
        event.faction === faction &&
        event.buildingType === type,
    );

/** How many intervals have passed since something happened, for what comes again and again. */
const turnOf = (state: MissionState, name: string, first: number, interval: number): number => {
  const since = state.tick - (state.story?.happened[name] ?? state.tick) - secondsToTicks(first);
  return Math.floor(since / secondsToTicks(interval));
};

/** Sends a pack for the pump nearest to its nest. The nests take turns. */
function sendPumpPack(state: MissionState): void {
  const turn = turnOf(state, 'firstPumpFinished', packInterval, packInterval);
  const nest = turn % 2 === 0 ? SOUTH_NEST : NORTH_NEST;
  const away = (pump: Building) => distance(middleOf(pump), nest);
  const [target] = buildingsOf(state, 'blue', 'waterPump').sort((a, b) => away(a) - away(b));
  if (!target) return;
  const size = packSizes[Math.min(turn, packSizes.length - 1)] as number;
  sendPack(state, nest, size, target.id, null, { hunts: 'blue', name: PUMP_PACK });
}

/** Sends a raid out of the outpost, for the building nearest to the camp centre. */
function sendRaid(state: MissionState): void {
  const [camp] = centres(state);
  sendRaidFromOutpost(state, {
    number: turnOf(state, 'firstCampStands', firstRaid, raidInterval) + 1,
    units: raid,
    outpost: OUTPOST_GUARDS,
    at: camp ? middleOf(camp) : firstMark,
    targets: [{ building: 'any' }],
  });
}

/** What the goals ask for that the player has to make themselves. */
function needsOf(state: MissionState): Needs | null {
  // Nobody can construct anything without a camp centre, but a mobile camp is still there.
  if (!buildingFinished('campCentre')(state) || happened('outpostDestroyed')(state)) return null;
  const isPaid = (...units: string[]) =>
    buildingsOf(state, 'blue').some(({ production }) =>
      production?.queue.some((unit) => units.includes(unit)),
    );
  if (!happened('pumpsBuilt')(state) && centresAtIce(state).length === 0) {
    if (mobileCamps(state).length > 0) return null;
    return {
      buildings: ['fuelPlant', 'substrateRefinery', 'vehicleFactory'],
      unit: isPaid('mobileCamp') ? null : 'mobileCamp',
    };
  }
  if (happened('iceCleared')(state) && !happened('pumpsBuilt')(state)) {
    return {
      buildings: ['fuelPlant', 'substrateRefinery', ...Array<'waterPump'>(pumps).fill('waterPump')],
      unit: null,
    };
  }
  // Water never runs out, so with a pump and barracks there is always another squad.
  const canFight = state.units.some(
    ({ faction, type }) => faction === 'blue' && weaponOf(type) !== null,
  );
  if (canFight) return null;
  return {
    buildings: ['fuelPlant', 'substrateRefinery', 'waterPump', 'barracks'],
    unit: isPaid('rifleInfantry', 'rocketInfantry') ? null : 'rocketInfantry',
  };
}

/**
 * The dark edge, which is mission 4 or, harder, mission 5 (REQ-ENC-003). What is said is in
 * `DIALOGUE`. Both versions follow this script, as with The hot edge.
 */
export const DARK_EDGE_SCRIPT: MissionScript = {
  goals: [
    [
      {
        id: 'campDeployed',
        place: () => firstMark,
        otherPlaces: () => otherMarks,
        done: campAtIce,
      },
    ],
    [{ id: 'iceCleared', place: () => ICE, done: iceClear }],
    [
      {
        id: 'pumpsBuilt',
        // Where a camp centre has to be replaced first.
        place: (state) => (centresAtIce(state).length > 0 ? ICE : firstMark),
        otherPlaces: (state) => (centresAtIce(state).length > 0 ? [] : otherMarks),
        count: pumpsFinished,
        needed: pumps,
      },
    ],
    [
      {
        id: 'outpostDestroyed',
        place: () => OUTPOST,
        done: (state) => outpostBuildings(state).length === 0,
      },
    ],
  ],
  lost: noCampLeft,
  triggers: [
    { name: 'missionStarted', when: () => true },
    { name: 'firstCampStands', when: buildingFinished('campCentre') },
    { name: 'campTooFar', when: all(not(happened('campDeployed')), campTooFar) },
    ...advances(needsOf),

    { name: 'slabSeen', when: unitSeen(({ type }) => type === 'slab') },
    { name: 'slabProvoked', when: slabProvoked },
    // Whichever way the player comes, and also when they only shoot from afar.
    {
      name: 'icePackSent',
      when: all(({ harder }) => !harder, any(unitNear(ICE, icePack.near), slabProvoked)),
      then: (state) => {
        // Without `hunts` they would go for the outpost, whose guards are nearer to the nest.
        sendPack(state, SOUTH_NEST, icePack.size, null, null, { hunts: 'blue', name: ICE_PACK });
      },
    },
    {
      name: 'enemyPumpSeen',
      when: (state) =>
        buildingsOf(state, 'red', 'waterPump').some((pump) => canSee(state, 'blue', pump)),
    },
    {
      name: 'pumpHijacked',
      when: (state) =>
        state.events.some(
          (event) =>
            event.type === 'hijacked' &&
            event.faction === 'blue' &&
            event.buildingType === 'waterPump',
        ),
    },

    { name: 'firstPumpFinished', when: buildingFinished('waterPump') },
    // Anew when one of them is lost before the goal is done.
    {
      name: 'thirdPumpFinished',
      when: hasPumps,
      until: all(not(happened('pumpsBuilt')), not(hasPumps)),
    },
    {
      name: 'pumpPackSent',
      when: all(
        every(packInterval, packInterval, 'firstPumpFinished'),
        not(after(packsAfterThird, 'thirdPumpFinished')),
        not(happened('outpostDestroyed')),
      ),
      until: () => true,
      then: sendPumpPack,
    },
    {
      name: 'pumpPackSeen',
      when: (state) => {
        const hunters = nippersOf(state, PUMP_PACK);
        return hunters.length > 0 && unitSeen(({ id }) => hunters.includes(id))(state);
      },
    },
    {
      name: 'pumpLost',
      when: all(not(happened('pumpsBuilt')), buildingLost('blue', 'waterPump')),
    },

    {
      name: 'flareCalled',
      when: all(
        not(happened('outpostDestroyed')),
        every(flareInterval, firstFlare, 'firstCampStands'),
      ),
      until: () => true,
      then: announceFlare,
    },
    { name: 'firstFlareAnnounced', when: happened('flareCalled') },

    // Nobody sets out once their buildings are gone.
    {
      name: 'raidSent',
      when: all(
        ({ harder }) => harder,
        every(raidInterval, firstRaid, 'firstCampStands'),
        (state) =>
          buildingsOfOutpost(state, OUTPOST_GUARDS).some(
            ({ type }) => type === 'barracks' || type === 'vehicleFactory',
          ),
      ),
      until: () => true,
      then: sendRaid,
    },
    { name: 'firstRaidSetOut', when: happened('raidSent') },

    { name: 'outpostSeen', when: garrisonSeen([OUTPOST_GUARDS]) },
    { name: 'outpostAttacked', when: garrisonAttacked([OUTPOST_GUARDS]) },
    { name: 'outpostCentreDestroyed', when: buildingLost('red', 'campCentre') },

    // Nothing can lose the mission after the last goal.
    { name: 'missionLost', when: all(noCampLeft, not(happened('outpostDestroyed'))) },
  ],
};
