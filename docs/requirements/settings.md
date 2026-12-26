# Settings

> Status: **Draft**

New in 0.5.0 (D-11.7), based on D-49. Exporting and importing a save becomes a section of its own here, and
isn't written yet.

## REQ-SET-001 The settings screen

- **AC-SET-001.1** "Settings" is in the pause menu, on the start screen and in the hub. Closing it returns to where it
  was opened.
- **AC-SET-001.2** A mission stays paused while the settings are open.
- **AC-SET-001.3** Every change counts at once, without a button to confirm it.
- **AC-SET-001.4** It is usable from 360 × 640 CSS pixels upwards, by touch, mouse and keyboard, and a screen reader
  says what each control is and its value.

## REQ-SET-002 Sound

- **AC-SET-002.1** Three sliders set the volume of game sounds, such as battle, of interface sounds, and of
  notifications.
- **AC-SET-002.2** Letting go of a slider plays a sample of its sounds at the new volume.
- **AC-SET-002.3** "Mute all" silences everything and leaves the sliders as they are, so that unmuting brings back the
  same volumes.
- **AC-SET-002.4** The volumes and "Mute all" are remembered in the browser, apart from the campaign. A new campaign
  doesn't change them.

## REQ-SET-003 Full screen

Replaces AC-APP-002.3.

- **AC-SET-003.1** A checkbox switches full screen on and off. Full screen lasts from one screen of the game to the next.
- **AC-SET-003.2** The checkbox always shows the current state, also when full screen ends in another way, such as with
  Escape.
- **AC-SET-003.3** The checkbox isn't there in a browser that has no full screen for web pages.
- **AC-SET-003.4** The start screen has no "Full screen" button.
