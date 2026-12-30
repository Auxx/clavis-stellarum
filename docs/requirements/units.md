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
| Mech            | Vehicle factory | Heavy  | Yes    |
| Artillery       | Vehicle factory | Light  | Yes    |
| Shield carrier  | Vehicle factory | Heavy  | No     |

The mech and the artillery are new in 0.6.0, and the shield carrier in 0.7.0. Shinsei's own units are in REQ-UNT-013 to 016.

- **AC-UNT-001.1** All factions use the same units with the same values. The arc bot, new in 0.4.0, and the shield carrier are
  only blue's. The augmented trooper, the tamed beast and the chimera, new in 0.6.0, are only green's.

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
- **AC-UNT-004.5** Nobody can damage their own faction, except by a full capacitor bank that explodes
  (AC-BLD-008.9).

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
- **AC-UNT-008.5** It can't repair infantry or anything else that is alive, buildings that are still rising, or anything of the enemy's.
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
- **AC-UNT-010.4** Camp centres, walls, a head office (AC-BLD-011.1) and buildings that are still rising can't be hijacked. _(My call.)_
- **AC-UNT-010.5** A hijacked building works like the player's own, wherever it stands, and needs fuel like
  one. A production building makes what the mission lets the player make.
- **AC-UNT-010.6** Red doesn't hijack in this version. _(My call.)_

## REQ-UNT-011 Mech

New in 0.6.0, based on D-8.4 and D-54. A slow robot that every faction has, and that can turn into a turret.

- **AC-UNT-011.1** It costs only substrate and is the slowest thing to make that fights. It walks slowly, has
  heavy armour and weak guns, and must stop to fire.
- **AC-UNT-011.2** A selected mech has the "Deploy" action, as a mobile camp does (AC-BLD-001.1). The player sees the
  tile it will take before confirming. With several mechs selected, each deploys where it stands. It needs no
  camp nearby.
- **AC-UNT-011.3** It can't deploy on ice, substrate, a fuel deposit or shelter, or where it would close the last way between two parts
  of the map (AC-BLD-002.10). The player sees that the place isn't allowed.
- **AC-UNT-011.4** Deploying takes the time in values.md. During it the mech can't fire, and it can't be undone.
- **AC-UNT-011.5** Deployed, it has a much stronger gun with a longer range, turns only its gun, never moves again and
  is never pushed aside. Units and paths go round it. It needs no fuel.
- **AC-UNT-011.6** It is still a unit: it counts as one when it is lost, repair bots repair it, and nobody can hijack it.
- **AC-UNT-011.7** One walking mech beats two squads of rifle infantry and loses against two squads of rocket
  infantry. One deployed mech beats one main tank and two squads of rocket infantry, and loses against
  three. As in AC-UNT-005.2, everyone starts in range at full health.
- **AC-UNT-011.8** Walking and deployed mechs can be told apart at the smallest zoom on a phone, without colour.

## REQ-UNT-012 Artillery

New in 0.6.0, based on D-54. A light vehicle that fires over a long distance.

- **AC-UNT-012.1** It reaches farther than every other weapon and farther than it sees. It fires only at what its side
  sees, so it needs somebody nearer to the target.
- **AC-UNT-012.2** It can't fire at anything nearer than its shortest range. A unit that comes that near is safe from it.
- **AC-UNT-012.3** It must stop to fire. Ordered to attack a target that is too near, it stays where it is and says so by
  not firing. It doesn't back off by itself.
- **AC-UNT-012.4** A shell takes a moment to land, where its target was when it was fired. It damages every enemy within
  the distance in values.md, and nothing of its own side (AC-UNT-004.5). A unit that moves on can escape it.
- **AC-UNT-012.5** Against a deployed mech it does the damage that it does to a building.
- **AC-UNT-012.6** The player sees where a shell will land once it is in the air, if they see that place, also a
  shell of the enemy's. The sign doesn't depend on colour alone.
- **AC-UNT-012.7** One artillery vehicle out of reach destroys a gun turret that somebody else sees, without being hit.
- **AC-UNT-012.8** Without an order, it prefers what it does most damage to, as every unit (AC-UNT-004.4), and counts only its
  target and not what else a shell would hit.

## REQ-UNT-013 Shinsei's living units

New in 0.6.0, based on D-3.4 and D-53. Green's unique rule: its units heal, and mutate as they survive.

- **AC-UNT-013.1** Living units are Shinsei's infantry of every kind, tamed beasts and chimeras. Its vehicles and robots follow the
  rules of everybody's.
- **AC-UNT-013.2** A living unit that hasn't been hit and hasn't fired for 5 seconds gets health back until it is at full health,
  at the rate in values.md. The player sees that an enemy in sight is healing.
- **AC-UNT-013.3** A living unit earns a mutation once it has lost at least half of its full health since the last one, and has then
  been out of the fight for 5 seconds.
- **AC-UNT-013.4** An earned mutation takes effect when the unit is within reach of a working gene clinic (REQ-BLD-009). Until then
  the unit keeps it.
- **AC-UNT-013.5** The mutations are in values.md. A unit has at most two, and never the same one twice. A side that no player
  leads gets one of those that are left at random, from the mission's own random numbers (A-1.14).
- **AC-UNT-013.6** A mutated unit looks different from others of its type, for each mutation in its own way, at the
  default zoom on a phone and without colour.
- **AC-UNT-013.7** More health from a mutation is added to the health the unit has.
- **AC-UNT-013.8** Choosing mutations as a player comes with Shinsei's campaign, not in this version.

## REQ-UNT-014 Augmented trooper

New in 0.6.0. Green's early unique unit, a squad of settlers with implants, made in the barracks.

- **AC-UNT-014.1** It is infantry in everything, squads and damage included (REQ-UNT-002).
- **AC-UNT-014.2** It heals faster than other living units.
- **AC-UNT-014.3** One squad loses against one squad of rifle infantry. With the mutation for health or the one for damage, it
  wins. As in AC-UNT-005.2, everyone starts in range at full health.

## REQ-UNT-015 Tamed beast

New in 0.6.0. Green's mid-game unique unit, a native animal that an implant steers.

- **AC-UNT-015.1** It bites, and is hit as infantry. It is faster than everything but the scout vehicle.
- **AC-UNT-015.2** One beast that is beside its target beats one squad of any infantry and one scout vehicle. It loses against one main
  tank, and one gun turret destroys it before it brings the turret below three quarters of its health.
- **AC-UNT-015.3** It belongs to Shinsei and not to the wildlife. Wildlife attacks it, and it attacks wildlife.
- **AC-UNT-015.4** It is visibly neither a nipper nor a slab: it has a collar with a light, a number on its side and the
  colour of its faction.
- **AC-UNT-015.5** Flares hurt it, because it lives in the open and can't go underground with a collar. _(My call.)_

## REQ-UNT-016 Chimera

New in 0.6.0. Green's showpiece, a war animal grown in a laboratory.

- **AC-UNT-016.1** A side has at most one at a time (D-8.7). One that would come while another is alive doesn't come. _(My call.)_
- **AC-UNT-016.2** It has heavy armour, bites hard and is slow. Three main tanks lose against a chimera without mutations, and five beat it.
  Everyone starts in range at full health.
- **AC-UNT-016.3** In this version it comes with the mutations that a mission gives it, and earns no more. _(My call.)_
- **AC-UNT-016.4** It is by far the largest unit, and can be recognised at every zoom.

## REQ-UNT-017 Shield carrier

New in 0.7.0, based on D-59. Blue's mid-game unique unit, a vehicle that puts a shield over the units round it.

- **AC-UNT-017.1** It is made in the vehicle factory, from mission 7 on and in the practice battle. It has no weapon.
- **AC-UNT-017.2** Its shield covers itself and every unit of its side within the distance in values.md, also while it moves. It covers no
  buildings. A deployed mech is a unit.
- **AC-UNT-017.3** What a weapon would do to a covered unit is taken from the strength of the shield instead, bites and shells included. What is more
  than the shield has left hits the unit. Flares and an exploding capacitor bank go through it.
- **AC-UNT-017.4** A shield that hasn't been hit for a while gets its strength back bit by bit. One that is used up goes **dark**: it covers nobody, and comes
  back at full strength after the time in values.md.
- **AC-UNT-017.5** An overcharge brings all shields of the player's back at full strength, dark ones too, and halves what each hit takes from them. When it ends, also
  by a blackout, all of them go dark for the full time, those that are dark already too. The "Overcharge" action says so while the player has a shield carrier.
- **AC-UNT-017.6** Where shields overlap, each hit goes to the one with the most strength left. Of two that are as strong, that
  of the carrier made first takes it.
- **AC-UNT-017.7** A hit that the shield stops still counts as an attack on the unit: for "under attack" alerts, guards and animals.
- **AC-UNT-017.8** The player sees how far a shield reaches, how strong it still is, when it is hit, and that it is dark, all without
  colour. It never hides a unit, a health bar or a mark.
- **AC-UNT-017.9** Two main tanks with a shield carrier beat two main tanks and lose none, and lose against four. During an overcharge they beat three. Three main
  tanks with one destroy two gun turrets, and no unit loses health. As in AC-UNT-005.2, everyone starts in range at full health.

## REQ-UNT-018 Workers

New in 0.7.0, only in Asset recovery (REQ-WAR-006), based on D-58.3 to D-58.5.

- **AC-UNT-018.1** Workers come in groups of four, which count as one unit. They have no weapon. Nobody attacks them, and nothing hurts them.
- **AC-UNT-018.2** A group belongs to the player or to Shinsei. It goes over to the other side when an armed unit of that side is beside it, and
  no armed unit of its own side near, for the time in values.md. Both distances are there too. While that goes on, the group shows how far it is.
- **AC-UNT-018.3** A group that comes over to the player sets out for the nearest camp centre by itself. The player can select it and order it to move, as any
  unit. Without a camp centre it waits where it is.
- **AC-UNT-018.4** A group that comes over to Shinsei walks back to its settlement.
- **AC-UNT-018.5** A group that reaches a camp centre of the player's goes inside and is safe. It isn't a lost unit, and can't be lost any more.
- **AC-UNT-018.6** In the harder version, a group of the player's that has none of their armed units near for the time in values.md goes over to Shinsei by itself.
  It shows this before it happens.
- **AC-UNT-018.7** Workers can be told from infantry at the default zoom on a phone, and whose they are, without colour.
- **AC-UNT-018.8** The player is told when a group of theirs goes over to Shinsei, with a way to jump to it.
