# Requirements

> Status: **Draft**

These requirements describe several versions, and what 0.4.0 adds (D-11.6):

- **0.1.0, the first playable version** (D-11.1), with the fixes of 0.2.0: one battle that proves the
  controls, pathfinding, performance and basic feel. The player leads Hartmann-Valois (blue) against
  a small El Mandato (red) camp. It stays as the **practice battle**.
- **0.3.0, the Hartmann-Valois tutorial** (D-11.4): missions 1 to 3 of the
  [campaign](../product/campaigns/hartmann-valois.md) as a story, with a first hub, wildlife and
  saving.
- **0.5.0**, which polishes what is there (D-11.7). It adds sound (REQ-SND), the settings (REQ-SET), the radar
  (REQ-RAD), offline use and installing (REQ-OFF), saves in files (REQ-SAV-003), and the state of play tests (REQ-APP-010).
- **0.6.0**, in which Shinsei Biotech arrives and mission 6 is played (D-11.9). It adds the missions (REQ-WAR), Shinsei's units and
  how they heal and mutate (REQ-UNT-013 to 016), the mech and artillery (REQ-UNT-011 and 012), the capacitor bank and gene clinic
  (REQ-BLD-008 and 009), the jungle (REQ-MAP-005), and in the hub upgrades, the bar and damage (REQ-HUB-010 to 012).
- **0.7.0**, the rest of the war with Shinsei before the attack on its city (D-11.10). It adds missions 7 and 8 (REQ-WAR-005 to 010), the shield carrier
  (REQ-UNT-017), workers (REQ-UNT-018), the fuel rig (REQ-BLD-010) and rebuilding in the hub (REQ-HUB-013).
- **0.8.0**, the end of Shinsei Biotech (D-11.11). It adds mission 9 with two ways to attack the city (REQ-WAR-011 to 013), the head office (REQ-BLD-011), great
  flares (REQ-ECO-007) and a radar for the opponent (REQ-RAD-005).

Requirements are numbered **REQ-AREA-NNN** and their acceptance criteria
**AC-AREA-NNN.N**. Numbers are never reused. Rules marked _(My call.)_ were
decided while writing and not explicitly confirmed; they can be revisited
cheaply.

## Documents

| File                               | Area | Covers                                              |
| ---------------------------------- | ---- | --------------------------------------------------- |
| [app.md](app.md)                   | APP  | Starting, screen, devices and performance           |
| [map.md](map.md)                   | MAP  | The map, camera and what the player can see         |
| [controls.md](controls.md)         | CTL  | Selecting and giving orders by mouse and touch      |
| [economy.md](economy.md)           | ECO  | Substrate, water, fuel and flares                   |
| [buildings.md](buildings.md)       | BLD  | Camps, construction and production                  |
| [units.md](units.md)               | UNT  | Units, movement and combat                          |
| [mission.md](mission.md)           | MIS  | The enemy, winning, losing and pausing              |
| [tutorial.md](tutorial.md)         | TUT  | The three tutorial missions and the practice battle |
| [encirclement.md](encirclement.md) | ENC  | Missions 4 and 5                                    |
| [war.md](war.md)                   | WAR  | Missions 6 to 9, the war with Shinsei Biotech       |
| [story.md](story.md)               | STO  | The campaign, radio messages, goals and statements  |
| [hub.md](hub.md)                   | HUB  | The first version of the hub                        |
| [wildlife.md](wildlife.md)         | WLD  | Nippers, slabs and nests                            |
| [saving.md](saving.md)             | SAV  | Saving and the start screen                         |
| [radar.md](radar.md)               | RAD  | The radar, its minimap and earlier flare warnings   |
| [offline.md](offline.md)           | OFF  | Offline use, new versions and installing            |
| [settings.md](settings.md)         | SET  | Volumes, full screen and resolution                 |
| [sound.md](sound.md)               | SND  | Which sounds play, and when                         |
| [values.md](values.md)             |      | Costs, strengths and timings to start balancing     |

## What is included

In 0.1.0 and 0.2.0:

- **Units:** rifle infantry, rocket infantry, main tank, harvester, mobile camp.
- **Mission buildings:** camp centre, fuel plant, substrate refinery, water
  pump, barracks, vehicle factory, gun turret.
- **Events:** flares.

New in 0.3.0:

- **Missions:** Arrival fee, First instalment and Foundation, with goals and radio messages.
- **Units and buildings:** scout vehicle, repair bot and wall.
- **Wildlife:** nippers and slabs.
- **Flares:** they damage light units in the open, and shelter protects them.
- **Around the missions:** the hub with its people, briefings, statements and saving.

## What is left out

These are in the design but not in 0.3.0. Don't build them yet, and don't
add placeholders for them.

- Research, build mode, hub buildings and mini games. They are planned for 0.4.0 (D-11.6). Their
  requirements are REQ-HUB-005 to 009, REQ-ENC, REQ-UNT-009 and 010, REQ-BLD-007 and, for
  translations, REQ-APP-007.
- Missions 4 to 12, and the other two campaigns. Missions 4 and 5 are planned for 0.4.0, mission 6 for 0.6.0, and
  missions 7 and 8 for 0.7.0, and mission 9 for 0.8.0.
- Offline use, installing the app, and exporting saves. They are planned for 0.5.0 (D-11.7).
- Shinsei Biotech, unique units and buildings, overcharging and mutation. They are planned for 0.6.0, and the shield carrier for
  0.7.0, but not the sunlance and El Mandato's unique units.
- Mech and artillery, which are planned for 0.6.0. The radar is planned for 0.5.0 (D-11.7).
- Storms, and nests that can be destroyed.
- Selling buildings, and hijacking them, which is planned for 0.4.0.
- Attack-move, patrols, unit groups and waypoints.
- Music and voices. Sound effects are planned for 0.5.0 (D-48).

## Build order of 0.1.0

Each step can be tried on a desktop and a phone before the next one starts. _(My
call.)_

1. The map, camera and frame counter: REQ-APP-001 to 004, REQ-MAP-001 and 002.
2. Units that can be selected and moved: REQ-CTL, REQ-UNT-001 to 003.
3. Combat: REQ-UNT-004 to 006.
4. Camps, resources and production: REQ-ECO-001 to 004, REQ-BLD.
5. Flares and limited vision: REQ-ECO-005, REQ-MAP-003.
6. The enemy, winning and losing: REQ-MIS.

## Questions 0.1.0 should answer

- Are selecting, moving and fighting comfortable on a phone?
- Does a phone keep up with the number of units we want?
- Is a mission of about 15 minutes the right length for a phone?
- Is infantry readable and useful as squads?
- Do the three resources give the player interesting choices?
- Do flares feel fair?

## Questions 0.3.0 should answer

- Does a player who has never played a real-time strategy game get through all three missions?
- Are radio messages read during a battle, or missed?
- Do players talk to people in the hub, and want to know how the story goes on?
- Does shelter make flares more interesting, or only slower?
- Is the statement funny the third time?
