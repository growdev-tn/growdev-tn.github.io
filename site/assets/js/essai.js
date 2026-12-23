/* GrowDev — the trial e-invoice page (/essai-facture-electronique/): pick a PDF, check what was read, download the TEIF file.
   Everything stays in the browser: this file never sends or stores anything. The reader of PDF files (pdf.js, kept in assets/vendor/pdfjs/) is only
   downloaded once a visitor picks a file. No sentence is written here: the page holds every word, this file shows, hides or copies them, and puts the
   visitor's own values in the fields. What the words of the invoice mean, the checks and the XML are in assets/js/teif.js. */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};
  var MAX_MB = 15, MAX_PAGES = 10, SHOWN_PAGES = 3;
  var root, T, engine = null, printed = {}, strict = false, job = 0;

  var $ = function (s, c) { return (c || root).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || root).querySelectorAll(s)); };
  var part = function (n) { return $('[data-part="' + n + '"]'); };
  var put = function (n, v) { $('[data-out="' + n + '"]').textContent = v; };
  var when = function (n, on) { $$('[data-when="' + n + '"]').forEach(function (e) { e.hidden = !on; }); };
  // the sentences above the form: only the ones named stay visible
  var say = function () { var on = Array.prototype.slice.call(arguments); $$("[data-msg]").forEach(function (e) { e.hidden = on.indexOf(e.getAttribute("data-msg")) < 0; }); };

  /* ---------- numbers ---------- */
  // what a person types in a field: "1250,5", "1 250.500", "١٢٥٠"
  function typed(s) {
    s = s.replace(/[\s\u00a0\u202f']/g, "").replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; }).replace("\u066b", ",");
    if (!s) return NaN;
    if (s.indexOf(",") > -1 && s.indexOf(".") > -1) return T.num(s);
    s = s.replace(",", ".");
    return /^-?(?:\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  }
  var plain = function (n) { return n == null || isNaN(n) ? "" : String(n); };
  function money(v, cur) {
    var d = T.decimals(cur);
    return new Intl.NumberFormat(document.documentElement.lang === "en" ? "en" : "fr", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v).replace(/\u202f/g, "\u00a0") + "\u00a0" + cur;
  }

  /* ---------- the form: the fields are the invoice, nothing is kept beside them ---------- */
  function setLine(l) {
    var row = document.importNode($('[data-tpl="line"]').content, true).firstElementChild;
    $$("[data-l]", row).forEach(function (f) { var k = f.getAttribute("data-l"); f.value = k === "desc" ? l.desc : plain(l[k]); });
    $('[data-out="lines"]').appendChild(row);
    return row;
  }
  function fill(inv) {
    $$("[data-f]").forEach(function (f) {
      var p = f.getAttribute("data-f").split("."), v = p[1] ? inv[p[0]][p[1]] : inv[p[0]];
      if (p[1] === "id") v = v.replace(/^(\d{7}[A-Z])([A-Z])([A-Z])(\d{3})$/, "$1/$2/$3/$4");   // a matricule is easier to compare the way it is printed
      if (f.type === "checkbox") f.checked = !!v; else f.value = v == null ? "" : String(v);
    });
    put("lines", "");
    inv.lines.forEach(setLine);
    printed = inv.printed || {};
  }
  function collect() {
    var inv = T.blank();
    $$("[data-f]").forEach(function (f) {
      var p = f.getAttribute("data-f").split("."), v = f.type === "checkbox" ? f.checked : f.value;
      if (p[1]) inv[p[0]][p[1]] = v; else inv[p[0]] = v;
    });
    inv.stamp = inv.stamp.trim() ? typed(inv.stamp) : 0;
    if (inv.buyer.type !== "I-04") inv.buyer.country = "TN";
    inv.lines = $$("[data-line]").map(function (row) {
      var g = function (k) { return $('[data-l="' + k + '"]', row).value; };
      return { desc: g("desc"), qty: typed(g("qty")), pu: typed(g("pu")), disc: g("disc").trim() ? typed(g("disc")) : 0, vat: +g("vat") };
    });
    inv.printed = printed;
    return inv;
  }

  /* ---------- what is wrong, beside each field ---------- */
  function spot(field) {   // "seller.name", "lines.2.pu", "lines", "total" -> the place of the sentence
    var p = field.split("."), row = p[0] === "lines" && p[2] ? $$("[data-line]")[+p[1]] : null;
    return row ? $('[data-err="' + p[2] + '"]', row) : $('[data-err="' + field + '"]');
  }
  function mark(list) {
    $$("[data-err]").forEach(function (e) { e.hidden = true; e.textContent = ""; e.classList.remove("is-warn"); });
    $$("[aria-describedby]").forEach(function (e) { e.removeAttribute("aria-describedby"); e.removeAttribute("aria-invalid"); });
    list.forEach(function (x) {
      var at = spot(x.field), word = $('[data-code="' + x.code + '"]'), input = at && at.previousElementSibling && $("input,select", at.previousElementSibling);
      if (!at || !at.hidden) return;
      at.appendChild(word.cloneNode(true));
      at.classList.toggle("is-warn", x.level === "warn");
      at.id = "err-" + x.field.replace(/\./g, "-");
      at.hidden = false;
      if (input) { input.setAttribute("aria-describedby", at.id); if (x.level === "error") input.setAttribute("aria-invalid", "true"); }
    });
  }

  // after every change: the totals, the fields that depend on others, the sentences
  function refresh() {
    var inv = collect(), sum = T.totals(inv), cur = inv.currency, list = T.check(inv), bad = list.filter(function (x) { return x.level === "error"; });
    ["ht", "fodec", "tva", "stamp", "ttc"].forEach(function (k) { put(k, money(sum[k], cur)); });
    $$("[data-sum]").forEach(function (b, i) { b.textContent = money(sum.lines[i], cur); });
    $$('[data-act="del"]').forEach(function (b, i, all) { b.disabled = all.length < 2; });
    var known = printed.ttc != null, off = list.some(function (x) { return x.code === "total"; });
    if (known) put("printed", money(printed.ttc, cur));
    when("printed", known); when("same", known && !off); when("fodec", inv.fodec);
    when("credit", inv.type === "I-12"); when("invoice", inv.type === "I-11"); when("abroad", inv.buyer.type === "I-04");
    mark(strict ? list : list.filter(function (x) { return x.level === "warn" && x.code !== "same"; }));
    when("errors", false);
    put("errors", bad.length);
    return { inv: inv, sum: sum, bad: bad };
  }
  function edited() { refresh(); part("done").hidden = true; root.setAttribute("data-step", "2"); }

  /* ---------- the three steps ---------- */
  function show(step) {
    root.setAttribute("data-step", step);
    part("drop").hidden = step > 1; part("edit").hidden = step < 2; part("done").hidden = step < 3;
    if (step === 1) return;
    $("[data-title]", part(step === 2 ? "edit" : "done")).focus({ preventScroll: true });
    (step === 2 ? root : part("done")).scrollIntoView({ block: "start", behavior: GD.reduceMotion ? "auto" : "smooth" });
  }
  function start(inv, seen) {   // seen: a PDF was read, so what is missing is said at once
    strict = seen;
    part("prev").hidden = !seen;
    part("edit").classList.toggle("is-solo", !seen);
    fill(inv); refresh(); show(2);
  }
  function reset() {
    job++; printed = {}; put("pages", ""); say(); show(1);
    $('[data-act="file"]').value = "";
    $('[data-act="file"]').focus();
  }
  function make() {
    strict = true;
    var r = refresh();
    if (r.bad.length) {
      when("errors", true);
      var at = spot(r.bad[0].field), input = at.previousElementSibling && $("input,select", at.previousElementSibling);
      (input || $('[data-act="add"]')).focus();
      return;
    }
    var inv = r.inv, cur = inv.currency, v = {
      number: inv.number.trim(), date: inv.date.split("-").reverse().join("/"), ttc: money(r.sum.ttc, cur), words: T.amountWords(r.sum.ttc, cur),
      seller: inv.seller.name.trim(), sid: T.idClean(inv.seller.id), buyer: inv.buyer.name.trim(), bid: T.idClean(inv.buyer.id)
    };
    Object.keys(v).forEach(function (k) { put("v." + k, v[k]); });
    put("xml", T.xml(inv, note(), true));
    show(3);
  }
  var note = function () { return $('[data-code="file"]').textContent; };
  function save() {
    var inv = collect(), a = document.createElement("a"), url = URL.createObjectURL(new Blob([T.xml(inv, note())], { type: "application/xml" }));
    a.href = url; a.download = T.fileName(inv);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
  }

  /* ---------- the PDF ---------- */
  var here = function (k) { return new URL(root.getAttribute("data-" + k), document.baseURI).href; };
  function load() {   // downloaded once, at the first PDF; a failure can be tried again
    if (!engine) {
      engine = import(here("pdfjs")).then(function (lib) { lib.GlobalWorkerOptions.workerSrc = here("worker"); return lib; });
      engine.catch(function () { engine = null; });
    }
    return engine;
  }
  function openPdf(source, sample) {
    var me = ++job, lib = null, lost = function () { if (me !== job) throw null; };
    say("reading");
    load().then(function (l) {
      lib = l; lost();
      // no WebAssembly and no font files: the site's security rule allows neither, and pdf.js has a plain script for each
      source.useWasm = false; source.wasmUrl = here("codecs"); source.verbosity = 0;
      return lib.getDocument(source).promise;
    }, function () { lost(); throw { is: "engine" }; }).then(function (doc) {
      lost();
      var n = Math.min(doc.numPages, MAX_PAGES), todo = [];
      for (var i = 1; i <= n; i++) todo.push(doc.getPage(i));
      return Promise.all(todo).then(function (pages) {
        return Promise.all(pages.map(function (p) { return p.getTextContent().then(function (c) { return T.page(p.getViewport({ scale: 1 }), c.items); }); })).then(function (words) {
          lost();
          var inv = T.read(words), scan = inv.chars < 40, says = [scan ? "scan" : sample ? "sample" : "read"];
          if (doc.numPages > MAX_PAGES) says.push("long");
          if (inv.printed.ras != null) says.push("ras");
          start(inv, true);
          say.apply(null, says);
          return draw(pages.slice(0, SHOWN_PAGES), lost);
        });
      });
    }).catch(function (e) {
      if (!e || me !== job) return;   // another file was picked meanwhile
      if (part("drop").hidden) return;   // the fields are filled in: a page that cannot be drawn is no reason to stop
      say(e.is || (e.name === "PasswordException" ? "password" : "broken"));
    });
  }
  function draw(pages, lost) {   // one page after the other, at the width of the column
    var box = $('[data-out="pages"]'), prev = part("prev"), dpr = Math.min(window.devicePixelRatio || 1, 2);
    box.textContent = "";
    prev.open = true;
    var width = Math.max(280, box.clientWidth || 280);
    if (window.matchMedia("(max-width:1023px)").matches) prev.open = false;   // on a phone the fields come first, the PDF one tap away
    return pages.reduce(function (before, p) {
      return before.then(function () {
        lost();
        var vp = p.getViewport({ scale: width * dpr / p.getViewport({ scale: 1 }).width }), c = document.createElement("canvas");
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        c.setAttribute("role", "img"); c.setAttribute("aria-label", box.getAttribute("data-alt"));
        box.appendChild(c);
        return p.render({ canvas: c, viewport: vp }).promise;
      });
    }, Promise.resolve());
  }
  function pick(file) {
    if (!file) return;
    if (file.size > MAX_MB * 1048576) { say("big"); return; }
    var me = ++job;
    say("reading");
    file.arrayBuffer().then(function (buf) {
      if (me !== job) return;
      var head = new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)), s = "";
      for (var i = 0; i < head.length; i++) s += String.fromCharCode(head[i]);
      if (s.indexOf("%PDF-") < 0) say("notpdf"); else openPdf({ data: new Uint8Array(buf) }, false);
    }, function () { if (me === job) say("broken"); });
  }

  function init() {
    root = document.querySelector(".ess");
    T = GD.teif;
    if (!root || !T) return;
    var acts = {
      sample: function () { openPdf({ url: here("sample") }, true); },
      blank: function () { job++; say(); start(T.blank(), false); },
      reset: reset, make: make, save: save,
      add: function () { $("input", setLine({ desc: "", qty: 1, pu: null, disc: 0, vat: 19 })).focus(); edited(); },
      del: function (b) { var row = b.closest("[data-line]"), next = row.nextElementSibling || row.previousElementSibling; row.remove(); edited(); $("input", next).focus(); }
    };
    root.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]"), f = b && acts[b.getAttribute("data-act")];
      if (f) f(b);
    });
    root.addEventListener("input", function (e) { if (part("edit").contains(e.target)) edited(); });
    $('[data-act="file"]').addEventListener("change", function () { pick(this.files[0]); this.value = ""; });
    // a file dropped anywhere on the page goes to the tool: without this the browser would leave the page to open it
    var files = function (e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") > -1; }, over = function (on) { part("drop").classList.toggle("is-over", on); };
    document.addEventListener("dragover", function (e) { if (files(e)) { e.preventDefault(); over(true); } });
    document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) over(false); });
    document.addEventListener("drop", function (e) { if (files(e)) { e.preventDefault(); over(false); pick(e.dataTransfer.files[0]); } });
  }
  GD.essai = { init: init, typed: typed };
})();
