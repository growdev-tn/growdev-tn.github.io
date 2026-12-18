/* GrowDev — page behaviour: header, menu, reveal on scroll, language links */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  if (typeof GD.reduceMotion !== "boolean") GD.reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- header: a line under the bar once the page has moved, and the section being read ---------- */
  function header() {
    var h = $(".site-header");
    var links = $$('.nav a[href^="#"]:not(.nav__cta)');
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
    var els = $$("[data-reveal]");
    if (!("IntersectionObserver" in window) || GD.reduceMotion) { els.forEach(function (e) { e.classList.add("is-in"); }); return; }
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("is-in"); io.unobserve(x.target); } });
    }, { threshold: 0, rootMargin: "0px 0px 15% 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- language links: remember a deliberate choice (see boot.js) ---------- */
  function lang() {
    $$(".lang a[data-lang]").forEach(function (a) {
      a.addEventListener("click", function () {
        try { localStorage.setItem("gd-lang", a.getAttribute("data-lang")); } catch (e) { /* storage blocked */ }
      });
    });
  }

  GD.ui = {
    init: function () {
      header(); menu(); lang(); reveal();
      var y = $("#year"); if (y) y.textContent = new Date().getFullYear();
    }
  };
})();
