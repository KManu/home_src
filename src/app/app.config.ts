import { ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideAnimations } from '@angular/platform-browser/animations';

// Scroll resets and the single content scroll pane are owned by the app shell
// (mat-sidenav-content); do not add withInMemoryScrolling here.
export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes), provideAnimations()]
};
