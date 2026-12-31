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
| Capacitor bank     | 200       | 20         | 500    | None         | 2 × 2 | 4      |
| Gene clinic        | None      | None       | 600    | Needs 30     | 2 × 2 | 5      |
| Dispatch tower     | None      | None       | 2500   | None         | 3 × 3 | 10     |
| Hub building       | None      | None       | 900    | None         | 2 × 2 | 4      |
| Fuel rig           | 300       | 25         | 1000   | Produces 50  | 2 × 2 | 6      |
| Head office        | None      | None       | 3000   | None         | 4 × 4 | 10     |

- The radar is new in 0.5.0, the head office in 0.8.0, the fuel rig in 0.7.0, and the four above that in 0.6.0.
- The camp centre's build time is the time a mobile camp takes to deploy.
- Buildings can be constructed within 8 tiles of the edge of a camp centre.
- A pocket that a building may cut off is at most 16 tiles (AC-BLD-002.10).
- The queue of a production building holds at most 5 units (AC-BLD-003.2).
  _(My call.)_

## Units

| Unit              | Substrate | Water | Build time | Health | Speed, tiles per second | Vision |
| ----------------- | --------- | ----- | ---------- | ------ | ----------------------- | ------ |
| Rifle infantry    | None      | 40    | 10         | 120    | 1.5                     | 7      |
| Rocket infantry   | None      | 70    | 14         | 100    | 1.4                     | 7      |
| Main tank         | 200       | 20    | 20         | 400    | 2.0                     | 7      |
| Harvester         | 200       | 10    | 20         | 500    | 1.5                     | 4      |
| Mobile camp       | 500       | 50    | 40         | 600    | 1.0                     | 5      |
| Scout vehicle     | 80        | 15    | 12         | 160    | 3.5                     | 10     |
| Repair bot        | 100       | 20    | 15         | 100    | 1.6                     | 5      |
| Arc bot           | 160       | 10    | 18         | 180    | 1.6                     | 7      |
| Mech              | 350       | None  | 35         | 450    | 1.0                     | 7      |
| Artillery         | 300       | 15    | 30         | 150    | 1.2                     | 5      |
| Augmented trooper | None      | 55    | 12         | 100    | 1.6                     | 7      |
| Tamed beast       | None      | 60    | 14         | 160    | 2.8                     | 6      |
| Chimera           | None      | None  | None       | 1400   | 1.3                     | 7      |
| Shield carrier    | 250       | 20    | 30         | 300    | 1.6                     | 6      |
| Workers           | None      | None  | None       | None   | 1.4                     | 5      |

The arc bot is new in 0.4.0, the shield carrier and the workers in 0.7.0, and what is between them in 0.6.0. The costs of the augmented trooper and the tamed beast are for the campaign in
which a player leads Shinsei, as an opponent pays nothing.

A mech takes 4 seconds to deploy. A deployed one sees 8 tiles far, as a gun turret does, or it couldn't see all that its
gun reaches _(My call.)_.

A repair bot repairs 10 health per second, at a distance of up to 1 tile from the edge of its target.
Without an order it looks for something to repair within 4 tiles of its place.

## Weapons

| Weapon            | Damage per second | Time between shots | Range   | Infantry | Light vehicle | Heavy armour | Building |
| ----------------- | ----------------- | ------------------ | ------- | -------- | ------------- | ------------ | -------- |
| Rifle infantry    | 12                | 0.5                | 5       | 100%     | 100%          | 25%          | 25%      |
| Rocket infantry   | 24                | 1.5                | 6       | 40%      | 100%          | 100%         | 100%     |
| Main tank         | 30                | 1.0                | 5.5     | 50%      | 100%          | 100%         | 100%     |
| Gun turret        | 25                | 0.8                | 7       | 100%     | 100%          | 100%         | None     |
| Scout vehicle     | 14                | 0.2                | 4.5     | 100%     | 60%           | 15%          | 15%      |
| Arc bot, burst    | None              | 0.4                | 5.5     | 100%     | 100%          | 75%          | 50%      |
| Mech, walking     | 10                | 0.25               | 4.5     | 100%     | 75%           | 20%          | 20%      |
| Mech, deployed    | 40                | 1.25               | 7       | 50%      | 100%          | 100%         | 100%     |
| Artillery         | 24                | 4.0                | 3 to 10 | 75%      | 75%           | 50%          | 150%     |
| Augmented trooper | 11                | 0.5                | 5       | 100%     | 100%          | 25%          | 25%      |
| Tamed beast       | 30                | 0.5                | 1       | 100%     | 100%          | 30%          | 40%      |
| Chimera           | 90                | 1.0                | 1.5     | 100%     | 100%          | 100%         | 100%     |
| Nipper            | 8                 | 0.5                | 1       | 100%     | 50%           | 25%          | 25%      |
| Slab              | 40                | 1.0                | 1.5     | 100%     | 100%          | 100%         | 100%     |

Nippers and tamed beasts count as infantry when they are hit, and slabs and chimeras as heavy armour.

A shell of artillery lands 1 second after it was fired and damages enemies within 1.25 tiles. To a deployed mech it does
150%, as to a building.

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

Guards everywhere chase artillery further: by its range of 10 tiles, and from the middle to the corner of the largest building (D-60.20).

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

| Value                                                                                    | Amount            |
| ---------------------------------------------------------------------------------------- | ----------------- |
| Most time for the last radio messages after the last goal, seconds (longer in mission 9) | 30                |
| Units from an edge that the player watches wait, seconds (AC-TUT-001.6)                  | 15                |
| Time to read a radio message, seconds of real time (AC-STO-002.4)                        | 3                 |
| The same, added for each character                                                       | 0.06              |
| Most characters of a radio message (AC-STO-002.1)                                        | 90                |
| Most characters of a goal (AC-STO-003.1)                                                 | 40                |
| A goal that is done stays, seconds of real time (AC-STO-003.4)                           | 4                 |
| Mission 1: distance at which a place is reached, tiles                                   | 3                 |
| Mission 1: distance from the first overhang for the first flare                          | 8                 |
| Mission 1: Dietz speaks after, seconds                                                   | 12                |
| Mission 1: second flare after the rover was seen, at least                               | 15                |
| Mission 1: second flare after the beacon was reached, at least                           | 29                |
| Mission 2: packs come after the rig is repaired, seconds                                 | 20, 90 and 170    |
| Mission 2: the flare is announced after, seconds                                         | 120               |
| Mission 2: how long the reading takes, seconds                                           | 240               |
| Mission 2: health of the rig at the start                                                | 30%               |
| Mission 2: a new repair bot comes after, seconds                                         | 20                |
| Mission 2: distance from the rig at which the deposit is found                           | 5                 |
| Mission 2: distance at which the ridge is reached                                        | 3                 |
| Mission 2: distance from its place at which the first pack comes                         | 10                |
| Mission 2: the patrol comes after the rocket squads, seconds                             | 30                |
| Mission 3: substrate and water at the start                                              | 1000 and 200      |
| Mission 3: substrate unloaded for each pack                                              | 400               |
| Mission 3: size of the packs                                                             | 4, then 5, then 6 |
| Mission 3: most nippers on the map at once (AC-WLD-005.2)                                | 12                |
| Mission 3: a new harvester arrives after, seconds (AC-TUT-004.4)                         | 60                |
| Mission 3: substrate for a player who has run out after, seconds                         | 60                |
| Mission 3: the flare is announced at the latest after, seconds                           | 480               |
| Mission 3: from the end of the flare to the first wave, seconds                          | 30                |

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

The upgrades of 0.6.0 add advanced research, and make boosts stronger:

| Advanced research | Needs             | What changes                                 | From | To   |
| ----------------- | ----------------- | -------------------------------------------- | ---- | ---- |
| Tougher vehicles  | Upgraded clinic   | Health of vehicles and robots                | 100% | 115% |
| Faster training   | Upgraded clinic   | Time to make a unit is divided by            | 1    | 1.25 |
| Tougher buildings | Upgraded workshop | Health of buildings other than walls         | 100% | 120% |
| Longer overcharge | Upgraded workshop | Length of an overcharge, seconds             | 25   | 35   |
| Better refining   | Upgraded market   | Substrate that the player gets for each load | 100% | 115% |
| Faster harvesters | Upgraded market   | Speed of a harvester, tiles per second       | 1.5  | 1.8  |

| Mini game      | Boost with the upgraded building | Amount |
| -------------- | -------------------------------- | ------ |
| Supply hack    | Harvesters gather faster         | 35%    |
| Implant tuning | All units do more damage         | 15%    |
| Grid rerouting | Buildings are constructed faster | 35%    |

From mission 6 on, the puzzles have the medium size (AC-HUB-008.5, D-6.5):

| Mini game      | Medium puzzle                                | Loses at              |
| -------------- | -------------------------------------------- | --------------------- |
| Supply hack    | 6 × 7 nodes, 11 traps, at least 3 deductions | The third trap        |
| Implant tuning | 6 implants, 3 rounds, 4 pulses in the first  | The third mistake     |
| Grid rerouting | 5 × 6 tiles, 4 systems, 2 burnt-out tiles    | The end of 75 seconds |

## Overcharging

New in 0.6.0 (REQ-BLD-008).

| Value                                                   | Amount |
| ------------------------------------------------------- | ------ |
| Fuel that fills a bank, as spare production × seconds   | 2000   |
| Length of an overcharge, seconds                        | 25     |
| Barracks and vehicle factories work faster by           | 100%   |
| Gun turrets do more damage by                           | 50%    |
| Length of a blackout, seconds                           | 20     |
| Damage of a full bank that explodes, to everything near | 250    |
| How far that reaches, from its edge, tiles              | 2.5    |

With 40 fuel to spare, a bank fills in 50 seconds. An overcharge is 5 seconds longer than the warning of a flare without a radar
and shorter than the one with a radar, so that a radar makes it safe.

## Shields

New in 0.7.0 (REQ-UNT-017).

| Value                                                                       | Amount |
| --------------------------------------------------------------------------- | ------ |
| Damage that a shield stops until it goes dark                               | 400    |
| How far it reaches, from the middle of the carrier to that of a unit, tiles | 3      |
| Time without a hit before it gets strength back, seconds                    | 5      |
| Strength it gets back per second                                            | 20     |
| Time that it stays dark, seconds                                            | 25     |
| Share of a hit that it loses during an overcharge                           | 50%    |

From almost nothing to full strength takes as long as being dark, so there is no gain in having it broken. The fights in AC-UNT-017.9 come out as it says with these
numbers. The one with two gun turrets uses the shield up exactly, so a weaker shield or a stronger turret would break it.

## Healing and mutations

New in 0.6.0 (REQ-UNT-013).

| Value                                                                | Amount |
| -------------------------------------------------------------------- | ------ |
| Time without a fight before a unit heals or has survived it, seconds | 5      |
| Health a living unit gets back per second                            | 1      |
| The same for an augmented trooper                                    | 3      |
| Added within reach of a gene clinic, also in a fight                 | 5      |
| Reach of a gene clinic, from its edge, tiles                         | 6      |
| Health to lose since the last mutation to earn one, of full health   | 50%    |
| Most mutations of a unit                                             | 2      |

| Mutation       | What changes             | Amount |
| -------------- | ------------------------ | ------ |
| Thick skin     | More health              | 40%    |
| Strong muscles | More damage              | 40%    |
| Quick legs     | More speed               | 30%    |
| Fast healing   | Heals faster, everywhere | 100%   |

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

## Mission 6

New in 0.6.0, and first guesses until the missions can be played.

| Value                                                                                             | Amount               |
| ------------------------------------------------------------------------------------------------- | -------------------- |
| Substrate and water at the start of Hostile takeover and Run on the bank                          | 1200 and 250         |
| Hostile takeover: from the camp centre to the first raid, seconds                                 | 240                  |
| Hostile takeover: from one raid to the next, seconds                                              | 180                  |
| Hostile takeover: from a hijacking to the units that come for that pump, seconds                  | 40                   |
| Hostile takeover: from goal 3 to the first and second wave of the counter-attack, seconds         | 60, 130              |
| Hostile takeover: guards of a pump notice and chase within, tiles                                 | 7 and 11             |
| Hostile takeover: guards of the camp, the same, tiles                                             | 10 and 14            |
| Hostile takeover: from the camp centre to the first flare's announcement without a radar, seconds | 240                  |
| Hostile takeover: from one flare to the next, seconds                                             | 210                  |
| Hostile takeover: the first raid whose living units have a mutation                               | 3                    |
| Run on the bank: time to prepare, seconds                                                         | 240                  |
| Run on the bank: from the start of the attack to each wave, seconds                               | 0, 90, 190, 290, 420 |
| Run on the bank: from the start to the first flare's announcement without a radar, seconds        | 330                  |
| Run on the bank: from one flare to the next, seconds                                              | 240                  |
| Collateral, _harder:_ a patrol notices and chases within, from where it is on its way, tiles      | 6 and 9              |
| Collateral, _harder:_ guards of a patrol wait for one that is behind by more than, tiles          | 2.5                  |
| Collateral, _harder:_ the longest they wait, seconds                                              | 10                   |
| Collateral, _harder:_ a patrol has reached a place of its way within, tiles                       | 1.5                  |
| Collateral, _harder:_ fuel plants at the tower                                                    | 2                    |

| Shinsei's units                             | Augmented troopers | Rocket infantry | Tamed beasts | Main tanks | Chimera | Gun turrets |
| ------------------------------------------- | ------------------ | --------------- | ------------ | ---------- | ------- | ----------- |
| Hostile takeover: west pump                 | 2                  | None            | None         | None       | None    | None        |
| Hostile takeover: middle pump               | 2                  | 1               | 2            | None       | None    | 1           |
| Hostile takeover: east pump                 | 3                  | 1               | 2            | 1          | None    | 1           |
| Hostile takeover: camp                      | 3                  | 2               | 2            | 2          | None    | 2           |
| Hostile takeover: raid                      | 2                  | 1               | 2            | None       | None    | None        |
| Hostile takeover: against a hijacked pump   | 1                  | None            | 2            | None       | None    | None        |
| Hostile takeover: counter-attack, each wave | 3                  | 2               | 3            | 1          | None    | None        |
| Run on the bank: wave 1, from the east      | None               | None            | 4            | None       | None    | None        |
| Run on the bank: wave 2, from the south     | 2                  | None            | 4            | None       | None    | None        |
| Run on the bank: wave 3, from the east      | 1                  | 1               | 5            | 1          | None    | None        |
| Run on the bank: wave 4, from both          | 2                  | 2               | 6            | None       | None    | None        |
| Run on the bank: wave 5, from the east      | 3                  | 1               | 6            | 2          | 1       | None        |

The chimera of Run on the bank has the mutations thick skin and fast healing.

| El Mandato's units in Collateral, _harder_ | Rifle infantry | Rocket infantry | Scout vehicles | Main tanks | Gun turrets | Deployed mechs |
| ------------------------------------------ | -------------- | --------------- | -------------- | ---------- | ----------- | -------------- |
| Guards of the tower                        | 3              | 2               | None           | 2          | 5           | 2              |
| Each patrol                                | 1              | 1               | 1              | None       | None        | None           |
| Raid                                       | 2              | 1               | 1              | 1          | None        | None           |
| Each wave at the tower                     | 3              | 2               | None           | 2          | None        | None           |

## Missions 7 and 8

New in 0.7.0, and first guesses until the missions can be played. The normal Run on the bank has the numbers of mission 6 whenever it is played.

| Value                                                                                                            | Amount                    |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Substrate and water at the start of Asset recovery and Short supply                                              | 1200 and 250              |
| Substrate and water at the start of The big strike                                                               | 1500 and 300              |
| Asset recovery and Short supply: from the camp centre to the first raid, seconds                                 | 240                       |
| Asset recovery and Short supply: from one raid to the next, seconds                                              | 180                       |
| Asset recovery and Short supply: from the camp centre to the first flare's announcement without a radar, seconds | 240                       |
| Asset recovery and Short supply: from one flare to the next, seconds                                             | 210                       |
| Asset recovery: a settlement that isn't found gets a mark after, from the camp centre, seconds                   | 300                       |
| Asset recovery: from when a group first joins to the units that come for it, seconds                             | 30                        |
| Asset recovery: from when the last group is safe to the last attack, seconds                                     | 30                        |
| Asset recovery and Short supply: guards of a settlement or a refinery notice and chase within, tiles             | 7 and 11                  |
| Asset recovery and Short supply: guards of the camp, the same, tiles                                             | 10 and 14                 |
| Workers: an armed unit is beside them within, tiles                                                              | 2                         |
| Workers: an armed unit of their own side is near within, tiles                                                   | 4                         |
| Workers: time until they go over, seconds                                                                        | 3                         |
| Workers, _harder:_ time alone until they go back, seconds                                                        | 5                         |
| Workers: go into a camp centre within this distance of its edge, tiles                                           | 1.5                       |
| The big strike: fuel in the deposit                                                                              | 1200                      |
| The big strike: what one fuel rig drains, per second                                                             | 1                         |
| The big strike: most fuel rigs                                                                                   | 3                         |
| The big strike: attacks of Shinsei's when so much is drained                                                     | 10%, 30%, 50%, 70%        |
| The big strike: from when the deposit is empty to the last attack, seconds                                       | 30                        |
| The big strike: packs when so much is drained                                                                    | 20%, 40%, 60%, 80%        |
| The big strike: size of those packs, nippers                                                                     | 5, 6, 2 × 5, 2 × 6        |
| The big strike: size of the pack at the deposit, nippers                                                         | 5                         |
| The big strike: how near a unit of the player's wakes the pack at the deposit, tiles                             | 6                         |
| The big strike: from the camp centre to the first flare's announcement without a radar, seconds                  | 240                       |
| The big strike: from one flare to the next, seconds                                                              | 200                       |
| Short supply: harvesters of Shinsei's at the start, and the most at once                                         | 6                         |
| Short supply: a lost harvester is replaced after, seconds                                                        | 90                        |
| Short supply: a patrol notices and chases within, tiles                                                          | 6 and 9                   |
| Hostile takeover, _harder:_ the times                                                                            | As in mission 6           |
| Hostile takeover, _harder:_ the first raid whose living units have a mutation                                    | 1                         |
| Run on the bank, _harder:_ time to prepare, seconds                                                              | 180                       |
| Run on the bank, _harder:_ from the start of the attack to each wave, seconds                                    | 0, 80, 170, 260, 350, 470 |

One fuel rig drains the deposit in 20 minutes, and three in less than 7.

| Shinsei's units                                       | Augmented troopers | Rocket infantry | Tamed beasts | Main tanks | Chimera | Gun turrets |
| ----------------------------------------------------- | ------------------ | --------------- | ------------ | ---------- | ------- | ----------- |
| Asset recovery: first settlement                      | 2                  | None            | None         | None       | None    | None        |
| Asset recovery: second settlement                     | 2                  | 1               | 1            | None       | None    | None        |
| Asset recovery: third settlement                      | 3                  | 1               | 2            | 1          | None    | 1           |
| Asset recovery: camp                                  | 3                  | 2               | 2            | 2          | None    | 2           |
| Asset recovery: raid                                  | 2                  | 1               | 2            | None       | None    | None        |
| Asset recovery: for a group                           | 1                  | None            | 2            | None       | None    | None        |
| Asset recovery: last attack                           | 4                  | 2               | 4            | 2          | None    | None        |
| _Harder:_ first settlement                            | 2                  | 1               | None         | None       | None    | 1           |
| _Harder:_ second settlement                           | 3                  | 1               | 2            | None       | None    | 1           |
| _Harder:_ third settlement                            | 4                  | 2               | 2            | 2          | None    | 2           |
| _Harder:_ camp                                        | 3                  | 2               | 2            | 3          | None    | 3           |
| _Harder:_ raid                                        | 3                  | 1               | 2            | 1          | None    | None        |
| _Harder:_ for a group                                 | 2                  | None            | 3            | None       | None    | None        |
| _Harder:_ last attack                                 | 5                  | 3               | 5            | 3          | 1       | None        |
| The big strike: at 10%, from the east                 | 2                  | None            | 3            | None       | None    | None        |
| The big strike: at 30%, from the south                | 2                  | 1               | 3            | 1          | None    | None        |
| The big strike: at 50%, from both                     | 3                  | 1               | 4            | 1          | None    | None        |
| The big strike: at 70%, from the east                 | 3                  | 2               | 4            | 2          | None    | None        |
| The big strike: last attack, from both                | 4                  | 2               | 5            | 2          | 1       | None        |
| Short supply: first refinery                          | 2                  | None            | 1            | 1          | None    | 2           |
| Short supply: second refinery                         | 2                  | 1               | 2            | 1          | None    | 3           |
| Short supply: third refinery                          | 3                  | 1               | 2            | 2          | None    | 3           |
| Short supply: each patrol                             | 1                  | None            | 2            | None       | None    | None        |
| Short supply: camp                                    | 3                  | 2               | 2            | 2          | None    | 2           |
| Short supply: raid with three refineries              | 3                  | 1               | 3            | 1          | None    | None        |
| Short supply: raid with two                           | 2                  | 1               | 2            | None       | None    | None        |
| Short supply: raid with one                           | 2                  | None            | 1            | None       | None    | None        |
| Hostile takeover, _harder:_ west pump                 | 3                  | None            | 1            | None       | None    | None        |
| Hostile takeover, _harder:_ middle pump               | 3                  | 1               | 3            | None       | None    | 1           |
| Hostile takeover, _harder:_ east pump                 | 3                  | 2               | 3            | 1          | None    | 2           |
| Hostile takeover, _harder:_ camp                      | 3                  | 2               | 2            | 3          | None    | 3           |
| Hostile takeover, _harder:_ raid                      | 3                  | 1               | 2            | None       | None    | None        |
| Hostile takeover, _harder:_ against a hijacked pump   | 2                  | None            | 3            | None       | None    | None        |
| Hostile takeover, _harder:_ counter-attack, each wave | 4                  | 2               | 4            | 2          | None    | None        |
| Run on the bank, _harder:_ wave 1, from the east      | None               | None            | 5            | None       | None    | None        |
| Run on the bank, _harder:_ wave 2, from the south     | 2                  | 1               | 5            | None       | None    | None        |
| Run on the bank, _harder:_ wave 3, from both          | 2                  | 2               | 6            | 1          | None    | None        |
| Run on the bank, _harder:_ wave 4, from the east      | 3                  | 1               | 6            | 2          | 1       | None        |
| Run on the bank, _harder:_ wave 5, from both          | 4                  | 2               | 8            | 2          | None    | None        |
| Run on the bank, _harder:_ wave 6, from both          | 4                  | 2               | 8            | 3          | 1       | None        |

Every chimera has the mutations thick skin and fast healing, as in mission 6.

## Mission 9

New in 0.8.0. They were tried with the scripts of the tests (D-60.29, D-60.36).

| Value                                                                                               | Amount       |
| --------------------------------------------------------------------------------------------------- | ------------ |
| Substrate and water at the start of Shock treatment                                                 | 2000 and 350 |
| Substrate and water at the start of Through the gardens                                             | 1500 and 300 |
| Great flare: warning, seconds                                                                       | 60           |
| Great flare: length, seconds                                                                        | 75           |
| Great flare: fuel production                                                                        | 0%           |
| Great flare: damage per second to light units in the open                                           | 1            |
| Great flare: time its light takes to rise and to fall, seconds                                      | 6            |
| Shock treatment: from the camp centre to the start of the first great flare, seconds                | 510          |
| Shock treatment: from the start of one great flare to the next, seconds                             | 270          |
| Shock treatment: from the camp centre to the raid before the first great flare, seconds             | 200          |
| Shock treatment: tamed beasts of a raid with a great flare leave after the others, seconds          | 25           |
| Shock treatment: a unit has reached the shade by a way into the city within, from its middle, tiles | 4            |
| Most time for the last radio messages after the ruins are searched, seconds                         | 80           |
| Guards of a part of the city notice and chase within, tiles                                         | 9 and 13     |
| Guards of another group come to help within, with a working radar, tiles                            | 30           |
| A unit searches the ruins within, from their edge, tiles                                            | 2            |
| Through the gardens: guards of a garden notice and chase within, tiles                              | 8 and 12     |
| Through the gardens: a camp centre takes a garden within, from the garden's middle, tiles           | 8            |
| Through the gardens: from when a garden is taken to the packs that come for it, seconds             | 40           |
| Through the gardens: size of those packs, nippers                                                   | 5, 6, 2 × 5  |
| Through the gardens: from the first camp centre to the first raid, seconds                          | 240          |
| Through the gardens: from one raid to the next, seconds                                             | 180          |
| Through the gardens: from the first camp centre to the first flare's announcement, seconds          | 240          |
| Through the gardens: from one flare to the next, seconds                                            | 210          |
| Fuel plants in the city: Shock treatment, Through the gardens                                       | 4 and 6      |

A great flare costs a unit in the open 75 health: more than half of a squad of rifle infantry, and three quarters of one of rocket infantry.

| Shinsei's units                              | Augmented troopers | Rocket infantry | Tamed beasts | Main tanks | Chimera | Gun turrets |
| -------------------------------------------- | ------------------ | --------------- | ------------ | ---------- | ------- | ----------- |
| Shock treatment: north-west way in           | 3                  | 1               | 2            | 2          | None    | 4           |
| Shock treatment: north-east way in           | 3                  | 1               | 2            | 2          | None    | 4           |
| Shock treatment: head office                 | 4                  | 2               | 3            | 2          | 1       | 4           |
| Shock treatment: raid before the first flare | 2                  | None            | 2            | None       | None    | None        |
| Shock treatment: raid with each great flare  | 3                  | 1               | 4            | None       | None    | None        |
| Through the gardens: first garden            | 3                  | 1               | 1            | 1          | None    | 3           |
| Through the gardens: second garden           | 2                  | 1               | 2            | 2          | None    | 3           |
| Through the gardens: third garden            | 3                  | 1               | 2            | 3          | None    | 5           |
| Through the gardens: city                    | 4                  | 1               | 3            | 3          | 1       | 8           |
| Through the gardens: raid, no garden taken   | 2                  | 1               | 2            | 1          | None    | None        |
| Through the gardens: raid, one garden taken  | 2                  | 1               | 3            | 2          | None    | None        |
| Through the gardens: raid, two or three      | 3                  | 2               | 3            | 2          | None    | None        |

The chimera has the mutations thick skin and fast healing, as in the missions before. In Through the gardens, 6 fuel plants feed 19 gun turrets, 4 gene clinics, a barracks, a vehicle factory and a radar, which
need 600, as much as the plants make. A flare leaves 300, which is enough for the turrets (AC-ECO-004.4). Each garden that is lost needs no fuel any more, so more plants have to be lost for a flare to stop the turrets that are left:

| Gardens lost, turrets included | Fuel needed | Fuel plants to destroy |
| ------------------------------ | ----------- | ---------------------- |
| None                           | 600         | 1                      |
| The first                      | 510         | 1                      |
| The first two                  | 420         | 2                      |
| All three                      | 290         | 4                      |

The table is for gardens that are lost in the usual order. The third has more gun turrets than the others, so the numbers differ a little in another order.

While everything stands, the radar stops as soon as one plant is lost in both missions, because there is less fuel than the city needs then (AC-RAD-001.2). In Through the gardens it takes four plants once all gardens are lost.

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

The last three missions are new in 0.4.0. The harder versions of The hot edge and The dark edge have the same charges.

New in 0.6.0, for mission 6. Every mission also has the charges for air, shade and lost units of the table above:

| Charge                          | Hostile takeover | Run on the bank | Collateral, _harder_ |
| ------------------------------- | ---------------- | --------------- | -------------------- |
| Interest                        | 1.4%             | 1.4%            | 1.4%                 |
| Victory bonus                   | −20,000          | −20,000         | −20,000              |
| Restructuring of your loan      | 20,000           | 20,000          | 20,000               |
| Lease of camp centre            | 18,000           | None            | 18,000               |
| Manager's room                  | 5,200            | 5,200           | 5,200                |
| Window of the same              | 1,200            | 1,200           | 1,200                |
| Larger desk                     | 640              | 640             | 640                  |
| Licence to pump water           | 9,600            | None            | None                 |
| Legal costs of a takeover       | 3,300            | None            | None                 |
| Manager's share of city defence | None             | 24,000          | None                 |
| Doors                           | None             | 1,180           | None                 |
| Storage of seized tower         | None             | None            | 7,500                |
| Broadcast licence               | None             | None            | 240                  |
| **Pay**                         | 21,000           | 21,000          | 21,000               |

The victory bonus has a minus sign because it is a credit among the charges. Pay is written without one, as above, and is taken off too. The
restructuring takes back the same amount as the bonus. The loan costs more interest from then on.
Collateral as mission 5 keeps its charges of above, so its two versions differ, unlike those of The hot edge and The dark edge.
The victory bonus and its restructuring are only on the statement of mission 6, whichever mission that is (AC-WAR-005.4).

New in 0.7.0, for missions 7 and 8. The charges for air, shade and lost units come on top here too:

| Charge                          | Asset recovery | The big strike | Short supply | Hostile takeover, _harder_ | Run on the bank, _harder_ |
| ------------------------------- | -------------- | -------------- | ------------ | -------------------------- | ------------------------- |
| Interest                        | 1.4%           | 1.4%           | 1.4%         | 1.4%                       | 1.4%                      |
| Lease of camp centre            | 18,000         | 18,000         | 18,000       | 18,000                     | None                      |
| Manager's room                  | 5,200          | 5,200          | 5,200        | 5,200                      | 5,200                     |
| Window of the same              | 1,200          | 1,200          | 1,200        | 1,200                      | 1,200                     |
| Larger desk                     | 640            | 640            | 640          | 640                        | 640                       |
| Transport of twelve workers     | 7,200          | None           | None         | None                       | None                      |
| Reopening of twelve accounts    | 1,440          | None           | None         | None                       | None                      |
| Licence to drain fuel           | None           | 14,500         | None         | None                       | None                      |
| Lease of a hole                 | None           | 2,300          | None         | None                       | None                      |
| Damage to future property       | None           | None           | 9,900        | None                       | None                      |
| Stocktaking                     | None           | None           | 860          | None                       | None                      |
| Licence to pump water           | None           | None           | None         | 9,600                      | None                      |
| Legal costs of a takeover       | None           | None           | None         | 3,300                      | None                      |
| Complaints from patients        | None           | None           | None         | 4,100                      | None                      |
| Manager's share of city defence | None           | None           | None         | None                       | 28,000                    |
| Doors                           | None           | None           | None         | None                       | 1,180                     |
| Removal of large animals        | None           | None           | None         | None                       | 2,600                     |
| **Pay**                         | 21,000         | 21,000         | 21,000       | 21,000                     | 21,000                    |

The harder Asset recovery has the same charges. The normal Run on the bank as mission 7 has those of mission 6 without the bonus and the restructuring. Before
interest, each of these missions already costs more than it pays, so the debt grows with each (AC-STO-004.3).

New in 0.8.0, for mission 9. The charges for air, shade and lost units come on top here too:

| Charge                     | Shock treatment | Through the gardens |
| -------------------------- | --------------- | ------------------- |
| Interest                   | 1.4%            | 1.4%                |
| Lease of camp centre       | 18,000          | None                |
| Lease of four camp centres | None            | 64,000              |
| Manager's room             | 5,200           | 5,200               |
| Window of the same         | 1,200           | 1,200               |
| Larger desk                | 640             | 640                 |
| Use of a great flare       | 8,800           | None                |
| Damage to plants           | None            | 3,100               |
| Confidentiality            | 4,900           | 4,900               |
| Victory party, compulsory  | 260             | 260                 |
| **Pay**                    | 21,000          | 21,000              |

Before interest, both already cost more than they pay, so the debt grows (AC-STO-004.3). The charges for the great flare
and the four camp centres are the same however the city was won. Penrose names the
charge for the great flare in the hub, and Brandt the one for confidentiality.
