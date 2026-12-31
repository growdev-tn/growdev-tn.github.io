/* GrowDev — page behaviour: header, menu, reveal on scroll, 3D depth on the home page, language links */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  if (typeof GD.reduceMotion !== "boolean") GD.reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- header: a line under the bar once the page has moved, and the section being read ---------- */
  function header() {
    var h = $(".site-header");
    var links = $$('.nav a[href^="#"]:not(.nav__cta),.pjump a');   // .pjump: the categories of the price list
    var secs = links.map(function (a) { return $(a.getAttribute("href")); });
    var ticking = false;
    function update() {
      ticking = false;
      var y = window.scrollY || 0;
      h.classList.toggle("is-scrolled", y > 8);
      var cur = -1, line = 160;
      secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) cur = i; });
      links.forEach(function (a, i) { i === cur ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); });
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* ---------- mobile menu ---------- */
  var MENU_BREAKPOINT = 1140; // px: the same width as the "Header menu" media query in styles.css
  function menu() {
    var btn = $(".menu-btn"), nav = $("#menu");
    function set(open) {
      btn.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
      var bar = nav.closest(".site-header"); if (bar) bar.classList.toggle("is-menu-open", open);
      document.body.style.overflow = open ? "hidden" : "";
    }
    btn.addEventListener("click", function () { set(btn.getAttribute("aria-expanded") !== "true"); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); btn.focus(); } });
    window.addEventListener("resize", function () { if (window.innerWidth > MENU_BREAKPOINT) set(false); });
  }

  /* ---------- reveal on scroll: each block rises once, just before it enters the screen (a short, small rise, so a quick scroll never shows faded boxes) ---------- */
  function reveal() {
    var still = !("IntersectionObserver" in window) || GD.reduceMotion;
    function once(list, cls, part, margin) {
      if (still) { list.forEach(function (e) { e.classList.add(cls); }); return; }
      var io = new IntersectionObserver(function (en) {
        en.forEach(function (x) { if (x.isIntersecting && x.intersectionRatio >= part) { x.target.classList.add(cls); io.unobserve(x.target); } });
      }, { threshold: part, rootMargin: "99999px 0px " + margin + " 0px" });   // the tall top margin: what a jump has passed counts as seen, so nothing above the screen stays hidden
      list.forEach(function (e) { io.observe(e); });
    }
    once($$("[data-reveal]"), "is-in", 0, "15%");
    once($$(".pcat .tier"), "is-drawn", 0.5, "-8%");   // the price list: a card draws its line and ticks once half of it can be seen
  }

  /* ---------- 3D depth (home page): the first picture turns in perspective as the page scrolls and follows the pointer; the service cards
     lean towards the pointer. Only CSS variables are set here (styles.css does the 3D); nothing moves for "reduce motion" or on a touch screen. ---------- */
  function depth() {
    if (GD.reduceMotion || !window.matchMedia || !window.matchMedia("(hover:hover) and (pointer:fine)").matches) return;
    var art = $(".hero .stage__art"), px = 0, py = 0, ticking = false;
    function set(el, k, v) { el.style.setProperty(k, v.toFixed(3)); }
    function draw() {
      ticking = false;
      if (!art) return;
      var r = art.getBoundingClientRect(), vh = window.innerHeight || 1;
      set(art, "--sy", Math.max(0, Math.min(1, 1 - (r.top + r.height / 2) / vh)) * 2 - 1);   // -1 low on the screen, 0 in the middle, 1 high
      set(art, "--px", px); set(art, "--py", py);
    }
    function ask() { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }
    if (art) {
      art.classList.add("is-3d");
      window.addEventListener("scroll", ask, { passive: true });
      window.addEventListener("resize", ask);
      art.parentNode.addEventListener("pointermove", function (e) { var r = art.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; ask(); });
      art.parentNode.addEventListener("pointerleave", function () { px = 0; py = 0; ask(); });
      draw();
    }
    $$(".svc").forEach(function (c) {
      c.classList.add("is-3d");
      c.addEventListener("pointermove", function (e) { var r = c.getBoundingClientRect(); set(c, "--px", (e.clientX - r.left) / r.width - 0.5); set(c, "--py", (e.clientY - r.top) / r.height - 0.5); });
      c.addEventListener("pointerleave", function () { set(c, "--px", 0); set(c, "--py", 0); });
    });
  }

  /* ---------- language links: remember a deliberate choice (see boot.js) ---------- */
  function lang() {
    $$(".lang a[data-lang]").forEach(function (a) {
      a.addEventListener("click", function () {
        try { localStorage.setItem("gd-lang", a.getAttribute("data-lang")); } catch (e) { /* storage blocked */ }
      });
    });
  }

  /* ---------- Réalisations: a button shows the projects of one kind ---------- */
  function filter() {
    var btns = $$(".case-filter button"), cards = $$(".case");
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-kind");
        btns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        cards.forEach(function (c) {
          c.hidden = k !== "all" && c.getAttribute("data-kinds").split(" ").indexOf(k) < 0;
          c.classList.remove("is-shown"); void c.offsetWidth; c.classList.add("is-in", "is-shown");
        });
      });
    });
  }

  GD.ui = {
    init: function () {
      header(); menu(); lang(); reveal(); depth(); filter();
      var y = $("#year"); if (y) y.textContent = new Date().getFullYear();
    }
  };
})();
