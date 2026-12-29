/** What the missions share in which Shinsei send a chimera (AC-WAR-006.9, AC-WAR-010.2). */
import type { MissionState } from '../mission';
import { mutate } from '../units/living';
import { VALUES } from '../values';
import { type Condition, type Trigger, unitSeen } from './triggers';

/** Those that came just now, which don't have their mutations yet. */
const newChimeras = ({ units }: MissionState) =>
  units.filter(({ type, living }) => type === 'chimera' && living?.mutations.length === 0);

/** Gives each chimera its mutations as it comes, however many there are. */
export const chimeraCame: Trigger = {
  name: 'chimeraCame',
  when: (state) => newChimeras(state).length > 0,
  until: () => true,
  then: (state) => {
    for (const unit of newChimeras(state)) {
      for (const mutation of VALUES.chimeraMutations) mutate(state, unit, mutation);
    }
  },
};

export const chimeraSeen: Condition = unitSeen(({ type }) => type === 'chimera');
