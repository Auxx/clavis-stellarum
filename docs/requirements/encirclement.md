# Missions 4 and 5

> Status: **Draft**

The missions of 0.4.0 (D-11.6), in which Hartmann-Valois takes land around El Mandato (D-4.16). They
are based on the [campaign outline](../product/campaigns/hartmann-valois.md), but each has a camp now.
Numbers are in [values.md](values.md). The layouts, the numbers of units and the steps are _(My
call.)_. What people say is in
the [dialogue](../product/dialogue/hartmann-valois-encirclement.md).

## REQ-ENC-001 What all three have in common

- **AC-ENC-001.1** AC-TUT-001.1 to 001.6 count here too: a hand-made map, a list of what can be made,
  goals one after another, and no way to get stuck.
- **AC-ENC-001.2** The player can make everything of mission 3, and also the vehicle factory, main tank,
  arc bot, harvester, mobile camp, scout vehicle, repair bot and radar (AC-RAD-001.1).
- **AC-ENC-001.3** A player who knows the game wins in 15 to 20 minutes.
- **AC-ENC-001.4** Every mission has something for each research to improve: a camp with harvesting, a
  pump, places where walls and turrets help, and fights with infantry. Flares that hurt units come
  in The hot edge and Collateral, but not in The dark edge.
- **AC-ENC-001.5** The mission is lost as in AC-MIS-003.2, or in the ways that a mission adds.
- **AC-ENC-001.6** Red follows a script, as in REQ-MIS-002. It doesn't harvest, expand or rebuild.
- **AC-ENC-001.7** The hot edge and The dark edge each have a harder version, for when they come back as
  mission 5 (AC-HUB-009.2). It has the same map and goals, and different enemies. That of Collateral
  belongs to 0.6.0, because it can only come back in mission 6 (REQ-WAR-004).
- **AC-ENC-001.8** Each can be won without research, boosts or hub buildings, the harder versions included.

## REQ-ENC-002 The hot edge

Two camps along the hot side, with flares on the way between them.

| At the start                                                                                   |
| ---------------------------------------------------------------------------------------------- |
| One mobile camp, two squads of rifle infantry, one squad of rocket infantry, one scout vehicle |

- **AC-ENC-002.1** The goals are, in this order:
  1. Deploy the mobile camp
  2. Build barracks and a vehicle factory
  3. Take the second camp to the east site
  4. Deploy it there
  5. Hold both camps against the raid
- **AC-ENC-002.2** The second mobile camp comes in from the west when goal 2 is done. If it is destroyed,
  the player can make another one, and any mobile camp counts.
- **AC-ENC-002.3** The way east runs along the hot side and past an outpost of red. It has at least four
  shelters, no farther apart than infantry walks between the warning and the start of a flare.
- **AC-ENC-002.4** While goal 3 lasts, flares come at the times in values.md. They hurt the escort but not
  the mobile camp, which is heavy.
- **AC-ENC-002.5** Red's outpost can be fought or passed at a distance. Its guards attack what they see, and
  don't leave its surroundings.
- **AC-ENC-002.6** The east site is marked on the map. It has a substrate field, ice and room for a camp.
- **AC-ENC-002.7** The raid comes in two waves after the second camp stands, one for each camp. The goal is
  done when all of their units are destroyed and both camp centres stand. A camp centre that is
  lost can be replaced until then.
- **AC-ENC-002.8** _Harder:_ red holds two of the shelters, each with a gun turret and infantry, and the raid
  is larger.

## REQ-ENC-003 The dark edge

One camp, a large ice deposit and an outpost that blocks the way east.

| At the start                                                                                |
| ------------------------------------------------------------------------------------------- |
| One mobile camp, two squads of rifle infantry, one squad of rocket infantry, one repair bot |

- **AC-ENC-003.1** The goals are, in this order:
  1. Deploy the mobile camp
  2. Clear the ice deposit
  3. Build three water pumps on it
  4. Destroy El Mandato's outpost
- **AC-ENC-003.2** The map is to the south of the belt and darker than the others. Its ground is dark moss
  green instead of sand. It has more wildlife, and flares only cut fuel production.
- **AC-ENC-003.3** Two slabs and a pack of nippers are at the ice. Goal 2 is done when they are destroyed.
- **AC-ENC-003.4** The ice is within reach of a camp centre only from a few places, which the first goal
  marks. A player who deploys elsewhere can make a second mobile camp.
- **AC-ENC-003.5** Packs come from the nests for the pumps, at the times in values.md, until three pumps are
  finished and for a while after.
- **AC-ENC-003.6** The outpost has a camp centre, two fuel plants, a barracks, two gun turrets and guards.
  Goal 4 is done when all of its buildings except walls are destroyed or hijacked.
- **AC-ENC-003.7** _Harder:_ red holds the ice, with a pump, two gun turrets and guards in place of the
  slabs. Goal 2 is done when they are destroyed or hijacked. A hijacked pump counts for goal 3. The
  outpost sends raids, and has a vehicle factory for them too.
- **AC-ENC-003.8** _Harder:_ while red holds the ice, packs from the north nest go round it along its west side, so
  that they reach the pumps of a camp in the west or south without meeting red. Those from the south nest
  don't.

## REQ-ENC-004 Collateral

A camp in reach of one of red's broadcast towers, which the player takes over.

| At the start                                                                                                  |
| ------------------------------------------------------------------------------------------------------------- |
| One mobile camp, two squads of rifle infantry, one squad of rocket infantry, one main tank, one scout vehicle |

- **AC-ENC-004.1** The goals are, in this order:
  1. Deploy the mobile camp
  2. Build a vehicle factory
  3. Hijack the broadcast tower
  4. Hold the tower
- **AC-ENC-004.2** Until it is hijacked, the tower shows red the land around it (REQ-BLD-007). Red sends raids at
  the camp from the time that the camp centre stands.
- **AC-ENC-004.3** The tower stands behind guards, gun turrets and walls, with two ways in.
- **AC-ENC-004.4** The mission is lost if the tower is destroyed, by anyone. The first goal text and the radio
  say so. The player's units never
  fire at it by themselves, and an order to attack it is refused with a notice.
- **AC-ENC-004.5** "Hold the tower" counts down the time in values.md. Red comes for it in three waves from
  two sides. A tower that red destroys loses the mission. Red doesn't hijack it back.
- **AC-ENC-004.6** A player who has no repair bot left can make another one.
