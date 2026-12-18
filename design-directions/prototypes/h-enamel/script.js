/* H — Enamel. The sign is the page. Content from window.SITE,
   routing from window.Proto; motion is a hard 100ms cut, never a fade. */

(function () {
  "use strict";

  var SITE = window.SITE || {};
  var P = window.Proto;
  if (!P || !SITE.work || !SITE.work.length) return;

  var gsap = window.gsap;
  var view = document.getElementById("view");
  var foot = document.getElementById("foot");
  var sign = document.getElementById("sign");
  var menuBtn = document.getElementById("menu-btn");
  var nav = document.getElementById("site-nav");
  var main = document.getElementById("main");

  var currentKey = null;
  var firstPaint = true;
  var menuOpen = false;

  /* ── Helpers ───────────────────────────────────────────────── */

  function h(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === "class") node.className = attrs[key];
        else if (key === "text") node.textContent = attrs[key];
        else if (attrs[key] !== null && attrs[key] !== undefined) node.setAttribute(key, attrs[key]);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid === null || kid === undefined) return;
      node.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function kicker(text) {
    return h("p", { class: "kicker", text: text });
  }

  function reduced() {
    return P.reduced ? P.reduced() : false;
  }

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function padTotal(items) {
    return items.length < 10 ? "0" + items.length : String(items.length);
  }

  function stackList(stack) {
    if (!stack) return [];
    return Array.isArray(stack) ? stack : [stack];
  }

  function getProject(id) {
    return P.project ? P.project(id) : null;
  }

  function initials() {
    if (SITE.initials) return SITE.initials;
    var parts = String(SITE.name || "").split(" ");
    return parts.map(function (part) { return part.charAt(0); }).join("").slice(0, 2);
  }

  function recordRows(box, rows) {
    var dl = h("dl");
    rows.forEach(function (row) {
      if (!row[1]) return;
      dl.appendChild(h("div", {}, [h("dt", { text: row[0] }), h("dd", { text: row[1] })]));
    });
    box.appendChild(dl);
  }

  /* ── Persistent chrome ─────────────────────────────────────── */

  function initChrome() {
    var topLeft = document.querySelector("[data-top-left]");
    var topRight = document.querySelector("[data-top-right]");
    var mono = document.querySelector("[data-brand-mono]");
    var name = document.querySelector("[data-brand-name]");
    var role = document.querySelector("[data-brand-role]");
    var issue = document.querySelector("[data-issue]");

    if (topLeft) topLeft.textContent = (SITE.name || "") + " · " + (SITE.role || "");
    if (topRight) topRight.textContent = (SITE.location || "") + " / " + (SITE.remote || "");
    if (mono) mono.textContent = initials();
    if (name) name.textContent = SITE.name || "";
    if (role) role.textContent = SITE.role || "";
    if (issue) issue.textContent = "Issue " + new Date().getFullYear() + " — " + padTotal(SITE.work) + " projects";

    var links = SITE.links || {};
    var items = [];
    if (links.email) items.push(["Email", "mailto:" + links.email, false]);
    if (links.linkedin) items.push(["LinkedIn", links.linkedin, true]);
    if (links.github) items.push(["GitHub", links.github, true]);

    foot.innerHTML = "";
    foot.appendChild(h("p", { class: "foot__note", text: SITE.footer || "" }));
    var list = h("div", { class: "foot__links" });
    items.forEach(function (item) {
      var a = h("a", { href: item[1], text: item[0] });
      if (item[2]) {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
      }
      list.appendChild(a);
    });
    foot.appendChild(list);
  }

  /* ── About ─────────────────────────────────────────────────── */

  function buildAbout() {
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("01 — About"));
    section.appendChild(h("h1", { id: "page-title", text: SITE.name }));
    section.appendChild(h("p", { class: "deck", text: SITE.summary || "" }));

    var cols = h("div", { class: "about-cols" });
    var bio = h("div", { class: "bio" });
    bio.appendChild(h("p", { class: "label", text: "Biography" }));
    (SITE.bio || []).forEach(function (para) {
      bio.appendChild(h("p", { text: para }));
    });
    if (SITE.quote) {
      var quote = h("blockquote", { class: "quote" });
      quote.appendChild(h("p", { text: SITE.quote }));
      quote.appendChild(h("footer", { text: "Working principle" }));
      bio.appendChild(quote);
    }
    cols.appendChild(bio);

    var aside = h("div", { class: "about-aside" });
    aside.appendChild(h("p", { class: "label", text: "The record" }));
    var recordBox = h("div", { class: "record" });
    recordRows(recordBox, [
      ["Based", SITE.location],
      ["Focus", SITE.role],
      ["Status", SITE.availability],
      ["Window", SITE.remote]
    ]);
    aside.appendChild(recordBox);
    if (SITE.approach) {
      var approach = h("div", { class: "approach" });
      approach.appendChild(h("p", { class: "label", text: "Approach" }));
      approach.appendChild(h("p", { text: SITE.approach }));
      aside.appendChild(approach);
    }
    cols.appendChild(aside);
    section.appendChild(cols);

    if (SITE.highlights && SITE.highlights.length) {
      var high = h("div", { class: "highlights" });
      high.appendChild(h("p", { class: "label", text: "Selected highlights" }));
      var grid = h("div", { class: "hl-grid" });
      SITE.highlights.forEach(function (item, index) {
        var card = h("div", { class: "hl" });
        card.appendChild(h("span", { class: "hl__num", text: item.num || item.number || pad(index + 1) }));
        card.appendChild(h("h3", { text: item.title || "" }));
        var role = item.role || item.meta || item.context;
        if (role) card.appendChild(h("p", { class: "hl__role", text: role }));
        var body = item.summary || item.body || item.description || item.text;
        if (body) card.appendChild(h("p", { text: body }));
        grid.appendChild(card);
      });
      high.appendChild(grid);
      section.appendChild(high);
    }

    if (SITE.tools && SITE.tools.length) {
      var tools = h("div", { class: "tools" });
      tools.appendChild(h("p", { class: "label", text: "Toolkit" }));
      var toolGrid = h("div", { class: "tool-grid" });
      SITE.tools.forEach(function (group) {
        var box = h("div", { class: "tool" });
        box.appendChild(h("h3", { text: group.label || group.name || group.title || "" }));
        box.appendChild(h("p", { text: (group.items || group.tools || group.list || []).join(" · ") }));
        toolGrid.appendChild(box);
      });
      tools.appendChild(toolGrid);
      section.appendChild(tools);
    }

    return section;
  }

  /* ── Portfolio list ────────────────────────────────────────── */

  function buildWork() {
    var projects = SITE.work;
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("02 — Portfolio"));

    var head = h("div", { class: "work-head" });
    head.appendChild(h("h1", { id: "page-title" }, ["Selected ", h("em", { text: "work." })]));
    head.appendChild(h("p", { class: "work-count", text: padTotal(projects) + " projects" }));
    section.appendChild(head);

    var list = h("div", { class: "work-list" });
    projects.forEach(function (project, index) {
      var row = h("a", { class: "work-row", href: "#/work/" + project.id });
      row.appendChild(h("span", { class: "work-row__n", text: pad(index + 1) }));
      var titleBox = h("span", {});
      titleBox.appendChild(h("span", { class: "work-row__title", text: project.title }));
      titleBox.appendChild(h("span", { class: "work-row__short", text: project.short || "" }));
      row.appendChild(titleBox);
      row.appendChild(h("span", { class: "work-row__stack", text: stackList(project.stack).join(" · ") }));
      row.appendChild(h("span", { class: "work-row__arrow", "aria-hidden": "true", text: "→" }));
      list.appendChild(row);
    });
    section.appendChild(list);
    return section;
  }

  /* ── Project spread ────────────────────────────────────────── */

  function buildProject(project) {
    var index = -1;
    SITE.work.forEach(function (item, i) { if (item.id === project.id) index = i; });
    var section = h("section", { class: "view spread", "aria-labelledby": "page-title" });

    section.appendChild(h("a", { class: "back", href: "#/work", text: "← All projects" }));
    section.appendChild(kicker("Portfolio — " + pad(index + 1) + " / " + padTotal(SITE.work)));
    section.appendChild(h("h1", { id: "page-title", text: project.title }));
    if (project.short) section.appendChild(h("p", { class: "spread-deck", text: project.short }));

    var grid = h("div", { class: "spread-grid" });
    var body = h("div", { class: "spread-body" });
    body.appendChild(h("p", { class: "label", text: "The brief" }));
    body.appendChild(h("p", { text: project.body || project.short || "" }));
    grid.appendChild(body);

    var aside = h("div", { class: "spread-meta" });
    var metaBox = h("div", {});
    var rows = [
      ["Index", pad(index + 1) + " / " + padTotal(SITE.work)],
      ["Stack", stackList(project.stack).join(", ")]
    ];
    if (project.url) rows.push(["Link", project.url]);
    recordRows(metaBox, rows);
    aside.appendChild(metaBox);

    var tags = h("ul", { class: "tags" });
    stackList(project.stack).forEach(function (tech) {
      tags.appendChild(h("li", { class: "tag", text: tech }));
    });
    aside.appendChild(tags);

    if (project.url) {
      aside.appendChild(h("a", {
        class: "spread-link",
        href: project.url,
        target: "_blank",
        rel: "noopener noreferrer",
        text: "Visit project ↗"
      }));
    }
    grid.appendChild(aside);
    section.appendChild(grid);

    var next = SITE.work[(index + 1) % SITE.work.length];
    if (next && next.id !== project.id) {
      var nextBox = h("div", { class: "next" });
      nextBox.appendChild(h("p", { class: "next__label", text: "Next project" }));
      nextBox.appendChild(h("a", { class: "next__link", href: "#/work/" + next.id, text: next.title + " →" }));
      section.appendChild(nextBox);
    }
    return section;
  }

  /* ── Contact ───────────────────────────────────────────────── */

  function buildContact() {
    var links = SITE.links || {};
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("03 — Contact"));
    section.appendChild(h("h1", { id: "page-title" }, ["Say ", h("em", { text: "hello." })]));

    var lead = (SITE.availability || "") + " · " + (SITE.remote || "") + ". Based in " + (SITE.location || "") + ".";
    section.appendChild(h("p", { class: "deck", text: lead.replace(". .", ".") }));

    var top = h("div", { class: "contact-top" });
    var left = h("div", {});
    left.appendChild(h("p", {
      class: "contact-lead",
      text: "Email is the fastest route. LinkedIn and GitHub are both current."
    }));
    if (links.email) {
      left.appendChild(h("a", {
        class: "mailto-big",
        href: "mailto:" + links.email,
        text: links.email + " ↗"
      }));
    }
    var list = h("div", { class: "contact-links" });
    [
      ["Email", links.email ? "mailto:" + links.email : null],
      ["LinkedIn", links.linkedin],
      ["GitHub", links.github]
    ].forEach(function (item) {
      if (!item[1]) return;
      var a = h("a", { href: item[1] });
      a.appendChild(h("span", { text: item[0] }));
      a.appendChild(h("span", { "aria-hidden": "true", text: "↗" }));
      if (item[1].indexOf("http") === 0) {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
      }
      list.appendChild(a);
    });
    left.appendChild(list);
    top.appendChild(left);

    var aside = h("div", { class: "contact-aside" });
    var stampWrap = h("div", { class: "stamp-wrap" });
    var stamp = h("a", { class: "stamp", href: links.email ? "mailto:" + links.email : "#/contact" });
    stamp.appendChild(h("span", { class: "stamp__big", text: SITE.availability || "Open to work" }));
    stamp.appendChild(h("span", { class: "stamp__small", text: "Email me ↗" }));
    stampWrap.appendChild(stamp);
    aside.appendChild(stampWrap);

    aside.appendChild(h("p", { class: "label", text: "Availability" }));
    var recordBox = h("div", { class: "record" });
    recordRows(recordBox, [
      ["Status", SITE.availability],
      ["Location", SITE.location],
      ["Time zone", SITE.remote]
    ]);
    aside.appendChild(recordBox);
    aside.appendChild(h("p", {
      class: "contact-note",
      text: "Replies within two working days. No forms, no tracking."
    }));
    top.appendChild(aside);
    section.appendChild(top);
    return section;
  }

  /* ── Routing ───────────────────────────────────────────────── */

  function buildFor(route) {
    if (route.name === "work") {
      var project = route.id ? getProject(route.id) : null;
      return project ? buildProject(project) : buildWork();
    }
    if (route.name === "contact") return buildContact();
    return buildAbout();
  }

  function updateDocTitle(route) {
    var project = route.name === "work" && route.id ? getProject(route.id) : null;
    if (project) document.title = project.title + " — " + SITE.name;
    else if (route.name === "work") document.title = "Portfolio — " + SITE.name;
    else if (route.name === "contact") document.title = "Contact — " + SITE.name;
    else document.title = "About — " + SITE.name;
  }

  function cut() {
    if (!gsap || reduced()) return;
    gsap.killTweensOf(view);
    gsap.fromTo(view, { opacity: 0 }, {
      opacity: 1,
      duration: 0.1,
      ease: "none",
      clearProps: "opacity"
    });
  }

  function focusMainSoon() {
    window.setTimeout(function () {
      if (P.focusMain) P.focusMain();
    }, 0);
  }

  function render(route) {
    view.innerHTML = "";
    view.appendChild(buildFor(route));
    if (!firstPaint) cut();
  }

  function handleRoute(route) {
    var clean = route;
    if (clean.name === "work" && clean.id && !getProject(clean.id)) {
      clean = { name: "work", id: null };
      try { history.replaceState(null, "", "#/work"); } catch (err) { /* ignore */ }
    }
    var key = clean.name + "|" + (clean.id || "");
    if (key === currentKey) return;
    currentKey = key;
    updateDocTitle(clean);
    render(clean);
    if (!firstPaint) focusMainSoon();
    firstPaint = false;
  }

  /* ── Mobile menu ───────────────────────────────────────────── */

  function setMenu(open, returnFocus) {
    menuOpen = open;
    sign.classList.toggle("is-menu-open", open);
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.textContent = open ? "Close" : "Menu";
    if (!open && returnFocus) menuBtn.focus();
  }

  menuBtn.addEventListener("click", function () {
    setMenu(!menuOpen, false);
  });

  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) setMenu(false, false);
  });

  if (window.matchMedia) {
    var wide = window.matchMedia("(min-width: 761px)");
    var onChange = function (event) {
      if (event.matches && menuOpen) setMenu(false, false);
    };
    if (wide.addEventListener) wide.addEventListener("change", onChange);
    else if (wide.addListener) wide.addListener(onChange);
  }

  /* ── Keyboard ──────────────────────────────────────────────── */

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" && event.key !== "Esc") return;
    if (menuOpen) {
      event.preventDefault();
      setMenu(false, true);
      return;
    }
    var route = P.parse ? P.parse() : { name: "about", id: null };
    if (route.name === "work" && route.id) {
      event.preventDefault();
      location.hash = "#/work";
    }
  });

  var skip = document.querySelector(".skip-link");
  if (skip) {
    skip.addEventListener("click", function (event) {
      event.preventDefault();
      if (P.focusMain) P.focusMain();
      if (main) main.scrollIntoView({ block: "start" });
    });
  }

  /* ── Boot ──────────────────────────────────────────────────── */

  initChrome();
  currentKey = null;
  if (!location.hash) {
    try { history.replaceState(null, "", "#/about"); } catch (err) { /* file:// */ }
  }
  P.onChange(handleRoute);
  P.start();
})();
