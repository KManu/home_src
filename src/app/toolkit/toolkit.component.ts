import { Component } from '@angular/core';

import { SITE, TOOLS } from '../content/site-content';

@Component({
  selector: 'app-toolkit',
  standalone: true,
  templateUrl: './toolkit.component.html'
})
export class ToolkitComponent {
  readonly toolsLead = SITE.toolsLead;
  readonly tools = TOOLS;

  pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
