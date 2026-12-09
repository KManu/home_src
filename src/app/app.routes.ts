import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'about' },
  {
    path: 'about',
    title: 'About — Kwabena Manu',
    data: { page: 'about' },
    loadComponent: () =>
      import('./about/about.component').then((m) => m.AboutComponent)
  },
  {
    path: 'portfolio',
    title: 'Portfolio — Kwabena Manu',
    data: { page: 'portfolio' },
    loadComponent: () =>
      import('./portfolio/portfolio.component').then((m) => m.PortfolioComponent)
  },
  {
    path: 'toolkit',
    title: 'Toolkit — Kwabena Manu',
    data: { page: 'toolkit' },
    loadComponent: () =>
      import('./toolkit/toolkit.component').then((m) => m.ToolkitComponent)
  },
  {
    path: 'contact',
    title: 'Contact — Kwabena Manu',
    data: { page: 'contact' },
    loadComponent: () =>
      import('./contact/contact.component').then((m) => m.ContactComponent)
  },
  { path: '**', redirectTo: 'about' }
];
