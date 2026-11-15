import { ApplicationConfig } from '@angular/core';
import { provideRouter, withViewTransitions } from '@angular/router';

import { routes } from './app.routes';
import { provideAnimations } from '@angular/platform-browser/animations';

// Scroll resets and the single content scroll pane are owned by the app shell
// (mat-sidenav-content); do not add withInMemoryScrolling here.
// View transitions give route changes a choreographed cross-fade; the CSS for
// them lives in src/styles.css and is skipped under prefers-reduced-motion.
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withViewTransitions()),
    provideAnimations()
  ]
};
