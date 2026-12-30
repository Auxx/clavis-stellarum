# App

> Status: **Draft**

## REQ-APP-001 Runs in the browser

The game runs in current desktop and mobile browsers without installing
anything. Based on D-1.4, D-1.5 and NF-1.1.

- **AC-APP-001.1** The game loads and is playable in the current versions of
  Chrome, Firefox, Edge and Safari on desktop, Chrome on Android and Safari on
  iOS.
- **AC-APP-001.2** Once the page has loaded, playing makes no network requests.

## REQ-APP-002 Start screen

Opening the game shows a start screen instead of going straight into battle.
_(My call.)_

- **AC-APP-002.1** The start screen shows the game's name and the choices of
  REQ-SAV-002.
- **AC-APP-002.2** The mission starts within 5 seconds of pressing the button on
  the reference phone (NF-4.2).
- **AC-APP-002.3** A "Full screen" button switches the browser to full screen, and
  back when pressed again. Full screen lasts into the mission. The button is not
  shown in a browser that has no full screen for web pages (D-35.14). _(Until 0.4.0. Replaced by
  REQ-SET-003.)_

## REQ-APP-003 Screen layout

The map fills the screen, with the mission's controls on top of it.

- **AC-APP-003.1** The map resizes with the window and with the phone's
  orientation, without restarting the mission.
- **AC-APP-003.2** Everything is usable from 360 × 640 CSS pixels upwards, in
  portrait and landscape.
- **AC-APP-003.3** Substrate, water and fuel are always visible, with fuel shown
  as production against need.
- **AC-APP-003.4** Buttons are at least 44 × 44 CSS pixels and stay clear of the
  phone's notch and system bars. The units in the training queue are
  36 pixels high (D-35.11), and goals 32 to 36 (D-35.10).
- **AC-APP-003.5** Playing never scrolls, zooms or refreshes the web page
  itself.
- **AC-APP-003.6** Where the buttons of a dialog are side by side, the negative action is on the left, the
  positive one on the right, and a neutral one between them. D-52.1 to D-52.3 say which is which.
- **AC-APP-003.7** A double press on a button that asks a question never answers it with yes. _(My call.)_

## REQ-APP-004 Performance

The game stays smooth with as many units as the design expects. The number
follows the proposed army size of up to 40 units per faction. _(My call.)_

- **AC-APP-004.1** With 80 units on the map, 40 of them moving and 20 fighting,
  the game averages at least 30 frames per second on the reference phone and 60
  on the reference desktop (NF-4.2).
- **AC-APP-004.2** Under that load, game logic never falls behind real time for
  longer than a second.
- **AC-APP-004.3** A hidden setting shows the frame rate, the time spent on game
  logic and the number of units.
- **AC-APP-004.4** The load in AC-APP-004.1 can be started directly, without
  playing up to it.
- **AC-APP-004.5** On phones and tablets a mission draws at most 60 frames per second, also on a
  faster screen, so that the device stays cooler. They are evenly spaced, so a screen with
  90 gets 45. _(My call.)_

## REQ-APP-005 Look

The game follows the vector art style in D-9 and the
[art set](../../prototypes/art-set/).

- **AC-APP-005.1** Units and buildings are drawn by code, with no image files.
- **AC-APP-005.2** Every unit and building type can be told apart at the default
  zoom on a phone.
- **AC-APP-005.3** Friend and enemy can be told apart without relying on colour
  alone, for example by the shape of the health bar or a marker.
- **AC-APP-005.4** Units are animated while they move: soldiers walk, and tracks and
  wheels turn at the speed of the vehicle. Units that stand still don't move their
  legs, tracks or wheels.
- **AC-APP-005.5** Firing shows on the unit that fires: its weapon flashes, a
  tank's gun recoils, and artillery is thrown back.
- **AC-APP-005.6** Vehicles leave tyre marks on the ground, and destroyed vehicles leave
  scorch marks. Both fade, and neither tells where an enemy is that the player hasn't
  seen. A tyre mark stays unchanged for the first 75% of its life, and fades in the last 25%.
- **AC-APP-005.7** A nipper that bites and a slab that hits snap forward, and so do a tamed beast and a
  chimera that bite, so that they can be told from animals that only stand there.
- **AC-APP-005.8** The gun of a gun turret turns to what the turret fires at.
- **AC-APP-005.9** The crystals in the bed of a harvester show its load: none when it is empty, one more for
  each full sixth, and six when it is full.
- **AC-APP-005.10** The bed of a harvester pulses slightly while it gathers or unloads, and not while it
  drives, waits or stands.
- **AC-APP-005.11** Fuel plants and water pumps are animated while they work, slower when a flare or a lack of
  fuel slows them, and not at all when they are stopped or still rising. So is a radar, which never works
  slowly (AC-RAD-001.3). The drill of a fuel rig turns until the deposit is empty (AC-BLD-010.3).
- **AC-APP-005.12** The animations of AC-APP-005.10 and 005.11 stand still while the mission is paused, and for
  a device that asks for less motion. An enemy's building that the player doesn't see now stands still too.

## REQ-APP-006 Debug tools

Tools for play testing, in the same hidden setting as AC-APP-004.3. They are for whoever
tests the game, not for players. Based on D-31.

- **AC-APP-006.1** The debug overlay has sections that open and close. It is usable from
  360 × 640 CSS pixels upwards, and what is set in it is kept when the mission restarts.
- **AC-APP-006.2** Two buttons add 1,000 substrate and 1,000 water to what the player has.
- **AC-APP-006.3** A toggle outlines how far everything that is selected sees, in green, and
  how far its weapon reaches, in red. The red outline is drawn 2 pixels smaller at every zoom,
  so that both show when the ranges are the same. A second red outline shows how near artillery can fire.
- **AC-APP-006.4** A toggle hides the fog and shows everything on the map. It changes only what
  is drawn: units, raids and orders behave as they do with the fog.
- **AC-APP-006.5** A list shows the raids on their way and the next ones, with their units,
  their route and the time until they start, or what the timer is waiting for.
- **AC-APP-006.6** A button beside each raid in the list that hasn't started sends its units
  at once. The raids that were due still come at their own times.
- **AC-APP-006.7** A slider for each selected type with a weapon changes how far that weapon
  reaches, for both sides, at once. A button copies the ranges as text, and another one puts
  the starting values back.
- **AC-APP-006.8** The mission can run at a quarter, half, normal, double and four times its
  speed. What happens in it doesn't depend on the speed.

## REQ-APP-007 Languages

The game can be translated without changing its code. English is the only language so far (D-38.1).

- **AC-APP-007.1** Everything the player reads or a screen reader says comes from the files of the
  chosen language, dialogue and text painted on the canvas included. The debug tools and development
  scenarios are left out (D-38.6).
- **AC-APP-007.2** The first screen shows only once its text is loaded. The player never sees the key of
  a text.
- **AC-APP-007.3** A text with a number in it has the right form for that number, such as "1 flare" and
  "2 flares". Numbers are written as in the chosen language.
- **AC-APP-007.4** A save made in one language can be continued in another.

## REQ-APP-008 Play tests

A way to start any mission at once, for whoever tests the game. Based on D-45.

- **AC-APP-008.1** The start screen has the "Practice battle" button only when the address has the
  `test` parameter, as in `/?test`. It can be combined with `debug` (AC-APP-004.3).
- **AC-APP-008.2** The button replaces the choices with a list of the practice battle, every mission
  that can be played, with the harder versions, and the development scenarios. The real site has no
  development scenarios (D-10.5).
- **AC-APP-008.3** Choosing one starts it at once, or from 0.5.0 on after the dialog of REQ-APP-010, without a briefing and without the text of
  AC-MIS-001.4, also when it is restarted.
- **AC-APP-008.4** A "Back" button returns to the choices of the start screen. It stays in view while
  the list scrolls.

## REQ-APP-009 Artwork screen

A screen to judge the artwork by eye, for whoever tests the game. Based on D-46.

- **AC-APP-009.1** The start screen has an "Artwork" button only when the address has the `test`
  parameter (AC-APP-008.1). It opens the screen, and "Back" there returns to the start screen.
- **AC-APP-009.2** The screen shows a map of open ground with every unit and finished building in the
  colours of every faction, every animal, a nest, thicket, and every large object and prop. The slab is there
  calm and standing. The buildings of the central city are there in blue only,
  because only the player has them, and workers in blue and green only (AC-UNT-018.2). The head office is there in
  green only, with its ruin.
- **AC-APP-009.3** The name of each is below it, at the same size at every zoom.
- **AC-APP-009.4** Everything stands still. Buildings look as they do with enough fuel, and nothing has
  the mark of an enemy.
- **AC-APP-009.5** The view moves and zooms as in a mission (REQ-MAP-002). It opens with the full width
  of the grid in view, and on a wide screen with all of it.
- **AC-APP-009.6** A button switches the ground between that of most maps, that of maps near the dark
  side (AC-ENC-003.2) and that of a jungle (AC-MAP-005.1).

## REQ-APP-010 The state of a play test

New in 0.5.0. A mission started from the list of play tests can be played with what a player would have by
then. Based on D-45.5. _(The details: my call.)_

- **AC-APP-010.1** Choosing a mission from mission 3 on opens a dialog, with "Start" and "Cancel". Missions 1 and 2,
  the practice battle and the development scenarios start at once, because there is nothing to choose.
- **AC-APP-010.2** The dialog offers the research, the finished hub building and the mini game boost that a campaign
  can have in that mission, by the rules of REQ-HUB-005 to 008:

  | Mission | Research                                                  | Hub building | Boost                                       |
  | ------- | --------------------------------------------------------- | ------------ | ------------------------------------------- |
  | 3       | One of flare protection and stronger walls                | None         | None                                        |
  | 4       | Both                                                      | None         | Supply hack                                 |
  | 5       | Both, and one of the two options of the finished building | One of three | Supply hack, or the finished building's own |

  The harder versions of The hot edge and The dark edge count as mission 5.

- **AC-APP-010.3** Everything can also be left out, as a player may skip it. What isn't possible together can't be
  chosen together.
- **AC-APP-010.4** The dialog opens with the research that needs no building, as much of it as fits, and with no building and no boost. After that it opens with
  what was chosen last for that mission, until the page is loaded again.
- **AC-APP-010.5** The mission starts with exactly what was chosen, also when it is restarted.
- **AC-APP-010.6** None of it changes the save (AC-SAV-002.4).
- **AC-APP-010.7** From 0.6.0 on, mission 6 (Hostile takeover, Run on the bank and the harder Collateral) offers up to four
  research options, up to two finished hub buildings or one with its upgrade, and the boost of any of them. The bar is one of the buildings, but its upgrade isn't offered
  (D-45.7).
- **AC-APP-010.8** From 0.7.0 on, a mission counts as the earliest one that it can be (AC-WAR-005.6). Mission 7 offers up to five research options
  and three finished builds, and mission 8 up to six and four, where a build is a building or an upgrade. For the harder Run on the bank it is one build
  fewer, because the first attack, which was turned down, damaged one. That also leaves four research options, because the
  damaged building's research isn't offered. Damage itself can't be chosen. _(My call.)_
- **AC-APP-010.9** From 0.8.0 on, mission 9 offers up to seven research options and five finished builds. _(My call.)_
