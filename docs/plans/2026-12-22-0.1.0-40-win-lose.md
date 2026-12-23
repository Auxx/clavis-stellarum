# Plan #40: Mission goal, winning and losing

| Step | Depends on              | Implementer | Covers                                               |
| ---- | ----------------------- | ----------- | ---------------------------------------------------- |
| 6    | #32 #35 #36 #38 #39 #41 | Sonnet      | AC-MIS-001.4, REQ-MIS-003, REQ-MIS-005, AC-APP-004.1 |

The mission opens with its goal and ends with a result screen when the player
wins or loses.

## Files

- `src/game/mission-result.ts` - the outcome and the statistics
- `src/app/hud/mission-goal.ts` (with template and styles)
- `src/app/screens/result-screen.ts` (with template and styles)
- `src/game/scenarios/stress.ts`, `docs/architecture/non-functional.md`
- tests next to each file, and `e2e/result.spec.ts`

## Tasks

- [x] **1. Goal.** Component test: the mission starts paused with a short text:
      set up a camp, survive red's raids and destroy its camp centre
      (AC-MIS-001.4). Closing it starts the mission. _(My call: paused, so the
      player can read it.)_
- [x] **2. Winning.** Test that the mission is won on the tick red's last camp
      centre is destroyed (AC-MIS-003.1).
- [x] **3. Losing.** Test that the mission is lost when blue has no camp centre,
      finished or rising, no mobile camp, and no mobile camp in production
      (AC-MIS-003.2). Test that a mobile camp waiting in a queue but not started
      doesn't count. _(My call.)_ Record it in decisions.md. A camp centre that
      is still rising counts as a camp centre, so deploying doesn't lose the
      mission while it rises (D-18.2): `buildingsOf(state, faction, 'campCentre')`
      already includes it. Test that.
- [x] **4. Statistics.** Test that the mission counts the time taken and, for
      blue, units lost and enemy units destroyed (AC-MIS-003.3). Implement the
      counters in the mission state.
- [x] **5. Result screen.** Component test: when the mission ends it stops and
      shows the result, the time and the counts, with buttons to play again or
      return to the start screen (AC-MIS-003.3, 003.4). Implement it.
- [x] **6. Measure again.** Add buildings, harvesters, fog and a flare to the
      stress scenario from #22, keeping its 80 units. With the user, repeat the
      measurements from #22 on the Pixel 10 Pro and the desktop, since buildings
      and fog didn't exist then (AC-APP-004.1, 004.2, AC-APP-002.2). Record them
      in NF-4.1, and fix or plan what misses its target.
- [x] **7. Playtest.** With the user, play the whole mission on the Pixel 10 Pro
      and the desktop, and check a player who knows it can win in 10 to 20
      minutes (AC-MIS-005.1). Record the times and what felt wrong, and answer
      the questions in the
      [requirements](../requirements/README.md#questions-this-version-should-answer)
      that playing can answer.

## Results

- **Measurements:** the frame rates are in NF-4.1, and meet AC-APP-004.1. The tick times
  weren't noted.
- **Playtest:** on 2026-12-23 the user played the mission and it went well. The small
  issues found will get plans of their own. How long a win took wasn't noted, so
  AC-MIS-005.1 has no recorded time.
