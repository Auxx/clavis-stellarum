# Plan #30: Production queues

| Step | Depends on | Implementer | Covers                                                        |
| ---- | ---------- | ----------- | ------------------------------------------------------------- |
| 4    | #24 #25    | Sonnet      | AC-BLD-003.2, 003.3, 003.5, 003.6, AC-BLD-004.2, AC-ECO-004.3 |

Barracks and vehicle factories each have a queue of up to five units. Units are
paid for when queued, built at a speed that depends on fuel, and leave for a
gathering point.

## Out of scope

- The panel and setting the gathering point by hand (#31).

## Files

- `src/game/buildings/production.ts` - the production system and its commands
- `src/game/buildings/exit.ts` - where a finished unit leaves a building, reused by raids
- tests next to each file

## Tasks

- [ ] **1. Queueing.** Test that the `enqueue` command adds a unit the building
      can make, takes its full cost at once, and is refused when the queue
      holds five or the player can't afford it (AC-BLD-003.2, 003.3,
      AC-ECO-001.3). Barracks make infantry; vehicle factories make main tanks,
      harvesters and mobile camps (REQ-UNT-001). Implement it.
- [ ] **2. Cancelling.** Test that the `dequeue` command removes a unit and
      returns its full cost, also for the unit in progress (AC-BLD-003.3).
- [ ] **3. Progress.** Test that the first unit in the queue progresses by its
      build time, scaled by the fuel efficiency (AC-ECO-004.3), and that an
      unfinished building makes nothing. Implement it.
- [ ] **4. Leaving.** Test that a finished unit appears at the building's exit
      and moves to the gathering point, which starts just outside the exit
      (AC-BLD-003.5). Implement `exit.ts` and the `setRally` command.
- [ ] **5. Blocked exit.** Test that when the exit tiles are full the finished
      unit waits, and the queue doesn't advance until it leaves (AC-BLD-003.6).
- [ ] **6. Losing the building.** Test that the queue is lost with no refund when
      the building is destroyed (AC-BLD-004.2).
