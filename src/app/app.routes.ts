import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'about', pathMatch: 'full' },
  {
    path: 'about',
    title: 'About — Kwabena Manu',
    loadComponent: () =>
      import('./about/about.component').then((m) => m.AboutComponent)
  },
  {
    path: 'portfolio',
    title: 'Portfolio — Kwabena Manu',
    loadComponent: () =>
      import('./portfolio/portfolio.component').then((m) => m.PortfolioComponent)
  },
  { path: '**', redirectTo: 'about' }
];
