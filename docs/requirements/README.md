# Requirements

> Status: **Draft**

These requirements describe the **first playable version** (D-11.1): one test
mission that proves the controls, pathfinding, performance and basic feel of the
battles before more content is made. It is based on mission 3, "Foundation", of
the [Hartmann-Valois campaign](../product/campaigns/hartmann-valois.md), but it
is a test and not the final mission.

The player leads Hartmann-Valois (blue) against a small El Mandato (red) camp.

Requirements are numbered **REQ-AREA-NNN** and their acceptance criteria
**AC-AREA-NNN.N**. Numbers are never reused. Rules marked _(My call.)_ were
decided while writing and not explicitly confirmed; they can be revisited
cheaply.

## Documents

| File                         | Area | Covers                                          |
| ---------------------------- | ---- | ----------------------------------------------- |
| [app.md](app.md)             | APP  | Starting, screen, devices and performance       |
| [map.md](map.md)             | MAP  | The map, camera and what the player can see     |
| [controls.md](controls.md)   | CTL  | Selecting and giving orders by mouse and touch  |
| [economy.md](economy.md)     | ECO  | Substrate, water, fuel and flares               |
| [buildings.md](buildings.md) | BLD  | Camps, construction and production              |
| [units.md](units.md)         | UNT  | Units, movement and combat                      |
| [mission.md](mission.md)     | MIS  | The enemy, winning, losing and pausing          |
| [values.md](values.md)       |      | Costs, strengths and timings to start balancing |

## What is included

- **Units:** rifle infantry, rocket infantry, main tank, harvester, mobile camp.
- **Mission buildings:** camp centre, fuel plant, substrate refinery, water
  pump, barracks, vehicle factory, gun turret.
- **Events:** flares.

## What is left out

These are in the design but not in this version. Don't build them yet, and don't
add placeholders for them.

- The city hub, research, mini games, story and dialogue.
- Saving, offline use and installing the app. A-1.13 keeps saving possible.
- Shinsei Biotech, unique units and buildings, overcharging and mutation.
- Mech, repair bot, scout vehicle, artillery, radar and wall.
- Wildlife and storms.
- Repairing, selling or hijacking buildings.
- Attack-move, patrols, unit groups and waypoints.
- Sound and music.

## Suggested build order

Each step can be tried on a desktop and a phone before the next one starts. _(My
call.)_ Each step is broken down into small plans, listed in
the [index of 0.1.0](../plans/2026-12-22-0.1.0-index.md).

1. The map, camera and frame counter: REQ-APP-001 to 004, REQ-MAP-001 and 002.
2. Units that can be selected and moved: REQ-CTL, REQ-UNT-001 to 003.
3. Combat: REQ-UNT-004 to 006.
4. Camps, resources and production: REQ-ECO-001 to 004, REQ-BLD.
5. Flares and limited vision: REQ-ECO-005, REQ-MAP-003.
6. The enemy, winning and losing: REQ-MIS.

## Questions this version should answer

- Are selecting, moving and fighting comfortable on a phone?
- Does a phone keep up with the number of units we want?
- Is a mission of about 15 minutes the right length for a phone?
- Is infantry readable and useful as squads?
- Do the three resources give the player interesting choices?
- Do flares feel fair?
