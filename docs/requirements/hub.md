# Hub

> Status: **Draft**

The central city, based on D-5 and D-11.4. REQ-HUB-001 to 004 are its first version in 0.3.0, and
REQ-HUB-005 to 009 are what 0.4.0 adds (D-11.6). The
[prototype](../../prototypes/tutorial/) shows how it looks and works, and
[another](../../prototypes/hub/) shows the same for these (D-5.15).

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

- **AC-HUB-002.1** After each mission, the player can talk to Dietz, Penrose and Roux.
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
  briefing. Where there is a choice, both open that instead (REQ-HUB-009).
- **AC-HUB-003.2** The mission can be started from the end of the briefing. A player who has seen the
  whole briefing once can start it without going through it again. _(My call.)_
- **AC-HUB-003.3** The three tutorial missions offer no choice (D-4.1). Later ones do (REQ-HUB-009).

## REQ-HUB-004 What isn't there yet

- **AC-HUB-004.1** _(In 0.3.0 only. Replaced by REQ-HUB-005 to 009.)_ Research, build mode and mini games are not in this version. The hub doesn't mention
  them or show places for them.

## REQ-HUB-005 One visit

- **AC-HUB-005.1** A visit is the time between winning one mission and winning the next. In each, the
  player can do one research, start one building and play one mini game, as far as they are open yet:

  | Visit after | Research | Build mode | Mini games                                            |
  | ----------- | -------- | ---------- | ----------------------------------------------------- |
  | Mission 1   | No       | No         | None                                                  |
  | Mission 2   | Yes      | No         | None                                                  |
  | Mission 3   | Yes      | Yes        | Supply hack                                           |
  | Mission 4   | Yes      | Yes        | Supply hack, and that of a building which is finished |

- **AC-HUB-005.2** The hub shows what can still be done in this visit. What isn't open yet isn't
  mentioned.
- **AC-HUB-005.3** All of it is optional. A player who starts the next mission with research or a building
  still to choose is asked once per visit whether to go on without. What wasn't used is lost. _(My call.)_
- **AC-HUB-005.4** Research and the building can be changed until the next mission is won, also after
  losing it (D-5.14).
- **AC-HUB-005.5** All of it is usable as in AC-HUB-001.3, and nothing depends on colour or sound alone.
- **AC-HUB-005.6** After mission 5 the hub offers no research, building or mini game while there is no next
  mission. The visit is still open in the save, so that a later version can go on from it. _(My
  call.)_

## REQ-HUB-006 Research

- **AC-HUB-006.1** Each option says what it improves and by how much. The options, and the building that
  each needs, are in [values.md](values.md) (D-5.11, D-5.12).
- **AC-HUB-006.2** Only options that can be chosen now are offered. The building in which others wait is
  named in build mode, not here. _(My call.)_
- **AC-HUB-006.3** Research works from the very next mission on, for the rest of the campaign (D-5.6). It
  changes only the player's own units and buildings.
- **AC-HUB-006.4** An option is researched once. The player can see what they have researched.
- **AC-HUB-006.5** Research doesn't change the practice battle.
- **AC-HUB-006.6** A campaign saved in 0.3.0 can be continued. After mission 3 it has no research yet, and
  isn't offered the missed one (D-5.13).

## REQ-HUB-007 Build mode

- **AC-HUB-007.1** The player chooses between the clinic, the workshop and the market. Each says what it
  will add.
- **AC-HUB-007.2** The view of the city has a place for each of the three. A building that was chosen is
  shown there under construction, and finished after the next mission is won.
- **AC-HUB-007.3** What a building adds is there once it is finished: its research, and for the clinic and
  the workshop their mini games.
- **AC-HUB-007.4** Buildings can't be removed, damaged or upgraded in 0.4.0.
- **AC-HUB-007.5** The bar and the debt office aren't mentioned.

## REQ-HUB-008 Mini games

- **AC-HUB-008.1** Supply hack, implant tuning and grid rerouting play as in the
  [prototype](../../prototypes/mini-games/) (D-6.5), in the look of the game.
- **AC-HUB-008.2** The player can play one of those that are open, once per visit. Before it starts, it
  says how it is played, what it is a boost for, and that there is one attempt.
- **AC-HUB-008.3** Winning gives a boost for the next mission, listed in values.md. It is kept if the
  mission is lost and played again, and is gone once the mission is won. Losing costs nothing.
- **AC-HUB-008.4** The attempt counts from its start, also if the player leaves or closes the page. Leaving
  asks for confirmation. _(My call.)_
- **AC-HUB-008.5** All puzzles in 0.4.0 have the small size. _(My call.)_
- **AC-HUB-008.6** A boost and research for the same thing work together.
- **AC-HUB-008.7** The time in grid rerouting doesn't run while the page is hidden or has lost the focus, and
  the board is covered then. _(My call.)_

## REQ-HUB-009 Choosing a mission

- **AC-HUB-009.1** From mission 4 on, the hub offers two missions (D-4.1), each with its name, its goal in one
  sentence and its own briefing.
- **AC-HUB-009.2** For mission 4 they are The hot edge and The dark edge. For mission 5 they are Collateral
  and the one that was turned down, which is now harder and says so (D-4.2).
- **AC-HUB-009.3** The choice counts once the mission is won. After losing or leaving one, the player can
  take the other. _(My call.)_
