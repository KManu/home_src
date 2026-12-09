/* G — Vitrine. A single pane of smoked glass over a petrol field.
   Content comes from window.SITE; routing from window.Proto. */

(function () {
  "use strict";

  var SITE = window.SITE || {};
  var P = window.Proto;
  if (!P || !SITE.work || !SITE.work.length) return;

  var gsap = window.gsap;
  var view = document.getElementById("view");
  var foot = document.getElementById("foot");
  var paneMain = document.getElementById("main");
  var pane = document.getElementById("pane");
  var paneUrl = document.querySelector(".pane__url");

  var currentPage = null;
  var routeToken = 0;
  var collapseFocusId = null;
  var firstPaint = true;

  /* ── Small helpers ─────────────────────────────────────────── */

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

  function stackList(stack) {
    if (!stack) return [];
    return Array.isArray(stack) ? stack : [stack];
  }

  function padProjects(projects) {
    return projects.length < 10 ? "0" + projects.length : String(projects.length);
  }

  function getProject(id) {
    return P.project ? P.project(id) : null;
  }

  /* ── Persistent chrome ─────────────────────────────────────── */

  function initChrome() {
    var mark = document.querySelector("[data-mast-mark]");
    var meta = document.querySelector("[data-mast-meta]");
    var status = document.querySelector("[data-mast-status]");
    if (mark) mark.textContent = SITE.name || "";
    if (meta) meta.textContent = (SITE.role || "") + " · " + (SITE.location || "");
    if (status) status.textContent = SITE.availability || "";

    var links = SITE.links || {};
    var items = [];
    if (links.email) items.push(["Email", "mailto:" + links.email, false]);
    if (links.linkedin) items.push(["LinkedIn", links.linkedin, true]);
    if (links.github) items.push(["GitHub", links.github, true]);

    var list = h("div", { class: "foot__links" });
    items.forEach(function (item) {
      var a = h("a", { href: item[1], text: item[0] });
      if (item[2]) {
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
      }
      list.appendChild(a);
    });

    foot.innerHTML = "";
    foot.appendChild(h("p", { class: "foot__note", text: SITE.footer || "" }));
    foot.appendChild(list);
  }

  /* ── About ─────────────────────────────────────────────────── */

  function buildAbout() {
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("About — " + (SITE.location || "")));

    var title = h("h1", { id: "page-title" }, ["Hi, I'm ", h("em", { text: SITE.first + "." })]);
    section.appendChild(title);
    section.appendChild(h("p", { class: "lede", text: SITE.summary || "" }));

    var grid = h("div", { class: "about-grid" });
    var mainCol = h("div", { class: "about-main" });
    mainCol.appendChild(h("p", { class: "label", text: "The long version" }));
    (SITE.bio || []).forEach(function (para) {
      mainCol.appendChild(h("p", { text: para }));
    });
    if (SITE.quote) {
      var quote = h("blockquote", { class: "quote" });
      quote.appendChild(h("p", { text: SITE.quote }));
      quote.appendChild(h("footer", { text: "Working principle" }));
      mainCol.appendChild(quote);
    }
    grid.appendChild(mainCol);

    var aside = h("div", { class: "record" });
    aside.appendChild(h("p", { class: "label", text: "The record" }));
    var dl = h("dl");
    [
      ["Based", SITE.location],
      ["Focus", SITE.role],
      ["Status", SITE.availability],
      ["Window", SITE.remote]
    ].forEach(function (row) {
      if (!row[1]) return;
      dl.appendChild(h("div", {}, [h("dt", { text: row[0] }), h("dd", { text: row[1] })]));
    });
    aside.appendChild(dl);
    if (SITE.approach) {
      var approach = h("div", { class: "approach" });
      approach.appendChild(h("p", { class: "label", text: "Approach" }));
      approach.appendChild(h("p", { text: SITE.approach }));
      aside.appendChild(approach);
    }
    grid.appendChild(aside);
    section.appendChild(grid);

    if (SITE.highlights && SITE.highlights.length) {
      var high = h("div", { class: "highlights" });
      high.appendChild(h("p", { class: "label", text: "Selected highlights" }));
      var hlGrid = h("div", { class: "hl-grid" });
      SITE.highlights.forEach(function (item, index) {
        var card = h("div", { class: "hl" });
        card.appendChild(h("span", { class: "hl__num", text: item.num || item.number || pad(index + 1) }));
        card.appendChild(h("h3", { text: item.title || "" }));
        var role = item.role || item.meta || item.context;
        if (role) card.appendChild(h("p", { class: "hl__role", text: role }));
        var body = item.summary || item.body || item.description || item.text;
        if (body) card.appendChild(h("p", { text: body }));
        hlGrid.appendChild(card);
      });
      high.appendChild(hlGrid);
      section.appendChild(high);
    }

    if (SITE.tools && SITE.tools.length) {
      var tools = h("div", { class: "tools" });
      tools.appendChild(h("p", { class: "label", text: "The toolkit" }));
      var toolGrid = h("div", { class: "tool-grid" });
      SITE.tools.forEach(function (group) {
        var box = h("div", { class: "tool" });
        var groupName = group.label || group.name || group.title || "";
        var items = group.items || group.tools || group.list || [];
        box.appendChild(h("h3", { text: groupName }));
        box.appendChild(h("p", { text: items.join(" · ") }));
        toolGrid.appendChild(box);
      });
      tools.appendChild(toolGrid);
      section.appendChild(tools);
    }

    return section;
  }

  /* ── Work ──────────────────────────────────────────────────── */

  function buildWork(route) {
    var projects = SITE.work;
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("Work — selected projects"));

    var head = h("div", { class: "view-head" });
    head.appendChild(h("h1", { id: "page-title" }, ["Nine ", h("em", { text: "builds." })]));
    head.appendChild(h("p", { class: "view-count", text: padProjects(projects) + " projects" }));
    section.appendChild(head);

    var list = h("div", { class: "projects" });
    projects.forEach(function (project, index) {
      var open = route.id === project.id;
      var article = h("article", { class: "project", "data-id": project.id });
      var row = h("button", {
        class: "project__row",
        type: "button",
        "data-project-toggle": "",
        "data-project-id": project.id,
        "aria-expanded": open ? "true" : "false",
        "aria-controls": "panel-" + project.id
      });
      row.appendChild(h("span", { class: "project__n", text: pad(index + 1) }));
      row.appendChild(h("span", { class: "project__title", text: project.title }));
      row.appendChild(h("span", { class: "project__short", text: project.short || "" }));
      row.appendChild(h("span", { class: "project__stack", text: stackList(project.stack).join(" · ") }));
      row.appendChild(h("span", { class: "project__icon", "aria-hidden": "true", text: "+" }));
      article.appendChild(row);

      var panel = h("div", { class: "project__panel", id: "panel-" + project.id });
      panel.hidden = !open;
      var inner = h("div", { class: "project__panel-inner" });
      var body = h("div", { class: "project__body" });
      body.appendChild(h("p", { class: "label", text: "Outline" }));
      body.appendChild(h("p", { text: project.body || project.short || "" }));
      inner.appendChild(body);

      var aside = h("div", { class: "project__aside" });
      aside.appendChild(h("p", { class: "label", text: "Stack" }));
      var chips = h("p", { class: "chips" });
      stackList(project.stack).forEach(function (tech) {
        chips.appendChild(h("span", { class: "chip", text: tech }));
      });
      aside.appendChild(chips);
      aside.appendChild(h("p", {
        class: "project__index",
        text: "Selected work — " + pad(index + 1) + " / " + padProjects(projects)
      }));
      if (project.url) {
        aside.appendChild(h("a", {
          class: "project__url",
          href: project.url,
          target: "_blank",
          rel: "noopener noreferrer",
          text: "Visit project ↗"
        }));
      }
      inner.appendChild(aside);
      panel.appendChild(inner);
      article.appendChild(panel);

      if (open) article.classList.add("is-open");
      list.appendChild(article);
    });
    section.appendChild(list);
    return section;
  }

  function focusRow(id) {
    var row = view.querySelector('[data-project-toggle][data-project-id="' + id + '"]');
    if (row) row.focus();
  }

  function openProject(id, animate, wantFocus) {
    var article = view.querySelector('.project[data-id="' + id + '"]');
    if (!article) return;
    var panel = article.querySelector(".project__panel");
    var row = article.querySelector(".project__row");
    article.classList.add("is-open");
    row.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    panel.style.overflow = "hidden";
    if (gsap) gsap.killTweensOf(panel);
    if (animate && !reduced() && gsap) {
      var targetHeight = panel.scrollHeight;
      panel.style.height = "0px";
      panel.style.opacity = "0";
      gsap.to(panel, {
        height: targetHeight,
        opacity: 1,
        duration: 0.42,
        ease: "power3.out",
        onComplete: function () {
          panel.style.height = "";
          panel.style.opacity = "";
          panel.style.overflow = "";
        }
      });
    } else {
      panel.style.height = "";
      panel.style.opacity = "";
      panel.style.overflow = "";
    }
    if (wantFocus) window.setTimeout(function () { focusRow(id); }, 30);
  }

  function closeProject(article, animate) {
    var panel = article.querySelector(".project__panel");
    var row = article.querySelector(".project__row");
    article.classList.remove("is-open");
    row.setAttribute("aria-expanded", "false");
    if (gsap) gsap.killTweensOf(panel);
    if (animate && !reduced() && gsap) {
      panel.style.overflow = "hidden";
      gsap.to(panel, {
        height: 0,
        opacity: 0,
        duration: 0.28,
        ease: "power2.in",
        onComplete: function () {
          panel.hidden = true;
          panel.style.height = "";
          panel.style.opacity = "";
          panel.style.overflow = "";
        }
      });
    } else {
      panel.hidden = true;
      panel.style.height = "";
      panel.style.opacity = "";
      panel.style.overflow = "";
    }
  }

  function syncWorkDetail(route, opts) {
    opts = opts || {};
    if (!view.querySelector(".projects")) return;
    var target = null;
    if (route.id && view.querySelector('.project[data-id="' + route.id + '"]')) target = route.id;
    var openArticle = view.querySelector(".project.is-open");
    var openId = openArticle ? openArticle.getAttribute("data-id") : null;
    var focusId = opts.focusRowId || null;

    if (openId === target) {
      if (focusId) focusRow(focusId);
      return;
    }
    if (openId) closeProject(openArticle, opts.animate !== false);
    if (target) openProject(target, opts.animate !== false, focusId === target);
    if (focusId && focusId !== target) window.setTimeout(function () { focusRow(focusId); }, 30);
  }

  /* ── Contact ───────────────────────────────────────────────── */

  function buildContact() {
    var links = SITE.links || {};
    var section = h("section", { class: "view", "aria-labelledby": "page-title" });
    section.appendChild(kicker("Contact — " + (SITE.availability || "")));
    section.appendChild(h("h1", { id: "page-title" }, ["Let's ", h("em", { text: "talk." })]));
    section.appendChild(h("p", {
      class: "lede",
      text: (SITE.availability || "") + " · " + (SITE.remote || "") + ". Email is the fastest way to reach me."
    }));

    if (links.email) {
      var mail = h("a", { class: "mailto", href: "mailto:" + links.email });
      mail.appendChild(h("span", { text: links.email }));
      mail.appendChild(h("span", { class: "mailto__arrow", "aria-hidden": "true", text: "↗" }));
      section.appendChild(mail);
    }

    var grid = h("div", { class: "contact-grid" });
    var elsewhere = h("div", {});
    elsewhere.appendChild(h("p", { class: "label", text: "Elsewhere" }));
    var list = h("div", { class: "contact-links" });
    [
      ["LinkedIn", links.linkedin],
      ["GitHub", links.github],
      ["Email", links.email ? "mailto:" + links.email : null]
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
    elsewhere.appendChild(list);
    grid.appendChild(elsewhere);

    var avail = h("div", {});
    avail.appendChild(h("p", { class: "label", text: "Availability" }));
    var record = h("div", { class: "record" });
    var dl = h("dl");
    var group = h("div");
    [
      ["Status", SITE.availability],
      ["Location", SITE.location],
      ["Time zone", SITE.remote]
    ].forEach(function (row) {
      if (!row[1]) return;
      group.appendChild(h("div", {}, [h("dt", { text: row[0] }), h("dd", { text: row[1] })]));
    });
    dl.appendChild(group);
    record.appendChild(dl);
    avail.appendChild(record);
    grid.appendChild(avail);
    section.appendChild(grid);

    section.appendChild(h("p", {
      class: "contact-note",
      text: "Replies within two working days. No forms, no tracking."
    }));
    return section;
  }

  /* ── Routing and transitions ───────────────────────────────── */

  function updatePaneUrl(route) {
    if (!paneUrl) return;
    paneUrl.textContent = "kmanu.github.io/#/" + route.name + (route.id ? "/" + route.id : "");
  }

  function updateDocTitle(route) {
    var project = route.name === "work" && route.id ? getProject(route.id) : null;
    if (project) document.title = project.title + " — " + SITE.name;
    else if (route.name === "work") document.title = "Portfolio — " + SITE.name;
    else if (route.name === "contact") document.title = "Contact — " + SITE.name;
    else document.title = "About — " + SITE.name;
  }

  function focusMainSoon() {
    window.setTimeout(function () {
      if (P.focusMain) P.focusMain();
    }, 0);
  }

  function buildFor(route) {
    if (route.name === "work") return buildWork(route);
    if (route.name === "contact") return buildContact();
    return buildAbout();
  }

  function swapView(route, animate) {
    var token = ++routeToken;
    var paint = function () {
      view.innerHTML = "";
      view.appendChild(buildFor(route));
    };
    if (!animate || reduced() || !gsap) {
      paint();
      focusMainSoon();
      return;
    }
    gsap.killTweensOf(view);
    gsap.to(view, {
      opacity: 0,
      filter: "blur(10px)",
      y: 10,
      duration: 0.16,
      ease: "power1.in",
      onComplete: function () {
        if (token !== routeToken) return;
        paint();
        gsap.set(view, { opacity: 0, filter: "blur(12px)", y: -12 });
        gsap.to(view, {
          opacity: 1,
          filter: "blur(0px)",
          y: 0,
          duration: 0.32,
          ease: "power2.out",
          clearProps: "filter,transform,opacity",
          onComplete: function () {
            if (token === routeToken) focusMainSoon();
          }
        });
      }
    });
  }

  function handleRoute(route, previousRoute) {
    var pageChanged = route.name !== currentPage;
    var oldPage = currentPage;
    currentPage = route.name;

    updatePaneUrl(route);
    updateDocTitle(route);

    if (!pageChanged) {
      if (route.name === "work") {
        syncWorkDetail(route, { animate: true, focusRowId: collapseFocusId });
        if (!collapseFocusId && !route.id && previousRoute && previousRoute.id) focusMainSoon();
      }
      collapseFocusId = null;
      return;
    }

    var animate = !firstPaint && previousRoute !== null;
    var focusId = collapseFocusId;
    collapseFocusId = null;
    swapView(route, animate);
    updateTabs(route);
    if (focusId && route.name === "work" && route.id === focusId) {
      window.setTimeout(function () { focusRow(focusId); }, 30);
    }
    if (firstPaint) firstPaint = false;
    void oldPage;
  }

  function updateTabs(route) {
    /* Proto.js also does this; this keeps the active state in sync when the
       detail id changes without a hashchange event. */
    var nodes = document.querySelectorAll("[data-route]");
    for (var i = 0; i < nodes.length; i += 1) {
      var matches = nodes[i].getAttribute("data-route") === route.name;
      nodes[i].classList.toggle("is-active", matches);
      if (matches) nodes[i].setAttribute("aria-current", "page");
      else nodes[i].removeAttribute("aria-current");
    }
  }

  /* ── Work rows: expand in place, deep-linked by route ──────── */

  view.addEventListener("click", function (event) {
    var row = event.target.closest ? event.target.closest("[data-project-toggle]") : null;
    if (!row) return;
    event.preventDefault();
    var id = row.getAttribute("data-project-id");
    var isOpen = row.getAttribute("aria-expanded") === "true";
    location.hash = isOpen ? "#/work" : "#/work/" + id;
  });

  /* Escape closes an open detail, returning focus to its row. */
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" && event.key !== "Esc") return;
    var route = P.parse ? P.parse() : { name: "about", id: null };
    if (route.name !== "work" || !route.id) return;
    event.preventDefault();
    collapseFocusId = route.id;
    if (location.hash === "#/work/" + route.id) {
      location.hash = "#/work";
    } else {
      history.replaceState(null, "", "#/work");
      syncWorkDetail({ name: "work", id: null }, { animate: true, focusRowId: collapseFocusId });
      collapseFocusId = null;
    }
  });

  /* Skip link: focus the pane content instead of feeding "#main" to the router. */
  var skip = document.querySelector(".skip-link");
  if (skip) {
    skip.addEventListener("click", function (event) {
      event.preventDefault();
      if (P.focusMain) P.focusMain();
      if (paneMain) paneMain.scrollIntoView({ block: "start" });
    });
  }

  /* ── Pointer tilt on the pane ──────────────────────────────── */

  function initTilt() {
    if (!gsap || !window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var rotX = gsap.quickTo(pane, "rotationX", { duration: 0.7, ease: "power2.out" });
    var rotY = gsap.quickTo(pane, "rotationY", { duration: 0.7, ease: "power2.out" });
    window.addEventListener("pointermove", function (event) {
      if (reduced()) return;
      var nx = event.clientX / window.innerWidth - 0.5;
      var ny = event.clientY / window.innerHeight - 0.5;
      rotY(nx * 4.2);
      rotX(ny * -3.2);
    }, { passive: true });
    document.addEventListener("mouseleave", function () {
      rotX(0);
      rotY(0);
    });
  }

  /* ── Boot ──────────────────────────────────────────────────── */

  initChrome();
  initTilt();
  if (!location.hash) {
    try { history.replaceState(null, "", "#/about"); } catch (err) { /* file:// */ }
  }
  P.onChange(handleRoute);
  P.start();

  if (gsap && !reduced()) {
    gsap.from(pane, {
      opacity: 0,
      y: 26,
      filter: "blur(8px)",
      duration: 0.9,
      ease: "power3.out",
      delay: 0.05,
      clearProps: "filter,transform,opacity"
    });
  }
})();
