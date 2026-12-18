import {
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';
import { Subscription, filter } from 'rxjs';

import {
  PETROL_FIELD_STATE_EVENT,
  PetrolField
} from './background/petrol-field';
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
/** Persisted user preference for the background field's paused state. */
const MOTION_PREF_KEY = 'dossier.backgroundPaused';

/**
 * Persistent site shell: full-viewport field, rail, smoked-glass pane, sticky
 * page header and footer. Only the routed page inside `.view-body` is swapped
 * by the router, so the field and shell never remount or scroll on navigation.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './app.component.html'
})
export class AppComponent implements OnDestroy {
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);

  @ViewChild('pane', { static: true })
  private readonly paneRef!: ElementRef<HTMLElement>;

  @ViewChild('frame', { static: true })
  private readonly frameRef!: ElementRef<HTMLElement>;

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
  /** Whether the user has paused the autonomous background field. */
  readonly backgroundPaused = signal(false);
  /** True once a live WebGL field has been created (not the CSS fallback). */
  readonly fieldReady = signal(false);
  /** Tracks the OS reduced-motion preference so the control can hide. */
  readonly reducedMotionActive = signal(false);
  /** The control only exists when there is a field whose motion it can stop. */
  readonly showMotionControl = computed(
    () => this.fieldReady() && !this.reducedMotionActive()
  );

  private readonly navigations: Subscription;
  private field: PetrolField | null = null;
  private readonly reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  constructor() {
    this.navigations = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.onNavigated());

    this.backgroundPaused.set(this.readMotionPreference());
    this.reducedMotionActive.set(this.reducedMotion.matches);

    afterNextRender(() => {
      this.syncChrome();
      this.initField();
    });
  }

  ngOnDestroy(): void {
    this.navigations.unsubscribe();
    this.reducedMotion.removeEventListener('change', this.onReducedMotionChange);
    window.removeEventListener(PETROL_FIELD_STATE_EVENT, this.onFieldStateChange);
    document.removeEventListener(PETROL_FIELD_STATE_EVENT, this.onFieldStateChange);
    this.field?.destroy();
    this.field = null;
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  toggleBackground(): void {
    const paused = !this.backgroundPaused();
    this.backgroundPaused.set(paused);
    this.writeMotionPreference(paused);
    this.field?.setPaused(paused);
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
    // Let the background respond to the new page without resetting its clock.
    this.field?.routePulse();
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
    // The field draws across the whole viewport under the rail, so its host is
    // the frame. PetrolField owns the `.has-field` class on that host.
    const frame = this.frameRef.nativeElement;
    const field = PetrolField.create(this.canvasRef.nativeElement, frame);
    if (!field) {
      // WebGL unavailable: the pane's CSS grid + smoked gradient remain.
      return;
    }

    this.field = field;
    // Restore the user's choice before announcing the field, so the control
    // opens in the state the field is actually in. The field keeps the flag
    // even while reduced motion holds it on a static frame, so the stored
    // pause is still honoured when the media query flips back off.
    // This must run before the availability listeners are attached: a pause
    // change can dispatch `petrol-field-state` synchronously, and we are still
    // inside the afterNextRender tick, where flipping a template-read signal
    // would trip NG0100. The deferred sync below publishes availability.
    const paused = this.backgroundPaused();
    field.setPaused(paused);

    // The field disappears from the DOM's point of view when its WebGL context
    // is lost (and comes back if it is restored); mirror that so the pause
    // control never sits there inert. Listen on both targets so the field can
    // dispatch on whichever one it owns.
    window.addEventListener(PETROL_FIELD_STATE_EVENT, this.onFieldStateChange);
    document.addEventListener(PETROL_FIELD_STATE_EVENT, this.onFieldStateChange);

    // Registered after the field's own listener (which attach() added first),
    // so the field has already reacted to the query change when we re-apply
    // the persisted pause preference on the way out of reduced motion.
    this.reducedMotion.addEventListener('change', this.onReducedMotionChange);
    // afterNextRender runs outside the Angular zone and still inside the
    // render tick, so flipping a template-read signal here would trip NG0100
    // in dev mode. Defer the update into the Angular zone so the control
    // appears on the next change-detection pass.
    this.zone.run(() => {
      queueMicrotask(() => this.syncFieldAvailability());
    });
  }

  private readonly onFieldStateChange = (): void => {
    this.zone.run(() => this.syncFieldAvailability());
  };

  /**
   * Reconcile the footer control with the field's real availability. The
   * field publishes `contextLost` on `window.petrolFieldInfo` (missing info
   * means the field is gone or failed to rebuild after context restore).
   */
  private syncFieldAvailability(): void {
    if (!this.field) {
      this.fieldReady.set(false);
      return;
    }

    const info = window.petrolFieldInfo;
    this.fieldReady.set(!!info && info.contextLost !== true);
  }

  private readonly onReducedMotionChange = (
    event: MediaQueryListEvent
  ): void => {
    // The listener is attached from afterNextRender (outside the Angular
    // zone), so run the state update inside the zone to schedule change
    // detection and immediately show/hide the footer control.
    this.zone.run(() => {
      this.reducedMotionActive.set(event.matches);
      if (!event.matches) {
        // The field listens to its own MediaQueryList and may not have run
        // yet; re-apply the stored pause in a microtask so it always lands
        // after the field has restarted for no-preference.
        queueMicrotask(() => {
          if (!this.reducedMotion.matches) {
            this.field?.setPaused(this.backgroundPaused());
          }
        });
      }
    });
  };

  private readMotionPreference(): boolean {
    try {
      return window.localStorage.getItem(MOTION_PREF_KEY) === 'paused';
    } catch {
      // Storage can be unavailable (private mode, blocked cookies); the
      // in-memory choice still works for this session.
      return false;
    }
  }

  private writeMotionPreference(paused: boolean): void {
    try {
      window.localStorage.setItem(MOTION_PREF_KEY, paused ? 'paused' : 'playing');
    } catch {
      // Ignore quota / security errors: the toggle still applies live.
    }
  }
}
