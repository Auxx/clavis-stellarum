# Plan #34: Gun turrets and attacking buildings

| Step | Depends on  | Implementer | Covers                                                      |
| ---- | ----------- | ----------- | ----------------------------------------------------------- |
| 4    | #21 #24 #25 | Sonnet      | AC-ECO-004.4, AC-BLD-004.4, AC-CTL-002.1 (attack buildings) |

Gun turrets defend camps, and units can attack buildings.

## Files

- `src/game/combat/turrets.ts`
- `src/game/combat/attack.ts`, `src/game/combat/choose-target.ts`
- `src/app/input/order-for-target.ts`
- tests next to each file

## Tasks

- [x] **1. Turrets fire.** Test that a finished gun turret fires at enemy units in
      range, choosing targets like units do (AC-UNT-004.4), never at buildings,
      and not while it rises. Implement it.
- [x] **2. Turrets need fuel.** Test that turrets stop firing when less than half
      the fuel need is covered (AC-ECO-004.4), and start again when it is.
- [x] **3. Attacking buildings.** Test that a unit ordered to attack a building
      moves until the building's nearest edge is in range and fires until it
      is destroyed. Add the order for tapping an enemy building
      (REQ-CTL-002).
- [x] **4. On their own.** Test that units with no order fire at enemy buildings
      in range, but always prefer enemy units in range. _(My call.)_ Record it
      in decisions.md.
- [x] **5. Under attack.** Test that damage to one of the player's buildings
      raises the alert from #21, at most once every 10 seconds per building
      (AC-BLD-004.4).
