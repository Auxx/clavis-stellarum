# Hub

> Status: **Draft**

The central city, based on D-5 and D-11.4. REQ-HUB-001 to 004 are its first version in 0.3.0, and
REQ-HUB-005 to 009 are what 0.4.0 adds (D-11.6). REQ-HUB-010 to 012 are new in 0.6.0 (D-11.9), and
REQ-HUB-013 in 0.7.0 (D-11.10). Mission 9 in REQ-HUB-005 and 009 is new in 0.8.0 (D-11.11). The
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
  | Mission 5   | Yes      | Yes        | The same                                              |
  | Mission 6   | Yes      | Yes        | The same, new in 0.7.0                                |
  | Mission 7   | Yes      | Yes        | The same, new in 0.7.0                                |
  | Mission 8   | Yes      | Yes        | The same, new in 0.8.0                                |

- **AC-HUB-005.2** The hub shows what can still be done in this visit. What isn't open yet isn't
  mentioned.
- **AC-HUB-005.3** All of it is optional. A player who starts the next mission with research or a building
  still to choose is asked once per visit whether to go on without. What wasn't used is lost. _(My call.)_
- **AC-HUB-005.4** Research and the building can be changed until the next mission is won, also after
  losing it (D-5.14).
- **AC-HUB-005.5** All of it is usable as in AC-HUB-001.3, and nothing depends on colour or sound alone.
- **AC-HUB-005.6** After the last mission there is, which is mission 5 until 0.6.0, then mission 6, from 0.7.0 on mission 8, and from 0.8.0 on mission 9, the hub offers no research, building or mini game while there is no next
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
- **AC-HUB-007.4** _(Until 0.6.0. Replaced by REQ-HUB-010 and 012.)_ Buildings can't be removed, damaged or upgraded in 0.4.0.
- **AC-HUB-007.5** _(Until 0.6.0 for the bar, see REQ-HUB-011.)_ The bar and the debt office aren't mentioned.

## REQ-HUB-008 Mini games

- **AC-HUB-008.1** Supply hack, implant tuning and grid rerouting play as in the
  [prototype](../../prototypes/mini-games/) (D-6.5), in the look of the game.
- **AC-HUB-008.2** The player can play one of those that are open, once per visit. Before it starts, it
  says how it is played, what it is a boost for, and that there is one attempt.
- **AC-HUB-008.3** Winning gives a boost for the next mission, listed in values.md. It is kept if the
  mission is lost and played again, and is gone once the mission is won. Losing costs nothing.
- **AC-HUB-008.4** The attempt counts from its start, also if the player leaves or closes the page. Leaving
  asks for confirmation. _(My call.)_
- **AC-HUB-008.5** All puzzles in 0.4.0 have the small size. From 0.6.0 on, those before mission 6 and later have the medium
  size. _(My call.)_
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
- **AC-HUB-009.4** For mission 6, new in 0.6.0, they depend on mission 5 (D-56.1):

  | Played as mission 5                   | Offered for mission 6                                 |
  | ------------------------------------- | ----------------------------------------------------- |
  | Collateral                            | Hostile takeover and Run on the bank                  |
  | The hot edge or The dark edge, harder | Collateral, which is now harder, and Hostile takeover |

- **AC-HUB-009.5** For mission 7, new in 0.7.0, they depend on what was turned down for mission 6 (D-58.1):

  | Turned down for mission 6                          | Offered for mission 7                                      |
  | -------------------------------------------------- | ---------------------------------------------------------- |
  | Hostile takeover, by playing Run on the bank       | Hostile takeover, which is now harder, and Asset recovery  |
  | Hostile takeover, by playing the harder Collateral | Hostile takeover, which is now harder, and Run on the bank |
  | Run on the bank                                    | Run on the bank, which is now harder, and Asset recovery   |
  | Collateral, harder                                 | Run on the bank and Asset recovery                         |

- **AC-HUB-009.6** For mission 8, they depend on what was turned down for mission 7, and on what was played:

  | Turned down for mission 7                               | Offered for mission 8                                    |
  | ------------------------------------------------------- | -------------------------------------------------------- |
  | Asset recovery                                          | Asset recovery, which is now harder, and The big strike  |
  | Run on the bank, by playing the harder Hostile takeover | Run on the bank, which is now harder, and Asset recovery |
  | Run on the bank, by playing Asset recovery              | Run on the bank, which is now harder, and The big strike |
  | Hostile takeover, harder, by playing Asset recovery     | The big strike and Short supply                          |
  | Run on the bank, harder, by playing Asset recovery      | The big strike and Short supply                          |
  | Hostile takeover, harder, by playing Run on the bank    | Asset recovery and The big strike                        |

- **AC-HUB-009.7** The card of Run on the bank says which building will be damaged if the player goes elsewhere (AC-HUB-012.2), in both
  versions.
- **AC-HUB-009.8** For mission 9, new in 0.8.0, they are always Shock treatment and Through the gardens. What was turned down for mission 8 is gone, and the one of the two that isn't played never comes back. The dialog
  says so.

## REQ-HUB-010 Upgrades

New in 0.6.0, based on D-5.7 and D-5.21.

- **AC-HUB-010.1** Build mode also offers to upgrade a finished building, once each. It uses the one build of the visit, and is finished
  after the next mission is won, like a new building.
- **AC-HUB-010.2** While a building is being upgraded, everything it already gives goes on.
- **AC-HUB-010.3** An upgraded clinic, workshop or market offers two more options of advanced research, and makes the boost of its
  mini game stronger: the clinic that of implant tuning, the workshop that of grid rerouting, and the market that of supply hack. The numbers
  are in [values.md](values.md).
- **AC-HUB-010.4** Each card in build mode says whether it is a new building or an upgrade, and what it adds.
- **AC-HUB-010.5** The city shows an upgrade under construction, and a finished one, on the building itself.

## REQ-HUB-011 Bar

New in 0.6.0, based on D-5.7 and D-5.22.

- **AC-HUB-011.1** Build mode offers the bar from the visit after mission 3 on, also in a campaign that began in an earlier version. It
  has its own place in the city.
- **AC-HUB-011.2** A finished bar has a marker. It opens a conversation with somebody who works there, new after every mission, with a
  rumour about a mission that is on offer or about what is to come.
- **AC-HUB-011.3** It gives no research and no mini game, and its card says so by saying what it does give.
- **AC-HUB-011.4** Upgraded, it has an informant: the cards of the missions on offer also list the opponent's forces, those that
  come later included, and what else to expect there, before the player chooses.
- **AC-HUB-011.5** Nothing that the player needs is only told at the bar (AC-HUB-002.3).

## REQ-HUB-012 Damage to the city

New in 0.6.0, based on D-5.9 and D-56.4.

- **AC-HUB-012.1** A hub building that is destroyed in Run on the bank is damaged afterwards, although the mission was won.
- **AC-HUB-012.2** If the player wins another mission while Run on the bank was on offer, the city holds without them, and the
  building that was finished first is damaged. Without a finished building, nothing is. From 0.7.0 on this counts for the harder version
  too, and it is the one finished first of those that aren't damaged already (D-5.27).
- **AC-HUB-012.3** A damaged building gives nothing: its research isn't offered, its mini game can't be played, and nobody can be visited
  in it. Research that was done stays. An upgrade isn't lost, but counts only again
  once the building is rebuilt.
- **AC-HUB-012.4** The city shows the damage, its marker says "Damaged", and somebody in the hub talks about it. Nobody is killed
  (D-5.9).
- **AC-HUB-012.5** _(Until 0.7.0. Replaced by REQ-HUB-013.)_ A damaged building can't be rebuilt. The save already holds what is damaged.

## REQ-HUB-013 Rebuilding

New in 0.7.0, based on D-5.2, D-5.9 and D-5.26.

- **AC-HUB-013.1** Build mode offers to rebuild each damaged building, before new buildings and upgrades. It uses the one build of the visit, and is
  finished after the next mission is won. As any build, it can be changed until then (AC-HUB-005.4).
- **AC-HUB-013.2** Once rebuilt, the building gives everything it gave before, its upgrade included.
- **AC-HUB-013.3** Until then it still counts as damaged (AC-HUB-012.3). It isn't on the map of Run on the bank, and can't be damaged again.
- **AC-HUB-013.4** The card says what comes back, the upgrade included.
- **AC-HUB-013.5** The city shows the damaged building with scaffolding while it is rebuilt, and without a trace of damage afterwards. Its marker says "Being rebuilt"
  meanwhile.
- **AC-HUB-013.6** What Penrose says about damage changes once rebuilding has been chosen, and he stops when nothing is damaged any more.
- **AC-HUB-013.7** A campaign saved in 0.6.0 after mission 6 can be continued, and offers to rebuild what is damaged at once.
