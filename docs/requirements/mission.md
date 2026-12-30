# Mission

> Status: **Draft**

This is the practice battle, which was called the test mission. The story missions are in
[tutorial.md](tutorial.md). What is said here about raids, the text at the start and pausing holds for
them too, unless tutorial.md says otherwise.

## REQ-MIS-001 Start

- **AC-MIS-001.1** The player starts with one mobile camp, two squads of rifle
  infantry and one main tank.
- **AC-MIS-001.2** Red starts with a finished camp: a camp centre, two fuel
  plants, a barracks, a vehicle factory and three gun turrets.
- **AC-MIS-001.3** Red's camp is guarded by two main tanks, two squads of rifle
  infantry and two squads of rocket infantry.
- **AC-MIS-001.4** A short text tells the player the goal: set up a camp,
  survive red's raids and destroy its camp centre. A play test starts without it (AC-APP-008.3).
- **AC-MIS-001.5** While that text shows, the mission stands still and the player
  can only start it. They can't select units, give orders, move the map or use
  the rest of the interface.

## REQ-MIS-002 The enemy

Red follows a simple script in this version. It doesn't harvest, expand or
rebuild, except in Short supply, where Shinsei harvest (AC-WAR-008.3). _(My call.)_ What is said here of red holds for any opponent, such as Shinsei (D-53.1).

- **AC-MIS-002.1** Red sends raids at the times and with the units in values.md.
- **AC-MIS-002.2** Infantry in a raid come from the barracks and tanks from the
  vehicle factory, at no cost. If the building is gone, so are its units.
- **AC-MIS-002.3** Each mission says what its raids head for: the player's units
  or buildings of a certain type, or of any type. In the test mission it is a
  substrate refinery. A raid heads for the target nearest to red's camp, and
  attacks what it meets on the way.
- **AC-MIS-002.4** Raids alternate between the routes across the map.
- **AC-MIS-002.5** Red's guards attack anyone red sees near the camp and anyone who attacks
  it, and return to their place afterwards. They chase artillery further than other units (D-60.20).
- **AC-MIS-002.6** Raids only come while the player has a target for them. The
  raid timer starts when a target enters the game, which for a building is when
  it is finished. It stops when the last target is gone, and starts again with
  the next one.

## REQ-MIS-003 Winning and losing

Both outcomes are _(My call.)_.

- **AC-MIS-003.1** The player wins when red's camp centre is destroyed. With several opponents, the last camp
  centre of all of them has to fall (D-53.10).
- **AC-MIS-003.2** The player loses when they have neither a camp centre nor a
  mobile camp, counting one that is being built.
- **AC-MIS-003.3** The mission then stops and shows the result, the time taken,
  and the units lost and destroyed.
- **AC-MIS-003.4** From there, the player can play again or return to the start
  screen.

## REQ-MIS-004 Pausing

- **AC-MIS-004.1** A button and the space bar pause and continue the mission.
- **AC-MIS-004.2** While it is paused, the player can look around, select units
  and give orders. Orders are carried out when the mission continues. The
  goal at the start is different (AC-MIS-001.5). _(My call.)_
- **AC-MIS-004.3** The mission pauses by itself when the page is hidden, for
  example when the phone locks or the player switches tabs, and when its window
  loses the focus. It stays paused when the player comes back.
- **AC-MIS-004.4** The pause menu offers to restart or leave the mission, and
  asks for confirmation.
- **AC-MIS-004.5** The Escape key pauses and continues the mission too, when
  nothing is selected and it has nothing else to end (D-29.7).
- **AC-MIS-004.6** In the pause menu, Continue is at the bottom, where a thumb reaches it, and restarting and
  leaving are at the top (D-57.1).
- **AC-MIS-004.7** A double press on "Cancel" or on "Back" in the pause menu never continues the mission.
  _(My call.)_

## REQ-MIS-005 Length

- **AC-MIS-005.1** A player who knows the game can win in 10 to 20 minutes. _(My
  call.)_
