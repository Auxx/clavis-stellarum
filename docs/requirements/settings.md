# Settings

> Status: **Draft**

New in 0.5.0 (D-11.7), based on D-49. The sections are Sound, Screen, Campaign (REQ-SAV-003) and Game (REQ-SET-004 and REQ-OFF-003).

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

## REQ-SET-004 The version

- **AC-SET-004.1** The section "Game" shows the version that is running, so that a player can name it when they report a bug: the version from `package.json` and the first seven characters of the commit it was built from, such as "Version 0.5.0 (40ca679)".
- **AC-SET-004.2** The real site and the previews both show their own commit. A build made on a developer's computer says "development" in its place.
- **AC-SET-004.3** Offline, and while a new version waits (AC-OFF-002.2), it is still the version that is running.
- **AC-SET-004.4** The text can be selected and copied. _(My call.)_

## REQ-SET-005 Lower resolution

For phones that get warm and slow down in a long mission. Based on D-49.9.

- **AC-SET-005.1** A checkbox in the section "Screen" lowers the resolution. It is off until the player ticks it, and a
  line below it says what it is for.
- **AC-SET-005.2** While it is on, the map of a mission is drawn with at most 2 pixels to a CSS pixel. The interface stays as
  sharp as before. It counts at once, also in a mission that is paused.
- **AC-SET-005.3** It is remembered in the browser, apart from the campaign.
- **AC-SET-005.4** The checkbox isn't there on a screen with 2 pixels to a CSS pixel or fewer, where it would change nothing. _(My call.)_
