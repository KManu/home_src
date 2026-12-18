/* Tiny hash router + helpers shared by all nine prototypes. */
(function () {
  const NAMES = ["about", "work", "contact"];
  const listeners = [];
  let current = null;

  const qs = (sel, root) => (root || document).querySelector(sel);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function parse() {
    const raw = (location.hash || "").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    const name = NAMES.indexOf(parts[0]) > -1 ? parts[0] : "about";
    return { name: name, id: parts[1] || null };
  }

  function emit(route, prev) {
    listeners.forEach(function (fn) {
      fn(route, prev);
    });
  }

  function go(name, id) {
    const hash = "#/" + name + (id ? "/" + id : "");
    if (location.hash === hash) return;
    location.hash = hash;
  }

  function start() {
    current = parse();
    applyNav(current);
    emit(current, null);
    window.addEventListener("hashchange", function () {
      const next = parse();
      const prev = current;
      current = next;
      applyNav(next);
      emit(next, prev);
    });
  }

  function onChange(fn) {
    listeners.push(fn);
    if (current) {
      applyNav(current);
      fn(current, null);
    }
  }

  function applyNav(route) {
    qsa("[data-route]").forEach(function (el) {
      const isActive = el.getAttribute("data-route") === route.name;
      if (isActive) {
        el.setAttribute("aria-current", "page");
        el.classList.add("is-active");
      } else {
        el.removeAttribute("aria-current");
        el.classList.remove("is-active");
      }
    });
  }

  function reduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function project(id) {
    return (window.SITE.work || []).filter(function (p) {
      return p.id === id;
    })[0];
  }

  function focusMain() {
    const main = qs("#main") || qs("main");
    if (!main) return;
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
  }

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    } else {
      fn();
    }
  }

  window.Proto = {
    qs: qs,
    qsa: qsa,
    parse: parse,
    go: go,
    start: start,
    onChange: onChange,
    reduced: reduced,
    focusMain: focusMain,
    project: project,
    ready: ready,
    routes: NAMES.slice()
  };
})();
