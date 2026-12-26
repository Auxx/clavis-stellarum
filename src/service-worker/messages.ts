/** What a page tells the service worker. Shared with the app, so it uses no types of the browser. */

/** The worker that waits is to take over, because the player pressed "Update". */
export const TAKE_OVER = 'takeOver';
/** The game has started in a page, so the files of older versions may no longer be needed. */
export const STARTED = 'started';
