import { signal } from '@angular/core';
import { VALUES } from '../../game/values';
import type { GoalView } from './hud-state';

/**
 * The goals in the list on the screen: the current ones, and each that is done for a few seconds
 * more (AC-STO-003.4). It belongs to the interface, so it runs on real time. The signal changes
 * only when the list does, not every frame (A-1.11).
 */
export class ShownGoals {
  readonly current = signal<readonly GoalView[]>([]);
  /** How long each goal that is done has been shown, by its id. */
  private readonly ages = new Map<string, number>();
  private goals: readonly GoalView[] = [];

  /**
   * Call once per frame, with all goals so far and the time since the frame before, which is
   * nothing while the game waits.
   */
  update(goals: readonly GoalView[], elapsedMs: number): void {
    const limit = VALUES.story.goalDoneShown * 1000;
    let changed = goals !== this.goals;
    this.goals = goals;
    for (const [id, age] of this.ages) {
      if (age >= limit) continue;
      this.ages.set(id, age + elapsedMs);
      changed ||= age + elapsedMs >= limit;
    }
    if (!changed) return;
    for (const { id, done } of goals) if (done && !this.ages.has(id)) this.ages.set(id, 0);
    this.current.set(goals.filter(({ id }) => (this.ages.get(id) ?? 0) < limit));
  }
}
