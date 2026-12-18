/* Direction B — Observatory
   One long editorial page: a full-bleed sky, a reading sheet, sections that
   scroll into view, and case studies that open as modal sheets. */

(function () {
  "use strict";

  var site = window.SITE;
  var qs = Proto.qs;
  var qsa = Proto.qsa;
  var reduced = Proto.reduced;

  var MEDIA = "../../media/";
  var HEAD_OFFSET = 56;
  var CHAPTERS = ["about", "work", "contact"];

  var head = qs("#site-head");
  var progressBar = qs("#progress-bar");
  var modalEl = qs("#modal");
  var scrimEl = qs("#modal-scrim");
  var sheetEl = qs(".modal__sheet", modalEl);
  var modalBody = qs("#modal-body");
  var modalKicker = qs("#modal-kicker");
  var closeBtn = qs("#modal-close");
  var menuBtn = qs("#menu-btn");
  var menuEl = qs("#mobile-menu");
  var workGrid = null;

  var modalOpen = false;
  var modalInternal = false;
  var menuOpen = false;
  var lastFocused = null;
  var lenis = null;
  var spyFrame = 0;
  var initialDeepLink = location.hash.length > 1;

  /* ── Helpers ───────────────────────────────────────────────── */

  function esc(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function arrow(glyph) {
    return ' <span class="arrow" aria-hidden="true">' + glyph + "</span>";
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function projectIndex(id) {
    for (var i = 0; i < site.work.length; i += 1) {
      if (site.work[i].id === id) return i;
    }
    return -1;
  }

  function profileLinks() {
    return (
      '<a href="' + esc(site.links.linkedin) + '" target="_blank" rel="noopener">LinkedIn' + arrow("&#8599;") + "</a>" +
      '<a href="' + esc(site.links.github) + '" target="_blank" rel="noopener">GitHub' + arrow("&#8599;") + "</a>"
    );
  }

  /* ── Render ────────────────────────────────────────────────── */

  function renderHeader() {
    var nav = site.nav
      .map(function (item) {
        return (
          '<a href="#/' +
          esc(item.id) +
          '" data-route="' +
          esc(item.id) +
          '" data-chapter="' +
          esc(item.id) +
          '">' +
          esc(item.label) +
          "</a>"
        );
      })
      .join("");

    qs("#head-nav").innerHTML = nav;
    qs("#mobile-links").innerHTML = nav;
    qs("#head-links").innerHTML =
      '<a href="mailto:' + esc(site.links.email) + '">Email</a>' +
      '<a href="' + esc(site.links.linkedin) + '" target="_blank" rel="noopener">LinkedIn</a>' +
      '<a href="' + esc(site.links.github) + '" target="_blank" rel="noopener">GitHub</a>';
    qs("#mobile-profiles").innerHTML =
      profileLinks() +
      '<a href="mailto:' + esc(site.links.email) + '">' + esc(site.links.email) + "</a>";
  }

  function renderHero() {
    qs("#hero-eyebrow").textContent = site.location + " \u00B7 " + site.availability;
    qs("#hero-title").textContent = site.name + ".";
    qs("#hero-role").textContent = site.role + ".";
    qs("#hero-img").alt = "Dynamic panorama of star formation in gold and blue";
  }

  function renderAbout() {
    var facts = [
      { label: "Base", value: site.location },
      { label: "Status", value: site.availability },
      { label: "Timezone", value: site.remote }
    ]
      .map(function (fact) {
        return (
          '<div class="fact"><dt>' +
          esc(fact.label) +
          "</dt><dd>" +
          esc(fact.value) +
          "</dd></div>"
        );
      })
      .join("");

    var tools = site.tools
      .map(function (group) {
        return (
          '<div class="tool-group"><dt>' +
          esc(group.label) +
          "</dt><dd>" +
          group.items.map(esc).join(" \u00B7 ") +
          "</dd></div>"
        );
      })
      .join("");

    var highlights = site.highlights
      .map(function (item, index) {
        return (
          '<article class="highlight">' +
          '<p class="highlight__num">' +
          pad(index + 1) +
          "</p>" +
          "<h3>" +
          esc(item.title) +
          "</h3>" +
          '<p class="highlight__role">' +
          esc(item.role) +
          "</p>" +
          '<p class="highlight__summary">' +
          esc(item.summary) +
          "</p>" +
          "</article>"
        );
      })
      .join("");

    var bio = site.bio
      .slice(1)
      .map(function (paragraph) {
        return "<p>" + esc(paragraph) + "</p>";
      })
      .join("");

    qs("#about").innerHTML =
      '<header class="chapter__head">' +
      '<p class="kicker">01 \u2014 About</p>' +
      "<h2>Ten years across the stack, from Accra.</h2>" +
      '<p class="chapter__lede">' +
      esc(site.summary) +
      "</p>" +
      "</header>" +
      '<div class="about-grid">' +
      '<div class="about-copy">' +
      '<p class="about-copy__lead">' +
      esc(site.intro) +
      "</p>" +
      bio +
      '<blockquote class="quote">\u201C' +
      esc(site.quote) +
      "\u201D</blockquote>" +
      '<p class="approach-note">' +
      esc(site.approach) +
      "</p>" +
      "</div>" +
      '<aside class="aside" aria-label="At a glance">' +
      '<h3 class="aside__title">At a glance</h3>' +
      "<dl>" +
      facts +
      "</dl>" +
      '<div class="aside__tools">' +
      '<h3 class="aside__title">Tools</h3>' +
      "<dl>" +
      tools +
      "</dl>" +
      "</div>" +
      "</aside>" +
      "</div>" +
      '<div class="highlights">' +
      highlights +
      "</div>";
  }

  function renderWork() {
    var cards = site.work
      .map(function (project, index) {
        return (
          '<article class="card">' +
          '<div class="card__inner">' +
          '<div class="card__top">' +
          '<span class="card__num">' +
          pad(index + 1) +
          "</span>" +
          '<span class="card__arrow" aria-hidden="true">\u2197</span>' +
          "</div>" +
          "<h3>" +
          esc(project.title) +
          "</h3>" +
          '<p class="card__short">' +
          esc(project.short) +
          "</p>" +
          '<p class="card__stack">' +
          project.stack.map(esc).join(" \u00B7 ") +
          "</p>" +
          "</div>" +
          '<button class="card__open" type="button" data-project="' +
          esc(project.id) +
          '" aria-haspopup="dialog" aria-label="Open case study: ' +
          esc(project.title) +
          '"></button>' +
          "</article>"
        );
      })
      .join("");

    qs("#work").innerHTML =
      '<header class="chapter__head">' +
      '<p class="kicker">02 \u2014 Selected work</p>' +
      "<h2>Nine projects, one through-line.</h2>" +
      '<p class="chapter__meta">' +
      site.work.length +
      " projects \u00B7 Ten years \u00B7 " +
      esc(site.location) +
      "</p>" +
      "</header>" +
      '<div class="work-grid" id="work-grid">' +
      cards +
      "</div>";

    workGrid = qs("#work-grid");
  }

  function renderContact() {
    qs("#contact").innerHTML =
      '<header class="chapter__head">' +
      '<p class="kicker">03 \u2014 Contact</p>' +
      "<h2>Let\u2019s talk.</h2>" +
      "</header>" +
      '<div class="contact-grid">' +
      "<div>" +
      '<p class="status"><span class="status__dot" aria-hidden="true"></span>' +
      esc(site.availability) +
      ' \u00B7 <span aria-hidden="true"></span>' +
      esc(site.location) +
      "</p>" +
      '<div class="contact-letter">' +
      "<p>I\u2019m based in " +
      esc(site.location) +
      ". If you\u2019re building a product, a platform, or the integrations between them \u2014 and you want " +
      "someone who has shipped through the whole stack \u2014 I\u2019d like to hear from you.</p>" +
      "<p>Email is the quickest way to reach me. I read everything that isn\u2019t a newsletter.</p>" +
      "</div>" +
      '<a class="mail" href="mailto:' +
      esc(site.links.email) +
      '">' +
      esc(site.links.email) +
      ' <span aria-hidden="true">\u2197</span></a>' +
      '<div class="contact-links">' +
      profileLinks() +
      "</div>" +
      "</div>" +
      '<aside class="contact-aside" aria-label="Availability">' +
      '<h3 class="aside__title">Availability</h3>' +
      "<dl>" +
      '<div class="fact"><dt>Status</dt><dd>' +
      esc(site.availability) +
      "</dd></div>" +
      '<div class="fact"><dt>Base</dt><dd>' +
      esc(site.location) +
      "</dd></div>" +
      '<div class="fact"><dt>Timezone</dt><dd>' +
      esc(site.remote) +
      "</dd></div>" +
      '<div class="fact"><dt>Reply</dt><dd>Within two days</dd></div>' +
      "</dl>" +
      "</aside>" +
      "</div>";
  }

  function renderFooter() {
    qs("#foot").innerHTML =
      '<div class="foot__inner">' +
      "<p>&copy; " +
      new Date().getFullYear() +
      " " +
      esc(site.name) +
      ' <span aria-hidden="true">\u00B7</span> ' +
      esc(site.footer) +
      "</p>" +
      '<nav class="foot__links" aria-label="Elsewhere">' +
      '<a href="mailto:' +
      esc(site.links.email) +
      '">' +
      esc(site.links.email) +
      "</a>" +
      profileLinks() +
      "</nav>" +
      "</div>";
  }

  /* ── Chrome: header, progress, scroll spy ──────────────────── */

  function updateProgress() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var y = window.scrollY || window.pageYOffset || 0;
    var ratio = max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0;
    progressBar.style.transform = "scaleX(" + ratio + ")";
    head.classList.toggle("is-solid", y > 40);
  }

  function setActive(name) {
    qsa('#head-nav a[data-chapter], #mobile-links a[data-chapter]').forEach(function (link) {
      var on = link.getAttribute("data-chapter") === name;
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function updateSpy() {
    spyFrame = 0;
    if (modalOpen || menuOpen) return;

    var line = window.innerHeight * 0.38;
    var active = null;

    CHAPTERS.forEach(function (name) {
      var section = document.getElementById(name);
      if (!section) return;
      var box = section.getBoundingClientRect();
      if (box.top <= line && box.bottom > line) active = name;
    });

    if (active) setActive(active);
  }

  function onScroll() {
    updateProgress();
    if (!spyFrame) spyFrame = window.requestAnimationFrame(updateSpy);
  }

  /* ── Scrolling ─────────────────────────────────────────────── */

  function chapterY(name) {
    var section = document.getElementById(name);
    if (!section) return 0;
    return Math.max(0, section.getBoundingClientRect().top + window.pageYOffset - HEAD_OFFSET);
  }

  function scrollToChapter(name, instant) {
    var y = chapterY(name);

    if (instant || reduced()) {
      window.scrollTo(0, y);
      updateProgress();
      updateSpy();
      return;
    }

    if (lenis) {
      lenis.scrollTo(y, { duration: 1.1 });
      return;
    }

    window.scrollTo({ top: y, behavior: "smooth" });
  }

  /* ── Modal sheet ───────────────────────────────────────────── */

  function modalLink(project) {
    if (!project.url) return "";
    return (
      '<a class="modal__link" href="' +
      esc(project.url) +
      '" target="_blank" rel="noopener">Visit the project' +
      arrow("&#8599;") +
      "</a>"
    );
  }

  function openModal(id) {
    var index = projectIndex(id);
    if (index < 0) return false;

    var project = site.work[index];

    modalKicker.textContent = "Case study \u2014 " + pad(index + 1) + " / " + pad(site.work.length);
    modalBody.innerHTML =
      '<h2 id="modal-title">' +
      esc(project.title) +
      "</h2>" +
      '<div class="modal__stack">' +
      project.stack
        .map(function (item) {
          return '<span class="chip">' + esc(item) + "</span>";
        })
        .join("") +
      "</div>" +
      "<p>" +
      esc(project.body) +
      "</p>" +
      modalLink(project) +
      '<p class="modal__foot">' +
      esc(site.name) +
      " \u00B7 Selected work</p>";

    if (!lastFocused && workGrid) {
      lastFocused = qs('[data-project="' + id + '"]', workGrid);
    }

    if (modalOpen) {
      closeBtn.focus({ preventScroll: true });
      return true;
    }

    modalOpen = true;
    modalEl.hidden = false;
    document.body.classList.add("is-locked");
    if (lenis) lenis.stop();

    gsap.killTweensOf([scrimEl, sheetEl]);
    gsap.set([scrimEl, sheetEl], { clearProps: "all" });
    sheetEl.scrollTop = 0;
    closeBtn.focus({ preventScroll: true });

    if (!reduced()) {
      gsap.fromTo(scrimEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "power1.out" });
      gsap.fromTo(sheetEl, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out" });
    }

    return true;
  }

  function closeModal(animate, restoreFocus) {
    if (!modalOpen) return;
    modalOpen = false;

    gsap.killTweensOf([scrimEl, sheetEl]);

    function finish() {
      modalEl.hidden = true;
      document.body.classList.remove("is-locked");
      if (lenis) lenis.start();
      gsap.set([scrimEl, sheetEl], { clearProps: "all" });
      if (restoreFocus && lastFocused && document.contains(lastFocused)) {
        lastFocused.focus({ preventScroll: true });
      }
    }

    if (!animate || reduced()) {
      finish();
      return;
    }

    gsap.to([scrimEl, sheetEl], {
      autoAlpha: 0,
      y: 10,
      duration: 0.22,
      ease: "power1.in",
      onComplete: finish
    });
  }

  function requestCloseModal() {
    if (!modalOpen) return;

    if (modalInternal) {
      window.history.back();
      return;
    }

    window.history.replaceState(window.history.state, "", "#/work");
    setActive("work");
    document.title = "Portfolio \u2014 " + site.name;
    closeModal(true, true);
  }

  /* ── Mobile menu ───────────────────────────────────────────── */

  function setMenu(open, options) {
    if (menuOpen === open) return;
    menuOpen = open;
    options = options || {};

    menuBtn.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("is-locked", open && !modalOpen);
    head.classList.toggle("is-menu", open);

    if (open) {
      if (lenis) lenis.stop();
    } else if (!modalOpen && lenis) {
      lenis.start();
    }

    gsap.killTweensOf(menuEl);

    if (open) {
      menuEl.hidden = false;
      gsap.set(menuEl, { clearProps: "all" });

      if (!reduced()) {
        gsap.fromTo(menuEl, { autoAlpha: 0, y: -10 }, { autoAlpha: 1, y: 0, duration: 0.28, ease: "power2.out" });
        gsap.from(
          qsa(".mobile-menu__links a", menuEl),
          { autoAlpha: 0, y: 10, duration: 0.35, stagger: 0.05, delay: 0.05, ease: "power2.out" }
        );
      }

      var first = qs(".mobile-menu__links a", menuEl);
      if (first) first.focus({ preventScroll: true });
      return;
    }

    function finish() {
      menuEl.hidden = true;
      gsap.set(menuEl, { clearProps: "all" });
    }

    if (!reduced()) {
      gsap.to(menuEl, { autoAlpha: 0, y: -8, duration: 0.18, ease: "power1.in", onComplete: finish });
    } else {
      finish();
    }

    if (options.returnFocus) menuBtn.focus({ preventScroll: true });
  }

  function closeMenu(returnFocus) {
    if (menuOpen) setMenu(false, { returnFocus: returnFocus });
  }

  /* ── Motion ────────────────────────────────────────────────── */

  function initMotion() {
    if (!window.gsap) return;

    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

    if (!initialDeepLink && !reduced()) {
      var intro = gsap.timeline({ defaults: { ease: "power3.out" } });
      intro
        .from(".hero__media img", { scale: 1.1, duration: 1.8, ease: "power2.out" }, 0)
        .from(".hero__eyebrow", { y: 12, autoAlpha: 0, duration: 0.7 }, 0.08)
        .from(".hero__title", { y: 36, autoAlpha: 0, duration: 1.05, ease: "power4.out" }, 0.14)
        .from(".hero__role", { y: 16, autoAlpha: 0, duration: 0.8 }, 0.34)
        .from(".hero__cue", { autoAlpha: 0, duration: 0.6 }, 0.62)
        .from(".hero__caption", { autoAlpha: 0, y: -8, duration: 0.6 }, 0.52)
        .from(".sheet", { y: 46, duration: 1.1 }, 0.35);
    }

    if (window.ScrollTrigger) {
      if (!reduced()) {
        gsap.to(".hero__media img", {
          yPercent: 9,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero",
            start: "top top",
            end: "bottom top",
            scrub: true
          }
        });

        ScrollTrigger.batch(".card", {
          start: "top 92%",
          once: true,
          onEnter: function (batch) {
            gsap.from(batch, {
              y: 26,
              autoAlpha: 0,
              duration: 0.7,
              stagger: 0.07,
              ease: "power2.out",
              overwrite: true
            });
          }
        });
      }

      window.setTimeout(function () {
        ScrollTrigger.refresh();
      }, 250);
    }
  }

  function initLenis() {
    if (!window.Lenis || !window.gsap) return;
    if (reduced() || window.matchMedia("(hover: none)").matches) return;

    lenis = new window.Lenis({ duration: 1.05, smoothWheel: true });
    lenis.on("scroll", function () {
      if (window.ScrollTrigger) window.ScrollTrigger.update();
    });
    gsap.ticker.add(function (time) {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }

  /* ── Router ────────────────────────────────────────────────── */

  function routeTitle(name, id) {
    var labels = { about: "About", work: "Portfolio", contact: "Contact" };

    if (id) {
      var index = projectIndex(id);
      if (index >= 0) {
        document.title = site.work[index].title + " \u2014 Case study \u2014 " + site.name;
        return;
      }
    }

    document.title = (labels[name] || "About") + " \u2014 " + site.name;
  }

  function handleRoute(route, previous) {
    var initial = !previous;
    var name = route.name;
    var id = route.id || null;
    var changed = initial || previous.name !== name || previous.id !== id;

    closeMenu(false);

    if (id) {
      modalInternal = !!previous && previous.name === "work" && !previous.id;

      if (initial) {
        scrollToChapter("work", true);
      } else if (previous.name !== "work") {
        scrollToChapter("work", true);
      }

      var opened = openModal(id);
      if (!opened) {
        window.history.replaceState(window.history.state, "", "#/work");
        setActive("work");
        document.title = "Portfolio \u2014 " + site.name;
      } else {
        setActive("work");
        routeTitle(name, id);
      }
      return;
    }

    if (modalOpen) closeModal(true, true);

    if (!initial && changed) {
      scrollToChapter(name, false);
      Proto.focusMain();
    } else if (initial && initialDeepLink) {
      var y = chapterY(name);
      window.requestAnimationFrame(function () {
        window.scrollTo(0, y);
        updateProgress();
        updateSpy();
        if (window.ScrollTrigger) window.ScrollTrigger.refresh();
      });
      Proto.focusMain();
    }

    setActive(name);
    routeTitle(name, null);
  }

  /* ── Events ────────────────────────────────────────────────── */

  function bind() {
    menuBtn.addEventListener("click", function () {
      setMenu(!menuOpen, { returnFocus: true });
    });

    menuEl.addEventListener("click", function (event) {
      var link = event.target.closest("a");
      if (!link) return;
      if (!link.hasAttribute("data-chapter")) setMenu(false, { returnFocus: false });
    });

    document.addEventListener("click", function (event) {
      var link = event.target.closest("a[data-chapter]");
      if (!link || modalOpen) return;

      event.preventDefault();
      var name = link.getAttribute("data-chapter");
      closeMenu(false);

      if (location.hash === "#/" + name) scrollToChapter(name, false);
      else Proto.go(name);
    });

    closeBtn.addEventListener("click", requestCloseModal);
    scrimEl.addEventListener("click", requestCloseModal);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (menuOpen) {
          event.preventDefault();
          setMenu(false, { returnFocus: true });
          return;
        }
        if (modalOpen) {
          event.preventDefault();
          requestCloseModal();
          return;
        }
        return;
      }

      if (event.key === "Tab" && modalOpen) {
        var focusables = qsa("a[href], button:not([disabled])", sheetEl);
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];

        if (event.shiftKey && (document.activeElement === first || !sheetEl.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    if (workGrid) {
      workGrid.addEventListener("click", function (event) {
        var trigger = event.target.closest("[data-project]");
        if (!trigger) return;
        lastFocused = trigger;
        Proto.go("work", trigger.getAttribute("data-project"));
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 860 && menuOpen) setMenu(false, { returnFocus: false });
      onScroll();
    });

    qs(".skip-link").addEventListener("click", function (event) {
      event.preventDefault();
      closeMenu(false);
      Proto.focusMain();
    });

    window.addEventListener("load", function () {
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
      onScroll();
    });
  }

  /* ── Init ──────────────────────────────────────────────────── */

  function init() {
    renderHeader();
    renderHero();
    renderAbout();
    renderWork();
    renderContact();
    renderFooter();

    initLenis();
    initMotion();
    bind();
    updateProgress();
    updateSpy();

    Proto.onChange(handleRoute);
    Proto.start();
  }

  init();
})();
