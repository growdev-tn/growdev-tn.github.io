/* GrowDev — product animation: a muted, looping video that starts only while it is on screen and only if the visitor allows motion.
   Always shows a Pause / Play button (WCAG 2.2.2). Without JavaScript, with "reduce motion" or with the data saver on, the poster image stays still. */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};

  function setup(box, calm) {
    var video = box.querySelector("video"), btn = box.querySelector(".pmedia__btn");
    if (!video || !btn || typeof video.play !== "function") return;
    var onScreen = !("IntersectionObserver" in window), held = calm, playing = false;

    function paint() {
      box.setAttribute("data-state", playing ? "playing" : "paused");
      btn.setAttribute("aria-label", btn.getAttribute(playing ? "data-pause" : "data-play"));
    }
    function start() {
      var r = video.play();
      playing = true; paint();
      if (r && typeof r.catch === "function") r.catch(function () { playing = false; paint(); });
    }
    function stop() { video.pause(); playing = false; paint(); }
    function sync() {
      var want = onScreen && !held && !document.hidden;
      if (want && !playing) start(); else if (!want && playing) stop();
    }

    btn.addEventListener("click", function () { held = playing; playing ? stop() : sync(); });
    document.addEventListener("visibilitychange", sync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; sync(); }, { rootMargin: "120px 0px" }).observe(box);
    }
    box.classList.add("is-ready");
    paint();
    sync();
    return function setCalm(on) { if (on) { held = true; stop(); } };
  }

  GD.media = {
    init: function () {
      var boxes = Array.prototype.slice.call(document.querySelectorAll("[data-pmedia]"));
      if (!boxes.length) return;
      var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      var saver = !!(navigator.connection && navigator.connection.saveData);
      var calm = !!GD.reduceMotion || saver || !!(mq && mq.matches);
      var hooks = boxes.map(function (b) { return setup(b, calm); }).filter(Boolean);
      if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (mq.matches) hooks.forEach(function (h) { h(true); }); });
    }
  };
})();
