# Sounds

The sounds of 0.5.0, as Aux chose them on 2026-12-26 by listening to two or three versions of each (D-48.9), and on 2026-12-27 from Tiks (D-52.6).
What plays when is in [sound.md](../../docs/requirements/sound.md), and each file has its entry in
[sound-list.ts](../app/sound/sound-list.ts). They are mono MP3 files whose
loudness is already balanced against each other.

Every recording is CC0, from [OpenGameArt.org](https://opengameart.org). "Generated" means made by code, without a recording.

The sounds of the new units of 0.6.0 (AC-SND-001.6), `implant5` and `implant6` were added on 2026-12-27. Aux chose each of the ten from three versions (D-48.20).

The sounds of 0.7.0 (AC-SND-001.7) were added on 2026-12-29. Aux chose each of the five from three versions (D-48.26).

The four sounds from Tiks, which is under the MIT licence, are generated in a theme of Aux's (D-52.6). To change them, change
the theme in `tools/ai-tools/src/lib/sounds.mjs` and run `node tools/ai-tools/src/bin/sounds.mjs tiks --write`.

| File                                                               | Made from                                                                                                                                                                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rifleInfantry.mp3`                                                | `sks.wav` of [Gunshot sounds](https://opengameart.org/content/gunshot-sounds)                                                                                                                                  |
| `scoutVehicle.mp3`                                                 | `shot_03` of [25 CC0 bang / firework SFX][bang], `impactMetal_004` of [Sci-fi sounds][kenney]                                                                                                                  |
| `rocketInfantry.mp3`                                               | `bang_07` of [25 CC0 bang / firework SFX][bang], and a generated whoosh                                                                                                                                        |
| `mainTank.mp3`                                                     | `cannon_01` of [25 CC0 bang / firework SFX][bang], `cannon_fire_1` of [Battle at sea](https://opengameart.org/content/battle-at-sea)                                                                           |
| `gunTurret.mp3`                                                    | `cannon_04` of [25 CC0 bang / firework SFX][bang]                                                                                                                                                              |
| `arcBot.mp3`                                                       | Generated, and `impactMetal_004` of [Sci-fi sounds][kenney]                                                                                                                                                    |
| `hit.mp3`                                                          | `impactMetal_002` of [Sci-fi sounds][kenney], `bfh1_metal_hit_04` of [75 CC0 breaking / falling / hit SFX][break]                                                                                              |
| `unitLost.mp3`                                                     | `bang_03` of [25 CC0 bang / firework SFX][bang], `bfh1_falling_05` of [75 CC0 breaking / falling / hit SFX][break]                                                                                             |
| `buildingLost.mp3`                                                 | [Chunky explosion](https://opengameart.org/content/chunky-explosion), `bfh1_rock_falling_01` of [75 CC0 breaking / falling / hit SFX][break]                                                                   |
| `alert.mp3`                                                        | `error()` of [Tiks][tiks]                                                                                                                                                                                      |
| `warning.mp3`                                                      | `warning()` of [Tiks][tiks]                                                                                                                                                                                    |
| `radio.mp3`                                                        | `notify()` of [Tiks][tiks]                                                                                                                                                                                     |
| `selectedInfantry.mp3`, `selectedVehicle.mp3`, `selectedRobot.mp3` | Generated                                                                                                                                                                                                      |
| `move.mp3`                                                         | `select_002` of [Interface sounds][ui]                                                                                                                                                                         |
| `attack.mp3`                                                       | `switch_01` of [100 CC0 SFX][sfx]                                                                                                                                                                              |
| `refused.mp3`                                                      | Generated                                                                                                                                                                                                      |
| `flare.mp3`                                                        | Generated                                                                                                                                                                                                      |
| `nipper.mp3`                                                       | `monster-18` of [Monster sound pack, volume 1](https://opengameart.org/content/monster-sound-pack-volume-1), `bfh1_wood_hit_01` of [75 CC0 breaking / falling / hit SFX][break]                                |
| `slab.mp3`                                                         | `Beast Growl 1` of [Monster or beast sounds](https://opengameart.org/content/monster-or-beast-sounds), `slam_02` of [100 CC0 SFX][sfx], `bfh1_rock_falling_02` of [75 CC0 breaking / falling / hit SFX][break] |
| `construction.mp3`                                                 | `machine_01` and `slam_03` of [100 CC0 SFX][sfx]                                                                                                                                                               |
| `deploy.mp3`                                                       | `machine_03` and `slam_07` of [100 CC0 SFX][sfx], `impactMetal_003` of [Sci-fi sounds][kenney]                                                                                                                 |
| `button.mp3`                                                       | `click()` of [Tiks][tiks]                                                                                                                                                                                      |
| `implant1.mp3` to `implant6.mp3`                                   | Generated                                                                                                                                                                                                      |
| `mech.mp3`                                                         | `shot_02` of [25 CC0 bang / firework SFX][bang], `impactMetal_002` of [Sci-fi sounds][kenney]                                                                                                                  |
| `deployedMech.mp3`                                                 | `bang_05` of [25 CC0 bang / firework SFX][bang], `bfh1_metal_hit_02` of [75 CC0 breaking / falling / hit SFX][break]                                                                                           |
| `artillery.mp3`                                                    | `cannon_fire_1` of [Battle at sea][sea], `shot_01` of [25 CC0 bang / firework SFX][bang]                                                                                                                       |
| `shell.mp3`                                                        | `bang_06` of [25 CC0 bang / firework SFX][bang], `bfh1_rock_falling_03` of [75 CC0 breaking / falling / hit SFX][break]                                                                                        |
| `mechDeploy.mp3`                                                   | `machine_01`, `machine_03`, `slam_06` and `metal_09` of [100 CC0 SFX][sfx]                                                                                                                                     |
| `tamedBeast.mp3`                                                   | `monster-17` of [Monster sound pack, volume 1][monster], `bfh1_wood_hit_03` of [75 CC0 breaking / falling / hit SFX][break]                                                                                    |
| `chimera.mp3`                                                      | `Beast Growl 2` of [Monster or beast sounds][beast], `bfh1_hit_07` of [75 CC0 breaking / falling / hit SFX][break]                                                                                             |
| `overcharge.mp3`                                                   | Generated, and `impactMetal_003` of [Sci-fi sounds][kenney]                                                                                                                                                    |
| `blackout.mp3`                                                     | Generated, and `door_close_04` of [100 CC0 SFX][sfx]                                                                                                                                                           |
| `bankExploded.mp3`                                                 | `cannon_hit_1` of [Battle at sea][sea], `bfh1_glass_breaking_03` of [75 CC0 breaking / falling / hit SFX][break], and generated sparks                                                                         |
| `shieldHit.mp3`                                                    | `bfh1_glass_hit_01` of [75 CC0 breaking / falling / hit SFX][break], and a generated hum                                                                                                                       |
| `shieldDown.mp3`                                                   | `bfh1_glass_breaking_02` of [75 CC0 breaking / falling / hit SFX][break], and generated hum and sparks                                                                                                         |
| `shieldUp.mp3`                                                     | Generated                                                                                                                                                                                                      |
| `workersJoin.mp3`                                                  | `stone01` and `mud02` of [Different steps][steps]                                                                                                                                                              |
| `fuelRig.mp3`                                                      | `machine_02` and `slam_02` of [100 CC0 SFX][sfx], `bfh1_rock_breaking_02` of [75 CC0 breaking / falling / hit SFX][break], and a generated motor                                                               |

[beast]: https://opengameart.org/content/monster-or-beast-sounds
[monster]: https://opengameart.org/content/monster-sound-pack-volume-1
[sea]: https://opengameart.org/content/battle-at-sea
[bang]: https://opengameart.org/content/25-cc0-bang-firework-sfx
[break]: https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx
[kenney]: https://opengameart.org/content/sci-fi-sounds
[sfx]: https://opengameart.org/content/100-cc0-sfx
[steps]: https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud
[ui]: https://opengameart.org/content/interface-sounds
[tiks]: https://rexa-developer.github.io/tiks/
