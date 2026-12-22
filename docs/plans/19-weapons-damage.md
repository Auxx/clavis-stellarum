# Plan #19: Weapons and damage

| Step | Depends on | Implementer | Covers                                  |
| ---- | ---------- | ----------- | --------------------------------------- |
| 3    | #1 #10     | Split       | REQ-UNT-005, AC-UNT-002.3, AC-UNT-004.5 |

Weapons fire at a steady rate, and damage depends on the weapon and on what it
hits. Short duels with no movement check that the matchups in REQ-UNT-005 come
out right.

**Split:** the main session writes the failing tests in tasks 1 to 3 and
commits them. A Sonnet subagent writes the code.

## Out of scope

- Choosing targets, chasing and orders (#20).
- Removing destroyed units (#21). The duels just stop when one side reaches
  zero.

## Files

- `src/game/combat/damage.ts`
- `src/game/combat/weapons.ts` - which unit has which weapon, and how often it fires
- `src/game/testing/duel.ts` - runs a fight between two groups standing in range
- tests next to each file

## Tasks

- [x] **1. Damage table.** Test that `damagePerShot(weapon, target)` follows the
      table in values.md for light armour, heavy armour and buildings, with the
      damage per second spread over the shots (AC-UNT-005.1). A damaged squad
      does as much damage as a full one (AC-UNT-002.3).
- [x] **2. No friendly fire.** Test that damage to a unit of the shooter's own
      faction is always 0 (AC-UNT-004.5).
- [x] **3. Matchups.** Using `duel`, test that one main tank beats one squad of
      rifle infantry, two squads of rocket infantry beat one main tank, and one
      squad of rifle infantry beats one squad of rocket infantry
      (AC-UNT-005.2 to 005.4). In a duel, each unit fires at the enemy it does
      most damage to.
- [x] **4.** Implement `weapons.ts`, `damage.ts` and the `duel` helper, which runs
      real ticks.

## Notes

- Time between shots: rifle infantry 0.5 s, rocket infantry 1.5 s, main tank
  1.0 s, gun turret 0.8 s. _(My call.)_ Add them to values.md.
- If someone changes a value and a matchup test fails, the test is right: the
  matchup is a requirement.
