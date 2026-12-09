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

  readonly navItems = NAV_ITEMS;
  readonly site = SITE;
  readonly emailHref = EMAIL_HREF;
  readonly chrome = signal<PageChrome>(PAGES.about);
  readonly menuOpen = signal(false);

  private readonly navigations: Subscription;
  private field: PetrolField | null = null;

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
