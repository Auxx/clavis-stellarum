import { ARRIVAL_FEE } from './arrival-fee';
import { BONUSES_SCENARIO } from './bonuses';
import { BUILDINGS } from './buildings';
import { COMBAT } from './combat';
import { COLLATERAL } from './collateral';
import { DARK_EDGE, DARK_EDGE_HARDER } from './dark-edge';
import { ENDING_LOST, ENDING_WON } from './endings';
import { FIRST_INSTALMENT } from './first-instalment';
import { FOUNDATION } from './foundation';
import { GOALS, LONG_GOALS } from './goals';
import { HOT_EDGE, HOT_EDGE_HARDER } from './hot-edge';
import { MOVEMENT } from './movement';
import { OUTPOSTS, RAIDS } from './raids';
import { REPAIRS } from './repairs';
import type { Scenario } from './scenario';
import { SHELTER } from './shelter';
import { STRESS } from './stress';
import { UNIT_GALLERY } from './unit-gallery';
import { WALLS } from './walls';
import { WILDLIFE } from './wildlife';

/**
 * Scenarios for checking the game while building it, by name. They are started
 * with `?scenario=name` in the development build and in previews of pull requests
 * (D-10.5), and are not part of the production build.
 */
export const DEV_SCENARIOS: Record<string, Scenario> = {
  // Missions of the campaign, to play them without changing the save.
  [ARRIVAL_FEE.name]: ARRIVAL_FEE,
  [FIRST_INSTALMENT.name]: FIRST_INSTALMENT,
  [FOUNDATION.name]: FOUNDATION,
  [HOT_EDGE.name]: HOT_EDGE,
  [HOT_EDGE_HARDER.name]: HOT_EDGE_HARDER,
  [DARK_EDGE.name]: DARK_EDGE,
  [DARK_EDGE_HARDER.name]: DARK_EDGE_HARDER,
  [COLLATERAL.name]: COLLATERAL,
  [BUILDINGS.name]: BUILDINGS,
  [UNIT_GALLERY.name]: UNIT_GALLERY,
  [COMBAT.name]: COMBAT,
  [STRESS.name]: STRESS,
  [RAIDS.name]: RAIDS,
  [OUTPOSTS.name]: OUTPOSTS,
  [REPAIRS.name]: REPAIRS,
  [GOALS.name]: GOALS,
  [LONG_GOALS.name]: LONG_GOALS,
  [MOVEMENT.name]: MOVEMENT,
  [SHELTER.name]: SHELTER,
  [WALLS.name]: WALLS,
  [WILDLIFE.name]: WILDLIFE,
  [BONUSES_SCENARIO.name]: BONUSES_SCENARIO,
  [ENDING_WON.name]: ENDING_WON,
  [ENDING_LOST.name]: ENDING_LOST,
};
