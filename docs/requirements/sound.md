# Sound

> Status: **Draft**

New in 0.5.0 (D-11.7), based on D-48 and D-52.6. The sounds are in [src/sounds](../../src/sounds/). The volumes are in [settings.md](settings.md). Music, voices and constant sounds, such as engines, are not part of this version.

## REQ-SND-001 What makes a sound

- **AC-SND-001.1** These sounds play in a mission. The group is the slider that sets their volume (AC-SET-002.1).

  | When                                                                    | File                                                     | Group     |
  | ----------------------------------------------------------------------- | -------------------------------------------------------- | --------- |
  | A unit or gun turret fires, one sound for each shot                     | The one named after it                                   | Game      |
  | A vehicle, robot or building is hit by a shot                           | `hit`                                                    | Game      |
  | A vehicle or robot is destroyed                                         | `unitLost`                                               | Game      |
  | A building is destroyed                                                 | `buildingLost`                                           | Game      |
  | A nipper bites                                                          | `nipper`                                                 | Game      |
  | A slab strikes                                                          | `slab`                                                   | Game      |
  | Construction of one of the player's buildings begins                    | `construction`                                           | Game      |
  | One of the player's mobile camps deploys                                | `deploy`                                                 | Game      |
  | A flare begins                                                          | `flare`                                                  | Game      |
  | The player selects units                                                | `selectedInfantry`, `selectedVehicle` or `selectedRobot` | Game      |
  | The player orders units to move, or gives any other order but an attack | `move`                                                   | Interface |
  | The player orders units to attack                                       | `attack`                                                 | Interface |
  | An order, or the place for a building, is refused                       | `refused`                                                | Interface |

- **AC-SND-001.2** A selection plays one sound, however many units are in it: that of the kind there is most of: infantry, vehicles or robots. The repair bot and the arc bot are robots. Selecting a building is silent. _(My call.)_
- **AC-SND-001.3** Infantry and animals that are lost, and shots that hit them, make no sound of their own yet. _(My call.)_
- **AC-SND-001.4** Every button of the game, in and outside a mission, plays `button`, unless it gives an order. _(My call.)_
- **AC-SND-001.5** In implant tuning, each implant has its own tone, `implant1` to `implant6`, which plays when it lights up and when the player presses it. They belong to the interface.
- **AC-SND-001.6** New in 0.6.0, these sounds play in a mission too. _(My call.)_

  | When                                                                   | File           | Group |
  | ---------------------------------------------------------------------- | -------------- | ----- |
  | A walking mech fires                                                   | `mech`         | Game  |
  | A deployed mech fires                                                  | `deployedMech` | Game  |
  | Artillery fires                                                        | `artillery`    | Game  |
  | A shell lands, also where it hits nothing. Those it hits make no `hit` | `shell`        | Game  |
  | A mech begins to deploy, whoever it belongs to                         | `mechDeploy`   | Game  |
  | A tamed beast bites                                                    | `tamedBeast`   | Game  |
  | A chimera bites                                                        | `chimera`      | Game  |
  | An overcharge of the player's begins                                   | `overcharge`   | Game  |
  | A blackout of the player's begins                                      | `blackout`     | Game  |
  | A full capacitor bank explodes, instead of `buildingLost`              | `bankExploded` | Game  |

  The mech and the artillery count as a robot and a vehicle when they are selected. Augmented troopers sound like rifle infantry.
  An overcharge and a blackout are heard wherever the player looks, as a flare is.

- **AC-SND-001.7** New in 0.7.0, these sounds play in a mission too. _(My call.)_

  | When                                           | File          | Group |
  | ---------------------------------------------- | ------------- | ----- |
  | A shield stops a hit, instead of `hit`         | `shieldHit`   | Game  |
  | A shield goes dark                             | `shieldDown`  | Game  |
  | A shield that was dark comes back              | `shieldUp`    | Game  |
  | A group of workers goes over to the other side | `workersJoin` | Game  |
  | A fuel rig is finished and begins to drain     | `fuelRig`     | Game  |

  A shield carrier counts as a vehicle when it is selected, and workers as infantry. Several shields that go dark at once, as after an overcharge, are
  heard once, and so are several that come back at once.

- **AC-SND-001.8** New in 0.8.0, these sounds play in a mission too. _(My call.)_

  | When                                             | File             | Group |
  | ------------------------------------------------ | ---------------- | ----- |
  | A great flare begins, instead of `flare`         | `greatFlare`     | Game  |
  | The head office falls, instead of `buildingLost` | `headOfficeLost` | Game  |

  Both are heard wherever the player looks.

## REQ-SND-002 Notifications

They belong to the notifications group.

- **AC-SND-002.1** A new alert plays `alert`, a new warning `warning`, and each radio message `radio` when the person starts to speak. Other information is silent.
- **AC-SND-002.2** Alerts that come together play one sound: `alert` plays at most once in 2 seconds, and so does `warning`. _(The time: my call.)_
- **AC-SND-002.3** A notification that only changes, such as the countdown to a flare, plays nothing again.
- **AC-SND-002.4** A refused order plays only `refused`, although it also shows a warning. _(My call.)_
- **AC-SND-002.5** Conversations in the hub and briefings aren't by radio, and are silent. _(My call.)_

## REQ-SND-003 In battle

- **AC-SND-003.1** What happens at a place on the map is heard only when the player sees that place at that moment and it is on the screen. So sound never tells of an enemy that the player can't see. The fall of a head office is the one exception (AC-SND-001.8).
- **AC-SND-003.2** It comes from the left or the right as it is on the screen, and is quieter when the map is zoomed out farther than a mission starts with. _(Left and right: my call.)_
- **AC-SND-003.3** Shots, hits, bites and explosions vary a little in pitch and volume each time.
- **AC-SND-003.4** The same sound doesn't start twice within 60 milliseconds, and at most 24 sounds of the game group play at once. Beyond that, new ones are left out, except that an explosion takes the place of a shot. _(The numbers: my call.)_
- **AC-SND-003.5** While the mission is paused, nothing in the game group starts but the sounds of selecting, and the sample of its slider in the settings (AC-SET-002.2). What was playing rings out _(my call)_. Orders and buttons are still heard.
- **AC-SND-003.6** Sound changes nothing in the mission, which repeats exactly with or without it.
- **AC-SND-003.7** The performance targets of REQ-APP-004 still hold.

## REQ-SND-004 Playing them

- **AC-SND-004.1** Sound begins with the player's first press, because browsers don't allow it before. Nothing asks for it.
- **AC-SND-004.2** The sounds are loaded with the page and played without network requests after that (AC-APP-001.2). The game can be played before they are there, and also if they can't be loaded.
- **AC-SND-004.3** Nothing plays while the page is hidden. On an iPhone set to silent, the game stays silent. Android doesn't tell a web page, so there its media volume counts.
- **AC-SND-004.4** The volumes start at 80% for the game, 70% for the interface and 80% for notifications, as on the page on which the sounds were chosen. There, a slider at `v` percent multiplies a sound by `1.6 × (v / 100)²`, and a limiter keeps loud moments from distorting. _(My call.)_
- **AC-SND-004.5** Everything a sound tells is also on the screen.
