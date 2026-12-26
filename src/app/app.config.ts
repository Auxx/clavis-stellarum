import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideTexts } from './i18n/texts';
import { provideInstall } from './offline/install';
import { provideUpdates } from './offline/updates';
import { provideSounds } from './sound/sounds';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideTexts(),
    provideSounds(),
    provideUpdates(),
    provideInstall(),
  ],
};
