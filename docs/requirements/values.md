# Starting values

> Status: **Draft**

These numbers are a first guess to start balancing from, and all of them are
_(My call.)_. Expect to change them often while playing.

- The game reads them from one place, so changing a number never means changing
  game logic.
- When a number changes in the game, update it here too.
- Distances are in tiles and times in seconds of mission time.

## Start and economy

| Value                           | Amount |
| ------------------------------- | ------ |
| Substrate at the start          | 1000   |
| Water at the start              | 200    |
| Substrate in one field tile     | 200    |
| Tiles in a field near a start   | 25     |
| Tiles in the middle field       | 40     |
| Harvester load                  | 100    |
| Time to gather a full load      | 10     |
| Time to unload at full speed    | 3      |
| Water from one pump, per second | 1      |
| Shelter tiles of an overhang    | 5      |
| Shelter tiles of a wreck        | 6      |

The shelter tiles follow from the shape of each object, in `src/game/map/map-data.ts`.

The starting substrate pays for exactly one fuel plant, refinery, water pump,
barracks and vehicle factory. The second fuel plant has to come from harvesting.

## Buildings

| Building           | Substrate | Build time | Health | Fuel         | Size  | Vision |
| ------------------ | --------- | ---------- | ------ | ------------ | ----- | ------ |
| Camp centre        | None      | 5          | 1500   | None         | 3 × 3 | 8      |
| Fuel plant         | 100       | 10         | 600    | Produces 100 | 2 × 2 | 4      |
| Substrate refinery | 300       | 20         | 900    | Needs 30     | 3 × 2 | 4      |
| Water pump         | 150       | 15         | 500    | Needs 20     | 2 × 2 | 4      |
| Barracks           | 150       | 15         | 700    | Needs 20     | 2 × 2 | 5      |
| Vehicle factory    | 300       | 25         | 1000   | Needs 40     | 3 × 3 | 5      |
| Gun turret         | 120       | 12         | 400    | Needs 20     | 1 × 1 | 8      |
| Wall               | 20        | 2          | 300    | None         | 1 × 1 | None   |
| Broadcast tower    | None      | None       | 900    | Needs 20     | 2 × 2 | 12     |
| Survey rig         | None      | None       | 800    | None         | 2 × 2 | 6      |
| Radar              | 250       | 20         | 600    | Needs 40     | 2 × 2 | 5      |

- The radar is new in 0.5.0.
- The camp centre's build time is the time a mobile camp takes to deploy.
- Buildings can be constructed within 8 tiles of the edge of a camp centre.
- A pocket that a building may cut off is at most 16 tiles (AC-BLD-002.10).
- The queue of a production building holds at most 5 units (AC-BLD-003.2).
  _(My call.)_

## Units

| Unit            | Substrate | Water | Build time | Health | Speed, tiles per second | Vision |
| --------------- | --------- | ----- | ---------- | ------ | ----------------------- | ------ |
| Rifle infantry  | None      | 40    | 10         | 120    | 1.5                     | 7      |
| Rocket infantry | None      | 70    | 14         | 100    | 1.4                     | 7      |
| Main tank       | 200       | 20    | 20         | 400    | 2.0                     | 7      |
| Harvester       | 200       | 10    | 20         | 500    | 1.5                     | 4      |
| Mobile camp     | 500       | 50    | 40         | 600    | 1.0                     | 5      |
| Scout vehicle   | 80        | 15    | 12         | 160    | 3.5                     | 10     |
| Repair bot      | 100       | 20    | 15         | 100    | 1.6                     | 5      |
| Arc bot         | 160       | 10    | 18         | 180    | 1.6                     | 7      |

The arc bot is new in 0.4.0.

A repair bot repairs 10 health per second, at a distance of up to 1 tile from the edge of its target.
Without an order it looks for something to repair within 4 tiles of its place.

## Weapons

| Weapon          | Damage per second | Time between shots | Range | Infantry | Light vehicle | Heavy armour | Building |
| --------------- | ----------------- | ------------------ | ----- | -------- | ------------- | ------------ | -------- |
| Rifle infantry  | 12                | 0.5                | 5     | 100%     | 100%          | 25%          | 25%      |
| Rocket infantry | 24                | 1.5                | 6     | 40%      | 100%          | 100%         | 100%     |
| Main tank       | 30                | 1.0                | 5.5   | 50%      | 100%          | 100%         | 100%     |
| Gun turret      | 25                | 0.8                | 7     | 100%     | 100%          | 100%         | None     |
| Scout vehicle   | 14                | 0.2                | 4.5   | 100%     | 60%           | 15%          | 15%      |
| Arc bot, burst  | None              | 0.4                | 5.5   | 100%     | 100%          | 75%          | 50%      |
| Nipper          | 8                 | 0.5                | 1     | 100%     | 50%           | 25%          | 25%      |
| Slab            | 40                | 1.0                | 1.5   | 100%     | 100%          | 100%         | 100%     |

Nippers count as infantry when they are hit, and slabs as heavy armour.

The arc bot fires 3 shots of 40 damage each, then recharges for 6 seconds.

Damage per second is an average. Each shot does the damage that builds up in the
time between shots, which must be a multiple of 0.05 seconds (one tick, A-1.10).

## Alerts

| Value                                                | Amount |
| ---------------------------------------------------- | ------ |
| Time between "under attack" alerts for the same unit | 10     |

## Flares

| Value                                                      | Amount     |
| ---------------------------------------------------------- | ---------- |
| First flare                                                | 300        |
| End of a flare to the next one                             | 180 to 240 |
| Warning before a flare                                     | 20         |
| Warning with a working radar (REQ-RAD-004)                 | 40         |
| Length of a flare                                          | 30         |
| Fuel production during a flare                             | 50%        |
| Fade of the light at each end                              | 2          |
| Damage per second to light units in the open (REQ-ECO-006) | 2          |

A whole flare costs a unit in the open 60 health: half of a squad of rifle infantry.

## Red's guards

For the practice battle. Both distances are measured in tiles from the middle of red's camp centre
(D-23.1). Each outpost of a mission has its own.
_(My call.)_

| Value                                                         | Amount |
| ------------------------------------------------------------- | ------ |
| An enemy unit that red sees this near makes the guards attack | 10     |
| The guards give up a chase beyond                             | 15     |

## Red's raids

Times count from when the player first has a target for the raids
(AC-MIS-002.6).

| Raid        | Time | Rifle infantry | Rocket infantry | Main tanks |
| ----------- | ---- | -------------- | --------------- | ---------- |
| 1           | 240  | 2              | None            | None       |
| 2           | 390  | 2              | 1               | None       |
| 3           | 540  | 2              | 1               | 1          |
| 4           | 690  | 3              | 2               | 1          |
| 5 and later | +150 | 3              | 2               | 2          |

## Wildlife

| Animal | Health | Speed, tiles per second | Vision |
| ------ | ------ | ----------------------- | ------ |
| Nipper | 45     | 2.6                     | 6      |
| Slab   | 400    | 0.7                     | 4      |

A nipper has 45 health and not 40, because with 40 one volley of three squads of rocket infantry
killed it, and they were as fast as rifle infantry (AC-WLD-002.5).

A slab has 400 health and not 600, because with 600 it beat two squads of rocket infantry that stood
and fired at it from the end of their range, and with 450 it still destroyed one of them. With 400
both survive.

| Packs of nippers                                                         | Amount |
| ------------------------------------------------------------------------ | ------ |
| Size of a pack (AC-WLD-002.1)                                            | 4 to 6 |
| A nipper waits for one that is this far behind, tiles                    | 2.5    |
| A pack this near a place on its way goes on to the next, tiles           | 1.5    |
| The longest they wait, seconds                                           | 10     |
| A pack is after an attacker for this long since their last shot, seconds | 5      |

| Slabs                                                                    | Amount |
| ------------------------------------------------------------------------ | ------ |
| A unit this near provokes a slab, tiles (AC-WLD-003.1)                   | 2      |
| It gives up when it is farther than this from its place, tiles           | 8      |
| Then nobody provokes it until it is this much nearer to its place, tiles | 2      |
| It gives up when nobody has been in its sight for this long, seconds     | 5      |
| Somebody who hits it again within this time doesn't count anew, seconds  | 7      |

## Tutorial missions

| Value                                                                   | Amount            |
| ----------------------------------------------------------------------- | ----------------- |
| Most time for the last radio messages after the last goal, seconds      | 30                |
| Units from an edge that the player watches wait, seconds (AC-TUT-001.6) | 15                |
| Time to read a radio message, seconds of real time (AC-STO-002.4)       | 3                 |
| The same, added for each character                                      | 0.06              |
| Most characters of a radio message (AC-STO-002.1)                       | 90                |
| Most characters of a goal (AC-STO-003.1)                                | 40                |
| A goal that is done stays, seconds of real time (AC-STO-003.4)          | 4                 |
| Mission 1: distance at which a place is reached, tiles                  | 3                 |
| Mission 1: distance from the first overhang for the first flare         | 8                 |
| Mission 1: Dietz speaks after, seconds                                  | 12                |
| Mission 1: second flare after the rover was seen, at least              | 15                |
| Mission 1: second flare after the beacon was reached, at least          | 29                |
| Mission 2: packs come after the rig is repaired, seconds                | 20, 90 and 170    |
| Mission 2: the flare is announced after, seconds                        | 120               |
| Mission 2: how long the reading takes, seconds                          | 240               |
| Mission 2: health of the rig at the start                               | 30%               |
| Mission 2: a new repair bot comes after, seconds                        | 20                |
| Mission 2: distance from the rig at which the deposit is found          | 5                 |
| Mission 2: distance at which the ridge is reached                       | 3                 |
| Mission 2: distance from its place at which the first pack comes        | 10                |
| Mission 2: the patrol comes after the rocket squads, seconds            | 30                |
| Mission 3: substrate and water at the start                             | 1000 and 200      |
| Mission 3: substrate unloaded for each pack                             | 400               |
| Mission 3: size of the packs                                            | 4, then 5, then 6 |
| Mission 3: most nippers on the map at once (AC-WLD-005.2)               | 12                |
| Mission 3: a new harvester arrives after, seconds (AC-TUT-004.4)        | 60                |
| Mission 3: substrate for a player who has run out after, seconds        | 60                |
| Mission 3: the flare is announced at the latest after, seconds          | 480               |
| Mission 3: from the end of the flare to the first wave, seconds         | 30                |

| Raid of mission 3 | Time after the first wave | Rifle infantry | Rocket infantry | Scout vehicles | Main tanks |
| ----------------- | ------------------------- | -------------- | --------------- | -------------- | ---------- |
| First wave        | 0                         | 2              | None            | 1              | None       |
| Second wave       | 100                       | 2              | 2               | None           | 1          |

The packs of mission 3 have 6 nippers from the third on.

## Research and boosts

New in 0.4.0. Each research counts for the rest of the campaign, and each boost for one mission.

| Research               | Needs    | What changes                       | From | To   |
| ---------------------- | -------- | ---------------------------------- | ---- | ---- |
| Flare protection       | Nothing  | Flare damage to units, per second  | 2    | 1    |
| Stronger walls         | Nothing  | Health of a wall                   | 300  | 450  |
| Tougher infantry       | Clinic   | Health of infantry                 | 100% | 120% |
| Sharper infantry       | Clinic   | Damage of infantry                 | 100% | 115% |
| Stronger turrets       | Workshop | Damage of a gun turret, per second | 25   | 30   |
| More productive plants | Workshop | Fuel from a fuel plant             | 100  | 120  |
| Larger harvester loads | Market   | Harvester load                     | 100  | 130  |
| Faster pumps           | Market   | Water from one pump, per second    | 1    | 1.25 |

| Mini game      | Boost for the next mission       | Amount |
| -------------- | -------------------------------- | ------ |
| Supply hack    | Harvesters gather faster         | 25%    |
| Implant tuning | All units do more damage         | 10%    |
| Grid rerouting | Buildings are constructed faster | 25%    |

How they work together and what exactly they change is in D-5.16.

The puzzles have the small size in 0.4.0 (AC-HUB-008.5):

| Mini game      | Small puzzle                                                              | Loses at              |
| -------------- | ------------------------------------------------------------------------- | --------------------- |
| Supply hack    | 5 × 6 nodes, 7 traps, at least 2 deductions to solve                      | The third trap        |
| Implant tuning | 4 implants, 3 rounds, 3 pulses in the first and one more in each after it | The third mistake     |
| Grid rerouting | 4 × 5 tiles, 3 systems, no burnt-out tiles                                | The end of 60 seconds |

In grid rerouting each system is at least 3 tiles from the reactor along the lines, and at least 4 tiles
on the ways to the systems can be turned.

## Missions 4 and 5

New in 0.4.0, and first guesses until the missions can be played.

| Value                                                                                                | Amount       |
| ---------------------------------------------------------------------------------------------------- | ------------ |
| Time to hijack a building, seconds                                                                   | 6            |
| Broadcast tower: red's units do more damage within, from its edge, tiles                             | 8            |
| Broadcast tower: how much more                                                                       | 15%          |
| Substrate and water at the start of each mission                                                     | 1000 and 200 |
| Time without the means to go on until some are given, seconds                                        | 60           |
| The hot edge: from goal 2 to the first flare's announcement without a radar, seconds                 | 40           |
| The hot edge: from one flare to the next during goal 3, seconds                                      | 90           |
| The hot edge: a mobile camp has reached the east site within, tiles                                  | 5            |
| The hot edge: a camp centre is the second camp within, tiles                                         | 12           |
| The hot edge: guards of the outpost notice and chase within, tiles                                   | 9 and 13     |
| The hot edge: guards of a held shelter, the same, tiles                                              | 7 and 10     |
| The hot edge: from the second camp to the raid, seconds                                              | 120          |
| The dark edge: from one pack to the next, seconds                                                    | 100          |
| The dark edge: packs come after the third pump for, seconds                                          | 120          |
| The dark edge: size of the first, second and every later pack, nippers                               | 4, 5 and 6   |
| The dark edge: size of the pack at the ice, nippers                                                  | 5            |
| The dark edge: it comes when a unit is this near the middle of the ice, tiles                        | 9            |
| The dark edge: from the first camp centre to the first flare's announcement without a radar, seconds | 180          |
| The dark edge: from one flare to the next, seconds                                                   | 240          |
| The dark edge: guards of the outpost notice and chase within, tiles                                  | 10 and 14    |
| The dark edge, _harder:_ guards at the ice, the same, tiles                                          | 8 and 11     |
| The dark edge, _harder:_ from the first camp centre to the first raid, seconds                       | 240          |
| The dark edge, _harder:_ from one raid to the next, seconds                                          | 180          |
| Collateral: from the camp centre to the first raid, seconds                                          | 240          |
| Collateral: from one raid to the next, seconds                                                       | 180          |
| Collateral: how long the tower has to be held, seconds                                               | 240          |
| Collateral: from the hijacking to each of the three waves, seconds                                   | 30, 100, 170 |
| Collateral: from the camp centre to the first flare's announcement without a radar, seconds          | 300          |
| Collateral: from one flare to the next, seconds                                                      | 240          |
| Collateral: guards of the tower notice and chase within, tiles                                       | 10 and 14    |

| Red's units                        | Rifle infantry | Rocket infantry | Scout vehicles | Main tanks | Gun turrets |
| ---------------------------------- | -------------- | --------------- | -------------- | ---------- | ----------- |
| The hot edge: outpost              | 2              | 1               | 1              | 1          | 1           |
| The hot edge: raid, each wave      | 2              | 1               | None           | 1          | None        |
| _Harder:_ each held shelter        | 2              | 1               | None           | None       | 1           |
| _Harder:_ raid, each wave          | 3              | 2               | None           | 2          | None        |
| The dark edge: outpost             | 4              | 3               | None           | 3          | 2           |
| _Harder:_ at the ice               | 2              | 2               | None           | 1          | 2           |
| _Harder:_ raid from the outpost    | 2              | 1               | 1              | None       | None        |
| Collateral: guards of the tower    | 3              | 2               | None           | 2          | 3           |
| Collateral: raid                   | 2              | 1               | 1              | None       | None        |
| Collateral: each wave at the tower | 2              | 2               | None           | 1          | None        |

## Statements of account

Amounts are in credits, and are only story (AC-STO-004.5). The campaign starts with a balance of 96,400.
The balance is rounded up to a multiple of 5, with its own line if that changes it.

| Charge                                | Mission 1 | Mission 2 | Mission 3 | The hot edge | The dark edge | Collateral |
| ------------------------------------- | --------- | --------- | --------- | ------------ | ------------- | ---------- |
| Passage to Proxima b, one way         | 310,000   | None      | None      | None         | None          | None       |
| Arrival fee                           | 950       | None      | None      | None         | None          | None       |
| Suit hire                             | 4,200     | None      | None      | None         | None          | None       |
| Lease of survey recorder              | 530       | None      | None      | None         | None          | None       |
| Interest                              | None      | 1.2%      | 1.2%      | 1.2%         | 1.2%          | 1.2%       |
| Transport of two rocket squads        | None      | 1,200     | None      | None         | None          | None       |
| Wear of survey rig                    | None      | 428       | None      | None         | None          | None       |
| Lease of camp centre                  | None      | None      | 18,000    | None         | 18,000        | 18,000     |
| Lease of two camp centres             | None      | None      | None      | 34,000       | None          | None       |
| Manager's room                        | None      | None      | None      | 3,900        | 3,900         | 3,900      |
| Window of the same                    | None      | None      | None      | 900          | 900           | 900        |
| Licence to pump water                 | None      | None      | None      | None         | 9,600         | None       |
| Storage of seized tower               | None      | None      | None      | None         | None          | 7,500      |
| Broadcast licence                     | None      | None      | None      | None         | None          | 240        |
| Air, for each minute begun            | 70        | 70        | 70        | 70           | 70            | 70         |
| Company shade, for each flare         | 150       | 150       | 150       | 150          | 150           | 150        |
| Early termination, for each unit lost | 650       | 650       | 650       | 650          | 650           | 650        |
| **Pay**                               | 1,500     | 5,000     | 7,000     | 14,000       | 14,000        | 14,000     |

The last three missions are new in 0.4.0. Their harder versions have the same charges.
