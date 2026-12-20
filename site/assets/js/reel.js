/* GrowDev — the animated overview ("reel", #ecosysteme on the Odoo and Websites pages).
   The panel is a short film of the applications of a tool lighting up around a central disc. The page already holds everything it says as plain HTML
   (the four captions as a list under the panel, the module names in the end card); this script only MOVES that text into the animation and writes no words
   of its own, so the three languages come along. The whole film is one pure function of time, timeline(t): any frame can be reproduced exactly, and pausing,
   replaying or reduced motion only change t. Depth is real perspective maths done here (not CSS 3D), so the SVG lines always meet the modules, and blur follows depth.
   It follows the SCROLL (owner's request, 18 Dec 2026): the panel is wrapped in a taller box (.reel-track) and stays pinned while the visitor scrolls
   through it, and the scroll position is the time, so scrolling back rewinds it. No controls and no progress bar then (owner, 19 Dec: the film is part of the page, on its background, not a video in a box). The pinned
   panel is never taller than the window (reel.css); only on a window under about 500 px high does the film play by itself as before. It stops drawing when it is off screen, and is a still frame for visitors who ask
   for less motion (Play starts it).
   Nothing is stored, nothing is requested. The numbers of modules and highlights, and where each module sits, come from the markup (src/site.json "reels"). */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};

  /* ---------- the timeline (pure) ---------- */
  var N0 = 3.0, NDT = 0.34, NDUR = 0.95;   // modules appear one after another from 3 s, 0.34 s apart, each taking 0.95 s
  var HDUR = 1.3, FDUR = 1.6;              // each highlight lasts 1.3 s; the finale 1.6 s
  var SCROLL_SCREENS = 5;                  // scroll mode: the whole film takes five window heights of scrolling (owner, 20 Dec 2026: slower, to see it well; it was 2.2)

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function sstep(a, b, x) { var k = seg(x, a, b); return k * k * (3 - 2 * k); }
  function outExpo(k) { return k >= 1 ? 1 : 1 - Math.pow(2, -10 * k); }
  function outCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function outBack(k) { var c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }
  function ioCubic(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }

  // n modules, hl = the indexes of the modules that are highlighted, in order. The highlights start once the last module has landed, the finale once the last
  // highlight is over, and the film ends 0.9 s after the finale: with 9 modules and 4 highlights that is 6.9 s, 12.1 s and 14.6 s.
  function plan(n, hl) {
    var h0 = N0 + (n - 1) * NDT + NDUR + 0.23, f0 = h0 + hl.length * HDUR;
    return { n: n, hl: hl, h0: h0, f0: f0, total: f0 + FDUR + 0.9 };
  }

  function timeline(t, P, out) {
    out = out || { nodes: [], logo: {} };
    var k, i, a, nd;
    out.bg = outCubic(seg(t, 0, 1.6));
    k = outExpo(seg(t, 0.9, 2.7));
    out.logo.scale = lerp(2.7, 1, k);            // the cinematic zoom: from very close, settling to size
    out.logo.blur = (1 - k) * 22;
    out.logo.alpha = sstep(0.9, 1.5, t);
    out.logo.yaw = (1 - k) * -34;
    out.shock = seg(t, 2.35, 3.7);               // the ring that leaves the central disc as it lands
    out.sweep = seg(t, 2.45, 3.4);               // the light that crosses the disc
    out.glow = out.bg * (0.45 + 0.55 * outCubic(seg(t, 2.2, 3.6)));
    for (i = 0; i < P.n; i++) {
      a = N0 + i * NDT;
      nd = out.nodes[i] || (out.nodes[i] = {});
      nd.appear = outBack(seg(t, a, a + NDUR));
      nd.alpha = sstep(a, a + 0.35, t);
      nd.link = ioCubic(seg(t, a + 0.22, a + 0.95));
      nd.ping = seg(t, a + 0.5, a + 1.2);
      nd.hl = 0;
    }
    var ht = t - P.h0, hi = -1, loc = 0, env = 0;
    if (ht >= 0 && ht < P.hl.length * HDUR) {
      hi = Math.floor(ht / HDUR);
      loc = (ht - hi * HDUR) / HDUR;
      env = sstep(0, 0.2, loc) * (1 - sstep(0.8, 1, loc));
      out.nodes[P.hl[hi]].hl = env;
    }
    out.hlIndex = hi; out.hlEnv = env; out.hlNode = hi >= 0 ? P.hl[hi] : -1;
    out.fin = ioCubic(seg(t, P.f0, P.f0 + FDUR));    // the cluster moves aside and the end card arrives
    out.zoom = lerp(1.08, 1, outCubic(seg(t, 0, P.total)));   // one slow pull-back over the whole piece
    return out;
  }

  // Perspective: a point (x, y, z) turned by rx and ry (radians), seen from a distance F. z is in pixels, + toward the viewer.
  function project(x, y, z, rx, ry, F) {
    var c1 = Math.cos(ry), s1 = Math.sin(ry), c2 = Math.cos(rx), s2 = Math.sin(rx);
    var x1 = x * c1 + z * s1, z1 = -x * s1 + z * c1;
    var y1 = y * c2 - z1 * s2, z2 = y * s2 + z1 * c2;
    var sc = F / (F - z2);
    return { x: x1 * sc, y: y1 * sc, s: sc, z: z2 };
  }

  function listen(mq, fn) {
    if (mq.addEventListener) mq.addEventListener("change", fn);
    else if (mq.addListener) mq.addListener(fn);
  }
  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  /* ---------- one panel ---------- */
  function setup(root) {
    var $ = function (s) { return root.querySelector(s); };
    var hub = $(".reel__hub"), hubGlow = $(".reel__hub-glow");
    var linksSvg = $(".reel__links"), NS = linksSvg.namespaceURI;
    var nodeEls = Array.prototype.slice.call(root.querySelectorAll(".reel__node"));
    var tip = $(".reel__tip"), tipText = tip.querySelector("span");
    var cap = $(".reel__cap"), capKicker = $(".reel__cap-k"), capLine = $(".reel__cap-line");
    var end = $(".reel__end"), playBtn = $("[data-reel-play]"), replayBtn = $("[data-reel-replay]"), barFill = $(".reel__bar i");
    var dust = $(".reel__dust"), dctx = dust.getContext ? dust.getContext("2d") : null;
    var n = nodeEls.length, N = n;
    if (!n || !dctx || !hub || !end || !playBtn || !replayBtn) return null;

    // where each module sits (angle in degrees, 0 = right and clockwise; radius factor; depth in px; size factor) and its colour family, from the markup
    var GEO = nodeEls.map(function (el) {
      return { a: Number(el.getAttribute("data-a")), r: Number(el.getAttribute("data-r")), z: Number(el.getAttribute("data-z")), s: Number(el.getAttribute("data-s")) };
    });
    var tones = nodeEls.map(function (el) { return /reel__tone-(\w+)/.exec(el.className)[1]; });
    var ids = nodeEls.map(function (el) { return el.getAttribute("data-m"); });

    // the captions: the list under the panel says them in words; the animation shows the same text while its module is lit
    var CAPS = [], HL = [];
    Array.prototype.forEach.call(root.parentNode.querySelectorAll(".reel__facts li[data-for]"), function (li) {
      var i = ids.indexOf(li.getAttribute("data-for"));
      if (i < 0) return;
      HL.push(i);
      CAPS.push({ k: li.querySelector("b").textContent, t: li.querySelector("span").textContent, tip: li.getAttribute("data-tip") });
    });
    if (!HL.length) return null;
    var P = plan(N, HL), TOTAL = P.total;

    // the lines: per module a faint base line, a lit line that draws itself, two travelling pulses and an arrival ring; plus two rings for the central disc
    function mk(tag, cls, attrs) {
      var e = document.createElementNS(NS, tag);
      if (cls) e.setAttribute("class", cls);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      linksSvg.appendChild(e);
      return e;
    }
    var shocks = [mk("circle", "reel__shock", {}), mk("circle", "reel__shock", {})];
    var links = nodeEls.map(function (el, i) {
      var tn = "reel__tone-" + tones[i];
      return {
        base: mk("path", "reel__link reel__link--base", {}),
        lit: mk("path", "reel__link reel__link--lit " + tn, { pathLength: "1", "stroke-dasharray": "1 1" }),
        pulses: [mk("circle", "reel__pulse " + tn, { r: 3 }), mk("circle", "reel__pulse " + tn, { r: 3 })],
        ping: mk("circle", "reel__shock reel__ping " + tn, {})
      };
    });

    /* ---------- state ---------- */
    var calm = false, visible = false, started = false, track = null, scrolled = false, head = document.querySelector(".site-header");
    var time = 0, playing = true, last = 0, raf = 0, awake = 0;
    var W = 0, H = 0, portrait = false, rtl = false, hd = 0, nd = 0, Rx = 0, Ry = 0, F = 1000;
    var mainC = { x: 0, y: 0, s: 1 }, finC = { x: 0, y: 0, s: 1 };
    var ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    var uh = nodeEls.map(function () { return 0; }), userHl = -1;
    var ST = null, capIdx = -2, tipW = 120;

    /* ---------- layout: sizes, the radii, and where the cluster rests (during the film and at the finale) ---------- */
    function nodePos(i) {
      var g = GEO[i], ang = g.a * Math.PI / 180;
      return { x: Math.cos(ang) * Rx * g.r, y: Math.sin(ang) * Ry * g.r, z: g.z };
    }
    function bbox() {   // extent of the finished cluster (central disc and modules) around its own centre, at scale 1
      var b = { x0: -hd / 2, x1: hd / 2, y0: -hd / 2, y1: hd / 2 }, i, p, r;
      for (i = 0; i < N; i++) {
        p = nodePos(i); p = project(p.x, p.y, p.z, 0, 0, F);
        r = nd * GEO[i].s * p.s / 2 * 1.12 + 14;   // the module, its size bump when lit and room for the float
        b.x0 = Math.min(b.x0, p.x - r); b.x1 = Math.max(b.x1, p.x + r);
        b.y0 = Math.min(b.y0, p.y - r); b.y1 = Math.max(b.y1, p.y + r + 22);   // + the label under it
      }
      return b;
    }
    function place(b, x0, x1, y0, y1, maxS) {   // the largest scale (up to maxS) that fits the box in the region, and the centre that centres it
      var s = Math.min(maxS, (x1 - x0) / (b.x1 - b.x0), (y1 - y0) / (b.y1 - b.y0));
      return { s: s, x: (x0 + x1) / 2 - (b.x0 + b.x1) / 2 * s, y: (y0 + y1) / 2 - (b.y0 + b.y1) / 2 * s };
    }
    function layout() {
      W = root.clientWidth; H = root.clientHeight;
      if (!W || !H) return;
      rtl = window.getComputedStyle(root).direction === "rtl";
      portrait = W < 821 || H > W * 1.1;
      root.classList.toggle("is-portrait", portrait);   // reel.css lays the end card out from this, so the script and the stylesheet always agree
      F = Math.max(W, H) * 1.1;
      if (portrait) {
        hd = Math.min(W * 0.34, H * 0.2); nd = Math.min(W * 0.17, H * 0.1);
        Rx = W * 0.4; Ry = Math.min(H * 0.22, Rx * 1.5);
      } else {
        hd = Math.min(W * 0.2, H * 0.42); nd = Math.min(W * 0.082, H * 0.15);
        Rx = Math.min(W * 0.35, H * 0.7); Ry = H * 0.33;
      }
      root.style.setProperty("--hd", hd.toFixed(1) + "px");
      root.style.setProperty("--nd", nd.toFixed(1) + "px");
      var b = bbox();
      if (portrait) {   // the cluster rides high, the end card sits under it
        mainC = place(b, 12, W - 12, 12, H - 124, 1);
        finC = place(b, 12, W - 12, 10, Math.max(H * 0.3, end.offsetTop - 10), 1);
      } else {          // the cluster glides to the side the end card leaves free
        mainC = place(b, 20, W - 20, 14, H - 76, 1);
        finC = rtl ? place(b, 20, Math.min(W * 0.55, end.offsetLeft - 20), 14, H - 76, 1) : place(b, Math.max(W * 0.45, end.offsetLeft + end.offsetWidth + 20), W - 20, 14, H - 76, 1);
      }
      finC.s = Math.min(finC.s, mainC.s);
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      dust.width = Math.round(W * dpr); dust.height = Math.round(H * dpr);
      dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      linksSvg.setAttribute("viewBox", "0 0 " + W + " " + H);
      initDust();
    }

    /* ---------- dust and bokeh (canvas): soft discs at different depths, so the far ones are big and blurred ---------- */
    var sprites = [], parts = [];
    function sprite(rgb) {
      var c = document.createElement("canvas"), x;
      c.width = c.height = 64; x = c.getContext("2d");
      var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(" + rgb + ",1)"); g.addColorStop(0.35, "rgba(" + rgb + ",.55)"); g.addColorStop(1, "rgba(" + rgb + ",0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return c;
    }
    function initDust() {
      if (!sprites.length) sprites = ["111,230,242", "52,224,170", "255,255,255", "242,199,104"].map(sprite);
      var cnt = portrait ? 30 : 56, r = rnd(20261209), i;
      parts = [];
      for (i = 0; i < cnt; i++) {
        var z = r();   // 0 far, 1 near
        parts.push({ x: r(), y: r(), z: z, s: sprites[Math.floor(r() * 4)], v: 0.004 + r() * 0.012, ph: r() * 6.28, sz: 3 + Math.pow(z, 1.6) * (portrait ? 24 : 40), a: 0.12 + (1 - z) * 0.4 });
      }
    }
    function drawDust(dt, bg) {
      dctx.clearRect(0, 0, W, H);
      // on the dark theme the dust adds light; on the light page it is a faint coloured haze (adding light to a light page shows nothing)
      var light = document.documentElement.getAttribute("data-theme") === "light";
      dctx.globalCompositeOperation = light ? "source-over" : "lighter";
      if (light) bg *= 0.55;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!calm) { p.y -= p.v * dt * (0.4 + p.z); if (p.y < -0.05) p.y = 1.05; }
        var x = p.x * W + Math.sin(time * 0.3 + p.ph) * 10 * p.z + ptr.x * -26 * p.z;
        var y = p.y * H + ptr.y * -16 * p.z;
        dctx.globalAlpha = p.a * bg * (0.6 + 0.4 * Math.sin(time * 0.8 + p.ph));
        dctx.drawImage(p.s, x - p.sz / 2, y - p.sz / 2, p.sz, p.sz);
      }
      dctx.globalAlpha = 1;
    }

    /* ---------- the frame ---------- */
    function q(v, step) { return Math.round(v / step) * step; }
    // Skip a write when the value has not changed since the last frame: most of the 250 or so writes per frame are repeats (idle pings, held lines, still modules)
    function sa(el, k, v) { var c = el.__c || (el.__c = {}); if (c[k] !== v) { c[k] = v; el.setAttribute(k, v); } }
    function sv(el, k, v) { var c = el.__c || (el.__c = {}); if (c[k] !== v) { c[k] = v; el.style.setProperty(k, v); } }
    function ss(el, k, v) { var c = el.__c || (el.__c = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }

    function frame(dt) {
      if (!W) return;
      var t = Math.min(time, TOTAL), st = ST = timeline(t, P, ST), i, amb = calm ? 0 : 1;
      var ex = 1 - Math.exp(-dt * 4);
      ptr.x += (ptr.tx - ptr.x) * ex; ptr.y += (ptr.ty - ptr.y) * ex;
      var ry = calm ? 0 : (ptr.x * 7 + Math.sin(time * 0.23) * 2.2) * Math.PI / 180;
      var rx = calm ? 0 : (-ptr.y * 5 + Math.cos(time * 0.19) * 1.6) * Math.PI / 180;

      root.style.setProperty("--bg-a", st.bg.toFixed(3));
      root.classList.toggle("is-end", st.fin > 0.25);
      root.classList.toggle("is-paused", !playing);

      // the cluster: centre and scale glide from the middle of the panel to the free side (or the upper part on a phone)
      var cs = lerp(mainC.s, finC.s, st.fin) * st.zoom;
      var cx = lerp(mainC.x, finC.x, st.fin), cy = lerp(mainC.y, finC.y, st.fin);
      var hubS = st.logo.scale * cs;

      // a highlight asked for by the visitor (legend or hover) eases in after the film; the film's own highlight is already smooth
      var anyUser = 0;
      for (i = 0; i < N; i++) { uh[i] += ((i === userHl ? 1 : 0) - uh[i]) * (1 - Math.exp(-dt * 9)); if (uh[i] > anyUser) anyUser = uh[i]; }
      var dim = Math.max(st.hlEnv, anyUser * 0.85);

      // the central disc
      var hubRot = st.logo.yaw + ry * 57.3 * 0.7, hubTilt = rx * 57.3 * 0.7;
      hub.style.opacity = st.logo.alpha.toFixed(3);
      hub.style.transform = "translate3d(" + (cx - hd / 2).toFixed(1) + "px," + (cy - hd / 2).toFixed(1) + "px,0) perspective(1100px) rotateX(" + hubTilt.toFixed(2) + "deg) rotateY(" + hubRot.toFixed(2) + "deg) scale(" + hubS.toFixed(4) + ")";
      hub.style.filter = st.logo.blur > 0.3 ? "blur(" + q(st.logo.blur, 0.4).toFixed(1) + "px)" : "none";
      hub.style.setProperty("--glow", (st.glow * (0.8 + 0.2 * Math.sin(time * 1.4 * amb))).toFixed(3));
      hub.style.setProperty("--sw", lerp(-200, 420, st.sweep).toFixed(1) + "%");
      hub.style.setProperty("--swo", (st.sweep > 0 && st.sweep < 1 ? 1 : 0));

      // rings leaving the central disc
      var hr = hd / 2 * hubS;
      for (i = 0; i < 2; i++) {
        var sk = clamp(st.shock * 1.25 - i * 0.22, 0, 1), sh = shocks[i];
        sa(sh, "cx", cx.toFixed(1)); sa(sh, "cy", cy.toFixed(1));
        sa(sh, "r", lerp(hr * 0.96, hr * (2.7 + i * 0.7), outCubic(sk)).toFixed(1));
        sa(sh, "stroke-opacity", (sk > 0 && sk < 1 ? (1 - sk) * 0.5 : 0).toFixed(3));
        sa(sh, "stroke-width", lerp(2.4, 0.6, sk).toFixed(2));
      }

      // modules, lines, pulses
      var hlNode = st.hlNode, tipX = 0, tipY = 0, tipOn = false;
      for (i = 0; i < N; i++) {
        var g = GEO[i], nn = st.nodes[i], el = nodeEls[i], lk = links[i];
        var hl = Math.max(nn.hl, uh[i]);
        var p0 = clamp(nn.appear, 0, 1.12), ang = g.a * Math.PI / 180;
        var rr = lerp(0.5, 1, clamp(p0, 0, 1));
        var ax = amb * nn.alpha, x = Math.cos(ang) * Rx * g.r * rr + Math.cos(time * 0.7 + i * 2.1) * 7 * ax, y = Math.sin(ang) * Ry * g.r * rr + Math.sin(time * 0.9 + i * 1.7) * 9 * ax;
        var z = lerp(-640, g.z, p0) + Math.sin(time * 0.6 + i * 1.3) * 26 * ax + hl * 140;
        var pr = project(x, y, z, rx, ry, F);
        var sx = cx + pr.x * cs, sy = cy + pr.y * cs;
        var sc = g.s * pr.s * cs * (0.3 + 0.7 * p0) * (1 + 0.2 * hl);   // scale relative to the CSS size --nd
        // depth of field: sharp near the focal plane (a little in front), soft toward the back and the very front; the intro starts blurred;
        // the finale sharpens everything so the labels can be read
        var blur = clamp((Math.abs(pr.z - 40) - 60) * 0.012, 0, 3) * (1 - 0.8 * st.fin) + (1 - clamp(p0, 0, 1)) * 12 + dim * (i === hlNode || uh[i] > 0.5 ? 0 : 1.1);
        var alpha = nn.alpha * (1 - 0.58 * dim * (1 - hl));
        ss(el, "opacity", alpha.toFixed(3));
        ss(el, "transform", "translate3d(" + (sx - nd / 2).toFixed(1) + "px," + (sy - nd / 2).toFixed(1) + "px,0) scale(" + sc.toFixed(4) + ")");
        ss(el, "filter", blur > 0.25 ? "blur(" + q(blur, 0.25).toFixed(2) + "px)" : "none");
        ss(el, "zIndex", pr.z < 0 ? 2 : 4);
        sv(el, "--is", (1 / Math.max(sc, 0.2)).toFixed(3));   // keeps the label at its own size while the module scales
        sv(el, "--hl", q(hl, 0.02).toFixed(2));
        sv(el, "--lb", q(Math.max(hl, st.fin * 0.8 * nn.alpha), 0.02).toFixed(2));

        // the line: from the centre of the disc to the module, bent a little so the cluster reads as a living network
        var dx = sx - cx, dy = sy - cy, len = Math.sqrt(dx * dx + dy * dy) || 1, bend = (i % 2 ? 1 : -1) * len * 0.13;
        var mx = (cx + sx) / 2 - dy / len * bend, my = (cy + sy) / 2 + dx / len * bend;
        var d = "M" + cx.toFixed(1) + " " + cy.toFixed(1) + "Q" + mx.toFixed(1) + " " + my.toFixed(1) + " " + sx.toFixed(1) + " " + sy.toFixed(1);
        sa(lk.base, "d", d); sa(lk.lit, "d", d);
        ss(lk.base, "opacity", nn.link.toFixed(3));
        sa(lk.lit, "stroke-dashoffset", (1 - nn.link).toFixed(4));
        ss(lk.lit, "opacity", (nn.link > 0 ? 0.3 + 0.7 * hl + 0.15 * st.fin : 0).toFixed(3));
        var spd = 0.17 + hl * 0.75, pa;
        for (var j = 0; j < 2; j++) {
          var u = (time * spd + i * 0.173 + j * 0.5) % 1, om = 1 - u, pe = lk.pulses[j];
          sa(pe, "cx", (om * om * cx + 2 * om * u * mx + u * u * sx).toFixed(1));
          sa(pe, "cy", (om * om * cy + 2 * om * u * my + u * u * sy).toFixed(1));
          pa = (nn.link > 0.99 ? sstep(0, 0.12, u) * (1 - sstep(0.86, 1, u)) : 0) * (0.5 + 0.5 * hl);
          ss(pe, "opacity", (calm ? 0 : pa).toFixed(3));
          sa(pe, "r", (2.6 + hl * 1.6).toFixed(2));
        }
        sa(lk.ping, "cx", sx.toFixed(1)); sa(lk.ping, "cy", sy.toFixed(1));
        sa(lk.ping, "r", (nd * sc / 2 * (1 + nn.ping * 0.9)).toFixed(1));
        sa(lk.ping, "stroke-opacity", (nn.ping > 0 && nn.ping < 1 ? (1 - nn.ping) * 0.6 : 0).toFixed(3));
        sa(lk.ping, "stroke-width", lerp(2, 0.5, nn.ping).toFixed(2));

        if (i === hlNode && st.hlEnv > 0.02) {
          var ox = dx / len, oy = dy / len, nr = nd * sc / 2;
          if (Math.abs(ox) < 0.55) {   // a module straight above or below the disc: the chip goes beside it, so it never runs into the edge
            var side = sx < W * 0.6 ? 1 : -1;
            tipX = sx + side * (nr + tipW / 2 + 16); tipY = sy - nr * 0.1;
          } else {
            tipX = sx + ox * (nr + tipW / 2 + 18); tipY = sy + oy * (nr + 26);
          }
          tipOn = true;
        }
      }

      // the caption of the lit module, and the chip that follows it (the text is copied from the list under the panel)
      if (st.hlIndex !== capIdx) {
        capIdx = st.hlIndex;
        if (capIdx >= 0) {
          var c = CAPS[capIdx], tn = "reel__tone-" + tones[HL[capIdx]];
          capKicker.textContent = c.k;
          capLine.textContent = c.t;
          tipText.textContent = c.tip;
          cap.className = "reel__cap " + tn; tip.className = "reel__tip " + tn;
          tipW = tip.offsetWidth || tipW;
        }
      }
      cap.style.opacity = st.hlEnv.toFixed(3);
      cap.style.transform = "translate3d(0," + ((1 - st.hlEnv) * 16).toFixed(1) + "px,0)";
      tip.style.opacity = (tipOn ? st.hlEnv : 0).toFixed(3);
      if (tipOn) {
        tipX = clamp(tipX, tipW / 2 + 12, W - tipW / 2 - 12); tipY = clamp(tipY, 24, H - 100);
        tip.style.transform = "translate3d(" + (tipX - tipW / 2).toFixed(1) + "px," + (tipY - 18).toFixed(1) + "px,0) scale(" + (0.9 + 0.1 * st.hlEnv).toFixed(3) + ")";
      }

      drawDust(playing ? dt : 0, st.bg);
      sv(barFill, "--p", q(t / TOTAL, 0.002).toFixed(3));
    }

    /* ---------- driver ---------- */
    function loop(now) {
      raf = 0;
      if (!visible) return;                                   // off screen: no drawing at all
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      var hold = !started && !calm;                           // the film waits at its first frame until the panel has been on screen
      if (scrolled) time += (target() - time) * Math.min(1, dt * 4);   // eased towards the scroll position, so a jump of the wheel stays smooth
      else if (playing && !hold) time += dt;
      frame(dt);
      if (hold) return;
      if (calm && playing && time > TOTAL + 0.2) { playing = false; time = TOTAL; frame(0); setLabel(); return; }   // reduced motion: play once, then stand still
      if (!playing && now > awake) return;                    // paused: a still image, drawn only while a hover is easing in
      raf = window.requestAnimationFrame(loop);
    }
    function kick(ms) {
      awake = window.performance.now() + (ms || 0);
      if (visible && !raf) { last = window.performance.now(); raf = window.requestAnimationFrame(loop); }
    }
    function setLabel() {
      playBtn.setAttribute("aria-label", playBtn.getAttribute(playing ? "data-pause" : "data-play"));
      root.classList.toggle("is-paused", !playing);
    }
    function play(v) { playing = v; setLabel(); kick(v ? 0 : 700); }
    function replay() { time = 0; capIdx = -2; userHl = -1; started = true; play(true); }
    function seek(t) { time = clamp(t, 0, TOTAL + 3); playing = false; capIdx = -2; setLabel(); frame(0); }

    playBtn.addEventListener("click", function () {
      if (!playing && time >= TOTAL && calm) replay(); else play(!playing);
    });
    replayBtn.addEventListener("click", replay);

    root.addEventListener("pointermove", function (e) {
      if (calm || e.pointerType === "touch") return;
      var r = root.getBoundingClientRect();
      ptr.tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ptr.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!playing) kick(700);
    });
    root.addEventListener("pointerleave", function () { ptr.tx = 0; ptr.ty = 0; });

    // after the finale the module names and the modules themselves light a module up. The names are in the page as a plain list; each becomes a button here
    // (the words are moved into it, not written)
    function setUser(i) { userHl = i; kick(900); }
    Array.prototype.forEach.call(root.querySelectorAll(".reel__legend li"), function (li) {
      var i = ids.indexOf(li.getAttribute("data-hl")), b = document.createElement("button");
      if (i < 0) return;
      b.type = "button";
      while (li.firstChild) b.appendChild(li.firstChild);
      li.appendChild(b);
      b.addEventListener("pointerenter", function () { setUser(i); });
      b.addEventListener("pointerleave", function () { setUser(-1); });
      b.addEventListener("focus", function () { setUser(i); });
      b.addEventListener("blur", function () { setUser(-1); });
      b.addEventListener("click", function () { setUser(i); });
    });
    nodeEls.forEach(function (el, i) {
      el.addEventListener("pointerenter", function () { setUser(i); });
      el.addEventListener("pointerleave", function () { setUser(-1); });
    });

    // scroll mode: where the time comes from the scroll
    function target() {
      var r = track.getBoundingClientRect(), span = r.height - root.offsetHeight;
      return span > 0 ? clamp((parseFloat(root.style.top) - r.top) / span, 0, 1) * TOTAL : TOTAL;
    }
    function syncScroll() {
      var vh = window.innerHeight, hh = head ? head.offsetHeight : 0, want = !calm && vh - hh >= 420, ph;   // reel.css caps the pinned panel to the window, so it always fits
      if (want && !track) { track = document.createElement("div"); track.className = "reel-track"; root.parentNode.insertBefore(track, root); track.appendChild(root); }
      scrolled = want; root.classList.toggle("is-scroll", want);
      ph = root.offsetHeight;
      layout(); frame(0);   // the size changes when the panel is capped to the window: measure again now, without waiting for the ResizeObserver
      if (track) track.style.height = want ? ph + vh * SCROLL_SCREENS + "px" : "";
      root.style.top = want ? Math.max(hh + 12, (vh + hh - ph) / 2) + "px" : "";
      if (want) { started = true; playing = true; }
      kick();
    }
    window.addEventListener("resize", syncScroll);
    window.addEventListener("scroll", function () { if (scrolled) kick(); }, { passive: true });

    var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    function syncCalm() {
      calm = !!mq.matches;
      layout();
      if (calm) { time = TOTAL; playing = false; capIdx = -2; setLabel(); frame(0); }   // the finished frame, standing still
      else { time = 0; playing = true; capIdx = -2; setLabel(); frame(0); if (started) kick(); }
      syncScroll();
    }
    listen(mq, syncCalm);

    var ro = window.ResizeObserver ? new window.ResizeObserver(function () { layout(); frame(0); }) : null;
    if (ro) ro.observe(root); else window.addEventListener("resize", function () { layout(); frame(0); });

    // the film starts the first time a quarter of the panel is on screen, and stops drawing whenever it is off screen
    var io = new window.IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      visible = e.isIntersecting;
      if (visible && !started && e.intersectionRatio >= 0.25) { started = true; if (!calm) { time = 0; playing = true; } }
      if (visible) kick();
    }, { threshold: [0, 0.25] });

    root.classList.add("is-live");
    function start() { syncCalm(); io.observe(root); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(start, start); else start();

    return {
      root: root, plan: P, seek: seek, play: play, replay: replay,
      state: function () { return { time: time, playing: playing, calm: calm, W: W, H: H, portrait: portrait, rtl: rtl, main: mainC, fin: finC, hd: hd, nd: nd, total: TOTAL, visible: visible, started: started }; }
    };
  }

  GD.reel = {
    N0: N0, NDT: NDT, NDUR: NDUR, HDUR: HDUR, FDUR: FDUR,
    plan: plan, timeline: timeline, project: project,
    items: [],
    init: function () {
      var boxes = document.querySelectorAll("[data-reel]");
      if (!boxes.length || !window.matchMedia || !("IntersectionObserver" in window) || typeof window.requestAnimationFrame !== "function") return;   // anything older keeps the end card, which says it all
      Array.prototype.forEach.call(boxes, function (box) {
        var r = setup(box);
        if (r) GD.reel.items.push(r);
      });
    }
  };
})();
