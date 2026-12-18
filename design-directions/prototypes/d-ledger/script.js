/* D — Ledger
   A document, not a deck: content comes from window.SITE, routing from Proto.
   Rules draw in, text rises 12px, accordions measure themselves. */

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
  var openLi = null;
  var entryById = {};
  var menu = qs("#mobile-menu");
  var menuToggle = qs(".menu-toggle");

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

  function lowerFirst(text) {
    return text.charAt(0).toLowerCase() + text.slice(1);
  }

  function external(href, label) {
    return (
      '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
      esc(label) + " <span aria-hidden=\"true\">↗</span></a>"
    );
  }

  /* ── templates ───────────────────────────────────────────────── */

  var templates = {};

  templates.about = function () {
    var bio = SITE.bio
      .map(function (paragraph) {
        return '<p class="prose">' + esc(paragraph) + "</p>";
      })
      .join("");

    var highlights = SITE.highlights
      .map(function (highlight) {
        return (
          '<li class="highlight">' +
          '<span class="highlight__num" aria-hidden="true">' + esc(highlight.num) + "</span>" +
          "<div>" +
          "<h3>" + esc(highlight.title) + "</h3>" +
          '<p class="highlight__role">' + esc(highlight.role) + "</p>" +
          '<p class="highlight__summary">' + esc(highlight.summary) + "</p>" +
          "</div>" +
          "</li>"
        );
      })
      .join("");

    var tools = SITE.tools
      .map(function (group) {
        return (
          '<div class="tool">' +
          "<h3>" + esc(group.label) + "</h3>" +
          "<p>" + esc(group.items.join(" · ")) + "</p>" +
          "</div>"
        );
      })
      .join("");

    return (
      '<div class="sheet">' +
        '<p class="kicker"><span class="kicker__rule" data-draw></span><span>01 — About</span></p>' +
        '<div class="doc">' +
          '<div class="doc__main">' +
            '<h1 class="display">Hi, I&#39;m <em>' + esc(SITE.first) + ".</em></h1>" +
            '<p class="lede">' + esc(SITE.summary) + "</p>" +
            '<div class="rule" data-draw></div>' +
            '<div class="block">' +
              '<div class="label-row"><p class="label">Biography</p><span class="label__meta">' +
                esc(SITE.location) + "</span></div>" +
              '<div class="bio">' + bio + "</div>" +
            "</div>" +
            '<section class="block block--highlights" aria-labelledby="highlights-title">' +
              '<div class="label-row"><p class="label" id="highlights-title">Selected highlights</p>' +
              '<span class="label__meta">Three of them</span></div>' +
              '<ol class="highlights">' + highlights + "</ol>" +
            "</section>" +
          "</div>" +
          '<aside class="doc__margin" aria-label="Margin notes">' +
            '<div class="note">' +
              '<p class="label">Approach</p>' +
              '<blockquote class="pullquote">“' + esc(SITE.quote) + "”</blockquote>" +
              '<p class="note__text">' + esc(SITE.approach) + "</p>" +
            "</div>" +
            '<dl class="record">' +
              "<dt>Based in</dt><dd>" + esc(SITE.location) + "</dd>" +
              "<dt>Practice</dt><dd>" + esc(SITE.role) + "</dd>" +
              "<dt>Availability</dt><dd>" + esc(SITE.availability) + "</dd>" +
              "<dt>Hours</dt><dd>" + esc(SITE.remote) + "</dd>" +
            "</dl>" +
            '<ul class="elsewhere" aria-label="Elsewhere">' +
              '<li><a href="mailto:' + esc(SITE.links.email) + '">Email<span aria-hidden="true">↗</span></a></li>' +
              "<li>" + external(SITE.links.linkedin, "LinkedIn") + "</li>" +
              "<li>" + external(SITE.links.github, "GitHub") + "</li>" +
            "</ul>" +
            '<p class="colophon">' + esc(SITE.initials) + " · " + esc(SITE.role) +
              "<br>Set in Newsreader &amp; Inter</p>" +
          "</aside>" +
        "</div>" +
        '<section class="toolkit" aria-labelledby="toolkit-title">' +
          '<div class="toolkit__head">' +
            '<p class="label" id="toolkit-title">Tools &amp; practice</p>' +
            '<span class="label__meta">' + SITE.tools.length + " groups</span>" +
          "</div>" +
          '<div class="toolkit__grid">' + tools + "</div>" +
        "</section>" +
        '<div class="end-mark"><span>' + esc(SITE.name) + " — " + esc(SITE.role) +
          "</span><span>" + esc(SITE.location) + " · " + esc(SITE.remote) + "</span></div>" +
      "</div>"
    );
  };

  templates.work = function () {
    var entries = SITE.work
      .map(function (project, index) {
        var stack = project.stack.join(" · ");
        var visit = project.url
          ? '<a class="entry__link" href="' + esc(project.url) +
            '" target="_blank" rel="noopener noreferrer">Visit site <span aria-hidden="true">↗</span></a>'
          : "";
        var id = esc(project.id);

        return (
          '<li class="entry" data-entry="' + id + '">' +
            '<button class="entry__toggle" type="button" id="entry-' + id +
              '" aria-expanded="false" aria-controls="panel-' + id + '" data-open="' + id + '">' +
              '<span class="entry__num" aria-hidden="true">' + pad(index + 1) + "</span>" +
              "<span>" +
                '<span class="entry__title">' + esc(project.title) + "</span>" +
                '<span class="entry__stack">' + esc(stack) + "</span>" +
              "</span>" +
              '<span class="entry__short">' + esc(project.short) + "</span>" +
              '<span class="entry__sign" aria-hidden="true"></span>' +
            "</button>" +
            '<div class="entry__panel" id="panel-' + id + '" role="region" aria-labelledby="entry-' +
              id + '" style="height:0px;visibility:hidden" inert>' +
              '<div class="entry__inner">' +
                '<p class="entry__body">' + esc(project.body) + "</p>" +
                '<div class="entry__side">' +
                  '<p class="label">Stack</p>' +
                  '<p class="entry__stacklist">' + esc(stack) + "</p>" +
                  visit +
                "</div>" +
              "</div>" +
            "</div>" +
          "</li>"
        );
      })
      .join("");

    var index = SITE.work
      .map(function (project, position) {
        return (
          "<li><a href=\"#/work/" + esc(project.id) + '" data-project="' + esc(project.id) + '">' +
          "<span>" + pad(position + 1) + "</span>" + esc(project.title) + "</a></li>"
        );
      })
      .join("");

    return (
      '<div class="sheet">' +
        '<header class="work-head">' +
          '<p class="kicker"><span class="kicker__rule" data-draw></span><span>02 — Work</span></p>' +
          '<h1 class="display">Selected <em>work.</em></h1>' +
          '<p class="lede">' + esc(SITE.intro) + "</p>" +
        "</header>" +
        '<div class="doc doc--work">' +
          '<div class="doc__main">' +
            '<div class="label-row"><p class="label">Projects</p>' +
              '<span class="label__meta">' + SITE.work.length + " entries</span></div>" +
            '<ol class="entries">' + entries + "</ol>" +
          "</div>" +
          '<aside class="doc__margin" aria-label="Work index">' +
            '<p class="label">Index</p>' +
            '<ol class="index">' + index + "</ol>" +
            '<p class="label" style="margin-top:34px">Note</p>' +
            '<p class="note__text">Each row opens in place. Where a project has a public home, ' +
              "the detail panel links out to it.</p>" +
          "</aside>" +
        "</div>" +
        '<div class="end-mark"><span>' + SITE.work.length + " projects, one through-line" +
          "</span><span>" + esc(SITE.availability) + "</span></div>" +
      "</div>"
    );
  };

  templates.contact = function () {
    var channels =
      '<a href="mailto:' + esc(SITE.links.email) + '">' +
        '<span class="channels__label">Email</span>' +
        '<span class="channels__value">' + esc(SITE.links.email) + "</span></a>" +
      '<a href="' + esc(SITE.links.linkedin) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="channels__label">LinkedIn</span>' +
        '<span class="channels__value">in/kwabena-manu</span></a>' +
      '<a href="' + esc(SITE.links.github) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="channels__label">GitHub</span>' +
        '<span class="channels__value">github.com/KManu</span></a>';

    return (
      '<div class="sheet">' +
        '<p class="kicker"><span class="kicker__rule" data-draw></span><span>03 — Contact</span></p>' +
        '<div class="doc">' +
          '<div class="doc__main">' +
            '<h1 class="display">Tell me what <em>you&#39;re building.</em></h1>' +
            '<div class="letter">' +
              '<p class="letter__hello">Hello,</p>' +
              "<p>" + esc(SITE.summary) + "</p>" +
              "<p>" + esc(SITE.approach) + "</p>" +
              "<p>I&#39;m " + esc(lowerFirst(SITE.availability)) + ", based in " +
                esc(SITE.location) + ".</p>" +
              '<p class="letter__mail"><a href="mailto:' + esc(SITE.links.email) + '">' +
                esc(SITE.links.email) + "</a></p>" +
              "<p>If you have a product, a problem, or a half-formed idea, my inbox is open. " +
                "I read everything, and I answer honestly.</p>" +
              '<p class="letter__sign">— ' + esc(SITE.first) + "</p>" +
            "</div>" +
          "</div>" +
          '<aside class="doc__margin" aria-label="Contact details">' +
            '<p class="label">Status</p>' +
            '<p class="status__main">' + esc(SITE.availability) + "</p>" +
            '<p class="status__sub">' + esc(SITE.location) + "<br>" + esc(SITE.remote) + "</p>" +
            '<div class="channels">' + channels + "</div>" +
          "</aside>" +
        "</div>" +
        '<div class="end-mark"><span>' + esc(SITE.name) + "</span><span>" +
          esc(SITE.footer) + "</span></div>" +
      "</div>"
    );
  };

  /* ── mount ───────────────────────────────────────────────────── */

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

  function build() {
    qsa("[data-view]").forEach(function (section) {
      var name = section.getAttribute("data-view");
      if (!templates[name]) {
        return;
      }
      section.innerHTML = templates[name]();
      views[name] = section;
    });

    renderFooter();

    qsa(".entry", views.work).forEach(function (li) {
      var id = li.getAttribute("data-entry");
      var button = qs(".entry__toggle", li);
      var panel = qs(".entry__panel", li);
      entryById[id] = li;
      if (panel) {
        panel.inert = true;
      }
      if (button) {
        button.addEventListener("click", function () {
          toggleRow(li);
        });
      }
    });

    qsa("[data-project]", views.work).forEach(function (link) {
      link.addEventListener("click", function (event) {
        var li = entryById[link.getAttribute("data-project")];
        if (!li) {
          return;
        }
        event.preventDefault();
        openRow(li, { scroll: false });
        setHash("/work/" + li.getAttribute("data-entry"));
        var button = qs(".entry__toggle", li);
        if (button) {
          button.focus();
        }
      });
    });
  }

  /* ── accordion ───────────────────────────────────────────────── */

  function openRow(li, options) {
    options = options || {};
    if (!li || li === openLi) {
      if (li && options.scroll) {
        li.scrollIntoView({ block: "nearest" });
      }
      return;
    }

    if (openLi) {
      closeRow({ focus: false });
    }

    var panel = qs(".entry__panel", li);
    var button = qs(".entry__toggle", li);
    if (!panel || !button) {
      return;
    }

    li.classList.add("is-open");
    button.setAttribute("aria-expanded", "true");
    panel.inert = false;
    panel.removeAttribute("inert");
    panel.style.visibility = "visible";
    panel.style.height = "0px";

    gsap.killTweensOf(panel);
    if (reduced() || !gsap) {
      panel.style.height = "auto";
    } else {
      gsap.to(panel, {
        height: "auto",
        duration: 0.36,
        ease: "power2.inOut",
        onComplete: function () {
          if (openLi === li) {
            panel.style.height = "auto";
          }
        }
      });
    }

    openLi = li;

    if (options.scroll) {
      window.setTimeout(function () {
        if (openLi === li) {
          li.scrollIntoView({ block: "nearest" });
        }
      }, reduced() || !gsap ? 0 : 380);
    }
  }

  function closeRow(options) {
    options = options || {};
    if (!openLi) {
      return;
    }

    var li = openLi;
    var panel = qs(".entry__panel", li);
    var button = qs(".entry__toggle", li);
    openLi = null;

    if (!panel || !button) {
      return;
    }

    li.classList.remove("is-open");
    button.setAttribute("aria-expanded", "false");
    gsap.killTweensOf(panel);

    function finish() {
      if (openLi !== li) {
        panel.style.height = "0px";
        panel.style.visibility = "hidden";
        panel.inert = true;
        panel.setAttribute("inert", "");
      }
    }

    if (reduced() || !gsap) {
      finish();
    } else {
      gsap.to(panel, {
        height: 0,
        duration: 0.3,
        ease: "power2.inOut",
        onComplete: finish
      });
    }

    if (options.focus && button) {
      button.focus();
    }
  }

  function toggleRow(li) {
    if (li === openLi) {
      closeRow({ focus: true });
      setHash("/work");
    } else {
      openRow(li, {});
      setHash("/work/" + li.getAttribute("data-entry"));
    }
  }

  /* ── routing ─────────────────────────────────────────────────── */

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

  function showView(name) {
    Object.keys(views).forEach(function (key) {
      views[key].hidden = key !== name;
    });
    currentView = name;
    animateView(views[name]);
  }

  function animateView(view) {
    if (!view || !gsap || reduced()) {
      return;
    }

    var sheet = qs(".sheet", view);
    if (!sheet) {
      return;
    }

    var rises = Array.prototype.slice.call(sheet.children);
    var rules = qsa("[data-draw]", sheet);
    if (!rises.length && !rules.length) {
      return;
    }

    gsap.killTweensOf(rises.concat(rules));

    if (rules.length) {
      gsap.set(rules, { scaleX: 0 });
      gsap.to(rules, {
        scaleX: 1,
        duration: 0.36,
        ease: "power2.out",
        stagger: 0.04,
        clearProps: "transform"
      });
    }

    if (rises.length) {
      gsap.fromTo(
        rises,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.34,
          ease: "power2.out",
          stagger: 0.04,
          clearProps: "opacity,transform"
        }
      );
    }
  }

  function syncWork(name, id) {
    if (name !== "work" || !id) {
      if (openLi) {
        closeRow({ focus: false });
      }
      return;
    }

    var li = entryById[id];
    if (li) {
      if (openLi !== li) {
        openRow(li, { scroll: true });
      }
    } else if (openLi) {
      closeRow({ focus: false });
    }
  }

  function pageTitle(name, id) {
    if (name === "work" && id) {
      var project = Proto.project ? Proto.project(id) : null;
      if (project && project.title) {
        return project.title + " — Work — " + SITE.name;
      }
    }
    var labels = { about: "About", work: "Work", contact: "Contact" };
    return (labels[name] || "About") + " — " + SITE.name;
  }

  function setActiveNav(name) {
    qsa("[data-route]").forEach(function (link) {
      if (link.getAttribute("data-route") === name) {
        link.setAttribute("aria-current", "page");
        link.classList.add("is-active");
      } else {
        link.removeAttribute("aria-current");
        link.classList.remove("is-active");
      }
    });
  }

  function handleRoute(route) {
    var name = route && views[route.name] ? route.name : "about";
    var id = name === "work" && route ? route.id : null;

    if (name !== currentView) {
      closeRow({ focus: false });
      showView(name);
    }

    setActiveNav(name);
    document.title = pageTitle(name, id);
    closeMenu(false);
    syncWork(name, id);

    if (booted && Proto.focusMain) {
      Proto.focusMain();
    }
    booted = true;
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
      label.textContent = open ? "Close" : "Menu";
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

  function wireChrome() {
    if (menuToggle) {
      menuToggle.addEventListener("click", function () {
        setMenu(menu.hidden);
      });
    }

    if (menu) {
      qsa("[data-route]", menu).forEach(function (link) {
        link.addEventListener("click", function () {
          setMenu(false);
        });
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") {
        return;
      }
      if (menu && !menu.hidden) {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      if (currentView === "work" && openLi) {
        event.preventDefault();
        closeRow({ focus: true });
        setHash("/work");
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 760) {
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
  }

  /* ── start ───────────────────────────────────────────────────── */

  build();
  wireChrome();

  if (!window.location.hash || window.location.hash === "#") {
    try {
      window.history.replaceState(null, "", "#/about");
    } catch (error) {
      window.location.hash = "/about";
    }
  }

  Proto.onChange(handleRoute);
  Proto.start();
})();
