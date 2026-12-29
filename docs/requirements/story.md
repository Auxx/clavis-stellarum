# Story

> Status: **Draft**

How the story is told, based on D-2.7, D-2.8 and D-32. The words are in the
[dialogue](../product/dialogue/hartmann-valois-tutorial.md). Where goals and radio messages are on
the screen belongs to the redesign of the mission HUD.

## REQ-STO-001 Campaign

- **AC-STO-001.1** A new campaign opens with the briefing of mission 1. The hub isn't open yet.
- **AC-STO-001.2** After each won mission come its statement (REQ-STO-004) and then the hub, where the
  next mission starts.
- **AC-STO-001.3** After a lost mission, the player can play it again or go back to the hub. Before
  mission 2, they go back to the briefing instead. Nothing else is lost.
- **AC-STO-001.4** Leaving a mission from the pause menu leads to the same place, after asking for
  confirmation.
- **AC-STO-001.5** After the last mission there is, the hub stays open. It says that the story goes on in a later
  version, in the place where the next mission would be.

## REQ-STO-002 Radio messages

Radio messages are notifications, shown in the notification area of the mission HUD together with alerts, warnings and hints. The order, place and look of notifications belong to the HUD (D-35.8).

- **AC-STO-002.1** A radio message shows the speaker's portrait, name and at most 90 characters of text. It can have more text, which opens in a dialog when the player asks for it.
- **AC-STO-002.2** Its arrival never stops the mission, moves the map, changes the selection or takes a tap meant for the map.
- **AC-STO-002.3** Messages that belong together are sent one after another. Each is sent once there was time to read the one before, so that a story is read in the right order although the newest is on top.
- **AC-STO-002.4** The time to read a message is 3 seconds plus 0.06 seconds for each character, in real time at any game speed. It doesn't run while the mission is paused, or while the notification area is collapsed because a construction menu is open. A message is shown for at least that long, unless the player dismisses it. _(My call.)_
- **AC-STO-002.5** Each message is sent at most once per mission. One that no longer applies when its turn comes, such as an announcement of a flare that is over, is dropped. _(My call.)_
- **AC-STO-002.6** While the mission is paused, the "Game paused" dialog has a "Messages" button with their number. It opens all radio messages so far, the oldest first and scrolled to the newest, each with its portrait, name, text and the time in the mission. "Back" returns to the dialog.
- **AC-STO-002.7** Missing a message never keeps a player from winning, because the goals and the
  marks on the map say what to do.
- **AC-STO-002.8** People on the radio go on talking whatever happens to the units. Dietz isn't tied to a particular squad, so losing one doesn't silence him. _(My call.)_
- **AC-STO-002.9** The portrait of somebody from El Mandato has a red background, that of somebody from Shinsei Biotech a green one from 0.6.0 on, and all others a grey one. The name is always there too, so the colour is never the only sign.

## REQ-STO-003 Goals

- **AC-STO-003.1** The current goals are always visible during a story mission, at most 3 at once and
  each with at most 40 characters.
- **AC-STO-003.2** A goal can show a count, such as 1/2, a share in percent, how many harvesters are left, or a countdown.
- **AC-STO-003.3** A goal with a place has a yellow mark on the map. Choosing the goal moves the camera there.
  A goal that can be done at one of several places has a mark at each, and the camera moves to the first.
- **AC-STO-003.4** A new goal slides in. A goal that is done turns green with a tick, stays for about 4 seconds and then goes.
- **AC-STO-003.5** While the mission is paused, the "Game paused" dialog lists all goals so far and which are done.
- **AC-STO-003.6** The text at the start of a mission (AC-MIS-001.4) shows the mission's name and its
  first goal.
- **AC-STO-003.7** The goals are at the top left, as text with a dark outline and no background. They move aside for an open menu, so that nothing covers them. On a phone held upright they are rows under the resource bar, and menus and notifications start below them.
- **AC-STO-003.8** While the place of a current goal isn't on the screen, a yellow arrow at the edge
  of the screen points to it, and moves along the edges as the view moves. It keeps clear of the resource
  bar and of the actions at the bottom. Of several places it points to the nearest, and to none while one
  of them is on the screen. A goal that is a search has no place, so it has neither a mark
  nor an arrow.
- **AC-STO-003.9** While the mission waits for the last radio messages after its last goal, the spinner
  of a busy building turns over the place of that goal, above all units.

## REQ-STO-004 Statement of account

A story mission ends with a statement in place of the plain result of AC-MIS-003.3.

- **AC-STO-004.1** It lists the old balance, the charges, the pay and the new balance, which add up. The
  charges and the pay of each mission are in values.md.
- **AC-STO-004.2** The charge for air depends on the time the mission took, the charge for shade on
  the number of flares, and the charge for lost units on the units that were lost.
- **AC-STO-004.3** The new balance is always higher than the old one.
- **AC-STO-004.4** It also shows the time taken and the units lost and destroyed.
- **AC-STO-004.5** The debt is only story. It can't be spent, changes nothing in missions or in the
  hub, and is no currency (D-5.3). The statement doesn't give the player the feeling of having
  played badly: it has no rating and no target.
- **AC-STO-004.6** A lost mission has no statement. It shows the last radio message and the choices of
  AC-STO-001.3.

## REQ-STO-005 Conversations

Briefings and conversations in the hub work in the same way.

- **AC-STO-005.1** A conversation shows one line at a time, with the speaker's portrait, name and role.
  The player goes on with a tap, a click, Enter or the space bar.
- **AC-STO-005.2** The player can leave it at any time and hear it again from the start as often as
  they like.
- **AC-STO-005.3** There are no answers to choose from, because each campaign tells one fixed story
  (D-4.4). _(My call.)_
- **AC-STO-005.4** Portraits are drawn by code in the style of the
  [prototype](../../prototypes/tutorial/), with no image files (D-9.2). The protagonist is shown
  with a closed helmet.
- **AC-STO-005.5** There is no voice acting. _(My call.)_
