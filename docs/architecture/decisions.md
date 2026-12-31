# Architecture decisions

> Status: **Draft**

This document records product and technical decisions that shape the
architecture but are not yet written up as requirements. Each decision will
later move into a requirement (or into the architecture itself); until then,
this document is the source of truth for it.

Decisions are numbered **D-x.y** so that requirements and the architecture can
cite them. Decisions marked _(My call.)_ were proposed during discussion and not
explicitly confirmed; they can be revisited cheaply.

The full game design, with all tables of units, buildings and upgrades, is in
[game-design.md](../product/game-design.md). This document numbers its agreed
points and doesn't repeat the tables. Game ideas that are still only proposed
stay in the game design under "Proposed" and have no number here. What nobody
has decided yet is in [open-questions.md](../product/open-questions.md).

## D-1 Product

- **D-1.1** The game is called Clavis Stellarum, Latin for "a key to the stars".
- **D-1.2** It is a real-time strategy game inspired by Dune 2, Command &
  Conquer and StarCraft, with simple mechanics and simple graphics.
- **D-1.3** It is single player.
- **D-1.4** It runs in desktop and mobile browsers.
- **D-1.5** There is no real backend. All state is saved in the browser.
- **D-1.6** It is playable offline once loaded.
- **D-1.7** Names, units, story and art are original, not copied from other
  games. _(My call.)_

## D-2 Setting and story

- **D-2.1** The whole game takes place on one planet in the closest star system,
  100–200 years from now, at humanity's first interstellar outpost.
- **D-2.2** Earth is too far away to oversee the outpost or hold anyone to
  account.
- **D-2.3** Cyberpunk comes through the story, the dialogue and the hub's mini
  games. Missions play as classic real-time strategy.
- **D-2.4** The native life looks like ordinary animals but is one connected
  ecosystem reacting to the war. Green discovers this over the story.
- **D-2.5** Substrate is also the layer that living things grow on, which
  players learn later.
- **D-2.6** The planet is Proxima b. One side always faces the star, and the
  action happens in the habitable belt between the hot and dark sides.
- **D-2.7** The tone is serious, with dry, dark humour that comes from the systems people live
  under, such as an invoice for the air a soldier breathed during a mission.
- **D-2.8** During missions, the story is told in short radio messages that never stop the game.
  Longer conversations happen in the hub.

## D-3 Factions

- **D-3.1** There are three playable factions: El Mandato (red), a totalitarian
  government from the Americas; Shinsei Biotech (green), an East Asian biotech
  corporation; and Hartmann-Valois (blue), a European energy corporation.
- **D-3.2** Factions follow the Command & Conquer model: a shared base of
  technology with clearly different armies.
- **D-3.3** Each faction has one unique rule: surveillance and propaganda for
  red, mutation for green, overcharge for blue.
- **D-3.4** Green units heal, and mutate as they survive. The player picks each
  mutation from two options.
- **D-3.5** Overcharging risks a blackout if a flare hits at the wrong moment.

## D-4 Campaign

- **D-4.1** Each faction has a campaign of 12 played missions: three tutorial
  missions, eight chosen from pairs and a final mission.
- **D-4.2** A mission the player turns down returns in the next choice, once and
  harder. Red's campaign therefore needs up to 16 missions made, and green's and
  blue's up to 17.
- **D-4.3** The ultimate goal is to destroy the opponents' central cities.
- **D-4.4** Each campaign tells one fixed story with two endings. How the player
  plays the final mission decides whether they obey the system or turn on it.
- **D-4.5** The player is the protagonist, who starts with a tiny recon squad
  and rises in rank.
- **D-4.6** The player's central city comes under attack in some later missions.
- **D-4.7** Blue lands in the west of the belt near the hot side, green in the
  east near the dark side, and red between them.
- **D-4.8** Red is the strongest faction. Green and blue first skirmish with
  red, then go around it to fight each other, and take on red last.
- **D-4.9** Red advances in both directions. Late in its campaign, the player
  chooses which rival to eliminate first and which last.
- **D-4.10** Green and blue destroy the other corporation's city in mission 9
  and attack red's city in mission 12. For mission 9, the player chooses between
  two ways to attack, and the other way doesn't come back.
- **D-4.11** In red's campaign, mission 11 offers both enemy cities. The one the
  player leaves becomes the final mission, harder.
- **D-4.12** The way around red is a choice between the hot edge (more fuel,
  worse flares) and the dark edge (ice for water, more wildlife).
- **D-4.13** Blue's missions, city attacks, unit unlocks and endings are settled
  in the [Hartmann-Valois campaign](../product/campaigns/hartmann-valois.md).
- **D-4.14** Green's missions, city attacks, unit unlocks and endings are settled
  in the [Shinsei Biotech campaign](../product/campaigns/shinsei-biotech.md).
- **D-4.15** Red's missions, city attacks, unit unlocks and endings are settled
  in the [El Mandato campaign](../product/campaigns/el-mandato.md). In its
  mission 10, the option the player turns down doesn't come back.
- **D-4.16** Most missions have a camp, because every faction's goal is to secure land. A few later
  ones may go without for a reason. All of blue's missions 4 and 5 have one, The hot edge included:
  blue takes land step by step and slowly encircles red.
- **D-4.17** The hot edge is no longer a plain convoy. The player deploys a camp in the west, then escorts a
  second mobile camp past red's outpost and deploys it in the east. In The dark edge they clear a
  large ice deposit, put pumps on it and destroy an outpost. In Collateral they hijack a broadcast
  tower from a camp nearby and hold it ([encirclement.md](../requirements/encirclement.md)).

## D-5 City hub

- **D-5.1** The central city is a hub screen between missions, not a map.
- **D-5.2** Each visit allows one build (a new building, an upgrade or a
  rebuild) and one research.
- **D-5.3** There is no currency in the hub.
- **D-5.4** Research is specific to each faction and permanent.
- **D-5.5** Each green research adds a mutation to the pool and gives all green
  units a small stat increase, smaller than other factions get. Units still earn
  mutations in combat.
- **D-5.6** A building started in the hub is completed during the next mission. Research already
  works in the next mission.
- **D-5.7** There are five hub buildings (bar, clinic, workshop, market and
  faction landmark), each upgradable once.
- **D-5.8** There are slightly more buildings and upgrades than chances to
  build, so a player can't have everything in one campaign.
- **D-5.9** Hub buildings damaged in a city attack stop working until rebuilt.
  Hub characters are never killed permanently.
- **D-5.10** The hub opens up during the tutorial: people after the first
  mission, research after the second, build mode and the first mini game after
  the third.
- **D-5.11** Blue's first research offers two options: less flare damage to units, and stronger
  walls. Both are there from the start, before any building.
- **D-5.12** In 0.4.0, three buildings each add two more options to blue's research:
  - Clinic: infantry with more health, or infantry that does more damage.
  - Workshop: turrets that do more damage, or fuel plants that produce more.
  - Market: harvesters that carry more, or pumps that give more water.

  No research lets infantry heal by itself, because healing is what makes green special.

- **D-5.13** A campaign saved in 0.3.0 after mission 3 goes on without the research it missed.
- **D-5.14** What the player chose in the hub can be changed until the next mission is won, also after
  losing it. Then a player who is stuck can try something else. _(My call.)_
- **D-5.15** The new parts of the hub look and work as in the [prototype](../../prototypes/hub/), which Aux
  approved for desktop and phone:
  - Research, Build and Mini game are buttons at the bottom left. Each has a yellow "!" while it can
    still be used in this visit, and then a tick with what was chosen.
  - Each opens a dialog with cards. On a phone it comes up from the bottom.
  - The clinic stands between Stores and Dispatch, the workshop between Dispatch and Survey, and the
    market on the right of the square. Until one is chosen, its place looks as it did in 0.3.0.
  - The marker of a finished clinic or workshop opens its mini game, and that of the market opens
    research. One under construction opens build mode.
  - The choice of a mission shows a small map on each card, with the way it takes around El Mandato
    and the land that blue holds.
- **D-5.16** What research and boosts change in a mission, in detail _(My call.)_:
  - Two for the same thing are multiplied: infantry with sharper infantry and implant tuning does
    1.15 × 1.1 times the damage.
  - Implant tuning is for units, so gun turrets don't get it.
  - A larger harvester load is gathered at the same rate, so it takes 13 seconds and not 10. It is
    unloaded in the same time as before.
  - "25% faster" means that the time is divided by 1.25. Grid rerouting counts for the camp centre too,
    but not for making units.
  - The resource bar still shows the water rate with one decimal, so one faster pump shows as 1.3.
- **D-5.17** Where the buildings in the city differ from the prototype _(My call.)_:
  - They throw a shadow, like everything else in the city.
  - On a screen up to 608 pixels high, a marker on a building shows only the building's name, without
    "Under construction" or the name of the mini game, because two lines don't fit between Stores and
    Survey. A screen reader still reads both.
  - The markers are at slightly different points, so that no label covers another, or the "!" of another,
    with any two of the three buildings. Since 0.6.0 there is room for all four (D-32.18).
- **D-5.18** Where research and build mode differ from the prototype, or it left something open _(My
  call.)_:
  - Whoever starts without research or a building is asked before the briefing, as in the prototype, or
    before the mission if the briefing was seen. That counts for Dispatch too. It is asked once per
    visit, also after a lost mission, but isn't saved, so after closing the page it is asked again.
  - On a phone, the buttons for this visit say what was chosen too. In the prototype they only had a
    tick there.
  - On a narrow screen, what was researched before has a line of its own in the bar at the top.
  - A marker on a building is only there while it leads somewhere. That of a finished market is gone once
    there is no research left to choose.
- **D-5.19** How a mission is chosen, where the prototype left it open _(My call.)_:
  - The hub has one button, "Choose a mission", also when a briefing was heard, so that it stays in one
    row on a small phone. Starting without the briefing is in the dialog, once that mission is picked.
  - The question about research and the building comes after a mission is picked.
  - Leaving a briefing leads back to the choice, with the same mission still picked.
  - Dispatch has the sign of news until both briefings were heard to the end.
  - While only one of the missions is in the game, there is no choice. It is offered like those of the
    tutorial. On a small phone its two buttons then take two rows once the briefing was heard, and cover
    the point of the market's marker, but not its label. A choice doesn't have that.
  - The start screen says "Continue: choose a mission" and names neither.
- **D-5.20** Where the mini games differ from the prototype, or it left something open _(My call.)_:
  - After the attempt, the button and the markers of the clinic and the workshop lead to what came of
    it, also if another game was played.
  - On a narrow screen, the buttons for this visit have one line each for their name and what was
    chosen, and a long name is cut off, because three buttons must not cover the market. The dialog
    has it in full, and a screen reader reads it in full.
  - Going on without a mini game asks nothing, unlike research and the building (AC-HUB-005.3).
  - The time in grid rerouting runs on while the player is asked about giving up, as the board can
    still be seen. Escape at that question goes on playing.
  - After a mistake in implant tuning it says "Wrong, watch again". A screen reader reads the signal by
    the names of the shapes, and can read it again until the first press.
  - Lines with power are wider as well as yellow.
  - The arrow keys move over the tiles, because Tab takes long to get across a board.
  - If the browser refuses to save the attempt, the game starts once that message is closed.

- **D-5.21** Each upgraded clinic, workshop and market adds two options of advanced research and makes the boost of its mini game
  stronger. The options and numbers are in [values.md](../requirements/values.md). They work in the mission after the visit
  in which they are chosen, so an upgrade started after mission 4 already counts for mission 6. _(My call.)_
- **D-5.22** The bar and its upgrade, the informant, come in 0.6.0. The informant lists forces on the cards of the missions, and doesn't show
  them on the map in the mission. _(My call.)_
- **D-5.23** The debt office waits until near mission 10. Its research is for the sunlance, which no mission before 10 has, so until then
  a player would spend a build on a building that does nothing. _(My call.)_
- **D-5.24** The puzzles before mission 6 have the medium size, so that they grow with the campaign (D-6.5). When the large size
  comes isn't decided. _(My call.)_
- **D-5.25** What advanced research and the stronger boosts change in a mission, in detail, beside D-5.16 _(My call.)_:
  - The stronger boost comes in place of the plain one. An upgrade that is still under construction doesn't count yet, and one of a
    damaged building doesn't count either.
  - Faster training and an overcharge are multiplied, so together a unit takes 1 / 2.5 of the time.
  - A longer overcharge doesn't make a blackout longer.
  - With better refining, the player gets whole units while a harvester unloads, and the exact rest at the end. One that is sent
    away halfway can cost them less than one unit.
  - A hijacked building keeps the health it has (AC-UNT-010.3). With tougher buildings its full health is higher from then on, so it
    looks a little damaged and can be repaired up to that.
  - The field, the load on the harvester and the packs that harvesting draws all go by what was gathered.

- **D-5.26** From 0.7.0 on, build mode offers to rebuild a damaged building (D-5.2, D-5.9). It uses the one build of the visit, whatever the
  damage, and brings the building back with its upgrade. Asking twice, once for the building and once for its upgrade, would make a
  player who upgraded worse off than one who didn't. _(My call.)_
- **D-5.27** Whoever turns down the attack on the city a second time loses a second building: the one finished first of those that aren't
  damaged. A building that is being rebuilt at that time is spared, because it still counts as damaged. _(My call.)_

## D-6 Mini games

- **D-6.1** There are three mini games: supply hack (resource gathering),
  implant tuning (units) and grid rerouting (buildings).
- **D-6.2** The player can play one mini game before each mission. Winning gives
  a small boost for that mission only.
- **D-6.3** Supply hack is available from the start. The clinic unlocks implant
  tuning, and the workshop unlocks grid rerouting.
- **D-6.4** Puzzles are generated each time and checked to be solvable.
- **D-6.5** Mechanics and the three sizes of each game are settled as in the
  [prototype](../../prototypes/mini-games/).
- **D-6.6** Implant tuning is a memory game. An earlier version with dials was
  rejected: it is a less common kind of puzzle and got complex too fast to feel
  like a quick break.
- **D-6.7** How the medium puzzles look _(My call.)_:
  - The two more implants are two bars and a lightning bolt. The diamond and the hexagon of the prototype are too close to the
    square and the circle.
  - Burnt-out tiles are cracked and sooty in their corners, so they can be told without colour. Their lines look like any other,
    because the way has to fit them.
  - The medium supply hack has smaller gaps, and on an upright phone less room around it, so that its nodes are still 44 pixels
    wide on the smallest phone. The small one stays as it was.

## D-7 Resources and camps

- **D-7.1** Fuel is a constant production level that powers buildings, like
  power in Dune 2. Flares cut it for a while, and buildings then slow down or go
  dark.
- **D-7.2** Water comes from fixed points, never runs out, and pays for hiring
  units and vehicle crews.
- **D-7.3** Substrate is harvested from open fields that are limited and never
  regrow. It pays for buildings and vehicles.
- **D-7.4** Armies are small, but there is no population to manage.
- **D-7.5** Every mission building must stand near a deployed camp.
- **D-7.6** Camps are permanent. New land needs another mobile camp.
- **D-7.7** Buildings that are not finished neither produce nor need fuel.
  _(My call.)_
- **D-7.8** In missions near the hot side, a flare also slowly damages infantry and light
  vehicles in the open. Rock overhangs and wrecks protect them.

## D-8 Units and mission buildings

- **D-8.1** All factions share nine units, and each has three of its own: one
  early, one mid-game and one showpiece.
- **D-8.2** Few units are people on foot. The planet is harsh, so people shelter
  in vehicles or send robots.
- **D-8.3** Units have light or heavy armour.
- **D-8.4** Mechs cost only substrate. They can deploy permanently into a
  stronger turret, and are expensive and slow to build to stop swarms.
- **D-8.5** Repair bots can hijack an enemy building and are used up doing it.
- **D-8.6** No unit hacks on the battlefield.
- **D-8.7** Each player can have one showpiece unit at a time.
- **D-8.8** There are no aircraft.
- **D-8.9** All factions share nine mission buildings, and each has one of its
  own that also unlocks its showpiece unit.
- **D-8.10** Units don't cut corners. A diagonal step needs both tiles beside it
  free, and a straight leg may not touch a blocked tile even at its corner. This
  never makes a place unreachable. _(My call.)_
- **D-8.11** The first wildlife is two animals: a small, fast one that attacks in packs, and a
  big, slow one that leaves units alone until they come close or shoot it.

## D-9 Art

- **D-9.1** The style is clean, flat vector art, chosen over pixel art. The
  [art set](../../prototypes/art-set/) is the reference.
- **D-9.2** Sprites are drawn by code with Canvas 2D, with no image files. _(My
  call.)_
- **D-9.3** The view is top-down, with light from the upper left, soft offset
  shadows and no outlines. _(My call.)_
- **D-9.4** Each faction uses three shades of one colour. _(My call.)_
- **D-9.5** Units rotate smoothly, and turrets turn separately from hulls. _(My
  call.)_
- **D-9.6** Terrain is drawn with at most 128 device pixels per tile, and scaled
  up beyond that, to limit memory on phones. On a screen with 3 device
  pixels per CSS pixel, like the reference phone's, it gets softer from 43 CSS
  pixels per tile up to the closest zoom of 64. _(My call.)_
- **D-9.7** Substrate fields are a rust-coloured crust with orange crystals, and
  ice deposits are pale blue sheets. The art set doesn't show either. _(My
  call.)_
- **D-9.8** An enemy unit or building has two chevrons above it that stay upright, so
  it can be told apart without colour (AC-APP-005.3). _(My call.)_
- **D-9.9** The mobile camp is a long six-wheeled truck with a module and a dish on
  its bed. The art set doesn't show one. _(My call.)_
- **D-9.10** Light and shade keep their direction on the screen when a unit turns.
  Sprites are drawn in layers that turn with the unit, but are moved apart in fixed
  directions, so nothing drawn on a unit may be lit on one side only. _(My call.)_
- **D-9.11** Unit and building sprites are drawn at zoom levels about 40% apart and
  scaled in between, so that a pinch doesn't redraw them in every frame. _(My call.)_
- **D-9.12** A building rises in ten steps: it fills in from its bottom edge up inside
  a frame that is there from the start. A turret gets its gun when it is finished.
  _(My call.)_
- **D-9.13** A building slowed by a fuel shortage is dimmed and its lamps are low. A
  stopped one is much darker with its lamps out. A gun turret never slows, so it is
  either normal or dark (AC-ECO-004.4). _(My call.)_
- **D-9.14** Until a gun turret first fires, its gun points in a fixed direction that
  differs from turret to turret. Then it aims (D-9.20). _(My call.)_
- **D-9.15** Legs, tracks and wheels move with the distance a unit covers, and not with
  time, so they fit its speed and stand still when it does. A squad that stops puts its
  feet together. The mobile camp's wheels have treads, unlike in 0.1.0, because plain
  wheels don't show that they turn. The tank's treads are 4 art units apart and not 3, so
  that they don't seem to run backwards at 30 frames per second. The scout vehicle is faster,
  so its treads are 5.5 apart, which leaves one at a time on each wheel. All treads move in 7 frames
  and not 6, because its steps would otherwise be rounded up to half that way. _(My call.)_ Treads are
  brighter than in the art set, so that they are seen to move when zoomed out.
- **D-9.16** Vehicles leave tyre marks, and destroyed vehicles leave scorch marks, as in
  the art set. They fade, change nothing in the game, and an enemy's tyre marks show only
  where the player saw it drive. _(The last sentence: my call.)_ Tyre marks last 30
  seconds of mission time while one vehicle drives, down to 5 while many do, and never
  less. Many are ten or more, and in between it goes down evenly. Enemies that the player
  doesn't see don't count, and marks never get stronger again when vehicles stop. Scorch
  marks last two minutes, and there are at most 14, as in the art set. Pairs of tyre marks
  are 0.18 tiles apart, a little more than the scout vehicle goes in a tick, so that they are
  even for every vehicle. _(My call, except for the 30 and 5 seconds.)_ A tyre mark doesn't change
  for the first 75% of its life and fades in the last 25%, because marks that fade from the start
  look strange behind a single vehicle (Aux).
- **D-9.17** A muzzle flash stays where the muzzle is at rest, and doesn't go back with a
  tank's gun. A gun turret's flash is at the end of its barrels and as large as a tank's. The
  flash of a shooter that was destroyed as it fired is drawn from where the shot was fired.
  _(My call.)_
- **D-9.18** A scout vehicle's gun goes back a third as far as a tank's when it fires, because
  it fires five times a second and never comes to rest in between. _(My call.)_
- **D-9.19** The rock overhang and the wreck are part of the terrain and look the same everywhere.
  Their shade is drawn to cover the tiles that are shelter, so what looks safe is. The wreck is
  larger than in the prototype and its fins are shorter, so that it fills the tiles it blocks and
  no others.
  _(My call.)_
- **D-9.20** A gun turret's gun turns to what it fires at (Aux), as fast as a scout vehicle's, and then
  stays where it points. It is only shown: the turret fires without waiting for it (D-16.5). The gun of
  a turret that the player only remembers turns to where its shots go, which show anyway, and
  follows nothing in between, so that it never tells whether the turret still stands. _(All but the
  first part: my call.)_
- **D-9.21** An animal that attacks snaps forward and back (Aux): a nipper by 0.15 tiles within a
  quarter of a second, and the heavier slab by 0.21 tiles within half a second. The whole body moves
  over legs that stand still, because a nipper's head alone could move only about 2 art units, instead
  of 3, before it came off the body. _(All but the first part: my call.)_
- **D-9.22** Missions start three steps of the mouse wheel closer on a desktop than they did before
  (Aux), which is 44 CSS pixels per tile and not 24. A step is one notch of the wheel. _(The last
  sentence: my call.)_

## D-10 Technology

- **D-10.1** Angular and TypeScript are the preferred stack.
- **D-10.2** The rest of the stack is agreed in [overview.md](overview.md).
- **D-10.3** The app switches between screens with a signal, not a router. A
  router adds nothing for two screens. _(My call.)_
- **D-10.4** `?debug` in the address shows the debug overlay (AC-APP-004.3), with
  or without a value. It also works on a phone. _(My call.)_
- **D-10.5** The preview of a pull request is optimised like the real site, but keeps the
  development scenarios, so that they can be tried and measured on a phone. The real
  site leaves them out. _(My call.)_
- **D-10.6** A development scenario may have a script that adds units to the mission,
  or holds something in a state to look at, between two ticks, which A-1.31 otherwise
  forbids. It uses only the mission state, so the mission still repeats exactly when the
  script runs again. _(My call.)_
- **D-10.7** The build for the real site fails when what is loaded at the start is larger than 1.25 MB
  before compression, instead of 1 MB. The city of the hub took it 4 kB over that. Compressed it is
  about 230 kB. _(My call.)_
- **D-10.8** Zod is imported with `import * as z from 'zod'`, never `import { z }`, which puts all its languages into
  the first download. Together with the parts of D-49.6 this took it from 1.21 MB to 0.88 MB in 0.5.0. _(My call.)_

## D-11 Process

- **D-11.1** The first playable slice is one test mission, based on mission 3
  of the Hartmann-Valois campaign. Blue builds a camp and fights a small,
  scripted El Mandato camp, on desktop and phone. It has five units (rifle
  infantry, rocket infantry, main tank, harvester, mobile camp), seven mission
  buildings (camp centre, fuel plant, substrate refinery, water pump, barracks,
  vehicle factory, gun turret), all three resources and flares. It should prove
  the controls, pathfinding, performance and basic feel of the battles before
  more content is made. Its requirements are in
  [docs/requirements](../requirements/README.md), and the plans to build it in
  [docs/plans](../plans/README.md).
- **D-11.2** A branch named after a plan, such as `plan-0.2.0-01`, marks it as in
  progress on GitHub. Every agent can see it before anything is merged, and only one
  agent can create it. Each plan's own file records only whether it is done or skipped (D-11.8).
- **D-11.3** Each version or milestone has its own plan index, and its plans are
  numbered from 01. File names start with the date the file was created and the
  milestone, as described in [docs/plans](../plans/README.md#names). The rules that
  all plans share stay in one README. _(The last sentence: my call.)_
- **D-11.4** Version 0.3.0 is the Hartmann-Valois tutorial, played as a story:
  - Missions 1 to 3 (Arrival fee, First instalment, Foundation), each with its own map and goals.
  - Wildlife (D-8.11), the scout vehicle, the repair bot, walls and shelter from flares (D-7.8).
  - A first hub, with people to talk to and a briefing for the next mission.
  - A save after each mission (NF-3.4) and a "Continue" button on the start screen.
  - A redesign of the mission HUD. What it should change isn't decided yet.
  - The test mission of the first playable version stays, as a separate practice battle.

  Research, build mode and the supply hack wait for 0.4.0. The supply hack opens after mission 3,
  so in 0.3.0 there would be no mission for its boost. Mission 3 is played without research. Its
  requirements are in [docs/requirements](../requirements/README.md), starting with
  [tutorial.md](../requirements/tutorial.md).

- **D-11.5** Missions are played to their end only in the game tests, which run without a browser
  and take about a second for a mission. No end-to-end test plays a mission through. With three
  missions those tests already took CI over its time limit, and there will be 36. What has to be
  tested after a mission, such as its statement, ends it with a development shortcut.

- **D-11.6** Version 0.4.0 makes the hub matter: what the player researches, constructs and wins there
  changes the next mission. It has:
  - Missions 4 and 5 of the Hartmann-Valois campaign. Three missions are made and two are played: The
    hot edge or The dark edge, and then Collateral or a harder version of the one that was turned down.
  - Research from the visit after mission 2, starting with D-5.11.
  - Build mode from the visit after mission 3, with the clinic, the workshop and the market. Each adds
    its own research. A building started after mission 3 is ready after mission 4, which is why
    mission 5 belongs to this version.
  - All three mini games: supply hack after mission 3, and the other two with their buildings (D-6.3).
  - The arc bot, hijacking with repair bots, red's broadcast tower, and the main tank and vehicle
    factory in the campaign.
  - The promotion to camp manager, with briefings, radio messages and conversations.
  - Translation support, before anything else (D-38).

  The radar moves from mission 4 to 0.5.0, because its minimap needs a design for phones. The bar,
  the debt office, upgrades of hub buildings, city attacks, overcharging, sound and the other two
  campaigns also come later.

- **D-11.7** Version 0.5.0 polishes what is there and adds no missions (Aux, 2026-12-26). It has:
  - Sound effects (D-48).
  - A settings screen (D-49).
  - The state of the campaign for play tests of missions (D-45.5).
  - The radar and its minimap, moved here from 0.4.0 (D-11.6). It needs a design for phones first.
  - Offline use and installing the game (NF-2.1, NF-3.3).
  - Exporting and importing a save (NF-3.2), as a section of the settings screen.

  Mission 6 waits for 0.6.0, because it is the first against Shinsei Biotech and so needs a new faction on
  the map. The mech, artillery and overcharging come with it, and so do the bar, the debt office and
  upgrades of hub buildings, which have little to change while the campaign ends after mission 5.

- **D-11.8** The status of a plan is in the plan's own file, so that plans finished at the same time don't conflict (Aux,
  2026-12-26). A GitHub Action makes the table and the graph of each index from the plans after every merge, and pushes them to
  `master` itself. Pull requests never change them. GitHub issues with a board were the other choice, but then the status
  would be apart from the plans.

- **D-11.9** Version 0.6.0 brings Shinsei Biotech and mission 6 (Aux agreed to this list on 2026-12-27). It has:
  - Shinsei as an opponent: its look, its camp, its three unique units, and units that heal and mutate (D-53).
  - Hostile takeover, Run on the bank and the harder version of Collateral (D-56).
  - For blue: the mech, artillery, and the capacitor bank with overcharging (D-54, D-55).
  - In the hub: conversations for the promotion to field manager, and the next research and buildings (D-5.21 to 5.23).

  Missions 7 and 8 and playing as Shinsei or El Mandato come later. The debt office, which D-11.7 expected here, waits too
  (D-5.23).

- **D-11.10** Version 0.7.0 is the rest of the war with Shinsei before the attack on its city: missions 7 and 8 together (Aux agreed to this
  list on 2026-12-29). It has:
  - Three new missions: Asset recovery, The big strike and Short supply (D-58).
  - Harder versions of Hostile takeover, Run on the bank and Asset recovery.
  - The shield carrier, blue's unique unit from mission 7 on, which is the first unit that an overcharge helps (D-59).
  - Rebuilding damaged hub buildings (D-5.26), and new conversations in the hub.
  - Fixes from play tests of 0.6.0, as plans are written for them.

  Mission 9, the debt office and playing as Shinsei or El Mandato come later. The victory bonus that disappears in a restructuring was
  on the list too, but is in the game since 0.6.0 (D-32.16).

- **D-11.11** Version 0.8.0 is the end of Shinsei Biotech: mission 9, with both ways to attack its city (Aux, 2026-12-30). It has:
  - Shock treatment and Through the gardens (D-60), of which a player plays one.
  - Shinsei's city, with parts that El Mandato's city can use later.
  - Great flares, a radar for Shinsei, and guards who fall back.
  - What is found in the ruins, and new conversations in the hub.

  There is no pass over the difficulty of missions 4 to 8, because they feel good so far (Aux, 2026-12-30). The debt office, the sunlance and the war with El Mandato come later. _(The last sentence: my call.)_

## D-12 Camera

- **D-12.1** Missions start at 40 CSS pixels per tile on phones. For desktops
  see D-9.22. A viewport whose shorter side is under 600 CSS pixels counts as a
  phone. _(My call.)_
- **D-12.2** The player can zoom from the whole map fitting on the screen to 64
  CSS pixels per tile. _(My call.)_
- **D-12.3** Held arrow keys or WASD move the view by 900 CSS pixels per second at
  every zoom. WASD means the keys in those places on the keyboard, whatever the
  layout prints on them. _(My call.)_
- **D-12.4** One notch of the mouse wheel zooms about 1.2 times. A touchpad pinch
  follows the fingers, and scrolling with two fingers on a touchpad zooms too.
  _(My call.)_
- **D-12.5** Once a zoom settles, it is rounded so that a chunk of terrain (A-1.12)
  is a whole number of device pixels wide. The change is too small to see, and
  without it the terrain shimmers while the view moves. _(My call.)_

## D-13 Gestures and selecting

- **D-13.1** The limits that tell gestures apart are 10 CSS pixels before a finger
  drags, 4 before a mouse shows a box, 500 ms for a long press, and 300 ms and 20
  pixels between two taps. _(My call.)_
- **D-13.2** A first tap acts at once, without waiting for a second. Waiting would
  delay every order (AC-CTL-002.4). _(My call.)_
- **D-13.3** Once a finger has moved 10 pixels, the map catches up with it, so the
  place that was touched stays under the finger. _(My call.)_
- **D-13.4** A long press that ends where it started does nothing, and so does a
  box dragged back to its start. This is a way out for the player. _(My call.)_
- **D-13.5** A left click counts however long the button is held, because a mouse
  has no long press, and also if the mouse slips by up to 10 pixels. A right
  click gives its order when the button goes down. _(My call.)_
- **D-13.6** The box selection button works for one finished box. Taps, pinches
  and cancelled boxes before it leave the button on. _(My call.)_
- **D-13.7** The 22 CSS pixels around a unit (AC-CTL-001.8) are measured from its
  middle, so that a small unit is as easy to tap as a button of 44 pixels
  (AC-APP-003.4). Measured from its edge, taps on the ground beside a unit would
  too often select it. _(My call.)_
- **D-13.8** A tap that is closer to an enemy than to the player's own unit
  selects nothing, so that it can be an order to attack. What is under the tap
  always goes before what is only near it. _(My call.)_
- **D-13.9** A box selects the units whose middle is inside it. _(My call.)_
- **D-13.10** A double tap also selects units that are only partly on the screen.
  _(My call.)_
- **D-13.11** A left click where there is no unit or building clears the selection, as
  in other real-time strategy games (AC-CTL-001.6). That includes rock, fields and the
  space outside the map. A click on an enemy leaves the selection as it is, except on a broadcast
  tower (D-42.4) or a gene clinic (D-53.22), and so does an empty box. By touch, a tap on such a place clears a selected building, but is an
  order to selected units. _(All but the first sentence: my call.)_
- **D-13.12** A tap or right click outside the map, which shows when zoomed out, gives
  no order. One on rock sends the units as near as they can get. _(My call.)_
- **D-13.13** A right click on one of the player's own units moves the selected units
  there, like one on the ground, except where a repair bot has something to repair
  (D-33.25). _(My call.)_
- **D-13.14** A double tap is about the unit that its first tap selected, even if that
  has moved on since. _(My call.)_
- **D-13.15** A tap also reaches a building from up to 8 CSS pixels outside its edge,
  because its middle can be far away. Of several things near a tap but not under it,
  the one whose edge is nearest counts, so a tap just outside an enemy building is an
  order to attack it even with one of the player's units close by. _(My call.)_

## D-14 Movement

- **D-14.1** A unit takes up a circle: 0.4 tiles in radius for infantry squads and
  the scout vehicle, 0.45 for the main tank, 0.5 for the harvester and 0.6 for the mobile
  camp. _(My call.)_
- **D-14.2** Units on their way may overlap each other by a fifth, so that a crowd
  gets through a gap. They never do once they stand still (AC-UNT-003.3). _(My
  call.)_
- **D-14.3** The middle of a unit keeps up to 0.4 tiles from rock and buildings, so
  larger units overlap the edges a little. Any unit fits through a gap of one tile.
  _(My call.)_
- **D-14.4** A unit that made way goes back once nobody is on their way within 3
  tiles, unless another unit has taken its place. If it gets stuck on the way back
  for 5 seconds, it stays where it is. _(My call.)_
- **D-14.5** Units don't make way for enemies, and enemies aren't part of path
  finding. A unit that can't get a tile farther for 30 seconds gives up its order.
  _(My call.)_
- **D-14.6** A unit goes only the way it faces. It drives a curve towards where it is
  going, slower the more it has to turn. Where it has no room for the curve, or faces
  away, it turns on the spot, also on wheels. It never drives backwards. A unit that goes
  back to its place after making way moves straight there while it turns. _(My call.)_
- **D-14.7** A unit ordered to a place it can't reach is sent to the nearest one it can,
  and forgets the first. If a building in the way is destroyed later, it needs a new
  order to go on. _(My call.)_
- **D-14.8** Paths keep 0.4 tiles from rock and buildings for units of every size, so that
  nobody is pushed off a corner on the way past it. A unit that others keep from a turning
  point for half a second goes on without that room, so that two units that want the same
  corner don't block each other. _(My call.)_

## D-15 Mission HUD

- **D-15.1** The mark under a selected unit is a round ring that clears its hull
  whichever way it faces: 0.65 tiles in radius for infantry squads, 0.7 for the scout
  vehicle, 0.8 for the main tank, 0.95 for the harvester and 1.1 for the mobile camp.
  _(My call.)_
- **D-15.2** A health bar is green above half health, amber above a quarter and red
  from there down. _(My call.)_
- **D-15.3** The box selection button shows on any device that has a touchscreen,
  also a laptop. Pressing it again turns box selection off. _(My call.)_
- **D-15.4** A selected building has a rounded frame just outside its footprint, and
  its health bar is up to 72 CSS pixels wide, against 48 for a unit. _(My call.)_

## D-16 Attacking

- **D-16.1** Units without a weapon ignore an order to attack and go on with what they
  were doing. _(My call.)_
- **D-16.2** An attacker that can get no nearer to its target keeps the order and waits
  where it is. It goes after the target again once that has moved more than a tile, or
  once a building appears or is destroyed. It also tries again after every 5 seconds
  with no enemy unit to fire at, because units that were in the way may have left. Firing
  at another building meanwhile doesn't keep it from trying. So D-14.5 and D-14.7 don't
  end an attack order. _(My call.)_
- **D-16.3** A main tank or scout vehicle that is going after a target fires at other
  enemies in range on the way. A unit that stands with an order to attack fires only at its target while
  that is in range. A unit that chooses for itself stays with its target until its
  weapon is loaded again, and then chooses anew. _(My call.)_
- **D-16.4** Infantry that are only going back to their place after making way fire, as
  they have no order. _(My call.)_
- **D-16.5** A weapon fires as soon as it is loaded, without waiting for the turret or
  the soldiers to turn to the target. _(My call.)_
- **D-16.6** A unit at zero health is removed at the end of that tick, after every shot
  of the tick has counted. Units and gun turrets all choose their targets before any of
  them fires, so those destroyed in a tick still fire in it. Orders to it or at it are ignored from then on. _(My call.)_
- **D-16.7** A unit that chooses for itself fires at an enemy building only when no enemy unit is in
  range, and then at the building whose nearest edge is nearest. A building is in range
  when its nearest edge is, and a unit ordered to attack one stops as soon as it is.
  Gun turrets never fire at buildings, as they do no damage to them
  ([values.md](../requirements/values.md)). _(My call.)_

## D-17 Destruction and alerts

- **D-17.1** A unit explodes for half a second, over 0.6 tiles in radius for infantry
  squads, 0.75 for the scout vehicle, 0.9 for the main tank, 1.1 for the harvester and 1.4
  for the mobile camp.
  _(My call.)_
- **D-17.2** An "under attack" alert stays for 5 seconds of real time, and at most the
  3 newest are shown, above the action bar on the right. Its button moves the camera to
  where the unit was hit, not to where it has gone since. The shot that destroys a unit
  raises an alert too. On a narrow screen the alerts are one row higher, above the
  deploy buttons. _(My call.)_
- **D-17.3** A building that is damaged raises an "under attack" alert for its owner, at
  most once every 10 seconds for each building, and the alert is shown like that of a unit
  (D-17.2), moving the camera to the middle of the building. Every building raises one, not
  only some types (AC-BLD-004.4). _(My call.)_

## D-18 Deploying the mobile camp

- **D-18.1** The camp centre takes the 3 × 3 tiles centred on the tile the mobile camp
  stands on. A mobile camp that is moving can deploy where it is, and loses its order. _(My call.)_
- **D-18.2** A camp centre that is still rising is a camp centre for the camp button
  (AC-MAP-002.5) and for losing (AC-MIS-003.2). _(My call.)_
- **D-18.3** Units on the tiles of a new building, or whose body reaches into them, move
  to the nearest free tile where they overlap no one. So does a unit that the building leaves
  in a part of the map it cuts off: it moves to the largest part, so nothing is trapped
  (AC-BLD-002.8). Their order stays, and they find the way anew. _(My call.)_
- **D-18.4** Looking at where a mobile camp would deploy ends when the camp is no longer
  selected, destroyed or gone, and doesn't come back by selecting it again. The preview
  follows the camp while it moves. _(My call.)_
- **D-18.5** A mobile camp becomes a camp centre at full health, however damaged it was.
  _(My call.)_
- **D-18.6** Buildings that are rising in the `buildings` development scenario finish as
  in a mission. Reloading shows them rising again. _(My call.)_
- **D-18.7** A building is refused where it would close the last way between two parts of
  the map, unless every part it cuts off is a pocket of at most 16 tiles (AC-BLD-002.10).
  Otherwise D-18.3 would move whole armies across at once. The size of a pocket is
  _(My call.)_ Built in #28, for deploying a mobile camp too.
- **D-18.8** A camp centre stands on open ground only, as every building but the water pump does
  (D-19.3). One tile of ice or substrate under it is enough to refuse the place. Otherwise it
  could cover an ice deposit for good and leave the player without water.

## D-19 Construction rules

- **D-19.1** A building belongs to the nearest finished camp centre whose area holds all of
  its tiles, and a tie goes to the older one. The area is the tiles within 8 of the edge of
  the camp centre, counted in diagonal steps. A camp centre that is still rising has no
  area. _(My call.)_
- **D-19.2** A building rising for a camp centre remembers it. When that camp centre is
  destroyed, the building stops rising and stays unfinished, and doesn't stop another camp
  centre from constructing. The player can still cancel it and get its cost back
  (AC-BLD-004.3). _(My call.)_
- **D-19.3** Only open ground takes a building, and only ice takes a water pump. Substrate
  fields are not built on until a tile is empty and becomes ground. A 2 × 2 of ice tiles
  is always one deposit. _(My call.)_
- **D-19.4** A finished substrate refinery brings its harvester on the nearest free tile
  next to it, starting below the building and going round, and on one that no unit stands
  on if there is one. It never appears in a pocket that the refinery cuts off.
  _(My call.)_
- **D-19.5** Only a building that is still rising can be cancelled, and not a camp centre
  (AC-BLD-001.3). _(My call.)_

## D-20 Production

- **D-20.1** A finished unit appears on a free tile touching its building, the nearest one
  to the middle of the side below it. It never appears in a pocket that the building cuts
  off, and waits instead if nothing else is free. _(My call.)_
- **D-20.2** Until the player sets a rally point, units gather just below the middle of
  the building. A point on a tile units can't enter is accepted, and they go as near as they
  can. _(My call.)_
- **D-20.3** A unit that is finished but waiting at a blocked exit can still be cancelled
  for its full cost. _(My call.)_
- **D-20.4** Cancelling names the place in the queue and the type of unit there. If the
  queue has moved on and another type is there, nothing is cancelled. _(My call.)_
- **D-20.5** The spinner of a busy building turns at one speed, whatever the fuel, and also
  while a finished unit waits at a blocked exit. A refinery has it only while a harvester
  unloads, not while one waits for its turn. A building that is still rising has none,
  because its rising shows, and neither has an enemy's, because it would tell what the
  enemy is doing. _(My call.)_

## D-21 Harvesting

- **D-21.1** After a move order is done, a harvester goes back to harvesting by itself. After
  the stop button it stays where it is until the next order, or the button would do nothing.
  A new harvester goes to the rally point of its factory first. _(My call.)_
- **D-21.2** "Nearest" means the shortest walk, not a straight line. A field that can't be
  reached doesn't count. _(My call.)_
- **D-21.3** Each harvester takes a field tile of its own if there is one within 8 tiles more
  of walking, and otherwise shares one. It works the same with the tiles round a refinery,
  where harvesters unload one at a time in the order they came, from any side. _(My call.)_
- **D-21.4** A harvester ordered to a field goes back there after each time it unloads, until
  another order. When nothing is left there, it takes the field nearest to that place. If
  it is full when it gets the order, it unloads first. _(My call.)_
- **D-21.5** Unloading takes the same time however much is on board. A harvester that finds no
  field left brings in what it has before it waits. _(My call.)_
- **D-21.6** By touch, tapping the player's finished refinery with a harvester selected orders
  it to unload there. Without a harvester selected, and with the left mouse button, that
  selects the refinery (AC-CTL-001.1, AC-CTL-002.1). _(My call.)_
- **D-21.7** The alert that no field is left is shown once while it is on the screen, also if
  several harvesters run out together. A harvester raises it again only after it has found
  another field. _(My call.)_
- **D-21.8** A field tile is drawn in 4 steps, losing one of its 4 crystals at each, and
  halfway the thick part of its crust. _(My call.)_
- **D-21.9** In a lane one tile wide, harvesters that meet head-on can block each other until
  one gives up after 30 seconds and tries again. They always get through in the end. The
  test map has no lane narrower than two tiles, where this doesn't happen, but a player can
  leave one between buildings. _(My call.)_
- **D-21.10** One harvester per tick looks for a field or refinery, and the others wait for
  their turn, because a search in vain goes through the whole map (NF-4.3). _(My call.)_
- **D-21.11** Substrate arrives in whole units while a harvester unloads, and can be spent at
  once. What has arrived stays with the player if the unloading is interrupted. The harvester
  keeps the rest, and unloading that takes the full time again (D-21.5). _(My call.)_

## D-22 Construction menu and placing

- **D-22.1** The construction menu belongs to the camp centre: selecting a finished one shows
  it, as selecting a barracks shows what it can make. There is no separate build button, and
  the debug overlay takes the upper right corner. A building that isn't available or can't be
  paid for can't be chosen. _(The last sentence: my call.)_
- **D-22.2** How a building was chosen decides how it is placed: with a mouse it follows the
  pointer, and by touch it starts in the middle of the screen and has a confirm button. Using
  the other on the map switches. Chosen by keyboard, the device decides. A mouse has to leave
  the place where it chose the building before a click builds, so that a double click on the
  menu builds nothing. _(My call.)_
- **D-22.3** While a building is being placed, the map gives no orders, selects nothing and
  draws no box. A finger on the building drags it, and also one within 22 CSS pixels of its
  middle; anywhere else it moves the map. A tap does nothing, except for walls (D-33.29).
  _(My call.)_
- **D-22.4** A place is shown as blocked, with the reason in words, also while the camp centre
  it would belong to is constructing another building, or the player can't afford it. A click
  or the confirm button then does nothing. _(My call.)_
- **D-22.5** Escape cancels placing, and leaves the camp centre selected, so the menu is back.
  Pressed again, it clears the selection, which closes the menu. _(My call.)_
- **D-22.6** The menu ignores the mouse and fingers for 0.4 seconds after placing ends, so that
  the second press of a double one chooses nothing. _(My call.)_
- **D-22.7** The construction menu is about the camp centre that is selected, so only that
  one being busy disables it (AC-BLD-002.11). With several camp centres, another one that
  isn't busy can still construct. A building that was confirmed while the mission is paused
  counts already, for the menu and for the places that belong to its camp centre (D-22.4).
  _(My call.)_
- **D-22.8** Confirming a building clears the selection, which closes the construction menu
  (AC-BLD-002.12), because the camp centre can't construct another one until it is done. The
  same happens when the building belongs to another camp centre than the one selected.
  Selecting the busy one shows the disabled menu with the reason (D-22.7). _(My call.)_
- **D-22.9** The tint of AC-BLD-002.13 covers a tile if some place for the chosen building
  covers it, so a gap that is too narrow has none, and a water pump tints ice only. Places
  that belong to a busy camp centre have none either. The price doesn't change the tint, and
  neither does the rule against closing the last way through the map (AC-BLD-002.10), which
  is too slow to ask for every place. For both, the building's own tiles show that the place
  is refused (D-22.4). _(My call.)_
- **D-22.10** The tiles of a building that is being placed have a border of 2 pixels with
  slightly rounded corners, so that they stand out from the tinted ground. It is dark green
  where the building can go. It is dark red where it can't, and the space for a camp centre
  has it too when a mobile camp deploys. _(The last sentence: my call.)_

## D-23 Red's guards

- **D-23.1** Guards belong to a group, which has a middle, a distance at which it notices enemies and
  a limit to its chase. They go after a unit within the first distance that red sees, or that damages a
  guard or building of the group. They keep after it until it is destroyed or beyond the limit, and a
  guard that gets that far itself turns back. Units that fire from further away are not chased, except artillery since 0.8.0 (D-60.20). The
  practice battle has one group round red's camp centre, with 10 and 15 tiles. _(My call.)_
- **D-23.2** All guards of a group go after an intruder together, each after the nearest one. A guard
  stays with its target while others come nearer, as a unit with an attack order does. _(My call.)_
- **D-23.3** Guards don't go after blue buildings, not even a gun turret that fires at them,
  but fire at those in range as any unit does. _(My call.)_
- **D-23.4** Guards defend their place also when red has no camp centre there, or has lost it.
  Before 0.4.0 they gave up with it. _(My call.)_
- **D-23.5** A building of red belongs to the group whose middle is nearest, if it is within that
  group's chase limit. Guards don't come for a building that belongs to another group or to none.
- **D-23.6** Guards don't notice a unit near them that nobody of red's sees, as long as it does no
  damage. What any unit or building of red sees counts, so a building can see for them. _(My call.)_

## D-24 Production panel and rally points

- **D-24.1** The production panel shows when a single finished barracks or vehicle factory is
  selected, and hides while a building is being placed. It hangs from the upper left corner
  with the queue last, so that a queue that grows doesn't move the buttons. _(My call.)_
- **D-24.2** A unit that can't be paid for can't be chosen, and says what is missing. When the
  queue is full none can be, and the panel says so. _(My call.)_
- **D-24.3** Pressing a queued unit takes it out of the queue, also the one in progress.
  _(My call.)_
- **D-24.4** After the rally point button, the next tap or click on the map sets the point,
  also on a unit or building, which it doesn't select. Off the map it does nothing. Meanwhile
  the panel shows only that button, to leave the map free. Pressing it again or Escape
  cancels, and keeps the selection. _(My call.)_
- **D-24.5** With only a production building selected, a right click anywhere on the map sets
  its rally point, also on an enemy. By touch only the button does. _(My call.)_
- **D-24.6** A flag of the same size at every zoom shows the rally point of the selected
  building, also before the player sets one. _(My call.)_

## D-25 Water and the resource bar

- **D-25.1** Substrate, water and fuel are shown in a strip 2rem high along the top of the
  screen, inside the safe area. What hangs from the top starts below it. The strip has no
  buttons, and taps go through it to the map. _(My call.)_
- **D-25.2** Stored water is always a whole number. What the pumps add beyond that is kept for
  each faction until it makes a whole unit, so none is lost, and it can't be spent before.
  _(My call.)_
- **D-25.3** The water per second is what the pumps really add, slowed by a lack of fuel. It
  is shown with one decimal beside the stored water, and only when the player has a
  finished pump. _(My call.)_
- **D-25.4** On screens up to 30rem wide, the strip has narrower gaps and shows "Sub." for
  "Substrate", so that long amounts fit. A screen reader still says "Substrate". _(My call.)_

## D-26 Flares

- **D-26.1** The time between flares runs from the end of one to the start of the next, so
  flares never overlap. _(My call.)_
- **D-26.2** A flare slows everything that a fuel shortage slows, and stops gun turrets when
  less than half of the need is left covered (AC-ECO-004.4). _(My call.)_
- **D-26.3** The light of a flare reddens the ground only, so that units and buildings keep
  their own colours and stay easy to read. It takes 2 seconds to come and to go. _(My call.)_
- **D-26.4** The warning counts down to the flare, and then to its end. It is below the
  resource bar, and on narrow screens in the lower right corner beside the action bar, because
  the panels leave no room at the top. _(My call.)_
- **D-26.5** Shelter counts as discovered once any tile of its shade has been seen, and the whole
  shade is then marked. The marks lie over the fog, so that shelter out of sight can be found too,
  and also come with a flare that hurts nobody. _(My call.)_
- **D-26.6** Heat and a health bar also show over enemies that a flare hurts, if the player sees them.
  _(My call.)_
- **D-26.7** The warning counts only light units, because a flare does nothing to the others, and
  says nothing about units when none is in the open. _(My call.)_

## D-27 Vision and fog

- **D-27.1** Vision is a circle of whole tiles round the tile a unit stands on, half a tile
  wider than the number in values.md, so that no weapon reaches farther than its owner sees.
  A building sees as far from its nearest edge. Rock doesn't block sight. _(My call.)_
- **D-27.2** A building that is still rising sees as far as a finished one, so the player
  isn't left blind while the mobile camp deploys. A broadcast tower is the exception
  (D-42.1). _(My call.)_
- **D-27.3** An enemy building is in sight as a whole when any of its tiles is. It is
  remembered with how far it had risen and whether it got fuel. _(My call.)_
- **D-27.4** An order on an enemy building that is only remembered is an order to attack it
  (AC-CTL-002.7). Units hold their fire until it is in sight. What the player remembers
  decides, so the order never tells that the building is gone before the player sees the
  place. An attack on a building in sight goes on in the same way when the fog closes over
  it. _(The last two sentences: my call.)_
- **D-27.5** A building is refused on ground that hasn't been revealed for that reason only,
  so that placing one doesn't tell what is there. On revealed ground that is out of sight it
  does tell, because a building can't go where another one stands. _(My call.)_
- **D-27.6** Red's guards that are after a unit red can't see (D-23.1) set out within a second to
  where it is, and attack once it is in sight. Without this, a tank could destroy the fuel plants from out of
  sight while the guards stood by. _(My call.)_
- **D-27.7** The fog has the colour of the surroundings of the map. It covers what hasn't been
  revealed completely and dims what is out of sight, with an edge that fades over about 2
  tiles. Shots, muzzle flashes and explosions show over it. An enemy that a flare destroys out
  of sight shows no explosion and leaves no scorch mark. _(My call.)_
- **D-27.8** The `buildings` and `unit-gallery` development scenarios have no fog, because
  they are there to show how things look. _(My call.)_
- **D-27.9** Substrate fields under the fog are drawn as they are now, and not as last seen.
  In this version red doesn't harvest, so there is nothing to give away. _(My call.)_

## D-28 Raids

- **D-28.1** A raid is made when its time comes, with the units in values.md. Each unit
  appears on the exit of red's barracks or vehicle factory (D-20.1) and waits there for a free
  tile if the exit is crowded. If the building is gone, so are its units. _(My call.)_
- **D-28.2** A mission's scenario lists what its raids head for: units or buildings of one type,
  or of any type. The test mission lists the substrate refinery. Raids and their timer only run
  while the player has such a target, so that a new player who takes long to set up a camp isn't
  overwhelmed. A scenario without targets has no raids. A raid keeps the target it set out for
  until that is destroyed, and then takes the one nearest to the middle of red's camp centre.
- **D-28.3** Raid 1 takes the route through the first marker `1`, raid 2 the first marker `2`,
  and so on. A raider has passed a marker when it is within 2 tiles of it. A map without that
  marker sends the raid straight to its target. _(My call.)_
- **D-28.4** A raider that has an enemy in range, other than a wall (D-33.21), stops to attack it, and carries on when it is
  destroyed, out of sight or out of range, so that a fast unit can't pull a raid across the
  map. It leaves a building for a unit that comes in range, as in AC-UNT-004.4. This applies to
  raiders only. Raiders go to where an unseen target is, and attack once red sees it
  (D-27.6). _(My call.)_
- **D-28.5** When a target enters the game again after the last one was destroyed, the raids go on
  from where they were: the next raid has the units it would have had, and comes after its full
  wait, 150 seconds for raid 2 and later. Units that were still waiting for a free exit don't
  come any more. Raiders already out when the last target goes stand
  still, fire at what comes in range, and go on when there is a new target.
- **D-28.6** A mission's script can send a raid from an edge of the map (D-34.25) or from one of red's
  outposts, whose buildings are those of its guard group (D-23.5). As with red's camp, units whose
  building is gone, hijacked or unfinished don't come, though another outpost may have one. _(My call.)_
- **D-28.7** A script can give its raid one building to go for, such as a camp centre, or a place, for
  the target nearest to it. When the target falls, the raid takes the next one nearest to that place
  or to where the building stood, so that a raid on one of two camps stays at that camp. _(My call.)_

## D-29 Pausing

- **D-29.1** The pause button is in the upper right corner, below the resource bar and above
  the debug overlay. While the mission is paused it says "Continue", and the rest of the pause
  menu hangs from it. The menu covers only that corner and the map keeps working, because the
  player looks around and gives orders while paused. _(My call.)_
- **D-29.2** The space bar pauses and continues also when another button has the focus, such as
  one that was just clicked, and doesn't press that button. Enter does. Only the pause menu's
  own buttons take the space bar. _(My call.)_
- **D-29.3** Shots, muzzle flashes, the recoil of guns and explosions stand still while the
  mission is paused. Alerts and the marks of orders fade as usual, because they are about what the player does and sees. The time a
  page is hidden doesn't count, so an alert from just before is still there. _(My call.)_
- **D-29.4** What is ordered from a panel while paused, such as making a unit, also waits until
  the mission continues, and shows only then. An order that can't be carried out by then,
  because earlier ones used up the substrate or the place, is dropped. _(My call.)_
- **D-29.5** Restarting starts the same scenario with a new random seed. _(My call.)_
- **D-29.6** The mission pauses when the window loses the focus (Aux). Browsers also report that when
  the player clicks the address bar or the developer tools, and the game can't tell these apart, so it
  pauses then too.
- **D-29.7** Escape pauses and continues when nothing is selected (Aux). One press ends one thing:
  first the list of messages or the question in "Game paused", then what is being placed or set, then
  the selection, and only then the pause. Looking at where a mobile camp would deploy counts as
  placing, so the camp stays selected. A selection box that is being drawn doesn't count, and
  goes on in the paused mission. In full screen, browsers use Escape to leave full screen, and the
  game leaves it at that. _(All but the first sentence: my call.)_

## D-30 The goal and the end of the mission

- **D-30.1** A mission that has a goal text opens paused, and shows the text with a Start button
  (AC-MIS-001.4). Start closes the goal and starts the mission, and so do Enter and the space
  bar. The goal is not shown again after a pause, but restarting the mission shows it again. A
  development scenario has no goal text and runs at once. _(My call.)_
- **D-30.2** A mobile camp in production, for AC-MIS-003.2, is one that is first in the queue
  of a finished vehicle factory that still stands. One that waits behind another unit hasn't
  started, and doesn't count. A camp centre that is rising counts as a camp centre (D-18.2),
  so deploying never loses the mission. _(My call.)_
- **D-30.3** The result is decided once, at the end of the tick, after destroyed units and
  buildings are removed and finished units have come out. A unit that comes out in the tick
  the last one is destroyed keeps the mission going, and one whose factory was destroyed in
  that tick doesn't come out. If both sides meet their condition in the same tick, the
  player wins, because red's camp centre was destroyed. After the result nothing advances:
  later ticks change neither the state nor the counts, and record no events. _(My call.)_
- **D-30.4** A mission can only end in a way it could have started in: it is won only if red
  started with a camp centre, and lost only if the player started with a camp centre or a
  mobile camp. So a development scenario that has none never ends. _(My call.)_
- **D-30.5** The units lost and destroyed are counted from the destroyed events of each tick,
  so every unit that falls counts once, whatever destroyed it, harvesters and mobile camps
  too. A mobile camp that deploys is not lost, and buildings are not counted. The result
  shows the time taken as minutes and seconds, from the number of ticks. _(My call.)_
- **D-30.6** When the mission ends it stops, and the result screen covers the interface. It
  offers Play again, which starts the same scenario with a new seed as restarting does
  (D-29.5), and Start screen, without asking, because nothing is left to lose. The buttons
  take no press for the first 0.6 seconds, and neither has the focus, so that a tap or a key
  meant for the battle doesn't dismiss the result unread. The last
  frames still show the shots and explosions of the deciding tick. _(My call.)_
- **D-30.7** The stress scenario (NF-4.3) has a finished camp for each side with fuel plants,
  a refinery, a barracks and a gun turret, harvesters at work, fog, and a flare 10 seconds
  in, and still 80 units. Two development scenarios, `ending-won` and `ending-lost`, end
  within seconds, to try the result screen.
- **D-30.8** The goal covers the screen like the result does, so that new players don't select
  units or give orders by accident before they have read it (AC-MIS-001.5). It replaces the first
  version, which was a pause like any other. Moving the map, the pause menu and the debug overlay
  wait for Start too. _(The last sentence: my call.)_

## D-31 Debug tools

- **D-31.1** The debug overlay gets tools for play testing (REQ-APP-006): range outlines,
  resources, a fog toggle, raid timers, starting a raid, weapon ranges and game speed. Placing
  units of either side is left for later.
- **D-31.2** The tools work wherever `?debug` does (D-10.4), the real site included, because
  that is where the game is play tested on a phone. A single-player game has nothing to protect
  from them. _(My call.)_
- **D-31.3** A tool that changes the mission sends a command, as any order does (A-1.31), so a
  list of commands still repeats the mission. While paused, it waits until the mission continues
  (D-29.4). _(My call.)_
- **D-31.4** Settings, such as the toggles, the speed and the weapon ranges, are kept until the
  page is loaded again, also when the mission restarts, so that the same fight can be tried
  several times. _(My call.)_
- **D-31.5** The outlines are also shown for a selected building, so that a gun turret's range
  can be judged. The green outline is a smooth line at the distance in values.md. What is really
  seen goes by whole tiles (D-27.1), so it can differ from the line by up to about a tile.
  A turret that is out of fuel keeps its red outline, which shows the range and not whether it
  can fire. _(My call.)_
- **D-31.6** With the fog hidden, a click still follows what the player really sees. A right
  click on an enemy that the fog would hide is an order to move there. One where the player
  remembers a building is an order to attack it (D-27.4), even if nothing is drawn there because
  the building is gone. _(My call.)_
- **D-31.7** A raid sent by hand is an extra one. It has the units and the route of the raid it
  was sent from, changes neither the timer nor the number of the next raid, and can be sent
  several times. It needs a target, like every raid (D-28.2). The development scenario `raids`
  has a target from the start, to try them. _(My call.)_
- **D-31.8** Weapon ranges are set from 1 to 12 tiles in steps of 0.5. One that is longer than
  the unit sees is allowed, with a note, because a unit fires only at what its side sees.
  Ranges that prove right are written into values.md and `values.ts` by hand. _(My call.)_
- **D-31.9** Shots, explosions and other effects of the mission run at its speed. The camera,
  the alerts and the marks of orders don't, because they belong to the player (D-29.3).
  _(My call.)_
- **D-31.10** The debug overlay gets the height that is left between the notifications and
  the actions at the bottom, and scrolls. The notifications take their place only while
  they show. The overlay can't be used until the goal is closed (D-30.8). The arrow keys
  move the map also when a heading of the overlay has the focus, and up and down then go
  to the next heading too. _(My call.)_
- **D-31.11** The list of raids shows the units a raid has when it starts, also after red's
  barracks or vehicle factory is destroyed, although those units then never come (D-28.1).
  _(My call.)_
- **D-31.12** The sliders show the kinds of weapon among what is selected, a gun turret that is
  still being built included. The arrow keys move a slider that has the focus and not the map,
  while WASD still moves the map. "Copied" shows until a range changes. At
  range 1 a main tank can't hit a mobile camp, because ranges go from middle to middle and the
  two touch at 1.05 tiles. _(My call.)_
- **D-31.13** A new speed counts from the next frame. The time behind and the time dropped are
  shown in real time at every speed. At 4× a frame can catch up 62.5 ms, so the mission slows
  down below 16 frames per second (A-1.10), while shots and explosions keep to the frame's time
  and end a little early. The heading of the section takes 44 pixels more of
  the map, also while the panel's sections are closed. _(My call.)_

## D-32 Story and people

- **D-32.1** Four people carry blue's story in the hub and on the radio: Ilse Brandt (dispatcher),
  Tobiah Penrose (quartermaster), Anselm Dietz (leads the second rifle squad) and Dr Amélie Roux
  (survey scientist). _(My call.)_
- **D-32.2** Blue's protagonist has no name, gender or age. The corporation calls them by their
  account number, 7741, and they are shown with a closed helmet. _(My call.)_
- **D-32.3** Every story mission ends with a statement of account, on which the debt always grows. The
  debt is only story and is never spent. _(My call.)_
- **D-32.4** Dialogue is kept in [docs/product/dialogue](../product/dialogue/), one document per part
  of a campaign, and the game takes its text from there. _(My call.)_
- **D-32.5** The hub shows a part of the city from a high floor, at an angle, as in Heroes of Might
  and Magic or Arc Raiders, but in the game's own flat vector style. No people are drawn in it.
  Places the player can visit have markers, and choosing one opens a dialog. On a phone the view
  scrolls sideways.
- **D-32.6** A conversation is a dialog at the bottom of the screen, over a dimmed screen. Its button
  goes on, not a tap anywhere, so that a stray tap skips nothing. "Leave" is there at every line, and
  Escape does the same. Only the button on the last line counts as having read it to the end. _(My
  call.)_
- **D-32.7** `?conversation=arrivalFee` lists the conversations of a
  mission, in the development build and in previews of pull requests like the development scenarios
  (D-10.5). `firstInstalment` and `foundation` work too. _(My call.)_
- **D-32.8** The city differs from the prototype in these places, from Aux's feedback on the view:
  - **Survey** is a round building with a terrace, under a glass dome with crystals in it.
  - **Airlock 4** leads underground. Its roof slopes down into the earth, and its round tunnel has a
    flat floor, so that vehicles can drive in. A road goes from it to the street in front, and a
    scout vehicle is parked beside it.
  - **Stores** is an industrial warehouse of three halls, with containers on both sides.
  - Poles on roofs are straight with a light on top. With a crossbar they looked like crosses, and
    Hartmann-Valois is not a religious corporation.
  - Six windows across the city flicker now and then, as if their power supply were failing.
  - The dark frame in front has no loose cables at the top.
- **D-32.9** On a very wide screen the city goes on to both sides, up to 32:9 with a bar at the top. On
  one that is wider still, the top and the bottom are cut off. _(My call.)_
- **D-32.10** _(Replaced.)_ There was a page at `?city` to look at the city, until the hub showed it.
- **D-32.11** What a mission had none of, such as flares or lost units, has no line on the statement.
  Interest is rounded to whole credits, and a flare is charged for once it has begun, over or not.
  _(My call.)_
- **D-32.12** A lost story mission still shows the time and the units, like any result, under what was
  said last. The buttons are "Play again" and "Back to the hub", or "Back to the briefing" while
  there is no hub yet (AC-STO-001.3). _(My call.)_
- **D-32.13** How the hub is used, where the prototype leaves it open. _(My call.)_
  - Labels are grey like the other buttons, with the point and its line in the text colour. The sign
    of news is a yellow "!", and the point is hollow once there is none.
  - Dispatch has news until the briefing has been seen to the end, which starts the mission.
  - The next mission is at the bottom right, and the arrows at the bottom left. The arrows are only
    there when the city is wider than the screen.
  - It opens with the middle of the city on the screen. When a phone is turned, what was in the
    middle stays there.
  - On a screen up to 608 pixels high the labels are closer to their points, and the one of Airlock 4
    is to the left of it, because the places are close to each other there.
  - An arrow keeps its sign until the whole marker with the news is on the screen.
  - A drag with the mouse that begins on a marker doesn't scroll. The press belongs to the marker.
  - The dark shapes in front don't slide for players who ask their device for less motion.
- **D-32.14** The dialogue of missions 4 and 5 is agreed, and with it these parts of the story:
  - The player is promoted to camp manager before mission 4. Their pay doubles, and their room and its
    window are billed.
  - Dr Roux finds signs that the wildlife is one: all animals go underground in the same second, a
    minute before a flare. Under the ice are grown channels that draw back from the pumps. When red's
    tower falls silent, the animals stand still.
  - El Mandato's towers have recorded the same tremors for years, and called them interference.
  - The tower speaks to everybody near it, and says that nobody there is in debt.
- **D-32.15** The role after the promotion is **camp manager**, which replaces site supervisor. It sounds
  corporate and shows the progress. The player's portrait says so from the briefing of mission 4 on.
  - Dispatch and Roux now say "Manager" where they said "Supervisor", and the statement has a "Manager's
    room". _(My call.)_
  - The outline of the campaign in the design document still has to follow.
- **D-32.16** The dialogue of mission 6 adds these parts to the story: _(My call.)_
  - The player is promoted to field manager before mission 6. The victory bonus of the campaign outline is 20,000 credits, and the
    restructuring of the loan takes all of it and raises the interest from 1.2% to 1.4%. Both are on the statement.
  - **Mina Seo** from customer relations speaks for Shinsei on the radio, friendly and with something to sell. **Jonna Vik** runs the bar.
  - Dr Roux finds two more signs that the wildlife is one. Wild animals attack the tamed beasts, which hear only their implants, and crust grows
    round an implant as round a splinter. When a tamed beast dies, the ground goes quiet for a second.
  - Workers in debt begin to leave for Shinsei, which leads to Asset recovery.
  - Tobiah Penrose is the one who talks about a damaged building (AC-HUB-012.4).
- **D-32.17** How the city shows the bar, upgrades and damage: _(My call.)_
  - **The bar** is a low house to the left of the air plant, between it and the road from Airlock 4. The three market stalls there make way
    for it. Its sign is a mug of light on the roof, without a word.
  - **An upgrade** adds a part to the building itself, with scaffolding while it is made: a glass laboratory on the clinic, a high assembly
    hall behind the workshop, an upper floor on the market, and on the bar a room with half-closed shutters and a dish that listens.
  - **Damage** puts out all lights of the building, its sign included. A part is broken, pieces lie in front, and dark smoke rises. The upgrade
    can still be seen, because it isn't lost (AC-HUB-012.3). For players who ask for less motion the smoke stands still.
- **D-32.18** How the player uses the bar, upgrades and damage in the hub: _(My call.)_
  - **Build mode** shows new buildings first and then upgrades, as cards of one kind that say "New building" or "Upgrade". The picture of an
    upgrade shows the building with it. The button under "Build" names the choice, such as "Clinic upgrade".
  - **Advanced research** has a group of its own under that of its building, such as "Clinic, upgraded". It says how much better it gets as a
    share, 100% → 115%, where it changes many units or buildings at once.
  - **A damaged building** keeps its marker, which says "Damaged" in place of what it offers. It opens a text with what is gone and what isn't
    lost. While there is damage, Penrose speaks of it each time before anything else.
  - **Labels** of all places and buildings have their own spot beside their point, one for low screens and one for the others, so that four
    buildings fit. On a low screen the label of a building is only its name, except where somebody can be talked to or it is damaged. A label may still cover a part of another
    place's point there, because that place can be opened with its own label.
- **D-32.19** The dialogue of missions 7 and 8 is a [document of its own](../product/dialogue/hartmann-valois-late-war.md), and adds these parts to the story (Aux agreed to the text on 2026-12-29):
  - The opening of mission 7 says who Shinsei are, because a player who played the harder Collateral as mission 6 hasn't met them. The briefing of Run on the bank
    introduces them in fewer words than before, so that it fits as mission 6 and as mission 7.
  - **Edda Marsh**, account 6203, speaks for the twelve workers on the radio. Afterwards they work in the stores with Penrose. They owed 212,000 credits when they
    left, and owe 388,000 now.
  - Dr Roux finds more signs that the wildlife is one. Animals leave the workers' gardens alone while nobody digs more than they plant. Thin
    channels in the ground lead to where the fuel was. Animals stand in the middle of Shinsei's empty fields, where their manual asks for a strip to be left.
  - When the deposit is empty, the nests go silent, and the glasses in the bar stop humming on one side of the room. Nobody says what the fuel does, which the
    player learns after mission 9.
  - The pay stays that of mission 6, and nothing in the statements goes by the number of the mission except the victory bonus.
- **D-32.20** The dialogue of mission 9 is a [document of its own](../product/dialogue/hartmann-valois-end-of-shinsei.md), and adds these parts to the story (Aux agreed to the text on 2026-12-31):
  - The board calls the attack on Shinsei's city a merger.
  - When the head office falls, Mina Seo has nothing written down to say. It is the only time that she speaks for herself.
  - The report says that the planet is one living thing (Aux agreed on 2026-12-30): substrate is its skin, which the animals live on, and fuel moves through the ground like blood and feeds it. Where the fuel is drained, it dies. The tremors on the recorder of
    mission 1 are its pulse. Shinsei had known for three years, and kept it confidential too.
  - The player brings the report to Dr Roux first and then to Brandt, for whom it doesn't exist. Nobody is said to have a copy.
  - The 3,100 people of Shinsei's city get accounts with Hartmann-Valois, and owe the arrival fee.
  - The rumours at the bar lead to mission 10: a road of El Mandato's that is made wider for one very large vehicle, and more broadcast towers than anybody has counted.
  - What Roux and Brandt say after mission 9 is the same for both missions, and so is the radio in the city and its ruins. Dietz, Penrose and Jonna Vik have a conversation for each.

## D-33 New units, wildlife and walls

- **D-33.1** The two animals are called **nipper** (small, in packs) and **slab** (big and slow).
  Packs come from nests. _(My call.)_
- **D-33.2** Wildlife is plum-coloured, unlike any faction, and carries the crystals of the substrate
  fields, as a first hint that they are connected (D-2.5). _(My call.)_
- **D-33.3** The damage table tells infantry and light vehicles apart, although both have light armour.
  With one column for both, rocket infantry would do only 40% damage to a scout vehicle, which the
  game design says they are strong against. _(My call.)_
- **D-33.4** Packs are drawn by harvesting: the more substrate the player brings in, the more of them
  come. This builds only mission 3's discovery, not the wider idea of local hostility, which is
  still proposed. _(My call.)_
- **D-33.5** Walls are placed in lines, and can never close an area off completely. _(My call.)_
- **D-33.6** The scout vehicle, repair bot and wall can be made in the practice battle, although the
  vehicle factory reaches the campaign only in mission 4. _(My call.)_
- **D-33.7** The game logic has a side for each faction (three since D-53.1) and one for the wildlife. A unit belongs to a side.
  Only a faction has buildings, resources, fuel and commands. _(My call.)_
- **D-33.8** Animals that were destroyed count among the enemies destroyed in the result (AC-MIS-003.3).
  _(My call.)_
- **D-33.9** The whole pack turns on whoever shoots at one of its nippers, and goes on to its target 5
  seconds after the last shot, or when the attacker is gone. Until then it leaves harvesters and
  mobile camps alone. Otherwise the whole pack bites any unit that one of them touches on its way, but runs
  past buildings that aren't its target. _(My call.)_
- **D-33.10** The first nippers of a pack wait at most 10 seconds for the last, so that one that is stuck
  doesn't hold the others up. _(My call.)_
- **D-33.11** A nest takes one tile, `n` in the map's grid. Packs appear there also while the player is
  looking. _(My call.)_
- **D-33.12** The enemy marks of wildlife are a light plum, because the shade of its shell hardly shows
  on their dark edge. A bite shows no shot and no flash. _(My call.)_
- **D-33.13** Red's guards defend the camp against animals as they do against units (AC-MIS-002.5).
  _(My call.)_
- **D-33.14** The development scenario `wildlife` sends packs at units of both factions.
- **D-33.15** A repair bot takes work by itself only if it can get to it without going more than 3
  tiles beyond the 4 tiles round its place. It drops that work when the vehicle leaves those 4 tiles,
  but it follows a vehicle that it was ordered to repair anywhere. _(My call.)_
- **D-33.16** The place of a repair bot is where it last stopped after an order, or on its way out of
  the vehicle factory. It takes no work on such a way, only once it has stopped. If it can't get back
  to its place, it stays where it gets to, and that is its new place.
  After a stop beside something that is still damaged, it takes that work up again by itself, so to
  keep it from it the player has to send it away. _(My call.)_
- **D-33.17** An order to repair something that a repair bot can't repair changes nothing, so it goes
  on with what it did. _(My call.)_
- **D-33.18** Whoever provoked a slab last is the one who last came near it or started to fire at it.
  Staying near or firing on doesn't count anew, or a slab between two units that fire in turn would
  turn from one to the other with every shot and get to neither. It leaves the one it is after for
  another when that one is gone, or is out of its sight and has stopped firing. _(My call.)_
- **D-33.19** A slab stays on its feet, with the marks of an enemy, until it is back at its place, and
  units fire at it until then. It can be provoked again on its way, but one that went more than 8
  tiles from its place not before it is within 6 tiles again, or somebody who waits at the limit would
  have it turn round there for ever. A shot provokes it from beyond its sight too, and starts the 5
  seconds anew. If it can't get back, it is calm where it gets to, and if that is more than 8
  tiles away, that is its new place. _(My call.)_
- **D-33.20** A gun turret that hits a slab provokes it like a unit does. Raiders and red's guards leave a
  calm slab alone too. _(My call.)_
- **D-33.21** Raiders don't stop for a wall. Tanks fire at one in passing, and any raider does that
  stands with nothing else in range. Two squads of rifle infantry need 50 seconds for one wall, so
  stopping for each would hold a raid up for minutes. No raid heads for a wall, even one that heads
  for any building. _(My call.)_
- **D-33.22** A line of walls belongs to the camp centre that its first wall is nearest to, and tiles
  outside that one's area are left out. Longer lines than 10 walls, and lines that aren't straight,
  are refused by the game logic and not shortened. _(My call.)_
- **D-33.23** All walls of a line take up their tiles as soon as it is confirmed, so units move aside
  and nothing else can be constructed there while they rise. Cancelling one of them cancels all that
  aren't finished. _(My call.)_
- **D-33.24** Walls join up only with walls of the same faction, also while they rise. The
  development scenario `walls` shows every shape in both colours, and a line that rises. _(My call.)_
- **D-33.25** A tap or right click is about something damaged only if one of the selected repair
  bots can repair it, and reaches as far as one that selects. The others move to its middle, also
  harvesters if it stands on a field. Without such a bot it does what it did before. Two quick taps
  by touch that send bots to a vehicle are two orders, and don't select all vehicles of its type.
  _(My call.)_
- **D-33.26** One tap or right click on a damaged refinery gives harvesters and repair bots each
  their order: the harvesters unload and the bots repair. _(My call.)_
- **D-33.27** A repair shows once the bot is within reach, not on its way there, and goes on showing
  while the bot is up to half a tile behind a vehicle that drives. The bot has sparks at its claw.
  What it repairs has a wrench and its health bar, once however many bots work on it. The wrench is
  in the upper left corner of a building, because the spinner of a busy one has the upper right, and
  left of the health bar of a vehicle. _(My call.)_
- **D-33.28** The development scenario `repairs` shows a bot at work. It also has a damaged barracks and
  tank that are repaired only by an order, and a barracks of red's to hijack.
- **D-33.29** By touch, a tap says where a line of walls starts, because a drag on the wall draws the
  line and can't move it. The line stays when the finger lifts, and a drag that starts on it changes
  the end nearer to the finger. It can be taken within 22 CSS pixels of the middle of any of its walls,
  but a tap there on another tile still moves the wall. With a mouse, the line is drawn with the left
  button held and is confirmed by letting go, as a click confirms a building. The number of walls and
  the cost are then beside the Cancel button. Taking the pointer back to where the line began places
  nothing.
  _(My call.)_
- **D-33.30** A drag of up to 10 CSS pixels draws no line, so a click or a tap means one wall. A line
  that only leaves tiles out has the green border of a place that is allowed, with a cross on those
  tiles. If the whole line is refused, all its tiles have a cross. _(My call.)_

## D-34 Tutorial missions

- **D-34.1** Mission 1 has no enemies at all. The only danger is the flares. _(My call.)_
- **D-34.2** Flares in the tutorial missions come at fixed points, such as when a unit gets near a
  shelter, so that everybody learns the same thing in the same order. _(My call.)_
- **D-34.3** In mission 2, the player protects a survey rig that stands on the fuel deposit, which gives
  the repair bot something to repair and wildlife something to attack. _(My call.)_
- **D-34.4** A whole flare takes half the health of a squad of rifle infantry in the open. That punishes
  ignoring it, but forgives one mistake. _(My call.)_
- **D-34.5** A mission with goals follows a script: code that says which goals come up together, when
  the mission is lost, and what happens on the way. The mission state holds only its name and how far
  it has got. A script with a mistake, such as a name used twice or more than 3 goals at once, fails
  when its mission opens. _(My call.)_
- **D-34.6** A goal that is done stays done, even if a building it asked for is destroyed later. Until
  then its count goes down as well as up. _(My call.)_
- **D-34.7** Goals and triggers are looked at once a tick, after everything destroyed is gone: first
  the goals, then the triggers in the order of the script. Each has a name and happens once, unless
  the script says what makes it count as not having happened. The lost repair bot of mission 2 needs that. _(My call.)_
- **D-34.8** After the last goal, the mission goes on for at most 30 seconds of mission time, so that the
  last radio messages can be heard. Nothing can lose it then. That time counts in the time the
  mission took, and units lost in it count as lost. It is 30 seconds
  and not 20, because the closing messages of missions 2 and 3 took 23 and 24 seconds to read.
  They have been one second shorter each since AC-STO-002.4 changed, and the 30 seconds stayed. What is said in the ruins
  of Shinsei's city takes 46 seconds, so mission 9 has up to 80 (D-60.32).
  _(The 30 and 80 seconds, and what the time counts for: my call.)_
- **D-34.9** A radio message is shown for exactly the time it takes to read, and the next one comes
  when it is gone. One that waits says itself when it is too late: the announcement of a flare, once
  no flare is coming any more, and what is said while one burns, once it is over. The way a mission was lost is a trigger of its script, whose message
  goes to the result and never to the radio. _(My call.)_
- **D-34.10** A flare that a script announces while another is announced or under way waits until that
  one is over, and then gets its whole warning. None is lost. A radio message about it is sent when
  its warning starts, not when the script announces it. _(The whole warning: my call.)_
- **D-34.11** Units from the edge of the map appear on the tiles in the outermost row or column with the
  shortest walk to where they are going. Those that find no room out of the player's sight come as
  soon as there is some. Reinforcements for the player follow the same rule, and enemies wait a tick
  for them, so that they don't appear beside them. If the place they go to is closed off, they come
  all the same and go as near as they can. _(My call.)_
- **D-34.12** A scenario that lists nothing to make offers everything there is, so that a new unit or
  building is in the practice battle at once. What a mission doesn't offer is refused for both
  factions, but red's raids don't go through its queues and come all the same. _(My call.)_
- **D-34.13** In mission 1, the second flare is announced at the earliest 15 seconds after the rover was
  seen and 29 seconds after the beacon was reached. That is the time to read the messages about
  them, so that the warning on the radio isn't heard when half of it is over. Whoever finds the team
  before that hears about the team first, and has only the countdown and the marks on the map to go
  by. Whoever finds the team without passing the rover is told nothing about the rover later, and gets no
  second flare. _(My call.)_
- **D-34.14** On the map of mission 1, every place is within 20 tiles of walking from a shelter, not only
  those on the way to a goal, so that no detour is a trap. All ways lead past the first overhang, so
  that the first flare always comes. _(My call.)_ They also all reach the beacon before the rover, the
  survey team and the pickup point. Aux, on playing it: finding the team by a southern way, before the
  beacon, left the player confused about what was going on and what to do next.
- **D-34.15** What lies about on a map, such as the rover and its tyre marks, belongs to the map and is
  drawn with the ground. It can't be selected, and is covered by fog like the ground. _(My call.)_ The
  beacon, the rover and the survey team are in the way of units (Aux), and block whole tiles: one, two
  and two. The team sits at the western end of the wreck's shade, so that the shade that is left is
  in one piece. The pickup point and tyre marks block nothing. _(The tiles: my call.)_
- **D-34.16** An arrow at the edge of the screen points to a goal whose place is known but not on the
  screen, because there is no minimap (Aux). In mission 1 that is only the pickup point. The beacon
  and the team are a search, so nothing shows where they are. On the screen, the place has the
  yellow diamond of D-35.10, over the fog too. _(The last sentence: my call.)_
- **D-34.17** A player can reach the pickup point before all messages were shown, and then the mission
  goes on for a while (D-34.8). A spinner over the point shows that something is happening and that
  they are in the right place (Aux). It looks like that of a busy building, but is 32 pixels wide, like the
  diamond it replaces. _(The size: my call.)_
- **D-34.18** In mission 2, the patrol sets out 30 seconds after the two rocket squads arrive at the
  other edge, so that they are at the rig when it gets there. The squads have the longer way, and
  without the wait the tank was at the rig first and beat the player's units before help came. They
  go to the near side of the rig, because in front of it they fought alone. Played by a script, the
  player then wins with any target, if the first order comes within 8 seconds. _(My call.)_
- **D-34.19** The units behind the ridge are bystanders: they are kept apart from the units of the
  mission, so no system spends time on them, and nothing can select, attack or order them. They are
  drawn like any other unit. Reaching the ridge uncovers the valley for good, so that it can still be
  seen after the unit has left. It is visited when a unit gets there, also before the goal is given. _(My call.)_
- **D-34.20** The patrol goes for the rig as a raid does (AC-MIS-002.3), so it attacks what it meets. There are two ways in
  from the east, too far apart for one unit to see both, so that a unit posted at the edge can't
  hold the patrol up. Whoever watches both, or the only way in from the west, sees the units come in
  after 15 seconds (AC-TUT-001.6). Otherwise the mission would stand still without telling why. _(My call.)_
- **D-34.21** Below half its health, the survey rig has holes and its lamp is out. Its drill turns only
  during the reading. That it was repaired is seen without selecting it. _(My call.)_
- **D-34.22** In mission 2, no place is shown for "Find the fuel deposit", which is a search, nor for
  the patrol, which moves. The rig and the ridge are shown (D-34.16). A message about animals or
  a patrol that are already gone is left out (D-34.9). _(My call.)_
- **D-34.23** In mission 3, there is ice for a water pump in the area of every place where the mobile
  camp can deploy, because a camp centre never moves again and the mission needs a pump. For the
  same reason, no camp can see all of the west or the east edge with its buildings, so that harvesters
  and the raid always find a way in. While the player's units see all of an edge, those
  who come wait, but for 15 seconds at most (AC-TUT-001.6). _(My call.)_
- **D-34.24** A player of mission 3 who can't pay for the next building that the goals need, and
  has nothing that brings in substrate, gets what is missing for it after 60 seconds. If they spend
  it on something else, it comes again after another 60, which is about what a harvester brings
  in. Without it, somebody who constructs six other buildings before the refinery could neither win
  nor lose. Nobody says anything about it yet. _(My call.)_
- **D-34.25** A raid can come in from an edge of the map in place of red's buildings. That of mission 3 heads for the
  target nearest to where it comes in (D-28.7), and is otherwise a raid like any other (D-28). _(My call.)_
- **D-34.26** A pack that harvesting draws goes for the harvester nearest to the field that the last of
  the substrate came from, and then for the next harvester. It takes other units only when there is
  no harvester. A pack that has to wait for others to fall keeps its turn. _(My call.)_
- **D-34.27** After the raid of mission 3, the nippers on the map and new ones, 12 at most, gather round
  the field that was harvested last. They bite nobody, have no enemy marks and nobody fires at them
  without an order, like a calm slab. _(My call.)_

## D-35 HUD redesign

The redesign in D-11.4, from four rounds of Aux's feedback.

- **D-35.1** Nothing in the interface is pure white or pure black. The brightest colour is
  `#e9e9e9`, so that flashes and explosions stand out, and the darkest is `#0c0f14`, of the resource
  bar. _(The dark colour: my call.)_ Shadows and see-through layers may start from black. The marks
  the interface draws on the map keep to the same limit. _(The last sentence: my call.)_
- **D-35.2** The HUD is minimalist and unobtrusive, as in modern games.
- **D-35.3** There are three types of button. A blue one is what a dialog is there for. A grey one
  without a border is for other choices in dialogs and menus. Both have a solid background. Bold
  text with a dark outline, without a background or border, is for the actions at the bottom. All
  are at least 44 × 44 CSS pixels, except in the training queue (D-35.11). _(The looks of the first
  two: my call.)_
- **D-35.4** The global actions (Pause, Show camp, Select units) are at the bottom
  left. The unit actions are at the bottom right, and only show while a unit or a building is selected. They include Deploy,
  Stop, Clear, and confirming and cancelling. Both groups are stacked vertically on a phone held
  upright, and side by side elsewhere. "Show camp" shows only while the
  player has a camp centre or a mobile camp (Aux). Stop shows only for units. Clear or Cancel is always
  nearest to the corner, and Clear ignores the second tap of a double one on Cancel. _(The last
  two sentences: my call.)_
- **D-35.5** Pausing opens a dialog, "Game paused", like the goal's, but nothing covers the map
  around it, so the player goes on giving orders (AC-MIS-004.2). On a screen up to 640 pixels wide
  it makes way for the construction menu or the production panel, and Continue at the bottom left
  stays. The debug overlay goes over it. _(The last two sentences: my call.)_
- **D-35.6** The resources are in a bar over the full width, dark and not see-through, with a small
  shadow on the map. The map can be moved down until its edge meets the bar, so that the bar never
  hides a part of it for good. _(The last sentence: my call.)_
- **D-35.7** The construction menu and the production panel slide out of the bar on the left, and
  look like a part of it.
- **D-35.8** Everything the player is told is a notification, in a list that slides out of the bar on
  the right: alerts, warnings, the progress of a selected construction, why a building can't go
  where it is, hints, and messages of the story.
  - Alerts have a red tint and warnings a yellow one. Alerts come first, then warnings, then
    everything else, and of the same kind the newest is on top. The list scrolls.
  - While a menu is open on the left, the list is only an icon, `circle-exclamation-point` from
    Lucide, and comes back when the menu closes. The icon has the colour of the most urgent
    notification, and pressing it closes the menu. _(The last sentence: my call.)_
  - Alerts stay for 5 seconds, as before. The lifetime of the others stops while the game is paused
    or the list is an icon, so that nobody misses a message by building. The one who sends a
    notification can withdraw it, and is told when it is gone. _(My call.)_
- **D-35.9** A notification can open a dialog with more text than fits in the list. The mission
  waits while the player reads it, and goes on by itself afterwards unless it was paused before.
  _(The last sentence: my call.)_
- **D-35.10** Goals, portraits and past messages look as in the mock-up `prototypes/tutorial/hud.html`, which Aux approved after trying it on a phone.
  - Goals are outlined text at the top left, with a yellow diamond before those still to do and a
    green tick before those that are done. Counts and countdowns are yellow. On a phone held upright, goals are
    rows under the resource bar.
  - A goal's place has the same yellow diamond on the map, with a ring that pulses.
  - A goal's row is 36 pixels high, or 32 on a phone held upright, instead of 44. This is an exception to
    AC-APP-003.4, to keep the map free.
  - A radio message has a portrait of 44 pixels on the left, and the name above the text.
  - "Game paused" lists the goals and has a "Messages" button, which opens what was said so far.
    On a low screen the dialog has two columns. While it lists the goals, those at the top left are hidden, except on a phone held upright.
  - The 4 seconds that a goal stays once it is done are real time, and stand still while the game is
    paused. It stays in its place in the list, so for that time there can be more than 3 rows. _(My call.)_
  - The ring pulses in real time, also while the game is paused, like the marks of orders. It is
    still when the device asks for less motion. _(The first sentence: my call.)_
  - A goal without a place takes a tap, so that it doesn't become an order on the map, but isn't a
    button. _(My call.)_
  - "Game paused" goes on listing the goals while it asks about restarting or leaving. _(My call.)_
  - The past messages take the place of the notifications too, unless a menu is open on the left.
    Escape goes back, like "Back". _(The exception for a menu, and Escape's wait for a menu that hides
    the dialog on a narrow phone: my call.)_
- **D-35.11** The training queue stands a little apart from the units that can be made, with one
  unit to a row over the full width of the menu. The background of the first one fills up as it is
  trained. The rows are 36 pixels high instead of 44, an exception to AC-APP-003.4, to keep a full
  queue short. _(The height: my call.)_
- **D-35.12** What pressing a notification does (Show, Read) is beside its first line, so that long
  and short ones look alike.
- **D-35.13** Everything the player reads, and the documentation, is in British English, such as
  "camp centre", "armour" and "grey". Code and CSS keep the names of their own languages.
- **D-35.14** The start screen has a "Full screen" button. While the browser is full screen it says
  "Exit full screen", and where a browser can't do it, it is not there. _(The last sentence: my
  call. Replaced in 0.5.0 by D-49.3.)_

## D-36 Saving

- **D-36.1** If two tabs save, the last one wins, and the other goes on without a warning. _(My call.)_
- **D-36.2** If the browser refuses to save, the save stays in memory, and each later save tries the
  browser again. The player is told once per visit. _(My call.)_
- **D-36.3** If the browser refuses to load, the game goes on as if there were no save, but never
  writes over a save it finds later in the same visit, because the player wasn't asked. _(My call.)_
- **D-36.4** A save that can't be read, and one from a newer version of the game, are treated alike.
  _(My call.)_
- **D-36.5** The debt isn't saved by itself. It is the new balance of the last statement. _(My call.)_
- **D-36.6** _(Replaced.)_ There was a page at `?save` to try saving, until the campaign saved by
  itself.
- **D-36.7** Which missions come next isn't saved by itself either. It follows from the missions that were
  won and the one that was turned down. _(My call.)_ Since 0.6.0 it follows from the missions that were won alone, in their order, because
  that says what was offered each time. The one that was turned down is still saved, and checked against them.
- **D-36.8** A save also has to follow the rules of the campaign: missions in an order in which they can be
  played, and no more research, buildings and mini games than the visits so far allow. Any other can't
  be read. What was chosen after mission 5 is let through, though 0.4.0 offers nothing there, because
  that visit is still open for a later version. _(My call.)_
- **D-36.9** An older save gets the new shape when it is loaded, but stays as it is in the browser until the
  game next saves. _(My call.)_

## D-37 The way through the campaign

- **D-37.1** A campaign can be continued also while its next mission isn't in the game yet. The hub then
  says that the story goes on in a later version, and the same save goes on once the mission is there.
  _(My call.)_
- **D-37.2** Until the hub is open, the briefing of mission 1 has a plain screen behind it. Whoever leaves
  the briefing or the mission gets there, and can hear the briefing again, go back to the start
  screen, or start at once after having seen the briefing to the end. _(My call.)_
- **D-37.3** Before mission 1 is won there is nothing to save, so closing the page during it leads to the
  start screen, and a new campaign begins with the briefing again. So does one that is started from the start
  screen without closing the page. _(My call.)_
- **D-37.4** The start screen shows its choices together once the save is loaded, so that none moves
  under a finger. A save that can't be read counts as one that a new campaign would replace, so it
  asks too. _(My call.)_
- **D-37.5** That the browser refused to save is said in a dialog over whatever is on the screen. Its
  button takes no press at first, as on the result, because it can come in the middle of play. _(My
  call.)_
- **D-37.6** A mission or development scenario that is played on its own never changes the save, not
  even a mission of the campaign. _(My call.)_ How it is started changed in D-45.
- **D-37.7** Nobody is at Dispatch in the hub while there is neither a briefing nor a conversation for
  it. _(My call.)_
- **D-37.8** Of the two missions on offer, the one that isn't played counts as turned down, also if it isn't in
  the game yet. That matters only while 0.4.0 is being built. _(My call.)_
- **D-37.9** Research, buildings and mini games are offered as the list of missions in the campaign says,
  whether or not the next one is in the game yet. After mission 5 that list ends (AC-HUB-005.6).
  _(My call.)_

## D-38 Text and languages

- **D-38.1** All text the player reads goes through [Transloco](https://jsverse.gitbook.io/transloco),
  so that the game can be translated. English is the only language for now, and nothing on the
  screen offers a choice.
- **D-38.2** The text of a language is in JSON files in `src/i18n/`, built into the app as a part of its
  own. It is loaded before the first screen shows, so that no key is ever seen and playing makes no
  requests (AC-APP-001.2). _(My call.)_
- **D-38.3** Templates and code get text from one typed service around Transloco. Its keys come from the
  English file, so a wrong key fails the build. _(My call.)_
- **D-38.4** Singular and plural are separate texts, chosen with the browser's `Intl.PluralRules`,
  because languages differ in how many forms they have. Transloco's own plugin for this would add
  a whole message parser to the download. _(My call.)_
- **D-38.5** `src/game/` holds no text for the player, only names that the app looks up. The mission state
  and saves don't depend on the language either. _(My call.)_
- **D-38.6** The debug tools, development scenarios and error messages in the console stay in English in
  the code. _(My call.)_
- **D-38.7** The names of factions and people are the same in every language, such as El Mandato.
  _(My call.)_
- **D-38.8** The name of a unit or building inside a sentence is a text of its own, because not every
  language writes it there as it does on a button. _(My call.)_
- **D-38.9** Every amount is written as in the chosen language, those in the resource bar too, so
  English shows "1,000" substrate and not "1000". Times such as "4:05" and the count of a goal, such
  as "1/2", stay as they are. _(My call.)_
- **D-38.10** The key of a line of dialogue is made from its mission, its part and its place, such as
  `arrivalFee.radio.beaconReached.0`. The build can't check these keys, so a test does: each has an
  English text, and no text is left over. _(My call.)_
- **D-38.11** A statement is kept as names and numbers, such as 8 minutes of `air`, and turned into
  words when it is shown. A campaign saved in 0.3.0 keeps the words in its old statements, because
  nothing shows them again. _(My call.)_

## D-39 Hijacking

- **D-39.1** A repair bot takes over a building from as near as it repairs one, up to 1 tile from its
  edge. If it is pushed away it goes back and carries on. Any other order loses what it has done, but
  the same order again doesn't, so that tapping twice costs nothing. _(My call.)_
- **D-39.2** The survey rig can't be hijacked either, because no enemy ever has one. _(My call.)_
- **D-39.3** Whether a building that is only remembered can be hijacked is judged by how it was last seen,
  so that a refusal never tells what the player doesn't know. If it turns out to be gone, the bot
  moves to where it stood, as in AC-CTL-002.7. _(My call.)_
- **D-39.4** Repair bots alone that are sent to an enemy building they can't hijack go there. With other
  units selected, armed or not, they come along to any enemy building, but not after enemy units.
  _(My call.)_
- **D-39.5** What the building was making is lost, and nobody gets the cost back. Its rally point is
  forgotten. _(My call.)_
- **D-39.6** Several bots at one building work side by side, each for the full time. The first to finish
  is used up, and the others keep standing there without an order. _(My call.)_
- **D-39.7** The bot shows the sparks of a repair. The building has a ring in its middle that fills up, one
  for the bot that is farthest. The player is told once the building is theirs. _(My call.)_

## D-40 Arc bot

- **D-40.1** An arc bot stands still to fire, as infantry do, because it has no turret. If it is still
  on its way when the next shot of a burst is due, it loses the rest of the burst and recharges. _(My call.)_
- **D-40.2** It stays with its target until the burst is over, even if a better one comes. If the target
  is gone when the next shot is due, and nothing else is in range, the 6 seconds count from then.
  _(My call.)_
- **D-40.3** Charged, its coil is a large bright star with a spark between its prongs. Empty, it is a dark
  hole in a thin ring. It looks charged until the last shot of a burst, and doesn't show how far it has
  recharged. _(My call.)_
- **D-40.4** Its shot is a jagged arc all the way to the target, which leaps to another shape a few times
  within 0.18 seconds. The bot fires before it has turned, as infantry do, so the first arc at an enemy
  behind it doesn't start at its prongs. _(My call.)_
- **D-40.5** A slab remembers for 7 seconds who hit it, and not 3 as before, so that an arc bot that fires
  its next burst goes on with the same attack and doesn't provoke it anew. This counts for every weapon,
  so a slab also stays that long after somebody who hit it and got out of its sight. A pack still lets
  go of an attacker after 5 seconds, which is before the next burst. _(My call.)_
- **D-40.6** Implant tuning makes its shots stronger, as those of every unit. _(My call.)_

## D-41 The hot edge

- **D-41.1** Both waves of the raid leave at once, from the south edge, one for each camp. AC-ENC-002.7 says
  "two waves", and the radio speaks of one raid for each camp. The west camp can't help the east one in
  time, so each has to defend itself. _(My call.)_
- **D-41.2** A camp centre within 12 tiles of the middle of the east site is the second camp, and any other is
  the first. So a camp that is a little off the mark counts, and a lost one can be replaced anywhere
  near. _(My call.)_
- **D-41.3** The west has two substrate fields. With one, it was used up halfway through the mission, and the
  harvesters then drove to the east field straight through the outpost and were destroyed one by one. That can
  still happen to a player who plays on for long. _(My call.)_
- **D-41.4** El Mandato's infantry and scouts have their posts in the shade, at the outpost under a wreck, because
  flares hurt their units too. Otherwise the outpost would be empty after a few flares. _(My call.)_
- **D-41.5** The outpost has two fuel plants, so that the turrets of the held shelters also fire during a flare.
  _(My call.)_
- **D-41.6** A player who can't pay for the next step, and has nothing that brings it in, is given that much
  substrate or water after 60 seconds, as in mission 3 (D-34.24). It covers the buildings for goal 2 and, once a
  mobile camp is needed, a refinery, a factory and the mobile camp. Missions 4 and 5 share it.
  Nobody on the radio says so. _(My call.)_
- **D-41.7** The mission is lost when no camp centre and no mobile camp is left, not while the second one is still on
  its way in from the edge. A mobile camp in the making doesn't
  keep it going without a fuel plant, because then it would never be done. Nothing loses it after the last goal. _(My call.)_
- **D-41.8** Both versions follow the same script. The state of a mission says whether it is the harder one.
  _(My call.)_
- **D-41.9** The hot edge is mission 4 of the campaign from now on, without a choice until the hub offers it
  (D-5.19) once The dark edge is in the game, which it is now (D-43). Brandt has nothing to say after mission 3 any more, only the briefing.
- **D-41.10** The normal version stays as hard and as long as it is. Playing it took 14 minutes and 21 seconds on
  2026-12-25, a little under the 15 to 20 of AC-ENC-001.3, and it was a decent challenge without being too
  hard.

## D-42 Broadcast tower

- **D-42.1** A tower is without fuel when less than half of its faction's need is covered, as gun turrets are
  (AC-ECO-004.4). It then sees nothing, not even its own tiles, and looks dark. One that is
  still rising does nothing either, but no mission has one. _(My call.)_
- **D-42.2** The 8 tiles are measured from the edge of the tower to the unit that fires, wherever its target is.
  Two towers don't add up. Gun turrets are no units, so a tower doesn't help them. _(My call.)_
- **D-42.3** A tower that falls still helps all who fire in the same tick, so that the order of the shots
  doesn't matter. _(My call.)_
- **D-42.4** It and the gene clinic (D-53.22) are the only things of an enemy that the player can select, to see how far they help. A left click
  selects it, also with units selected. By touch, a tap does only while no units are selected, because otherwise it
  is an order to attack or hijack it. _(My call.)_
- **D-42.5** The line shows what the player knows, so out of sight it is as the tower was last seen, and its health
  doesn't show. There is no line round a tower without fuel, because it helps nobody then. _(My call.)_
- **D-42.6** Hijacked, it runs on the player's own fuel, and stays dark if they have too little. _(My call.)_

## D-43 The dark edge

- **D-43.1** The outpost has 4 squads of rifle infantry, 3 of rocket infantry and 3 main tanks as guards, in place of the
  first guess of 3, 2 and 1. A script won against those in 8 minutes. With the stronger guards it needs 9½, against 12
  in The hot edge, and loses 5 units. _(My call.)_
- **D-43.2** In the harder version the outpost has a vehicle factory, so that the scout vehicle of its raids has somewhere
  to come from. It counts for goal 4 like the rest. Losing the barracks and the factory ends the raids (D-23.4).
  _(My call.)_
- **D-43.3** The first goal marks three places, west, north and south of the ice. A goal can have several places from now
  on (AC-STO-003.3, 003.8). A camp anywhere else counts too if a pump fits on the ice within
  its reach. On this map three then do. _(My call.)_
- **D-43.4** The pack at the ice comes from the nest when a unit gets near the ice, or when a slab is shot from afar.
  Packs of this mission go only for the player's units, because El Mandato's guards stand nearer to the nest.
  Goal 2 waits for that pack and the slabs, not for the packs that go for the pumps. _(My call.)_
- **D-43.5** Pumps can be built before the ice is clear. They count, and the packs start with the first of them. The 120
  seconds after the third start again when one is lost before goal 3 is done. _(My call.)_
- **D-43.6** The dark is a blue tint over the terrain only, so that units, buildings and marks keep their colours. It
  was checked in screenshots at the size of a phone, and in the same made half as bright, but not on a real one. _(My call.)_
- **D-43.7** A flare is announced 180 seconds after a camp centre stands, and then every 240. It hurts nobody, so the
  map needs no shelters (AC-MAP-004.5). _(My call.)_
- **D-43.8** A player who can't pay for the next step is given the means as in D-41.6: for a second mobile camp when
  no camp centre reaches the ice, for each of the three pumps, and for a barracks and a squad when nobody is left who
  can fight. _(My call.)_
- **D-43.9** With this mission in the game, the hub offers its first real choice after mission 3 (D-5.19).
- **D-43.10** Near the dark side the ground is moss green instead of yellow, so that it feels more lively (Aux,
  2026-12-26). Rock, ice and substrate look the same as elsewhere.

## D-44 Collateral

- **D-44.1** An order to attack the tower is refused for everybody it is given to, and they go on with what they were
  doing. A group with a repair bot in it stays too, because the bots would otherwise arrive alone. A notice says to
  send only repair bots, and there is no mark on the tower. An order to a tower that is only remembered is refused as well.
  _(My call.)_
- **D-44.2** The first goal marks a place below the ridge that the tower sees. A camp anywhere counts, and Dietz only
  says that the tower sees it if it does. _(My call.)_
- **D-44.3** The raids at the camp come from the north edge. Of the waves at the tower, the first comes from the south, the
  second from the east, and the third is split over both, each up the way on its side. They set out 30, 100 and 170
  seconds after the hijacking, so that the last one has time to arrive before the 240 are over. _(My call.)_
- **D-44.4** A flare is announced 300 seconds after the camp centre stands, and then every 240. Flares hurt units here
  (AC-ENC-001.2), so El Mandato's infantry on the ridge has its posts in the shade, as in D-41.4. _(My call.)_
- **D-44.5** The tower and its turrets run on one fuel plant, which the player may destroy. Then they all go dark (D-42.1).
  That is a third way to attack the ridge, besides the two ways in. _(My call.)_
- **D-44.6** A tower that is hijacked before the vehicle factory stands ends the raids at once. Its time only starts to
  run, and the waves only come, when the factory is finished. _(My call.)_
- **D-44.7** A player who can't pay for the next step is given the means as in D-41.6: for a vehicle factory and
  another repair bot, and for a barracks and a squad when nobody is left who can fight. _(My call.)_
- **D-44.8** The voice of the tower is a person of the story without a name or a place in the hub. Its portrait is a
  loudspeaker.

## D-45 Play tests

- **D-45.1** "Practice battle" is on the start screen only with `?test` in the address. It leads to a list of all
  missions and play tests, where a click starts one at once, and a "Back" button returns to the start screen (Aux,
  2026-12-26, REQ-APP-008).
- **D-45.2** "At once" also leaves out the text with the goal that a mission otherwise waits behind. The goals of a
  mission are in its goal list. _(My call.)_
- **D-45.3** The list replaces `?scenario=`, which is gone. _(My call.)_
- **D-45.4** The real site has the list too, but without the development scenarios (D-10.5). _(My call.)_
- **D-45.5** From 0.5.0 on, a mission in the list first opens a dialog with the state of the campaign to play it
  with, because without research it doesn't play as it does for a player (Aux, REQ-APP-010). The dialog offers only what a
  campaign can have by then, by the same rules as the hub. So missions 1 and 2, the practice battle and the
  development scenarios have nothing to choose, and still start at once. _(The last two sentences: my call.)_
- **D-45.6** In that dialog the building comes first, because it changes the research and boosts below it. What isn't
  possible beside a new choice makes way for it, rather than being greyed out: the other research of mission 3, or
  the research and boost of the building before. _(My call.)_
- **D-45.7** The dialog of mission 6 offers the bar beside the clinic, workshop and market, because what stands in the
  city is what an attack on it goes for (D-56.3). It offers no upgrade of the bar, which changes nothing in a mission.
  Missions 3 to 5 don't offer the bar. A building that is pressed again is taken away, as research is. To make way,
  an upgrade goes before a building, and of two buildings the one that was chosen first. _(My call.)_
- **D-45.8** Missions 7 to 9 follow D-45.7, and to make way, only as much goes as has to: of several upgrades, too, the one that was chosen first. The
  campaign behind the choice is one in which no attack on the city was turned down. Only the harder Run on the bank has none. There, a building that wasn't chosen
  took the damage, and neither it nor its research is offered, although a player may have done that research before the attack. On the real site these missions start
  had no dialog as long as the campaign ended after mission 6 there (D-58.13), because it asks what a campaign on that site can have. _(My call.)_

## D-46 Artwork screen

- **D-46.1** With `?test` in the address, "Artwork" on the start screen opens a screen that shows all units, buildings,
  wildlife and things on the ground in a grid, each with its name below it. Everything stands still, only finished
  buildings are shown, and a button switches the ground between sand and moss (Aux, 2026-12-26, REQ-APP-009). Since 0.6.0 it goes on
  to a jungle, and thicket is in the grid.
- **D-46.2** It is a screen of its own that draws a mission which never advances, with the game's own renderer. So it
  shows what a mission shows, and nothing on it can fight. _(My call.)_
- **D-46.3** The real site has it too, as it has the list of missions (D-45.4). _(My call.)_
- **D-46.4** Every faction's colours are shown for everything, also for what only one of them has in the game, such as
  the arc bot. Marks of enemies and missing fuel are left out. _(My call.)_

## D-47 After playing 0.4.0

From the issues Aux wrote on 2026-12-26 for the 0.4.0 milestone.

- **D-47.1** The construction menu shows progress as the training queue does, in place of the line "Constructing"
  (Aux). Its row cancels the construction when it is pressed, as a queued unit does (D-24.3), and stays in view when the menu
  scrolls. A line of walls shows how many are left and fills up once for each. The row is 44 pixels high, because only the
  training queue is an exception to AC-APP-003.4 (D-35.11). _(All but the first sentence: my call.)_
- **D-47.2** A harvester's bed has room for six crystals, which show its load, and pulses while it gathers or
  unloads (Aux). A crystal shows once its whole sixth is there, so that six always mean full. All beds pulse in
  step, and one at a refinery that has stopped for lack of fuel goes on pulsing, as the refinery's spinner goes on
  turning. _(All but the first sentence: my call.)_
- **D-47.3** A light moves along the stripe of a fuel plant, and waves in the dome of a water pump (Aux's proposal,
  to be judged when it moves). They go at the speed at which the building works, so a flare halves that of a
  plant. The light takes 3 seconds and a wave 2.5 at full speed. Where nothing may move, as on the artwork screen, a
  plant has no light and the waves stand still. _(All but the first sentence: my call.)_
- **D-47.4** A building without enough fuel has a lightning sign (Aux). Buildings that are only slowed have it too,
  because they turn grey as well, and only gun turrets and broadcast towers stop before all fuel is gone. An enemy's
  building has it as the player last saw it. _(All but the first sentence: my call.)_
- **D-47.5** In the harder version of The dark edge, nippers from the north nest go round the ice that El Mandato hold, and
  the south nest stays blocked (Aux). The mission's script gives them the way. Path finding doesn't avoid enemies
  (D-14.5). _(The last two sentences: my call.)_
- **D-47.6** The glossary also covers terrain, screens and parts of the interface, and the ways to run the game
  (Aux). Aux agreed to its terms on 2026-12-26.
- **D-47.7** The place where new units go is the "rally point", as in the code, and no longer the "gathering point" (Aux).
  The button in the game changes its name too. _(The last sentence: my call.)_
- **D-47.8** Views of the game are called screens and not pages (Aux), so the artwork page becomes the artwork screen.

## D-48 Sound

For 0.5.0 (D-11.7). Agreed with Aux on 2026-12-26, unless marked. The requirements are in
[sound.md](../requirements/sound.md).

- **D-48.1** Sounds are recorded and physical, not retro. Blue's electric technology has a synthetic edge. Buttons and
  notifications are synthetic since D-52.6.
- **D-48.2** Units answer with a short radio blip when they are selected. There are no spoken lines, which would
  need actors and translation.
- **D-48.3** Notifications have three sounds: one for all alerts, one for all warnings, and one like the noise of a
  walkie-talkie when a person starts a radio message (another sound since D-52.6). Other information is silent. When several alerts come
  together, the sound plays once.
- **D-48.4** Sounds in a mission are only of what the player sees, so that they never tell where an enemy is. They
  are quieter when zoomed out, shots vary slightly, and the number of sounds at once is limited. _(My call.)_
- **D-48.5** Nothing depends on sound alone. _(My call.)_
- **D-48.6** Music, voices, and constant sounds such as engines and wind are left for later. _(My call.)_
- **D-48.7** Recordings are CC0, because the repository is public and has the files in it. Electric and interface
  sounds may be generated instead. _(My call.)_
- **D-48.8** Browsers allow sound only after the first press, so it starts with that. An iPhone that is set to silent
  stays silent. On Android the media volume counts, because a page can't know about silent mode there. _(My call.)_
- **D-48.9** The sounds are in [prototypes/sounds](../../prototypes/sounds/). Aux chose each from two or three versions
  by ear. The game uses copies of these files, in [src/sounds](../../src/sounds/), where their sources are listed. Four of
  them were replaced later (D-52.6).
- **D-48.10** Pitch varies by up to 5% and volume by up to 15%, as on the page on which the sounds were chosen. The strike
  of a slab varies too, like a bite. _(My call.)_
- **D-48.11** When an explosion takes the place of a shot, it is that of the oldest shot. What was playing when the page
  is hidden doesn't go on when it is back. _(My call.)_
- **D-48.12** A building is heard if any part of it is in sight and on the screen, and a unit or a new line of walls by its middle. A shot is
  heard where it is fired, and its hit where it lands, so a shot out of the fog is silent but its hit isn't. The
  player always hears what is their own, as they always see it. _(My call.)_
- **D-48.13** Zoomed out, a sound is multiplied by the square root of the zoom over that of the start. A phone that shows
  a whole map is then at about a third, where the zoom itself would leave a tenth. _(My call.)_
- **D-48.14** Units that are selected again answer again, but the second tap of a double tap only does if it adds others.
  With as many units of two kinds, infantry goes before vehicles, and vehicles before robots. _(My call.)_
- **D-48.15** What was playing when the player pauses rings out, which takes a little under 6 seconds at most, for a great flare. _(My call.)_
- **D-48.16** An order is also setting a rally point, confirming a deploy and confirming the place of a building, which
  play `move`, or `refused` where it doesn't fit. Training a unit, cancelling and "Deploy", which only shows the place,
  give no order and play `button`. _(My call.)_
- **D-48.17** A button that only looks disabled, as the implants do while the signal is shown, is silent like a
  disabled one, and so is a press that a button ignores, such as the second one of a double press. The space bar
  presses "Pause", so it is heard. Escape is no button, and is silent. _(My call.)_
- **D-48.18** A warning that is kept up to date is silent when its words change, also when the flare begins, which has a
  sound of its own. _(My call.)_
- **D-48.19** "Mute all" is heard when it is turned off, and is silent when it is turned on. _(My call.)_
- **D-48.20** The sounds of 0.6.0 (AC-SND-001.6) were chosen by Aux from three versions of each, on 2026-12-27. They are made like the others: from CC0 recordings, with hum and sparks that are
  generated for blue's bank (D-48.1). Each is about as loud as the present sound that is nearest to it, such as a deployed mech and a
  main tank, and a bank that explodes is as loud as a building that is lost. _(The loudness: my call.)_
- **D-48.21** A mech that deploys is heard whoever it belongs to, if the player sees it, because it is about to become a danger. A
  mobile camp is only heard if it is the player's. _(My call.)_
- **D-48.22** An overcharge and a blackout are heard everywhere, because they count for all camps. A blackout sounds together with the flare
  that causes it. A bank that explodes is heard instead of the end of a building, not on top of it. _(My call.)_
- **D-48.23** `implant5` and `implant6` go on with the scale of the first four, G, B flat, C and E flat, with an F and a G. _(My call.)_
- **D-48.24** A hit on a unit that a shield covers makes no `hit` in the tick in which the shield stopped any of it, also when a part got through. The shot is
  still heard. A shield is also heard when it stops a bite, a shell or a hit on infantry, which is silent otherwise. _(My call.)_
- **D-48.25** Shields and a fuel rig that begins to drain are heard whoever they belong to, if the player sees them. Workers are heard whenever they go over on
  the screen, because the player either wins or loses them, and those that are lost no longer see for the player. Shields that come
  back at once are heard once too, as those that go dark are. _(My call.)_
- **D-48.26** The sounds of 0.7.0 (AC-SND-001.7) were chosen by Aux from three versions of each, on 2026-12-29. A shield sounds like glass when it is hit and
  when it goes dark, and hums when it comes back. Workers are heard by their hurried steps, and a fuel rig by its pounding. A hit on a shield is a little quieter than
  `hit`, because it can come many times a second. _(The loudness: my call.)_
- **D-48.27** The sounds of 0.8.0 (AC-SND-001.8) were chosen by Aux from three versions of each, on 2026-12-31. A great flare is a deep rumble that rolls in, and then the breakers of the camp fall one by one and take its hum with
  them. The head office falls with a long blast, then its glass roof, then stones. Each is a little louder than the sound whose place it takes. The fall of the head office varies and takes the place of a shot, as other
  explosions do. _(The last two sentences: my call.)_

## D-49 Settings

For 0.5.0 (D-11.7). Agreed with Aux on 2026-12-26. The requirements are in
[settings.md](../requirements/settings.md).

- **D-49.1** The settings screen opens from the pause menu, the start screen and the hub. The last two have no pause
  menu, but have sounds too.
- **D-49.2** Sound has three volumes, for the game, the interface and notifications, and "Mute all". Muting leaves the
  volumes as they are. Letting go of a slider plays a sample at the new volume.
- **D-49.3** A checkbox switches full screen, and follows the browser when it changes in another way. It replaces the
  button on the start screen (D-35.14), and is not there where the browser has no full screen.
- **D-49.4** Volumes and muting are kept in the browser, apart from the campaign. Full screen can't be, because browsers
  allow it only after a press.
- **D-49.5** The settings show the version from `package.json` and the commit, for bug reports (Aux, 2026-12-26). Netlify
  gives every build its commit in
  [`COMMIT_REF`](https://docs.netlify.com/build/configure-builds/environment-variables/), and `ng build --define` puts it
  into the code, so the number of the last plan isn't needed.
- **D-49.6** The settings, the artwork screen and the list of play tests are not in the first download. The browser
  fetches them as soon as it is idle, so that playing makes no requests (AC-APP-001.2). If one of them could not be
  loaded, a message says so in its place, and one with "Cancel" shows while the settings load slowly. _(My call.)_
- **D-49.7** In the hub, the button is a sign without a word on a narrow phone, where the bar would otherwise take another
  line. In the pause menu it is beside "Messages", or beside "Continue" on a low screen without goals. _(My call.)_
- **D-49.8** The sliders are called "Game sounds", "Interface sounds" and "Notifications", go in steps of 5%, and are drawn
  by the game, because browsers make the empty part of a slider white. "Mute all" has a box that is ticked while it is on.
  While it is on, letting go of a slider plays no sample. By keyboard, each step plays one. A slider that is let go where it was plays none. _(My call.)_
- **D-49.9** The player can lower the resolution of missions, which is off by default (Aux, 2026-12-30). A Pixel 10 Pro gets so hot after
  about six minutes of a mission that it slows its processor (NF-4.1). The limit is 2 pixels to a CSS pixel, which is 56% fewer than on
  a screen with 3. _(The limit: my call.)_

## D-50 Radar

For 0.5.0 (D-11.7). The requirements are in [radar.md](../requirements/radar.md).

- **D-50.1** The radar gives a minimap. On a phone, a "Map" action opens it over the full width, because a small one that
  is always there has less than 2 pixels for a tile. On a desktop it is in the lower right corner (Aux, 2026-12-26, after
  trying the [prototype](../../prototypes/minimap/)).
- **D-50.2** A working radar warns of flares 40 seconds ahead instead of 20, so that it is worth its fuel also to those
  who don't use the minimap (Aux, 2026-12-26). Everybody keeps the warning of 20 seconds, which the design gave to the
  radar alone.
- **D-50.3** The minimap moves the view and gives no orders, because a thumb isn't exact enough for them. _(My call.)_
- **D-50.4** The radar stops in every flare and with any lack of fuel. It doesn't slow down, as other buildings do, because
  half a minimap makes no sense. _(My call.)_
- **D-50.5** The dish of the radar makes one turn in 4 seconds. A radar without all its fuel goes dark at once, because
  it has stopped and isn't only slowed. _(My call.)_
- **D-50.6** Flares that come by time in missions 4 and 5 are planned 40 seconds ahead, but come at the same times as before the
  radar. One that the player wasn't told of yet doesn't come once its goal is done, and one that they were told of
  does. So with a radar, a flare can come that would otherwise have been called off. _(My call.)_
- **D-50.7** Brandt's first message about a flare in The hot edge and The dark edge names no time, because a radar changes it, and
  the notification counts down anyway. Dr Roux's best instrument gives forty seconds, as the radar does (Aux, 2026-12-26).
- **D-50.8** On the minimap, an enemy's building has a dark middle and the player's doesn't, because both are squares
  (AC-RAD-002.3). Rock is darker than in the prototype, and substrate and shelter have their own colours on moss, so that the
  kinds of ground differ in how light they are and not only in colour. _(My call.)_
- **D-50.9** A calm slab isn't on the minimap, because it passes for a boulder (AC-WLD-003.2). The rings of alerts go by the time
  of the mission, so they stand still while it is paused. _(My call.)_
- **D-50.10** `?minimap=collateral`, with the name of any mission or development scenario, opens a development page with the
  minimap over it. Like `?conversation=` (D-32.7), it isn't on the real site. _(My call.)_
- **D-50.11** On a phone, the minimap closes when the construction menu or a production panel opens, and "Map" closes that menu.
  Together they leave neither enough room at 360 × 640 or 640 × 360. For the same reason the dialog "Game paused" makes way for the
  minimap, as it does for a menu (D-35.5), and "Continue" stays beside "Close map". _(My call.)_
- **D-50.12** On a phone, a place that the player goes to with the minimap open, by pressing it there or from a notification, comes to
  the middle of what is free above the minimap, and the lower edge of the map can move clear of it. In the middle of the screen it would be behind it on a phone on its side. _(My call.)_
- **D-50.13** The minimap is in the corner from 641 × 600 CSS pixels, and laid out as on a phone below that. Up to 1152 pixels
  wide, the unit actions are above it instead of to its left, because both groups of actions don't fit beside it. _(My call.)_
- **D-50.14** The development scenario "Radar" is the map of Collateral with a camp and a radar from the start. "Stress" has a radar
  too, so that what it measures includes the minimap. _(My call.)_

## D-51 Offline use, installing and saves in files

For 0.5.0 (D-11.7). That they belong to it is agreed with Aux. D-51.1 to D-51.5 are _(My call.)_. The requirements are in
[offline.md](../requirements/offline.md) and REQ-SAV-003.

- **D-51.1** A new version waits until the player starts it or opens the game again, so that a mission is never cut off.
- **D-51.2** Only Chrome, Edge, Samsung Internet and other browsers built on Chromium let a page offer to install it (looked up on
  2026-12-26). Safari needs the player to do it by hand, so the game says how.
- **D-51.3** The game suggests installing once, after mission 1, when there is a save to lose.
- **D-51.4** The file with a save is the save itself as text, which can be read but isn't protected against changes. It is a
  single-player game, so cheating hurts nobody.
- **D-51.5** `netlify.toml` lets browsers keep every `.js` file for a year, because their names change with their content. The
  service worker's own script keeps its name, so it gets a rule of its own that has it checked every time.
- **D-51.6** The service worker isn't Angular's (Aux, 2026-12-26). Angular's
  [documentation](https://angular.dev/ecosystem/service-workers) calls it a basic caching utility that gets nothing but
  security fixes, and points to the browser's own APIs for more.
- **D-51.7** It is written by hand, without a library such as Workbox, because the game needs little: no server data, only
  the files of one build. The build writes the list of those files and a version into it. It stores them all under that
  version, answers from there, and waits until the page tells it to take over (D-51.1). The files of the version before
  stay until the next start, so that the game in another tab goes on working. _(My call.)_
- **D-51.8** The version of the service worker comes from the content of all files, and the built files hold their commit. So every
  push to `master` is a new version that offers "Update", even one that changes only documentation. The exception is one
  that changes only the plan indexes, which Netlify doesn't build (D-11.8). _(My call.)_
- **D-51.9** "Update" is in the upper right corner of the start screen, so that the other buttons don't move when it comes. If the player
  goes on before the new version has taken over, the page doesn't load again, and the button is there when they come back. _(My call.)_
- **D-51.10** When "Update" is pressed in one tab, the others go on with the version they run, and offer "Update" too. The files of
  older versions are deleted when the game starts and is open in no other tab. _(My call.)_
- **D-51.11** While it stores a new version, the service worker checks that the page asks for the files of that version, because the
  site can change in between. Then it stores nothing, and the browser tries again the next time the game opens. _(My call.)_
- **D-51.12** A save that can't be read can't be exported, and the player is asked before an import replaces it. Whether there is a
  save is looked up again once the file is chosen, because another tab may have saved. _(My call.)_
- **D-51.13** A file of more than 1 MB isn't read, and counts as not a save of this game. A save has a few kB. _(My call.)_
- **D-51.14** The icon is a keyhole in Hartmann-Valois's blue, with the star and the Outpost behind it (Aux, 2026-12-26, from three
  drafts). `public/icons/icon.svg` is the source. The PNG files and `favicon.ico` were made from it once. The maskable icon and the one
  for an iPhone show more of the blue, up to the edges, because the device cuts them to its own shape.
- **D-51.15** In Safari the installed game shares no data with the browser: Apple
  [says so](https://support.apple.com/en-gb/104996) for the Mac, and WebKit's developers
  [say so](https://bugs.webkit.org/show_bug.cgi?id=181849) for the iPhone (looked up on 2026-12-26). So it starts without the
  campaign, and the settings say to take it along with "Export" and "Import". _(My call.)_
- **D-51.16** Safari is told by its name, because nothing else tells whether it can install the game. "Add to Dock" needs Safari 17 and
  macOS 14. The version of macOS can't be told, so Safari 17 on an older one gets instructions that it can't follow. _(My call.)_
- **D-51.18** The request to keep the data (AC-OFF-003.4) is made only when mission 1 is won, not for a save that is past it or
  imported. Firefox shows the player a question of its own for it, which the game can't avoid other than by not asking. _(My call.)_
- **D-51.17** The hint is a strip between the bar of the hub and the city, not a dialog, so that it neither interrupts nor covers
  anything. Its "See how" opens the settings and counts as closing it, as "Not now" does. _(My call.)_

## D-52 After playing 0.5.0

From the issues Aux wrote on 2026-12-26 for the 0.5.0 milestone.

- **D-52.1** In every dialog, the positive action is on the right and the negative one on the left (Aux). A neutral one, if there
  is any, goes in the middle (Aux). This is the order of the buttons. Where the group stands is up to the dialog: over the full
  width in a small one, and at the right in a wide one, such as the settings.
- **D-52.2** The positive action is the one that does what the dialog or its question is about, also when that is leaving or giving
  up. The negative one changes nothing or goes away. In a menu such as "Game paused", Continue is the positive one and the
  other choices are neutral. Where buttons are stacked, the rule doesn't apply. For the pause menu,
  D-57.1 says how they are stacked. _(My call.)_
- **D-52.3** The actions over the map aren't a dialog, so there Cancel stays nearest to the corner, right of Confirm (D-35.4).
  _(My call.)_
- **D-52.4** "Leave" used to swap the two buttons, so that Cancel came under the finger and a double press did no harm. Instead, the
  button that confirms ignores a press right after the question appears, as Clear does (D-35.4). So do "Give up" in a mini
  game and "Go on" in the hub's question about starting without everything. _(My call.)_
- **D-52.5** The construction menu has a small space between the buildings for resources, those that train units and those for
  defence (Aux), as high as the one above the training queue. The radar is with the defences, because it warns, and the
  order of the buildings stays. _(The height and the radar: my call.)_
- **D-52.6** Buttons, alerts, warnings and radio messages get the sounds `click`, `error`, `warning` and `notify` of
  [Tiks](https://rexa-developer.github.io/tiks/), a library that makes sounds by code, in a theme of Aux's (Aux, 2026-12-27).
  Orders, refused orders, the answers of units and implant tuning keep theirs.
- **D-52.7** Tiks doesn't run in the game. The `sounds` tool plays its sounds once and saves them as files (Aux, 2026-12-27). In the
  game, it would play through a volume and a limiter of its own, and a click couldn't be made as loud as before. Each file is as
  loud as the one it replaced, within 1 dB, because those were balanced against the battle. _(The loudness: my call.)_

## D-53 Shinsei Biotech

For 0.6.0 (D-11.9). The requirements are REQ-UNT-013 to 016 and REQ-BLD-009.

- **D-53.1** Shinsei is a third faction in the game logic, beside blue and red. What was written for red, such as guards, raids and outposts,
  works for any opponent, and each group or raid says whose it is. No mission has two opponents yet, but nothing may rely on that.
  _(My call.)_
- **D-53.2** Only what is alive heals and mutates: infantry, tamed beasts and chimeras. A tank that heals would make repair
  bots pointless for green. _(My call.)_
- **D-53.3** A unit earns a mutation by losing half of its health and getting out of the fight, and not by what it destroys. That is what
  "survive" means in D-3.4, and the player can prevent it by finishing off what they fight. _(My call.)_
- **D-53.4** Only a gene clinic applies a mutation. That makes the clinic worth attacking, and gives the player a way to
  stop mutations altogether. _(My call.)_
- **D-53.5** The first four mutations are thick skin, strong muscles, quick legs and fast healing. Research for green, which adds to
  the pool (D-5.5), comes with its campaign. _(My call.)_
- **D-53.6** In Hostile takeover, raiders have a mutation from the third raid on while the gene clinic works. Raiders never go home, so they
  could not earn one themselves, and the player would hardly see the rule that makes Shinsei different. _(My call.)_
- **D-53.7** Tamed beasts wear a collar with a light, a number and the green of their faction, so that they are taken neither for wildlife nor
  for StarCraft's Zerg. _(The collar and light: my call.)_
- **D-53.8** The jungle is moss with small glowing plants, and thicket is another look of rock. New rules for terrain that slows or hides units
  would touch path finding and vision, and no mission needs them. _(My call.)_
- **D-53.9** Shinsei's green leans towards blue, away from the yellow green of moss and of the tint of AC-BLD-002.13. It is as
  bright as the other factions' colours, so that it stands out on moss too. (Aux)
- **D-53.10** A mission that is decided by camps is won once no opponent has a camp centre. The raids that come by a timer belong to one
  faction, which the mission names and whose camp is the map's `R`, and all raids head for the player only. Guard groups, those raids and raids from an edge are
  red's unless something else is said. A guard has to be of its group's faction. _(My call.)_
- **D-53.11** An augmented trooper takes the room of any squad. A tamed beast is a little smaller than a vehicle (a radius of 0.34 tiles), so
  that it can bite whatever stands beside it. A chimera is the largest unit (0.68), and still goes through a gap of one tile, because
  no unit stays farther from rock than half a tile. _(My call.)_
- **D-53.12** A side never has two chimeras. One that a mission sends while another is alive doesn't come, and a mission that starts with two is an
  error. A chimera can't come out of a building in this version, so a raid can only have one that comes from an edge. _(My call.)_
- **D-53.13** Nothing that is alive can be repaired by a repair bot, a chimera included, although it has heavy armour. It heals instead. _(My call.)_
- **D-53.14** The hides of Shinsei's animals are slate, unlike the plum of wildlife, and implants glow in a pale mint. The light of a collar is large
  enough to be seen at every zoom. Their bites have sounds of their own (D-48.20).
  _(My call.)_
- **D-53.15** A tamed beast snaps forward by 0.2 tiles within 0.3 seconds as it bites, and a chimera by 0.375 tiles within half a second (D-9.21).
  _(My call.)_
- **D-53.16** A tamed beast without an order stays where it is, as every unit does, even when a slab bites it from 1.5 tiles away and it
  can only bite from 1. Guards, raiders and beasts with an order go nearer. _(My call.)_
- **D-53.17** Any loss of health is a hit that stops healing and counts for a mutation, also from a flare or a capacitor bank that
  explodes. A mission that starts a unit wounded doesn't count as one. _(My call.)_
- **D-53.18** A unit earns one mutation at most each time it gets out of a fight, however much it lost, and then counts from nothing again.
  It can have two waiting for a clinic, which count towards its limit of two, and gets both at once there. It gets them during a fight
  too. _(My call.)_
- **D-53.19** Several clinics don't add up, as broadcast towers don't. Fast healing doubles what a clinic adds too. _(My call.)_
- **D-53.20** A plus on a dark disc beside the place of the health bar says that a unit is healing. It doesn't move, and is as large at every
  zoom. _(My call.)_
- **D-53.21** Thick skin shows as square pale plates, strong muscles as bulging arms or legs, quick legs as legs that reach far out, and fast
  healing as large nodes with a ring. They differ in shape, and two can show together. _(My call.)_
- **D-53.22** An enemy's gene clinic can be selected to see its reach, as a broadcast tower can (D-42.4). _(My call.)_
- **D-53.23** Thicket and the plants of the jungle are teal, with a glow of cyan and blue (Aux, 2026-12-27, who chose it over indigo, violet and
  a dark grey green). The glow is darker than in the picture Aux chose from, so that it stays dimmer than every mark (D-53.25). _(The last
  sentence: my call.)_
- **D-53.24** The small plants stand in loose groups on open ground, at most one on a tile and with all its leaves inside it. None grows
  within 1.5 tiles of what lies about or of a place that the map lists in `clearings`, for the marks of goals. They are worked out once for
  a map, so nothing starts to grow where a field has run out. None grows right below rock or thicket, which rise over
  it. Thicket can be on any map, small plants only grow in a jungle. _(My call.)_
- **D-53.25** The glow is drawn apart from the terrain, which is cached, as one small picture for each plant, stronger and fainter over 7
  seconds and not in step. It follows the time of the mission, so a pause stops it. It is dimmer than every mark, the red one of an enemy
  included, and only shows on a map near the dark side, because in full light it would be brighter than some of them. Two layers over the whole screen were tried first, and
  cost far more. As it is now, frames on the map of The dark edge took as long with a jungle on it as without: 46 and 49 ms on average in
  6 runs each, a difference smaller than that between runs. That was with an iPhone 13's screen, a CPU slowed down 4 times and no
  graphics card, so only the comparison counts. _(My call.)_
- **D-53.26** On the minimap, thicket is a dark teal, much darker than rock. _(My call.)_

## D-54 Mech and artillery

For 0.6.0 (D-11.9). The requirements are REQ-UNT-011 and 012.

- **D-54.1** A deployed mech stays a unit and doesn't become a building. So it needs no camp and no fuel, can't be hijacked, and counts as a
  lost unit. It blocks its tile like a building, because a unit that never makes way would block others without paths
  knowing it. _(My call.)_
- **D-54.2** Artillery is the only weapon that reaches farther than its owner sees, an exception to D-27.1. It is blind alone, which is
  what makes scouts worth having later in the campaign. _(My call.)_
- **D-54.3** A shell flies to a place and not to a unit, so that moving helps against it. It is part of the mission state until it lands,
  also when the vehicle that fired it is gone. _(My call.)_
- **D-54.4** Everybody can have both units, but no opponent fires artillery at the player in 0.6.0. The first time should be the
  player's. _(My call.)_
- **D-54.5** Their ranges are measured against those of today: artillery outranges a gun turret by 3 tiles, and a deployed mech has the
  same range as one. The ranges of the units before them stay as they are (D-57.4). _(The first sentence: my call.)_
- **D-54.6** A mech takes its tile the moment it is told to deploy, and glides to the middle of it while its legs spread. It drops
  the order it had, and from then on takes none, not even to attack or to stop: it fires at whoever comes in range, as a gun
  turret does. Selected alone it has no actions, and in a group the others go without it. _(My call.)_
- **D-54.7** A group of mechs can be confirmed as long as one of them can deploy. Each has a tile with a border of its own in the
  preview, and those that can't are skipped, with one warning that says how many. Of two on one tile, or two that together
  close a way, the first in the list gets it. _(My call.)_
- **D-54.8** A deployed mech sees 8 tiles, as a gun turret does. With the 7 of a walking one it couldn't see all that its gun
  reaches, which only artillery is meant to have (D-54.2). _(My call.)_
- **D-54.9** A mech walks on two long feet under broad shoulders with a gun on each side. To deploy it spreads four legs to the corners of
  its tile, draws its shoulders in to a square turret and then puts out one long gun, over the 4 seconds. The artwork screen
  shows both, and the play test "mechs" has them beside a gun turret and an arc bot. _(My call.)_
- **D-54.10** A walking and a deployed mech sound different when they fire (D-48.20), as they are two weapons. _(My call.)_
- **D-54.11** Artillery that is told to attack a building that nobody sees now goes until it has the place in range, and waits there for
  somebody to see it. By the rule for other units (D-27.4) it would drive on into the reach of what it was sent to
  destroy. Meanwhile it fires at others that are seen. Once somebody sees that the
  building is gone, it stays where it is and drops the order. _(My call.)_
- **D-54.12** Ordered to attack something that is too near, it fires at nobody else either, so that the player sees that the order can't be
  done. Without an order, it passes over what is too near. _(My call.)_
- **D-54.13** A shell spares what nobody takes for an enemy: a calm animal, unless it was fired at that one, and a building that the
  mission has the player spare (AC-ENC-004.4). Distances are measured as ranges are, to the middle of a unit and
  to the edge of a building. _(My call.)_
- **D-54.14** Being hit is what counts for guards, slabs, packs and alerts, so they act when the shell lands, on everyone it hit. What a mission's
  script calls an attack is the shot (`garrisonFights`, `garrisonAttacked`). Research and a broadcast tower count as they were when it was
  fired. _(My call.)_
- **D-54.15** The sign where a shell will land is a ring as large as what it hits, with four ticks that point inwards and a
  second ring that closes until it lands. The shell, its sign and its explosion show only while the player sees that place, whoever fired it,
  and so does the flash of an enemy's artillery. _(My call.)_
- **D-54.16** Artillery is a short chassis on four wheels under a gun longer than a tank's, with two legs spread behind it. The gun turns
  with the vehicle, and a shot throws all of it back. The play test "artillery" has two of them beside a main tank. _(My call.)_
- **D-54.17** A shell that lands has one sound (D-48.20), whatever and however many it hits, and no `hit` for each of them. _(My call.)_
- **D-54.18** A mech counts as deployed for a shell from the moment it takes its tile, also while it still deploys. Artillery picks its own
  target by that too, so it fires at a deployed mech before one that walks. _(My call.)_

## D-55 Overcharging

For 0.6.0 (D-11.9). The requirements are REQ-BLD-008.

- **D-55.1** An overcharge is started by hand and lasts 25 seconds. It counts for all buildings of the player's at once, so there is one
  decision, when, and nothing to aim. _(My call.)_
- **D-55.2** A flare that starts during it causes a blackout, as D-3.5 asks. The time is chosen so that a player without a radar can be
  caught, and one who heeds the 40 seconds of a radar can't. _(My call.)_
- **D-55.3** A blackout is short but complete: gun turrets and radar stop too, also with enough fuel plants. _(My call.)_
- **D-55.4** Units don't get anything from an overcharge, except the shield of a shield carrier from mission 7 on (D-59.4). _(My call.)_
- **D-55.5** A full bank that explodes hurts its owner too, so that where to put it matters. _(The second part: my call.)_
- **D-55.6** What a full bank has no room for goes to the others, and an explosion does the same damage to everything, whatever its
  armour. One that destroys another full bank sets that one off too. _(My call.)_
- **D-55.7** The button is in the panel of the bank, with the reason why it is off, and not among the unit actions. The reason and the
  charge belong next to it. An overcharge counts down in the notifications too, as information, and a blackout as an alert. _(My call.)_
- **D-55.8** In a blackout the resource bar shows a fuel production of 0, because fuel is what is gone. _(My call.)_

## D-56 Mission 6

For 0.6.0 (D-11.9). The requirements are in [war.md](../requirements/war.md).

- **D-56.1** The choice follows D-4.2 and the order in the campaign outline: what was turned down and hasn't come back yet, and then new
  missions from the top of the list. So whoever played Collateral chooses between Hostile takeover and Run on the bank, and whoever
  didn't chooses between the harder Collateral and Hostile takeover.
- **D-56.2** In Hostile takeover, a destroyed pump can be replaced, unlike the tower in Collateral. A second mission that is lost with one
  building would feel the same. _(My call.)_
- **D-56.3** In Run on the bank, the player's own finished hub buildings stand on the map and are what the beasts go for. So what they built
  in the hub is what they defend. _(My call.)_
- **D-56.4** If the player fights elsewhere, the building that was finished first is damaged, because its research has most likely been used by
  then, so that it hurts least. _(My call.)_
- **D-56.5** Rebuilding waits for 0.7.0. After mission 6 there is nothing to rebuild for yet, but the save knows the damage. How it
  works is in D-5.26. _(My call.)_
- **D-56.6** The new units and the capacitor bank come with mission 6, whichever mission it is, so the harder Collateral has them too, as the
  campaign outline says ("units unlock by mission number").
- **D-56.7** A building that is being upgraded can be damaged in mission 6. The upgrade is finished all the same, and counts once the building
  is rebuilt (AC-HUB-012.3). A damaged building can't be upgraded before that. _(My call.)_
- **D-56.8** _(Replaced.)_ The hub left out the bar, upgrades and advanced research until it could show them, which it does since plan
  0.6.0-12.
- **D-56.9** The informant's list on a card has the opponent's units and buildings at the start, what one raid sends, what all waves
  send together, what comes for each hijacked pump, the wildlife, and whether flares hurt units. It stands below what every player sees on the card. A deployed mech
  counts apart from one that walks. Mutations aren't in it: they are for the mission to show. _(My call.)_
- **D-56.10** Those numbers come from the scenario, and what comes later from its `sends`, which takes them from the same values as the
  script. A mission without `sends` shows no list, because one without its raids would mislead. A test asks for `sends`
  of the missions of mission 6, the first that an informant can tell of: a bar can be finished after mission 4 at the earliest, and its upgrade
  after mission 5. _(My call.)_
- **D-56.11** On the map of the belt, Shinsei's land is in the east from the choice of mission 6 on. The way of Hostile takeover goes round El
  Mandato on the dark side to it, and the arrow of Run on the bank comes the same way to the player's city. _(My call.)_
- **D-56.12** _(What it calls the building: replaced by D-58.20.)_ The card of Run on the bank says that the building finished first will be damaged if the player goes elsewhere, by
  AC-HUB-012.2. Without a finished building it says nothing of that. _(My call.)_
- **D-56.13** _(Replaced.)_ Until all missions of mission 6 were in the game, `?choice` opened a development page with both of its choices.
  Plan 0.6.0-17 removed it.
- **D-56.14** _(Replaced.)_ Run on the bank and the harder Collateral were each offered alone until Hostile takeover was in the game, which it
  is since plan 0.6.0-17. Every choice of mission 6 is complete now.
- **D-56.15** In Run on the bank, each wave starts with another hub building, in the order in which the hub lists them, and the halves of
  the fourth wave take one each. So one wave doesn't undo the repairs of the last, and the player has more than one place to defend. "The
  next one nearest to it" (AC-WAR-003.6) is measured from the building that fell. _(My call.)_
- **D-56.16** One of the two tanks starts in the east gap. From there it sees the substrate field, so the harvester sets out at once, in
  a city whose surroundings the player should know. _(My call.)_
- **D-56.17** A player with nobody left who can fight, and with neither a camp centre nor a barracks and fuel plant that work together,
  gets two squads of rocket infantry by the road in the west, again and again. They are sent after 60 seconds, and come 15 seconds later
  while the Dispatch tower stands, because it sees the whole road. Supplies would be of no use to them. No
  attacker comes from the west. _(My call.)_
- **D-56.18** The names of the city's buildings (AC-WAR-003.4) are in the notifications, such as "Clinic under attack", and on the artwork
  screen. On the map each is known by its look, like every other building there. _(My call.)_
- **D-56.19** The button that ends the countdown says "Start now" and is beside the goal. It asks nothing, because the goal says what it
  starts. _(My call.)_
- **D-56.20** The waves of Run on the bank come a little further apart than first planned, and the last has more units beside the chimera,
  because a script that knows the mission won too fast for AC-WAR-001.3 and hardly lost anything to the last wave. _(My call.)_
- **D-56.21** The two patrols of the harder Collateral each walk a ring: one over the ridge and round the rocks south-east of it, the other round
  the rocks north of it. The ways are straight from place to place. A patrol keeps together as a pack does. After a chase it goes on
  at the point of its way that is nearest, not where it left it. _(My call.)_
- **D-56.22** A patrol waits for a flare in the shade, each guard at a place of its own, the nearest by foot. Without it, flares alone would
  kill the infantry before the player meets them. A patrol that is waiting still goes after whoever comes near. _(My call.)_
- **D-56.23** The tower has a second fuel plant in the harder Collateral, because one can't feed it and five turrets in a flare. So
  the player has to destroy both to darken the turrets, instead of one. _(My call.)_
- **D-56.24** The statement of the harder Collateral is that of mission 6, since it can only be played then. The harder versions of the edges
  keep the charges of the normal ones.
- **D-56.25** In the briefing of the harder Collateral, and in the hub after mission 6, the player's role is field manager. What people say in the
  hub after Collateral is the same whether it was mission 5 or 6. _(My call.)_
- **D-56.26** In Hostile takeover, the units that come for a hijacked pump come out of the barracks in Shinsei's camp, as the raids do. A player
  who destroys the barracks early is left in peace until the counter-attack. _(My call.)_
- **D-56.27** Nobody comes for a pump that the player constructed, because what Shinsei want back is their property. Raids can still reach it.
  _(My call.)_
- **D-56.28** The raids go on during the counter-attack while the camp stands, but the last goal counts only the two waves. So a raid that is
  still on its way never delays the end. _(My call.)_
- **D-56.29** No ice is in reach of a camp at the mark of the first goal, so the first water comes from the west pump, whose guards the units of the
  start can beat. The largest field is there instead. Each deposit has room for another camp near it, to replace a pump that is lost. _(My call.)_
- **D-56.30** A player who has no water and no pump gets the water for a squad with the rest of what they are given to go on
  (AC-ENC-001.1), and a mobile camp if only deposits without a pump are left and none is in reach. _(My call.)_
- **D-56.31** Each living unit gets its mutation as it comes out of the barracks, so a clinic that is lost while a raid sets out changes only those
  who are still inside. The units that come for a pump and those of the counter-attack have none. _(My call.)_

## D-57 After playing 0.6.0

From the issues Aux wrote from 2026-12-28 on for the 0.6.0 milestone.

- **D-57.1** In the pause menu, the buttons that are used more are lower, because the bottom of a phone is easier to reach. Continue
  is in the bottom row, and Restart and Leave are in the top one (Aux). Messages and Settings stay between them. It is the
  same on every screen, so that the menu is learnt once. _(The last two sentences: my call.)_
- **D-57.2** The answers to "Restart the mission?" and "Leave the mission?" stay at the bottom, below the question, for the same
  reason. _(My call.)_
- **D-57.3** Continue ignores a press right after "Cancel" or "Back", because it appears where they were. A double press would otherwise
  end the pause unasked. _(My call.)_
- **D-57.4** All attack ranges stay as they are. Aux wanted to change some at first, but found them well balanced once artillery and mechs
  were there (Aux, 2026-12-29).

## D-58 Missions 7 and 8

For 0.7.0 (D-11.10). The requirements are in [war.md](../requirements/war.md).

- **D-58.1** The choices follow D-56.1. Which missions are on offer for 7 and 8 was worked out for every way through the campaign, and is listed in
  AC-HUB-009.5 and 009.6. Short supply is only offered to a player who chose Asset recovery for mission 7 after playing Collateral as mission 5.
- **D-58.2** What is new by its number, and not by the mission, goes by the number: which units can be made, what the radio explains, how
  Dispatch opens the briefing, and the victory bonus on the statement. Run on the bank can be mission 6, 7 or 8 now, and would otherwise promote
  the player twice. _(My call.)_
- **D-58.3** In Asset recovery nobody is killed by mistake: the workers can't be hurt, and both corporations take them from each other
  instead. Neither wants to damage what it calls an asset, and a mission lost by a stray shell would feel unfair. _(My call.)_
- **D-58.4** One rule for both sides says who has a group of workers: whoever has an armed unit beside it while the other has none near. So a
  guarded settlement has to be cleared first, and a group on its way needs an escort. _(My call.)_
- **D-58.5** In the harder Asset recovery the workers go back as soon as they are left alone. That is how the player notices that they
  don't want to leave. _(My call.)_
- **D-58.6** The settlements have to be found, because every other mission so far marks where to go. A mark appears after a while, so that
  nobody searches for ever. _(My call.)_
- **D-58.7** In The big strike, attacks come by how much of the deposit is drained and not by the clock. More fuel rigs end the mission sooner and
  bring everything faster, so how many to construct is the player's choice of difficulty. _(My call.)_
- **D-58.8** A fuel rig also gives the camp fuel while it drains, so that capacitor banks fill fast. The mission is where overcharging and shields
  pay off most, and its flares are what makes that a risk. _(My call.)_
- **D-58.9** Wildlife attacks the fuel rigs too, more with each part of the deposit that is gone, and doesn't care whose units it meets. It is another
  sign that the fuel keeps the planet alive, which the player learns after mission 9. _(My call.)_
- **D-58.10** Short supply is the first mission in which an opponent harvests. Shinsei's harvesters follow the rules of the player's. What they bring in pays for
  nothing: Shinsei still follow a script, but their raids shrink with each refinery that is lost, so that the player sees what it is
  for. _(My call.)_
- **D-58.11** Lost harvesters are replaced while Shinsei have a vehicle factory and a refinery. Hunting harvesters alone gets the player nowhere, and
  either building ends it. _(My call.)_
- **D-58.12** No opponent fires artillery in 0.7.0 either (D-54.4). It would mostly punish the player for defending, and three of the six
  missions are about that. _(My call.)_
- **D-58.13** On the real site the campaign goes on ending after mission 6 until all missions of 0.7.0 are in the game. A choice of which one half is
  missing would damage the city by an attack that was never offered, or make a mission harder that nobody saw. The development build and
  previews offer what is there. Since Short supply, the last of them, the real site offers missions 7 and 8 too. _(My call.)_
- **D-58.14** Asset recovery has three settlements with one group of workers each, instead of four groups in three settlements, which was hard to
  follow (Aux, 2026-12-29).
- **D-58.15** Asset recovery ends with a fight: once all groups are in the player's camp, Shinsei attack it one last time, with more units in the harder
  version (Aux, 2026-12-29). The attack comes from the edge of the map, so that a player who destroyed Shinsei's camp gets the ending too. The
  sizes and the 30 seconds before it are first guesses. _(My call.)_
- **D-58.16** The big strike ends when Shinsei's last attack is beaten, not when the deposit is empty. More fuel rigs meaning more attacks stays, as
  D-58.7 says (Aux, 2026-12-29). The last attack comes once the deposit is empty instead of at 90%, so that it is always the end, however many fuel
  rigs there are. _(When it comes: my call.)_
- **D-58.17** How hard The big strike is with three fuel rigs, when something attacks about every 40 seconds, is decided by Aux in a play test when
  the pull request of its plan is open. The values stay as they are until then (Aux, 2026-12-29).
- **D-58.18** Short supply ends with the player's attack on Shinsei's camp, where the last harvesters flee to, and not with a hunt for the last one in the jungle. The
  other new missions end with an attack on the player, so this one is turned round. The mission stays in 0.7.0, although few players see it (Aux, 2026-12-29).
- **D-58.19** The choice of mission 8 says that the mission turned down won't come back, because the war with Shinsei is over after mission 9. That
  of mission 7 no longer says that Shinsei are in the war now. _(My call.)_
- **D-58.20** The card of Run on the bank names the building that would be damaged, instead of calling it the one finished first, because
  another one may be damaged already (D-5.27). _(My call.)_
- **D-58.21** On the map of the belt, The big strike leads to the hot side halfway to Shinsei, Short supply goes over the hot side to the north of
  their land, and Asset recovery goes round the dark side, further into the jungle than Hostile takeover. _(My call.)_
- **D-58.22** The informant's list (D-56.9) also has who comes for each group of workers, Shinsei's harvesters among the units, all attacks that come
  while the deposit is drained together, and whether packs come for fuel rigs. For raids that get smaller or larger it has the largest, and calls it that. It
  doesn't say at which share an attack comes, as it gives no times for raids and waves either. _(My call.)_
- **D-58.23** A mission knows its number from the campaign. Outside the campaign, in a play test, it is the lowest that it can be, also on the real site while that
  ended after mission 6. The practice battle and the development scenarios have none, and none of what goes by it. _(My call.)_
- **D-58.24** What is said by the number of a mission is written once, for all missions that can have it, and stands apart from them in the
  dialogue and in `story.json`. Until the openings of missions 7 and 8 and the message about the shield carrier are written and agreed to, the game
  says nothing in their place. _(My call.)_
- **D-58.25** The deposit has three parts of 3 × 3 tiles that touch at an edge of one tile each. A fuel rig takes the middle of a part wherever it
  stands there, and fits nowhere between two, so there is always room for three and never for four, without a rule that counts them. The shape is
  `DEPOSIT_ROWS` in `src/game/scenarios/fuel-rig.ts`, and `f` on a map. _(My call.)_
- **D-58.26** The camp centre nearest to the deposit constructs a fuel rig, however far away it is, and nothing else meanwhile (AC-BLD-002.6). A player
  without a finished camp centre can't construct one. Those that are finished go on without it. _(My call.)_
- **D-58.27** The fuel is amber, like what a capacitor bank holds, on ground that the flare has burnt. It shrinks in 9 steps from its edges, a few tiles at a
  time, because each step draws the ground again. The burnt ground stays, and the drill stands still once it is empty. On the minimap the fuel is a bright yellow, lighter than ice. _(My call.)_
- **D-58.28** Workers go into a camp centre as soon as they are within 1.5 tiles of it, also when the player sent them past it. They
  don't have to touch it, so units that stand all round it don't keep them out. _(My call.)_
- **D-58.29** A group that the player has ordered somewhere stays there, and doesn't set out for the camp centre by itself again. That only
  begins anew when it changes sides. Its settlement is the place where it is when the mission starts. _(My call.)_
- **D-58.30** What counts as an armed unit beside workers is a unit with a weapon, a deployed mech included. Gun turrets and animals don't count. _(My call.)_
- **D-58.31** The gardens of a settlement are fenced in and block the way as its houses do. So nobody walks over them, and nothing can be constructed there. It
  gives no shelter. _(My call.)_
- **D-58.32** Over each group of workers stands a sign in place of the health bar and the mark of an enemy: a tick for a group that is with the player and a leaf for
  one that is with Shinsei. While a group is going over, a ring in the colour of the other side fills round it. On the
  minimap a group with Shinsei is round with a dark middle, and not a triangle like an enemy. _(My call.)_
- **D-58.33** Each harvester of an opponent's that is lost has a time of its own, so two that are lost together come back together. A new one comes out of the vehicle
  factory at no cost and goes to the nearest field, wherever the lost one worked. When the last vehicle factory or refinery is lost, one that was nearly due doesn't come either. _(My call.)_
- **D-58.34** Every group of guards within whose chase limit a harvester of their side is hit goes after the attacker, patrols included, and not only the
  nearest one as for a building. A harvester moves between them, and belongs to none. _(My call.)_
- **D-58.35** Harvesters that have fled never go back to work, and keep their load. In a mission that names no place to flee to, they fill up and wait, as the
  player's do without a refinery. _(My call.)_
- **D-58.36** Packs that the player's harvesting draws (D-33.4) only go for the player's units, and for any of them once no harvester is left. They still bite an opponent's
  harvester that is in their way. _(My call.)_
- **D-58.37** A settlement of Asset recovery is found as soon as the player has seen any tile of its houses, also before the camp stands. When
  all three were found by then, goal 2 is done at once. _(My call.)_
- **D-58.38** The marks of goal 3 lead to every group that is with Shinsei, in its settlement or on its way back there. A group that is with the player has
  none, because the player sees it. _(My call.)_
- **D-58.39** Those who come for a group follow it wherever it goes. Once it is safe, they go for the player's camp. Each group has
  them come once, counted from when it first joined, and one that Shinsei took back and that joins again brings nobody new. _(My call.)_
- **D-58.40** The settlements of Asset recovery are far enough from the ways between the other places that not even a scout vehicle sees one in passing.
  So finding them takes a search, also for somebody who goes from one to the next. _(My call.)_
- **D-58.41** A player of Asset recovery without anybody who can fight is given what a fuel plant, a refinery, a barracks and a squad cost, one after
  another, as in Hostile takeover, and the water with it, because the camp may stand without ice in reach. One without a camp centre is given nothing: they still have a mobile camp, or the
  mission is lost. _(My call.)_
- **D-58.42** The card of a rebuild lists everything that the building gives, with what its upgrade adds, and shows it whole. It says "Rebuild, with its upgrade"
  where there is one, so that nobody thinks the upgrade has to be bought again (D-5.26). _(My call.)_
- **D-58.43** The scaffolding of a rebuild stands in front of the hole and leaves the rest of the damaged building in sight. Its lamps are the only light, and the smoke is gone as
  soon as the rebuild is chosen. The marker has both of its lines at every size, as for damage. _(My call.)_
- **D-58.44** Penrose has no new mark when a rebuild is chosen after he was heard, although he says something else then. The mark stands for the news since the last
  mission (AC-HUB-002.2), and the save knows only whom the player has heard. _(My call.)_
- **D-58.45** In the harder Hostile takeover, the guards of a pump with a gene clinic have the mutation that goes with their kind: thick skin for augmented troopers,
  strong muscles for rocket infantry and quick legs for tamed beasts. So a player can learn what to expect at the second of these pumps, and every start is the
  same. The guards in the camp have none, and earn theirs. _(My call.)_
- **D-58.46** A raid is changed only by a gene clinic of the camp that it comes from. So the clinics at the pumps make their guards harder to beat, and the one
  in the camp is what a player attacks to weaken the raids. Shinsei lose a clinic when it is hijacked too, for all that is said about it. _(My call.)_
- **D-58.47** Four fuel plants are enough for everything of Shinsei's in that mission, also during a flare. With one plant lost, a flare stops all three clinics and the gun
  turrets, as long as nearly all the rest stands. Each pump, clinic or turret that is lost needs no fuel any more, so later it takes two plants. That gives an early attack
  on the fuel plants a point without being needed. _(My call.)_
- **D-58.48** In the harder Run on the bank, both chimeras have the mutations of the normal one, thick skin and fast healing. Dietz speaks of another one only if the
  player had seen the first before the last wave set out. Otherwise the one of the last wave is the first for them, and he says what he says about that. _(My call.)_
- **D-58.49** The waves of the harder Run on the bank stay as they were first guessed. The script of the tests wins with 6 tanks or more, with a shield carrier or
  without, and the Dispatch tower is left with between a quarter and three quarters of its health. Without tanks it loses, and with 4 it is close: with three hub buildings
  it only wins if it has a shield carrier. With 6 tanks or more, a carrier changes little, so it doesn't make the mission easy. _(My call.)_
- **D-58.50** What Vik says after Run on the bank as mission 8 goes by the number of the mission, like the openings (D-58.24), because only the harder version can be mission 8. _(My call.)_
- **D-58.51** The harder Asset recovery is won by the script of the tests in 11 to 13 minutes, mostly up to a minute more than the normal one, and it loses about one and a half to three
  times as many units. If its army waits at the settlement instead of going with a group, no group ever arrives. The last attack stays as it was first guessed. _(My call.)_
- **D-58.52** Shinsei's three fuel plants there feed seven gun turrets and the gene clinic, also during a flare. With one plant lost, a flare stops all of them, those at the
  settlements too, as in the harder Hostile takeover (D-58.47). _(My call.)_
- **D-58.53** Dietz warns of a group that is alone as soon as the ring over it begins to fill, so that there is time to get to it. If somebody is beside it
  again before his turn comes, or it has gone back, he leaves the warning out. _(My call.)_
- **D-58.54** The script of the tests wins The big strike with one, two and three fuel rigs, in about 24, 15 and 12 minutes. With three it has fewer tanks when
  each attack comes, but it needs them for half as long. With six tanks or more at a time it loses no fuel rig before the deposit is empty. With four it loses about
  five, and with two about ten and up to six minutes, but it still wins, so the attacks may be too weak. They stay as they were first guessed until Aux
  has played it (D-58.17). _(My call.)_
- **D-58.55** A capacitor bank always fills between two flares there: in about 50 seconds with one fuel rig, 20 with two and 14 with three, of the 200 there are.
  It would with as little as 10 fuel to spare, so no value of this mission changes that, only the size of a bank in every mission. What the fuel rigs change
  is how often there is an overcharge. The values stay, and the play test shows whether it is too often. _(My call.)_
- **D-58.56** The packs for the fuel rigs come from the three nests in turn, so that no side of the deposit is safe. They run past units, as other packs run past
  buildings, but bite who is in their way. _(My call.)_
- **D-58.57** The pack at the deposit rests until a unit of the player's comes within 6 tiles or somebody hits one of them. Otherwise it would set out for the camp at the
  start. A fuel rig beside it doesn't wake it, so a player can drain without a fight until the pack is met. _(My call.)_
- **D-58.58** The last attack goes for the building nearest to the player's camp centre. Without any building it goes for units, so that the mission doesn't end by itself
  while the player has only a mobile camp. If their only camp centre is still rising, the attack comes in and waits at the edge until that is finished. It is the same
  in Asset recovery, where the attack used to count as beaten. _(My call.)_
- **D-58.59** A player who runs out of means in The big strike is given somebody who can fight first, and then a fuel plant and a fuel rig until the deposit is empty. _(My call.)_
- **D-58.60** Attackers that went for another building because no fuel rig stood stay with it when a fuel rig is built again. Those that set out later go for the fuel
  rig. Every raid keeps its target until that is gone. _(My call.)_
- **D-58.61** Each refinery of Short supply got two more gun turrets and one more main tank, because Aux won it in 12 minutes on 2026-12-29 and found it very
  easy (Aux, 2026-12-29). A fourth fuel plant in the camp feeds the turrets _(my call)_. The script of the tests now needs 10 to 20 minutes instead of 8 to 12, and loses
  12 to 41 units instead of 4 to 21. The nearest refinery still falls to the two tanks and the squads of the start, if they go there at once, but costs four of them.
- **D-58.62** The patrols of Short supply are at the second and the third field. They walk round the ground between field and refinery, and Shinsei bring in as
  much substrate with them as without. _(My call.)_
- **D-58.63** Shinsei's camp in Short supply has a camp centre, four fuel plants, a barracks and the vehicle factory, but no gene clinic, because nothing in the mission is
  about one. The middle stays open, so that the harvesters that flee there have room and can be reached. _(My call.)_
- **D-58.64** Goal 3 of Short supply says "6 harvesters left" in words, because a number alone could also count the vehicle factory. With none left it says
  nothing more. _(My call.)_
- **D-58.65** The radio calls a raid smaller only after a larger one has set out. A player who takes a refinery before the first raid doesn't hear it then. _(My call.)_

## D-59 Shield carrier

For 0.7.0 (D-11.10). The requirements are REQ-UNT-017.

- **D-59.1** It is an unarmed vehicle with heavy armour. Its shield covers units round it, itself included, and no buildings, because gun
  turrets already have overcharging and walls. _(My call.)_
- **D-59.2** The shield has a strength of its own that is used up by what it stops, instead of making every hit weaker. The player can see it run
  out, and an opponent can break it. _(My call.)_
- **D-59.3** It stops weapons, bites included, but neither flares nor a capacitor bank that explodes. Shelter would be pointless otherwise. _(My call.)_
- **D-59.4** An overcharge brings every shield back at once and at full strength, and halves what it loses. When the overcharge ends, by itself or in
  a blackout, all shields go dark. That is the drawback that the design asks for ("strengthens it briefly, then it goes dark"). _(The numbers: my call.)_
- **D-59.5** Shields of several carriers don't make a hit weaker together. Each hit goes to the strongest of those that cover the unit. _(My call.)_
- **D-59.6** A hit that a shield stops still counts as an attack, for alerts, guards and animals. _(My call.)_
- **D-59.7** Of two shields that are as strong, that of the carrier made first takes the hit. _(My call.)_
- **D-59.8** A shield that is dark already when an overcharge ends starts its time anew with the others. So nobody gains from having one broken shortly before. _(My call.)_
- **D-59.9** When several hits in one tick are more than a shield has left, it stops those of the units made first. Somebody has to come first, and units keep
  that order all through a mission. _(My call.)_
- **D-59.10** The shield is a thin ring on the ground, closed at full strength. As it gets weaker it breaks into sixteen pieces that get shorter, all round, instead of
  emptying from one side like a clock, so that the player sees how far it reaches until it is dark. An eighth of each is left just before that. It lies under buildings too, which it doesn't cover. _(My call.)_
- **D-59.11** A hit that is stopped shows as a six-sided flash on the ground round the unit that was hit. It has corners because the marks of selected units are round. _(My call.)_
- **D-59.12** The carrier has four arms on its roof, which stand out while the shield is up and lie folded while it is dark. The artwork screen shows them spread and leaves the
  ring out, which would cross the units beside it. _(My call.)_
- **D-59.13** An overcharged carrier has the two arrowheads of the buildings beside the place of its health bar, where a unit that heals has its plus. _(My call.)_

## D-60 Mission 9

For 0.8.0 (D-11.11). The requirements are REQ-WAR-011 to 013, REQ-BLD-011, REQ-ECO-007 and REQ-RAD-005.

- **D-60.1** Both missions attack the same city, drawn once and set into two maps. So the player who hears of the other way knows the place, and the work on it counts twice. _(My call.)_
- **D-60.2** The city falls with one building, the head office, and not with the last one standing. A search for the last turret would be a dull end to a war. _(My call.)_
- **D-60.3** When it falls, Shinsei's units give up instead of fighting to the last, and houses can't be attacked at all. The player ends a company and not its people, and the ruins can be searched in peace, which gives
  the story its moment. _(My call.)_
- **D-60.4** The campaign outline wants a flare that turns off the turrets of both sides. An ordinary flare does that only to a side that is short of fuel (AC-ECO-004.4), so a player with enough plants would lose nothing. A great flare
  stops all fuel production instead. It comes every few minutes, so that a failed attack isn't the end of the mission. _(My call.)_
- **D-60.5** Shinsei's radar calls the guards of the whole city together. Without that, a player could take the city apart one group at a time with artillery, and there would be little reason to wait for the great flare. It also
  gives the outline's "blinds green's radar" a meaning that the player notices. _(My call.)_
- **D-60.6** A raid sets out with each great flare, because the player's camp is dark too and would otherwise be in no danger. _(My call.)_
- **D-60.7** In Through the gardens, taking a garden needs a camp centre there and not only a won fight. That is what makes the advance go "one camp at a time". _(My call.)_
- **D-60.8** Guards who are left fall back to the next garden and are mutated there by the rule that exists already (D-53.3, D-53.4). So the veterans are often ones that the player has met. _(My call.)_
- **D-60.9** On the real site the campaign goes on ending after mission 8 until both missions are in the game, for the reason in D-58.13. With one of them missing there would be no choice, and the other would be lost for that
  campaign. Since Through the gardens, the second of them, the real site offers mission 9 too. _(My call.)_
- **D-60.10** What is found in the ruins is the same in both missions, and is told on the radio and in the hub. No choice comes from it yet: the corporation buries it, and mission 12 is where it matters. _(The last sentence: my call.)_
- **D-60.11** After mission 9 the player is still a field manager. The promotion to regional director belongs to mission 10, which the campaign outline begins with it. _(My call.)_
- **D-60.12** The maps of both missions are taller than wide, where those of all earlier missions are wide or square. The player closes in on the city from the north in Shock treatment, which comes from the hot side, and from the south in
  Through the gardens, which comes from the dark side (Aux, 2026-12-30). The size, at most 88 × 128 tiles, and the two ways in on each side of the city are _(My call.)_
- **D-60.13** The save has a new version, 5, because it can hold mission 9, although its shape is that of 0.7.0. It no longer remembers what was turned down for mission 8 or 9, because that never comes back. A save of 0.7.0
  loses it when it is read. _(My call.)_
- **D-60.14** What giving up means in the small (AC-WAR-011.6). From then on nobody can hurt the units and buildings of that side, and nobody is hurt by them: a shell of either side that is still in the air, and a capacitor bank that
  explodes, do nothing between them. A flare doesn't hurt those units either, because they can't take shelter any more. A repair bot can still hijack their buildings. Wildlife leaves them alone as well. _(My call.)_
- **D-60.15** The side that gave up also stops training, repairing, hijacking and harvesting, but its living units still heal. Its units stay exactly where they stopped, even if two stand too close together, and make way only for
  units of others that pass. They no longer hold workers, so the player can take a group that stands among them, and no group goes back to that side. _(My call.)_
- **D-60.16** A patrol sets out for the shade 20 seconds before any flare, a great one too, although that is announced 60 seconds ahead. No patrol meets a great flare in 0.8.0, so AC-WAR-004.6 is only about the others. _(My call.)_
- **D-60.17** Who helps whom, in the small (AC-RAD-005.1). The distance is measured between the middles of two groups. A group helps the nearest one that has an enemy at its own place, and stays with it until none is left there. Nobody comes
  for a group that only helps, so a fight at one end of the city doesn't empty the other. Its own place comes first. A helper chases as far as the group that it helps, and whoever hits it there is that group's enemy, and not that of its own group, which would bring out its chimera and the groups near it.
  Others come to help a patrol, although a patrol helps nobody. _(My call.)_
- **D-60.18** Guards act on a change of the radar at once, but on no more than one a second, so that they don't swing to and fro when its fuel comes and goes. The scenario names the side whose radar calls guards, and no mission before mission 9
  does. _(My call.)_
- **D-60.19** How the city looks. Aux chose the head office with terraces from three sketches (2026-12-30): steps of beds round a glass roof with a leaf. The rest is _(My call.)_ Its houses are a row of houses, a block of flats, a
  glasshouse and a glass dome. They are large objects of the map, like a settlement, but on the minimap they have a colour of their own, which differs from rock and open ground in how light it is, because the streets are what a player
  looks for there. A ruin is an outline on the minimap, once its place is discovered. The damage of a head office out of sight is what the player last saw. On a phone on its side, a map taller than wide gets a higher minimap: at
  640 × 360 a tile had 1.4 pixels, and has about 1.7 now.
- **D-60.20** Guards go after artillery that hits their place from beyond their chase limit (Aux, 2026-12-30). Before, it could destroy the edge of a place undisturbed, and nobody came to help either, even with a working radar. They chase it as far beyond
  the limit as it can stand and still hit a building there, and only once it has hit something or come near. This counts for all guards in every mission, with a radar or without, and for patrols. Other units have to come as near as before, so artillery can lure guards past
  units that wait for them. _(The distance, and that it counts everywhere: my call.)_
- **D-60.21** The choice of mission 9 says how long and how hard each attack is, beside what to expect there. On the map of the belt both ways end at one mark on Shinsei's city, from the hot side and from the dark side. The informant's list
  (D-56.9) also has the raid before the first great flare and the one with each, that all flares are great ones, a radar that calls guards, and how many nippers come for all gardens together. That guards fall back isn't in it, nor
  when anything comes: that is for the mission to show. _(My call.)_
- **D-60.22** How a great flare looks. Its light reddens the ground alone, as that of any flare does (D-26.3), but in a deeper red and about twice as much, and takes 6 seconds to come and to go. The red is dark and not bright, so that health bars
  and marks stand out more on sand than they do without a flare. The shade of a shelter is weaker on it, but its outline and arrow are clearer. Nothing in it flickers or pulses, so it is the same for players who ask for less motion. The buildings that stop have the usual look and lightning sign: seen over a whole camp
  and over Shinsei's city, the signs stand far enough apart. _(My call.)_
- **D-60.23** From the end of a great flare to the announcement of the next one, a plain notification counts down to it, which makes no sound. A screen reader says once that the great flare is over and another one will come. Shelter is marked, and
  units in the open are counted, only once it is announced. Nothing counts down to the first one before its announcement, because in Shock treatment the second goal does. Once the goal that ends them is done, the countdown goes. _(My call.)_
- **D-60.24** Who falls back, and how (AC-WAR-013.6). Only what is alive does, so a tank stays and defends what is left of the garden. It happens as soon as the clinic is lost, with or without a camp of the player's there. A guard on its way stops only for somebody
  who fires at it from within the range of its own weapon, and never chases, so a player who keeps up the attack can still destroy it. It fights them until they are gone or out of its range, and goes past artillery that shells the new place from further away than its chase limit. Nobody falls back once the city has given up. _(My call.)_
- **D-60.25** The new posts are within reach of the clinic at the new place, because a guard gets its mutations only there (D-53.4), and as near to the middle of the place as there is room. In the city, whose clinic may be lost
  already, they are only near the middle. _(My call.)_
- **D-60.26** While a radar calls guards, nobody comes to help a garden whose clinic is lost, not even those who have just left it. Otherwise they would turn round at once, and all further gardens would come out one after another to fight at the first. Whoever is falling back helps nobody until they
  are at their new post. _(My call.)_
- **D-60.27** The packs for a garden go by how many gardens were taken before it, and not by which one it is, because they can be taken in any order (AC-WAR-013.4). They go for the camp centre there. If it is lost by then, they go for the player's building nearest
  to the garden, and after that for the player's units. _(My call.)_
- **D-60.28** Raids in Shock treatment end when the city's barracks is lost, as in Through the gardens (AC-WAR-013.8). They come out of that building, so nobody would believe one without it. The radio doesn't say so. _(My call.)_
- **D-60.29** The first great flare of Shock treatment begins 510 seconds after the camp centre stands instead of 420, and the next ones every 270 instead of 300. The script of the tests, which wastes no time, makes the force it needs in that time, and wins after about 11
  minutes with the first and 15 with the second. AC-WAR-012.7 asks for 12 to 15, and a player is slower than the script. _(My call.)_
- **D-60.30** Each way into the city has two main tanks instead of one. With 12 main tanks and the units of the start, the script wins during a great flare and loses all its tanks between two of them, before the head office has a scratch (AC-WAR-012.6). With 8 it loses
  during a flare too. With 16 or more it can win between two flares, at a high cost. _(My call.)_
- **D-60.31** The tamed beasts of a raid with a great flare leave 25 seconds after the others, because they are faster. So all of them reach the camp together, when its turrets go dark. _(My call.)_
- **D-60.32** The last words of both missions 9 may take 80 seconds instead of 30 (D-34.8). What is found in the ruins takes 46 seconds to read, and what is said when the city gives up 24 more, if a unit is at the ruins at once. A message that is being said at that moment, of up to 8 seconds, comes on top. The mission ends as soon as the last one has been read. _(My call.)_
- **D-60.33** There is no shelter inside the city, so AC-MAP-004.5 counts only up to the ways in. Whoever attacks during a great flare pays for it with health, which is what the mission is about. _(My call.)_
- **D-60.34** A raid sets out only if there is something in the player's camp for it. One that finds nothing when a great flare is announced isn't tried again until the next, so a player who is only just rebuilding is spared. The small raid before the first great flare doesn't come any more once that flare is announced. Dietz's warning about the raid with the first flare is said only when that raid does set out, so it has a time of its own in the dialogue. _(My call.)_
- **D-60.35** The city keeps six fuel plants in Through the gardens, and the gardens count for the fuel it needs. No number of plants would have a flare stop the turrets with just one plant lost both at the start and at the end, because the gardens
  need more than half of the fuel. So it takes four plants once all gardens are lost, which is what Penrose says then: a few more (AC-WAR-013.10). _(My call.)_
- **D-60.36** Through the gardens is harder than first written, because Aux found Short supply very easy (D-58.61). Its gardens have more tanks and gun turrets, and the raids grow with the first two gardens that are taken. The units that Shinsei have at the
  start and the first raid make 40 together, the most there may be (AC-WAR-011.12). If guards who were let go leave too little room for a raid, the largest smaller one that fits comes instead. The informant tells of the largest raid. A script that knows the mission wins in 16 to 23 minutes, without research, boosts or hub buildings. _(My call.)_
- **D-60.37** The gene clinic of each garden stands on the side that the player comes from. Behind the guards, it would only fall once all of them are dead, and nobody would ever fall back. With the script of the tests, 8 to 10 guards fall back if its army fires at
  the clinics first, and none if it fires at whoever is nearest. It shoots most of them on the way, and at most two were mutated afterwards, so a player who presses on rarely meets them again. _(My call.)_
- **D-60.38** The city of Through the gardens has three guard groups: one at each way in, and one round the head office. All buildings that raids and guards who fall back need are in the last one. The gardens are further than 30 tiles from each other and from the city, so the
  radar only calls guards from one part of the city to another. _(My call.)_
- **D-60.39** The two slabs of Through the gardens stand beside the ways that the player takes, but away from those on which guards fall back and raids pass. They would provoke a slab and be lost to it. _(My call.)_
