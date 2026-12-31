import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { createMission, type MissionState, tick } from '../mission';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import { createUnit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { CITY_GUARDS } from './shock-treatment';
import { chimeraGone, cityTriggers, hasRoomFor, radarGone, shinseiGaveUp } from './shinsei-city';

const { mostUnits } = VALUES.headOffice;
const RAID = VALUES.shockTreatment.flareRaid;
const SIZE = Object.values(RAID).reduce((sum, count) => sum + count, 0);

/** The city without anybody who fights, and a camp of the player's far away. */
function quiet(): MissionState {
  const state = createMission({ scenario: SHOCK_TREATMENT, seed: 1 });
  state.units = [];
  state.buildings = state.buildings.filter(({ type }) => type !== 'gunTurret');
  placeBuilding(state, 'campCentre', 'blue', 43, 13, { finished: true });
  tick(state);
  return state;
}
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const theirs = (state: MissionState, type: BuildingType) =>
  state.buildings.find((one) => one.faction === 'green' && one.type === type) as Building;
/** A scout of the player's beside a building, for one tick or two. */
function look(state: MissionState, building: Building): void {
  createUnit(state, 'scoutVehicle', 'blue', building.x - 1.5, building.y + 0.5);
  tick(state);
  tick(state);
}

describe('how many units the city sends (AC-WAR-011.12)', () => {
  it('is none that would give it more than it may have at once', () => {
    const state = quiet();
    const fill = (count: number) => {
      state.units = [];
      for (let i = 0; i < count; i++) createUnit(state, 'tamedBeast', 'green', 27.5 + i, 111.5);
    };
    fill(mostUnits - SIZE);
    expect(hasRoomFor(state, RAID)).toBe(true);
    fill(mostUnits - SIZE + 1);
    expect(hasRoomFor(state, RAID)).toBe(false);
  });

  it('is counted with those that are still to come out, and without the player', () => {
    const state = quiet();
    for (let i = 0; i < mostUnits; i++) createUnit(state, 'rifleInfantry', 'blue', 30.5 + i, 17.5);
    expect(hasRoomFor(state, RAID)).toBe(true);
    const waiting = Array.from({ length: mostUnits - SIZE + 1 }, () => 'tamedBeast' as const);
    state.raids.active.push({ waiting } as unknown as MissionState['raids']['active'][number]);
    expect(hasRoomFor(state, RAID)).toBe(false);
  });
});

describe('what the radio speaks of in the city (D-32.20)', () => {
  it('has each time once, for a script', () => {
    const names = cityTriggers(CITY_GUARDS).map(({ name }) => name);
    expect(names).toEqual(['citySeen', 'radarSeen', 'radarLost', 'chimeraSeen', 'headOfficeWeak']);
  });

  it('is the city and its radar when they are seen, and the radar when it is lost', () => {
    const state = quiet();
    expect([at(state, 'citySeen'), at(state, 'radarSeen')]).toEqual([null, null]);
    look(state, theirs(state, 'barracks'));
    expect(at(state, 'citySeen')).not.toBeNull();
    expect(at(state, 'radarSeen')).toBeNull();
    look(state, theirs(state, 'radar'));
    expect(at(state, 'radarSeen')).not.toBeNull();
    expect(at(state, 'radarLost')).toBeNull();
    expect(radarGone(state)).toBe(false);
    theirs(state, 'radar').health = 0;
    tick(state);
    expect(at(state, 'radarLost')).toBe(state.tick);
    expect(radarGone(state)).toBe(true);
  });

  it('is the chimera when it is seen', () => {
    const state = quiet();
    expect(chimeraGone(state)).toBe(true);
    const office = theirs(state, 'headOffice');
    createUnit(state, 'chimera', 'green', office.x + 2, office.y - 1.5);
    tick(state);
    expect(chimeraGone(state)).toBe(false);
    expect(at(state, 'chimeraSeen')).toBeNull();
    look(state, office);
    expect(at(state, 'chimeraSeen')).not.toBeNull();
  });

  it('is the head office with less than half its health', () => {
    const state = quiet();
    const office = theirs(state, 'headOffice');
    office.health = VALUES.buildings.headOffice.health / 2;
    tick(state);
    expect(at(state, 'headOfficeWeak')).toBeNull();
    office.health--;
    tick(state);
    expect(at(state, 'headOfficeWeak')).toBe(state.tick);
  });

  it('is nothing of that once the city has given up', () => {
    const state = quiet();
    expect(shinseiGaveUp(state)).toBe(false);
    theirs(state, 'headOffice').health = 0;
    tick(state);
    expect(shinseiGaveUp(state)).toBe(true);
    look(state, theirs(state, 'radar'));
    theirs(state, 'radar').health = 0;
    tick(state);
    for (const name of ['citySeen', 'radarSeen', 'radarLost', 'headOfficeWeak']) {
      expect(at(state, name), name).toBeNull();
    }
  });
});
