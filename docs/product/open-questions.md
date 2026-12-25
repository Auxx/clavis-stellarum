# Open questions

> Status: **Draft**

This document lists what is not decided yet. When a question is answered, the
answer moves to [decisions.md](../architecture/decisions.md) or a requirement,
and the question is removed. Suggestions waiting for a yes or no are in
[game-design.md](game-design.md) under "Proposed".

## Missions

- Is there a skirmish mode as well as the campaigns?
- What are the goals of missions 4 and later? Those of missions 1 to 3 are in
  [tutorial.md](../requirements/tutorial.md).

## Radio messages

- Can the player dismiss a radio message before its time is up, and how? AC-STO-002.4 allows it, and
  the next message then comes at once, but nothing on the screen does it yet.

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

## Walls

- Should a line of walls under attack raise one alert? Now each wall raises its own, as any building
  does, so a tank that passes a line can fill the list.
- Should the map scroll when a line of walls is dragged to the edge of the screen? Now it doesn't, so
  on a phone the player has to move the map or zoom out first. Ten walls are 400 pixels long at the
  zoom a mission starts with, about the width of a phone.

## Enemy AI

- In the full game, does the enemy play by the same rules as the player, or
  follow scripted raids? The first playable version uses a script.
- How do difficulty levels differ?

## Hub

- What do the clinic, the workshop and the market each let blue research? The first two options, which
  need no building, are in D-5.11. The others are needed for 0.4.0.
- What about a campaign saved in 0.3.0 after mission 2 or 3, which had no research yet? It could
  offer the missed research at the next visit, or go on without it.

## Testing

- How is the game tested on iOS, with nobody on the team owning an Apple
  device? Options are a device cloud such as BrowserStack, or players who test
  preview builds (NF-1.5).

## Answered for the first playable version only

These have an answer to try out. Playing it should tell us whether to keep it.

| Question                                 | Answer to try                                  | Where       |
| ---------------------------------------- | ---------------------------------------------- | ----------- |
| How long is a mission?                   | 10 to 20 minutes                               | REQ-MIS-005 |
| How does the player win or lose?         | By destroying or losing the camp centre        | REQ-MIS-003 |
| Are maps made by hand or generated?      | By hand                                        | REQ-MAP-001 |
| Is there fog of war?                     | Yes. Terrain stays revealed, enemy units don't | REQ-MAP-003 |
| Is there one build queue or several?     | One per production building                    | REQ-BLD-003 |
| Are infantry controlled one by one?      | No, as squads of four on every device          | REQ-UNT-002 |
| Can the player give orders while paused? | Yes                                            | REQ-MIS-004 |
