# Game design

> Status: **Draft**

This is a copy of the
[Clavis Stellarum design document](https://claude.ai/artifact/1yXKkdjpCjQY2GMHVDHRkD),
taken on 22 December 2026. That document is the master copy, so design changes
are made there first. Agreed points are numbered in
[decisions.md](../architecture/decisions.md), and terms are defined in the
[glossary](glossary.md).

## Overview

In Clavis Stellarum, Latin for "a key to the stars", three rival powers from
Earth fight for humanity's first interstellar outpost, on a planet that starts
to fight back. It is a real-time strategy game inspired by Dune 2, Command &
Conquer and StarCraft, in a setting drawn from literary cyberpunk.

It is a single-player browser game for desktop and mobile, playable offline once
loaded, with clean, flat vector art.

Each section separates two kinds of idea:

- **Settled:** agreed, and safe to build on.
- **Proposed:** suggested but not agreed, and free to change or drop.

## Setting

The whole game takes place on one planet in the closest star system, 100–200
years from now.

### Settled

- Humanity is taking its first steps in interstellar travel, and this is its
  first outpost outside the Solar System.
- Earth's environment is declining, while megacorporations fight each other and
  the governments.
- Earth is too far away to oversee the outpost or hold anyone to account. The
  factions can wage full-scale war with few consequences back home.
- Cyberpunk comes through the story, the narrative and the mini games in the
  central city between missions. The missions themselves play as classic
  real-time strategy.

- **The planet is Proxima b**, a real planet orbiting Proxima Centauri, about
  4.2 light years away. A message takes over four years to reach Earth, so the
  war could be over before anyone there hears of it.
- **One side always faces the star.** That gives a scorched side, a frozen side
  and a belt of permanent twilight between them. The belt suits people best, so
  the action happens there.
- **The tone is serious, with dry, dark humour.** The humour comes from the
  systems people live under, such as an invoice for the air a soldier breathed
  during a mission.

### Proposed

- **Colonies are corporate towns.** Settlers owe money for their passage, rent
  their air and carry implants they don't own.

## Factions

There are three playable factions, and each wants the planet for a different
reason.

### Settled

| Faction | Who they are                                                                                                               | Why they fight                                                                                       |
| ------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Red     | El Mandato: a totalitarian government from the Americas, one of many governments on Earth and the first to reach the stars | Full control of the planet, as the gateway to other worlds                                           |
| Green   | Shinsei Biotech: an East Asian biotech corporation, inspired by those of Japan, Korea and China                            | A new life in a pristine environment, and life-sustaining resources to export to Earth               |
| Blue    | Hartmann-Valois: a European energy corporation, inspired by those of Germany, France and the UK                            | To harvest a fuel that makes starships practical, created in the planet's crust by the star's flares |

The names carry meaning. "El Mandato" is Spanish for "the mandate", because the
Americas are not only English-speaking. "Shinsei" can be written 新生, Japanese
for "new life". "Hartmann-Valois" joins a German and a French surname.

This document also calls the factions red, green and blue, after their colours.

Each faction also has one unique rule:

| Faction | Unique rule                                                                                                                                                                                      | How it feels                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Red     | **Surveillance and propaganda:** red sees more of the map through its towers, and its troops fight better near them                                                                              | Strongest on ground it already controls       |
| Green   | **Mutation:** units heal, and mutate as they survive                                                                                                                                             | Keeping units alive pays off                  |
| Blue    | **Overcharge:** blue pushes spare fuel into its buildings and shields for a short boost, such as faster production or stronger turrets. If a flare hits at the wrong moment, it risks a blackout | Hits hardest in short bursts, then is exposed |

### Proposed

| Faction | Story                                                                                                                                                    | Army                                         |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Red     | Controls people through law, propaganda and surveillance                                                                                                 | Heavy armour backed by infantry              |
| Green   | Changes people, who become licensed property. Exports genomes, medicines and designer organisms, because bulk goods are hard to justify over light years | Cheaper units that grow stronger over time   |
| Blue    | Uses its hold on starship fuel to decide who travels and who gets left behind                                                                            | Few, expensive, high-tech units with shields |

Blue's fuel would set all three motives against each other. Red's gateway is
worthless without it, and extracting it kills the living world that green wants.

## Campaign

Each faction founds its own central city, and the ultimate goal is to reach and
destroy the central cities of its opponents.

### Settled

- **Length:** the player plays 12 missions in each campaign: three tutorial
  missions, eight chosen from pairs, and the final mission. Because skipped
  missions come back only once, red's campaign needs up to 16 missions made, and
  green's and blue's up to 17.
- **Exploration stage:** the first three missions are the tutorial. Each faction
  lands, establishes its central city, explores the surrounding area and has
  small skirmishes with the others.
- **Central cities:** each city is its faction's main hub for research,
  recruitment and more, shown as a hub screen between missions. The City hub
  section covers it in detail. In some later missions, the city comes under
  attack.
- **Two endings per faction:** each campaign tells one fixed story, and the
  player obeys the system or turns on it. They make that choice by how they play
  the final mission.
- **The player's rise:** the player is the protagonist, an ordinary person who
  starts out commanding a tiny recon squad. They grow in rank and take charge of
  more complex operations.
- **The tutorial teaches one step at a time.** The three missions cover
  movement, combat and then base building, and each ends with a discovery.
- **Each protagonist has an arc:**
  - Red's faith in the propaganda cracks, for example over an order to fire on
    their own settlers.
  - Green's body changes with each promotion, until they belong to the paradise
    but are hardly human.
  - Blue's debt never seems to shrink, however hard they work to clear it.

| Faction | Landing area                                                                                    | Early missions                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Red     | The middle of the belt, to keep the corporations apart                                          | Establish control while facing storms and skirmishes with both sides                                               |
| Green   | The eastern end of the belt, at the edge of the dark side, with extensive flora and fauna       | Explore the native life, face the first conflicts with it, and start researching new biotech to sell back to Earth |
| Blue    | The western end of the belt, at the edge of the hot side, rich in fuel but prone to star flares | Research defensive technology first                                                                                |

| Faction | Protagonist                                                                                                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red     | A volunteer brainwashed by propaganda, eager to serve their country among the stars                                                                                                                         |
| Green   | Someone desperate to leave Earth for a green paradise. The corporation recruits them, augments them with biotech and sends them in as a soldier instead of giving them the peaceful life they were promised |
| Blue    | A corporate drone whose heavy debt leaves them no choice in life. The corporation sends them off world with a promise to clear it                                                                           |

### Settled: the order of the wars

Red is the strongest faction and holds the middle of the belt. Conflict with it
is inevitable, but green and blue try to eliminate each other first, to gain an
advantage over red. They capture land towards each other by making a detour
around red.

![Map of the belt, with the hot side at the top: blue in the west, red in the middle and green in the east](images/belt-map.svg)

| Faction | First                       | Then                                        | Finally                                                          |
| ------- | --------------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| Red     | Skirmishes with both rivals | Advances in both directions                 | The player chooses which rival to eliminate first and which last |
| Green   | Skirmishes with red         | Goes around red and fights a war with blue  | Takes on red                                                     |
| Blue    | Skirmishes with red         | Goes around red and fights a war with green | Takes on red                                                     |

### Proposed

- **Each landing area has its own character:**
  - Green lands in a glowing, bioluminescent jungle.
  - Red lands where hot and cold air meet and cause the storms.
- **The main theme is the rise in rank.** The player starts as someone the
  system throws away and ends up throwing others away. The last mission could
  make them send out a recon squad just like their first.
- **Red is stronger through numbers.** In the other two campaigns it holds more
  land and has more camps, but its units follow the same rules as everyone
  else's.

### Settled: fitting the wars into 12 missions

| Missions | Green and blue                                 | Red                                                       |
| -------- | ---------------------------------------------- | --------------------------------------------------------- |
| 1–3      | Tutorial, with the first skirmish against red  | Tutorial, with a skirmish on each side                    |
| 4–5      | Skirmishes with red, and the way around it     | First advances to the east and west                       |
| 6–8      | War with the other corporation                 | War on both fronts                                        |
| 9        | Destroy the other corporation's city           | War on both fronts                                        |
| 10       | War with red                                   | War on both fronts                                        |
| 11       | War with red                                   | Destroy the first rival's city, chosen by the player      |
| 12       | Attack red's city, where the ending is decided | Attack the last rival's city, where the ending is decided |

- **Red's choice uses the rule for skipped missions.** The two enemy cities are
  the pair offered for mission 11. The one the player leaves comes back as the
  final mission, harder, because it had time to prepare. Each city therefore has
  to work as mission 11 and as the final mission.
- **Mission 9 is an exception to that rule.** Green and blue choose between two
  ways to attack the same city, so the other way doesn't come back. These two
  campaigns therefore need up to 17 missions made, instead of 16.
- Red's mission 10 is another exception. The player weakens one of the two enemy
  cities, and the option they turn down doesn't come back.
- **The detour offers two routes.** The hot edge has more fuel and worse flares.
  The dark edge has ice for water and more wildlife.

The first full outline is settled: the
[Hartmann-Valois campaign](campaigns/hartmann-valois.md).

Green's outline is settled too:
[Shinsei Biotech campaign](campaigns/shinsei-biotech.md).

Red's outline is settled too: [El Mandato campaign](campaigns/el-mandato.md).

### Settled: the endings

Each campaign outline describes how its final mission offers the two endings.
Neither ending is the good one. Obeying wins the war but costs the protagonist
themselves, while rebelling keeps them human at everyone else's expense.

| Faction | Obey                                                                                      | Turn on it                                                                            |
| ------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Red     | Wins the planet and becomes its governor, making the propaganda that once fooled them     | Broadcasts the truth and breaks away from Earth, which won't know for four years      |
| Green   | Patents the ecosystem and becomes the corporation's finest product, no longer quite human | Sides with the planet and drives everyone out, including their own people             |
| Blue    | Has the debt cleared and is promoted to sending other debtors to die                      | Destroys the debt records and the fuel works, stranding everyone, themselves included |

In the final mission, the player is ordered to destroy the last enemy city. They
either carry it out or turn their army on their own side.

## City hub

Between missions, the player returns to their faction's central city to plan,
research, build and talk to the people who live there. This is where most of the
cyberpunk lives.

### Settled

- **Mission briefing:** the player chooses between two missions to take on next.
  The first three missions are the tutorial and offer no choice.
- **Skipped missions come back once.** The mission the player turns down returns
  in the next choice, but harder, because the enemy has had time to prepare.
- **One build and one research per visit:** before each mission, the player can
  construct or upgrade one building and do one research, if any is available.
  There is no currency to manage.
- **Research:** each faction has its own research, which gives permanent
  improvements.
- **Green's research** unlocks mutations, but units must still acquire them in
  combat. Each research adds a mutation to the pool and gives all green units a
  small stat increase, so they don't start from scratch in every mission. The
  increase is smaller than other factions get, so a new green unit is slightly
  weaker than its rivals and a mutated veteran is stronger.
- **Build mode:** the player places one of a few buildings or upgrades an
  existing one, and the work is completed during the next mission. New buildings
  open areas of research, add services such as a bar with more dialogue, and
  unlock the other two mini games.
- **Not everything fits in one campaign.** There are slightly more buildings and
  upgrades than chances to build, so two players end up with different cities.
- **Mini games:** there are three puzzle games, and the player can play only one
  before each mission. Winning gives a small boost for that mission. Only one
  mini game is available at the start.
  - One improves units.
  - One improves buildings.
  - One improves resource gathering.
- **People:** the player explores the story through dialogue with the hub's
  inhabitants.
- **Story during missions:** short radio messages carry it, and they never stop
  the game. Longer conversations happen in the hub.
- **Saving:** the game saves automatically after each mission.
- **The hub opens up during the tutorial:** people after the first mission,
  research after the second, and build mode and the first mini game after the
  third.
- **City attacks damage the hub.** A building the player fails to protect stops
  working until it is rebuilt. Rebuilding uses that visit's one build. The
  people in it survive and return with it.

### Proposed: how it fits together

- **Mini games can be skipped or lost safely.** The player gets one attempt
  before each mission, and losing only means no boost.

### The mini games

The three games are settled, including their boosts, mechanics and sizes. All
three can be tried in the [playable prototype](../../prototypes/mini-games/).

| Mini game      | Puzzle                                                                                           | Boost              | Available                   |
| -------------- | ------------------------------------------------------------------------------------------------ | ------------------ | --------------------------- |
| Supply hack    | Break into a rival's supply network by finding a path past its security                          | Resource gathering | From the start              |
| Implant tuning | Repeat a growing signal from memory to push soldiers' implants and robots past their safe limits | Units              | After building the clinic   |
| Grid rerouting | Rotate and connect power lines to feed the camp's systems                                        | Buildings          | After building the workshop |

Each game takes one or two minutes, works with taps alone and tests a different
skill. The game generates a new puzzle each time and checks that it can be
solved. Puzzles get larger as the campaign goes on.

**Supply hack: deduction and risk**

1. The player sees a grid of hidden network nodes, with an entry point on one
   side and the supply store on the other.
2. Tapping a node next to the current path opens it. A safe node shows how many
   of its neighbours hold security traps.
3. The player uses those numbers to work out a safe route.
4. Reaching the store wins. Hitting a third trap triggers the alarm and loses.

**Implant tuning: memory**

1. The player sees a small panel of implants, each with its own symbol.
2. The implants light up one after another, and the player taps them in the same
   order.
3. The signal gets one pulse longer each round. A mistake replays the signal.
4. Finishing three rounds wins. The third mistake burns out the implant and
   loses.

**Grid rerouting: speed**

1. The player sees a grid of scrambled power lines, with a reactor and several
   camp systems.
2. Tapping a tile rotates it by a quarter turn. Lines light up as soon as they
   connect to the reactor.
3. A flare is approaching, shown as a countdown. Later puzzles add burnt-out
   tiles that can't turn.
4. Powering every system before the flare hits wins. Running out of time loses.

The three sizes give each game its progression through the campaign:

| Mini game      | Small                              | Medium                             | Large                              |
| -------------- | ---------------------------------- | ---------------------------------- | ---------------------------------- |
| Supply hack    | 5 × 6 nodes, 7 traps               | 6 × 7 nodes, 11 traps              | 7 × 8 nodes, 16 traps              |
| Implant tuning | 4 implants, 3 to 5 pulses          | 6 implants, 4 to 6 pulses          | 9 implants, 5 to 7 pulses          |
| Grid rerouting | 4 × 5 tiles, 3 systems, 60 seconds | 5 × 6 tiles, 4 systems, 75 seconds | 6 × 7 tiles, 5 systems, 90 seconds |

### The hub buildings

There are five buildings, and each can be upgraded once. An upgrade uses that
visit's one build.

| Building         | What it adds                                                                        | Upgrade                                                                              |
| ---------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Bar              | More people to talk to, with rumours about upcoming missions                        | An informant, who reveals enemy forces and hazards before the player picks a mission |
| Clinic           | Research for units, and the implant tuning mini game                                | Advanced unit research, and a stronger implant tuning boost                          |
| Workshop         | Research for buildings, and the grid rerouting mini game                            | Advanced building research, and a stronger grid rerouting boost                      |
| Market           | Research for harvesting and water, and traders to talk to                           | Advanced harvesting research, and a stronger supply hack boost                       |
| Faction landmark | Research for the showpiece unit, and a view of how the system traps the protagonist | A stronger showpiece unit, and the last part of the protagonist's personal story     |

The landmark is different for each faction:

| Faction | Landmark                                  | The trap                                                                                     |
| ------- | ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| Red     | Loyalty office, with a loyalty rating     | A high rating unlocks better equipment, but reporting people is the quickest way to raise it |
| Green   | Gene lab                                  | Upgrades make the protagonist stronger and less human                                        |
| Blue    | Debt office, with the debt always on show | Missions pay it down, but air, repairs and medical care push it back up                      |

## Gameplay

The factions follow the Command & Conquer model: a common base of technology,
with clearly different armies and tactics.

### Settled

- All technology comes from Earth, so the factions share a lot of it.
- Native wildlife is an obstacle for every player, including hordes that attack
  bases.
- Environmental cataclysms damage bases, which players then have to repair.
- **Three resources:**
  - **Fuel** powers buildings. It is a constant production level, like power in
    Dune 2, supplied by fuel buildings in the base. Star flares can cut
    production for a while, so buildings slow down or go dark. Large fuel
    deposits appear as mission objectives.
  - **Water** comes from a few fixed springs or ice deposits that players have
    to hold. The supply never runs out. It pays for hiring units, including
    vehicle crews.
  - **Substrate** is the building material. Harvesters gather it from open
    fields, which are limited and never regrow. It pays for buildings and
    vehicles.
- **Small armies:** sending people off world is slow and expensive, and tanks
  can't drive themselves. This is story background only, so there is no
  population to manage.
- **Vehicle crews:** a crewed vehicle costs substrate plus a little water for
  its crew. Water therefore limits most of the army without a population cap.
  Mechs have no crew and cost only substrate.
- **Roster size:** all factions share nine units, and each has three of its own:
  one early, one mid-game and one showpiece. That makes 18 in total.
- **Camps:** missions have proper base building. Players deploy mobile camps,
  like Dune's Mobile Construction Vehicle, to occupy land and protect resource
  gathering. Every building must stand near a deployed camp. Critical
  infrastructure such as research centres stays in the central city.
- **Flares also hurt units:** in missions near the hot side, a flare slowly
  damages infantry and light vehicles in the open. Rock overhangs and wrecks
  protect them.

### Proposed

- **Army size:** about 20 to 40 units per side.
- **Flares and storms:** flares also knock out radar. Storms damage buildings
  and stir up wildlife. Players get a warning before each event, so losses feel
  fair.

## Units and buildings

**Settled:** all units, buildings and rules in this section.

**Still to come:** final names, and exact costs and strengths. Those need
something to play and balance, so the values here are only relative.

### Shared units

The planet is too harsh for people to walk around in. They shelter inside
vehicles or send robots, so only two shared units are people on foot. Infantry
cost water, crewed vehicles cost substrate plus a little water, and the mech
needs no crew and costs only substrate.

| Unit            | Job                                                                                                                                            | Armour | Strong against                                | Weak against                    | Substrate | Water  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------- | ------------------------------- | --------- | ------ |
| Rifle infantry  | Cheap front line in sealed suits                                                                                                               | Light  | Infantry, wildlife                            | Tanks, artillery                | None      | Low    |
| Rocket infantry | Stops vehicles                                                                                                                                 | Light  | Vehicles, buildings                           | Infantry, wildlife              | None      | Medium |
| Mech            | Slow walking robot with weak guns. Deploys into a turret with a much stronger gun, but can never move again. Slow to build, which stops swarms | Heavy  | Infantry when walking, vehicles when deployed | Artillery, rocket infantry      | High      | None   |
| Repair bot      | Repairs buildings and vehicles. Can hijack an enemy building, but is used up doing it                                                          | Light  | Unarmed                                       | Everything                      | Low       | Low    |
| Scout vehicle   | Explores quickly and chases down exposed units                                                                                                 | Light  | Infantry, artillery                           | Tanks, rocket infantry          | Low       | Low    |
| Main tank       | Backbone of an attack                                                                                                                          | Heavy  | Vehicles, buildings                           | Rocket infantry, deployed mechs | Medium    | Low    |
| Artillery       | Hits from far away, but moves slowly                                                                                                           | Light  | Buildings, deployed mechs, grouped infantry   | Anything that gets close        | High      | Low    |
| Harvester       | Gathers substrate from open fields                                                                                                             | Heavy  | Unarmed                                       | Everything                      | Medium    | Low    |
| Mobile camp     | Slow vehicle that deploys into a new camp                                                                                                      | Heavy  | Unarmed                                       | Everything                      | High      | Medium |

### Unique units

| Faction | Stage     | Unit               | What it does                                                                                                                                                                                 |
| ------- | --------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red     | Early     | Fanatic            | A fast runner with no ranged weapon, who explodes on contact with an enemy. The blast destroys any light armoured unit in one hit. Takes a long time to train, so it can't be used in swarms |
| Red     | Mid-game  | Propaganda vehicle | A mobile tower that extends red's vision and makes nearby troops fight better, so red can take its home advantage on the attack                                                              |
| Red     | Showpiece | Land battleship    | A huge, slow tank with several guns. Devastating near red's towers and exposed without an escort                                                                                             |
| Green   | Early     | Augmented trooper  | An indentured settler with implanted biotech. Weak at first, but heals quickly and is the first to mutate                                                                                    |
| Green   | Mid-game  | Tamed beast        | A native animal steered by an implant. A fast melee attacker that breaks up infantry and light vehicles                                                                                      |
| Green   | Showpiece | Chimera            | A lab-grown war animal, branded and patented. It gains a new mutation each time it survives a major fight                                                                                    |
| Blue    | Early     | Arc bot            | A combat robot with a powerful energy weapon. Fires a strong burst, then has to recharge                                                                                                     |
| Blue    | Mid-game  | Shield carrier     | A vehicle that projects a shield over nearby units. Overcharging strengthens it briefly, then it goes dark                                                                                   |
| Blue    | Showpiece | Sunlance           | A crewed beam platform that can cut through a building from long range. Slow to charge and helpless afterwards                                                                               |

Two choices keep the armies away from StarCraft's Zerg and Protoss. Green's
creatures carry implants, brands and patent numbers, and blue's shields come
from a vehicle instead of being built into every unit.

### Shared buildings

These buildings make up a camp, and each must stand near a deployed mobile camp.
They cost substrate to put up. Those marked as fuelled slow down or go dark when
production falls short.

| Building           | Purpose                                                                 | Needs first                          | Fuelled |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------ | ------- |
| Camp centre        | Heart of a camp, which lets the player construct everything else nearby | A mobile camp, which deploys into it | No      |
| Fuel plant         | Raises the constant fuel production                                     | Camp centre                          | No      |
| Substrate refinery | Processes what harvesters bring in, and comes with one harvester        | Fuel plant                           | Yes     |
| Water pump         | Draws water, and can only stand on a spring or ice deposit              | Fuel plant                           | Yes     |
| Barracks           | Hires infantry                                                          | Fuel plant                           | Yes     |
| Vehicle factory    | Builds vehicles, mechs, repair bots and mobile camps                    | Substrate refinery                   | Yes     |
| Radar              | Shows the minimap and warns of flares and storms                        | Barracks                             | Yes     |
| Gun turret         | Defends against ground attack                                           | Barracks                             | Yes     |
| Wall               | Slows attackers and wildlife                                            | Camp centre                          | No      |

### Unique buildings

Each faction gets one, built around its unique rule. It also unlocks the
faction's showpiece unit.

| Faction | Building        | What it does                                                            |
| ------- | --------------- | ----------------------------------------------------------------------- |
| Red     | Broadcast tower | Extends red's vision and makes nearby troops fight better               |
| Green   | Gene clinic     | Heals nearby units and applies the mutations they have earned           |
| Blue    | Capacitor bank  | Stores spare fuel for overcharging. It explodes if destroyed while full |

### Rules

These rules apply to every faction unless they name one.

- **Camps are permanent.** A deployed camp can't pack up and move, so the player
  builds another mobile camp to claim new land.
- **There are no aircraft.** Constant storms and flares explain why nobody
  flies.
- **The player picks green's mutations**, from two options each time.
- **Each player can have one showpiece unit at a time.**

## The living planet

The native life looks like ordinary animals at first, but it is one connected
ecosystem reacting to the war.

### Settled

- Green slowly discovers the connection over the course of the story.
- **Substrate has a double meaning:** it is also the layer that living things
  grow on. Players think they are mining building material, and later learn that
  they have been stripping away the planet's living skin.
- **The first two animals:** a small, fast one that attacks in packs, and a big,
  slow one that leaves units alone until they come close or shoot it. More may
  follow in later missions.

### Proposed

- **Local hostility:** harvesting, pollution and large battles anger the planet
  in that area. Stray animals come first, then organised attacks on whoever does
  the most damage. Players could also bait wildlife into a rival.
- **Each campaign shows part of the truth:**
  - Red treats the wildlife as a pest problem.
  - Blue learns that its fuel helps keep the ecosystem alive, and buries the
    report.
  - Green works out that everything is connected, and tries to patent and
    control it.
- **The planet never speaks** or explains itself, and nobody can play as it. The
  human factions remain the villains.

## Open questions

- Is there a skirmish mode as well as the campaigns?
