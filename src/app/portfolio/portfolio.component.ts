import {
  Component,
  ElementRef,
  HostListener,
  QueryList,
  ViewChildren,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';

import { PROJECTS, Project, SITE } from '../content/site-content';

const PREVIEW_MAX = 68;
const OPEN_MS = 340;
const CLOSE_MS = 240;
const OPEN_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CLOSE_EASING = 'cubic-bezier(0.4, 0, 1, 1)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * The portfolio accordion.
 *
 * Rows are whole buttons; the panel is always in the DOM inside a height:0
 * wrapper so it can be animated with the Web Animations API. Only one row is
 * open at a time. Switching rows runs the old row's close and the new row's
 * open concurrently (so the old panel visibly collapses instead of vanishing),
 * then scrolls the opened row into view beneath the sticky pane header.
 */
@Component({
  selector: 'app-portfolio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './portfolio.component.html'
})
export class PortfolioComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly projects = PROJECTS;
  readonly workLead = SITE.workLead;
  readonly openIndex = signal<number | null>(null);

  /**
   * Compact row preview: the first sentence of the project's real description,
   * verbatim. Keeps the index from reading as nine bare titles while the full
   * copy stays in the expanded panel.
   */
  shortOf(project: Project): string {
    const first = project.description;
    let end = first.length;
    for (let i = 0; i < first.length; i += 1) {
      const ch = first[i];
      const next = first[i + 1];
      if ((ch === '.' || ch === '!' || ch === '?') && (next === undefined || next === ' ')) {
        end = i + 1;
        break;
      }
    }

    const text = first.slice(0, end).trim();
    if (text.length <= PREVIEW_MAX) {
      return text;
    }

    // Cut on a word boundary so the ellipsis never lands mid-word.
    const cut = text.slice(0, PREVIEW_MAX);
    const space = cut.lastIndexOf(' ');
    const atWord = (space > 0 ? cut.slice(0, space) : cut).replace(/[,;:.–—]+$/, '');
    return atWord + '…';
  }

  @ViewChildren('accWrap')
  private readonly wraps!: QueryList<ElementRef<HTMLElement>>;

  /** Bumped on every transition so a stale animation cannot win a race. */
  private token = 0;

  toggle(index: number): void {
    const open = this.openIndex();

    if (open === index) {
      this.collapse(index, false);
      return;
    }

    this.openIndex.set(index);
    const token = ++this.token;

    const jobs: Promise<void>[] = [];
    if (open !== null) {
      jobs.push(this.animateClose(open, token));
    }
    jobs.push(this.animateOpen(index, token));

    void Promise.all(jobs).then(() => {
      if (token === this.token) {
        this.revealRow(index);
      }
    });
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }

    const open = this.openIndex();
    if (open !== null) {
      this.collapse(open, true);
    }
  }

  private collapse(index: number, focusTrigger: boolean): void {
    const token = ++this.token;
    this.openIndex.set(null);

    void this.animateClose(index, token).then(() => {
      if (focusTrigger) {
        this.triggerFor(index)?.focus({ preventScroll: true });
      }
    });
  }

  private async animateOpen(index: number, token: number): Promise<void> {
    const wrap = this.wrapFor(index);
    if (!wrap) {
      return;
    }

    wrap.getAnimations().forEach((animation) => animation.cancel());
    wrap.style.height = '0px';
    wrap.style.opacity = '0';

    const target = wrap.scrollHeight;
    if (token !== this.token) {
      return;
    }

    if (this.prefersReducedMotion()) {
      wrap.style.height = 'auto';
      wrap.style.opacity = '1';
      return;
    }

    const animation = wrap.animate(
      [
        { height: '0px', opacity: 0 },
        { height: `${target}px`, opacity: 1 }
      ],
      { duration: OPEN_MS, easing: OPEN_EASING, fill: 'forwards' }
    );

    try {
      await animation.finished;
    } catch {
      animation.cancel();
      return;
    }

    if (token !== this.token) {
      animation.cancel();
      return;
    }

    wrap.style.height = 'auto';
    wrap.style.opacity = '1';
    animation.cancel();
  }

  private async animateClose(index: number, token: number): Promise<void> {
    const wrap = this.wrapFor(index);
    if (!wrap) {
      return;
    }

    wrap.getAnimations().forEach((animation) => animation.cancel());

    const from = wrap.getBoundingClientRect().height;
    if (from < 1 || this.prefersReducedMotion()) {
      wrap.style.height = '0px';
      wrap.style.opacity = '0';
      return;
    }

    const animation = wrap.animate(
      [
        { height: `${from}px`, opacity: 1 },
        { height: '0px', opacity: 0 }
      ],
      { duration: CLOSE_MS, easing: CLOSE_EASING, fill: 'forwards' }
    );

    try {
      await animation.finished;
    } catch {
      animation.cancel();
      return;
    }

    wrap.style.height = '0px';
    wrap.style.opacity = '0';
    animation.cancel();
  }

  /**
   * Put the opened row just beneath the sticky header when the row (or the
   * expanded panel) is out of view. No scrolling when it is already readable.
   */
  private revealRow(index: number): void {
    const trigger = this.triggerFor(index);
    const wrap = this.wrapFor(index);
    const scroller = this.host.nativeElement.closest<HTMLElement>('.view');
    if (!trigger || !scroller) {
      return;
    }

    const scrollerRect = scroller.getBoundingClientRect();
    const header = scroller.querySelector<HTMLElement>('.view-top');
    const topLimit = (header ? header.getBoundingClientRect().bottom : scrollerRect.top) + 12;
    const bottomLimit = scrollerRect.bottom - 16;

    const triggerRect = trigger.getBoundingClientRect();
    const panelBottom = wrap ? wrap.getBoundingClientRect().bottom : triggerRect.bottom;

    if (triggerRect.top >= topLimit && panelBottom <= bottomLimit) {
      return;
    }

    const target = Math.max(0, scroller.scrollTop + triggerRect.top - topLimit);
    scroller.scrollTo({
      top: target,
      behavior: this.prefersReducedMotion() ? 'auto' : 'smooth'
    });
  }

  private wrapFor(index: number): HTMLElement | null {
    const wraps = this.wraps?.toArray() ?? [];
    return wraps[index]?.nativeElement ?? null;
  }

  private triggerFor(index: number): HTMLButtonElement | null {
    return document.getElementById(
      `project-trigger-${index}`
    ) as HTMLButtonElement | null;
  }

  private prefersReducedMotion(): boolean {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  }
}
