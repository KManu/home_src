import { ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';

// The shell — rail, petrol pane, field, sticky page header, footer — is owned
// by AppComponent and never remounts. Route changes animate only the routed
// page inside the pane (see AppComponent.playPageIntro); the View Transitions
// API is deliberately not used because the pane content is transparent over
// the petrol field, which makes cross-faded snapshots double-expose.
export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes)]
};
