(function () {
  "use strict";

  var SITE = window.SITE;
  var P = window.Proto;

  if (!SITE || !P) {
    return;
  }

  var gsap = window.gsap;
  var NAMES = ["about", "work", "toolkit", "contact"];
  var PAGES = { about: "About", work: "Work", toolkit: "Toolkit", contact: "Contact" };
  var LED_TEXT = {
    about: "ACTIVE / ABOUT",
    work: "ACTIVE / WORK",
    toolkit: "ACTIVE / TOOLKIT",
    contact: "ACTIVE / CONTACT"
  };

  var view = document.querySelector("#view");
  var led = document.querySelector("#led");
  var ledLabel = document.querySelector("#led-label");
  var foot = document.querySelector("#foot");
  var switches = Array.prototype.slice.call(document.querySelectorAll(".switch"));

  var blinkTween = null;
  var viewTween = null;
  var pendingFocusId = null;
  var previousName = null;
  var previousId = null;
  var firstPaint = true;

  /* ── Helpers ─────────────────────────────────────────────── */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad2(value) {
    var n = Number(value) || 0;
    return n < 10 ? "0" + n : String(n);
  }

  function parseRaw() {
    var hash = window.location.hash.replace(/^#\/?/, "");
    var parts = hash.split("/").filter(Boolean);
    var name = NAMES.indexOf(parts[0]) > -1 ? parts[0] : "about";
    return { name: name, id: name === "work" ? parts[1] || null : null };
  }

  function panelKicker(index, label) {
    return '<p class="panel-kicker">' + esc(index + " / " + label) + "</p>";
  }

  function specList(rows) {
    return (
      "<dl>" +
      rows
        .map(function (row) {
          return (
            '<div class="spec__row"><dt>' +
            esc(row[0]) +
            "</dt><dd>" +
            esc(row[1]) +
            "</dd></div>"
          );
        })
        .join("") +
      "</dl>"
    );
  }

  function stackLine(project) {
    return (project.stack || []).join(" · ");
  }

  /* ── Chrome ──────────────────────────────────────────────── */

  function renderFooter() {
    if (!foot || foot.getAttribute("data-rendered")) {
      return;
    }
    var links = SITE.links || {};
    var rows = [];
    if (links.linkedin) {
      rows.push('<a href="' + esc(links.linkedin) + '" target="_blank" rel="noopener">LinkedIn ↗</a>');
    }
    if (links.github) {
      rows.push('<a href="' + esc(links.github) + '" target="_blank" rel="noopener">GitHub ↗</a>');
    }
    if (links.email) {
      rows.push('<a href="mailto:' + esc(links.email) + '">Email ↗</a>');
    }
    foot.innerHTML =
      '<p class="foot__note">' + esc(SITE.footer) + "</p>" +
      '<div class="foot__links">' + rows.join("") + "</div>";
    foot.setAttribute("data-rendered", "1");
  }

  function renderBenchMeta() {
    var meta = document.querySelector("[data-bench-meta]");
    if (meta) {
      meta.textContent = SITE.role + " · " + SITE.location;
    }
  }

  /* ── LED / switches ──────────────────────────────────────── */

  function killBlink() {
    if (blinkTween) {
      blinkTween.kill();
      blinkTween = null;
    }
    if (led && gsap) {
      gsap.set(led, { opacity: 1 });
    }
  }

  function setLed(route) {
    killBlink();
    if (ledLabel) {
      ledLabel.textContent = LED_TEXT[route.name] || LED_TEXT.about;
    }
    if (!led || !gsap || P.reduced()) {
      return;
    }
    var tl = gsap.timeline({
      repeat: -1,
      repeatDelay: 0.8,
      defaults: { duration: 0.09, ease: "steps(2)" }
    });
    tl.to(led, { opacity: 0.18 }).to(led, { opacity: 1 });
    blinkTween = tl;
  }

  function syncNav(route) {
    switches.forEach(function (link) {
      var active = link.getAttribute("data-route") === route.name;
      link.classList.toggle("is-active", active);
      if (active) {
        link.setAttribute("aria-current", "page");
      } else if (link.getAttribute("aria-current") === "page") {
        link.removeAttribute("aria-current");
      }
    });
  }

  /* ── Motion ──────────────────────────────────────────────── */

  function animateView() {
    if (!view || !gsap || P.reduced()) {
      return;
    }
    if (viewTween) {
      viewTween.kill();
    }
    viewTween = gsap.fromTo(
      view,
      { opacity: 0, x: 8 },
      {
        opacity: 1,
        x: 0,
        duration: 0.16,
        ease: "steps(4)",
        clearProps: "opacity,transform"
      }
    );
  }

  function animateBay(bay) {
    if (!bay || !gsap || P.reduced()) {
      return;
    }
    gsap.fromTo(
      bay,
      { height: 0 },
      {
        height: bay.scrollHeight,
        duration: 0.17,
        ease: "steps(4)",
        clearProps: "height",
        onComplete: function () {
          bay.style.height = "";
        }
      }
    );
  }

  /* ── About ───────────────────────────────────────────────── */

  function renderAbout() {
    var rest = SITE.name.indexOf(SITE.first) === 0 ? SITE.name.slice(SITE.first.length).trim() : SITE.name;
    var bio = (SITE.bio || [])
      .map(function (paragraph) {
        return "<p>" + esc(paragraph) + "</p>";
      })
      .join("");
    var highlights = (SITE.highlights || [])
      .map(function (item, i) {
        return (
          '<article class="hl">' +
          '<span class="hl__num">' + esc(item.num || item.number || pad2(i + 1)) + "</span>" +
          "<h3>" + esc(item.title) + "</h3>" +
          '<p class="hl__role">' + esc(item.role || item.meta || "") + "</p>" +
          "<p>" + esc(item.summary || item.body || "") + "</p>" +
          "</article>"
        );
      })
      .join("");
    var chips = (SITE.tools || [])
      .map(function (group) {
        return '<span class="tool-chip">' + esc(group.label) + " · " + pad2((group.items || []).length) + "</span>";
      })
      .join("");

    view.innerHTML =
      panelKicker("01", "IDENTITY") +
      "<h1>" +
      esc(SITE.first) +
      (rest ? " <em>" + esc(rest) + "</em>" : "") +
      "</h1>" +
      '<p class="lead">' + esc(SITE.summary) + "</p>" +
      '<div class="spec-strip">' +
      [
        ["BASED", SITE.location],
        ["FOCUS", SITE.role],
        ["STATUS", SITE.availability],
        ["WINDOW", SITE.remote]
      ]
        .map(function (cell) {
          return (
            '<div><p class="spec-cell__k">' + esc(cell[0]) + '</p><p class="spec-cell__v">' + esc(cell[1]) + "</p></div>"
          );
        })
        .join("") +
      "</div>" +
      '<div class="about-grid">' +
      '<div class="bio"><p class="lbl">PROFILE</p>' +
      bio +
      '<blockquote class="quote"><p>“' +
      esc(SITE.quote) +
      '”</p><footer>— ' +
      esc(SITE.name) +
      "</footer></blockquote></div>" +
      "<aside>" +
      '<div class="spec"><p class="lbl">RECORD</p>' +
      specList([
        ["Based", SITE.location],
        ["Role", SITE.role],
        ["Status", SITE.availability],
        ["Window", SITE.remote]
      ]) +
      "</div>" +
      '<div class="approach"><p class="lbl">APPROACH</p><p>' + esc(SITE.approach) + "</p></div>" +
      "</aside>" +
      "</div>" +
      '<section class="hl-section"><p class="lbl">TRACE</p><div class="hl-grid">' +
      highlights +
      "</div>" +
      '<div class="tool-index"><span class="lbl">TOOLKIT</span>' +
      chips +
      '<a class="tool-chip tool-chip--link" href="#/toolkit">Open toolkit →</a></div></section>';
  }

  /* ── Work ────────────────────────────────────────────────── */

  function renderBay(project) {
    var index = SITE.work.indexOf(project);
    var rows = [
      ["Index", pad2(index + 1) + " / " + pad2(SITE.work.length)],
      ["Record", project.id],
      ["Layers", pad2((project.stack || []).length) + " in stack"],
      ["Output", project.url ? "External link" : "Filed"]
    ];

    return (
      '<section class="bay" id="bay" aria-labelledby="bay-title">' +
      '<div class="bay__head"><p class="etch">Bay ' +
      pad2(index + 1) +
      " / " +
      esc(project.id) +
      '</p><a class="bay__close" href="#/work" data-close>Close bay ×</a></div>' +
      '<div class="bay__body">' +
      "<div>" +
      '<h2 id="bay-title">' +
      esc(project.title) +
      "</h2>" +
      '<p class="bay__short">' + esc(project.short) + "</p>" +
      '<p class="bay__text">' + esc(project.body) + "</p>" +
      '<ul class="bay__tags">' +
      (project.stack || [])
        .map(function (tag) {
          return '<li class="bay__tag">' + esc(tag) + "</li>";
        })
        .join("") +
      "</ul>" +
      (project.url
        ? '<a class="bay__link" href="' + esc(project.url) + '" target="_blank" rel="noopener">Open project ↗</a>'
        : "") +
      "</div>" +
      '<aside class="bay__spec spec"><p class="lbl">SPEC</p>' +
      specList(rows) +
      (project.url
        ? '<p class="lbl" style="padding:10px 11px 0;margin:0">LINK</p><p style="padding:0 11px 11px;margin:0;font-family:var(--mono);font-size:9px;line-height:1.5;overflow-wrap:anywhere"><a href="' +
          esc(project.url) +
          '" target="_blank" rel="noopener" style="color:var(--amber)">' +
          esc(project.url.replace(/^https?:\/\//, "")) +
          "</a></p>"
        : "") +
      "</aside>" +
      "</div></section>"
    );
  }

  function renderWork(route) {
    var projects = SITE.work || [];
    var active = null;

    if (route.id) {
      active = projects.filter(function (project) {
        return project.id === route.id;
      })[0];
      if (!active) {
        window.history.replaceState(null, "", "#/work");
        route = { name: "work", id: null };
      }
    }

    var rows = projects
      .map(function (project, i) {
        var isActive = active && active.id === project.id;
        return (
          '<a class="wrow' +
          (isActive ? " is-active" : "") +
          '" href="#/work/' +
          esc(project.id) +
          '" data-id="' +
          esc(project.id) +
          '" data-index="' +
          i +
          '"' +
          (isActive ? ' aria-current="page"' : "") +
          ">" +
          '<span class="wrow__n">' +
          pad2(i + 1) +
          "</span>" +
          '<span class="wrow__cell"><span class="wrow__title">' +
          esc(project.title) +
          '</span><span class="wrow__short">' +
          esc(project.short) +
          "</span></span>" +
          '<span class="wrow__stack">' +
          esc(stackLine(project)) +
          "</span>" +
          '<span class="wrow__mark">' +
          (isActive ? "OPEN" : "VIEW") +
          "</span></a>"
        );
      })
      .join("");

    view.innerHTML =
      panelKicker("02", "WORK LOG") +
      '<div class="work-head"><h1>Work <em>log</em></h1><p class="work-count">' +
      pad2(projects.length) +
      " PROJECTS · SELECT A ROW</p></div>" +
      '<div class="wtable"><div class="wthead" aria-hidden="true"><span>No.</span><span>Project / note</span><span>Stack</span><span class="whead__mark">File</span></div>' +
      rows +
      "</div>" +
      (active ? renderBay(active) : "");

    var bay = view.querySelector("#bay");
    if (bay) {
      animateBay(bay);
      var close = bay.querySelector("[data-close]");
      if (close) {
        close.addEventListener("click", function () {
          var activeRow = view.querySelector(".wrow.is-active");
          pendingFocusId = activeRow ? activeRow.getAttribute("data-id") : null;
        });
      }
    }

    bindWorkKeys();
  }

  function bindWorkKeys() {
    var table = view.querySelector(".wtable");
    if (!table) {
      return;
    }
    var rows = Array.prototype.slice.call(view.querySelectorAll(".wrow"));
    table.addEventListener("keydown", function (event) {
      var index = rows.indexOf(document.activeElement);
      if (index === -1) {
        return;
      }
      var next = null;
      if (event.key === "ArrowDown") {
        next = rows[(index + 1) % rows.length];
      } else if (event.key === "ArrowUp") {
        next = rows[(index - 1 + rows.length) % rows.length];
      } else if (event.key === "Home") {
        next = rows[0];
      } else if (event.key === "End") {
        next = rows[rows.length - 1];
      }
      if (next) {
        event.preventDefault();
        next.focus();
      }
    });
  }

  /* ── Toolkit ─────────────────────────────────────────────── */

  function renderToolkit() {
    var groups = SITE.tools || [];
    var total = groups.reduce(function (sum, group) {
      return sum + (group.items || []).length;
    }, 0);

    var racks = groups
      .map(function (group, i) {
        return (
          '<section class="rack" aria-labelledby="rack-' +
          i +
          '">' +
          '<div class="rack__head"><span class="rack__n">' +
          pad2(i + 1) +
          '</span><h2 id="rack-' +
          i +
          '">' +
          esc(group.label) +
          "</h2></div><ul>" +
          (group.items || [])
            .map(function (item) {
              return "<li>" + esc(item) + "</li>";
            })
            .join("") +
          "</ul></section>"
        );
      })
      .join("");

    view.innerHTML =
      panelKicker("03", "TOOLKIT") +
      '<div class="work-head"><h1>Tool<em>kit</em></h1><p class="work-count">' +
      pad2(groups.length) +
      " GROUPS · " +
      pad2(total) +
      " TOOLS</p></div>" +
      '<div class="tool-rack">' +
      racks +
      "</div>" +
      '<div class="tool-foot"><a class="bay__link" href="#/work">Open work log →</a></div>';
  }

  /* ── Contact ─────────────────────────────────────────────── */

  function linkRow(label, href, external, note) {
    return (
      '<a href="' +
      esc(href) +
      '"' +
      (external ? ' target="_blank" rel="noopener"' : "") +
      "><span>" +
      esc(label) +
      '</span><span aria-hidden="true">' +
      esc(note || "↗") +
      "</span></a>"
    );
  }

  function renderContact() {
    var links = SITE.links || {};
    var rows = [];
    if (links.linkedin) {
      rows.push(linkRow("LinkedIn", links.linkedin, true));
    }
    if (links.github) {
      rows.push(linkRow("GitHub", links.github, true));
    }
    if (links.site) {
      rows.push(linkRow("Portfolio site", links.site, true));
    }
    if (links.email) {
      rows.push(linkRow("Email", "mailto:" + links.email, false, "↗"));
    }

    view.innerHTML =
      panelKicker("04", "CONTACT") +
      "<h1>Contact</h1>" +
      '<div class="contact-grid">' +
      "<div>" +
      '<p class="contact-lead">' +
      esc(SITE.availability) +
      " · " +
      esc(SITE.remote) +
      ".</p>" +
      '<a class="mailto" href="mailto:' +
      esc(links.email || "") +
      '">' +
      esc(links.email || "") +
      "</a>" +
      '<div class="links">' +
      rows.join("") +
      "</div>" +
      "</div>" +
      '<aside class="contact-aside">' +
      '<div class="spec"><p class="lbl">AVAILABILITY</p>' +
      specList([
        ["Based", SITE.location],
        ["Status", SITE.availability],
        ["Window", SITE.remote],
        ["Record", "KM—01"]
      ]) +
      "</div>" +
      '<p class="contact-note">Callsign KM—01 · Accra, Ghana</p>' +
      "</aside>" +
      "</div>";
  }

  /* ── Routing ─────────────────────────────────────────────── */

  function updateTitle(route) {
    var project = route.id ? P.project(route.id) : null;
    document.title = (project ? project.title : PAGES[route.name] || "About") + " — " + SITE.name;
  }

  function focusAfterRender(route) {
    var row = pendingFocusId ? view.querySelector('.wrow[data-id="' + pendingFocusId + '"]') : null;
    if (row) {
      pendingFocusId = null;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
      return;
    }

    if (route.name === "work" && route.id) {
      var title = view.querySelector("#bay-title");
      if (title) {
        title.setAttribute("tabindex", "-1");
        title.focus({ preventScroll: true });
        var bay = view.querySelector("#bay");
        if (bay) {
          bay.scrollIntoView({ block: "nearest" });
        }
      }
      return;
    }

    P.focusMain();
  }

  function handleRoute() {
    var route = parseRaw();
    var isFirst = firstPaint;

    syncNav(route);
    renderFooter();

    if (route.name === "work") {
      renderWork(route);
      route = parseRaw();
    } else if (route.name === "toolkit") {
      renderToolkit();
    } else if (route.name === "contact") {
      renderContact();
    } else {
      renderAbout();
    }

    setLed(route);
    animateView();
    updateTitle(route);

    if (previousName && previousName !== route.name && !pendingFocusId && !isFirst) {
      window.scrollTo(0, 0);
    } else if (route.name === "work" && previousId && !route.id && !pendingFocusId && !isFirst) {
      window.scrollTo(0, 0);
    }
    previousName = route.name;
    previousId = route.id;

    if (!isFirst) {
      focusAfterRender(route);
    }

    firstPaint = false;
  }

  /* ── Boot ────────────────────────────────────────────────── */

  renderBenchMeta();
  renderFooter();

  if (!window.location.hash) {
    window.history.replaceState(null, "", "#/about");
  }

  var skip = document.querySelector(".skip-link");
  if (skip) {
    skip.addEventListener("click", function (event) {
      event.preventDefault();
      P.focusMain();
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") {
      return;
    }
    var route = parseRaw();
    if (route.name === "work" && route.id) {
      pendingFocusId = route.id;
      window.location.hash = "#/work";
    }
  });

  P.onChange(handleRoute);
  P.start();
})();
