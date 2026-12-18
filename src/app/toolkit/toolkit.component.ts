import { Component, ChangeDetectionStrategy } from '@angular/core';

import { PROJECTS, Project, SITE, TOOLS, ToolGroup } from '../content/site-content';

interface ToolkitRow {
  readonly name: string;
  readonly items: readonly string[];
  readonly usedIn: string;
}

/**
 * The toolkit page.
 *
 * Every row earns its place next to the About teaser by showing where that
 * group of tools actually appears in the portfolio. The "used in" line is
 * derived from the real project stacks (and, for integration platforms, the
 * project descriptions) in site-content.ts — nothing here is hand-invented.
 */
@Component({
  selector: 'app-toolkit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './toolkit.component.html'
})
export class ToolkitComponent {
  readonly toolsLead = SITE.toolsLead;
  readonly tools: readonly ToolkitRow[] = TOOLS.map((group) => ({
    name: group.name,
    items: group.items,
    usedIn: this.usedIn(group)
  }));

  pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  private usedIn(group: ToolGroup): string {
    const terms = group.items.flatMap((item) => this.termsOf(item));
    const matches = PROJECTS.filter((project) => this.projectUses(project, terms));
    if (!matches.length) {
      return '';
    }

    const names = matches.slice(0, 2).map((project) => project.name);
    const more = matches.length - names.length;
    return names.join(' · ') + (more > 0 ? ` +${more} more` : '');
  }

  private termsOf(item: string): string[] {
    return item
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((term) => term.length > 0);
  }

  private projectUses(project: Project, terms: readonly string[]): boolean {
    const stack = project.stack.map((entry) =>
      entry.toLowerCase().replace(/[^a-z0-9]/g, '')
    );

    const inStack = terms.some((term) =>
      stack.some(
        (entry) =>
          entry === term ||
          (term.length >= 4 && (entry.startsWith(term) || term.startsWith(entry)))
      )
    );
    if (inStack) {
      return true;
    }

    // Long, unambiguous words only: short ones like "ad" or "js" would false-match.
    const description = project.description;
    return terms.some(
      (term) =>
        term.length >= 4 && new RegExp(`\\b${term}\\b`, 'i').test(description)
    );
  }
}
