# Economy

> Status: **Draft**

All amounts are in [values.md](values.md).

## REQ-ECO-001 Stored resources

Substrate and water are stored and spent. Fuel is not stored (REQ-ECO-004).

- **AC-ECO-001.1** The mission starts with the amounts in values.md.
- **AC-ECO-001.2** The full cost is taken when production or construction
  starts.
- **AC-ECO-001.3** If the player can't afford something, its button says which
  resource is missing, and nothing is taken.
- **AC-ECO-001.4** There is no limit on storage and no limit on the number of
  units (D-7.4). _(My call.)_

## REQ-ECO-002 Substrate

Harvesters gather substrate from open fields and bring it to a refinery. Based
on D-7.3.

- **AC-ECO-002.1** A harvester without an order goes to the nearest known field,
  gathers until it is full, unloads at the nearest refinery and repeats.
- **AC-ECO-002.2** Substrate counts only once it is unloaded. It is unloaded bit by
  bit, so the player's substrate rises while a harvester unloads.
- **AC-ECO-002.3** Each field tile holds a limited amount, visibly shrinks as it
  is used, and never regrows.
- **AC-ECO-002.4** When a field is empty, the harvester moves to the next
  nearest known field. If there is none, it waits, and the player is told.
- **AC-ECO-002.5** Several harvesters share a field and a refinery without
  getting stuck.
- **AC-ECO-002.6** A destroyed harvester loses what it still carries.

## REQ-ECO-003 Water

Water pumps on ice deposits produce water. Based on D-7.2.

- **AC-ECO-003.1** A working pump adds water at a steady rate and never runs
  out.
- **AC-ECO-003.2** Destroying the pump stops its water. The deposit can then be
  used again by either faction.
- **AC-ECO-003.3** With enough fuel, two pumps give twice as much water as one. The
  screen shows how much water the player's pumps add per second at the moment, so
  that a shortage of fuel or a flare can be seen to slow them.

## REQ-ECO-004 Fuel

Fuel plants produce fuel, and fuelled buildings need it. Based on D-7.1.

- **AC-ECO-004.1** The screen shows total production and total need, and warns
  when need is higher.
- **AC-ECO-004.2** When production covers the need, all buildings work at full
  speed.
- **AC-ECO-004.3** When it doesn't, refineries, pumps, barracks and vehicle
  factories slow down to the share that is covered. With 60 fuel for a need of
  100, they work at 60% speed. _(My call.)_
- **AC-ECO-004.4** Gun turrets stop firing when less than half the need is
  covered. _(My call.)_
- **AC-ECO-004.5** Buildings that are slowed or stopped look different on the
  map.
- **AC-ECO-004.6** The rules apply to red in the same way.
- **AC-ECO-004.7** A building that is slowed or stopped by a lack of fuel has a lightning sign on it. One that is still
  rising has none.

## REQ-ECO-005 Flares

A flare from the star cuts fuel production for a while. Based on D-7.1. Fuel
plants keep part of their production, so a player with spare plants suffers
less. _(My call.)_

- **AC-ECO-005.1** Flares come at the times in values.md, varied at random
  within the range given there.
- **AC-ECO-005.2** The player is warned before each flare, with a countdown. The
  radar makes the warning come earlier (REQ-RAD-004).
- **AC-ECO-005.3** During a flare, the light on the map changes and fuel
  production drops for every faction.
- **AC-ECO-005.4** Afterwards, production returns to normal by itself.
- **AC-ECO-005.5** Flares don't damage buildings. What they do to units is in REQ-ECO-006.

## REQ-ECO-006 Flares and units

Based on D-7.8. In a mission near the hot side, a flare slowly damages light units in the open.

- **AC-ECO-006.1** During a flare, every unit with light armour that isn't in shelter (REQ-MAP-004)
  loses health at the rate in values.md. Units with heavy armour don't.
- **AC-ECO-006.2** It applies to every faction alike, except that the player's research can lower what
  their own units lose (REQ-HUB-006). The enemy doesn't look for shelter in this
  version. _(The last sentence: my call.)_
- **AC-ECO-006.3** Each mission says whether its flares damage units. In the tutorial missions they do,
  and in the practice battle they don't (AC-TUT-005.3).
- **AC-ECO-006.4** A unit that is losing health to a flare shows it, and the flare warning says how many
  of the player's units are in the open.
- **AC-ECO-006.5** One whole flare never destroys a unit that had full health.
- **AC-ECO-006.6** Damage from a flare raises no "under attack" alert.

## REQ-ECO-007 Great flares

New in 0.8.0, only in Shock treatment (REQ-WAR-012), based on D-60.4. A **great flare** is far stronger than the others.

- **AC-ECO-007.1** While it lasts, no fuel is produced at all, for every faction and however many fuel plants there are. So everything that needs fuel stops: gun turrets, radars, gene clinics and production.
  What needs none goes on, such as deployed mechs and shields.
- **AC-ECO-007.2** It is announced 60 seconds ahead, with a countdown, with a radar or without.
- **AC-ECO-007.3** Between two of them, the player can always see how long it is until the next one.
- **AC-ECO-007.4** It hurts light units in the open as in REQ-ECO-006, at the lower rate in values.md, so that AC-ECO-006.5 holds although it is longer.
- **AC-ECO-007.5** It looks stronger than a flare. The light rises and falls slowly and never flickers, and units, health bars and marks stay easy to see.
- **AC-ECO-007.6** One that starts during an overcharge ends it with a blackout, as any flare does (AC-BLD-008.7).
- **AC-ECO-007.7** Everything in the interface that tells of a flare calls this one a great flare.
