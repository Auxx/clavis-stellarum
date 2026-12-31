import { ARTILLERY } from './artillery';
import { BONUSES_SCENARIO } from './bonuses';
import { BUILDINGS } from './buildings';
import { COMBAT, COMBAT_SHINSEI } from './combat';
import { ENDING_LOST, ENDING_WON } from './endings';
import { FUEL_RIG } from './fuel-rig';
import { GARDENS } from './gardens';
import { GOALS, LONG_GOALS } from './goals';
import { GREAT_FLARE } from './great-flare';
import { HEAD_OFFICE } from './head-office';
import { JUNGLE } from './jungle';
import { MECHS } from './mechs';
import { MOVEMENT } from './movement';
import { MUTATIONS_SCENARIO } from './mutations';
import { OPPONENT_HARVESTS } from './opponent-harvests';
import { OVERCHARGE } from './overcharge';
import { RADAR } from './radar';
import { RADAR_GUARDS } from './radar-guards';
import { OUTPOSTS, RAIDS } from './raids';
import { REPAIRS } from './repairs';
import type { Scenario } from './scenario';
import { SHELTER } from './shelter';
import { SHIELDS } from './shields';
import { SHINSEI_CITY } from './shinsei-city';
import { STRESS } from './stress';
import { UNIT_GALLERY } from './unit-gallery';
import { WALLS } from './walls';
import { WILDLIFE } from './wildlife';
import { WORKERS } from './workers';

/**
 * Scenarios for checking the game while building it, by name, beside the missions in `SCENARIOS`.
 * They are in the list that `?test` leads to (REQ-APP-008), in the development build and in previews
 * of pull requests (D-10.5), and are not part of the production build.
 */
export const DEV_SCENARIOS: Record<string, Scenario> = {
  [BUILDINGS.name]: BUILDINGS,
  [UNIT_GALLERY.name]: UNIT_GALLERY,
  [COMBAT.name]: COMBAT,
  [COMBAT_SHINSEI.name]: COMBAT_SHINSEI,
  [MECHS.name]: MECHS,
  [ARTILLERY.name]: ARTILLERY,
  [MUTATIONS_SCENARIO.name]: MUTATIONS_SCENARIO,
  [STRESS.name]: STRESS,
  [RAIDS.name]: RAIDS,
  [OUTPOSTS.name]: OUTPOSTS,
  [RADAR.name]: RADAR,
  [RADAR_GUARDS.name]: RADAR_GUARDS,
  [OVERCHARGE.name]: OVERCHARGE,
  [GREAT_FLARE.name]: GREAT_FLARE,
  [SHIELDS.name]: SHIELDS,
  [FUEL_RIG.name]: FUEL_RIG,
  [OPPONENT_HARVESTS.name]: OPPONENT_HARVESTS,
  [REPAIRS.name]: REPAIRS,
  [GOALS.name]: GOALS,
  [LONG_GOALS.name]: LONG_GOALS,
  [JUNGLE.name]: JUNGLE,
  [MOVEMENT.name]: MOVEMENT,
  [SHELTER.name]: SHELTER,
  [WALLS.name]: WALLS,
  [WILDLIFE.name]: WILDLIFE,
  [WORKERS.name]: WORKERS,
  [HEAD_OFFICE.name]: HEAD_OFFICE,
  [GARDENS.name]: GARDENS,
  [SHINSEI_CITY.name]: SHINSEI_CITY,
  [BONUSES_SCENARIO.name]: BONUSES_SCENARIO,
  [ENDING_WON.name]: ENDING_WON,
  [ENDING_LOST.name]: ENDING_LOST,
};
