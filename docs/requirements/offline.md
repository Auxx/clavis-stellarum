# Offline use and installing

> Status: **Draft**

New in 0.5.0 (D-11.7), based on NF-2.1, NF-3.3, A-1.8 and D-51. _(The details: my call.)_

## REQ-OFF-001 Playing offline

- **AC-OFF-001.1** Once the game has loaded completely, it opens and plays without a connection: every mission, the hub, all text and all sounds.
- **AC-OFF-001.2** The start screen shows and can be used before everything is kept for offline use. The rest loads in the background, without disturbing the game.
- **AC-OFF-001.3** Offline, nothing asks for a connection or shows an error.
- **AC-OFF-001.4** The game still works, with a connection, in a browser or private window that can't keep it.

## REQ-OFF-002 New versions

- **AC-OFF-002.1** With a connection, the game looks for a new version when it opens, and gets it in the background.
- **AC-OFF-002.2** A new version never replaces the running one during a mission or in the hub. When one is ready, the start screen has an "Update" button, which starts it. Without that, it comes the next time the game opens.
- **AC-OFF-002.3** The parts of two versions are never mixed. A save made before the update can be continued (AC-SAV-001.7).

## REQ-OFF-003 Installing

- **AC-OFF-003.1** The game can be installed on phones and desktops where the browser allows it. It then opens in a window of its own with its name and icon, in any orientation.
- **AC-OFF-003.2** The settings have a section "Game", with an "Install" button where the browser lets a page ask for it (Chrome, Edge and Samsung Internet). In Safari it says how to add the game to the Home Screen or the Dock instead, and that the campaign has to be exported and imported to take it along (D-51.15). Elsewhere, and once the game is installed, it has neither.
- **AC-OFF-003.3** After mission 1 is won, the hub says once that installing the game keeps the campaign safer and lets it be played offline, with a way to the settings. It comes only where AC-OFF-003.2 offers a way to install. Once closed, it doesn't come back.
- **AC-OFF-003.4** The game asks the browser to keep its data for good when mission 1 is won. The player isn't told if it refuses, and saving works the same.
