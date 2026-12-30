# Glossary

> Status: **Draft**

This glossary defines the terms used in the product's documentation, code and
UI. Where a word has more than one common meaning, the glossary picks one and
lists the words to avoid.

Terms are grouped by area. Within each group they are listed in a logical order
rather than alphabetically.

## Setting and story

| Term                | Meaning                                                                                                                        | Avoid                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| Outpost             | Humanity's first settlement outside the Solar System, where the whole game takes place                                         |                         |
| Proxima b           | The planet the game takes place on                                                                                             | Proxima B               |
| Belt                | The habitable band of permanent twilight between the hot and dark sides, where all missions take place                         | Terminator              |
| Hot side, dark side | The sides of the planet that always face the star and always face away from it                                                 | Day side, night side    |
| Faction             | One of the three playable powers. Documents may call them **red**, **green** and **blue**, but the UI uses their names         | Race, side, team        |
| El Mandato          | The red faction, a totalitarian government from the Americas. The name already contains "the", so never write "the El Mandato" | The Mandate             |
| Shinsei Biotech     | The green faction, an East Asian biotech corporation. **Shinsei** for short                                                    |                         |
| Hartmann-Valois     | The blue faction, a European energy corporation                                                                                |                         |
| Protagonist         | The person the player plays as in a campaign, one per faction                                                                  | Hero, commander         |
| Campaign            | One faction's story, played as a series of missions                                                                            |                         |
| Mission             | One real-time strategy battle                                                                                                  | Level                   |
| Harder version      | A mission that the player turned down, when it comes back later                                                                | Hard mode               |
| Practice battle     | The separate battle against a small El Mandato camp, outside the story. Its button leads to all play tests                     | Test mission, skirmish  |
| Goal                | One thing the player has to do in a mission                                                                                    | Objective, quest        |
| Play test           | A mission or development scenario that is started on its own from the list behind `?test`                                      | Demo                    |
| Radio message       | A short message from a person during a mission, which never stops the game                                                     |                         |
| Briefing            | The conversation before a mission that says what it is about                                                                   |                         |
| Statement           | The bill at the end of a story mission, which shows how the debt has grown                                                     | Score                   |
| Ending              | How a campaign closes: the protagonist **obeys** the system or **turns on it**                                                 | Good ending, bad ending |
| Side                | Everyone who has units: each faction, and the wildlife. Not another word for a faction                                         |                         |
| Wildlife            | The planet's native animals, which belong to one connected ecosystem                                                           | Aliens, monsters        |
| Nipper              | The small, fast animal that attacks in packs                                                                                   |                         |
| Slab                | The big, slow animal that looks like a boulder and leaves units alone until provoked                                           |                         |
| Pack                | A group of nippers that attacks together                                                                                       | Swarm, horde            |
| Nest                | A place packs come from                                                                                                        | Hive, burrow            |
| Tamed beast         | A native animal that Shinsei steers with an implant. It belongs to Shinsei, not to the wildlife                                | Zergling, pet           |
| Flare               | A burst from the star that cuts fuel production for a while, and hurts exposed units near the hot side                         |                         |
| Shelter             | The shade of a rock overhang or a wreck, which protects units from a flare                                                     | Cover                   |
| Great flare         | A far stronger flare that stops all fuel production, for everybody. Only in Shock treatment                                    | Superflare              |
| Raid                | A group of an opponent's units sent to attack the player. A large one can come in several **waves**                            | Attack wave             |

## City hub

| Term              | Meaning                                                                                                          | Avoid              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| Central city      | A faction's main settlement, and the target its opponents try to destroy                                         | Capital, main base |
| Dispatch tower    | The tower in the player's central city that Brandt works in. Run on the bank is lost with it                     |                    |
| Head office       | The building that an opponent's city stands or falls with. The player's city has the **Dispatch tower** instead  | Headquarters       |
| Give up           | What a city does when its head office is destroyed. Its units stop fighting                                      | Surrender          |
| Hub               | The screen that shows the player's central city between missions                                                 | Lobby, menu        |
| Visit             | One stay in the hub between two missions                                                                         | Turn               |
| Hub building      | A building placed in the central city, as opposed to a mission building                                          |                    |
| Faction landmark  | The hub building that differs by faction: **loyalty office** (red), **gene lab** (green), **debt office** (blue) |                    |
| Research          | A permanent improvement chosen in the hub                                                                        | Tech, perk         |
| Mini game         | A short puzzle played in the hub before a mission                                                                |                    |
| Boost             | The small advantage a won mini game gives for the next mission                                                   | Buff, reward       |
| Upgrade           | The second stage of a hub building, chosen in build mode. Not a **research** or a **mutation**                   | Level              |
| Advanced research | Research that needs an upgraded building                                                                         |                    |
| Informant         | The upgrade of the bar, who tells what an opponent has in a mission                                              | Spy                |
| Damaged           | Said of a hub building that gives nothing until it is rebuilt, after an attack on the city                       | Destroyed          |
| Rebuild           | To bring back a **damaged** hub building, which uses the one build of a visit                                    | Repair             |
| Supply hack       | The mini game that boosts resource gathering                                                                     |                    |
| Implant tuning    | The mini game that boosts units                                                                                  |                    |
| Grid rerouting    | The mini game that boosts buildings                                                                              |                    |

## Resources

| Term      | Meaning                                                                                                  | Avoid                |
| --------- | -------------------------------------------------------------------------------------------------------- | -------------------- |
| Fuel      | A constant production level that powers buildings. It is not harvested or saved up                       | Power, energy        |
| Water     | The resource that pays for hiring units and vehicle crews, drawn from fixed points that never run dry    |                      |
| Substrate | The building material harvested from open fields that never regrow. Also the layer living things grow on | Ore, spice, minerals |

## Camps and buildings

| Term             | Meaning                                                                                                                                     | Avoid             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Red's outpost    | A small group of El Mandato's buildings and guards away from its city. In code an `outpost`; not the Outpost of the whole game              |                   |
| Mobile camp      | The vehicle that deploys into a camp centre                                                                                                 | MCV               |
| Camp centre      | The building a mobile camp becomes, which can't move again                                                                                  | Construction yard |
| Area             | The ground round a camp centre where it can construct                                                                                       | Build radius      |
| Camp             | A camp centre and the mission buildings near it                                                                                             | Base, colony      |
| Mission building | A building constructed in a camp during a mission, as opposed to a hub building                                                             |                   |
| Fuel plant       | The mission building that raises fuel production                                                                                            | Power plant       |
| Fuelled          | Said of a building that slows down or goes dark when fuel production falls short                                                            | Powered           |
| Radar            | The mission building that gives the minimap and earlier warnings of flares, new in 0.5.0                                                    |                   |
| Minimap          | The small picture of the whole map that a radar gives, to see and move around by                                                            | Overview map      |
| Slowed, stopped  | What a lack of fuel does to a building. Never "without power" in the interface                                                              | Unpowered         |
| Fuel rig         | The mission building that drains the fuel deposit in The big strike. Not the **survey rig** of mission 2                                    | Drill             |
| Settlement       | A place in the jungle where workers live who fled to Shinsei. Not a **camp**                                                                | Village           |
| Gene clinic      | Green's unique mission building. Not the **clinic** or the **gene lab** in the hub                                                          |                   |
| Garden           | One of the three clearings of Shinsei's on the way to their city in Through the gardens. It is **taken** with a camp centre of the player's |                   |
| Capacitor bank   | Blue's unique mission building, which stores spare fuel for **overcharging**. **Bank** for short, where that is clear                       | Battery           |

## Units

| Term              | Meaning                                                                                                          | Avoid                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------- |
| Shared unit       | A unit every faction has                                                                                         |                       |
| Unique unit       | A unit only one faction has                                                                                      |                       |
| Showpiece         | A faction's strongest unique unit, limited to one at a time per player                                           | Hero unit, super unit |
| Living unit       | A unit of Shinsei's that heals and can mutate: infantry, tamed beasts and chimeras                               | Organic, bio unit     |
| Light, heavy      | The two kinds of armour                                                                                          | Medium armour         |
| Deploy            | To turn permanently into something that can't move, as mechs and mobile camps do                                 | Unpack, siege mode    |
| Deployed mech     | A mech that has turned into a turret. It is still a unit, and not a **gun turret**                               | Siege mech            |
| Repair bot        | The unit that repairs buildings and vehicles, and can hijack an enemy building                                   | Engineer              |
| Survey rig        | The drill on the fuel deposit that the player protects in mission 2. It can't be constructed. Not a **fuel rig** |                       |
| Shield carrier    | Blue's mid-game unique unit, an unarmed vehicle whose **shield** covers units round it                           | Shield generator      |
| Shield            | What a shield carrier puts over units. It takes hits until it **goes dark**                                      | Force field, bubble   |
| Workers           | People who left Hartmann-Valois for Shinsei, in groups of four, whom the player brings back in Asset recovery    | Civilians, assets     |
| Hijack            | To take over an enemy building with a repair bot, which is used up                                               | Hack, capture         |
| Hack              | Used only for the supply hack mini game. No unit hacks on the battlefield                                        |                       |
| Artillery         | The light vehicle with a very long range, which needs somebody else to see its target                            | Howitzer              |
| Shell             | What artillery fires. It lands a moment later at a place, and hits all enemies round it                          | Bomb                  |
| Fanatic           | Red's early unique unit                                                                                          | Enforcer              |
| Arc bot           | Blue's early unique unit                                                                                         | Arc trooper           |
| Augmented trooper | Green's early unique unit, a squad of settlers with implants                                                     | Mutant                |
| Chimera           | Green's showpiece, a war animal grown in a laboratory                                                            | Boss                  |
| Guard             | An opponent's unit that defends a place and returns to it                                                        | Defender              |
| Fall back         | What living guards do when the gene clinic of their garden is lost: they join those of the next one              | Retreat               |
| Load              | The substrate that a harvester carries                                                                           | Cargo                 |

## Faction rules

| Term       | Meaning                                                                                      | Avoid          |
| ---------- | -------------------------------------------------------------------------------------------- | -------------- |
| Vision     | The part of the map a player can see, which red extends with its towers                      |                |
| Mutation   | An improvement a green unit earns by surviving. Research decides which ones are available    | Upgrade, level |
| Overcharge | A short boost blue gets by pushing spare fuel into its buildings and shields                 |                |
| Blackout   | The loss of all fuel to blue's buildings for a while, when a flare starts while overcharging |                |

## Map and terrain

| Term            | Meaning                                                                                                            | Avoid                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| Tile            | One square of the grid that a map is made of. Distances are measured in tiles                                      | Cell                     |
| Open ground     | Tiles that units can cross and most buildings can stand on. It looks like sand or moss                             | Floor                    |
| Sand            | How open ground looks on most maps                                                                                 | Desert                   |
| Moss            | How open ground looks near the dark side. It plays the same as sand                                                | Grass                    |
| Rock            | Tiles that nothing can cross or be built on. They don't block sight or shots                                       | Mountain, cliff          |
| Rock wall       | A long edge of rock that a way runs along. Not a **wall**, which is a building                                     |                          |
| Jungle          | The land of Shinsei near the dark side, with glowing plants on moss                                                | Forest                   |
| Thicket         | Plants that nothing can cross or be built on. It plays the same as rock                                            | Trees, bush              |
| Ice deposit     | A patch of ice, the only place for a water pump                                                                    | Ice field, water deposit |
| Substrate field | A patch of substrate that harvesters gather from, until it is used up                                              | Ore field                |
| Fuel deposit    | The patch of burnt ground with fuel on it in The big strike, the only place for a **fuel rig**                     | Oil field                |
| Rock overhang   | A rock that sticks out and gives shelter                                                                           | Cave                     |
| Houses          | The rows of houses, blocks of flats and glasshouses of a city, which nothing can cross, attack or be built on      |                          |
| Ruin            | What a destroyed head office leaves. Units can walk through it, but nothing can be built there                     |                          |
| Wreck           | The remains of a ship, which give shelter                                                                          |                          |
| Fog             | What hides ground the player hasn't seen, and dims ground they don't see now                                       | Fog of war, shroud       |
| Rally point     | Where the new units of a building go                                                                               | Gathering point          |
| Patrol          | Opponents that walk a fixed way and defend it, as **guards** defend a place. Not an order that the player can give |                          |

## Screens and interface

| Term              | Meaning                                                                                                      | Avoid                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------- |
| Screen            | One full view of the game, such as the hub. Not a page, which sounds like something to navigate to           | Page                    |
| Start screen      | The first screen, with "Continue" and "New campaign"                                                         | Main menu, title screen |
| Mission screen    | The screen a mission is played on: the map with the HUD over it                                              | Game screen             |
| Result screen     | What ends a practice battle or a lost mission. A story mission that is won ends with a **statement**         | Game over screen        |
| Play test list    | The list of missions and play tests behind "Practice battle"                                                 |                         |
| Artwork screen    | The screen that shows all units, buildings and animals side by side, to judge how they look                  | Artwork page, gallery   |
| HUD               | Everything that lies over the map during a mission                                                           | Overlay                 |
| Resource bar      | The bar at the top with substrate, water and fuel                                                            | Top bar                 |
| Construction menu | The menu of a camp centre, with what it can construct                                                        | Build menu              |
| Build mode        | Choosing a hub building between two missions. Not the construction menu                                      |                         |
| Production panel  | The menu of a barracks or vehicle factory, with the **training queue** below it                              | Build queue             |
| Notification      | Anything the player is told in the list at the top right. **Alerts** are red and **warnings** yellow         | Toast, pop-up           |
| Global actions    | The buttons at the bottom left, such as "Pause", which don't depend on what is selected                      |                         |
| Unit actions      | The buttons at the bottom right for what is selected, such as "Deploy"                                       | Command bar             |
| Pause menu        | The dialog "Game paused"                                                                                     |                         |
| Settings          | The dialog with the volumes, the screen and the version, from the start screen, the hub and the pause menu   | Options, preferences    |
| Marker            | A label in the view of the hub that opens a dialog. On a map, a **mark** shows a goal's place                | Hotspot, pin            |
| Sign, indicator   | A small picture over a unit or building that says what it is doing, such as the spinner. Both words are fine | Badge                   |

## Ways to run the game

| Term                 | Meaning                                                                                             | Avoid                 |
| -------------------- | --------------------------------------------------------------------------------------------------- | --------------------- |
| Test mode            | The game opened with `?test`, which adds "Practice battle" and "Artwork" to the start screen        |                       |
| Debug mode           | The game opened with `?debug`, which shows the **debug overlay**. Both modes can be used together   | Cheat mode            |
| Debug overlay        | The tools for play testing on the mission screen, such as adding resources and hiding the fog       | Debug panel           |
| Development scenario | A small battle made to try or test one thing. It is in the play test list, but not on the real site | Test map              |
| Real site            | The game as players get it, built from `master`                                                     | Production, live site |
| Preview              | The site that is built for a pull request, to try it before it is merged                            | Staging               |
