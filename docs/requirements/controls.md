# Controls

> Status: **Draft**

Every action works with a mouse alone and with touch alone (NF-1.2). The touch
controls follow NF-1.3.

## REQ-CTL-001 Selecting

- **AC-CTL-001.1** Tapping or left-clicking one of the player's units or
  buildings selects it and deselects everything else.
- **AC-CTL-001.2** Dragging with the left mouse button draws a box that selects
  the player's units inside it.
- **AC-CTL-001.3** On touch, a box is drawn by dragging after a long press, or
  after pressing a box selection button.
- **AC-CTL-001.4** A box selects units only, never buildings.
- **AC-CTL-001.5** Double-tapping or double-clicking a unit selects all units of
  its type on the screen.
- **AC-CTL-001.6** A button, the Escape key and a left click on an empty place
  clear the selection, of units and of a building alike. By touch, a tap on an
  empty place clears it only when no units are selected, because it is an order
  to units.
- **AC-CTL-001.7** Selected units and buildings are clearly marked and show
  their health.
- **AC-CTL-001.8** A tap near a unit selects it if nothing else is closer,
  within 22 CSS pixels.

## REQ-CTL-002 Giving orders

With units selected, one tap or right click gives the order that fits the
target.

| Target                                         | Order                                     |
| ---------------------------------------------- | ----------------------------------------- |
| Free ground                                    | Move there                                |
| Visible enemy unit or building                 | Attack it                                 |
| Enemy building remembered under the fog        | Attack it (AC-CTL-002.7)                  |
| Substrate field                                | Harvesters gather there, other units move |
| The player's own refinery                      | Harvesters return to it, other units move |
| The player's own damaged vehicle or building   | Repair bots repair it, other units move   |
| Enemy building, with only repair bots selected | Hijack it (REQ-UNT-010)                   |

- **AC-CTL-002.1** The orders in the table work by tapping on touch and by right
  click on desktop.
- **AC-CTL-002.2** On touch, tapping one of the player's own units selects it
  instead of giving an order. The exception is a damaged vehicle or building when only repair bots are
  selected.
- **AC-CTL-002.3** The target is marked briefly, with different marks for moving,
  attacking and hijacking. An order that is refused has no mark (AC-ENC-004.4).
- **AC-CTL-002.4** The game reacts visibly to an order within 100 milliseconds.
- **AC-CTL-002.5** A stop button makes the selected units drop their order.
- **AC-CTL-002.6** A new order replaces the old one.
- **AC-CTL-002.7** Units ordered to attack a building that is only remembered
  (AC-MAP-003.3) go there and attack it once they see it. If it turns out to be
  gone, the order becomes a move to where it stood.

## REQ-CTL-003 Telling gestures apart

The player never gives an order by accident while moving the map.

- **AC-CTL-003.1** A touch that moves more than 10 CSS pixels before a long
  press is recognised moves the map and never selects or orders.
- **AC-CTL-003.2** Putting down a second finger cancels a box that is being
  drawn.
- **AC-CTL-003.3** Touching a button never affects the map underneath.
