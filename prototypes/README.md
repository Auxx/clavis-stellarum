# Prototypes

These pages show agreed ideas in a form you can try. They are references, not
production code. Open each `index.html` in a browser; there is nothing to build.

| Folder                    | Shows                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [mini-games](mini-games/) | The three hub mini games, with settled rules and sizes (D-6). `puzzles.js` holds the rules and puzzle generators, `index.html` holds the screens |
| [art-set](art-set/)       | The vector art style (D-9). Its movement and combat are only for show, and a sprite here doesn't mean the unit is in the game                    |
| [tutorial](tutorial/)     | A draft of the hub, dialogue, wildlife, shelter and new sprites of 0.3.0 (D-32, D-33). `city.js` draws the view of the city, which has changed since (D-32.8), `hud.html` is a mock-up of goals, portraits and past messages in the mission HUD (D-35.10), `art.js` holds the sprites. Combat is only for show, and the text to build from is in `docs/product/dialogue/` |
| [hub](hub/) | What 0.4.0 adds to the hub: research, build mode, the mini games and the choice of a mission (D-5.15). `city.js` is a bundled copy of the game's view of the city, `buildings.js` draws the clinic, workshop and market in it, `games.js` holds the screens of the mini games, whose rules it takes from `mini-games/` |
| [sounds](sounds/) | The sounds of 0.5.0 as Aux chose them (D-48.9). The game uses copies in `src/sounds/`, except for four that were replaced (D-52.6), where their sources are listed |
| [minimap](minimap/) | The minimap of the radar on phones and desktops (D-50). Aux chose the layout "Opens when needed" for phones. The map is a picture of Collateral |
