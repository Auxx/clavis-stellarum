import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import { flareStatus, unitsInTheOpen } from '../economy/flares';
import { BEACON, FIRST_SHELTER, PICKUP_POINT, ROVER, SURVEY_TEAM } from '../map/arrival-fee-map';
import { objectTiles, TileKind } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { ARRIVAL_FEE } from '../scenarios/arrival-fee';
import { DEV_SCENARIOS } from '../scenarios/dev-scenarios';
import { runTicks } from '../testing/run-ticks';
import type { Point, Unit } from '../units/unit';
import { VALUES } from '../values';
import { DIALOGUE } from './dialogue';

const start = () => createMission({ scenario: ARRIVAL_FEE, seed: 1 });

/** Puts units on a place at once, as if they had walked there. */
function put(units: readonly Unit[], { x, y }: Point): void {
  units.forEach((unit) => Object.assign(unit, { x, y, hold: { x, y }, travel: null, order: null }));
}

/** Keeps only one unit, so that nobody pushes it from its place. */
function alone(state: MissionState): Unit {
  const [unit] = state.units;
  if (!unit) throw new Error('no unit');
  state.units = [unit];
  return unit;
}

/** A place this many tiles west of another. */
const west = ({ x, y }: Point, tiles: number): Point => ({ x: x - tiles, y });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const goals = ({ story }: MissionState) => story?.goals.map(({ id, done }) => [id, done]);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));

/** One shelter tile for each unit, by the number of the object that throws the shade. */
function putInShade(state: MissionState, object: number): void {
  const shape = state.map.objects[object];
  if (!shape) throw new Error('no such object');
  const tiles = objectTiles(shape).filter(({ kind }) => kind === TileKind.Shelter);
  const places = [tiles[0], tiles[1], tiles.at(-1)];
  state.units.forEach((unit, i) => {
    const tile = places[i];
    if (tile) put([unit], { x: tile.x + 0.5, y: tile.y + 0.5 });
  });
}

/** Runs until something happens, and fails if it doesn't within so many seconds. */
function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

describe('the start of mission 1 (REQ-TUT-002)', () => {
  it('can be opened by its name', () => {
    expect(DEV_SCENARIOS['arrival-fee']).toBe(ARRIVAL_FEE);
  });

  it('has two squads of rifle infantry and a scout vehicle, and nothing can be made', () => {
    const state = start();
    expect(state.units.map(({ type }) => type).sort()).toEqual([
      'rifleInfantry',
      'rifleInfantry',
      'scoutVehicle',
    ]);
    expect(state.units.every(({ faction }) => faction === 'blue')).toBe(true);
    expect(state.buildings).toEqual([]);
    expect(state.canMake).toEqual({ buildings: [], units: [] });
  });

  it('has no flare by itself (AC-TUT-001.7)', () => {
    const state = start();
    run(state, VALUES.flares.first + 60);
    expect(state.flare).toBeNull();
    expect(unitsInTheOpen(state, 'blue')).toBe(0);
    expect(state.result).toBeUndefined();
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals: said, radio } = DIALOGUE.arrivalFee;
    expect(names).toEqual(expect.arrayContaining(said.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });
});

describe('the goals of mission 1', () => {
  it.each([
    ['beaconReached', BEACON, [], null],
    ['teamFound', SURVEY_TEAM, [BEACON], null],
    // The only one whose place is shown, because the others are a search.
    ['recorderDelivered', PICKUP_POINT, [BEACON, SURVEY_TEAM], PICKUP_POINT],
  ] as const)('%s is done within 3 tiles (AC-TUT-002.1 to 002.3)', (id, place, before, shown) => {
    const state = start();
    const unit = alone(state);
    for (const earlier of before) {
      put([unit], earlier);
      tick(state);
    }
    put([unit], { x: place.x, y: place.y + 3.1 });
    tick(state);
    expect(goals(state)?.at(-1)).toEqual([id, false]);
    expect(state.story?.goals.at(-1)?.place).toEqual(shown);
    put([unit], { x: place.x, y: place.y + 2.9 });
    tick(state);
    expect(goals(state)).toContainEqual([id, true]);
  });

  it('come one after another, and the last one wins the mission', () => {
    const state = start();
    const unit = alone(state);
    expect(goals(state)).toEqual([['beaconReached', false]]);
    put([unit], BEACON);
    tick(state);
    expect(goals(state)).toEqual([
      ['beaconReached', true],
      ['teamFound', false],
    ]);
    put([unit], SURVEY_TEAM);
    tick(state);
    put([unit], PICKUP_POINT);
    tick(state);
    expect(goals(state)?.every(([, done]) => done)).toBe(true);
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('counts a visit to the team before the beacon was reached (AC-TUT-001.4)', () => {
    const state = start();
    const unit = alone(state);
    put([unit], SURVEY_TEAM);
    tick(state);
    expect(goals(state)).toEqual([['beaconReached', false]]);
    put([unit], BEACON);
    tick(state);
    expect(goals(state)).toEqual([
      ['beaconReached', true],
      ['teamFound', true],
      ['recorderDelivered', false],
    ]);
  });

  it('does not take the pickup point for done before the team is found', () => {
    const state = start();
    const unit = alone(state);
    put([unit], PICKUP_POINT);
    tick(state);
    put([unit], BEACON);
    tick(state);
    put([unit], SURVEY_TEAM);
    tick(state);
    expect(goals(state)?.at(-1)).toEqual(['recorderDelivered', false]);
  });

  it('lets another unit bring the recorder when its finder is lost (AC-TUT-002.3)', () => {
    const state = start();
    const [finder, other] = state.units as [Unit, Unit];
    put([other], BEACON);
    tick(state);
    put([finder], SURVEY_TEAM);
    tick(state);
    finder.health = 0;
    tick(state);
    expect(state.units).not.toContain(finder);
    expect(state.result).toBeUndefined();
    put([other], PICKUP_POINT);
    tick(state);
    expect(goals(state)?.at(-1)).toEqual(['recorderDelivered', true]);
  });
});

describe('losing mission 1 (AC-TUT-002.4)', () => {
  it('takes every unit', () => {
    const state = start();
    const [last, ...others] = state.units as [Unit, ...Unit[]];
    for (const unit of others) unit.health = 0;
    tick(state);
    expect(state.units).toEqual([last]);
    expect(state.result).toBeUndefined();
    expect(at(state, 'missionLost')).toBeNull();
    last.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    // What Brandt says about it is found by this.
    expect(at(state, 'missionLost')).toBe(state.tick);
  });
});

describe('the first flare of mission 1', () => {
  /** With the flare announced, and all units in the open beside the overhang. */
  function announced(): MissionState {
    const state = start();
    put(state.units, west(FIRST_SHELTER, 5));
    tick(state);
    return state;
  }

  it('is announced within 8 tiles of the first overhang (AC-TUT-002.1)', () => {
    const state = start();
    const unit = alone(state);
    put([unit], { x: FIRST_SHELTER.x, y: FIRST_SHELTER.y + 8.1 });
    tick(state);
    expect(at(state, 'firstFlareAnnounced')).toBeNull();
    expect(state.flare).toBeNull();
    put([unit], { x: FIRST_SHELTER.x, y: FIRST_SHELTER.y + 7.9 });
    tick(state);
    expect(at(state, 'firstFlareAnnounced')).toBe(state.tick);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: VALUES.flares.warning });
  });

  it('leaves everybody who ignores it (AC-TUT-002.5)', () => {
    const state = announced();
    runUntil(state, 'firstFlareEnded', 60);
    expect(state.units).toHaveLength(3);
    for (const { type, health } of state.units) {
      expect(health).toBeCloseTo(VALUES.units[type].health - 60);
    }
  });

  it('tells apart whether everyone is in the shade when it starts', () => {
    const inside = announced();
    putInShade(inside, 0);
    run(inside, 51);
    expect(at(inside, 'firstFlareStartedAllInShade')).not.toBeNull();
    expect(at(inside, 'firstFlareStartedUnitInOpen')).toBeNull();

    // Two of the three are in the shade.
    const outside = announced();
    putInShade(outside, 0);
    put(outside.units.slice(0, 1), west(FIRST_SHELTER, 5));
    run(outside, 51);
    expect(at(outside, 'firstFlareStartedUnitInOpen')).not.toBeNull();
    expect(at(outside, 'firstFlareStartedAllInShade')).toBeNull();
  });

  it('is judged when it starts, and not by who comes in or goes out later', () => {
    const state = announced();
    runUntil(state, 'firstFlareStartedUnitInOpen', 30);
    putInShade(state, 0);
    run(state, 5);
    expect(at(state, 'firstFlareStartedAllInShade')).toBeNull();
  });

  it('is announced, starts and ends at the times that the messages go by', () => {
    const state = announced();
    const from = at(state, 'firstFlareAnnounced') as number;
    run(state, 60);
    const starts = from + secondsToTicks(VALUES.flares.warning);
    expect(at(state, 'firstFlareStartedUnitInOpen')).toBe(starts);
    expect(at(state, 'firstFlareEnded')).toBe(starts + secondsToTicks(VALUES.flares.length));
  });
});

describe('the second flare of mission 1 (AC-TUT-002.2)', () => {
  it('is announced once a unit was near the rover and there was time to read about it', () => {
    const state = start();
    const unit = alone(state);
    tick(state);
    expect(at(state, 'roverSeen')).toBeNull();
    // In sight of it, but not near.
    put([unit], { x: ROVER.x, y: ROVER.y + 3.1 });
    tick(state);
    const seen = at(state, 'roverSeen') as number;
    expect(seen).toBe(state.tick);
    run(state, 30);
    expect(at(state, 'secondFlareAnnounced')).toBeNull();
    expect(state.flare).toBeNull();
    put([unit], { x: ROVER.x, y: ROVER.y + 2.9 });
    tick(state);
    expect(at(state, 'secondFlareCalled')).toBe(state.tick);
  });

  it('waits until both messages about the rover were read', () => {
    const entry = DIALOGUE.arrivalFee.radio.find(({ when }) => when === 'roverSeen');
    const { base, perCharacter } = VALUES.story.readingTime;
    const reading = (entry?.lines ?? []).reduce(
      (sum, { text }) => sum + base + perCharacter * text.length,
      0,
    );
    const state = start();
    const unit = alone(state);
    // Past the first flare, as everybody is who gets here.
    put([unit], FIRST_SHELTER);
    runUntil(state, 'firstFlareEnded', 60);
    put([unit], ROVER);
    tick(state);
    runUntil(state, 'secondFlareAnnounced', 60);
    const since = (state.tick - (at(state, 'roverSeen') as number)) / TICK_RATE;
    expect(since).toBeGreaterThanOrEqual(reading);
    expect(since).toBeLessThan(reading + 2);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: VALUES.flares.warning });
  });

  it('waits until the messages about the beacon were read too', () => {
    const { base, perCharacter } = VALUES.story.readingTime;
    const reading = DIALOGUE.arrivalFee.radio
      .filter(({ when }) => when === 'beaconReached' || when === 'roverSeen')
      .flatMap(({ lines }) => lines)
      .reduce((sum, { text }) => sum + base + perCharacter * text.length, 0);
    const state = start();
    const unit = alone(state);
    put([unit], FIRST_SHELTER);
    runUntil(state, 'firstFlareEnded', 60);
    put([unit], BEACON);
    run(state, 6);
    put([unit], ROVER);
    runUntil(state, 'secondFlareAnnounced', 60);
    const since = (state.tick - (at(state, 'beaconReached') as number)) / TICK_RATE;
    expect(since).toBeGreaterThanOrEqual(reading);
    expect(since).toBeLessThan(reading + 2);
  });

  it('does not come for somebody who found the team without the rover', () => {
    const state = start();
    const unit = alone(state);
    put([unit], SURVEY_TEAM);
    tick(state);
    put([unit], ROVER);
    run(state, 40);
    expect(at(state, 'roverSeen')).toBeNull();
    expect(at(state, 'secondFlareAnnounced')).toBeNull();
  });

  it('waits for the first one, and is spoken of when its own warning starts (D-34.10)', () => {
    const state = start();
    const unit = alone(state);
    put([unit], ROVER);
    run(state, 16);
    put([unit], FIRST_SHELTER);
    tick(state);
    runUntil(state, 'secondFlareCalled', 5);
    expect(at(state, 'secondFlareAnnounced')).toBeNull();
    runUntil(state, 'firstFlareStartedUnitInOpen', 30);
    expect(at(state, 'secondFlareAnnounced')).toBeNull();
    runUntil(state, 'secondFlareAnnounced', 40);
    expect(at(state, 'secondFlareAnnounced')).toBe(at(state, 'firstFlareEnded'));
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: VALUES.flares.warning });
  });

  it('can be ignored like the first one, and somebody is still left to win', () => {
    const state = start();
    put(state.units, west(FIRST_SHELTER, 5));
    runUntil(state, 'firstFlareEnded', 60);
    put(state.units, ROVER);
    runUntil(state, 'secondFlareAnnounced', 40);
    run(state, 60);
    expect(state.units.map(({ type }) => type)).toEqual(['scoutVehicle']);
    expect(state.result).toBeUndefined();
  });
});

describe('the radio of mission 1', () => {
  it('starts with the mission, and Dietz follows 12 seconds later', () => {
    const state = start();
    tick(state);
    expect(at(state, 'missionStarted')).toBe(1);
    run(state, 15);
    expect(at(state, 'scoutAdvised')).toBe(1 + secondsToTicks(12));
  });

  /** Has a unit walk from a place towards the pickup point for a tick. */
  function setOut(state: MissionState, unit: Unit, from: Point): void {
    put([unit], from);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [unit.id], ...PICKUP_POINT }]);
  }

  it.each([0, 1])('does not take a unit left in the shade of overhang %i for one', (index) => {
    const state = start();
    const [finder, ...others] = state.units as [Unit, ...Unit[]];
    putInShade(state, index);
    expect(others.length).toBeGreaterThan(0);
    for (const place of [BEACON, SURVEY_TEAM]) {
      put([finder], place);
      tick(state);
    }
    expect(at(state, 'teamFound')).toBe(state.tick);
    run(state, 5);
    expect(at(state, 'halfwayToPickup')).toBeNull();
    setOut(state, finder, { x: 53.5, y: 25.5 });
    expect(at(state, 'halfwayToPickup')).toBe(state.tick);
  });

  it('speaks halfway to the pickup point, but only with the recorder', () => {
    const halfway = { x: 53.5, y: 25.5 };
    const state = start();
    const unit = alone(state);
    setOut(state, unit, halfway);
    expect(at(state, 'halfwayToPickup')).toBeNull();
    for (const place of [BEACON, SURVEY_TEAM]) {
      put([unit], place);
      tick(state);
    }
    // Further away than halfway.
    setOut(state, unit, { x: 60.5, y: 25.5 });
    expect(at(state, 'halfwayToPickup')).toBeNull();
    setOut(state, unit, halfway);
    expect(at(state, 'halfwayToPickup')).toBe(state.tick);
  });

  it('says nothing of coming back later once the recorder is there', () => {
    const state = start();
    const unit = alone(state);
    for (const place of [BEACON, SURVEY_TEAM, PICKUP_POINT]) {
      put([unit], place);
      tick(state);
    }
    run(state, 10);
    expect(at(state, 'halfwayToPickup')).toBeNull();
  });
});

describe('playing mission 1 with orders', () => {
  const order = (state: MissionState, units: readonly Unit[], to: Point): Command => ({
    type: 'move',
    faction: 'blue',
    unitIds: units.map(({ id }) => id),
    x: to.x,
    y: to.y,
  });

  /** Sends all units somewhere, and into the shade when a flare is announced. Returns the seconds. */
  function play(route: readonly Point[]): { state: MissionState; seconds: number } {
    const state = start();
    const shades = state.map.objects.map((object) =>
      objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
    );
    for (const place of route) {
      let sent: 'on' | 'shade' | undefined;
      for (let left = secondsToTicks(400); left > 0; left--) {
        const [first] = state.units;
        if (!first || state.result) break;
        const wanted = flareStatus(state).phase === 'none' ? 'on' : 'shade';
        const commands: Command[] = [];
        if (wanted !== sent && wanted === 'on') commands.push(order(state, state.units, place));
        if (wanted !== sent && wanted === 'shade') {
          const away = (tiles: readonly Point[]) =>
            Math.hypot((tiles[0]?.x ?? 0) - first.x, (tiles[0]?.y ?? 0) - first.y);
          const near = [...shades].sort((a, b) => away(a) - away(b))[0] ?? [];
          state.units.forEach((unit, i) => {
            const tile = [near[0], near[1], near.at(-1)][i];
            if (tile) commands.push(order(state, [unit], { x: tile.x + 0.5, y: tile.y + 0.5 }));
          });
        }
        sent = wanted;
        tick(state, commands);
        const there = state.units.every(
          (unit) => Math.hypot(unit.x - place.x, unit.y - place.y) < 2.5,
        );
        if (there && sent === 'on') break;
      }
    }
    run(state, VALUES.story.lastWords);
    return { state, seconds: (state.result?.ticks ?? NaN) / TICK_RATE };
  }

  it('wins without a loss or a scratch by the way that the goals show', () => {
    const { state, seconds } = play([BEACON, ROVER, SURVEY_TEAM, PICKUP_POINT]);
    expect(state.result).toMatchObject({ outcome: 'won', unitsLost: 0 });
    for (const { type, health } of state.units) expect(health).toBe(VALUES.units[type].health);
    // Somebody who knows the way and never stops to look needs less than the 5 to 8 minutes.
    expect(seconds).toBeGreaterThan(2.5 * 60);
    expect(seconds).toBeLessThan(5 * 60);
    for (const { when, onLoss } of DIALOGUE.arrivalFee.radio) {
      if (onLoss || when === 'firstFlareStartedUnitInOpen') continue;
      expect(at(state, when), when).not.toBeNull();
    }
  });

  it('sends whoever heads straight for the wreck past the beacon and the rover', () => {
    const { state } = play([SURVEY_TEAM]);
    const { beaconReached, roverSeen, teamVisited } = state.story?.happened ?? {};
    expect(beaconReached).toBeLessThan(roverSeen ?? NaN);
    expect(roverSeen).toBeLessThan(teamVisited ?? NaN);
    expect(goals(state)?.at(-1)).toEqual(['recorderDelivered', false]);
  });
});
