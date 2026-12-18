/* E — Dossier
   Index rail, engineering sheet, dense work table, inline accordion.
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
  var booted = false;

  var menu = document.getElementById("mnav");
  var menuToggle = qs(".mbar__toggle");

  var openId = null;
  var lastTrigger = null;

  var ORDER = ["about", "work", "toolkit", "contact"];
  var LABELS = { about: "About", work: "Portfolio", toolkit: "Toolkit", contact: "Contact" };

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
        return project.title + " — Portfolio — " + SITE.name;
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

  function findLinks(includeEmail) {
    var rows =
      '<div><dt>Portfolio</dt><dd><a href="#/work">View my portfolio</a></dd></div>';

    if (includeEmail) {
      rows +=
        '<div><dt>Email</dt><dd><a href="mailto:' + esc(SITE.links.email) + '">' +
        esc(SITE.links.email) + "</a></dd></div>";
    }

    rows +=
      '<div><dt>LinkedIn</dt><dd><a href="' + esc(SITE.links.linkedin) +
      '" target="_blank" rel="noopener noreferrer">LinkedIn</a></dd></div>' +
      '<div><dt>GitHub</dt><dd><a href="' + esc(SITE.links.github) +
      '" target="_blank" rel="noopener noreferrer">GitHub</a></dd></div>';

    return '<dl class="contact-list" data-enter>' + rows + "</dl>";
  }

  var templates = {};

templates.about = function () {
    var bio = (SITE.bioHtml || [])
      .map(function (paragraph) {
        return "<p>" + paragraph + "</p>";
      })
      .join("");

    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">01 / About</p>' +
        '<p class="view-head__meta">' + esc(SITE.name) + "</p>" +
      "</div>" +
      "<h1 class=\"dossier-h1\" data-enter>Hi, I'm Kwabena</h1>" +
      '<p class="about__summary" data-enter>' + esc(SITE.summary) + "</p>" +
      '<div class="section-head" data-enter>' +
        '<span class="section-head__num">02</span>' +
        '<span class="section-head__title">A bit about me</span>' +
        '<span class="section-head__rule"></span>' +
      "</div>" +
      '<div class="about__bio-grid" data-enter>' + bio + "</div>" +
      '<div class="section-head" data-enter>' +
        '<span class="section-head__num">03</span>' +
        '<span class="section-head__title">Find me</span>' +
        '<span class="section-head__rule"></span>' +
      "</div>" +
      findLinks(false)
    );
  };

templates.work = function () {
    var rows = SITE.work
      .map(function (project, index) {
        var id = esc(project.id);
        var panel =
          '<tr class="acc-row" id="project-' + id + '" data-acc="' + id + '" hidden>' +
            '<td colspan="4">' +
              '<div class="acc__wrap">' +
                '<div class="acc">' +
                  '<p class="acc__body">' + esc(project.body) + "</p>" +
                  (project.url
                    ? '<a class="acc__link" href="' + esc(project.url) +
                      '" target="_blank" rel="noopener noreferrer">Visit site ' +
                      '<span aria-hidden="true">↗</span></a>'
                    : "") +
                "</div>" +
              "</div>" +
            "</td>" +
          "</tr>";

        return (
          '<tr class="work-row" data-id="' + id + '">' +
            '<td class="work-row__num">' + pad(index + 1) + "</td>" +
            '<td class="work-row__project">' +
              '<button class="work-row__open" type="button" data-open="' + id +
                '" aria-controls="project-' + id + '" aria-expanded="false">' +
                '<span class="work-row__title">' + esc(project.title) + "</span>" +
              "</button>" +
            "</td>" +
            '<td class="work-row__stack">' + esc(project.stack.join(" · ")) + "</td>" +
            '<td class="work-row__arrow" aria-hidden="true"><span class="work-row__plus">+</span></td>' +
          "</tr>" +
          panel
        );
      })
      .join("");

    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">02 / Portfolio</p>' +
        '<p class="view-head__meta">' + SITE.work.length + " projects</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Portfolio</h1>' +
      '<p class="work__lede" data-enter>' + esc(SITE.workLead) + "</p>" +
      '<div class="work-table-wrap" data-enter>' +
        '<table class="work-table">' +
          '<caption class="sr-only">Projects</caption>' +
          "<thead><tr>" +
            '<th scope="col">No.</th>' +
            '<th scope="col">Project</th>' +
            '<th scope="col">Stack</th>' +
            '<th scope="col"><span class="sr-only">Expand</span></th>' +
          "</tr></thead>" +
          "<tbody>" + rows + "</tbody>" +
        "</table>" +
      "</div>" +
      '<p class="work__hint">Select a project to expand.</p>'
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
        '<p class="view-head__meta">' + SITE.tools.length + " groups</p>" +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Tools I reach for</h1>' +
      '<p class="work__lede" data-enter>' + esc(SITE.toolsLead) + "</p>" +
      '<ol class="kit-list">' + groups + "</ol>"
    );
  };

templates.contact = function () {
    return (
      '<div class="view-head" data-enter>' +
        '<p class="micro">04 / Contact</p>' +
      "</div>" +
      '<h1 class="dossier-h1" data-enter>Find me</h1>' +
      findLinks(true)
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
          "<span>" + esc(SITE.role) + "</span></p>" +
        '<nav class="foot__links" aria-label="Elsewhere">' +
          '<a href="mailto:' + esc(SITE.links.email) + '">Email</a>' +
          '<a href="' + esc(SITE.links.linkedin) + '" target="_blank" rel="noopener noreferrer">LinkedIn</a>' +
          '<a href="' + esc(SITE.links.github) + '" target="_blank" rel="noopener noreferrer">GitHub</a>' +
        "</nav>" +
        '<p class="foot__note">' + esc(SITE.footer) + "</p>" +
      "</div>";
  }

  /* ── transitions ─────────────────────────────────────────────── */

  function animateView(view) {
    if (!view || !gsap || reduced()) {
      return;
    }

    var enters = qsa("[data-enter]", view);

    gsap.killTweensOf(enters);

    if (enters.length) {
      gsap.fromTo(
        enters,
        { opacity: 0.4, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.18,
          ease: "power2.out",
          stagger: 0.012,
          clearProps: "opacity,transform"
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
    if (views[name]) {
      views[name].scrollTop = 0;
    }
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

  /* ── work accordion ─────────────────────────────────────────── */

  function rowButton(id) {
    if (!views.work) {
      return null;
    }
    return qs('.work-row[data-id="' + id + '"] .work-row__open', views.work);
  }

  function accRow(id) {
    if (!views.work) {
      return null;
    }
    return qs('.acc-row[data-acc="' + id + '"]', views.work);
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

  function closeOther(id) {
    var row = accRow(id);
    if (!row) {
      return;
    }

    var wrap = qs(".acc__wrap", row);
    var button = qs(".work-row__open", row);
    row.classList.remove("is-active");
    row.classList.remove("is-open");
    if (button) {
      button.setAttribute("aria-expanded", "false");
    }

    function done() {
      row.hidden = true;
      if (wrap) {
        wrap.style.height = "";
        wrap.style.opacity = "";
      }
    }

    if (!wrap || !gsap || reduced()) {
      done();
      return;
    }

    gsap.killTweensOf(wrap);
    gsap.to(wrap, {
      height: 0,
      opacity: 0,
      duration: 0.26,
      ease: "power2.in",
      onComplete: done
    });
  }

  function revealRow(row) {
    var view = row.closest(".view");
    if (!view) {
      return;
    }

    var wrap = qs(".acc__wrap", row);
    var vr = view.getBoundingClientRect();
    var rr = row.getBoundingClientRect();
    var panel = wrap ? wrap.scrollHeight : 0;

    if (rr.bottom + panel <= vr.bottom - 8) {
      return;
    }

    row.scrollIntoView({
      block: "center",
      behavior: reduced() ? "auto" : "smooth"
    });
  }

  function openAccordion(id, trigger) {
    var row = accRow(id);
    if (!row) {
      return;
    }

    var switching = !!openId && openId !== id;
    if (switching) {
      closeOther(openId);
    }

    var wrap = qs(".acc__wrap", row);
    lastTrigger = trigger || rowButton(id) || lastTrigger;
    openId = id;
    setRowActive(id);
    row.hidden = false;
    row.classList.add("is-open");

    if (!wrap) {
      return;
    }

    wrap.style.height = "0px";
    if (!gsap || reduced()) {
      wrap.style.height = "auto";
      wrap.style.opacity = "1";
      return;
    }

    gsap.killTweensOf(wrap);
    var height = wrap.scrollHeight;
    gsap.fromTo(
      wrap,
      { height: 0, opacity: 0 },
      {
        height: height,
        opacity: 1,
        duration: 0.34,
        ease: "power3.out",
        onComplete: function () {
          wrap.style.height = "auto";
        }
      }
    );

    if (switching) {
      window.setTimeout(function () {
        revealRow(row);
      }, 300);
    } else {
      revealRow(row);
    }
  }

  function closeAccordion(options) {
    options = options || {};
    if (!openId) {
      return;
    }

    var id = openId;
    var row = accRow(id);
    var wrap = row ? qs(".acc__wrap", row) : null;
    var trigger = lastTrigger;

    openId = null;
    setRowActive(null);

    if (!row || !wrap) {
      return;
    }

    row.classList.remove("is-open");

    function finish() {
      if (openId) {
        return;
      }
      row.hidden = true;
      wrap.style.height = "";
      wrap.style.opacity = "";
      if (options.focus !== false && trigger) {
        trigger.focus();
      }
    }

    if (options.immediate || !gsap || reduced()) {
      finish();
      return;
    }

    gsap.killTweensOf(wrap);
    gsap.to(wrap, {
      height: 0,
      opacity: 0,
      duration: 0.26,
      ease: "power2.in",
      onComplete: finish
    });
  }

  function selectProject(id, trigger) {
    if (openId === id) {
      closeAccordion({ focus: true });
      return;
    }
    openAccordion(id, trigger);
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
    var viewChanged = name !== currentView;

    if (viewChanged) {
      if (openId) {
        closeAccordion({ immediate: true, focus: false });
      }
      if (menu && !menu.hidden) {
        setMenu(false);
      }
      showView(name);
      setRail(name);
      document.title = titleFor(name, null);
      if (booted && Proto.focusMain) {
        Proto.focusMain();
      }
    } else {
      document.title = titleFor(name, null);
    }

    booted = true;
  }

  /* ── events ──────────────────────────────────────────────────── */

  function wire() {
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

      if (event.key === "Escape") {
        if (openId) {
          event.preventDefault();
          closeAccordion({ focus: true });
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
    qsa("[data-view]").forEach(function (section) {
      var name = section.getAttribute("data-view");
      if (!templates[name]) {
        return;
      }
      section.innerHTML = templates[name]();
      views[name] = section;
      var head = section.querySelector(".view-head");
      var pageTitle = section.querySelector(".dossier-h1");
      if (head && pageTitle) {
        var top = document.createElement("div");
        top.className = "view-top";
        head.parentNode.insertBefore(top, head);
        top.appendChild(head);
        top.appendChild(pageTitle);
      }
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
        if (openId) {
          closeAccordion({ focus: false });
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
