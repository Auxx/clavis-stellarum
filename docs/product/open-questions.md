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
- Is 20 seconds enough for the last messages (D-34.8, AC-TUT-003.6)? At the reading time of
  AC-STO-002.4, those after the last goal take 23 seconds in mission 2 and 24 in mission 3, so the
  result cuts off the last one. 30 seconds would do, unless older messages still wait.

## Units

- What are the exact costs and strengths? The first guess is in
  [values.md](../requirements/values.md).

## Enemy AI

- In the full game, does the enemy play by the same rules as the player, or
  follow scripted raids? The first playable version uses a script.
- How do difficulty levels differ?

## Hub

- What are blue's research options? They are needed for 0.4.0.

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
