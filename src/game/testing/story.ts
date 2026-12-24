import { createMission, type MissionState } from '../mission';
import type { ScenarioBuilding, ScenarioUnit } from '../scenarios/scenario';
import { type MissionScript, SCRIPTS } from '../story/script';
import { ROWS } from './raid-setup';

interface StorySetup {
  units?: ScenarioUnit[];
  buildings?: ScenarioBuilding[];
  /** Whether each faction sees only what its units and buildings can see. */
  covered?: boolean;
}

/**
 * A mission on the open map of `ROWS` that follows a script, for tests. The script is put in
 * the list under the name `test`, in place of the one before. Never lost, unless it says so.
 */
export function missionWithScript(
  script: Partial<MissionScript> & Pick<MissionScript, 'goals'>,
  { units = [], buildings = [], covered = false }: StorySetup = {},
): MissionState {
  SCRIPTS['test'] = { lost: () => false, ...script };
  return createMission({
    scenario: {
      name: 'story',
      map: { name: 'story', rows: ROWS },
      units,
      buildings,
      uncovered: !covered,
      story: 'test',
    },
    seed: 1,
  });
}

/** The names of what happened in the last tick, in order. */
export function happenedNow(state: MissionState): string[] {
  return state.events.flatMap((event) => (event.type === 'happened' ? [event.name] : []));
}
