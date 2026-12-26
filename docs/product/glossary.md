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
| Flare               | A burst from the star that cuts fuel production for a while, and hurts exposed units near the hot side                         |                         |
| Shelter             | The shade of a rock overhang or a wreck, which protects units from a flare                                                     | Cover                   |

## City hub

| Term             | Meaning                                                                                                          | Avoid              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| Central city     | A faction's main settlement, and the target its opponents try to destroy                                         | Capital, main base |
| Hub              | The screen that shows the player's central city between missions                                                 | Lobby, menu        |
| Visit            | One stay in the hub between two missions                                                                         | Turn               |
| Hub building     | A building placed in the central city, as opposed to a mission building                                          |                    |
| Faction landmark | The hub building that differs by faction: **loyalty office** (red), **gene lab** (green), **debt office** (blue) |                    |
| Research         | A permanent improvement chosen in the hub                                                                        | Tech, perk         |
| Mini game        | A short puzzle played in the hub before a mission                                                                |                    |
| Boost            | The small advantage a won mini game gives for the next mission                                                   | Buff, reward       |
| Supply hack      | The mini game that boosts resource gathering                                                                     |                    |
| Implant tuning   | The mini game that boosts units                                                                                  |                    |
| Grid rerouting   | The mini game that boosts buildings                                                                              |                    |

## Resources

| Term      | Meaning                                                                                                  | Avoid                |
| --------- | -------------------------------------------------------------------------------------------------------- | -------------------- |
| Fuel      | A constant production level that powers buildings. It is not harvested or saved up                       | Power, energy        |
| Water     | The resource that pays for hiring units and vehicle crews, drawn from fixed points that never run dry    |                      |
| Substrate | The building material harvested from open fields that never regrow. Also the layer living things grow on | Ore, spice, minerals |

## Camps and buildings

| Term             | Meaning                                                                                                                        | Avoid             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| Red's outpost    | A small group of El Mandato's buildings and guards away from its city. In code an `outpost`; not the Outpost of the whole game |                   |
| Mobile camp      | The vehicle that deploys into a camp centre                                                                                    | MCV               |
| Camp centre      | The building a mobile camp becomes, which can't move again                                                                     | Construction yard |
| Camp             | A camp centre and the mission buildings near it                                                                                | Base, colony      |
| Mission building | A building constructed in a camp during a mission, as opposed to a hub building                                                |                   |
| Fuel plant       | The mission building that raises fuel production                                                                               | Power plant       |
| Fuelled          | Said of a building that slows down or goes dark when fuel production falls short                                               | Powered           |
| Gene clinic      | Green's unique mission building. Not the **clinic** or the **gene lab** in the hub                                             |                   |

## Units

| Term         | Meaning                                                                                      | Avoid                 |
| ------------ | -------------------------------------------------------------------------------------------- | --------------------- |
| Shared unit  | A unit every faction has                                                                     |                       |
| Unique unit  | A unit only one faction has                                                                  |                       |
| Showpiece    | A faction's strongest unique unit, limited to one at a time per player                       | Hero unit, super unit |
| Light, heavy | The two kinds of armour                                                                      | Medium armour         |
| Deploy       | To turn permanently into something that can't move, as mechs and mobile camps do             | Unpack, siege mode    |
| Repair bot   | The unit that repairs buildings and vehicles, and can hijack an enemy building               | Engineer              |
| Survey rig   | The drill on the fuel deposit that the player protects in mission 2. It can't be constructed |                       |
| Hijack       | To take over an enemy building with a repair bot, which is used up                           | Hack, capture         |
| Hack         | Used only for the supply hack mini game. No unit hacks on the battlefield                    |                       |
| Fanatic      | Red's early unique unit                                                                      | Enforcer              |
| Arc bot      | Blue's early unique unit                                                                     | Arc trooper           |

## Faction rules

| Term       | Meaning                                                                                       | Avoid          |
| ---------- | --------------------------------------------------------------------------------------------- | -------------- |
| Vision     | The part of the map a player can see, which red extends with its towers                       |                |
| Mutation   | An improvement a green unit earns by surviving. Research decides which ones are available     | Upgrade, level |
| Overcharge | A short boost blue gets by pushing spare fuel into its buildings and shields                  |                |
| Blackout   | The loss of fuel to blue's buildings when a flare hits at the wrong moment while overcharging |                |
