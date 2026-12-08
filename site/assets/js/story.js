/* GrowDev — "Follow one order" (home page, #commande).
   The four pictures are in the page as plain HTML: stacked on a phone, in a grid on a tablet, and that is also what a visitor sees without JavaScript
   or with "reduce motion". On a wide and tall window this script builds ONE stage from copies of the four pictures, pins it beside the steps and moves
   it with the scroll: the steps scroll past, the stage follows the order from the shop to Odoo, to the stock and the invoice, to the phone, and the line
   along the steps fills. Nothing is stored, nothing is requested, and no text is written here: the pictures are copied, so the three languages come along. */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};

  var MIN_W = 1024, MIN_H = 600;   // px: the same numbers as the "order story" media query in styles.css (tools/check.mjs compares them)
  var QUERY = "(min-width:" + MIN_W + "px) and (min-height:" + MIN_H + "px)";
  var ON_AT = 0.55;                // a picture plays its small animation once the camera is closer to it than this (in steps)
  var LINK = '<span class="stage__link" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-arrow"/></svg></span>';

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  // The camera rests on a step and travels to the next one while the reader is in the middle of the gap between the two: t runs from 0 to 1 over
  // that gap, the camera stands still for the first 30 % and the last 30 % of it.
  function ease(t) {
    t = clamp((t - 0.3) / 0.4, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // centers: where the middle of each step is on the screen, from the top step down; line: where the reader is looking (the middle of the stage).
  // Gives a number from 0 to centers.length - 1: a whole number when the line is level with a step, a fraction while the camera travels.
  function camAt(centers, line) {
    var n = centers.length, k, span;
    if (!n || line <= centers[0]) return 0;
    if (line >= centers[n - 1]) return n - 1;
    for (k = 0; k < n - 1; k++) {
      if (line < centers[k + 1]) {
        span = centers[k + 1] - centers[k];
        return k + (span > 0 ? ease((line - centers[k]) / span) : 0);
      }
    }
    return n - 1;
  }

  // How much of a picture shows when the camera is d steps away: all of it up close, half of it at half a step, none of it from 0.83 steps.
  function showAt(d) { return clamp(1.25 - 1.5 * d, 0, 1); }

  // How far the rail along one step is filled, from 0 to 1. The rail runs from the number of the first step to the number of the last one, so on the first
  // step it is only the lower half of the step and on the last step only the upper half; on any other step it is all of it. top and height: the step on the
  // screen; line: where the reader is looking.
  function fillAt(line, top, height, first, last) {
    var from = first ? top + height / 2 : top, to = last ? top + height / 2 : top + height;
    return to > from ? clamp((line - from) / (to - from), 0, 1) : 0;
  }

  function listen(mq, fn) {
    if (mq.addEventListener) mq.addEventListener("change", fn);
    else if (mq.addListener) mq.addListener(fn);
  }

  function setup(box) {
    var list = box.querySelector(".story");
    var frames = Array.prototype.slice.call(box.querySelectorAll(".frame"));
    if (!list || frames.length < 2) return;

    var stage = null, scenes = [];
    var live = false, near = false, seen = false, ticking = false;
    var nearIo = null, seenIo = null;

    // One scene per step, made from a copy of the step's picture (the mock-ups are plain HTML and CSS: no id, no event, so a copy is safe).
    function build() {
      var world = document.createElement("div");
      stage = document.createElement("div");
      stage.className = "story-stage";
      stage.setAttribute("aria-hidden", "true");
      stage.style.setProperty("--n", String(frames.length));
      world.className = "story-world";
      frames.forEach(function (f, i) {
        var art = f.querySelector(".frame__art"), scene = document.createElement("div"), pic = document.createElement("div");
        scene.className = "story-scene";
        pic.className = "story-scene__art";
        pic.innerHTML = art ? art.innerHTML : "";
        scene.appendChild(pic);
        if (i < frames.length - 1) scene.insertAdjacentHTML("beforeend", LINK);
        world.appendChild(scene);
        scenes.push(scene);
      });
      stage.appendChild(world);
      box.appendChild(stage);
    }

    function paint() {
      ticking = false;
      if (!live) return;
      var r = stage.getBoundingClientRect(), line = r.top + r.height / 2;
      var rects = frames.map(function (f) { return f.getBoundingClientRect(); });
      var cam = camAt(rects.map(function (b) { return b.top + b.height / 2; }), line);
      var step = Math.round(cam);
      stage.style.setProperty("--cam", cam.toFixed(3));
      scenes.forEach(function (s, k) {
        var d = Math.abs(k - cam);
        s.style.setProperty("--v", showAt(d).toFixed(3));
        s.classList.toggle("is-on", seen && d < ON_AT);
      });
      frames.forEach(function (f, k) {
        f.style.setProperty("--p", fillAt(line, rects[k].top, rects[k].height, k === 0, k === frames.length - 1).toFixed(3));
        f.classList.toggle("is-reached", k <= step);
        f.classList.toggle("is-active", k === step);
      });
      box.setAttribute("data-step", String(step + 1));
    }

    function request() {
      if (!ticking) { ticking = true; window.requestAnimationFrame(paint); }
    }
    function onScroll() { if (near) request(); }

    function enable() {
      if (live) return;
      if (!stage) build();
      live = true;
      box.classList.add("is-live");
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", request);
      if (!nearIo) {   // the scroll work is done only while the story is on screen
        nearIo = new IntersectionObserver(function (es) { near = es[es.length - 1].isIntersecting; if (near) request(); }, { rootMargin: "160px 0px" });
        nearIo.observe(box);
      }
      if (!seen && !seenIo) {   // the first picture plays its animation when the stage first comes into view
        seenIo = new IntersectionObserver(function (es) {
          if (es.some(function (e) { return e.isIntersecting; })) { seen = true; seenIo.disconnect(); request(); }
        }, { threshold: 0.3 });
        seenIo.observe(stage);
      }
      request();
    }

    function disable() {
      if (!live) return;
      live = false;
      box.classList.remove("is-live");
      box.removeAttribute("data-step");
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", request);
      frames.forEach(function (f) {
        f.classList.remove("is-reached");
        f.classList.remove("is-active");
        f.style.removeProperty("--p");
      });
    }

    var wide = window.matchMedia(QUERY), calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    function sync() { if (wide.matches && !calm.matches) enable(); else disable(); }
    listen(wide, sync);
    listen(calm, sync);
    sync();
  }

  GD.story = {
    MIN_W: MIN_W, MIN_H: MIN_H, QUERY: QUERY,
    ease: ease, camAt: camAt, showAt: showAt, fillAt: fillAt,
    init: function () {
      var box = document.querySelector("[data-story]");
      if (!box || !window.matchMedia || !("IntersectionObserver" in window) || typeof window.requestAnimationFrame !== "function") return;   // anything older keeps the still pictures
      setup(box);
    }
  };
})();
