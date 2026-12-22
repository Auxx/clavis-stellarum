# Plan #24: Resources and fuel balance

| Step | Depends on | Implementer | Covers                                                     |
| ---- | ---------- | ----------- | ---------------------------------------------------------- |
| 4    | #1 #4      | Haiku       | REQ-ECO-001, AC-ECO-004.2, 004.3, 004.4, 004.6 (the rules) |

Each faction's stored substrate and water, and the fuel balance that decides how
fast fuelled buildings work. Plain functions with no buildings yet: they take a
list of what a faction owns.

## Out of scope

- Buildings themselves (#25), and the resource bar (#32).
- Flares (#35). The balance takes a production factor, which is 1 until then.

## Files

- `src/game/economy/resources.ts`
- `src/game/economy/fuel.ts`
- tests next to each file

## Tasks

- [x] **1. Starting amounts.** Test that each faction starts with the substrate
      and water in `VALUES` (AC-ECO-001.1). Add the resources to the mission
      state for both factions.
- [x] **2. Paying.** Test that `missingFor(resources, cost)` lists each resource
      that is short, that `spend` takes the full cost only when nothing is
      missing and changes nothing otherwise, and that `refund` gives it back
      (AC-ECO-001.2, 001.3). There is no upper limit (AC-ECO-001.4). Implement
      them.
- [x] **3. Fuel balance.** Test that `fuelBalance(buildings, productionFactor)`
      adds up production from finished fuel plants and need from finished
      fuelled buildings, and gives `efficiency` as production over need, at
      most 1 and exactly 1 with no need. With 60 for a need of 100 it is 0.6
      (AC-ECO-004.2, 004.3). Implement it.
- [x] **4. Turrets.** Test that `turretsActive` is false when less than half the
      need is covered, and true at exactly half (AC-ECO-004.4). Implement it.
- [x] **5. Both factions.** Test that red and blue are counted separately and by
      the same rules (AC-ECO-004.6).

## Notes

- Buildings that are not finished neither produce nor need fuel. _(My call.)_
  Recorded as D-7.7.
- `Faction` is in `src/game/faction.ts`, because the mission state needs it before
  units exist (#10).
- The balance takes one faction's buildings and doesn't know whose they are.
  AC-ECO-004.6 is only fully tested on real buildings, in #37.
