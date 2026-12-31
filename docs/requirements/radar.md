# Radar

> Status: **Draft**

New in 0.5.0 (D-11.7), based on D-50. The minimap looks and works as in the [prototype](../../prototypes/minimap/), in the layout "Opens when needed". What is written here counts where the two differ.

## REQ-RAD-001 The building

- **AC-RAD-001.1** The player can construct a radar in missions 4 and 5 and in the practice battle, once they have a barracks. Its cost and other numbers are in [values.md](values.md). _(The practice battle: my call.)_
- **AC-RAD-001.2** A radar works when it is finished, its side has all the fuel it needs, and there is no flare. One working radar is enough, and more add nothing.
- **AC-RAD-001.3** Its dish turns while it works, and stands still when it doesn't (AC-APP-005.11 and 005.12). A lack of fuel shows on it as on other buildings (AC-ECO-004.5 and 004.7).
- **AC-RAD-001.4** El Mandato have no radar in this version. _(My call.)_

## REQ-RAD-002 What the minimap shows

- **AC-RAD-002.1** It shows the whole map, in its own proportions: ground, rock, the houses of a city, substrate that is left, ice, fuel that is left in a deposit, the player's units and buildings, enemies, the outline of a ruin, wildlife, the places of the goals to do, and a frame round what is on the screen.
- **AC-RAD-002.2** It shows only what the player knows (REQ-MAP-003): discovered ground, enemy units and animals that they see now, except calm slabs, which pass for boulders (AC-WLD-003.2), and enemy buildings as they were last seen. The radar gives no vision of its own beyond that of a building.
- **AC-RAD-002.3** Nothing depends on colour alone: the player's units are round, enemy units triangles, buildings square, those of enemies with a dark middle, animals small crosses, goals diamonds, and workers who are with Shinsei round with a dark middle. Each is at least 4 CSS pixels wide, also where a tile is smaller.
- **AC-RAD-002.4** An "under attack" alert rings on the minimap at its place for 6 seconds, also when that is off the screen.
- **AC-RAD-002.5** While no radar works, the minimap shows noise and says why: a flare, or a lack of fuel. The noise stands still for a device that asks for less motion.
- **AC-RAD-002.6** Drawing it keeps to the performance targets of REQ-APP-004.

## REQ-RAD-003 Using the minimap

- **AC-RAD-003.1** With a finished radar, the global actions (D-35.4) have "Map", which opens the minimap, and "Close map" in its place while it is open. When the last radar is lost, the minimap closes and the action goes.
- **AC-RAD-003.2** On a phone it is closed until the player opens it. Held upright, it takes the full width at the bottom of the screen, or less for a map that is taller than wide, so that the battle stays in sight above it. On its side, it is at the bottom in the middle, as high as the space between the bar and the bottom allows with room left to see the battle. A map that is taller than wide leaves less room there, so that it can still be read (D-60.19). The other global actions are hidden while it is open, except "Continue" while the mission is paused, and "Close map" and the unit actions are above it or beside it. It makes way for the construction menu and the production panel, and "Map" closes those. The dialog of a paused game makes way for it. _(The last two sentences: my call.)_
- **AC-RAD-003.3** On a desktop it is in the lower right corner, with the unit actions to its left. It opens by itself when the first radar is finished, stays closed once the player has closed it, and all global actions stay.
- **AC-RAD-003.4** Pressing a place on the minimap moves the view there at once, and dragging moves it along. It gives no orders. It stays open until the player closes it, or opens a menu on a phone.
- **AC-RAD-003.5** It works by touch, mouse and keyboard: with the focus on it, the arrow keys move the view. The M key opens and closes it. _(The M key: my call.)_
- **AC-RAD-003.6** The map beside the minimap can be used as always, also while the mission is paused.

## REQ-RAD-004 Earlier flare warnings

- **AC-RAD-004.1** With a working radar, the player is warned 40 seconds before a flare instead of 20 (AC-ECO-005.2).
- **AC-RAD-004.2** The radar changes only when the player is told, not when the flare comes. So a flare that a mission sets off when something happens, as in the tutorial, keeps its own warning.
- **AC-RAD-004.3** A warning that has begun goes on when the radar stops working. A radar that starts working less than 40 seconds before a flare warns of it at once.
- **AC-RAD-004.4** The warning, its sound and the marks of shelter (AC-MAP-004.4) all begin at the same time.

## REQ-RAD-005 An opponent's radar

New in 0.8.0, only in Shinsei's city (AC-WAR-011.5), based on D-60.5.

- **AC-RAD-005.1** While an opponent's radar works (AC-RAD-001.2), its groups of guards help each other: when one of them is attacked or has seen an enemy, the others within the distance in values.md of it come too, and go back
  to their posts afterwards.
- **AC-RAD-005.2** Without a working radar, each group only defends its own place, as in every other mission.
- **AC-RAD-005.3** The chimera and patrols stay where they are. Nobody comes to help a garden whose gene clinic is lost, and guards who fall back help nobody on their way (AC-WAR-013.6, D-60.26).
- **AC-RAD-005.4** The radio tells the player what the radar does when it is first seen, and its dish shows whether it works (AC-RAD-001.3).
- **AC-RAD-005.5** Hijacked, it gives the player what their own radar gives.
