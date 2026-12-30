# Buildings

> Status: **Draft**

Costs, build times and health are in [values.md](values.md).

## REQ-BLD-001 Deploying a camp

A mobile camp turns into a camp centre. Based on D-7.5 and D-7.6.

- **AC-BLD-001.1** A selected mobile camp has a deploy button. Before
  confirming, the player sees the space the camp centre will take and the area
  where it allows construction.
- **AC-BLD-001.2** It can't deploy where the camp centre doesn't fit or would
  cover ice or substrate, and the game shows which tiles are in the way.
- **AC-BLD-001.3** Deploying removes the mobile camp and can't be undone.
- **AC-BLD-001.4** The player can own several camp centres.

## REQ-BLD-002 Constructing buildings

The player constructs buildings near a camp centre.

- **AC-BLD-002.1** Selecting a finished camp centre shows a construction menu that
  lists every building the mission allows (AC-TUT-001.2). It shows the cost, and what is needed
  first if it isn't available yet.
- **AC-BLD-002.2** Buildings become available as below, as long as the player
  has the building they need.

  | Building           | Needs first        |
  | ------------------ | ------------------ |
  | Fuel plant         | Camp centre        |
  | Substrate refinery | Fuel plant         |
  | Water pump         | Fuel plant         |
  | Fuel rig (0.7.0)   | Fuel plant         |
  | Barracks           | Fuel plant         |
  | Vehicle factory    | Substrate refinery |
  | Gun turret         | Barracks           |
  | Radar (0.5.0)      | Barracks           |
  | Capacitor bank     | Vehicle factory    |
  | Wall               | Camp centre        |

- **AC-BLD-002.3** A building can only be placed within the area around a camp
  centre, on free and revealed ground. A water pump can only be placed on an ice
  deposit, and a fuel rig only on the fuel deposit, at any distance (AC-BLD-010.2).
- **AC-BLD-002.4** While placing, the player sees which tiles are allowed. On
  touch, they can drag the building into position and then confirm or cancel.
- **AC-BLD-002.5** After confirming, the building rises in place over its build
  time. It can be attacked while it rises, and does nothing until it is
  finished.
- **AC-BLD-002.6** Each camp centre constructs one building at a time. _(My
  call.)_
- **AC-BLD-002.11** While the selected camp centre is constructing a building, every
  building in its construction menu is disabled, and the menu shows what is being
  constructed.
- **AC-BLD-002.14** It shows that as a row that fills up as the building rises, like the first unit in a
  training queue (AC-BLD-003.4). Pressing the row cancels the construction.
- **AC-BLD-002.15** A small space separates the buildings for resources (fuel plant, substrate refinery,
  water pump), those that train units (barracks, vehicle factory) and those for defence (radar, gun turret,
  wall). The capacitor bank of 0.6.0 and the fuel rig of 0.7.0 are with those for resources. Where a mission leaves out a whole group, there is no space for it.
- **AC-BLD-002.12** Once a building is confirmed, the construction menu closes. It stays
  closed until the player selects a camp centre again. After cancelling, it comes back.
- **AC-BLD-002.13** While placing, a light green tint lies over the tiles where the
  chosen building can be constructed. It appears together with the building's own
  tiles, and goes when the building is placed or cancelled. D-22.9 says what it leaves out of
  account.
- **AC-BLD-002.7** Cancelling an unfinished building returns its full cost. _(My
  call.)_
- **AC-BLD-002.8** A new building never traps a unit. Units in the way move
  aside.
- **AC-BLD-002.9** A finished refinery comes with one harvester.
- **AC-BLD-002.10** A building can't be placed where it would close the last way
  between two parts of the map, unless it cuts off only a small pocket. The same
  goes for deploying a mobile camp. The player sees that the place isn't allowed.

## REQ-BLD-003 Producing units

Barracks hire infantry, and vehicle factories build vehicles.

- **AC-BLD-003.1** Selecting a production building shows the units it can make,
  with their cost.
- **AC-BLD-003.2** Each production building has its own queue of up to five
  units. _(My call.)_
- **AC-BLD-003.3** The cost is taken when a unit is added to the queue, and
  returned in full if it is cancelled.
- **AC-BLD-003.4** The building shows progress on the unit it is making.
- **AC-BLD-003.5** A finished unit leaves the building and goes to a rally
  point that the player can set.
- **AC-BLD-003.6** If the way out is blocked, the unit waits and leaves as soon
  as there is room.

## REQ-BLD-004 Losing buildings

- **AC-BLD-004.1** A building at zero health is destroyed and frees its tiles.
- **AC-BLD-004.2** Units still in a destroyed building's queue are lost with
  their cost. _(My call.)_
- **AC-BLD-004.3** When a camp centre is destroyed, the other buildings of the
  camp keep working, but nothing new can be constructed there. _(My call.)_
- **AC-BLD-004.4** The player is told when a building is under attack, with a
  way to jump to it.

## REQ-BLD-005 Seeing what is busy

- **AC-BLD-005.1** A camp centre of the player's that is constructing a building, a
  barracks or vehicle factory of theirs that has units in its queue, and a refinery of
  theirs at which a harvester is unloading, shows a small spinner in its corner,
  whether or not it is selected.
- **AC-BLD-005.2** The spinner is there only as long as the building is busy, and
  stands still while the mission is paused.

## REQ-BLD-006 Walls

A wall slows attackers and wildlife down.

- **AC-BLD-006.1** A wall takes one tile, needs no fuel and joins up with the walls beside it.
- **AC-BLD-006.2** The player places a straight line of up to 10 walls at once, by dragging from one
  end to the other, by mouse and by touch. Before confirming, they see the tiles and the total cost.
  Tiles where no wall can stand are left out.
- **AC-BLD-006.3** A line counts as one construction (AC-BLD-002.6). Its walls rise one after another.
- **AC-BLD-006.4** Walls block movement for everyone, and don't block sight or shots.
- **AC-BLD-006.5** AC-BLD-002.10 applies to walls too, so the player always has to leave a gap. That
  also means that enemies can always find a way in, and nobody has to break through a wall to
  reach their target.
- **AC-BLD-006.6** Units never fire at an enemy's wall by themselves while anything else is in range.
  Raiders attack a wall only when it stands within range and nothing else does.

## REQ-BLD-007 Broadcast tower

New in 0.4.0. Red's unique building, which the player can hijack but not construct.

- **AC-BLD-007.1** It shows red what is around it, farther than any other building. Red's guards and raids go
  after what it sees.
- **AC-BLD-007.2** Red's units near it do more damage. The player can see how far that reaches when the tower
  is selected.
- **AC-BLD-007.3** Without fuel it does neither.
- **AC-BLD-007.4** Hijacked, it shows the player what is around it, and makes nobody fight better. _(My call.)_

## REQ-BLD-008 Capacitor bank

New in 0.6.0, based on D-3.5 and D-55. Blue's unique building, which stores spare fuel for overcharging.

- **AC-BLD-008.1** Only blue can construct it, from mission 6 on and in the practice battle. It needs a vehicle factory first.
- **AC-BLD-008.2** While its side produces more fuel than it needs, the bank fills up with the difference, up to the amount
  in values.md. Several banks share the difference evenly. It never empties by itself, and a lack of fuel only
  stops it from filling.
- **AC-BLD-008.3** How full it is shows on the building and in its panel. A full one can be told from the others without colour,
  and the player is told once when a bank is full.
- **AC-BLD-008.4** Selecting a full bank offers the "Overcharge" action. It empties that bank and overcharges all of the player's camps for
  the time in values.md. A countdown shows how long it lasts.
- **AC-BLD-008.5** While it lasts, barracks and vehicle factories work faster and gun turrets do more damage, as in values.md. Shields get stronger (AC-UNT-017.5). This is multiplied with
  research and boosts (D-5.16). Fuel needs don't change.
- **AC-BLD-008.6** Only one overcharge is under way at a time. Banks fill during it, but none can start another.
- **AC-BLD-008.7** If a flare starts during an overcharge, there is a **blackout**: the overcharge ends, every bank of the player's is
  emptied, and all of their buildings that need fuel stop for the time in values.md. After that, the flare counts as usual.
- **AC-BLD-008.8** An overcharge can't be started during a flare. After the warning of one it can. The action then says
  that a flare is coming.
- **AC-BLD-008.9** A bank that is destroyed while it is full explodes and damages everything around it, the player's own units and buildings too. It
  is the only thing that does (AC-UNT-004.5). One that isn't full just falls.
- **AC-BLD-008.10** No opponent has a bank or overcharges in this version, because blue is always the player's.

## REQ-BLD-009 Gene clinic

New in 0.6.0, based on D-53. Green's unique building. The player can hijack it but not construct it.

- **AC-BLD-009.1** Living units of its side within its reach get more health back, also during a fight (AC-UNT-013.2).
- **AC-BLD-009.2** It gives units within its reach the mutations they have earned (AC-UNT-013.4).
- **AC-BLD-009.3** Without fuel it does neither, by the rule for gun turrets (AC-ECO-004.4).
- **AC-BLD-009.4** Hijacked, it does nothing for the player, because none of their units are living ones in the sense of
  AC-UNT-013.1. Its former side has lost it. _(My call.)_
- **AC-BLD-009.5** Its reach shows when it is selected, as that of a broadcast tower does (D-42.4, D-42.5).

## REQ-BLD-010 Fuel rig

New in 0.7.0, only in The big strike (REQ-WAR-007), based on D-58.7 and D-58.8.

- **AC-BLD-010.1** The player constructs it from the construction menu, with the buildings for resources. It needs a fuel plant first.
- **AC-BLD-010.2** It can only stand on the fuel deposit, as a pump can only stand on ice, and there it needs no camp centre near. The deposit
  has room for three.
- **AC-BLD-010.3** A finished one drains the deposit at a steady rate, so three are three times as fast as one. A flare or a lack of fuel doesn't slow it.
- **AC-BLD-010.4** While it drains, it adds to the fuel production of its side, by the rules of a fuel plant (AC-ECO-005.3 included). It goes on doing so when the deposit is empty, so that the camp doesn't go dark before the last attack.
- **AC-BLD-010.5** The deposit visibly shrinks as it is drained.
- **AC-BLD-010.6** Opponents don't hijack it. Repair bots repair it.

## REQ-BLD-011 Head office

New in 0.8.0, based on D-60.2. The building that a city stands or falls with.

- **AC-BLD-011.1** Nobody can construct or hijack it. It needs no fuel, and nobody repairs it.
- **AC-BLD-011.2** It is the largest building on the map, and can be told from all others at the smallest zoom on a phone, without colour.
- **AC-BLD-011.3** Its look changes at two thirds and at one third of its health. Out of sight it looks as the player last saw it.
- **AC-BLD-011.4** Destroyed, it leaves a ruin that stays for the rest of the mission. Units can walk through it, and nothing can be constructed there.
- **AC-BLD-011.5** Its rules belong to any faction, so that El Mandato's city can have one later. Only Shinsei's is drawn in this version.
