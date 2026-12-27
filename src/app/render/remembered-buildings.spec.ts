import { type Building, placeBuilding } from '../../game/buildings/building';
import type { Faction } from '../../game/faction';
import { coveredMissionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { look, rememberBuildings } from '../../game/vision';
import { collectShownBuildings, type ShownBuilding, shownFuel } from './remembered-buildings';

describe('the buildings to draw (AC-MAP-003.3)', () => {
  const FINISHED = { finished: true };
  const setUp = () =>
    coveredMissionOn(
      `B${'.'.repeat(39)}`,
      ...Array<string>(10).fill('.'.repeat(40)),
      `${'.'.repeat(39)}R`,
    );

  it("are the player's own, and those of enemies that the player remembers", () => {
    const state = setUp();
    const byFaction: Record<Faction, Building[]> = { blue: [], red: [], green: [] };
    const turret = placeBuilding(state, 'gunTurret', 'blue', 5, 5, FINISHED);
    const seen = placeBuilding(state, 'barracks', 'red', 10, 5, FINISHED);
    placeBuilding(state, 'barracks', 'red', 30, 5, FINISHED);
    look(state);
    rememberBuildings(state);
    const shown: ShownBuilding[] = [];
    collectShownBuildings(state, 'blue', shown, byFaction);
    expect(shown.map(({ id }) => id)).toEqual([turret.id, seen.id]);
    expect(byFaction.blue).toEqual([turret]);
    collectShownBuildings(state, 'blue', shown, byFaction);
    expect(shown).toHaveLength(2);
    // Gone out of sight, but the player doesn't know.
    state.buildings = [];
    look(state);
    rememberBuildings(state);
    collectShownBuildings(state, 'blue', shown, byFaction);
    expect(shown.map(({ id }) => id)).toEqual([seen.id]);
  });

  it('are all that stand on the map, each once, with the fog hidden (AC-APP-006.4)', () => {
    const state = setUp();
    const byFaction: Record<Faction, Building[]> = { blue: [], red: [], green: [] };
    const turret = placeBuilding(state, 'gunTurret', 'blue', 5, 5, FINISHED);
    const seen = placeBuilding(state, 'barracks', 'red', 10, 5, FINISHED);
    const unseen = placeBuilding(state, 'barracks', 'red', 30, 5, FINISHED);
    look(state);
    rememberBuildings(state);
    const shown: ShownBuilding[] = [];
    collectShownBuildings(state, 'blue', shown, byFaction, true);
    expect(shown).toEqual([turret, seen, unseen]);
    expect(byFaction).toEqual({ blue: [turret], red: [seen, unseen], green: [] });
  });

  it('show the fuel an enemy had when they were last seen, and that of the player now', () => {
    const state = setUp();
    const own = placeBuilding(state, 'barracks', 'blue', 5, 2, FINISHED);
    placeBuilding(state, 'barracks', 'red', 20, 5, FINISHED);
    const scout = createUnit(state, 'harvester', 'blue', 17.5, 5.5);
    look(state);
    rememberBuildings(state);
    scout.x = 5.5;
    look(state);
    placeBuilding(state, 'fuelPlant', 'red', 30, 5, FINISHED);
    rememberBuildings(state);
    const now = { production: 100, need: 20, efficiency: 1 };
    const [enemy] = state.vision.blue.remembered;
    expect(shownFuel(own, now)).toBe(now);
    expect(enemy && shownFuel(enemy, now).efficiency).toBe(0);
  });
});
