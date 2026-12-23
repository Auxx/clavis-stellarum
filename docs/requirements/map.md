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
  the map's edges allow (AC-MAP-002.3) _(My call.)_. Phones start zoomed in
  closer than desktops (NF-1.4).
- **AC-MAP-002.5** A button returns the camera to the camp centre, or to the
  mobile camp if there is no camp centre.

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
