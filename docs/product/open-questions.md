# Open questions

> Status: **Draft**

This document lists what is not decided yet. When a question is answered, the
answer moves to [decisions.md](../architecture/decisions.md) or a requirement,
and the question is removed. Suggestions waiting for a yes or no are in
[game-design.md](game-design.md) under "Proposed".

## Missions

- Is there a skirmish mode as well as the campaigns?
- What are the goals of missions 10 and later? Those of missions 1 to 3 are in
  [tutorial.md](../requirements/tutorial.md), those of 4 and 5 in
  [encirclement.md](../requirements/encirclement.md), and those of 6 to 9 in [war.md](../requirements/war.md).

## Radio messages

- Can the player dismiss a radio message before its time is up, and how? AC-STO-002.4 allows it, and
  the next message then comes at once, but nothing on the screen does it yet.

## Sound

- Should a great flare take the place of a shot when 24 sounds play at once, as explosions do (AC-SND-003.4)? Now it is left out,
  as an ordinary flare is, and in Shock treatment a raid arrives at about the same time (AC-WAR-012.5). Nobody has met it yet
  (found with plan 0.8.0-07). Listen for it when plan 0.8.0-12 is played.

## Mission 3

- Should somebody on the radio say so when the player is given substrate because they have run out
  (D-34.24)? It would suit Penrose, but nothing is written yet.
- Is the second wave too hard for a new player? A script that trains infantry all the time and sends
  them out without care won, but lost 19 units.

## Units

- What are the exact costs and strengths? The first guess is in
  [values.md](../requirements/values.md).

- Should units that are ordered into a shelter together look for places in the shade first? Now they
  spread out round the place by distance alone, and in mission 1 one of the three usually stops
  just outside the shade and is hurt by the flare. An order onto the survey team is worse since the
  team is in the way (AC-TUT-002.6): most often all three stop in the open beside it, although the
  marks of the shade include its two tiles. Should those tiles be left out of the marks?

- Should large groups settle better when they attack? In 0.1.0, 80 units ordered to attack one target
  kept moving, and some stayed out of range. Groups of up to 60 settled. It hasn't been tried since.
- Is it fair that nippers which crowd round a harvester can hold it in place until they are gone or it
  is lost? Seen in mission 3.

## Hub

- When do the mini games get their large size (D-5.24)? Mission 9 keeps the medium one until this is decided.
- When does the debt office come? It was meant for 0.6.0 (D-11.7), but its research is for the sunlance, which comes in mission
  10 (D-5.23).

## Walls

- Should a line of walls under attack raise one alert? Now each wall raises its own, as any building
  does, so a tank that passes a line can fill the list.
- Should the map scroll when a line of walls is dragged to the edge of the screen? Now it doesn't, so
  on a phone the player has to move the map or zoom out first. Ten walls are 400 pixels long at the
  zoom a mission starts with, about the width of a phone.

## Playing time

- How long do missions 1 and 3 take a new player, and what is unclear to them? The times in
  [tutorial.md](../requirements/tutorial.md) are guesses. A script that knows what to do needed about
  3 minutes for mission 1 and 9 for mission 3, on 2026-12-24.
- How long does the harder version of The hot edge take a player, and is it hard enough? A script that knows
  what to do needed 14 minutes on 2026-12-25. The normal version is answered in D-41.10.
- How long do both versions of The dark edge take a player, and are they hard enough? A script that knows what
  to do needed 9½ minutes for the normal one and 10½ for the harder one on 2026-12-25, which is less than
  for The hot edge.
- How long does Collateral take a player, and is it hard enough? A script that knows what to do needed 11 minutes with
  five tanks on 2026-12-26, lost with two, and let the tower drop to a quarter of its health with four.
- How long does The big strike take a player, with one fuel rig and with three, and is either clearly better? A script that
  knows what to do needed 24 and 12 minutes on 2026-12-29 (D-58.54), and a mission should take 15 to 20 (AC-WAR-005.5).
- Is 20 to 25 minutes too long for Through the gardens on a phone? A mission in progress isn't saved (NF-3.4), and the reference phone gets warm (NF-4.1).
- How many fuel plants does Shinsei's city need in Through the gardens? AC-WAR-013.10 wants its turrets to stop in a flare once one of six plants is lost. That holds only while everything stands: with the
  three clinics of the gardens gone, 430 fuel is needed, and with their turrets gone too, 290. A flare with five plants leaves 250, which is enough for either (AC-ECO-004.4). The radar goes on too, because five plants make 500
  without a flare. Fewer plants would do it, or gardens that don't count (found with plan 0.8.0-11; plan 0.8.0-13 has to answer it).
- How long does Shock treatment take a player, and is it hard enough? A script that knows what to do needs 11 minutes with the first great flare and 15 with the second (D-60.29), and loses about half of its 12 main tanks. Is the length of a great flare enough for a player?
- Is an overcharge too easy to get in The big strike? With three fuel rigs a capacitor bank is full again after 14 seconds (D-58.55). A
  larger bank would change every mission.

## Enemy AI

- In the full game, does the enemy play by the same rules as the player, or
  follow scripted raids? The first playable version uses a script.
- How do difficulty levels differ?

## Testing

- How is the game tested on iOS, with nobody on the team owning an Apple
  device? Options are a device cloud such as BrowserStack, or players who test
  preview builds (NF-1.5). The instructions for installing in Safari (AC-OFF-003.2) need it too.

- Does the game pause when its window loses the focus (D-29.6) on Windows, and in Firefox and Safari?
  It was only checked by hand in Chromium on Linux.
- Does the player get the message that the game can't save (AC-SAV-001.5) in a private window of
  Firefox? Only a browser that was made to refuse was tried.
- Do zooming and panning over Shinsei's city stay within NF-4.4 on a computer with a graphics card, and at the target of
  AC-WAR-011.12 on the reference phone? Without a graphics card, the longest frame was 183 ms, against 150 ms in Short supply, on
  2026-12-30, and it was as long with the houses taken out. Run `npm run e2e -- --grep @perf --headed`, and play "shinseiCity" on the phone.

## Answered for the first playable version only

These have an answer to try out. Playing it should tell us whether to keep it.

| Question                                 | Answer to try                                  | Where       |
| ---------------------------------------- | ---------------------------------------------- | ----------- |
| How long is a mission?                   | 10 to 20 minutes                               | REQ-MIS-005 |
| How does the player win or lose?         | By destroying or losing the camp centre        | REQ-MIS-003 |
| Are maps made by hand or generated?      | By hand                                        | REQ-MAP-001 |
| Is there fog?                            | Yes. Terrain stays revealed, enemy units don't | REQ-MAP-003 |
| Is there one training queue or several?  | One per production building                    | REQ-BLD-003 |
| Are infantry controlled one by one?      | No, as squads of four on every device          | REQ-UNT-002 |
| Can the player give orders while paused? | Yes                                            | REQ-MIS-004 |
