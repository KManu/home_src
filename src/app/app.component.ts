import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  afterNextRender,
  inject,
  signal
} from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';
import { Subscription, filter } from 'rxjs';

import { PetrolField } from './background/petrol-field';
import {
  EMAIL_HREF,
  NAV_ITEMS,
  PAGES,
  SITE,
  type PageChrome,
  type PageId,
  pageFromUrl
} from './content/site-content';

const MOBILE_BREAKPOINT = 900;

/**
 * Persistent site shell: rail, smoked-glass pane, sticky page header and
 * footer. Only the routed page inside `.view-body` is swapped by the router, so
 * the pane (and its WebGL field) never remount or scroll on navigation.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnDestroy {
  private readonly router = inject(Router);

  @ViewChild('pane', { static: true })
  private readonly paneRef!: ElementRef<HTMLElement>;

  @ViewChild('view', { static: true })
  private readonly viewRef!: ElementRef<HTMLElement>;

  @ViewChild('field', { static: true })
  private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  @ViewChild('menuToggle')
  private menuToggleRef?: ElementRef<HTMLButtonElement>;

  @ViewChild('sweep')
  private sweepRef?: ElementRef<HTMLElement>;

  @ViewChild('pageBody')
  private pageBodyRef?: ElementRef<HTMLElement>;

  @ViewChild('title')
  private titleRef?: ElementRef<HTMLElement>;

  readonly navItems = NAV_ITEMS;
  readonly site = SITE;
  readonly emailHref = EMAIL_HREF;
  readonly chrome = signal<PageChrome>(PAGES.about);
  readonly menuOpen = signal(false);

  private readonly navigations: Subscription;
  private field: PetrolField | null = null;
  private readonly reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  constructor() {
    this.navigations = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.onNavigated());

    afterNextRender(() => {
      this.syncChrome();
      this.initField();
    });
  }

  ngOnDestroy(): void {
    this.navigations.unsubscribe();
    this.field?.destroy();
    this.field = null;
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(returnFocus = false): void {
    if (!this.menuOpen()) {
      return;
    }

    this.menuOpen.set(false);
    if (returnFocus) {
      this.menuToggleRef?.nativeElement.focus({ preventScroll: true });
    }
  }

  skipToContent(event: Event): void {
    event.preventDefault();
    this.paneRef.nativeElement.focus({ preventScroll: true });
    this.viewRef.nativeElement.scrollTo({ top: 0 });
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.menuOpen()) {
      this.closeMenu(true);
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.menuOpen() && window.innerWidth > MOBILE_BREAKPOINT) {
      this.closeMenu();
    }
  }

  private onNavigated(): void {
    this.syncChrome();
    this.closeMenu();
    this.viewRef.nativeElement.scrollTop = 0;
    this.playPageIntro();
  }

  /**
   * Route change animation. Only the routed page moves — the shell (rail,
   * field, sticky header, footer) never shifts or remounts. The incoming page
   * wipes down from the top while drifting up and fading in, with a single
   * copper scanline marking the reveal. Skipped under reduced motion, where
   * the swap is instant.
   */
  private playPageIntro(): void {
    if (this.reducedMotion.matches) {
      return;
    }

    const body = this.pageBodyRef?.nativeElement;
    if (body) {
      body.getAnimations().forEach((animation) => animation.cancel());
      body.animate(
        [
          {
            opacity: 0,
            transform: 'translateY(14px)',
            clipPath: 'inset(0 0 14% 0)'
          },
          { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0 0 0 0)' }
        ],
        { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }

    const title = this.titleRef?.nativeElement;
    if (title) {
      title.getAnimations().forEach((animation) => animation.cancel());
      title.animate(
        [
          { opacity: 0.35, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ],
        { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }

    const sweep = this.sweepRef?.nativeElement;
    if (!sweep) {
      return;
    }

    sweep.getAnimations().forEach((animation) => animation.cancel());
    const distance = this.paneRef.nativeElement.clientHeight + 2;
    sweep.animate(
      [
        { transform: 'translateY(-1px)', opacity: 0 },
        { opacity: 0.85, offset: 0.08 },
        { opacity: 0.85, offset: 0.72 },
        { transform: `translateY(${distance}px)`, opacity: 0 }
      ],
      { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }

  private syncChrome(): void {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) {
      route = route.firstChild;
    }

    const page =
      (route.data['page'] as PageId | undefined) ??
      pageFromUrl(this.router.url);

    this.chrome.set(PAGES[page]);
  }

  private initField(): void {
    const pane = this.paneRef.nativeElement;
    const field = PetrolField.create(this.canvasRef.nativeElement, pane);
    if (!field) {
      // WebGL unavailable: the pane's CSS grid + smoked gradient remain.
      return;
    }

    this.field = field;
    pane.classList.add('has-field');
  }
}
