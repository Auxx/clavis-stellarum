# Units

> Status: **Draft**

Costs, strengths and speeds are in [values.md](values.md).

## REQ-UNT-001 Unit types

| Unit            | Made in         | Armour | Fights |
| --------------- | --------------- | ------ | ------ |
| Rifle infantry  | Barracks        | Light  | Yes    |
| Rocket infantry | Barracks        | Light  | Yes    |
| Main tank       | Vehicle factory | Heavy  | Yes    |
| Harvester       | Vehicle factory | Heavy  | No     |
| Mobile camp     | Vehicle factory | Heavy  | No     |
| Scout vehicle   | Vehicle factory | Light  | Yes    |
| Repair bot      | Vehicle factory | Light  | No     |
| Arc bot         | Vehicle factory | Light  | Yes    |

- **AC-UNT-001.1** Both factions use the same units with the same values. The arc bot, new in 0.4.0, is
  only blue's.

## REQ-UNT-002 Infantry squads

Infantry are hired, selected and ordered as squads of four soldiers on every
device. One squad counts as one unit. _(My call.)_

- **AC-UNT-002.1** A squad has one health value and is ordered as a whole.
- **AC-UNT-002.2** The number of soldiers shown drops as the squad loses health,
  so that a full squad shows four and a squad below a quarter shows one.
- **AC-UNT-002.3** A damaged squad does as much damage as a full one. _(My
  call.)_

## REQ-UNT-003 Movement

Units find their own way around obstacles.

- **AC-UNT-003.1** A unit reaches any place it can get to, around rocks and
  buildings.
- **AC-UNT-003.2** If the target can't be reached, the unit goes to the nearest
  place it can reach.
- **AC-UNT-003.3** Units never overlap when standing still. A group sent to one
  place spreads out around it.
- **AC-UNT-003.4** 20 units sent through a gap two tiles wide all arrive.
- **AC-UNT-003.5** When a building appears or is destroyed, units on their way
  adjust their route.
- **AC-UNT-003.6** A unit that is standing still makes way for a moving unit of
  its own faction.
- **AC-UNT-003.7** A unit on its way goes only in the direction it faces, and turns
  round the corners of rock and buildings without sliding sideways. Only other units
  can push it aside.

## REQ-UNT-004 Attacking

- **AC-UNT-004.1** A unit ordered to attack moves until the target is in range,
  then fires until the target is destroyed or out of sight. A building that goes
  out of sight is remembered, so the order stands (AC-CTL-002.7).
- **AC-UNT-004.2** A unit with no order fires at enemies in range and doesn't
  chase them.
- **AC-UNT-004.3** Main tanks and scout vehicles can fire while moving. Infantry and arc bots must stop, so
  with a move order they keep going without firing. _(My call.)_
- **AC-UNT-004.4** Units that choose their own target prefer the one they do
  most damage to, and pick the nearest if several are equal.
- **AC-UNT-004.5** Nobody can damage their own faction.

## REQ-UNT-005 Damage and armour

Damage depends on the weapon and on what it hits: infantry, a light vehicle, heavy armour or
a building. Infantry and light vehicles both have light armour (D-8.3), but weapons can do different
damage to them (D-33.3).

- **AC-UNT-005.1** Damage follows the table in values.md.
- **AC-UNT-005.2** One main tank beats one squad of rifle infantry.
- **AC-UNT-005.3** Two squads of rocket infantry beat one main tank.
- **AC-UNT-005.4** One squad of rifle infantry beats one squad of rocket
  infantry.

  AC-UNT-005.2 to 005.4 assume that everyone starts in range at full health.

## REQ-UNT-006 Losing units

- **AC-UNT-006.1** A unit at zero health is destroyed and removed, with a
  visible effect.
- **AC-UNT-006.2** Units don't heal by themselves. A repair bot repairs vehicles (REQ-UNT-008).
- **AC-UNT-006.3** The player is told when a harvester or mobile camp is under
  attack, with a way to jump to it.

## REQ-UNT-007 Scout vehicle

- **AC-UNT-007.1** It is the fastest unit and sees the furthest.
- **AC-UNT-007.2** One scout vehicle beats one squad of rifle infantry. It loses against one squad of
  rocket infantry and against one main tank. As in AC-UNT-005.2, everyone starts in range at full
  health.

## REQ-UNT-008 Repair bot

- **AC-UNT-008.1** A repair bot ordered to one of the player's damaged vehicles or buildings goes
  there and repairs it until it is at full health. The order is the same tap or right click as any
  other.
- **AC-UNT-008.2** A repair bot without an order repairs damaged vehicles and buildings within 4 tiles
  by itself, and goes back to its place afterwards. _(My call.)_
- **AC-UNT-008.3** Repairs cost nothing. _(My call.)_
- **AC-UNT-008.4** Several repair bots on one target repair it faster. A repair bot can't repair
  itself, but another one can.
- **AC-UNT-008.5** It can't repair infantry, buildings that are still rising, or anything of the enemy's.
- **AC-UNT-008.6** While it repairs, both the bot and what it repairs show it.
- **AC-UNT-008.7** _(In 0.3.0 only. Replaced by REQ-UNT-010.)_ It can't hijack buildings.

## REQ-UNT-009 Arc bot

New in 0.4.0. Blue's early unique unit, a combat robot.

- **AC-UNT-009.1** It fires a burst of strong shots, then recharges and can't fire. The player can see on
  the unit whether it is charged.
- **AC-UNT-009.2** It starts a burst only at a target in range. If the target is destroyed, the rest of the
  burst goes at the next one in range.
- **AC-UNT-009.3** One arc bot beats one squad of any infantry, and two squads of rifle infantry. It loses
  against three, and against one main tank. As in AC-UNT-005.2, everyone starts in range at full
  health, and the arc bot is charged.
- **AC-UNT-009.4** It is hit as a light vehicle, and repair bots can repair it.

## REQ-UNT-010 Hijacking

New in 0.4.0, based on D-8.5. The practice battle has it too.

- **AC-UNT-010.1** Repair bots ordered to an enemy building go there and take it over. The order is the same
  tap or right click as any other. With other units selected too, those attack and the repair bots
  only come along. _(My call.)_ In Collateral they all stay where they are, because the tower may not be
  attacked (AC-ENC-004.4, D-44.1). _(My call.)_
- **AC-UNT-010.2** It takes the time in values.md, during which both show it. If the repair bot is destroyed
  or gets another order, nothing has happened.
- **AC-UNT-010.3** The building then belongs to the player with the health it has, and the repair bot is used
  up. It isn't counted as a lost unit. _(The last sentence: my call.)_
- **AC-UNT-010.4** Camp centres, walls and buildings that are still rising can't be hijacked. _(My call.)_
- **AC-UNT-010.5** A hijacked building works like the player's own, wherever it stands, and needs fuel like
  one. A production building makes what the mission lets the player make.
- **AC-UNT-010.6** Red doesn't hijack in this version. _(My call.)_
