# Wildlife

> Status: **Draft**

The first two animals, based on D-8.11 and D-33. Their strengths are in [values.md](values.md), and
the [prototype](../../prototypes/tutorial/) shows how they look.

## REQ-WLD-001 Wildlife as a side

- **AC-WLD-001.1** Wildlife is an enemy of every faction. Animals never attack each other.
- **AC-WLD-001.2** Animals can't be selected or ordered, and follow the same rules as units for
  movement, vision and damage.
- **AC-WLD-001.3** Flares don't harm wildlife.
- **AC-WLD-001.4** Animals can be told apart from every faction at the default zoom on a phone. One
  that attacks has the marks of an enemy (D-9.8).

## REQ-WLD-002 Nippers

A small, fast animal with light armour that bites.

- **AC-WLD-002.1** Nippers always come in packs of 4 to 6. A pack appears at a nest and stays together
  until it attacks.
- **AC-WLD-002.2** A pack heads for the target the mission gives it, or for the nearest unit if there is
  none. Nippers bite what blocks their way or attacks them.
- **AC-WLD-002.3** A nipper is faster than every unit except the scout vehicle and the tamed beast, so infantry can't run
  from it.
- **AC-WLD-002.4** Two squads of rifle infantry beat a pack of 4 without losing a squad. One squad loses
  against it.
- **AC-WLD-002.5** Rifle infantry beat a pack faster than rocket infantry do.

## REQ-WLD-003 Slabs

A big, slow animal with heavy armour that looks like a boulder.

- **AC-WLD-003.1** A slab grazes where it is and leaves units alone until one of them comes within 2
  tiles or damages it. Harvesters provoke it too.
- **AC-WLD-003.2** A calm slab has no enemy marks, and units never attack it by themselves. The player
  can order them to.
- **AC-WLD-003.3** A provoked slab stands up and shows the marks of an enemy. It goes after whoever
  provoked it last, and hits hard.
- **AC-WLD-003.4** It gives up when it is more than 8 tiles from its place, or when nobody has been in
  its sight for 5 seconds. Then it goes back and is calm again. It doesn't heal.
- **AC-WLD-003.5** Every unit except the mobile camp can outrun it.

## REQ-WLD-004 Nests

- **AC-WLD-004.1** A nest is a place on the map where packs appear. It doesn't block movement, and
  nothing can be constructed on it.
- **AC-WLD-004.2** Nests can't be destroyed in this version. _(My call.)_

## REQ-WLD-005 Wildlife and harvesting

This is what the player discovers in mission 3.

- **AC-WLD-005.1** Each time the player has unloaded a certain amount of substrate, a pack appears at the
  nest nearest to the field where it was gathered, and goes for the harvesters there. The amount is
  in values.md.
- **AC-WLD-005.2** At most 12 nippers are on the map at once in mission 3. A pack that would go beyond
  that comes later.
- **AC-WLD-005.3** After the raid is defeated, animals gather round the field without attacking, while
  the last radio messages are shown.
