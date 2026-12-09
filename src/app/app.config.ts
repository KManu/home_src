import { ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';

// No view transitions and no page-level animations: the rail, the petrol pane,
// the field, the sticky page header and the footer are owned by the shell and
// persist across navigation. Only the pane body's routed content changes.
export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes)]
};
