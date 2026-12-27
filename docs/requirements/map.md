# Map

> Status: **Draft**

## REQ-MAP-001 The test map

The mission takes place on one map made by hand. _(My call.)_

- **AC-MAP-001.1** The map is a grid of 64 × 64 tiles, stored as data and not
  written into the game logic.
- **AC-MAP-001.2** Blue starts in the west and red's camp stands in the east.
- **AC-MAP-001.3** Rocks block movement and construction. At least two separate
  routes connect west and east.
- **AC-MAP-001.4** There are three substrate fields: one near each start and one
  in the middle.
- **AC-MAP-001.5** There are three ice deposits, placed the same way.

## REQ-MAP-002 Camera

The player can move around the map and zoom.

- **AC-MAP-002.1** Dragging moves the map on touch. On desktop, holding the
  middle mouse button and dragging, the arrow keys and WASD all move it.
- **AC-MAP-002.2** Pinching or the mouse wheel zooms towards the point under the
  fingers or pointer.
- **AC-MAP-002.3** The camera can't leave the map.
- **AC-MAP-002.4** The mission starts centred on the player's units, as far as
  the map's edges allow (AC-MAP-002.3) _(My call.)_. Phones start at 40
  CSS pixels per tile (NF-1.4), and desktops at 44.
- **AC-MAP-002.5** A button returns the camera to the camp centre, or to the
  mobile camp if there is no camp centre. It isn't shown while the player has
  neither.

## REQ-MAP-003 Vision

The player sees only what their units and buildings can see. _(My call.)_

- **AC-MAP-003.1** The map starts covered. Terrain is revealed when it first
  comes within a unit's or building's vision, and stays revealed.
- **AC-MAP-003.2** Enemy units are visible only while they are within vision.
- **AC-MAP-003.3** An enemy building that has been seen stays on the map as it
  last looked, until the player sees that place again.
- **AC-MAP-003.4** Units don't fire at enemies the player can't see. They can be
  ordered to attack a remembered building, and then go and look for it
  (AC-CTL-002.7).

## REQ-MAP-004 Shelter

Places that protect units from flares (REQ-ECO-006). Based on D-7.8.

- **AC-MAP-004.1** Shelter is the shade of a rock overhang or a wreck. The star never moves, so the
  shade is always on the lower right (D-9.3).
- **AC-MAP-004.2** Units can enter shelter tiles. Nothing can be constructed on them. The rock or
  wreck itself blocks movement.
- **AC-MAP-004.3** A unit is in shelter when the tile it stands on is one. Units in it are drawn over
  the shade and stay easy to see and select.
- **AC-MAP-004.4** While a flare is announced or under way, shelter the player has discovered is marked
  on the map, not by colour alone.
- **AC-MAP-004.5** In the story missions in which flares hurt units, from every place on the way to a goal there is a shelter at
  most 20 tiles of walking away, with room for all the units the mission starts with. A squad of
  infantry that sets out at the announcement gets there in time.

## REQ-MAP-005 Jungle

New in 0.6.0. Shinsei's land in the east of the belt, near the dark side.

- **AC-MAP-005.1** A map can be a jungle. Its ground is that of the dark side (AC-ENC-003.2), with small glowing plants that
  change nothing in the game.
- **AC-MAP-005.2** Thicket is glowing plants that stand too close to pass. It blocks movement and construction, and not
  sight or shots, exactly as rock does. Both can be on one map.
- **AC-MAP-005.3** The glow never hides or imitates a unit, a mark, a shot or a warning, and is dimmer than all of them. It pulses
  slowly, and stands still for a device that asks for less motion.
- **AC-MAP-005.4** Thicket shows on the minimap, and looks different from rock there without colour.
- **AC-MAP-005.5** The performance targets of REQ-APP-004 hold on a jungle map.
