# Plan #14: Moving units

| Step | Depends on  | Implementer | Covers                       |
| ---- | ----------- | ----------- | ---------------------------- |
| 2    | #10 #12 #13 | Main        | AC-UNT-003.1 to AC-UNT-003.6 |

Units follow paths at their speed, turn smoothly, spread out at the target,
never overlap when standing still and make way for each other.

## Out of scope

- Giving orders from the interface (#17). Tests call `orderMove` directly.
- Flow fields. If the gap test or the stress test (#22) shows A\* alone isn't
  good enough, #23 adds them.

## Files

- `src/game/units/movement.ts` - the movement system
- `src/game/units/order-move.ts` - gives a group a move order with spread-out targets
- `src/game/units/unit-sizes.ts` - radius and turn rate by unit type
- `src/game/units/movement.spec.ts`, `src/game/units/order-move.spec.ts`

## Tasks

- [ ] **1. Reaching the target.** Test, by running ticks, that a unit ordered to
      a place behind rocks gets there at its speed from `VALUES`
      (AC-UNT-003.1), and one ordered to an unreachable place stops at the
      nearest reachable one (AC-UNT-003.2). Implement path following and
      turning.
- [ ] **2. Spreading out.** Test that 8 units sent to one point end up around it,
      none overlapping (AC-UNT-003.3). Implement `orderMove(state, unitIds,
x, y)`, which gives each unit its own target on free tiles round the
      point, nearest first.
- [ ] **3. Not overlapping.** Test that units passing each other, or arriving at
      the same time, never stay overlapped once they stop. Implement
      separation between nearby units, using the spatial grid (#12).
- [ ] **4. Making way.** Test that a standing unit in a corridor moves aside for
      a moving unit of its own faction, and goes back afterwards if it had a
      place to hold (AC-UNT-003.6). Implement it.
- [ ] **5. Narrow gaps.** Test that 20 units sent through a gap two tiles wide
      all arrive within a set time (AC-UNT-003.4). Implement whatever it needs,
      for example waiting and a check for units stuck too long. If A\* can't do
      it, mark this test as an expected failure that names #23, finish this
      plan, and build #23 before #17.
- [ ] **6. Changed routes.** Test that a unit whose path is blocked by a new
      obstacle, or that could take a shorter way after one is removed, finds a
      new path when the blocked grid's version changes (AC-UNT-003.5).
      Implement it.
- [ ] **7. Benchmark.** Benchmark a tick with 40 units moving at once.

## Notes

- `tick` remembers every unit's previous position before anything else (#10).
  Movement must come after that. Test that after a tick that moves a unit, its
  previous position is where it was before the move.
- Angles are as `Math.atan2(dy, dx)` gives them, and the turret's angle is not
  relative to the hull (see `Unit`).
- Radius in tiles: infantry squad 0.4, main tank 0.45, harvester 0.5, mobile
  camp 0.6. _(My call.)_ Record them in values.md if they turn out to matter
  for balance.
- The spatial grid (#12) must stay out of `MissionState`, but systems only
  receive the state, so this plan has to decide how they get the grid.
- The grid holds copies of positions. Decide when in the tick to rebuild it.
- Grid queries return ids. Look units up by id without searching the whole list
  for each neighbour.
- Spread path searches over several ticks if a large group asks for paths at
  once.
- `findPath` (#13) works in whole tiles and gives only the turning points,
  without the start. It returns an empty path when there is nowhere nearer to
  go.
- Paths are made for a point, not for a unit's size. A leg can pass closer to a
  corner than the unit's radius, and a mobile camp (0.6) is wider than a gap of
  one tile. Decide whether units may overlap rock a little or are pushed away
  from it.
- Legs are checked from tile centre to tile centre. A unit that looks for a new
  path between two tiles starts off-centre, so its first leg can clip a corner.
- A unit standing on a blocked tile walks off it if a tile next to it is free. If
  none is, the path is empty, the same as when it has arrived.
- The slowest searches are those for unreachable targets, which visit every tile
  that can be reached. A group sent to one gives several in the same tick.
