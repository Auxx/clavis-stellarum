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

- **AC-APP-002.1** The start screen shows the game's name and one button that
  starts the test mission.
- **AC-APP-002.2** The mission starts within 5 seconds of pressing the button on
  the reference phone (NF-4.2).

## REQ-APP-003 Screen layout

The map fills the screen, with the mission's controls on top of it.

- **AC-APP-003.1** The map resizes with the window and with the phone's
  orientation, without restarting the mission.
- **AC-APP-003.2** Everything is usable from 360 × 640 CSS pixels upwards, in
  portrait and landscape.
- **AC-APP-003.3** Substrate, water and fuel are always visible, with fuel shown
  as production against need.
- **AC-APP-003.4** Buttons are at least 44 × 44 CSS pixels and stay clear of the
  phone's notch and system bars.
- **AC-APP-003.5** Playing never scrolls, zooms or refreshes the web page
  itself.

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
- **AC-APP-005.5** Firing shows on the unit that fires: its weapon flashes, and a
  tank's gun recoils.
- **AC-APP-005.6** Vehicles leave tyre marks on the ground, and destroyed vehicles leave
  scorch marks. Both fade, and neither tells where an enemy is that the player hasn't
  seen.
