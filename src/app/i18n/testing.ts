import type { EnvironmentProviders } from '@angular/core';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';
import { of } from 'rxjs';
import english from './english';
import { withListsNumbered } from './text-loader';
import { provideTexts } from './texts';

/** Has the text at once, so that a test can create a component without waiting. */
class LoadedText implements TranslocoLoader {
  getTranslation() {
    return of<Translation>(withListsNumbered(english));
  }
}

/** Gives every component test the real English text. `angular.json` names this file. */
const providers: EnvironmentProviders[] = [provideTexts(LoadedText)];
export default providers;
