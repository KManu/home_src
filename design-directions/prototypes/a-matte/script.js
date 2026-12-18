/* Direction A — Matte
   Calm route-switch site. About is a framed plate and prose; work is an
   expandable index; contact is a short letter. */

(function () {
  "use strict";

  var site = window.SITE;
  var qs = Proto.qs;
  var qsa = Proto.qsa;
  var reduced = Proto.reduced;
  var MEDIA = "../../media/";

  var views = {
    about: qs('[data-view="about"]'),
    work: qs('[data-view="work"]'),
    contact: qs('[data-view="contact"]')
  };

  var activeView = null;
  var current = { name: null, id: null };
  var lastToggleId = null;
  var menuOpen = false;
  var settleTimer = 0;

  var menuBtn = qs("#menu-btn");
  var menu = qs("#mobile-menu");
  var backdrop = qs("#nav-backdrop");
  var skip = qs(".skip-link");

  /* ── Utilities ─────────────────────────────────────────────── */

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

  function projectById(id) {
    for (var i = 0; i < site.work.length; i += 1) {
      if (site.work[i].id === id) return site.work[i];
    }
    return null;
  }

  function profileLinks() {
    return (
      '<a href="' + esc(site.links.linkedin) + '" target="_blank" rel="noopener">LinkedIn' +
      arrow("&#8599;") +
      "</a>" +
      '<a href="' + esc(site.links.github) + '" target="_blank" rel="noopener">GitHub' +
      arrow("&#8599;") +
      "</a>"
    );
  }

  /* ── Chrome ────────────────────────────────────────────────── */

  function renderChrome() {
    var nav = site.nav
      .map(function (item) {
        return '<a href="#/' + item.id + '" data-route="' + item.id + '">' + esc(item.label) + "</a>";
      })
      .join("");

    qs("#primary-nav").innerHTML = nav;
    qs("#mobile-links").innerHTML = nav;
    qs("#profile-links").innerHTML = profileLinks();
    qs("#mobile-profiles").innerHTML =
      profileLinks() + '<a href="mailto:' + esc(site.links.email) + '">' + esc(site.links.email) + "</a>";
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

  /* ── About ─────────────────────────────────────────────────── */

  function highlightHtml(item, index) {
    return (
      '<li class="highlight">' +
      '<span class="highlight__num" aria-hidden="true">' +
      esc(String(index + 1).padStart(2, "0")) +
      "</span>" +
      "<div>" +
      '<h3 class="highlight__title">' +
      esc(item.title) +
      "</h3>" +
      '<p class="highlight__role">' +
      esc(item.role) +
      "</p>" +
      '<p class="highlight__summary">' +
      esc(item.summary) +
      "</p>" +
      "</div>" +
      "</li>"
    );
  }

  function toolHtml(group) {
    return (
      '<div class="tool">' +
      "<dt>" +
      esc(group.label) +
      "</dt>" +
      "<dd>" +
      group.items.map(esc).join(" \u00B7 ") +
      "</dd>" +
      "</div>"
    );
  }

  function renderAbout() {
    views.about.innerHTML =
      '<p class="eyebrow">About</p>' +
      '<h1 class="display">Hi, I\u2019m ' +
      esc(site.first) +
      ".</h1>" +
      '<p class="lede">' +
      esc(site.summary) +
      "</p>" +
      '<figure class="plate">' +
      '<div class="plate__frame">' +
      '<img src="' +
      MEDIA +
      'lion.webp" alt="The Lion Nebula: a ring of violet gas around a bright pink core" width="1600" height="900">' +
      "</div>" +
      "<figcaption><span>Lion Nebula</span><span>Plate 01 \u00B7 Deep field</span></figcaption>" +
      "</figure>" +
      '<div class="prose">' +
      '<section class="block">' +
      "<h2>A bit about me</h2>" +
      '<p class="block__lead">' +
      esc(site.intro) +
      "</p>" +
      site.bio
        .slice(1)
        .map(function (paragraph) {
          return "<p>" + esc(paragraph) + "</p>";
        })
        .join("") +
      "</section>" +
      '<section class="block block--quote">' +
      "<h2>How I work</h2>" +
      "<blockquote>\u201C" +
      esc(site.quote) +
      "\u201D</blockquote>" +
      '<p class="approach">' +
      esc(site.approach) +
      "</p>" +
      "</section>" +
      '<section class="block">' +
      "<h2>Selected highlights</h2>" +
      '<ol class="highlights">' +
      site.highlights.map(highlightHtml).join("") +
      "</ol>" +
      "</section>" +
      '<section class="block">' +
      "<h2>Tools I reach for</h2>" +
      '<dl class="tools">' +
      site.tools.map(toolHtml).join("") +
      "</dl>" +
      "</section>" +
      "</div>";
  }

  /* ── Work ──────────────────────────────────────────────────── */

  function renderWork() {
    var rows = site.work
      .map(function (project, index) {
        var stack = project.stack.map(esc).join(" \u00B7 ");
        var link = project.url
          ? '<a class="project__link" href="' +
            esc(project.url) +
            '" target="_blank" rel="noopener">Visit the project' +
            arrow("&#8599;") +
            "</a>"
          : "";

        return (
          '<li class="project" data-id="' +
          esc(project.id) +
          '">' +
          "<h2>" +
          '<button class="project__toggle" id="toggle-' +
          esc(project.id) +
          '" type="button" aria-expanded="false" aria-controls="detail-' +
          esc(project.id) +
          '">' +
          '<span class="project__num" aria-hidden="true">' +
          esc(String(index + 1).padStart(2, "0")) +
          "</span>" +
          '<span class="project__body">' +
          '<span class="project__title">' +
          esc(project.title) +
          "</span>" +
          '<span class="project__short">' +
          esc(project.short) +
          "</span>" +
          '<span class="project__stack">' +
          stack +
          "</span>" +
          "</span>" +
          '<span class="project__sign" aria-hidden="true"></span>' +
          "</button>" +
          "</h2>" +
          '<div class="project__detail" id="detail-' +
          esc(project.id) +
          '" role="region" aria-labelledby="toggle-' +
          esc(project.id) +
          '" tabindex="-1" hidden>' +
          '<div class="project__detail-in">' +
          "<div><p>" +
          esc(project.body) +
          "</p>" +
          link +
          "</div>" +
          '<div class="project__meta"><span class="meta__k">Stack</span><p>' +
          stack +
          "</p></div>" +
          "</div>" +
          "</div>" +
          "</li>"
        );
      })
      .join("");

    views.work.innerHTML =
      '<p class="eyebrow">Portfolio</p>' +
      '<h1 class="display">Selected work.</h1>' +
      '<p class="meta">' +
      site.work.length +
      " projects <span aria-hidden=\"true\">\u00B7</span> Ten years <span aria-hidden=\"true\">\u00B7</span> " +
      esc(site.location) +
      "</p>" +
      '<ol class="projects">' +
      rows +
      "</ol>";
  }

  /* ── Contact ───────────────────────────────────────────────── */

  function renderContact() {
    var mail = "mailto:" + site.links.email;

    views.contact.innerHTML =
      '<p class="eyebrow">Contact</p>' +
      '<h1 class="display">Say hello.</h1>' +
      '<div class="letter">' +
      '<p class="status"><span class="status__dot" aria-hidden="true"></span>' +
      esc(site.availability) +
      ' <span aria-hidden="true">\u00B7</span> ' +
      esc(site.remote) +
      "</p>" +
      "<p>I\u2019m based in " +
      esc(site.location) +
      ". If you\u2019re building a product, a platform, or the integrations between them \u2014 and you want " +
      "someone who has shipped through the whole stack \u2014 then I\u2019d like to hear about it.</p>" +
      "<p>Email is the quickest way to reach me. I read everything that isn\u2019t a newsletter.</p>" +
      '<a class="mail" href="' +
      esc(mail) +
      '">' +
      esc(site.links.email) +
      ' <span aria-hidden="true">\u2197</span></a>' +
      '<div class="contact__links">' +
      profileLinks() +
      "</div>" +
      "</div>";
  }

  /* ── Accordion ─────────────────────────────────────────────── */

  function openProject(id, options) {
    var li = views.work.querySelector('.project[data-id="' + id + '"]');
    if (!li) {
      closeAllProjects(false);
      return;
    }

    var already = li.classList.contains("is-open");
    qsa(".project.is-open", views.work).forEach(function (other) {
      if (other !== li) closeProject(other, false);
    });

    var panel = qs(".project__detail", li);
    var toggle = qs(".project__toggle", li);

    if (already) {
      if (options.focusPanel) panel.focus({ preventScroll: true });
      return;
    }

    li.classList.add("is-open");
    toggle.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    gsap.killTweensOf(panel);

    if (options.focusPanel) panel.focus({ preventScroll: false });

    if (!options.animate || reduced()) {
      gsap.set(panel, { clearProps: "all" });
      return;
    }

    gsap.fromTo(
      panel,
      { height: 0, opacity: 0 },
      {
        height: "auto",
        opacity: 1,
        duration: 0.42,
        ease: "power2.out",
        onComplete: function () {
          gsap.set(panel, { clearProps: "height,opacity" });
        }
      }
    );
  }

  function closeProject(li, animate) {
    if (!li.classList.contains("is-open")) return;

    var panel = qs(".project__detail", li);
    var toggle = qs(".project__toggle", li);
    var hadFocus = panel.contains(document.activeElement);

    li.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    gsap.killTweensOf(panel);

    function finish() {
      panel.hidden = true;
      gsap.set(panel, { clearProps: "all" });
      if (hadFocus) toggle.focus({ preventScroll: true });
    }

    if (!animate || reduced()) {
      finish();
      return;
    }

    gsap.set(panel, { height: panel.offsetHeight });
    gsap.to(panel, {
      height: 0,
      opacity: 0,
      duration: 0.26,
      ease: "power1.in",
      onComplete: finish
    });
  }

  function closeAllProjects(animate) {
    qsa(".project.is-open", views.work).forEach(function (li) {
      closeProject(li, animate);
    });
  }

  /* ── Route views ───────────────────────────────────────────── */

  function zoomPlate() {
    var img = qs(".plate__frame img", views.about);
    if (!img) return;
    if (reduced()) {
      gsap.set(img, { clearProps: "all" });
      return;
    }
    gsap.fromTo(
      img,
      { scale: 1.03 },
      {
        scale: 1,
        duration: 1.3,
        ease: "power2.out",
        delay: 0.12,
        onComplete: function () {
          gsap.set(img, { clearProps: "transform" });
        }
      }
    );
  }

  function switchView(name, animate) {
    var next = views[name];
    if (!next || next === activeView) return;

    var old = activeView;

    gsap.killTweensOf(qsa(".view"));
    qsa(".view").forEach(function (view) {
      gsap.set(view, { clearProps: "all" });
    });

    activeView = next;

    if (!old || !animate || reduced()) {
      if (old) old.hidden = true;
      next.hidden = false;
      gsap.set(next, { autoAlpha: 1, y: 0 });
      if (next === views.about && animate) zoomPlate();
      return;
    }

    gsap.to(old, {
      autoAlpha: 0,
      y: -8,
      duration: 0.18,
      ease: "power1.in",
      onComplete: function () {
        old.hidden = true;
        gsap.set(old, { clearProps: "all" });
        next.hidden = false;
        gsap.fromTo(
          next,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.48,
            ease: "power2.out",
            onComplete: function () {
              gsap.set(next, { clearProps: "all" });
            }
          }
        );
        if (next === views.about) zoomPlate();
      }
    });
  }

  function routeTitle(name) {
    var labels = { about: "About", work: "Portfolio", contact: "Contact" };
    document.title = (labels[name] || "About") + " \u2014 " + site.name;
  }

  function handleRoute(route, previous) {
    var nameChanged = route.name !== current.name;
    var previousId = current.id;
    var initial = !previous;

    current = { name: route.name, id: route.id };
    closeMenu(false);
    clearTimeout(settleTimer);

    if (nameChanged) {
      if (!initial) window.scrollTo(0, 0);
      switchView(route.name, true);
      routeTitle(route.name);
      if (!initial) Proto.focusMain();
      if (route.name !== "work") closeAllProjects(false);
    }

    if (route.name !== "work") return;

    if (route.id) {
      var fromToggle = lastToggleId === route.id;
      lastToggleId = null;
      openProject(route.id, { focusPanel: initial || !fromToggle, animate: !initial });
    } else if (previousId) {
      closeAllProjects(true);
    }
  }

  /* ── Mobile menu ───────────────────────────────────────────── */

  function setMenu(open, options) {
    if (menuOpen === open) return;
    menuOpen = open;
    options = options || {};

    menuBtn.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("is-locked", open);
    gsap.killTweensOf([menu, backdrop]);

    if (open) {
      menu.hidden = false;
      backdrop.hidden = false;
      gsap.set([menu, backdrop], { clearProps: "all" });

      if (reduced()) {
        gsap.set(menu, { autoAlpha: 1, y: 0 });
        gsap.set(backdrop, { autoAlpha: 1 });
      } else {
        gsap.fromTo(menu, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.22, ease: "power2.out" });
        gsap.fromTo(backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22 });
      }

      var first = menu.querySelector(".mobile-menu__links a");
      if (first) first.focus({ preventScroll: true });
      return;
    }

    function finish() {
      menu.hidden = true;
      backdrop.hidden = true;
      gsap.set([menu, backdrop], { clearProps: "all" });
    }

    if (reduced()) {
      finish();
    } else {
      gsap.to([menu, backdrop], { autoAlpha: 0, duration: 0.16, onComplete: finish });
    }

    if (options.returnFocus) menuBtn.focus({ preventScroll: true });
  }

  function closeMenu(returnFocus) {
    if (menuOpen) setMenu(false, { returnFocus: returnFocus });
  }

  /* ── Events ────────────────────────────────────────────────── */

  function bind() {
    menuBtn.addEventListener("click", function () {
      setMenu(!menuOpen, { returnFocus: true });
    });

    backdrop.addEventListener("click", function () {
      setMenu(false, { returnFocus: true });
    });

    menu.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false, { returnFocus: false });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (menuOpen) {
        event.preventDefault();
        setMenu(false, { returnFocus: true });
        return;
      }
      if (current.name === "work" && current.id) {
        event.preventDefault();
        Proto.go("work");
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 760 && menuOpen) setMenu(false, { returnFocus: false });
    });

    skip.addEventListener("click", function (event) {
      event.preventDefault();
      window.scrollTo(0, 0);
      Proto.focusMain();
    });

    views.work.addEventListener("click", function (event) {
      var toggle = event.target.closest(".project__toggle");
      if (!toggle) return;

      var li = toggle.closest(".project");
      var id = li.getAttribute("data-id");

      if (li.classList.contains("is-open")) {
        if (location.hash === "#/work") closeProject(li, true);
        else Proto.go("work");
        return;
      }

      lastToggleId = id;
      Proto.go("work", id);
    });
  }

  /* ── Init ──────────────────────────────────────────────────── */

  renderChrome();
  renderAbout();
  renderWork();
  renderContact();
  renderFooter();
  bind();

  Proto.onChange(handleRoute);
  Proto.start();
})();
