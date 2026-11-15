import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { BreakpointObserver } from '@angular/cdk/layout';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MenuComponent } from './menu/menu.component';
import { BackdropImage, pickBackdrop } from './background/gallery.config';

/** Single source of truth for the desktop/mobile shell split. */
const MOBILE_BREAKPOINT = '(max-width: 959px)';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, MatSidenavModule, MenuComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  /** The content pane is the only scroll container in the shell. */
  @ViewChild('sidenavContent', { read: ElementRef })
  private contentRef?: ElementRef<HTMLElement>;

  /** Routed page wrapper, used for the non-View-Transitions fallback. */
  @ViewChild('mainContent', { read: ElementRef })
  private mainRef?: ElementRef<HTMLElement>;

  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly isMobile = signal(false);
  readonly drawerOpened = signal(false);

  /** Chosen once per visit, then fixed for the whole session. */
  readonly backdrop: BackdropImage = pickBackdrop();

  constructor() {
    this.setDayPart();

    this.breakpointObserver
      .observe(MOBILE_BREAKPOINT)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => {
        this.isMobile.set(state.matches);
        // Desktop shows the sidebar by default; mobile starts collapsed.
        this.drawerOpened.set(!state.matches);
      });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (this.isMobile()) {
          this.drawerOpened.set(false);
        }
        this.resetContentScroll();
        this.playRouteFallback();
      });
  }

  /** Keep the drawer state model in sync with Material's own toggling. */
  onDrawerOpenedChange(opened: boolean): void {
    this.drawerOpened.set(opened);
  }

  /** Material's overlay drawer does not handle Escape itself - do it here. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isMobile() && this.drawerOpened()) {
      this.drawerOpened.set(false);
    }
  }

  /**
   * Pick a backdrop palette from the visitor's local hour. Set once on <html>
   * so the CSS can override the gradient tokens without any per-frame work.
   */
  private setDayPart(): void {
    const hour = new Date().getHours();
    const dayPart =
      hour >= 5 && hour < 8
        ? 'dawn'
        : hour >= 8 && hour < 17
          ? 'day'
          : hour >= 17 && hour < 21
            ? 'dusk'
            : 'night';
    document.documentElement.dataset['daypart'] = dayPart;
  }

  private resetContentScroll(): void {
    const element = this.contentRef?.nativeElement;
    if (!element) {
      return;
    }
    // Wait for the routed view to render before restoring the scroll offset.
    requestAnimationFrame(() => {
      element.scrollTop = 0;
    });
  }

  /**
   * Angular's withViewTransitions() covers Chrome and Safari. Everywhere else
   * the routed page gets a short keyframe so navigation still feels alive.
   */
  private playRouteFallback(): void {
    // `startViewTransition` is not in the DOM typings for this TypeScript
    // version, so probe the object shape rather than the declared type.
    const supportsViewTransitions =
      'startViewTransition' in document &&
      typeof (document as Document & { startViewTransition?: unknown })
        .startViewTransition === 'function';
    if (supportsViewTransitions) {
      return;
    }

    const element = this.mainRef?.nativeElement;
    if (!element) {
      return;
    }

    element.classList.remove('page-enter');
    // Force a reflow so a repeated navigation restarts the animation.
    void element.offsetWidth;
    element.classList.add('page-enter');
    element.addEventListener(
      'animationend',
      () => element.classList.remove('page-enter'),
      { once: true },
    );
  }
}
