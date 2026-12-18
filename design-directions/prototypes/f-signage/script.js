/* F — Signage
   Three pages, one red, hard edges. Views, work detail route, mobile menu. */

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

  var ORDER = ["about", "work", "contact"];
  var LABELS = { about: "About", work: "Work", contact: "Contact" };

  var views = {};
  var currentView = null;
  var currentId = null;
  var lastDetailId = null;
  var booted = false;

  var main = document.getElementById("main");
  var footer = document.getElementById("site-foot");
  var menu = document.getElementById("mobile-menu");
  var menuToggle = qs(".masthead__menu");
  var menuOpen = false;

  var workList = null;
  var workDetail = null;
  var detailTitle = null;
  var detailShort = null;
  var detailCount = null;
  var detailBody = null;
  var detailStack = null;
  var detailLink = null;
  var detailPrev = null;
  var detailPrevLabel = null;
  var detailNext = null;
  var detailNextLabel = null;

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

  function rawRoute() {
    var raw = (window.location.hash || "").replace(/^#\/?/, "");
    var parts = raw.split("/").filter(Boolean);
    var name = parts[0];

    if (name === "work") {
      return { name: "work", id: parts[1] || null };
    }
    if (name === "contact") {
      return { name: "contact", id: null };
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

    var meta =
      "<div><dt>Based</dt><dd>" + esc(SITE.location) + "</dd></div>" +
      "<div><dt>Discipline</dt><dd>" + esc(SITE.role) + "</dd></div>" +
      "<div><dt>Availability</dt><dd>" + esc(SITE.availability) + "</dd></div>" +
      "<div><dt>Time zone</dt><dd>" + esc(SITE.remote) + "</dd></div>";

    var highlights = SITE.highlights
      .map(function (highlight) {
        return (
          '<li class="highlight">' +
            '<span class="highlight__num">' + esc(highlight.num) + "</span>" +
            "<div>" +
              "<h3>" + esc(highlight.title) + "</h3>" +
              '<p class="highlight__role">' + esc(highlight.role) + "</p>" +
            "</div>" +
            '<p class="highlight__summary">' + esc(highlight.summary) + "</p>" +
          "</li>"
        );
      })
      .join("");

    return (
      '<div class="page-head">' +
        '<p class="page-head__label"><span aria-hidden="true">01</span> About</p>' +
        '<h1 class="page-title" id="about-title">Full-stack<br>engineer.<br><em>End to end.</em></h1>' +
        '<span class="numeral" aria-hidden="true">01</span>' +
      "</div>" +
      '<div class="about-grid">' +
        '<div class="about__lead">' +
          '<p class="about__summary">' + esc(SITE.summary) + "</p>" +
          '<div class="about__bio">' + bio + "</div>" +
        "</div>" +
        '<aside class="about__aside" aria-label="Approach and details">' +
          '<blockquote class="about__quote">' + esc(SITE.quote) + "</blockquote>" +
          '<dl class="about__meta">' + meta + "</dl>" +
        "</aside>" +
        '<p class="about__approach">' + esc(SITE.approach) + "</p>" +
        '<ol class="highlights" aria-label="Selected highlights">' + highlights + "</ol>" +
      "</div>"
    );
  };

  templates.work = function () {
    var items = SITE.work
      .map(function (project, index) {
        return (
          "<li>" +
            '<a class="work-item" href="#/work/' + esc(project.id) + '"' +
              ' aria-label="Open project: ' + esc(project.title) + '">' +
              '<span class="work-item__num" aria-hidden="true">' + pad(index + 1) + "</span>" +
              '<span class="work-item__title">' + esc(project.title) + "</span>" +
              '<span class="work-item__short">' + esc(project.short) + "</span>" +
              '<span class="work-item__stack">' + esc(project.stack.join(" · ")) + "</span>" +
              '<span class="work-item__arrow" aria-hidden="true">↗</span>' +
            "</a>" +
          "</li>"
        );
      })
      .join("");

    return (
      '<div id="work-list">' +
        '<div class="page-head">' +
          '<p class="page-head__label"><span aria-hidden="true">02</span> Work</p>' +
          '<h1 class="page-title" id="work-title">Selected<br><em>work.</em></h1>' +
          '<span class="numeral" aria-hidden="true">02</span>' +
          '<p class="page-head__lede">' + esc(SITE.intro) + "</p>" +
        "</div>" +
        '<div class="work-list-block">' +
          '<ol class="work-list" aria-label="Selected projects">' + items + "</ol>" +
          '<p class="work__foot"><span>Nine projects · 2016 — now</span>' +
          "<span>Select a project to open its file</span></p>" +
        "</div>" +
      "</div>" +
      '<article class="work-detail" id="work-detail" hidden aria-labelledby="detail-title">' +
        '<div class="detail__bar">' +
          '<a class="detail__back" href="#/work"><span aria-hidden="true">←</span> All work</a>' +
          '<p class="detail__count" id="detail-count"></p>' +
        "</div>" +
        '<div class="detail-grid">' +
          '<h1 class="detail__title" id="detail-title"></h1>' +
          '<p class="detail__short" id="detail-short"></p>' +
          '<div class="detail__body">' +
            '<p id="detail-body"></p>' +
            '<a class="detail__link" id="detail-link" href="#" target="_blank" rel="noopener noreferrer" hidden>' +
              "View live site <span aria-hidden=\"true\">↗</span></a>" +
          "</div>" +
          '<aside class="detail__aside" aria-label="Project details">' +
            '<p class="detail__label">Stack</p>' +
            '<ul class="detail__stack" id="detail-stack"></ul>' +
            '<p class="detail__label">Index</p>' +
            '<nav class="detail__pager" aria-label="Project navigation">' +
              '<a id="detail-prev" href="#/work"><span aria-hidden="true">←</span> Previous' +
                ' <span id="detail-prev-label"></span></a>' +
              '<a id="detail-next" href="#/work">Next' +
                ' <span id="detail-next-label"></span> <span aria-hidden="true">→</span></a>' +
            "</nav>" +
          "</aside>" +
        "</div>" +
      "</article>"
    );
  };

  templates.contact = function () {
    return (
      '<div class="page-head">' +
        '<p class="page-head__label"><span aria-hidden="true">03</span> Contact</p>' +
        '<h1 class="page-title" id="contact-title">Let’s build<br><em>something.</em></h1>' +
        '<span class="numeral" aria-hidden="true">03</span>' +
      "</div>" +
      '<div class="contact-grid">' +
        '<p class="contact__statement">' + esc(SITE.availability) + ".<br>" +
          "Accra based, <em>remote first</em>.</p>" +
        '<p class="contact__lead">If you are building something serious, the inbox is the ' +
          "fastest route. I read everything and reply from " + esc(SITE.remote) + ".</p>" +
        '<a class="contact__email" href="mailto:' + esc(SITE.links.email) + '">' +
          esc(SITE.links.email) + "</a>" +
        '<div class="contact-links">' +
          '<a class="contact-link" href="' + esc(SITE.links.linkedin) +
            '" target="_blank" rel="noopener noreferrer">' +
            '<span class="contact-link__label">LinkedIn</span>' +
            '<span class="contact-link__value">in/kwabena-manu</span>' +
            '<span class="contact-link__arrow" aria-hidden="true">↗</span></a>' +
          '<a class="contact-link" href="' + esc(SITE.links.github) +
            '" target="_blank" rel="noopener noreferrer">' +
            '<span class="contact-link__label">GitHub</span>' +
            '<span class="contact-link__value">github.com/KManu</span>' +
            '<span class="contact-link__arrow" aria-hidden="true">↗</span></a>' +
          '<a class="contact-link" href="mailto:' + esc(SITE.links.email) + '">' +
            '<span class="contact-link__label">Email</span>' +
            '<span class="contact-link__value">' + esc(SITE.links.email) + "</span>" +
            '<span class="contact-link__arrow" aria-hidden="true">↗</span></a>' +
        "</div>" +
        '<dl class="contact__meta">' +
          "<div><dt>Availability</dt><dd>" + esc(SITE.availability) + "</dd></div>" +
          "<div><dt>Location</dt><dd>" + esc(SITE.location) + "</dd></div>" +
          "<div><dt>Base</dt><dd>" + esc(SITE.remote) + "</dd></div>" +
          "<div><dt>Role</dt><dd>" + esc(SITE.role) + "</dd></div>" +
        "</dl>" +
        '<p class="contact__note">' + esc(SITE.approach) + "</p>" +
      "</div>"
    );
  };

  function renderFooter() {
    if (!footer) {
      return;
    }
    footer.innerHTML =
      '<div class="footer__inner">' +
        '<p class="footer__brand">' + esc(SITE.name) +
          "<span>" + esc(SITE.role) + " · " + esc(SITE.location) + "</span></p>" +
        '<nav class="footer__links" aria-label="Elsewhere">' +
          '<a href="mailto:' + esc(SITE.links.email) + '">Email</a>' +
          '<a href="' + esc(SITE.links.linkedin) + '" target="_blank" rel="noopener noreferrer">LinkedIn</a>' +
          '<a href="' + esc(SITE.links.github) + '" target="_blank" rel="noopener noreferrer">GitHub</a>' +
        "</nav>" +
        '<p class="footer__note">© ' + new Date().getFullYear() + " " + esc(SITE.name) +
          "<br>" + esc(SITE.footer) + "</p>" +
      "</div>";
  }

  /* ── transitions ─────────────────────────────────────────────── */

  function animateView(view) {
    if (!view || !gsap || reduced()) {
      return;
    }
    gsap.killTweensOf(view);
    gsap.fromTo(
      view,
      { clipPath: "inset(0 100% 0 0)" },
      {
        clipPath: "inset(0 0% 0 0)",
        duration: 0.3,
        ease: "power3.inOut",
        clearProps: "clipPath"
      }
    );
  }

  function animateDetail() {
    if (!workDetail || !gsap || reduced()) {
      return;
    }
    gsap.killTweensOf(workDetail);
    gsap.fromTo(
      workDetail,
      { clipPath: "inset(0 0 100% 0)" },
      {
        clipPath: "inset(0 0 0% 0)",
        duration: 0.28,
        ease: "power3.out",
        clearProps: "clipPath"
      }
    );
  }

  function animateList() {
    if (!workList || !gsap || reduced()) {
      return;
    }
    gsap.killTweensOf(workList);
    gsap.fromTo(
      workList,
      { clipPath: "inset(0 100% 0 0)" },
      {
        clipPath: "inset(0 0% 0 0)",
        duration: 0.26,
        ease: "power3.out",
        clearProps: "clipPath"
      }
    );
  }

  /* ── nav / menu ──────────────────────────────────────────────── */

  function setNav(name) {
    qsa("[data-nav]").forEach(function (item) {
      var active = item.getAttribute("data-nav") === name;
      item.classList.toggle("is-active", active);
      if (active) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  function setMenu(open, restoreFocus) {
    if (!menu || !menuToggle) {
      return;
    }
    menuOpen = open;
    menu.hidden = !open;
    menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("is-locked", open);

    if (main) {
      main.inert = open;
    }
    if (footer) {
      footer.inert = open;
    }

    var label = menuToggle.querySelector("span");
    if (label) {
      label.textContent = open ? "Close" : "Menu";
    }
    var icon = qs(".masthead__menu-icon");
    if (icon) {
      icon.textContent = open ? "×" : "+";
    }

    if (open) {
      var first = qs("a[href]", menu);
      if (first) {
        window.setTimeout(function () {
          first.focus();
        }, 30);
      }
    } else if (restoreFocus) {
      menuToggle.focus();
    }
  }

  function closeMenu(restoreFocus) {
    if (!menuOpen) {
      return;
    }
    setMenu(false, restoreFocus);
  }

  /* ── work detail ─────────────────────────────────────────────── */

  function fillDetail(project) {
    if (!detailTitle) {
      return;
    }
    var index = projectIndex(project.id);

    detailTitle.textContent = project.title;
    detailShort.textContent = project.short;
    detailBody.textContent = project.body;
    detailCount.textContent =
      "Project " + pad(index + 1) + " / " + pad(SITE.work.length);

    detailStack.innerHTML = project.stack
      .map(function (item) {
        return "<li>" + esc(item) + "</li>";
      })
      .join("");

    if (project.url) {
      detailLink.hidden = false;
      detailLink.setAttribute("href", project.url);
    } else {
      detailLink.hidden = true;
      detailLink.removeAttribute("href");
    }

    var previous = SITE.work[(index - 1 + SITE.work.length) % SITE.work.length];
    var next = SITE.work[(index + 1) % SITE.work.length];

    detailPrev.setAttribute("href", "#/work/" + previous.id);
    detailPrevLabel.textContent = previous.title;
    detailNext.setAttribute("href", "#/work/" + next.id);
    detailNextLabel.textContent = next.title;

    document.title = project.title + " — Work — " + SITE.name;
  }

  function showDetail(id) {
    var project = projectById(id);
    if (!project) {
      return false;
    }
    fillDetail(project);
    workList.hidden = true;
    workDetail.hidden = false;
    return true;
  }

  function showList() {
    workList.hidden = false;
    workDetail.hidden = true;
  }

  /* ── routing ─────────────────────────────────────────────────── */

  function handleRoute() {
    var route = rawRoute();
    var name = route.name;
    var id = name === "work" ? route.id : null;
    var viewChanged = name !== currentView;
    var detailChanged = name === "work" && id !== lastDetailId;
    var hasDetail = false;

    if (viewChanged) {
      closeMenu(false);
      Object.keys(views).forEach(function (key) {
        views[key].hidden = key !== name;
      });
      currentView = name;
      setNav(name);
    }

    if (name === "work") {
      if (id) {
        hasDetail = showDetail(id);
        lastDetailId = hasDetail ? id : null;
      }
      if (!hasDetail) {
        showList();
        lastDetailId = null;
      }
    }

    if (viewChanged) {
      document.title = titleFor(name, hasDetail ? id : null);
    } else if (detailChanged && hasDetail) {
      document.title = titleFor(name, id);
    }

    if (booted && viewChanged) {
      window.scrollTo(0, 0);
      animateView(views[name]);
      if (Proto.focusMain) {
        Proto.focusMain();
      }
    } else if (booted && detailChanged) {
      window.scrollTo(0, 0);
      if (hasDetail) {
        animateDetail();
      } else {
        animateList();
      }
      if (Proto.focusMain) {
        Proto.focusMain();
      }
    }

    currentId = id;
    booted = true;
  }

  /* ── events ──────────────────────────────────────────────────── */

  function wire() {
    if (menuToggle) {
      menuToggle.addEventListener("click", function () {
        setMenu(!menuOpen);
      });
    }

    if (menu) {
      qsa("a[href]", menu).forEach(function (link) {
        link.addEventListener("click", function () {
          closeMenu(false);
        });
      });
    }

    window.addEventListener("resize", function () {
      if (window.innerWidth > 820) {
        closeMenu(false);
      }
    });

    var skip = qs(".skip-link");
    if (skip) {
      skip.addEventListener("click", function (event) {
        event.preventDefault();
        if (Proto.focusMain) {
          Proto.focusMain();
        } else if (main) {
          main.focus();
        }
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (menuOpen && event.key === "Tab" && menu) {
        var focusables = [menuToggle].concat(qsa("a[href]", menu));
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.key === "Escape") {
        if (menuOpen) {
          event.preventDefault();
          closeMenu(true);
          return;
        }
        var route = rawRoute();
        if (route.name === "work" && route.id) {
          event.preventDefault();
          window.location.hash = "#/work";
        }
        return;
      }

      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        var direction = event.key === "ArrowRight" ? 1 : -1;
        var index = ORDER.indexOf(currentView || "about");
        var target = ORDER[(index + direction + ORDER.length) % ORDER.length];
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
      section.hidden = true;
      views[name] = section;
    });

    workList = document.getElementById("work-list");
    workDetail = document.getElementById("work-detail");
    detailTitle = document.getElementById("detail-title");
    detailShort = document.getElementById("detail-short");
    detailCount = document.getElementById("detail-count");
    detailBody = document.getElementById("detail-body");
    detailStack = document.getElementById("detail-stack");
    detailLink = document.getElementById("detail-link");
    detailPrev = document.getElementById("detail-prev");
    detailPrevLabel = document.getElementById("detail-prev-label");
    detailNext = document.getElementById("detail-next");
    detailNextLabel = document.getElementById("detail-next-label");

    renderFooter();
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
