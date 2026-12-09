/* E — Dossier
   Index rail, engineering sheet, dense work table, detail drawer.
   Content from window.SITE, hash routing via Proto (toolkit is an extra view). */

(function () {
  "use strict";

  var SITE = window.SITE;
  var Proto = window.Proto;
  var gsap = window.gsap;

  if (!SITE || !Proto) {
    return;
  }

  var qs = Proto.qs;
  var qsa = Proto.qsa;
  var reduced = Proto.reduced;

  var views = {};
  var currentView = null;
  var currentRouteId = null;
  var booted = false;

  var drawer = document.getElementById("drawer");
  var drawerPanel = qs(".drawer__panel", drawer);
  var drawerScrim = qs(".drawer__scrim", drawer);
  var drawerScroll = qs(".drawer__scroll", drawer);
  var drawerTitle = document.getElementById("drawer-title");
  var drawerShort = document.getElementById("drawer-short");
  var drawerStack = document.getElementById("drawer-stack");
  var drawerBody = document.getElementById("drawer-body");
  var drawerLink = document.getElementById("drawer-link");
  var drawerLabel = document.getElementById("drawer-label");
  var frame = document.getElementById("frame");
  var menu = document.getElementById("mnav");
  var menuToggle = qs(".mbar__toggle");
  var scanline = document.getElementById("scanline");

  var drawerOpen = false;
  var openId = null;
  var lastTrigger = null;

  var ORDER = ["about", "work", "toolkit", "contact"];
  var LABELS = { about: "About", work: "Work", toolkit: "Toolkit", contact: "Contact" };

  /* ── helpers ─────────────────────────────────────────────────── */

  function esc(value) {
    return String(value === undefined || value === null ? "" : value).replace(
      /[&<>"']/g,
      function (character) {
        return {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;"
        }[character];
      }
    );
  }

  function pad(number) {
    return number < 10 ? "0" + number : String(number);
  }

  function projectById(id) {
    var found = null;
    SITE.work.forEach(function (project) {
      if (project.id === id) {
        found = project;
      }
    });
    return found;
  }

  function projectIndex(id) {
    var index = -1;
    SITE.work.forEach(function (project, position) {
      if (project.id === id) {
        index = position;
      }
    });
    return index;
  }

  function setHash(path) {
    var hash = "#" + path;
    if (window.location.hash === hash) {
      return;
    }
    try {
      window.history.pushState(null, "", hash);
    } catch (error) {
      window.location.hash = path;
    }
  }

  function rawRoute() {
    var raw = (window.location.hash || "").replace(/^#\/?/, "");
    var parts = raw.split("/").filter(Boolean);
    var name = parts[0];

    if (name === "work") {
      return { name: "work", id: parts[1] || null };
    }
    if (name === "toolkit" || name === "contact") {
      return { name: name, id: null };
    }
    return { name: "about", id: null };
  }

  function titleFor(name, id) {
    if (name === "work" && id) {
      var project = projectById(id);
      if (project) {
        return project.title + " — Work — " + SITE.name;
      }
    }
    return (LABELS[name] || "About") + " — " + SITE.name;
  }

  function fillSite(root) {
    var values = {
      name: SITE.name,
      role: SITE.role,
      location: SITE.location,
      availability: SITE.availability,
      remote: SITE.remote,
      email: SITE.links.email
    };
    qsa("[data-site]", root || document).forEach(function (element) {
      var key = element.getAttribute("data-site");
      if (values[key] !== undefined && values[key] !== "") {
        element.textContent = values[key];
      }
    });
  }

  /* ── templates ───────────────────────────────────────────────── */

  var templates = {};

  templates.about = function () {
    var bio = SITE.bio
      .map(function (paragraph) {
        return "<p>" + esc(paragraph) + "</p>";
      })
      .join("");

    var highlights = SITE.highlights
      .map(function (highlight) {
        return (
          '<li class="highlight-row">' +
            '<span class="highlight-row__num">' + esc(highlight.num) + "</span>" +
            "<div>" +
              "<h3>" + esc(highlight.title) + "</h3>" +
              '<p class="highlight-row__role">' + esc(highlight.role) + "</p>" +
            "</div>" +
            '<p class="highlight-row__summary">' + esc(highlight.summary) + "</p>" +
          "</li>"
        );
      })
      .join("");

    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">01 / About</p>' +
        '<p class="view-head__meta">' + esc(SITE.name) + "<br>" + esc(SITE.location) + "</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Full-stack engineer,<br><em>end to end.</em></h1>' +
      '<p class="about__summary" data-enter>' + esc(SITE.summary) + "</p>" +
      '<dl class="about__meta" data-enter>' +
        "<div><dt>Based</dt><dd>" + esc(SITE.location) + "</dd></div>" +
        "<div><dt>Discipline</dt><dd>" + esc(SITE.role) + "</dd></div>" +
        "<div><dt>Availability</dt><dd>" + esc(SITE.availability) + "</dd></div>" +
        "<div><dt>Time zone</dt><dd>" + esc(SITE.remote) + "</dd></div>" +
      "</dl>" +
      '<div class="section-head" data-enter>' +
        '<span class="section-head__num">02</span>' +
        '<span class="section-head__title">Field notes</span>' +
        '<span class="section-head__rule"></span>' +
      "</div>" +
      '<div class="about__bio-grid" data-enter>' + bio + "</div>" +
      '<div class="section-head" data-enter>' +
        '<span class="section-head__num">03</span>' +
        '<span class="section-head__title">Selected highlights</span>' +
        '<span class="section-head__rule"></span>' +
      "</div>" +
      '<ol class="highlight-list">' + highlights + "</ol>" +
      '<div class="about__approach" data-enter>' +
        '<p class="about__quote">' + esc(SITE.quote) + "</p>" +
        "<p>" + esc(SITE.approach) + "</p>" +
      "</div>"
    );
  };

  templates.work = function () {
    var rows = SITE.work
      .map(function (project, index) {
        return (
          '<tr class="work-row" data-id="' + esc(project.id) + '">' +
            '<td class="work-row__num">' + pad(index + 1) + "</td>" +
            '<td class="work-row__project">' +
              '<button class="work-row__open" type="button" data-open="' + esc(project.id) +
                '" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false">' +
                '<span class="work-row__title">' + esc(project.title) + "</span>" +
                '<span class="work-row__short">' + esc(project.short) + "</span>" +
              "</button>" +
            "</td>" +
            '<td class="work-row__stack">' + esc(project.stack.join(" · ")) + "</td>" +
            '<td class="work-row__arrow" aria-hidden="true">↗</td>' +
          "</tr>"
        );
      })
      .join("");

    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">02 / Work</p>' +
        '<p class="view-head__meta">' + SITE.work.length + " projects<br>Selected files</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Selected <em>work.</em></h1>' +
      '<p class="work__lede" data-enter>' + esc(SITE.intro) + "</p>" +
      '<div class="work-table-wrap" data-enter>' +
        '<table class="work-table">' +
          '<caption class="sr-only">Selected work by Kwabena Manu. ' +
            "Each row opens a project file in a dialog.</caption>" +
          "<thead><tr>" +
            '<th scope="col">No.</th>' +
            '<th scope="col">Project</th>' +
            '<th scope="col">Stack</th>' +
            '<th scope="col"><span class="sr-only">Open file</span></th>' +
          "</tr></thead>" +
          "<tbody>" + rows + "</tbody>" +
        "</table>" +
      "</div>" +
      '<p class="work__hint">Select a row to open its file · digits 1–4 change section</p>'
    );
  };

  templates.toolkit = function () {
    var groups = SITE.tools
      .map(function (group, index) {
        return (
          '<li class="kit-row">' +
            '<span class="kit-row__num">' + pad(index + 1) + "</span>" +
            "<h2>" + esc(group.label) + "</h2>" +
            '<p class="kit-row__items">' + esc(group.items.join(" / ")) + "</p>" +
          "</li>"
        );
      })
      .join("");

    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">03 / Toolkit</p>' +
        '<p class="view-head__meta">' + SITE.tools.length + " groups<br>Working vocabulary</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>The <em>kit.</em></h1>' +
      '<p class="work__lede" data-enter>Tools are only as good as the decisions behind them. ' +
        "These are the ones I reach for, and the layers I move between.</p>" +
      '<ol class="kit-list">' + groups + "</ol>" +
      '<p class="kit__note">' + esc(SITE.approach) + "</p>"
    );
  };

  templates.contact = function () {
    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">04 / Contact</p>' +
        '<p class="view-head__meta">' + esc(SITE.availability) + "<br>" + esc(SITE.location) + "</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Open a <em>file.</em></h1>' +
      '<p class="contact__lead" data-enter>' + esc(SITE.availability) + ". Based in " +
        esc(SITE.location) + ", working " + esc(SITE.remote) +
        ". If you are building something serious, email is the fastest route.</p>" +
      '<a class="contact__mail" href="mailto:' + esc(SITE.links.email) + '" data-enter>' +
        esc(SITE.links.email) + "</a>" +
      '<div class="contact__channels">' +
        '<a class="channel" href="mailto:' + esc(SITE.links.email) + '">' +
          '<span class="channel__label">Email</span>' +
          '<span class="channel__value">' + esc(SITE.links.email) + "</span>" +
          '<span class="channel__arrow" aria-hidden="true">↗</span></a>' +
        '<a class="channel" href="' + esc(SITE.links.linkedin) +
          '" target="_blank" rel="noopener noreferrer">' +
          '<span class="channel__label">LinkedIn</span>' +
          '<span class="channel__value">in/kwabena-manu</span>' +
          '<span class="channel__arrow" aria-hidden="true">↗</span></a>' +
        '<a class="channel" href="' + esc(SITE.links.github) +
          '" target="_blank" rel="noopener noreferrer">' +
          '<span class="channel__label">GitHub</span>' +
          '<span class="channel__value">github.com/KManu</span>' +
          '<span class="channel__arrow" aria-hidden="true">↗</span></a>' +
      "</div>" +
      '<dl class="contact__meta">' +
        "<div><dt>Availability</dt><dd>" + esc(SITE.availability) + "</dd></div>" +
        "<div><dt>Location</dt><dd>" + esc(SITE.location) + "</dd></div>" +
        "<div><dt>Base</dt><dd>" + esc(SITE.remote) + "</dd></div>" +
      "</dl>" +
      '<p class="contact__quote">' + esc(SITE.approach) + "</p>"
    );
  };

  function renderFooter() {
    var foot = document.getElementById("site-foot");
    if (!foot) {
      return;
    }

    foot.innerHTML =
      '<div class="foot__inner">' +
        '<p class="foot__brand">' + esc(SITE.name) +
          "<span>" + esc(SITE.role) + " · " + esc(SITE.location) + "</span></p>" +
        '<nav class="foot__links" aria-label="Elsewhere">' +
          '<a href="mailto:' + esc(SITE.links.email) + '">Email</a>' +
          '<a href="' + esc(SITE.links.linkedin) + '" target="_blank" rel="noopener noreferrer">LinkedIn</a>' +
          '<a href="' + esc(SITE.links.github) + '" target="_blank" rel="noopener noreferrer">GitHub</a>' +
        "</nav>" +
        '<p class="foot__note">© ' + new Date().getFullYear() + " " + esc(SITE.name) +
          "<br>" + esc(SITE.footer) + "</p>" +
      "</div>";
  }

  /* ── transitions ─────────────────────────────────────────────── */

  function animateView(view) {
    if (!view || !gsap || reduced()) {
      return;
    }

    var enters = qsa("[data-enter]", view);
    var labels = qsa(".micro, .section-head__title, .view-head__meta", view);

    gsap.killTweensOf(enters.concat(labels));

    if (scanline) {
      gsap.killTweensOf(scanline);
      gsap.fromTo(
        scanline,
        { top: -2, opacity: 0.95 },
        {
          top: window.innerHeight,
          opacity: 0,
          duration: 0.26,
          ease: "none",
          onComplete: function () {
            gsap.set(scanline, { clearProps: "top,opacity" });
          }
        }
      );
    }

    if (enters.length) {
      gsap.fromTo(
        enters,
        { opacity: 0.25, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.24,
          ease: "power2.out",
          stagger: 0.02,
          clearProps: "opacity,transform"
        }
      );
    }

    if (labels.length) {
      gsap.fromTo(
        labels,
        { clipPath: "inset(0 100% 0 0)" },
        {
          clipPath: "inset(0 0% 0 0)",
          duration: 0.26,
          ease: "power2.out",
          stagger: 0.015,
          clearProps: "clipPath"
        }
      );
    }
  }

  /* ── views ───────────────────────────────────────────────────── */

  function showView(name) {
    Object.keys(views).forEach(function (key) {
      views[key].hidden = key !== name;
    });
    currentView = name;
    animateView(views[name]);
  }

  function setRail(name) {
    qsa("[data-rail]").forEach(function (item) {
      var active = item.getAttribute("data-rail") === name;
      item.classList.toggle("is-active", active);
      if (active) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  /* ── drawer ──────────────────────────────────────────────────── */

  function rowButton(id) {
    if (!views.work) {
      return null;
    }
    return qs('.work-row[data-id="' + id + '"] .work-row__open', views.work);
  }

  function setRowActive(id) {
    if (!views.work) {
      return;
    }
    qsa(".work-row", views.work).forEach(function (row) {
      var active = row.getAttribute("data-id") === id;
      row.classList.toggle("is-active", active);
      var button = qs(".work-row__open", row);
      if (button) {
        button.setAttribute("aria-expanded", active ? "true" : "false");
      }
    });
  }

  function fillDrawer(project) {
    var index = projectIndex(project.id);
    drawerLabel.textContent = "PROJECT FILE / " + pad(index + 1) + " OF " + pad(SITE.work.length);
    drawerTitle.textContent = project.title;
    drawerShort.textContent = project.short;
    drawerStack.textContent = project.stack.join(" · ");
    drawerBody.textContent = project.body;

    if (project.url) {
      drawerLink.hidden = false;
      drawerLink.setAttribute("href", project.url);
    } else {
      drawerLink.hidden = true;
      drawerLink.removeAttribute("href");
    }
    if (drawerScroll) {
      drawerScroll.scrollTop = 0;
    }
  }

  function openProject(id, trigger, options) {
    options = options || {};
    var project = projectById(id);
    if (!project) {
      return;
    }

    fillDrawer(project);
    lastTrigger = trigger || rowButton(id) || lastTrigger;
    openId = id;
    currentRouteId = id;
    setRowActive(id);

    if (!drawerOpen) {
      drawerOpen = true;
      drawer.hidden = false;
      frame.inert = true;
      document.body.classList.add("is-drawer");

      gsap.killTweensOf([drawerPanel, drawerScrim]);
      if (reduced() || !gsap) {
        drawerPanel.style.transform = "";
        drawerScrim.style.opacity = "";
      } else {
        gsap.fromTo(
          drawerPanel,
          { x: "100%" },
          { x: "0%", duration: 0.26, ease: "power3.out" }
        );
        gsap.fromTo(
          drawerScrim,
          { opacity: 0 },
          { opacity: 1, duration: 0.2, ease: "none" }
        );
      }

      window.setTimeout(function () {
        if (drawerOpen && drawerPanel) {
          drawerPanel.focus();
        }
      }, 20);
    }

    if (options.push) {
      setHash("/work/" + id);
    }
    document.title = project.title + " — Work — " + SITE.name;
  }

  function closeProject(options) {
    options = options || {};
    if (!drawerOpen) {
      return;
    }

    drawerOpen = false;
    openId = null;
    currentRouteId = null;
    setRowActive(null);

    var trigger = lastTrigger;

    function finish() {
      if (drawerOpen) {
        return;
      }
      drawer.hidden = true;
      frame.inert = false;
      document.body.classList.remove("is-drawer");
      if (options.focus !== false && trigger) {
        trigger.focus();
      }
    }

    if (options.push) {
      setHash("/work");
    }
    document.title = titleFor("work", null);

    if (!gsap || reduced()) {
      finish();
      return;
    }

    gsap.killTweensOf([drawerPanel, drawerScrim]);
    gsap.to(drawerPanel, { x: "100%", duration: 0.22, ease: "power2.in" });
    gsap.to(drawerScrim, {
      opacity: 0,
      duration: 0.18,
      ease: "none",
      onComplete: finish
    });
  }

  function selectProject(id, trigger) {
    if (openId === id) {
      return;
    }
    openProject(id, trigger, { push: true });
  }

  /* ── mobile menu ─────────────────────────────────────────────── */

  function setMenu(open) {
    if (!menu || !menuToggle) {
      return;
    }
    menu.hidden = !open;
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    var label = menuToggle.querySelector("span");
    if (label) {
      label.textContent = open ? "Close" : "Index";
    }
  }

  function closeMenu(focus) {
    if (!menu || menu.hidden) {
      return;
    }
    setMenu(false);
    if (focus && menuToggle) {
      menuToggle.focus();
    }
  }

  /* ── routing ─────────────────────────────────────────────────── */

  function handleRoute() {
    var route = rawRoute();
    var name = route.name;
    var id = name === "work" ? route.id : null;
    var viewChanged = name !== currentView;

    if (viewChanged) {
      if (drawerOpen) {
        closeProject({ focus: false });
      }
      if (menu && !menu.hidden) {
        setMenu(false);
      }
      showView(name);
      setRail(name);
      document.title = titleFor(name, id);
      if (booted && Proto.focusMain) {
        Proto.focusMain();
      }
    } else {
      document.title = titleFor(name, id);
    }

    if (name === "work" && id) {
      if (!drawerOpen || openId !== id) {
        openProject(id, rowButton(id), { push: false });
      }
    } else if (drawerOpen) {
      closeProject({ focus: viewChanged ? false : true });
    }

    currentRouteId = id;
    booted = true;
  }

  /* ── events ──────────────────────────────────────────────────── */

  function wire() {
    if (drawer) {
      qsa("[data-drawer-close]", drawer).forEach(function (control) {
        control.addEventListener("click", function () {
          closeProject({ push: true, focus: true });
        });
      });
    }

    if (menuToggle) {
      menuToggle.addEventListener("click", function () {
        setMenu(menu.hidden);
      });
    }

    if (menu) {
      qsa("a", menu).forEach(function (link) {
        link.addEventListener("click", function () {
          setMenu(false);
        });
      });
    }

    window.addEventListener("resize", function () {
      if (window.innerWidth > 900) {
        closeMenu(false);
      }
    });

    var skip = qs(".skip-link");
    if (skip) {
      skip.addEventListener("click", function (event) {
        event.preventDefault();
        if (Proto.focusMain) {
          Proto.focusMain();
        } else {
          var main = document.getElementById("main");
          if (main) {
            main.focus();
          }
        }
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (drawerOpen && event.key === "Tab" && drawer) {
        var focusables = qsa(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          drawer
        ).filter(function (element) {
          return element.offsetParent !== null;
        });

        if (!focusables.length) {
          event.preventDefault();
          drawerPanel.focus();
          return;
        }

        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        var active = document.activeElement;

        if (event.shiftKey && (active === first || active === drawerPanel)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.key === "Escape") {
        if (drawerOpen) {
          event.preventDefault();
          closeProject({ push: true, focus: true });
        } else if (menu && !menu.hidden) {
          event.preventDefault();
          closeMenu(true);
        }
        return;
      }

      if (event.key >= "1" && event.key <= "4") {
        var target = ORDER[Number(event.key) - 1];
        event.preventDefault();
        if (menu && !menu.hidden) {
          setMenu(false);
        }
        var hash = "#/" + target;
        if (window.location.hash !== hash) {
          window.location.hash = hash;
        }
      }
    });
  }

  /* ── mount ───────────────────────────────────────────────────── */

  function build() {
    fillSite(document);
    var year = document.getElementById("rail-updated");
    if (year) {
      year.textContent = new Date().getFullYear();
    }

    qsa("[data-view]").forEach(function (section) {
      var name = section.getAttribute("data-view");
      if (!templates[name]) {
        return;
      }
      section.innerHTML = templates[name]();
      views[name] = section;
    });

    renderFooter();

    qsa(".work-row", views.work).forEach(function (row) {
      var id = row.getAttribute("data-id");
      var button = qs(".work-row__open", row);
      if (button) {
        button.addEventListener("click", function (event) {
          event.stopPropagation();
          selectProject(id, button);
        });
      }
      row.addEventListener("click", function () {
        selectProject(id, button);
      });
    });

    qsa("[data-rail]").forEach(function (item) {
      item.addEventListener("click", function () {
        if (drawerOpen) {
          closeProject({ focus: false });
        }
      });
    });
  }

  build();
  wire();
  Proto.onChange(handleRoute);
  Proto.start();

  if (!window.location.hash) {
    try {
      window.history.replaceState(null, "", "#/about");
    } catch (error) {
      /* hashless is fine */
    }
  }
})();
