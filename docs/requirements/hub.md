# Hub

> Status: **Draft**

The first version of the central city, based on D-5.1, D-5.10 and D-11.4. The
[prototype](../../prototypes/tutorial/) shows how it looks and works.

## REQ-HUB-001 The screen

- **AC-HUB-001.1** The hub is one picture of the central city with its people in it. It is not a map,
  and nothing in it moves a camera except looking sideways on a narrow screen.
- **AC-HUB-001.2** It shows the player's debt, both as a number and on the board outside Dispatch.
- **AC-HUB-001.3** It is usable from 360 × 640 CSS pixels upwards, in portrait and landscape, by touch,
  by mouse and by keyboard. Everything in it can also be reached from a row of buttons, so that
  nobody has to look sideways to find a person.
- **AC-HUB-001.4** From it, the player can go back to the start screen.
- **AC-HUB-001.5** Its buttons and colours follow the rules of the HUD (D-35.1, D-35.3), where the
  prototype differs from them.

## REQ-HUB-002 People

- **AC-HUB-002.1** After each of the three missions, the player can talk to Dietz, Penrose and Roux.
  Each has a new conversation every time.
- **AC-HUB-002.2** People the player hasn't talked to since the last mission have a mark, which
  doesn't depend on colour alone.
- **AC-HUB-002.3** Talking is optional. What the player needs to know for the next mission is in the
  briefing.

## REQ-HUB-003 The next mission

- **AC-HUB-003.1** The hub names the next mission. Choosing it, or talking to Brandt, opens the
  briefing.
- **AC-HUB-003.2** The mission can be started from the end of the briefing. A player who has seen the
  whole briefing once can start it without going through it again. _(My call.)_
- **AC-HUB-003.3** The three tutorial missions offer no choice (D-4.1).

## REQ-HUB-004 What isn't there yet

- **AC-HUB-004.1** Research, build mode and mini games are not in this version. The hub doesn't mention
  them or show places for them.
