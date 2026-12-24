# Hub

> Status: **Draft**

The first version of the central city, based on D-5.1, D-5.10 and D-11.4. The
[prototype](../../prototypes/tutorial/) shows how it looks and works.

## REQ-HUB-001 The screen

- **AC-HUB-001.1** The hub is one view of a part of the central city, from a high floor and at an
  angle, in the game's own flat vector style. It has depth: nearer things cover farther ones, and
  the distance is hazy. No people are drawn in it (D-32.5). It is not a map with a camera.
- **AC-HUB-001.2** It shows the player's debt, both as a number and on the board on the Dispatch tower.
- **AC-HUB-001.3** It is usable from 360 × 640 CSS pixels upwards, in portrait and landscape, by touch,
  by mouse and by keyboard.
- **AC-HUB-001.4** From it, the player can go back to the start screen.
- **AC-HUB-001.5** Its buttons and colours follow the rules of the HUD (D-35.1, D-35.3), where the
  prototype differs from them.
- **AC-HUB-001.6** On a screen too narrow for the whole view, it scrolls sideways by touch, by dragging
  and with two arrow buttons. An arrow has a mark while a place that way, outside the screen, has a
  new conversation. Reaching a place with the keyboard scrolls to it.
- **AC-HUB-001.7** Small things in the view move, such as a tram, steam and the fan of the air plant.
  They stand still for players who ask their device for less motion. _(My call.)_

## REQ-HUB-002 Places and people

- **AC-HUB-002.1** After each of the three missions, the player can talk to Dietz, Penrose and Roux.
  Each has a new conversation every time.
- **AC-HUB-002.2** A place whose person has something new to say since the last mission has a mark,
  which doesn't depend on colour alone.
- **AC-HUB-002.3** Talking is optional. What the player needs to know for the next mission is in the
  briefing.
- **AC-HUB-002.4** Every place where the player can talk to somebody has a marker: a point on the
  building, and a label with the names of the person and the place. The places are Airlock 4
  (Dietz), Stores (Penrose), Survey (Roux) and Dispatch (Brandt).
- **AC-HUB-002.5** Choosing a marker opens the conversation, with a portrait of who speaks. Labels
  never cover each other, and can be pressed wherever they are drawn.

## REQ-HUB-003 The next mission

- **AC-HUB-003.1** The hub names the next mission. Choosing it, or choosing Dispatch, opens the
  briefing.
- **AC-HUB-003.2** The mission can be started from the end of the briefing. A player who has seen the
  whole briefing once can start it without going through it again. _(My call.)_
- **AC-HUB-003.3** The three tutorial missions offer no choice (D-4.1).

## REQ-HUB-004 What isn't there yet

- **AC-HUB-004.1** Research, build mode and mini games are not in this version. The hub doesn't mention
  them or show places for them.
