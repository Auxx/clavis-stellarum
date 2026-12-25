import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideTexts } from './i18n/texts';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideTexts()],
};
