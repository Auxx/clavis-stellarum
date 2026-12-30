# Saving

> Status: **Draft**

Based on NF-3.1, NF-3.4 and A-1.7. Exporting saves (NF-3.2) comes in 0.5.0 with REQ-SAV-003, and installing the game (NF-3.3) with
[offline.md](offline.md).

## REQ-SAV-001 Saving the campaign

- **AC-SAV-001.1** The game saves by itself when a mission is won, before the statement is shown, and
  when a conversation in the hub has been read to the end. From 0.4.0 on, also when the player
  chooses research or a building, and when a mini game starts and ends.
- **AC-SAV-001.2** The save holds the missions that were won, from which the next one follows (D-36.7),
  the statements so far with the debt, and which conversations were read since the last mission. From
  0.4.0 on, also the mission that was turned down, all research and buildings, and this visit's
  choices, mini game and boost.
- **AC-SAV-001.3** There is one save. _(My call.)_
- **AC-SAV-001.4** A mission in progress isn't saved. Closing the page during a mission leads back to
  the hub or briefing before it. Before mission 1 is won there is no save yet, so it leads to the
  start screen (D-37.3).
- **AC-SAV-001.5** If the browser refuses to save, the player is told once and can go on playing.
- **AC-SAV-001.6** The save has a version number and is checked when it is loaded (A-1.20). One that
  can't be read is never deleted without asking: the player is told, and can start a new campaign.
- **AC-SAV-001.7** A save from an older version of the game can be continued in a newer one.
- **AC-SAV-001.8** From 0.6.0 on, the save also holds which buildings are upgraded or damaged. A save of 0.5.0 after mission 5
  goes on in the visit that it was left in, with everything that visit offers.
- **AC-SAV-001.9** From 0.7.0 on, the save also holds which building this visit rebuilds. A save of 0.6.0 after mission 6 goes on in the same way.
- **AC-SAV-001.10** From 0.8.0 on, a save of 0.7.0 after mission 8 goes on in the same way too, and offers mission 9.

## REQ-SAV-002 Start screen

Replaces AC-APP-002.1.

- **AC-SAV-002.1** The start screen offers "Continue" and "New campaign", and "Practice battle" for play tests
  (AC-APP-008.1).
  "Continue" is there only when there is a save, and then comes first and names the next mission.
- **AC-SAV-002.2** "Continue" opens the hub.
- **AC-SAV-002.3** "New campaign" asks for confirmation if it would replace a save. The old save is
  replaced only when mission 1 of the new campaign is won. _(The last sentence: my call.)_
- **AC-SAV-002.4** Nothing started from the list of play tests changes the save, not even a mission of the
  campaign.

## REQ-SAV-003 A save in a file

New in 0.5.0, based on NF-3.2 and D-51. _(The details: my call.)_

- **AC-SAV-003.1** The settings have a section "Campaign" with "Export" and "Import". "Export" is there only when there is a save.
- **AC-SAV-003.2** "Export" gives the player a file with the save, named after the game and the day, such as `clavis-stellarum-2026-12-26.json`. The volumes aren't in it.
- **AC-SAV-003.3** "Import" lets the player choose a file. It is checked as a save is when it is loaded (AC-SAV-001.6), and one from an older version of the game works (AC-SAV-001.7).
- **AC-SAV-003.4** If the file can't be used, the player is told why: it isn't a save of this game, or it comes from a newer version. Nothing changes then.
- **AC-SAV-003.5** If there is a save already, the player is asked first, and sees how many missions each of the two has won. After importing, the start screen offers to continue the imported campaign.
- **AC-SAV-003.6** "Import" isn't there in the settings of a mission, which would otherwise go on in a campaign that is gone. Without a save the section "Campaign" isn't there either, as it would be empty.
