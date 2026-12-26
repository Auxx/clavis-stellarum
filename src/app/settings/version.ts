import { computed, inject, InjectionToken, type Signal } from '@angular/core';
import { version } from '../../../package.json';
import { Texts } from '../i18n/texts';

/** What a build says that was given no commit, which is one on a developer's computer. */
const NO_COMMIT = 'development';
/** How much of a commit is shown, as Git and GitHub do. */
const SHORT = 7;

/** The commit that the game was built from (AC-SET-004.2). */
export const BUILT_FROM = new InjectionToken<string>('BUILT_FROM', {
  providedIn: 'root',
  factory: () => COMMIT,
});

/** The version that is running, for a player to name in a report (AC-SET-004.1). */
export function versionText(): Signal<string> {
  const texts = inject(Texts);
  const builtFrom = inject(BUILT_FROM);
  return computed(() => {
    const known = builtFrom !== '' && builtFrom !== NO_COMMIT;
    const commit = known ? builtFrom.slice(0, SHORT) : texts.text('settings.game.development');
    return texts.text('settings.game.version', { version, commit });
  });
}
