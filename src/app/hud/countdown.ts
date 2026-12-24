import { TICK_RATE } from '../../game/clock';

/** Mission time as minutes and seconds. A second that has started counts as a whole one. */
export function countdown(ticks: number): string {
  const seconds = Math.ceil(ticks / TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
