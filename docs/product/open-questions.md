# Open questions

> Status: **Draft**

This document lists what is not decided yet. When a question is answered, the
answer moves to [decisions.md](../architecture/decisions.md) or a requirement,
and the question is removed. Suggestions waiting for a yes or no are in
[game-design.md](game-design.md) under "Proposed".

## Story

- In which missions is the player's city attacked in the red and green
  campaigns?
- Is the tone serious, tongue-in-cheek or something else?
- Is the story also told during missions, or only in the hub?

## Missions

- Is there a skirmish mode as well as the campaigns?
- What are the goals of missions other than destroying a camp or a city?

## Units

- What are the exact costs and strengths? The first guess is in
  [values.md](../requirements/values.md).

## Buildings

- What happens when a building would close the last way between two parts of the
  map? Units on the smaller side are now moved to the larger side at once
  (D-18.3), which a player could use against an army. Suggestion: refuse such a
  place, unless it cuts off only a small pocket. Needed for plan #28.

## Enemy AI

- In the full game, does the enemy play by the same rules as the player, or
  follow scripted raids? The first playable version uses a script.
- How do difficulty levels differ?

## Saving

- Are saves automatic, in manual slots or both?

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
