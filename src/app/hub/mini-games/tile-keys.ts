const STEPS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Moves the focus over a board of buttons with the arrow keys, since Tab takes long to get to a
 * tile. For the `keydown` of the component of a game, with its tiles row by row in `.tiles`.
 */
export function moveOverTiles(event: KeyboardEvent, width: number): void {
  const step = STEPS[event.key];
  const game = event.currentTarget;
  if (!step || !(game instanceof HTMLElement)) return;
  const tiles = [...game.querySelectorAll<HTMLButtonElement>('.tiles button')];
  const from = tiles.indexOf(document.activeElement as HTMLButtonElement);
  if (from < 0) return;
  event.preventDefault();
  const x = (from % width) + step[0];
  if (x < 0 || x >= width) return;
  tiles[from + step[0] + step[1] * width]?.focus();
}
