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

## Weapons

| Weapon          | Damage per second | Time between shots | Range | Light armour | Heavy armour | Building |
| --------------- | ----------------- | ------------------ | ----- | ------------ | ------------ | -------- |
| Rifle infantry  | 12                | 0.5                | 5     | 100%         | 25%          | 25%      |
| Rocket infantry | 24                | 1.5                | 6     | 40%          | 100%         | 100%     |
| Main tank       | 30                | 1.0                | 5.5   | 50%          | 100%         | 100%     |
| Gun turret      | 25                | 0.8                | 7     | 100%         | 100%         | None     |

Damage per second is an average. Each shot does the damage that builds up in the
time between shots, which must be a multiple of 0.05 seconds (one tick, A-1.10).

## Alerts

| Value                                                | Amount |
| ---------------------------------------------------- | ------ |
| Time between "under attack" alerts for the same unit | 10     |

## Flares

| Value                          | Amount     |
| ------------------------------ | ---------- |
| First flare                    | 300        |
| End of a flare to the next one | 180 to 240 |
| Warning before a flare         | 20         |
| Length of a flare              | 30         |
| Fuel production during a flare | 50%        |
| Fade of the light at each end  | 2          |

## Red's guards

Both distances are measured in tiles from the middle of red's camp centre (D-23.1).
_(My call.)_

| Value                                         | Amount |
| --------------------------------------------- | ------ |
| A blue unit this near makes the guards attack | 10     |
| The guards give up a chase beyond             | 15     |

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
