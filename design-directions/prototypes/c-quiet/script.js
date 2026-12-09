/* Direction C — Quiet side
   Hash-routed views rendered from window.SITE, a mobile sidebar drawer,
   and an accessible project sheet. GSAP handles route and sheet motion;
   prefers-reduced-motion swaps content instantly. */

(function () {
  "use strict";

  var SITE = window.SITE;
  var Proto = window.Proto;

  if (!SITE || !Proto) return;

  var qs = Proto.qs;
  var qsa = Proto.qsa;
  var motion = window.gsap || null;

  var views = {
    about: qs('[data-view="about"]'),
    work: qs('[data-view="work"]'),
    contact: qs('[data-view="contact"]')
  };

  var els = {
    sidebar: qs("#sidebar"),
    backdrop: qs("#drawer-backdrop"),
    menuBtn: qs("#menu-btn"),
    sideClose: qs("#side-close"),
    sideNav: qs("#side-nav"),
    sideLinks: qs("#side-links"),
    sideFoot: qs("#side-foot"),
    barBrand: qs("#bar-brand"),
    crumb: qs("#crumb"),
    workList: qs("#work-list"),
    foot: qs("#foot"),
    sheet: qs("#project-sheet"),
    sheetScrim: qs("#sheet-scrim"),
    sheetClose: qs("#sheet-close"),
    sheetScroll: qs("#sheet-scroll")
  };

  var activeName = null;
  var menuOpen = false;
  var menuTimer = 0;
  var sheetOpen = false;
  var sheetFromHistory = false;
  var sheetProjectId = null;
  var sheetTrigger = null;
  var pendingTrigger = null;

  /* ── small helpers ─────────────────────────────────────────────── */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function labelFor(name) {
    var found = "About";
    (SITE.nav || []).forEach(function (item) {
      if (item.id === name) found = item.label;
    });
    return found;
  }

  function isExternal(url) {
    return !!url && url.indexOf("mailto:") !== 0 && url.indexOf("http") === 0;
  }

  function externalAttrs(url) {
    return isExternal(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (error) {
      return "";
    }
  }

  function year() {
    return new Date().getFullYear();
  }

  function syncLock() {
    document.body.classList.toggle("is-locked", sheetOpen || menuOpen);
  }

  function updateTitle() {
    var project = sheetOpen && sheetProjectId ? Proto.project(sheetProjectId) : null;
    document.title = project
      ? project.title + " — " + SITE.name
      : SITE.name + " — " + labelFor(activeName || "about");
  }

  /* ── rendering ─────────────────────────────────────────────────── */

  function renderSidebar() {
    qs("#side-name").textContent = SITE.name;
    qs("#side-role").textContent = SITE.role;
    els.barBrand.textContent = SITE.name;
    qs("#bar-place").textContent = SITE.location + " · " + SITE.remote;
    qs("#bar-status").textContent = SITE.availability;

    els.sideNav.innerHTML = (SITE.nav || [])
      .map(function (item, index) {
        return (
          '<a class="side-nav__link" href="#/' + esc(item.id) + '" data-route="' + esc(item.id) + '">' +
          '<span class="side-nav__num" aria-hidden="true">' + pad2(index + 1) + "</span>" +
          '<span class="side-nav__label">' + esc(item.label) + "</span>" +
          "</a>"
        );
      })
      .join("");

    var profiles = [
      { label: "LinkedIn", url: SITE.links.linkedin },
      { label: "GitHub", url: SITE.links.github }
    ];

    els.sideLinks.innerHTML = profiles
      .map(function (profile) {
        return (
          '<a class="side-link" href="' + esc(profile.url) + '"' + externalAttrs(profile.url) + ">" +
          '<span class="side-link__label">' + esc(profile.label) + "</span>" +
          '<span class="side-link__meta" aria-hidden="true">↗</span>' +
          (isExternal(profile.url) ? '<span class="sr-only"> (opens in a new tab)</span>' : "") +
          "</a>"
        );
      })
      .join("");

    els.sideFoot.innerHTML =
      '<p class="side-foot__status"><span class="dot" aria-hidden="true"></span>' +
      esc(SITE.availability) +
      "</p>" +
      '<p class="side-foot__meta">' + esc(SITE.location) + " · " + esc(SITE.remote) + "</p>" +
      '<a class="side-foot__mail" href="mailto:' + esc(SITE.links.email) + '">' + esc(SITE.links.email) + "</a>" +
      '<p class="side-foot__fine">© ' + year() + " " + esc(SITE.name) + "</p>";
  }

  function renderAbout() {
    qs("#about-summary").textContent = SITE.summary;
    qs("#about-quote").textContent = SITE.quote;
    qs("#about-approach").textContent = SITE.approach;

    qs("#about-bio").innerHTML = (SITE.bio || [])
      .map(function (text) {
        return "<p>" + esc(text) + "</p>";
      })
      .join("");

    qs("#about-highlights").innerHTML = (SITE.highlights || [])
      .map(function (item) {
        return (
          '<li class="marks__item">' +
          '<span class="marks__num" aria-hidden="true">' + esc(item.num) + "</span>" +
          "<div>" +
          '<h3 class="marks__title">' + esc(item.title) + "</h3>" +
          '<p class="marks__role">' + esc(item.role) + "</p>" +
          '<p class="marks__summary">' + esc(item.summary) + "</p>" +
          "</div></li>"
        );
      })
      .join("");

    qs("#about-tools").innerHTML = (SITE.tools || [])
      .map(function (group) {
        var items = (group.items || [])
          .map(function (item) {
            return "<span>" + esc(item) + "</span>";
          })
          .join("");
        return (
          '<div class="tools__group">' +
          '<dt class="tools__label">' + esc(group.label) + "</dt>" +
          '<dd class="tools__items">' + items + "</dd>" +
          "</div>"
        );
      })
      .join("");
  }

  function renderWork() {
    els.workList.innerHTML = (SITE.work || [])
      .map(function (project, index) {
        return (
          '<li class="work" data-project="' + esc(project.id) + '">' +
          '<span class="work__num" aria-hidden="true">' + pad2(index + 1) + "</span>" +
          '<div class="work__main">' +
          '<h2 class="work__title">' +
          '<button class="work__btn" type="button" aria-haspopup="dialog">' +
          esc(project.title) +
          "</button></h2>" +
          '<p class="work__short">' + esc(project.short) + "</p>" +
          '<p class="work__stack">' + esc((project.stack || []).join(" · ")) + "</p>" +
          "</div>" +
          '<span class="work__arrow" aria-hidden="true">↗</span>' +
          "</li>"
        );
      })
      .join("");
  }

  function renderContact() {
    qs("#contact-note").textContent =
      "The fastest way to reach me is email: I read everything and reply to most of it. If you are building something that has to hold up under real use, I would like to hear about it.";

    qs("#contact-status").textContent = SITE.availability;
    qs("#contact-detail").textContent = SITE.location + " · " + SITE.remote;

    var mail = qs("#contact-mail");
    mail.href = "mailto:" + SITE.links.email;
    qs("#mail-addr").textContent = SITE.links.email;

    var channels = [
      { label: "LinkedIn", url: SITE.links.linkedin },
      { label: "GitHub", url: SITE.links.github }
    ];

    qs("#contact-links").innerHTML = channels
      .map(function (channel) {
        return (
          "<li>" +
          '<a class="contact-link" href="' + esc(channel.url) + '"' + externalAttrs(channel.url) + ">" +
          '<span class="contact-link__label">' + esc(channel.label) +
          '<span aria-hidden="true">↗</span></span>' +
          '<span class="contact-link__meta">' + esc(hostOf(channel.url)) + "</span>" +
          (isExternal(channel.url) ? '<span class="sr-only"> (opens in a new tab)</span>' : "") +
          "</a></li>"
        );
      })
      .join("");
  }

  function renderFooter() {
    var links = [
      { label: "Email", url: "mailto:" + SITE.links.email },
      { label: "LinkedIn", url: SITE.links.linkedin },
      { label: "GitHub", url: SITE.links.github }
    ];

    els.foot.innerHTML =
      '<div class="footer__top">' +
      '<div class="footer__id">' +
      '<p class="footer__name">' + esc(SITE.name) + "</p>" +
      '<p class="footer__role">' + esc(SITE.role) + "</p>" +
      '<p class="footer__note">' + esc(SITE.footer) + "</p>" +
      "</div>" +
      '<ul class="footer__links">' +
      links
        .map(function (link) {
          var arrow = link.url.indexOf("mailto:") === 0 ? "→" : "↗";
          return (
            "<li>" +
            '<a class="footer__link" href="' + esc(link.url) + '"' + externalAttrs(link.url) + ">" +
            esc(link.label) +
            '<span aria-hidden="true">' + arrow + "</span>" +
            (isExternal(link.url) ? '<span class="sr-only"> (opens in a new tab)</span>' : "") +
            "</a></li>"
          );
        })
        .join("") +
      "</ul></div>" +
      '<p class="footer__fine"><span>© ' + year() + " " + esc(SITE.name) + "</span>" +
      "<span>" + esc(SITE.location) + " · " + esc(SITE.remote) + "</span></p>";
  }

  /* ── view transitions ──────────────────────────────────────────── */

  function showView(name) {
    var next = views[name];
    if (!next) return;

    var previous = activeName ? views[activeName] : null;

    if (previous && previous !== next) {
      if (motion) {
        motion.killTweensOf(previous);
        motion.set(previous, { clearProps: "opacity,transform" });
      }
      previous.hidden = true;
    }

    next.hidden = false;
    window.scrollTo(0, 0);

    if (!motion || Proto.reduced()) {
      if (motion) motion.set(next, { clearProps: "opacity,transform" });
      return;
    }

    motion.killTweensOf(next);
    motion.fromTo(
      next,
      { opacity: 0, y: 10 },
      {
        opacity: 1,
        y: 0,
        duration: 0.28,
        ease: "power2.out",
        onComplete: function () {
          motion.set(next, { clearProps: "opacity,transform" });
        }
      }
    );
  }

  /* ── project sheet ─────────────────────────────────────────────── */

  function fillSheet(project) {
    var projects = SITE.work || [];
    var index = -1;

    projects.forEach(function (item, i) {
      if (item.id === project.id) index = i;
    });
    if (index < 0) index = 0;

    qs("#sheet-kicker").textContent =
      "Case study — " + pad2(index + 1) + " / " + pad2(projects.length);
    qs("#sheet-title").textContent = project.title;
    qs("#sheet-short").textContent = project.short;

    qs("#sheet-chips").innerHTML = (project.stack || [])
      .map(function (item) {
        return "<li>" + esc(item) + "</li>";
      })
      .join("");

    qs("#sheet-body").innerHTML = "<p>" + esc(project.body) + "</p>";

    var link = qs("#sheet-link");
    if (project.url) {
      link.href = project.url;
      link.hidden = false;
    } else {
      link.removeAttribute("href");
      link.hidden = true;
    }
  }

  function openSheet(project, options) {
    options = options || {};

    fillSheet(project);
    sheetProjectId = project.id;
    sheetFromHistory = !!options.fromHistory;
    if (options.trigger) sheetTrigger = options.trigger;

    sheetOpen = true;
    els.sheetScrim.hidden = false;
    els.sheet.hidden = false;
    syncLock();
    if (els.sheetScroll) els.sheetScroll.scrollTop = 0;

    if (!motion || Proto.reduced()) {
      if (motion) {
        motion.set([els.sheet, els.sheetScrim], { clearProps: "opacity,transform" });
      }
      els.sheetScrim.style.opacity = "1";
    } else {
      motion.killTweensOf([els.sheet, els.sheetScrim]);
      motion.fromTo(
        els.sheetScrim,
        { opacity: 0 },
        { opacity: 1, duration: 0.26, ease: "power1.out" }
      );
      motion.fromTo(
        els.sheet,
        { opacity: 0, x: 34 },
        { opacity: 1, x: 0, duration: 0.28, ease: "power2.out" }
      );
    }

    updateTitle();
    els.sheetClose.focus({ preventScroll: true });
  }

  function closeSheet(options) {
    options = options || {};
    if (!sheetOpen) return;

    var restore = options.restore !== false;
    var trigger = sheetTrigger;

    sheetOpen = false;
    sheetProjectId = null;
    sheetFromHistory = false;
    sheetTrigger = null;

    var finish = function () {
      els.sheet.hidden = true;
      els.sheetScrim.hidden = true;
      if (motion) motion.set([els.sheet, els.sheetScrim], { clearProps: "opacity,transform" });
      els.sheetScrim.style.opacity = "";
      syncLock();
    };

    if (!motion || Proto.reduced()) {
      finish();
    } else {
      motion.killTweensOf([els.sheet, els.sheetScrim]);
      motion.to(els.sheet, { opacity: 0, x: 26, duration: 0.24, ease: "power1.in" });
      motion.to(els.sheetScrim, {
        opacity: 0,
        duration: 0.24,
        ease: "power1.in",
        onComplete: finish
      });
    }

    updateTitle();

    if (restore) {
      if (trigger && document.documentElement.contains(trigger)) {
        trigger.focus({ preventScroll: true });
      } else {
        Proto.focusMain();
      }
    }
  }

  function requestCloseSheet() {
    if (!sheetOpen) return;

    var viaHistory = sheetFromHistory;
    closeSheet({ restore: true });

    if (viaHistory) {
      history.back();
    } else {
      history.replaceState(null, "", "#/work");
    }
  }

  /* ── mobile sidebar drawer ─────────────────────────────────────── */

  function openMenu() {
    if (menuOpen) return;

    menuOpen = true;
    syncLock();
    window.clearTimeout(menuTimer);

    els.backdrop.hidden = false;
    void els.backdrop.offsetWidth;
    els.backdrop.classList.add("is-open");
    els.sidebar.classList.add("is-open");
    els.menuBtn.setAttribute("aria-expanded", "true");
    els.menuBtn.setAttribute("aria-label", "Close menu");

    var first = els.sideNav.querySelector("a");
    menuTimer = window.setTimeout(function () {
      if (menuOpen && first) first.focus({ preventScroll: true });
    }, 60);
  }

  function closeMenu(restoreFocus) {
    if (!menuOpen) return;

    menuOpen = false;
    syncLock();
    window.clearTimeout(menuTimer);

    els.sidebar.classList.remove("is-open");
    els.menuBtn.setAttribute("aria-expanded", "false");
    els.menuBtn.setAttribute("aria-label", "Open menu");
    els.backdrop.classList.remove("is-open");

    if (restoreFocus) els.menuBtn.focus({ preventScroll: true });

    var hide = function () {
      if (!menuOpen) els.backdrop.hidden = true;
    };

    if (Proto.reduced()) {
      hide();
    } else {
      menuTimer = window.setTimeout(hide, 260);
    }
  }

  /* ── focus trap ────────────────────────────────────────────────── */

  function trapTab(event, container) {
    var nodes = qsa(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      container
    ).filter(function (element) {
      return element.getClientRects().length > 0;
    });

    if (!nodes.length) return;

    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    var active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !container.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !container.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ── routing ───────────────────────────────────────────────────── */

  function onRoute(route, previous) {
    var isFirst = !previous;
    var name = route.name;
    var project = route.id ? Proto.project(route.id) : null;
    var nameChanged = name !== activeName;

    if (nameChanged) {
      showView(name);
      activeName = name;
      els.crumb.textContent = labelFor(name);
      updateTitle();
      if (!isFirst) Proto.focusMain();
    }

    if (name === "work" && project) {
      if (!sheetOpen || sheetProjectId !== project.id) {
        openSheet(project, { fromHistory: !isFirst, trigger: pendingTrigger });
      }
      pendingTrigger = null;
    } else {
      if (sheetOpen) closeSheet({ restore: !nameChanged });
      if (name === "work" && route.id && !project) {
        history.replaceState(null, "", "#/work");
      }
    }
  }

  /* ── events ────────────────────────────────────────────────────── */

  function bindEvents() {
    els.menuBtn.addEventListener("click", function () {
      if (menuOpen) closeMenu(true);
      else openMenu();
    });

    els.sideClose.addEventListener("click", function () {
      closeMenu(true);
    });

    els.backdrop.addEventListener("click", function () {
      closeMenu(true);
    });

    els.sideNav.addEventListener("click", function () {
      if (menuOpen) closeMenu(true);
    });

    els.sideLinks.addEventListener("click", function () {
      if (menuOpen) closeMenu(true);
    });

    els.sheetClose.addEventListener("click", requestCloseSheet);
    els.sheetScrim.addEventListener("click", requestCloseSheet);

    els.workList.addEventListener("click", function (event) {
      var row = event.target.closest ? event.target.closest(".work") : null;
      if (!row) return;
      var button = row.querySelector(".work__btn");
      if (!button) return;
      event.preventDefault();
      pendingTrigger = button;
      Proto.go("work", row.getAttribute("data-project"));
    });

    var skip = qs(".skip-link");
    if (skip) {
      skip.addEventListener("click", function (event) {
        event.preventDefault();
        Proto.focusMain();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (sheetOpen) {
          event.preventDefault();
          requestCloseSheet();
          return;
        }
        if (menuOpen) {
          event.preventDefault();
          closeMenu(true);
          return;
        }
      }

      if (event.key === "Tab") {
        if (sheetOpen) trapTab(event, els.sheet);
        else if (menuOpen) trapTab(event, els.sidebar);
      }
    });

    var desktop = window.matchMedia("(min-width: 761px)");
    var onChange = function (event) {
      if (event.matches && menuOpen) closeMenu(false);
    };
    if (desktop.addEventListener) desktop.addEventListener("change", onChange);
    else if (desktop.addListener) desktop.addListener(onChange);
  }

  /* ── init ──────────────────────────────────────────────────────── */

  function init() {
    renderSidebar();
    renderAbout();
    renderWork();
    renderContact();
    renderFooter();
    updateTitle();
    bindEvents();
    Proto.onChange(onRoute);
    Proto.start();
  }

  Proto.ready(init);
})();
