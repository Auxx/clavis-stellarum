# Tutorial missions

> Status: **Draft**

The three tutorial missions of the
[Hartmann-Valois campaign](../product/campaigns/hartmann-valois.md), based on D-4.13 and D-11.4.
What people say, and exactly when, is in the
[dialogue](../product/dialogue/hartmann-valois-tutorial.md). Numbers are in
[values.md](values.md). The layouts, the numbers of units and the steps below are _(My call.)_.

## REQ-TUT-001 What all three have in common

- **AC-TUT-001.1** Each mission has its own hand-made map. Blue starts in the west. The hot side is
  to the north.
- **AC-TUT-001.2** Each mission says which units and buildings the player can make. The menus list
  only those.
- **AC-TUT-001.3** A mission is won when its last goal is done, and not by destroying a camp centre.
  The practice battle keeps the rules of REQ-MIS-003.
- **AC-TUT-001.4** Goals come one after another. Something the player has already done counts at
  once when its goal comes up.
- **AC-TUT-001.5** No mission can get stuck: as long as it isn't lost, the player can still win.
- **AC-TUT-001.6** Reinforcements and enemies come in from the edge of the map, out of the player's
  sight. If the player watches every way in at that edge for 15 seconds, they come in sight.
- **AC-TUT-001.7** A flare that belongs to a goal is announced when the units get to a place, or
  when a goal comes up, as described for each mission. The random flares of AC-ECO-005.1 come only
  in the practice battle.

## REQ-TUT-002 Mission 1: Arrival fee

Teaches moving, scouting and shelter. There are no enemies and no wildlife, so flares are the only
danger. It takes a new player 5 to 8 minutes.

| At the start                                    | Can be made |
| ----------------------------------------------- | ----------- |
| Two squads of rifle infantry, one scout vehicle | Nothing     |

- **AC-TUT-002.1** "Reach the survey beacon" is done when any unit is within 3 tiles of the beacon.
  On the way there, the first flare is announced when a unit comes within 8 tiles of the first rock
  overhang. No way leads to the rover, the team or the pickup point without reaching the beacon
  first.
- **AC-TUT-002.2** "Find the survey team" is done when any unit is within 3 tiles of the team, which
  sits in the shade of a wreck. Tyre marks that don't fade lead from the beacon to the team's
  empty rover. The second flare is announced once a unit has been within 3 tiles of the rover, and
  there was time to read what is said about it (D-34.13).
- **AC-TUT-002.3** The unit that finds the team takes the recorder with it. "Take the recorder to the
  pickup point" is done when any unit reaches that point, so losing a unit never loses the recorder.
  This is the only goal of the mission with a place (AC-STO-003.8), because the first two are a search.
- **AC-TUT-002.4** The mission is lost when every unit is lost.
- **AC-TUT-002.5** A player who ignores the first flare completely still has all units after it.
- **AC-TUT-002.6** The beacon, the rover and the survey team are obstacles that units go round. The
  pickup point is not.

## REQ-TUT-003 Mission 2: First instalment

Teaches fighting, and which units beat which. It takes a new player 8 to 12 minutes.

| At the start                                                                                   | Can be made |
| ---------------------------------------------------------------------------------------------- | ----------- |
| Two squads of rifle infantry, two squads of rocket infantry, one scout vehicle, one repair bot | Nothing     |

- **AC-TUT-003.1** "Find the fuel deposit" is done when any unit is within 5 tiles of the survey rig.
  A slab grazes beside the way there, with room to go round it, and a pack of 4 nippers attacks
  before the rig.
- **AC-TUT-003.2** "Repair the survey rig" is done when the rig is at full health. It starts at 30%.
  Nothing attacks it before that.
- **AC-TUT-003.3** If the player loses the repair bot before the rig is repaired, another one arrives
  after 20 seconds.
- **AC-TUT-003.4** "Protect the rig until it has a reading" counts down 4 minutes. Three packs of 4, 5
  and 6 nippers come at the times in values.md. They go for the rig, and attack units only when
  those attack them or stand in their way. One flare is announced in this time, with a wreck beside
  the rig for shelter.
- **AC-TUT-003.5** After the reading, a patrol of one main tank and two squads of rifle infantry comes
  from the east. Two squads of rocket infantry arrive for the player in the west, a little before it,
  so that they are at the rig when the patrol gets there. "Defeat the El Mandato patrol" is
  done when the whole patrol is destroyed.
- **AC-TUT-003.6** "Look over the east ridge" is done when any unit reaches the ridge. That uncovers
  a large El Mandato camp behind the ridge, with at least 40 units. It is out of range and out of
  reach, and doesn't react. The mission ends once the radio messages about it have been shown, and
  no later than 30 seconds after the unit gets there.
- **AC-TUT-003.7** The mission is lost when the rig is destroyed or every unit is lost. A repair bot
  alone counts as every unit lost, because it can't fight.
- **AC-TUT-003.8** The survey rig belongs to the player. It is a building that can't be constructed,
  needs no fuel and sees 6 tiles far.

## REQ-TUT-004 Mission 3: Foundation

Teaches camps, the three resources and turrets. It takes a new player 12 to 18 minutes.

| At the start                                                                                                   | Can be made                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| One mobile camp, two squads of rifle infantry, one squad of rocket infantry, one scout vehicle, one repair bot | Camp centre (by deploying), fuel plant, substrate refinery, water pump, barracks, gun turret, wall, rifle and rocket infantry |

- **AC-TUT-004.1** The goals are, in this order: deploy the mobile camp, build a fuel plant and a
  refinery, build a water pump and barracks, build two gun turrets, get through the flare, and
  defeat the raid. The player can build things in another order (AC-TUT-001.4).
- **AC-TUT-004.2** The map has two substrate fields: a small one near the start, and a larger one
  further away with a slab grazing beside it.
- **AC-TUT-004.3** Packs of nippers attack the harvesters, as in REQ-WLD-005.
- **AC-TUT-004.4** If the player has a finished refinery and no harvester left, a new harvester
  arrives after 60 seconds, because there is no vehicle factory yet.
- **AC-TUT-004.5** The flare is announced when two gun turrets are finished, or 8 minutes after the
  camp centre is, whichever comes first. The raid sets out 30 seconds after the flare ends.
- **AC-TUT-004.6** The raid has two waves, listed in values.md. It heads for the nearest building of
  the player, and otherwise behaves as raids do in D-28.
- **AC-TUT-004.7** "Defeat El Mandato's raid" is done when both waves have come and all of their units
  are destroyed.
- **AC-TUT-004.8** The mission is lost as in AC-MIS-003.2.
- **AC-TUT-004.9** With one fuel plant for all the buildings of the goals, the flare stops the gun
  turrets. With two it doesn't.

## REQ-TUT-005 The practice battle

- **AC-TUT-005.1** The test mission of the first playable version stays as a separate battle, and
  plays without any story, goals list or radio messages. It is in the list of play tests
  (REQ-APP-008).
- **AC-TUT-005.2** The scout vehicle, the repair bot and walls can be made in it, so that they can
  be tried before mission 4 brings the vehicle factory.
- **AC-TUT-005.3** Flares don't damage units there and there is no wildlife, because its map has no
  shelter and no nests.
