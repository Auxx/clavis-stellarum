# Non-functional requirements

> Status: **Draft**

This document records the non-functional requirements (NFRs) and architecture
drivers of the product: scale, performance, storage, backup, upgrades, secrets,
resilience, observability, security, browser support, accessibility and
localisation. Together with [decisions.md](decisions.md), it is the input for
the architecture.

Rules are numbered **NF-x.y** so that requirements and the architecture can cite
them. Rules marked _(My call.)_ were decided during writing and not explicitly
confirmed; they can be revisited cheaply.

## NF-1 Browser support

- **NF-1.1** The game works in desktop and mobile browsers.
- **NF-1.2** Everything can be done by touch, without right-click, hover or edge
  scrolling. _(My call.)_
- **NF-1.3** Proposed touch controls are tap to select, tap to order, drag to
  pan, and a button or long press for box selection. _(My call.)_
- **NF-1.4** On phones, missions start zoomed in, because a soldier is only a
  few pixels wide at full-map zoom. For the same reason, infantry are controlled
  as squads (REQ-UNT-002). _(My call.)_
- **NF-1.5** Nobody on the team has an Apple device. Safari on desktop is
  approximated by Playwright's WebKit in CI, but Safari on iOS, required by
  AC-APP-001.1, is not tested until a device or a device cloud is found.

## NF-2 Offline use

- **NF-2.1** The game is playable offline once its assets are loaded.
- **NF-2.2** The game needs no backend to play.

## NF-3 Storage and backup

- **NF-3.1** All state is saved in the browser's storage.
- **NF-3.2** Players can export saves to a file and import them again. _(My
  call.)_
- **NF-3.3** Safari can delete saves after seven days without a visit unless the
  game is on the Home Screen, so the game prompts players to install it. _(My
  call.)_

## NF-4 Performance

- **NF-4.1** The targets are in REQ-APP-004. The stress scenario (NF-4.3) was measured
  on 2026-12-22, by reading the debug overlay:

  | Device            | Frames per second                             | Tick                          |
  | ----------------- | --------------------------------------------- | ----------------------------- |
  | Reference desktop | About 160, and 137 at worst during fast zooms | 0.15 ms average, 1.8 ms worst |
  | Reference phone   | 60 without touching it, up to 112 while doing | Not noted                     |

  It was measured again on 2026-12-23, once it had a camp for each side, working
  harvesters, fog and a flare:

  | Device            | Frames per second                             | Tick      |
  | ----------------- | --------------------------------------------- | --------- |
  | Reference desktop | 160, and 132 at worst during fast zooms       | Not noted |
  | Reference phone   | 60 without touching it, up to 120 while doing | Not noted |

  So buildings and fog cost little, and both devices stay well above their targets
  (AC-APP-004.1).

  The phone probably lowers its own refresh rate when nobody touches it, because the
  normal mission with 4 units showed the same 60. The mission started in
  44 ms on the phone (AC-APP-002.2).

  Legs, tracks and wheels that move (D-9.15) cost one more image per unit. Frames per
  second of NF-4.4 on the reference desktop before and after them, on 2026-12-23. On the
  reference phone the frame rate is still fine with them, with a worst tick of 5 ms.

  | View, in Chromium           | Graphics card  | No graphics card |
  | --------------------------- | -------------- | ---------------- |
  | Desktop, start              | 160.0 -> 159.9 | 60.0 -> 60.0     |
  | Desktop, start, 4x slower   | 159.4 -> 158.8 | 24.5 -> 22.8     |
  | Desktop, whole map          | 160.0 -> 160.0 | 60.0 -> 60.0     |
  | Desktop, whole, 4x slower   | 158.9 -> 158.3 | 47.7 -> 46.6     |
  | Phone's size, start         | 160.0 -> 160.0 | 28.8 -> 27.3     |
  | Phone's size, start, 4x     | 159.9 -> 159.7 | 5.5 -> 5.3       |
  | Phone's size, whole map     | 160.0 -> 160.0 | 57.7 -> 54.0     |
  | Phone's size, whole map, 4x | 158.4 -> 157.9 | 12.0 -> 11.3     |

  Without a graphics card the browser draws with the CPU, and the phone's starting view
  misses its 30 both before and after. No target is set for that.

  Muzzle flashes and a tank's gun as a part of its own (D-9.17) make no difference that can
  be measured. Without a graphics card, on a cloud machine and at a phone's size, two runs
  each on 2026-12-23 gave 13.4 frames per second before and 12.7 after in the starting view,
  and 28.1 and 28.0 with the whole map, while single runs differed by up to 3.

  Tyre and scorch marks (D-9.16) cost most when a slow computer without a graphics card
  shows the whole map. Frames per second on the reference desktop, in one run each on
  2026-12-23. With a graphics card there is only a run with the marks. The table
  above for D-9.15 shows what it was like some plans earlier. Not yet checked on the reference phone.

  | View, in Chromium           | No graphics card | Graphics card, with marks |
  | --------------------------- | ---------------- | ------------------------- |
  | Desktop, start              | 60.0 -> 60.0     | 160.0                     |
  | Desktop, start, 4x slower   | 23.2 -> 20.6     | 149.0                     |
  | Desktop, whole map          | 60.0 -> 60.0     | 160.0                     |
  | Desktop, whole, 4x slower   | 44.8 -> 38.6     | 143.3                     |
  | Phone's size, start         | 26.5 -> 28.5     | 160.0                     |
  | Phone's size, start, 4x     | 5.4 -> 5.6       | 153.3                     |
  | Phone's size, whole map     | 55.8 -> 56.1     | 160.0                     |
  | Phone's size, whole map, 4x | 11.5 -> 11.3     | 139.0                     |

  That is with at most 420 pairs of tyre marks. With 1200, the desktop's whole map with a
  slower CPU fell to about 22.

- **NF-4.2** The reference phone is a Google Pixel 10 Pro, and the reference
  desktop is a Windows 11 desktop computer. Both are faster than the devices
  many players will have, so meeting a target on them is not proof that a
  cheaper phone keeps up.
- **NF-4.3** A tick of the stress scenario (`?scenario=stress`, AC-APP-004.4) takes
  under 5 ms in Node on the reference desktop, in 99 of 100 ticks. So does a typical
  tick in which a group of 20 is ordered to turn round or to attack a building, or in which
  40 units see that the building they were sent to attack is gone (D-27.4), which are the
  slowest kinds.
  That is a tenth of the 50 ms between ticks, which leaves room for slower phones
  and for drawing. `npm run bench` fails above it, and also when working out what
  80 units see takes more than a tenth of it while they all move into another tile at once.
  _(My call.)_
  The scenario also has a camp for each side with working harvesters, fog and a flare
  (D-30.7), as the mission does.
- **NF-4.4** `npm run e2e -- --grep @perf` measures the stress scenario in Chromium,
  for 20 seconds each in the starting view and zoomed out to the whole map, at full
  speed and with a CPU 4 times slower. It uses an optimised build and stays out of
  CI, where timings are unreliable. Add `--headed` on a computer with a graphics
  card, and keep the window visible. On a phone, open `?scenario=stress&debug` on a
  pull request's preview (D-10.5), and read the overlay in both views.
