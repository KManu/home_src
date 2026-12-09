import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SITE, TOOLS } from '../content/site-content';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './about.component.html'
})
export class AboutComponent {
  readonly site = SITE;
  readonly summary = SITE.summary;
  readonly toolsLead = SITE.toolsLead;
  readonly tools = TOOLS;

  pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
