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
  call.)_ The requirements are in [offline.md](../requirements/offline.md).
- **NF-3.4** The game saves automatically after each mission. A mission in progress isn't saved.
  _(The last sentence: my call.)_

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

  Tyre marks (D-9.16) are drawn as a rectangle for each print. Drawn as paths of 8 pairs,
  they ran at 160 frames per second in the stress scenario of NF-4.4 on the reference desktop,
  but at 20 when zoomed in on four tanks driving together in a mission. So the stress scenario doesn't show what marks cost, and they are to
  be tried with a small group in a mission too. With at most 420 pairs in five paths, as
  first built, nobody saw a difference on the reference desktop or phone. With the rectangles the frame rate is stable on both, checked by hand on 2026-12-24.

  Plants and pumps at work (D-47.3) make no difference that can be measured. On a cloud machine without a
  graphics card, on 2026-12-26, a frame of the stress scenario, which has plants and no pumps, took 1.3 ms of script in the
  starting view and 2.3 ms with the whole map, before and after them. In the "Buildings" play test, which has two
  working pumps, it took 0.8 and 0.7 ms before and after, at 60 frames per second.

  Desktops start at 44 CSS pixels per tile since 2026-12-25 (D-9.22), so the "Desktop, start" rows
  above were measured farther out, at 24. Without a graphics card, on a cloud machine, the stress
  scenario runs about as fast at 44 as at 24 in a window of 1280 × 720 (57 and 53 frames per second),
  but slower at 1920 × 1080 (42 and 47), with spells of 25 to 30. It isn't measured on the reference
  desktop yet.

  Sound costs next to nothing. In a battle with about 11 sounds a second, on 2026-12-26 on a cloud machine without a graphics card, the
  game's part of a frame took 1.25 ms on average with sound and 1.22 ms without.

  Neither does the minimap (REQ-RAD-002). With the stress scenario on 2026-12-26, on a desktop with an RTX 5080, it ran at the 160 frames per
  second of the screen with and without it, also at a phone's size with a CPU 4 times slower. On the reference desktop and
  phone Aux saw no difference with it either (AC-RAD-002.6, 2026-12-29).

  Thicket made zooming and fast panning stutter (issue #244), because in Chromium each `closePath` takes
  longer the more its path holds already, and a chunk of thicket has thousands of leaves in one path. Leaves now
  end with a line to their first corner, which looks the same. In Short supply, on 2026-12-29, on a desktop with an
  RTX 5080 in a window of 1920 × 1080 at 1.5 pixels to a CSS pixel, the longest frame went from 313 to 25 ms while
  zooming, and from 144 to 7 ms while panning. The stress scenario has no thicket, so it didn't show this.
  With the fog hidden, one frame of about 140 ms is left in each run, during a zoom. The GPU process is busy for about
  120 ms then, with and without this change, probably because the browser prepares a shader for the first time.

  That was with Graphite, the newer of Chromium's two renderers. Vivaldi still stuttered, with GPU tasks of up to
  173 ms, as Chromium does with the older one (`--disable-features=SkiaGraphite`), which is slow with long paths. So each crown
  of a thicket has a path of its own. With the older renderer, on the same computer on 2026-12-30 with the fog hidden,
  a dense chunk went from about 149 to 24 ms, the GPU tasks over 20 ms in a run from 78 to 16, and the longest frame from 356 to
  75 ms. The edges of leaves differ a little there, which can't be seen.

  On the reference phone, Asset recovery fell to 30 to 40 frames per second after a while (issue #247), because the phone gets hot.
  On 2026-12-30, plugged in, it ran at about 60 or more for six minutes. Then Android's limit of 39 °C for the case was reached, the
  fastest core went from 3.78 to 2.71 GHz at most, and seconds under 57 frames per second went from none to 80% with as much on the screen
  (110 to 140 sprites a frame). It wasn't the memory, which didn't grow, nor the flare. So on a phone, what counts is the work over
  minutes, and a short measurement doesn't show it. Which kind of drawing heats it most is not known. The player can lower the
  resolution (REQ-SET-005).

  With the lower resolution, Aux played the whole of Asset recovery on the reference phone on 2026-12-30, reading the debug overlay. It
  stayed at 60 frames per second most of the time, and at 55 or more in normal play, also once the phone was warm. It only fell
  to 30 while moving and zooming the map as fast as possible. The picture looked almost the same.

  Tyre marks were found first, and didn't cure it: the stress scenario has about 1,050 pairs, each
  drawn in every frame. They are now kept in chunks (A-1.12). On 2026-12-30, on a desktop with an RTX 5080 at the phone's size, with the
  scenario paused after 10 seconds, the GPU process took this long for a frame, in two runs each:

  | Renderer of Chromium | Before  | After         |
  | -------------------- | ------- | ------------- |
  | Graphite             | 1.19 ms | 0.71, 0.72 ms |
  | The older one        | 2.55 ms | 1.55, 1.64 ms |

  Phones and tablets also draw at most 60 frames per second (AC-APP-004.5). The phone got hot with both of these.

- **NF-4.2** The reference phone is a Google Pixel 10 Pro, and the reference
  desktop is a Windows 11 desktop computer. Both are faster than the devices
  many players will have, so meeting a target on them is not proof that a
  cheaper phone keeps up.
- **NF-4.3** A tick of the stress scenario (AC-APP-004.4) takes
  under 5 ms in Node on the reference desktop, in 99 of 100 ticks. So does a typical
  tick in which a group of 20 is ordered to turn round or to attack a building, or in which
  40 units see that the building they were sent to attack is gone (D-27.4), which are the
  slowest kinds. The stress scenario with 24 nippers added stays under it too.
  That is a tenth of the 50 ms between ticks, which leaves room for slower phones
  and for drawing. `npm run bench` fails above it, and also when working out what
  80 units see takes more than a tenth of it while they all move into another tile at once.
  _(My call.)_
  The scenario also has a camp for each side with working harvesters, fog and a flare
  (D-30.7), as the mission does. Its flare hurts no units, because that would empty the
  scenario, so the heat and the marks of shelter are not measured.
- **NF-4.4** `npm run e2e -- --grep @perf` measures the stress scenario in Chromium,
  for 20 seconds each in the starting view and zoomed out to the whole map, at full
  speed and with a CPU 4 times slower. It also zooms and pans over the jungle of Short supply and over Shinsei's city on a desktop, where no
  frame may take longer than 50 ms, or 100 ms with the older renderer (NF-4.1). _(My call.)_ It uses an optimised build and stays out of
  CI, where timings are unreliable. Add `--headed` on a computer with a graphics
  card, and keep the window visible. On a phone, open `?test&debug` on a
  pull request's preview (D-10.5), start "Stress" from the list (REQ-APP-008), and read the overlay in both views.
- **NF-4.5** The view of the city (REQ-HUB-001) is kept in two large layers that stand still, and
  small ones for what moves. Each large one has at most as many pixels as a 4K screen (3840 × 2160),
  so all layers together take about 70 MB. A phone held upright reaches that limit, because the view
  is much wider than its screen, and is drawn at about 2.5 pixels to a CSS pixel. On the reference
  desktop, drawing everything takes about 0.2 seconds, once for each size, and a frame about 0.1 ms.
  On the reference phone, held upright, the layers took 69.5 MB on 2026-12-24, counted from their
  sizes there, and the page ran at 60 frames per second. The browser may need more than that on the
  graphics side. _(The limit: my call.)_ The buildings that the player adds are drawn in the same
  layers. Drawing everything anew when one changes takes as long with three buildings as with none,
  and no more memory. On 2026-12-25 that was about 55 ms at 1920 × 1080 on the desktop used for
  development, which isn't comparable with the 0.2 seconds above, and 69.5 MB at the size of a phone
  in a desktop browser. It wasn't measured on the reference phone.
  The smoke over a damaged building has a small layer of its own, which takes memory and time only
  while the building is damaged and not being rebuilt: 2.3 MB for all four at the largest size, calculated from their areas.
