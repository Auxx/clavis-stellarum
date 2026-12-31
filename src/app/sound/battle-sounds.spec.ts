import { placeBuilding } from '../../game/buildings/building';
import { bringFlareForward } from '../../game/economy/flares';
import type { MissionEvent } from '../../game/events';
import type { Faction, Side } from '../../game/faction';
import { type MissionState, tick } from '../../game/mission';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import type { BuildingType, UnitType, WeaponType } from '../../game/values';
import { look } from '../../game/vision';
import type { Camera } from '../render/camera';
import { BattleSounds } from './battle-sounds';
import type { SoundName } from './sound-list';
import type { PlayOptions } from './sounds';

// Open ground, 64 by 64 tiles.
const ROW = '.'.repeat(63);
const OPEN = [`B${ROW}`, ...Array<string>(62).fill(`.${ROW}`), `${ROW}R`];

/** Shows x from 22 to 42 and y from 24 to 40, with a bar over the topmost tile, at the zoom of the start. */
const CAMERA: Camera = {
  centre: { x: 32, y: 32 },
  zoom: 40,
  viewport: { width: 800, height: 640, top: 40 },
};
/** The same, for a screen that starts at its zoom. */
const PHONE: Camera = { ...CAMERA, viewport: { width: 800, height: 599 } };
/** Half a tile to the right of it, so that its left edge is at 22.5, in the middle of a tile. */
const ASIDE: Camera = { ...CAMERA, centre: { x: 32.5, y: 32 } };

describe('BattleSounds', () => {
  let state: MissionState;
  let played: ({ name: SoundName } & PlayOptions)[];
  let sounds: BattleSounds;

  beforeEach(() => {
    state = missionOn(...OPEN);
    played = [];
    sounds = new BattleSounds(
      { play: (name, options) => played.push({ name, ...options }) },
      'blue',
    );
  });

  const names = () => played.map(({ name }) => name);

  /** What is heard of a tick with these events. */
  function hear(
    events: MissionEvent[],
    { camera = CAMERA, fogHidden = false }: { camera?: Camera; fogHidden?: boolean } = {},
  ): SoundName[] {
    played = [];
    state.tick++;
    state.events = events;
    sounds.record(state, camera, fogHidden);
    return names();
  }

  const shot = (
    weapon: WeaponType,
    { targetId = 999, faction = 'blue' as Side, from = [30, 32], to = [34, 32] } = {},
  ): MissionEvent => ({
    type: 'fired',
    weapon,
    faction,
    shooterId: 998,
    targetId,
    fromX: from[0] as number,
    fromY: from[1] as number,
    toX: to[0] as number,
    toY: to[1] as number,
  });
  const shieldHit = (targetId: number): MissionEvent => ({
    type: 'shieldHit',
    carrierId: 995,
    targetId,
    faction: 'blue',
    x: 34,
    y: 32,
  });
  const unitLost = (unitType: UnitType, faction: Side = 'red', x = 32, y = 32): MissionEvent => ({
    type: 'destroyed',
    kind: 'unit',
    id: 997,
    unitType,
    faction,
    x,
    y,
  });
  const buildingLost = (
    faction: Faction = 'red',
    x = 32.5,
    y = 32.5,
    buildingType: BuildingType = 'gunTurret',
  ): MissionEvent => ({
    type: 'destroyed',
    kind: 'building',
    id: 996,
    buildingType,
    faction,
    x,
    y,
  });

  describe('which sound (AC-SND-001.1, 001.3)', () => {
    it.each([
      'rifleInfantry',
      'scoutVehicle',
      'rocketInfantry',
      'mainTank',
      'gunTurret',
      'arcBot',
      'mech',
      'deployedMech',
      'artillery',
    ] as const)('plays the sound of a %s for each of its shots', (weapon) => {
      expect(hear([shot(weapon), shot(weapon)])).toEqual([weapon, weapon]);
    });

    it.each([
      'mainTank',
      'harvester',
      'mobileCamp',
      'scoutVehicle',
      'repairBot',
      'arcBot',
      'mech',
      'artillery',
      'shieldCarrier',
    ] as const)('plays a hit on a %s, and its end', (type) => {
      const { id } = createUnit(state, type, 'red', 34, 32);
      expect(hear([shot('mainTank', { targetId: id })])).toEqual(['mainTank', 'hit']);
      expect(hear([unitLost(type)])).toEqual(['unitLost']);
    });

    it('plays a shell where it lands, whatever it hits, and no hit when it is fired (AC-SND-001.6)', () => {
      const { id } = createUnit(state, 'mainTank', 'red', 34, 32);
      expect(hear([shot('artillery', { targetId: id })])).toEqual(['artillery']);
      const landed: MissionEvent = {
        type: 'shellLanded',
        weapon: 'artillery',
        faction: 'blue',
        shooterId: 998,
        hitIds: [id],
        x: 34,
        y: 32,
      };
      expect(hear([landed])).toEqual(['shell']);
      expect(hear([{ ...landed, hitIds: [] }])).toEqual(['shell']);
      expect(played[0]?.pan).toBeCloseTo(0.12);
      // Beyond the edge of the screen.
      expect(hear([{ ...landed, x: 43 }])).toEqual([]);
      // By the rules of the place, also for a shell of the player's own (AC-SND-003.1).
      state = coveredMissionOn(...OPEN);
      expect(hear([landed])).toEqual([]);
      expect(hear([landed], { fogHidden: true })).toEqual(['shell']);
    });

    it('plays a hit on a building, and its end', () => {
      const { id } = placeBuilding(state, 'barracks', 'red', 33, 31, { finished: true });
      expect(hear([shot('mainTank', { targetId: id })])).toEqual(['mainTank', 'hit']);
      expect(hear([buildingLost()])).toEqual(['buildingLost']);
    });

    it.each([
      ['rifleInfantry', 'red'],
      ['rocketInfantry', 'red'],
      ['augmentedTrooper', 'green'],
      ['workers', 'green'],
      ['tamedBeast', 'green'],
      ['chimera', 'green'],
      ['nipper', 'wildlife'],
      ['slab', 'wildlife'],
    ] as const)('plays nothing for a %s that is hit or lost', (type, side) => {
      const { id } = createUnit(state, type, side, 34, 32);
      expect(hear([shot('mainTank', { targetId: id })])).toEqual(['mainTank']);
      expect(hear([unitLost(type, side)])).toEqual([]);
    });

    it('plays only the end of a target that is gone in the same tick', () => {
      expect(hear([shot('mainTank', { targetId: 997 }), unitLost('mainTank')])).toEqual([
        'mainTank',
        'unitLost',
      ]);
    });

    it.each([
      ['nipper', 'wildlife'],
      ['slab', 'wildlife'],
      ['tamedBeast', 'green'],
      ['chimera', 'green'],
    ] as const)('plays the bite of a %s, which is no shot that hits', (weapon, faction) => {
      const { id } = createUnit(state, 'mainTank', 'blue', 34, 32);
      expect(hear([shot(weapon, { targetId: id, faction })])).toEqual([weapon]);
    });

    it('plays the rifle for an augmented trooper, whose bullets hit (AC-SND-001.6)', () => {
      const { id } = createUnit(state, 'mainTank', 'blue', 34, 32);
      const fired = shot('augmentedTrooper', { targetId: id, faction: 'green' });
      expect(hear([fired])).toEqual(['rifleInfantry', 'hit']);
    });

    it('plays a mech that deploys, whoever it belongs to, if the player sees it (AC-SND-001.6)', () => {
      const deploys = (faction: Faction): MissionEvent[] => [
        { type: 'mechDeploys', faction, x: 34, y: 32 },
      ];
      expect(hear(deploys('blue'))).toEqual(['mechDeploy']);
      expect(hear(deploys('red'))).toEqual(['mechDeploy']);
      state = coveredMissionOn(...OPEN);
      expect(hear(deploys('red'))).toEqual([]);
      expect(hear(deploys('blue'))).toEqual(['mechDeploy']);
    });

    it.each(['overcharge', 'blackout'] as const)(
      "plays the %s of the player's own wherever they look, and no other (AC-SND-001.6)",
      (kind) => {
        const began = (faction: Faction): MissionEvent[] => [{ type: 'surgeBegan', kind, faction }];
        hear(began('blue'), { camera: { ...CAMERA, centre: { x: 5, y: 5 }, zoom: 10 } });
        expect(played).toEqual([{ name: kind }]);
        expect(hear(began('red'))).toEqual([]);
      },
    );

    it('plays a bank that explodes instead of its end, and the end of what it destroys (AC-SND-001.6)', () => {
      const bank = { ...buildingLost('blue', 32, 32, 'capacitorBank'), id: 1 } as MissionEvent;
      const exploded: MissionEvent = { type: 'exploded', id: 1, faction: 'blue', x: 32, y: 32 };
      expect(hear([exploded, bank])).toEqual(['bankExploded']);
      expect(hear([exploded, bank, buildingLost('blue')])).toEqual([
        'bankExploded',
        'buildingLost',
      ]);
      // One that wasn't full just falls.
      expect(hear([bank])).toEqual(['buildingLost']);
    });

    it('plays a hit that a shield stops instead of the hit, whatever it covers (AC-SND-001.7)', () => {
      const tank = createUnit(state, 'mainTank', 'blue', 34, 32).id;
      const squad = createUnit(state, 'rifleInfantry', 'blue', 35, 32).id;
      const other = createUnit(state, 'mainTank', 'blue', 36, 32).id;
      const fired = (targetId: number) => shot('gunTurret', { targetId, faction: 'red' });
      expect(hear([shieldHit(tank), fired(tank)])).toEqual(['shieldHit', 'gunTurret']);
      expect(hear([shieldHit(squad), fired(squad)])).toEqual(['shieldHit', 'gunTurret']);
      // Another unit, which the shield doesn't reach, is hit in the same tick.
      expect(hear([shieldHit(tank), fired(tank), fired(other)])).toEqual([
        'shieldHit',
        'gunTurret',
        'gunTurret',
        'hit',
      ]);
    });

    it('plays no hit in a real fight until the shield is used up (AC-SND-001.7)', () => {
      createUnit(state, 'shieldCarrier', 'blue', 32, 34);
      createUnit(state, 'harvester', 'blue', 32, 32);
      placeBuilding(state, 'fuelPlant', 'red', 40, 24, { finished: true });
      placeBuilding(state, 'gunTurret', 'red', 32, 28, { finished: true });
      for (let i = 0; i < 1200 && !names().includes('shieldDown'); i++) {
        tick(state);
        sounds.record(state, CAMERA);
      }
      expect(names()).toContain('shieldHit');
      expect(names()).toContain('shieldDown');
      expect(names()).not.toContain('hit');
      for (let i = 0; i < 60; i++) {
        tick(state);
        sounds.record(state, CAMERA);
      }
      expect(names()).toContain('hit');
    });

    it.each([
      ['shieldDown', 'shieldDown'],
      ['shieldUp', 'shieldUp'],
      ['drainingBegan', 'fuelRig'],
    ] as const)(
      'plays %s as %s, whoever it belongs to, if the player sees it (AC-SND-001.7)',
      (type, name) => {
        const event = (faction: Faction, x = 34): MissionEvent[] => [
          { type, id: 1, faction, x, y: 32 },
        ];
        expect(hear(event('blue'))).toEqual([name]);
        expect(hear(event('green'))).toEqual([name]);
        expect(hear(event('blue', 50))).toEqual([]);
        state = coveredMissionOn(...OPEN);
        expect(hear(event('green'))).toEqual([]);
        expect(hear(event('blue'))).toEqual([name]);
      },
    );

    it('plays workers that the player wins or loses, although a loss is out of sight by then (AC-SND-001.7)', () => {
      const wentOver = (faction: Faction, x = 34): MissionEvent[] => [
        { type: 'workersWentOver', id: 1, faction, x, y: 32 },
      ];
      state = coveredMissionOn(...OPEN);
      expect(hear(wentOver('blue'))).toEqual(['workersJoin']);
      // Beyond the edge of the screen.
      expect(hear(wentOver('blue', 50))).toEqual([]);
      expect(hear(wentOver('green', 50))).toEqual([]);

      createUnit(state, 'workers', 'blue', 32, 32);
      createUnit(state, 'augmentedTrooper', 'green', 33, 32);
      look(state);
      played = [];
      for (let i = 0; i < 400 && !names().includes('workersJoin'); i++) {
        tick(state);
        sounds.record(state, CAMERA);
      }
      expect(names()).toContain('workersJoin');
      expect(state.units.find(({ type }) => type === 'workers')?.faction).toBe('green');
    });

    it('plays a fuel rig of which only a part is on the screen (AC-SND-001.7)', () => {
      const began = (x: number): MissionEvent[] => [
        { type: 'drainingBegan', id: 1, faction: 'blue', x, y: 32 },
      ];
      expect(hear(began(22), { camera: ASIDE })).toEqual(['fuelRig']);
      expect(hear(began(20), { camera: ASIDE })).toEqual([]);
    });

    it('plays shields that go dark or come back at once a single time (AC-SND-001.7)', () => {
      const each = (type: 'shieldDown' | 'shieldUp', ...places: number[]): MissionEvent[] =>
        places.map((x, id) => ({ type, id, faction: 'blue', x, y: 32 }));
      // The first is beyond the edge of the screen.
      expect(hear(each('shieldDown', 50, 27, 37))).toEqual(['shieldDown']);
      expect(played[0]?.pan).toBeCloseTo(-0.3);
      expect(hear(each('shieldUp', 27, 37))).toEqual(['shieldUp']);
      expect(hear([...each('shieldDown', 27), ...each('shieldUp', 37)])).toEqual([
        'shieldDown',
        'shieldUp',
      ]);
      // Later, they are heard again.
      expect(hear(each('shieldDown', 27))).toEqual(['shieldDown']);
    });

    it("plays construction and deploying of the player's own, and not of others", () => {
      const both = (faction: Faction): MissionEvent[] => [
        { type: 'constructionBegan', buildingType: 'barracks', faction, x: 32, y: 32 },
        { type: 'deployed', faction, x: 32, y: 32 },
      ];
      expect(hear(both('blue'))).toEqual(['construction', 'deploy']);
      expect(hear(both('red'))).toEqual([]);
    });

    it('plays a flare once, when it begins', () => {
      bringFlareForward(state, 1);
      const heard: number[] = [];
      while (state.tick < 100) {
        tick(state);
        sounds.record(state, CAMERA);
        if (names().includes('flare')) heard.push(state.tick);
        played = [];
      }
      expect(heard).toEqual([state.flare?.startTick]);
    });

    it('plays a great flare once instead of a flare (AC-SND-001.8)', () => {
      bringFlareForward(state, 1, 'great');
      const heard: [number, SoundName[]][] = [];
      while (state.tick < 100) {
        tick(state);
        sounds.record(state, CAMERA);
        if (played.length > 0) heard.push([state.tick, names()]);
        played = [];
      }
      expect(heard).toEqual([[state.flare?.startTick, ['greatFlare']]]);
    });

    it('plays the fall of a head office instead of the end of a building, and the end of others (AC-SND-001.8)', () => {
      const office = buildingLost('green', 32, 32, 'headOffice');
      expect(hear([office])).toEqual(['headOfficeLost']);
      expect(hear([office, buildingLost('green')])).toEqual(['headOfficeLost', 'buildingLost']);
    });

    it('plays the fall of a head office once in a running mission (AC-SND-001.8)', () => {
      const office = placeBuilding(state, 'headOffice', 'green', 34, 32, { finished: true });
      office.health = 0;
      const heard: SoundName[] = [];
      for (let i = 0; i < 5; i++) {
        tick(state);
        sounds.record(state, CAMERA);
        heard.push(...names());
        played = [];
      }
      expect(heard).toEqual(['headOfficeLost']);
    });

    it('plays nothing again when a tick after the end changes nothing', () => {
      state.tick = 9;
      state.flare = { startTick: 10, endTick: 20, told: true, strength: 'ordinary' };
      expect(hear([])).toEqual(['flare']);
      // As `tick` leaves the state once the mission is over.
      state.events = [];
      sounds.record(state, CAMERA);
      expect(names()).toEqual(['flare']);
    });
  });

  describe('what the player sees (AC-SND-003.1)', () => {
    beforeEach(() => {
      state = coveredMissionOn(...OPEN);
      // Sees up to 40 or so.
      createUnit(state, 'mainTank', 'blue', 32.5, 32.5);
      look(state);
    });

    it("plays nothing of an enemy's in the fog, unless the fog is hidden", () => {
      const inFog: MissionEvent[] = [
        shot('mainTank', { faction: 'red', from: [23, 39], to: [23, 38] }),
        unitLost('mainTank', 'red', 23, 39),
        buildingLost('red', 23.5, 39.5),
      ];
      expect(hear(inFog)).toEqual([]);
      expect(hear(inFog, { fogHidden: true })).toEqual(['mainTank', 'unitLost', 'buildingLost']);
    });

    it("plays the hit on the player's unit, but not the shot that comes out of the fog", () => {
      const { id } = createUnit(state, 'harvester', 'blue', 33, 32);
      const fromFog = { targetId: id, faction: 'red' as const, from: [23, 39], to: [33, 32] };
      expect(hear([shot('mainTank', fromFog)])).toEqual(['hit']);
    });

    it('plays the shot at an enemy in the fog, but not the hit on it', () => {
      const { id } = createUnit(state, 'harvester', 'red', 23, 39);
      expect(hear([shot('mainTank', { targetId: id, from: [32, 32], to: [23, 39] })])).toEqual([
        'mainTank',
      ]);
    });

    it("plays the end of the player's own, which saw it", () => {
      const lost = [unitLost('mainTank', 'blue', 23, 39), buildingLost('blue', 23.5, 39.5)];
      expect(hear(lost)).toEqual(['unitLost', 'buildingLost']);
    });

    it('plays the end of a building of which only a part is in sight', () => {
      const edge = [...Array(20).keys()].map((i) => 32 + i);
      const last = Math.max(
        ...edge.filter((x) => (state.vision.blue.watchers[32 * 64 + x] as number) > 0),
      );
      // A barracks, 2 tiles wide, whose left column is the last that is seen.
      const wide = { ...CAMERA, centre: { x: last, y: 32 } };
      expect(hear([buildingLost('red', last + 1, 33, 'barracks')], { camera: wide })).toEqual([
        'buildingLost',
      ]);
      expect(hear([buildingLost('red', last + 2, 33, 'barracks')], { camera: wide })).toEqual([]);
    });

    it('plays a flare wherever the player looks', () => {
      state.flare = {
        startTick: state.tick + 1,
        endTick: state.tick + 9,
        told: true,
        strength: 'ordinary',
      };
      hear([], { camera: { ...CAMERA, centre: { x: 5, y: 5 }, zoom: 10 } });
      expect(played).toEqual([{ name: 'flare' }]);
    });

    it('plays a great flare and the fall of a head office wherever the player looks (AC-SND-001.8)', () => {
      const { tick: now } = state;
      state.flare = { startTick: now + 1, endTick: now + 9, told: true, strength: 'great' };
      // Beyond the edge of the screen, in the fog, and zoomed out.
      hear([buildingLost('green', 60, 60, 'headOffice')], {
        camera: { ...CAMERA, centre: { x: 5, y: 5 }, zoom: 10 },
      });
      expect(played).toEqual([{ name: 'greatFlare' }, { name: 'headOfficeLost' }]);
    });
  });

  describe('what is on the screen (AC-SND-003.1)', () => {
    const lostAt = (x: number, y: number) => hear([unitLost('mainTank', 'red', x, y)]).length > 0;

    it('plays nothing beyond any of its edges, nor behind the bar at the top', () => {
      expect(lostAt(22.1, 32)).toBe(true);
      expect(lostAt(21.9, 32)).toBe(false);
      expect(lostAt(41.9, 32)).toBe(true);
      expect(lostAt(42.1, 32)).toBe(false);
      expect(lostAt(32, 39.9)).toBe(true);
      expect(lostAt(32, 40.1)).toBe(false);
      expect(lostAt(32, 25.1)).toBe(true);
      expect(lostAt(32, 24.9)).toBe(false);
    });

    it('plays what happens to a building of which only a part is on it', () => {
      expect(hear([buildingLost('red', 22, 32, 'barracks')], { camera: ASIDE })).toEqual([
        'buildingLost',
      ]);
      expect(hear([buildingLost('red', 21, 32, 'barracks')], { camera: ASIDE })).toEqual([]);
    });

    it('judges a shot by where it is fired, and its hit by where it lands', () => {
      const { id } = createUnit(state, 'mainTank', 'red', 45, 32);
      expect(hear([shot('mainTank', { targetId: id, from: [40, 32], to: [45, 32] })])).toEqual([
        'mainTank',
      ]);
      expect(hear([shot('mainTank', { targetId: id, from: [45, 32], to: [40, 32] })])).toEqual([
        'hit',
      ]);
    });

    it('plays nothing before the map has been drawn', () => {
      state.tick++;
      state.events = [unitLost('mainTank')];
      sounds.record(state, undefined);
      expect(names()).toEqual([]);
    });
  });

  describe('where it comes from (AC-SND-003.2)', () => {
    const lost = (x: number, camera = CAMERA) => {
      hear([unitLost('mainTank', 'red', x, 32)], { camera });
      return played[0];
    };

    it('comes from the side on which it is, at most 60% from there', () => {
      expect(lost(22)?.pan).toBeCloseTo(-0.6);
      expect(lost(27)?.pan).toBeCloseTo(-0.3);
      expect(lost(32)?.pan).toBeCloseTo(0);
      expect(lost(42)?.pan).toBeCloseTo(0.6);
      // The middle of this one is off the screen.
      hear([buildingLost('red', 22, 32, 'barracks')], { camera: ASIDE });
      expect(played[0]?.pan).toBe(-0.6);
    });

    it('is quieter the farther the map is zoomed out than at the start', () => {
      const volume = (zoom: number) => lost(32, { ...PHONE, zoom })?.volume ?? 0;
      expect(volume(40)).toBe(1);
      expect(volume(64)).toBe(1);
      expect(volume(30)).toBeLessThan(1);
      expect(volume(10)).toBeLessThan(volume(30));
      expect(volume(10)).toBeCloseTo(0.5);
      expect(volume(4)).toBeGreaterThan(0.25);
    });

    it('goes by the zoom that a mission starts with on that screen', () => {
      // A desktop starts closer, at 44.
      expect(lost(32, CAMERA)?.volume).toBeLessThan(1);
      expect(lost(32, { ...CAMERA, zoom: 44 })?.volume).toBe(1);
    });
  });

  it('changes nothing in the mission (AC-SND-003.6)', () => {
    createUnit(state, 'mainTank', 'blue', 30, 32);
    createUnit(state, 'mainTank', 'red', 34, 32);
    const silent = structuredClone(state);
    for (let i = 0; i < 200; i++) {
      tick(state);
      sounds.record(state, CAMERA);
      tick(silent);
    }
    expect(names()).toContain('mainTank');
    expect(names()).toContain('hit');
    expect(state).toEqual(silent);
  });
});
