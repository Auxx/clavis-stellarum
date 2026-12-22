# Plan #1: Game values

| Step | Depends on | Implementer | Covers                                              |
| ---- | ---------- | ----------- | --------------------------------------------------- |
| 1    | -          | Haiku       | [values.md](../requirements/values.md), REQ-UNT-001 |

Every number in [values.md](../requirements/values.md) lives in one typed
module, so changing a number never means changing game logic.

## Out of scope

- Converting seconds to ticks. That belongs to the loop (#4).
- A panel for tuning values while playing (A-1.22).

## Files

- `src/game/values.ts`
- `src/game/values.spec.ts`

## Tasks

- [x] **1. Types.** Test that the unit types are exactly rifle infantry, rocket
      infantry, main tank, harvester and mobile camp, and the building types
      exactly the seven in REQ-BLD-002. Implement the string unions
      `UnitType`, `BuildingType` and `WeaponType`, and arrays listing them.
- [x] **2. Tables.** Test a few values from each table in values.md, for example
      main tank health 400, gun turret range 7, refinery size 3 × 2, first flare
      at 300 seconds and raid 3 at 540 seconds. Implement one exported `VALUES`
      object with `start`, `economy`, `units`, `buildings`, `construction`,
      `weapons`, `flares` and `raids`, typed so every unit and building type must have an entry.
- [x] **3. Consistency.** Test that the starting substrate pays for exactly one
      fuel plant, refinery, water pump, barracks and vehicle factory, as
      values.md says. Test that every damage multiplier is between 0 and 1, and
      that raid times increase.
- [x] **4. Names.** Check the names against the
      [glossary](../product/glossary.md), for example `fuelPlant`, not
      `powerPlant`.

## Notes

- Keep values.md's units: tiles, seconds and percentages written as fractions
  (`0.25`). A "None" cost is `0`; the gun turret's "None" against buildings is a
  multiplier of `0`.
- "Raid 5 and later" is a repeating rule: an interval of 150 seconds after the
  previous raid, with a fixed set of units.
- Export one object rather than many constants, so a tuning panel can change it
  later in one place.
