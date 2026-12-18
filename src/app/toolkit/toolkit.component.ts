import { Component, ChangeDetectionStrategy } from '@angular/core';

import { SITE, TOOLS, ToolGroup } from '../content/site-content';

/**
 * The toolkit page.
 *
 * A plain, grouped map of the tools and practices that make up the full-stack
 * toolkit. The page is intentionally descriptive: no ratings, counts or
 * project cross-references are derived from incomplete source material.
 */
@Component({
  selector: 'app-toolkit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './toolkit.component.html'
})
export class ToolkitComponent {
  readonly toolsLead = SITE.toolsLead;
  readonly tools: readonly ToolGroup[] = TOOLS;

  pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
