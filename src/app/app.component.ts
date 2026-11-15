import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { BreakpointObserver } from '@angular/cdk/layout';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MenuComponent } from './menu/menu.component';
import { NebulaComponent } from './background/nebula.component';

/** Single source of truth for the desktop/mobile shell split. */
const MOBILE_BREAKPOINT = '(max-width: 959px)';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, MatIconModule, MatSidenavModule, MenuComponent, NebulaComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  /** The content pane is the only scroll container in the shell. */
  @ViewChild('sidenavContent', { read: ElementRef })
  private contentRef?: ElementRef<HTMLElement>;

  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly isMobile = signal(false);
  readonly drawerOpened = signal(false);

  constructor() {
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
      });
  }

  /** Keep the drawer state model in sync with Material's own toggling. */
  onDrawerOpenedChange(opened: boolean): void {
    this.drawerOpened.set(opened);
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
}
