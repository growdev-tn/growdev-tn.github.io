/* GrowDev — the trial e-invoice, the part without a screen: reads the words of an invoice (their text and place on the page), checks the invoice and
   writes the TEIF 1.8.8 file. Pure functions: no page, no network, nothing kept. assets/js/essai.js shows the result; tools/check.mjs runs this file in Node.
   The XML follows the Odoo module tech_teif_facture 17.0.3.0.0 (same codes, same order), itself checked against the schema TTN publishes. */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};
  var VERSION = "1.8.8", MAX_LINES = 200;
  var KEY = "ABCDEFGHJKLMNPQRSTVWXYZ";   // the 23 control letters of a matricule fiscal (no I, O, U)
  var RATES = [19, 13, 7, 0];

  /* ---------- text ---------- */
  function clean(s) {
    return String(s == null ? "" : s).replace(/\u060c/g, ",").replace(/[\u00a0\u2000-\u200a\u202f\u205f\t\r\n]+/g, " ").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
      .replace(/[\u2018\u2019\u02bc]/g, "'").replace(/ {2,}/g, " ").trim();
  }
  // lower case without accents, for comparing words only
  function fold(s) { return clean(s).normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "").toLowerCase(); }

  /* ---------- numbers ---------- */
  // "1 250,000", "1.250,000", "1,250.00", "1 250.000 DT". A single separator followed by three digits is read as millimes in dinars, as thousands elsewhere.
  function num(s, currency) {
    var t = clean(s).replace(/(?:dt|tnd|eur|usd|dinars?|€|\$|د\.?ت)\.?/gi, " ").replace(/[ '](?=\d)/g, "").trim();
    var m = t.match(/-?\d[\d.,]*/);
    if (!m) return NaN;
    var n = m[0].replace(/[.,]+$/, ""), dot = n.lastIndexOf("."), com = n.lastIndexOf(",");
    if (dot > -1 && com > -1) {
      var d = Math.max(dot, com);
      n = n.slice(0, d).replace(/[.,]/g, "") + "." + n.slice(d + 1);
    } else if (dot > -1 || com > -1) {
      var c = dot > -1 ? "." : ",", parts = n.split(c);
      if (parts.length > 2) n = parts.join("");
      else if (parts[1].length === 3 && currency && currency !== "TND" && !/^-?0+$/.test(parts[0])) n = parts.join("");
      else n = parts.join(".");
    }
    n = parseFloat(n);
    return /^\(.*\)$/.test(t) ? -n : n;
  }
  function numeric(s) {   // a cell that holds one number, perhaps with a unit, a currency or a % sign
    var t = clean(s);
    return /\d/.test(t) && /^[-(]?\s*(?:€|\$)?\s*\d[\d .,']*\)?\s*(?:%|€|\$|dt|tnd|eur|usd|dinars?|د\.?ت|unite?\(?s?\)?|unité\(?s?\)?|units?|u|pcs?|pi[eè]ces?|kg|h|heures?|hours?|j|jours?|days?|mois|m2|m²|ml|m|l|forfait|ens)?\.?$/i.test(t);
  }
  var decimals = function (cur) { return cur === "TND" ? 3 : 2; };
  function round(x, d) { var f = Math.pow(10, d); return Math.round(parseFloat((x * f).toPrecision(13))) / f + 0; }
  var near = function (a, b, tol) { return Math.abs(a - b) <= (tol == null ? 0.011 : tol); };

  /* ---------- dates: always kept as YYYY-MM-DD ---------- */
  var MONTHS = [["janvier", "janv", "january", "jan", "جانفي"], ["fevrier", "fevr", "fev", "february", "feb", "فيفري"], ["mars", "march", "mar", "مارس"], ["avril", "avr", "april", "apr", "افريل"],
    ["mai", "may", "ماي"], ["juin", "june", "jun", "جوان"], ["juillet", "juil", "july", "jul", "جويلية"], ["aout", "august", "aug", "اوت"], ["septembre", "sept", "september", "sep", "سبتمبر"],
    ["octobre", "october", "oct", "اكتوبر"], ["novembre", "november", "nov", "نوفمبر"], ["decembre", "december", "dec", "ديسمبر"]];
  var MONTH_RE = new RegExp("(\\d{1,2})(?:er|st|nd|rd|th)?[ .-]+(" + [].concat.apply([], MONTHS).sort(function (a, b) { return b.length - a.length; }).join("|") + ")\\.?[ ,.-]+(\\d{4})");
  var MONTH_EN = new RegExp("(january|february|march|april|may|june|july|august|september|october|november|december) (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})");
  function iso(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return "";
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
  }
  function dateIn(s) {   // the first date of a text: { iso, at } or null
    var t = fold(s), m, r;
    if ((m = /(?:^|[^\d])(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(t)) && (r = iso(m[1], m[2], m[3]))) return { iso: r, at: m.index };
    if ((m = /(?:^|[^\d\/.-])(\d{1,2}) ?[\/.-] ?(\d{1,2}) ?[\/.-] ?(\d{4}|\d{2})(?![\d\/])/.exec(t)) && (r = iso(m[3], m[2], m[1]) || iso(m[3], m[1], m[2]))) return { iso: r, at: m.index };
    if (m = MONTH_RE.exec(t)) { for (var i = 0; i < 12; i++) if (MONTHS[i].indexOf(m[2]) > -1 && (r = iso(m[3], i + 1, m[1]))) return { iso: r, at: m.index }; }
    if (m = MONTH_EN.exec(t)) { for (var k = 0; k < 12; k++) if (MONTHS[k].indexOf(m[1]) > -1 && (r = iso(m[3], k + 1, m[2]))) return { iso: r, at: m.index }; }
    return null;
  }

  /* ---------- matricule fiscal: 7 digits, control letter, VAT code, category, establishment ---------- */
  var MF = /(^|[^\d])(\d{7}) ?[\/.-]? ?([A-HJ-NP-TV-Z]) ?[\/.-]? ?([ABDFNP]) ?[\/.-]? ?([CEMNP]) ?[\/.-]? ?(\d{3})(?!\d)/i;
  var MF_SHORT = /(^|[^\d])(\d{7}) ?[\/.-]? ?([A-HJ-NP-TV-Z])(?![A-Za-z])/i;   // the number without its last part: kept, and shown as incomplete
  var MF_LABEL = /matricule|\bm\.? ?f\b|code tva|identifiant fiscal|id\.? fiscal|n°? ?tva|\btva ?:|tax id|vat (?:n|id|reg)|المعرف|الجبائي/;
  function mfIn(s) {
    var m = MF.exec(s);
    if (m) return (m[2] + m[3] + m[4] + m[5] + m[6]).toUpperCase();
    m = MF_LABEL.test(fold(s)) && MF_SHORT.exec(s);
    return m ? (m[2] + m[3]).toUpperCase() : "";
  }
  var idClean = function (s) { return clean(s).replace(/[\s\/.\-]/g, "").toUpperCase(); };
  // weights 7 to 1 on the seven digits, remainder by 23. A wrong letter is a typing mistake nine times out of ten: a warning, never an error.
  function mfKeyOk(id) {
    for (var i = 0, n = 0; i < 7; i++) n += (7 - i) * +id.charAt(i);
    return KEY.charAt(n % 23) === id.charAt(7);
  }

  /* ---------- from the words of the PDF to rows of cells ---------- */
  var ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]/g, SHAPED = /[\ufb50-\ufdff\ufe70-\ufefc]/;
  // some programs write Arabic as drawn letter shapes, from left to right: put the letters back in reading order
  function shapes(s) {
    if (!SHAPED.test(s)) return s;
    var back = function (x) { return x.split("").reverse().join(""); };
    return back(s.replace(/[\u0600-\u06ff]+/g, back)).replace(/[A-Za-z0-9][A-Za-z0-9.,\/\-:%]*/g, back).normalize("NFKC");
  }
  // one page as pdf.js gives it (its viewport at scale 1 and its text items) -> what rowsOf reads
  function page(vp, items) {
    var v = vp.transform;
    return { w: vp.width, h: vp.height, items: items.filter(function (i) { return i.str; }).map(function (i) {
      var t = i.transform;
      return { s: i.str, x: v[0] * t[4] + v[2] * t[5] + v[4], y: v[1] * t[4] + v[3] * t[5] + v[5], w: i.width, h: Math.sqrt(t[2] * t[2] + t[3] * t[3]) || i.height };
    }) };
  }
  // pages: [{ w, h, items: [{ s, x, y, w, h }] }], y counted from the top of the page. Words on one line and close together make one cell.
  function rowsOf(pages) {
    var rows = [];
    pages.forEach(function (pg, p) {
      var its = pg.items.filter(function (i) { return clean(i.s); }).map(function (i) { return { s: shapes(clean(i.s)), x: i.x, x2: i.x + i.w, y: i.y, h: i.h || 10 }; });
      its.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
      var cur = null, page = [];
      its.forEach(function (i) {
        if (!cur || Math.abs(i.y - cur.y) > Math.min(i.h, cur.h) * 0.5) page.push(cur = { page: p, y: i.y, h: i.h, items: [] });
        cur.items.push(i);
        cur.h = Math.max(cur.h, i.h);
      });
      page.forEach(function (r) {
        var all = r.items.map(function (i) { return i.s; }).join(""), rtl = (all.match(ARABIC) || []).length > (all.match(/[a-z]/gi) || []).length;
        r.items.sort(function (a, b) { return rtl ? b.x2 - a.x2 : a.x - b.x; });   // the cells of a row are kept in the order they are read
        r.cells = [];
        r.items.forEach(function (i) {
          var c = r.cells[r.cells.length - 1], gap = !c ? 0 : rtl ? c.x - i.x2 : i.x - c.x2;
          // pdf.js already joins the words of a sentence: a gap it kept between two pieces is a word space (about 0.3 of the height) or a new column
          if (c && gap < Math.max(i.h, c.h) * (rtl ? 0.7 : 0.42)) {
            c.s += (gap > i.h * 0.12 ? " " : "") + i.s;
            c.x = Math.min(c.x, i.x); c.x2 = Math.max(c.x2, i.x2); c.h = Math.max(c.h, i.h);
          } else r.cells.push({ s: i.s, x: i.x, x2: i.x2, h: i.h });
        });
        r.cells.forEach(function (c) { c.f = fold(c.s); c.page = p; c.y = r.y; });
        r.f = r.cells.map(function (c) { return c.f; }).join("  ");
        r.i = rows.length;
        delete r.items;
        rows.push(r);
      });
    });
    return rows;
  }

  // the cells that sit under a cell, in the same column, line after line. The column goes as far as the next cell of the row.
  function under(rows, from, cell, max) {
    var out = [], y = from.y, h = cell.h, edge = cell.x2 + 120;
    from.cells.forEach(function (k) { if (k.x > cell.x2) edge = Math.min(edge, k.x - 1); });
    for (var i = from.i + 1; i < rows.length && out.length < max; i++) {
      var r = rows[i];
      if (r.page !== from.page || r.y - y > Math.max(h, r.h) * 3.4) break;
      var c = r.cells.filter(function (k) { return k.x < Math.max(edge, cell.x2) && k.x2 > cell.x - 4 && Math.abs(k.x - cell.x) < 160; })[0];
      if (!c) continue;
      out.push(c); y = r.y; h = c.h;
    }
    return out;
  }

  /* ---------- the table of articles ---------- */
  var COLS = [
    ["skip", /^(?:n°|no|#|ligne|line|pos\.?|unite|unit|u\.?m\.?|udm|mt\.? tva|montant (?:de la )?tva|tax amount|total tva)$/],
    ["disc", /^(?:%? ?rem(?:ise|\.)?(?: ?\(?%\)?)?|taux (?:de )?remise|disc(?:ount|\.)?(?: ?\(?%\)?)?|الخصم|التخفيض)$/],
    ["pu", /prix (?:de vente )?unit|^p\.? ?u\.?\b|unit price|^prix(?: ht| h\.t\.?| ttc)?$|^price$|^tarif|prix\/u|سعر الوحدة|السعر|الثمن/],
    ["ttc", /(?:montant|total|prix|p\.? ?t\.?).*(?:ttc|t\.t\.c)|amount incl/],
    ["total", /^(?:montant|total|amount|valeur|mt\b|mnt\b|p\.? ?t\.?\b|prix total|net ht)|total ht|المبلغ|المجموع|الجملة/],
    ["vat", /t\.?v\.?a|^taxes?\b|^tax\b|\bvat\b|الاداء|القيمة المضافة|ضريبة/],
    ["qty", /^(?:qte|quantite|qty|quantity|qt\b|q\.te|nbre?|nombre|nb\b|jours|heures|hours|days|الكمية|العدد)/],
    ["desc", /designation|description|libelle|prestation|produit|services?\b|intitule|details?\b|^items?\b|البيان|الوصف|التسمية|الخدمة|المنتج/],
    ["ref", /^(?:ref\b|reference|code\b|code article|المرجع)/],
    ["desc", /^articles?$/]
  ];
  function headerOf(row) {
    var seen = {}, cols = [], own = row.cells.some(function (c) { return COLS[7][1].test(c.f); });   // a column "Désignation": then "Article" is the reference
    row.cells.forEach(function (c) {
      for (var i = 0; i < COLS.length; i++) if (COLS[i][1].test(c.f)) {
        var k = i === 9 && own ? "ref" : COLS[i][0];
        if (k !== "skip" && seen[k]) return;
        seen[k] = 1;
        cols.push({ k: k, x: c.x, x2: c.x2, ttc: /ttc|t\.t\.c|tax incl/.test(c.f) });
        return;
      }
    });
    var n = Object.keys(seen).filter(function (k) { return k !== "skip"; }).length;
    return (n >= 3 && (seen.pu || seen.total || seen.ttc) && (seen.desc || seen.ref || seen.qty)) || (n === 2 && row.cells.length === 2 && seen.desc && (seen.total || seen.pu || seen.ttc)) ? cols : null;
  }
  var END = /^(?:sous[- ]?total|total|montant (?:ht|h\.t|hors|total|net|ttc|tva)|net (?:a payer|ht|commercial)|base (?:ht|tva|imposable)|bases?\b|arrete|la presente|timbre|droit de timbre|remise globale|tva\b|taux\b|conditions?|mode de (?:reglement|paiement)|subtotal|untaxed|amount due|المجموع|الجملة|المبلغ الجملي|معلوم الطابع)/;

  function tableOf(rows, cur) {
    var cols = null, on = false, page = -1, items = [], texts = [], start = null, last = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], h = headerOf(r);
      if (h) { if (!cols || h.length >= cols.length) cols = h; on = true; page = r.page; if (!start) start = r; continue; }
      if (!cols) continue;
      if (r.page !== page && !on) continue;            // the table ended on an earlier page and this page has no header of its own yet
      if (!on) continue;
      var it = lineOf(r, cols, cur);
      if (END.test(r.cells[0].f) && !(it && it.desc && it.qty != null && it.pu != null)) { on = false; page = r.page; continue; }
      if (it && (it.pu != null || it.total != null || it.ttc != null)) { it.y = r.y; it.page = r.page; items.push(it); last = r; }
      else if (it && it.desc && !dateIn(it.desc)) texts.push({ y: r.y, page: r.page, h: r.h, s: it.desc });
      if (items.length >= MAX_LINES) break;
    }
    // a description on several lines: each loose line goes to the nearest article of its page
    texts.forEach(function (t) {
      var best = null, bd = 1e9;
      items.forEach(function (it) { var d = it.page === t.page ? Math.abs(it.y - t.y) - (it.y < t.y ? 0.1 : 0) : 1e9; if (d < bd) { bd = d; best = it; } });
      if (best && bd < t.h * 5) (t.y < best.y ? best.before : best.after).push(t.s);
    });
    items.forEach(function (it) { it.desc = clean(it.before.concat(it.desc || [], it.after).join(" ")); });
    return { items: items, start: start, last: last };
  }
  function lineOf(r, cols, cur) {
    var it = { before: [], after: [] }, any = false, desc = cols.filter(function (c) { return c.k === "desc"; })[0];
    r.cells.forEach(function (c) {
      var best = null, bd = 1e9;
      cols.forEach(function (k) {
        var d = Math.min(Math.abs(c.x - k.x), Math.abs(c.x2 - k.x2), Math.abs((c.x + c.x2) / 2 - (k.x + k.x2) / 2));
        if (d < bd) { bd = d; best = k; }
      });
      var isNum = numeric(c.s) || (best.k === "vat" && /\d+(?:[.,]\d+)? ?%/.test(c.s)), k = best.k;
      if (!isNum && k !== "ref" && k !== "desc") k = "desc";
      if (k === "ref" && desc && Math.abs(c.x - desc.x) < bd) k = "desc";
      if (k === "ref" && !desc) k = "desc";
      if (k === "skip" || k === "ref") return;
      any = true;
      if (k === "desc") it.desc = clean((it.desc || "") + " " + c.s);
      else if (k === "vat") { var p = c.s.match(/(\d+(?:[.,]\d+)?) ?%/); it.vat = p ? num(p[1]) : num(c.s, cur); }
      else { var v = num(c.s, k === "qty" ? "TND" : cur); if (!isNaN(v)) { it[k] = v; if (k === "pu" && best.ttc) it.puTtc = true; } }
    });
    return any ? it : null;
  }
  // no readable header: a line of text followed by a quantity, a price and their product
  function looseLines(rows, cur) {
    var out = [];
    rows.forEach(function (r) {
      if (END.test(r.cells[0].f) || out.length >= MAX_LINES) return;
      var t = r.cells.filter(function (c) { return !numeric(c.s); }), n = r.cells.filter(function (c) { return numeric(c.s) && c.s.indexOf("%") < 0; }).map(function (c) { return num(c.s, cur); });
      if (!t.length || n.length < 3) return;
      for (var i = 0; i < n.length - 2; i++) for (var k = i + 2; k < n.length; k++) if (n[i] > 0 && n[i + 1] > 0 && near(n[i] * n[i + 1], n[k], 0.02)) {
        var p = r.f.match(/(\d+(?:[.,]\d+)?) ?%/);
        out.push({ desc: t[0].s, qty: n[i], pu: n[i + 1], total: n[k], vat: p ? num(p[1]) : null });
        return;
      }
    });
    return out;
  }

  /* ---------- the totals printed on the invoice ---------- */
  var SUMS = [
    ["ras", /retenue (?:a la|de) source|\bretenue\b|\bras\b|withholding|الخصم من المورد/],
    ["stamp", /timbre|stamp|الطابع/],
    ["fodec", /fodec/],
    ["ttc", /(?:total|montant|net).{0,12}(?:ttc|t\.t\.c|toutes taxes)|^ttc$|المجموع باعتبار|amount incl/],
    ["ht", /(?:total|montant|net|sous[- ]?total).{0,14}(?:\bht\b|h\.t|hors (?:taxe|tva))|^h\.?t\.?$|untaxed|^sub-?total|sous[- ]total$|المجموع دون|دون اعتبار/],
    ["tva", /(?:total|montant|mt|mnt).{0,10}t\.?v\.?a|^t\.?v\.?a\b|^taxes?\b|^vat\b|^tax\b|الاداء على القيمة/],
    ["due", /net a (?:payer|regler)|total a payer|a payer|amount due|total due|المبلغ الجملي|الصافي/],
    ["all", /^(?:total|montant total|total general|المجموع|الجملة)$/]
  ];
  function sumsOf(rows, cur, after) {
    var S = {}, rates = {};
    rows.forEach(function (r) {
      if (after && r.i <= after.i) return;
      r.cells.forEach(function (c, i) {
        if (numeric(c.s)) return;
        for (var k = 0; k < SUMS.length; k++) {
          if (!SUMS[k][1].test(c.f.replace(/[ :]+$/, ""))) continue;
          var key = SUMS[k][0], v = NaN, inline = c.s.match(/[: ]\(?(-?\d[\d ]*(?:[.,]\d{3})*[.,]\d{2,3})(?!\d)(?! ?%)/);
          if (inline) v = num(inline[1], cur);
          for (var j = i + 1; isNaN(v) && j < r.cells.length; j++) {   // the last number to the right, before the next label
            if (!numeric(r.cells[j].s)) { if (j > i + 1) break; if (SUMS.some(function (x) { return x[1].test(r.cells[j].f); })) break; continue; }
            var last = j;
            while (last + 1 < r.cells.length && numeric(r.cells[last + 1].s)) last++;
            if (r.cells[last].s.indexOf("%") > -1) break;
            v = num(r.cells[last].s, cur);
          }
          if (isNaN(v)) { var b = under(rows, r, c, 1)[0]; if (b && numeric(b.s) && b.s.indexOf("%") < 0) v = num(b.s, cur); }
          if (key === "tva" || key === "ras") { var p = c.s.match(/(\d{1,2}(?:[.,]\d+)?) ?%/) || (r.cells[i + 1] && r.cells[i + 1].s.match(/^(\d{1,2}(?:[.,]\d+)?) ?%$/)); if (p && key === "tva") rates[num(p[1])] = 1; }
          if (isNaN(v)) return;
          v = Math.abs(v);
          if (key === "tva") { S.tvaSum = (S.tvaSum || 0) + v; if (/total|montant/.test(c.f)) S.tva = v; }
          else if (key === "ht" && S.ht != null && !/net/.test(c.f) && S.htNet) return;
          else { S[key] = v; if (key === "ht" && /net/.test(c.f)) S.htNet = true; }
          return;
        }
      });
    });
    if (S.tva == null) S.tva = S.tvaSum;
    if (S.ttc == null) S.ttc = S.all != null ? S.all : S.ras ? undefined : S.due;
    if (S.ttc == null && S.ras && S.due != null) S.ttc = round(S.due + S.ras, 3);
    S.rates = Object.keys(rates).map(Number);
    return S;
  }

  /* ---------- seller and customer ---------- */
  var BUYER = /^(?:nom (?:du )?client|client(?:e)?|factur(?:e|er|ee) a|doit|adresse a|destinataire|bill(?:ed)? to|sold to|invoice to|customer|adresse (?:de )?facturation|billing address|a l'attention de|الحريف|العميل|الزبون|الى السيد)(?: ?\(e\))? *(?:[:\-] *|$| +(?=[^ ]))/;
  var SELLER = /^(?:fournisseur|vendeur|emetteur|prestataire|emis par|seller|supplier|from|البائع|المزود) *(?:[:\-] *|$)/;
  var STREET = /\b(?:rue|avenue|av\.?|bd\.?|boulevard|route|rte\.?|impasse|cite|immeuble|imm\.?|residence|zone|z\.? ?i\.?|lot(?:issement)?|place|km|angle|street|road|bloc|etage|centre|center|pole|technopole)\b|نهج|شارع|طريق|عمارة|حي /;
  var TOWNS = ["Tunis", "Ariana", "Ben Arous", "La Manouba", "Manouba", "Nabeul", "Hammamet", "Zaghouan", "Bizerte", "Béja", "Jendouba", "Le Kef", "Kef", "Siliana", "Sousse", "Monastir", "Mahdia", "Sfax", "Kairouan", "Kasserine", "Sidi Bouzid", "Gabès", "Médenine", "Tataouine", "Gafsa", "Tozeur", "Kébili", "Djerba", "Houmt Souk", "Zarzis", "La Marsa", "La Goulette", "Le Bardo", "Mégrine", "Radès", "Ezzahra", "Hammam Lif", "Hammam Sousse", "M'saken", "Msaken", "Grombalia", "Soliman", "Korba", "Kélibia", "Menzel Bourguiba", "Mateur", "Moknine", "Ksar Hellal", "El Mourouj", "Fouchana", "Mornag", "Raoued", "La Soukra", "Soukra", "Charguia", "Les Berges du Lac", "Mnihla", "Ettadhamen", "Den Den", "Akouda", "Enfidha", "Sakiet Ezzit", "Sakiet Eddaier", "El Kantaoui", "Port El Kantaoui", "Teboulba", "Jemmal", "Menzel Temime", "Le Kram", "Carthage", "Sidi Bou Said", "Gammarth", "Oued Ellil", "Douar Hicher", "Bou Mhel", "Mohamedia", "Hammam Chott", "تونس", "أريانة", "بن عروس", "سوسة", "صفاقس", "نابل", "بنزرت", "المنستير", "القيروان", "قابس"];
  var TOWN_F = TOWNS.map(fold);
  var POSTAL = /(?:^|[ ,\-])(\d{4,5}) *[-,]? *([A-Za-zÀ-ÿ\u0600-\u06ff][A-Za-zÀ-ÿ'\u0600-\u06ff .\-]*)/, POSTAL_AFTER = /([A-Za-zÀ-ÿ\u0600-\u06ff][A-Za-zÀ-ÿ'\u0600-\u06ff \-]*?),? *[-,]? *(\d{4})(?= *(?:$|[,\-(]| tunisi))/;
  var MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
  var NOT_NAME = /^(?:facture|invoice|avoir|note de credit|credit note|devis|date|n°|numero|page|tel|fax|gsm|mobile|e?-?mail|site|www|http|m\.? ?f\b|mf\b|matricule|r\.?c|rne|rib|iban|code|adresse|address|capital|original|duplicata|copie|ref|bon|commande|echeance|due|fournisseur|vendeur|emetteur|seller|client|فاتورة|التاريخ|عدد)\b/;
  var COMPANY = /\b(?:sarl|suarl|s\.a\.r\.l|sa|s\.a|sas|ste|societe|cabinet|bureau|agence|groupe|ets|etablissements?|entreprise|company|ltd|llc|pharmacie|clinique)\b|شركة|مؤسسة/;
  var LABELS = /^(?:raison sociale|nom(?: et prenom| ou raison sociale)?|societe|name|adresse|adr|address|siege(?: social)?|ville|city|code postal|c\.? ?p|العنوان|الاسم)\.? *: */i;

  var ABROAD = [["FR", /\bfrance\b|فرنسا/], ["DZ", /\balgerie\b|\balgeria\b|الجزائر/], ["LY", /\blibye\b|\blibya\b|ليبيا/], ["MA", /\bmaroc\b|\bmorocco\b|المغرب/], ["IT", /\bitalie\b|\bitaly\b|\bitalia\b/], ["DE", /\ballemagne\b|\bgermany\b/],
    ["BE", /\bbelgique\b|\bbelgium\b/], ["CH", /\bsuisse\b|\bswitzerland\b/], ["ES", /\bespagne\b|\bspain\b/], ["CA", /\bcanada\b/], ["GB", /\broyaume-uni\b|\bunited kingdom\b/], ["US", /\betats-unis\b|\bunited states\b|\busa\b/], ["LU", /\bluxembourg\b/], ["SN", /\bsenegal\b/], ["CI", /cote d'ivoire/]];
  function townIn(s) {
    var f = " " + fold(s).replace(/[,.()]/g, " ") + " ", best = "";
    TOWN_F.forEach(function (t, i) { if (f.indexOf(" " + t + " ") > -1 && TOWNS[i].length > best.length) best = TOWNS[i]; });
    return best;
  }
  function pieces(lines) {   // a footer often holds everything on one line: cut it at its separators
    var out = [];
    lines.forEach(function (s) { clean(s).split(/ [-–—|•·*] | *[|•·] */).forEach(function (x) { x = clean(x); if (x) out.push(x); }); });
    return out;
  }
  function addressIn(lines) {
    var A = { street: "", zip: "", city: "" }, streets = [];
    var ps = pieces(lines).filter(function (p) { return !(MAIL.test(p) || /^(?:tel|fax|gsm|mobile|www|http|rib|iban|r\.?c)/.test(fold(p)) || (mfIn(p) && !STREET.test(fold(p)))); }).map(function (p) { return p.replace(LABELS, ""); });
    var tail = function (s) { return clean(s.replace(/[ ,\-]*(?:tunisie|tunisia)[ .]*$/i, "").replace(/(.)[ ,\-]+تونس$/, "$1")).replace(/[ .,\-]+$/, ""); };
    // first a postal code with its town ("2013 Ben Arous", "Ben Arous 2013"), then a town alone. 20xx may be a year: it needs a known town.
    ps = ps.map(function (p) {
      if (A.city) return p;
      var m = POSTAL.exec(p), t = m && tail(m[2]);
      if (m && t && t.length < 32 && !STREET.test(fold(t)) && (townIn(t) || !/^20[0-3]\d$/.test(m[1]))) { A.zip = m[1]; A.city = t; return clean(p.slice(0, m.index)); }
      m = POSTAL_AFTER.exec(p);
      if (m && townIn(m[1])) { A.zip = m[2]; A.city = townIn(m[1]); return clean((p.slice(0, m.index) + m[1]).replace(new RegExp("[ ,\\-]*" + A.city + " *$", "i"), "")); }
      return p;
    });
    if (!A.city) ps = ps.map(function (p) {
      var t = !A.city && townIn(p), f = fold(p);
      if (!t || !(STREET.test(f) || f.length < 40)) return p;
      A.city = t;
      return clean(tail(p).replace(new RegExp("[ ,\\-]*" + t.replace(/[.'()]/g, "\\$&") + "$", "i"), ""));
    });
    if (townIn(A.city) && fold(townIn(A.city)) === fold(A.city)) A.city = townIn(A.city);
    ps.forEach(function (p) {
      p = tail(p);
      if (p && streets.length < 2 && (STREET.test(fold(p)) || (/^\d+[ ,]/.test(p) && /[a-z]{4}/i.test(p) && !numeric(p)))) streets.push(p);
    });
    if (!A.zip) { var z = pieces(lines).map(function (s) { return /^(?:code postal|c\.? ?p\.?) *:? *(\d{4})$/i.exec(s); }).filter(Boolean)[0]; if (z) A.zip = z[1]; }
    A.street = streets.join(", ");
    return A;
  }
  function nameIn(lines) {
    for (var i = 0; i < lines.length; i++) {
      var s = clean(lines[i]).replace(LABELS, ""), f = fold(s);
      if (s.length < 2 || !/[a-z\u0600-\u06ff]{2}/.test(f) || NOT_NAME.test(f) || mfIn(s) || MAIL.test(s) || dateIn(s) || numeric(s)) continue;
      if ((STREET.test(f) || (POSTAL.test(s) && townIn(s))) && !COMPANY.test(f)) continue;
      return s.replace(/[ :,\-–]+$/, "");
    }
    return "";
  }

  // the lines that follow a label such as "Client :" or "Fournisseur"
  function labelled(rows, limit, label) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.page > 0 || (limit && r.i >= limit.i)) break;
      for (var k = 0; k < r.cells.length; k++) {
        var c = r.cells[k], m = label.exec(c.f);
        if (!m || /^client(?:e)? *(?:n°|no\b|code|id|ref)/.test(c.f)) continue;
        var first = clean(c.s.slice(m[0].length)), below = under(rows, r, c, 9), next = r.cells[k + 1], used = [c], lines = [];
        if (!first && next && Math.min(Math.abs(next.x - c.x2), Math.abs(c.x - next.x2)) < 130 && !numeric(next.s) && !NOT_NAME.test(next.f) && !(below[0] && nameIn([below[0].s]))) {
          first = next.s; used.push(next); below = under(rows, r, next, 9);   // a block in two columns: "Client | Société X"
        }
        if (first) lines.push(first);
        for (var b = 0; b < below.length; b++) {
          if (b && (/^(?:date|facture|echeance|designation|bon|commande|objet|mode|reference)\b/.test(below[b].f) || BUYER.test(below[b].f) || SELLER.test(below[b].f))) break;
          lines.push(below[b].s); used.push(below[b]);
        }
        if (nameIn(lines)) return { cells: used, lines: lines };
      }
    }
    return null;
  }
  // no label (Odoo prints none): the last block of the top of the page that has a name and an address, or a matricule, and is not the seller's
  function unlabelled(top, rows, seller) {
    var seen = seller.slice(), best = null;
    top.forEach(function (r) {
      r.cells.forEach(function (c) {
        if (seen.indexOf(c) > -1) return;
        var b = [c].concat(under(rows, r, c, 9).filter(function (k) { return Math.abs(k.x - c.x) < 8 || Math.abs(k.x2 - c.x2) < 8; }));
        seen = seen.concat(b);
        var lines = b.map(function (k) { return k.s; }), A = addressIn(lines.slice(1));
        if (b.length > 1 && nameIn(lines.slice(0, 2)) && (A.city || lines.some(mfIn)) && !lines.some(function (s) { return MAIL.test(s) && /^(?:www|http)/.test(s); })) best = { cells: b, lines: lines };
      });
    });
    return best;
  }

  // the two addresses one above the other in the same column: the second one starts at the first name after the first postal code
  function twoInOne(block) {
    var zips = [], from = -1;
    block.forEach(function (c, i) { var m = POSTAL.exec(c.s); if (m && townIn(m[2])) zips.push(i); });
    if (zips.length < 2) return null;
    for (var i = zips[0] + 1; i < zips[1] && from < 0; i++) if (nameIn([block[i].s]) && !/^(?:tunisie|tunisia|تونس)$/.test(block[i].f)) from = i;
    if (from < 0) return null;
    var b = block.slice(from);
    return { cells: b, lines: b.map(function (c) { return c.s; }) };
  }

  function parties(rows, limit, end) {
    var txt = function (l) { return l.map(function (c) { return c.s; }); }, first = function (l, fn) { for (var i = 0; i < l.length; i++) { var v = fn(l[i]); if (v) return v; } return ""; };
    var top = rows.filter(function (r) { return r.page === 0 && (!limit || r.i < limit.i); });
    var buyer = labelled(rows, limit, BUYER), given = labelled(rows, limit, SELLER), taken = buyer ? buyer.cells : [], cand = null, score = -1, block = [];
    // the seller's name: the biggest line of the top of the page that is not the word "Facture", with a bonus for "SARL", "Société"...
    if (given) { block = given.cells; given.name = nameIn(given.lines); }
    else {
      top.forEach(function (r, n) {
        r.cells.forEach(function (c) {
          if (taken.indexOf(c) > -1 || !nameIn([c.s]) || c.f.length > 70) return;
          var v = c.h * 2 + (COMPANY.test(c.f) ? 3 : 0) - n * 0.9 - (c.f.indexOf(":") > -1 ? 8 : 0);
          if (v > score) { score = v; cand = { c: c, r: r }; }
        });
      });
      if (cand) block = [cand.c].concat(under(rows, cand.r, cand.c, 8).filter(function (c) { return taken.indexOf(c) < 0; }));
    }
    if (!buyer) {
      buyer = unlabelled(top, rows, block) || twoInOne(block);
      if (buyer) { taken = buyer.cells; block = block.filter(function (c) { return taken.indexOf(c) < 0; }); }
    }
    var rest = [], foot = [];   // everything but the customer's block and the table; foot: what comes after the table
    rows.forEach(function (r) { if (!limit || !end || r.i < limit.i || r.i > end.i) r.cells.forEach(function (c) { if (taken.indexOf(c) < 0) { rest.push(c.s); if (end && r.i > end.i) foot.push(c.s); } }); });
    var mine = txt(block), S = addressIn(given ? given.lines.slice(1) : mine.slice(1));
    if (!S.city || !S.street) {
      var F = addressIn(rest.filter(function (s) { return STREET.test(fold(s)) || (POSTAL.test(s) && townIn(s)); }));
      if (!S.street) S.street = F.street;
      if (!S.city) { S.city = F.city; S.zip = S.zip || F.zip; } else if (!S.zip && fold(F.city) === fold(S.city)) S.zip = F.zip;
    }
    S.name = given ? given.name : cand ? nameIn([cand.c.s]) : "";
    var pairs = function (l) { return l.concat(l.map(function (s, i) { return MF_LABEL.test(fold(s)) && l[i + 1] ? s + " : " + l[i + 1] : ""; })); };   // "Matricule fiscal" in one cell, the number in the next
    var B = buyer ? addressIn(buyer.lines.slice(1)) : { street: "", zip: "", city: "" };
    B.name = buyer ? nameIn(buyer.lines) : "";
    B.id = buyer ? first(pairs(buyer.lines), mfIn) : "";
    var other = function (s) { var v = mfIn(s); return v && v !== B.id ? v : ""; };
    S.id = first(pairs(mine), mfIn) || first(pairs(B.id ? rest : foot), other) || first(pairs(rest), other);   // two numbers and no known customer: the one at the foot of the page is the seller's
    B.type = "I-01";
    if (!B.id) {
      var cin = buyer && first(buyer.lines, function (s) { var m = /(?:c\.? ?i\.? ?n\.?|carte d'identite|بطاقة التعريف)\D{0,18}(\d{8})(?!\d)/.exec(fold(s)); return m && m[1]; });
      var land = buyer && ABROAD.filter(function (a) { return a[1].test(fold(buyer.lines.join(" "))); })[0];
      if (cin) { B.id = cin; B.type = "I-02"; }
      else if (land) { B.type = "I-04"; B.country = land[0]; B.id = first(buyer.lines, function (s) { var m = /(?:tva|vat|siret|siren|tax|fiscal|nif|ice)[^\d]*?((?:[a-z]{2} ?)?\d[\d ]{6,18}\d)/i.exec(s); return m && m[1].replace(/ /g, "").toUpperCase(); }); }
      else B.id = first(pairs(rest), function (s) { var v = mfIn(s); return v && v.slice(0, 7) !== S.id.slice(0, 7) ? v : ""; });
    }
    return { seller: S, buyer: B };
  }

  /* ---------- number and dates of the invoice ---------- */
  var NO = "(?:n ?[°º]\\.?|numero|number|n(?:um|o)?(?![a-z])\\.?|#|عدد|رقم)";
  var LABEL_NO = [
    new RegExp("^(?:facture|avoir|invoice|credit note|فاتورة)(?: de vente| client| proforma| d'avoir)? *" + NO + " *:? *"),
    new RegExp("^" + NO + " *(?:de +|de la +|d')?(?:facture|avoir|piece|document|invoice|الفاتورة) *:? *"),
    /^(?:customer |tax )?(?:facture|invoice|avoir|facture d'avoir|credit note)(?: client)? *[:\-]? *(?=[a-z0-9\/_\-]*\d)/,
    /^(?:reference(?: (?:de la )?facture)?|ref\.? facture|invoice reference) *:? *(?=[a-z0-9\/_\-]*\d|$)/,
    new RegExp("^" + NO + " *:? *")
  ];
  function code(s) {   // "FA 2026/0012 du 12/12/2026" -> "FA 2026/0012"
    var out = "", w = clean(s).replace(/^[:\-–# ]+/, "").split(" ");
    for (var i = 0; i < w.length && i < 4; i++) {
      if (/^(?:du|date|le|page|of|le:)$/i.test(w[i]) || (dateIn(w[i]) && !/[a-z]/i.test(w[i]))) break;
      if (/\d/.test(out) && !/^[\/\-_]/.test(w[i]) && !/[\/\-_]$/.test(out)) break;
      out += (out && !/^[\/\-_]/.test(w[i]) && !/[\/\-_]$/.test(out) ? " " : "") + w[i];
    }
    out = out.replace(/[ ,;:.)]+$/, "");
    return /\d/.test(out) && out.length <= 40 && !mfIn(out) && /^[\w\/\-. \u0600-\u06ff]+$/.test(out) ? out : "";
  }
  function numberOf(rows, limit) {
    for (var p = 0; p < LABEL_NO.length; p++) for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.page > 0 || (limit && r.i >= limit.i)) break;
      for (var k = 0; k < r.cells.length; k++) {
        var c = r.cells[k], m = LABEL_NO[p].exec(c.f);
        if (!m || /client|commande|\bbl\b|livraison|order/.test(m[0])) continue;
        var v = code(c.s.slice(m[0].length));
        if (!v && c.f.length <= m[0].length + 2) {
          if (r.cells[k + 1]) v = code(r.cells[k + 1].s);
          under(rows, r, c, 3).forEach(function (b) { if (!v && b.f.length < 30) v = code(b.s); });
        }
        if (v) return v;
      }
    }
    return "";
  }
  function datesOf(rows, limit) {
    var D = { date: "", due: "" }, plain = "";
    rows.forEach(function (r) {
      r.cells.forEach(function (c, k) {
        var d = dateIn(c.s);
        if (!d) return;
        var lab = c.f.slice(0, d.at + 1), left = r.cells[k - 1], up = "";
        if (!/[a-z\u0600-\u06ff]{2}/.test(lab)) {
          for (var i = r.i - 1; i >= 0 && rows[i].page === r.page && r.y - rows[i].y < r.h * 3.4 && !up; i--) { var bo = -6; rows[i].cells.forEach(function (u) { var o = Math.min(u.x2, c.x2) - Math.max(u.x, c.x); if (o > bo && /[a-z\u0600-\u06ff]{2}/.test(u.f) && !dateIn(u.s)) { bo = o; up = u.f; } }); }
          lab = left && !dateIn(left.s) && /date|echeance|due|le\b|تاريخ/.test(left.f) ? left.f : up;
        }
        if (/echeance|due|avant le|exigible|الاستحقاق|الخلاص/.test(lab)) { if (!D.due) D.due = d.iso; }
        else if (/livraison|commande|delivery|order|\bbl\b|naissance|valable|periode/.test(lab)) return;
        else if (/date|facture|invoice|\ble\b|تاريخ/.test(lab)) { if (!D.date) D.date = d.iso; }
        else if (!plain && (!limit || r.i < limit.i)) plain = d.iso;
      });
    });
    if (!D.date) D.date = plain;
    return D;
  }

  /* ---------- the whole reading ---------- */
  function blank() {
    return { type: "I-11", number: "", date: "", due: "", currency: "TND", origin: "", stamp: 1, fodec: false,
      seller: { name: "", id: "", street: "", zip: "", city: "" }, buyer: { type: "I-01", name: "", id: "", street: "", zip: "", city: "", country: "TN" },
      lines: [{ desc: "", qty: 1, pu: null, disc: 0, vat: 19 }], printed: {} };
  }
  function read(pages) {
    var rows = rowsOf(pages), inv = blank(), text = rows.map(function (r) { return r.f; }).join("\n");
    inv.chars = text.replace(/\s/g, "").length;
    if (inv.chars < 40) return inv;   // a scan: a picture without words
    var dt = (text.match(/\b(?:dt|tnd|dinars?)\b|د\.?ت|دينار/g) || []).length, eur = (text.match(/€|\beur(?:os?)?\b/g) || []).length, usd = (text.match(/\$|\busd\b/g) || []).length;
    var cur = inv.currency = dt >= eur && dt >= usd ? "TND" : eur >= usd ? "EUR" : "USD";
    if (/(?:^|\n|  )(?:facture d'avoir|avoir\b|note de credit|credit note|refund|فاتورة دائنة)/.test(text)) {
      inv.type = "I-12";
      var o = /(?:facture d'origine|annule la facture|sur (?:la )?facture|avoir (?:de|pour)(?: la)? facture|original invoice|extourne de) *:? *(?:n ?[°ºo]\.?)? *:? *([a-z0-9][a-z0-9\/\-_]*\d[a-z0-9\/\-_]*)/.exec(text);
      if (o) inv.origin = o[1].toUpperCase();
    }
    var T = tableOf(rows, cur), items = T.items.length ? T.items : looseLines(rows, cur), S = sumsOf(rows, cur, T.last), P = parties(rows, T.start, T.last), D = datesOf(rows, T.start);
    ["name", "id", "street", "zip", "city"].forEach(function (k) { inv.seller[k] = P.seller[k] || ""; });
    ["type", "name", "id", "street", "zip", "city", "country"].forEach(function (k) { inv.buyer[k] = P.buyer[k] || inv.buyer[k]; });
    inv.number = numberOf(rows, T.start) || numberOf(rows, null);
    inv.date = D.date; inv.due = D.due;

    // the VAT rate to use for a line that prints none: the only one of the totals, or the one the totals add up to
    var rate = S.rates.filter(function (x) { return RATES.indexOf(x) > -1; }), vat = rate.length === 1 ? rate[0] : null;
    if (vat == null && S.ht && S.tva != null) RATES.forEach(function (x) { if (vat == null && near(S.ht * x / 100, S.tva, S.ht * 0.004 + 0.01)) vat = x; });
    if (vat == null) vat = 19;
    inv.stamp = S.stamp != null && S.stamp < 10 ? S.stamp : 0;
    inv.fodec = !!S.fodec;
    if (items.length) inv.lines = items.map(function (it) {
      var q = it.qty, pu = it.pu, d = it.disc || 0, v = it.vat != null && RATES.indexOf(it.vat) > -1 ? it.vat : vat, t = it.total;
      if (pu != null && it.puTtc) pu = pu / (1 + v / 100);
      if (t == null && it.ttc != null) t = it.ttc / (1 + v / 100);
      var glued = q == null && pu && t && /^(.*\S) (\d+(?:[.,]\d+)?)$/.exec(it.desc);   // the quantity stuck to the end of the description
      if (glued && near(num(glued[2]) * pu * (1 - d / 100), t, 0.02)) { q = num(glued[2]); it.desc = glued[1]; }
      if (q == null) q = pu && t ? round(t / pu / (1 - d / 100), 3) : 1;
      if (!q) q = 1;
      if (d < 0 || d >= 100) d = 0;
      if (pu == null) pu = t / q / (1 - d / 100);
      if (t && !near(q * pu * (1 - d / 100), t, Math.max(0.02, t * 0.002))) {
        if (near(q * pu / (1 + v / 100), t, Math.max(0.02, t * 0.002))) pu = pu / (1 + v / 100);   // prices with VAT, totals without
        else if (!d && t < q * pu && S.ht) d = round((1 - t / (q * pu)) * 100, 2);                    // a discount the invoice only shows in the total
        else { q = 1; pu = t; d = 0; }
      }
      return { desc: it.desc || "", qty: round(q, 5), pu: round(pu, 5), disc: d, vat: v };
    });
    else if (S.ht || S.ttc) inv.lines = [{ desc: "", qty: 1, pu: S.ht || round((S.ttc - inv.stamp) / (1 + vat / 100), decimals(cur)), disc: 0, vat: vat }];
    else inv.lines = [{ desc: "", qty: 1, pu: null, disc: 0, vat: vat }];
    inv.printed = { ht: S.ht, tva: S.tva, ttc: S.ttc, ras: S.ras };
    // some invoices only print one total: when it is the total with the stamp duty the seller forgot to name, nothing is guessed, the totals simply differ
    return inv;
  }

  /* ---------- totals ---------- */
  function totals(inv) {
    var d = decimals(inv.currency), groups = {}, ht = 0, fodec = 0, tva = 0, base = 0;
    var lines = inv.lines.map(function (l) {
      var s = round((+l.qty || 0) * (+l.pu || 0) * (1 - (+l.disc || 0) / 100), d);
      ht = round(ht + s, d);
      groups[l.vat] = round((groups[l.vat] || 0) + s, d);
      return s;
    });
    var taxes = Object.keys(groups).map(Number).sort(function (a, b) { return b - a; }).map(function (r) {
      var f = inv.fodec ? round(groups[r] * 0.01, d) : 0, b = round(groups[r] + f, d), a = round(b * r / 100, d);
      fodec = round(fodec + f, d); base = round(base + b, d); tva = round(tva + a, d);
      return { rate: r, base: b, amount: a };
    });
    var stamp = round(+inv.stamp || 0, d);
    return { lines: lines, ht: ht, fodec: fodec, base: base, taxes: taxes, tva: tva, stamp: stamp, ttc: round(ht + fodec + tva + stamp, d) };
  }

  /* ---------- checks: { level, field, code }. The words of each code are in the page (data-msg), never here ---------- */
  var SELLER_ID = /^\d{7}[A-HJ-NP-TV-Z][ABDNP][CMNP]000$/, BUYER_ID = { "I-01": /^\d{7}[A-HJ-NP-TV-Z][ABDFNP][CEMNP]\d{3}$/, "I-02": /^\d{8}$/, "I-03": /^\d{9}$/, "I-04": /^.{1,35}$/ };
  function check(inv) {
    var out = [], S = inv.seller, B = inv.buyer, sid = idClean(S.id), bid = idClean(B.id);
    var bad = function (field, c) { out.push({ level: "error", field: field, code: c }); }, warn = function (field, c) { out.push({ level: "warn", field: field, code: c }); };
    if (!clean(S.name)) bad("seller.name", "need");
    if (!sid) bad("seller.id", "need"); else if (!SELLER_ID.test(sid)) bad("seller.id", "mf"); else if (!mfKeyOk(sid)) warn("seller.id", "mfkey");
    if (!clean(S.street)) bad("seller.street", "need");
    if (!clean(S.zip)) bad("seller.zip", "need");
    if (!clean(S.city)) bad("seller.city", "need");
    if (!clean(B.name)) bad("buyer.name", "need");
    if (!bid) bad("buyer.id", "need");
    else if (!BUYER_ID[B.type].test(bid)) bad("buyer.id", { "I-01": "mf", "I-02": "cin", "I-03": "sejour", "I-04": "need" }[B.type]);
    else if (B.type === "I-01" && !mfKeyOk(bid)) warn("buyer.id", "mfkey");
    else if (bid === sid) warn("buyer.id", "same");
    if (!clean(B.city)) bad("buyer.city", "need");
    if (B.type === "I-04" && !/^[a-z]{2}$/i.test(clean(B.country))) bad("buyer.country", "country");
    if (!clean(inv.number)) bad("number", "need");
    if (!/^\d{4}-\d\d-\d\d$/.test(inv.date)) bad("date", "need");
    else if (inv.due && inv.due < inv.date) warn("due", "due");
    if (!inv.lines.length) bad("lines", "lines");
    inv.lines.forEach(function (l, i) {
      if (!clean(l.desc)) bad("lines." + i + ".desc", "need");
      if (!(+l.qty > 0)) bad("lines." + i + ".qty", "pos");
      if (l.pu == null || isNaN(l.pu) || +l.pu < 0) bad("lines." + i + ".pu", "need");
      if (!(+l.disc >= 0 && +l.disc < 100)) bad("lines." + i + ".disc", "disc");
    });
    if (!(+inv.stamp >= 0)) bad("stamp", "pos");
    var T = totals(inv);
    if (inv.lines.length && !(T.ttc > 0)) bad("lines", "zero");
    if (inv.printed && inv.printed.ttc != null && !near(T.ttc, inv.printed.ttc, 0.0051)) warn("total", "total");
    return out;
  }

  /* ---------- a whole number in French words, in the spelling TTN's examples use ---------- */
  var UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  var TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  function under100(n) {
    if (n < 20) return UNITS[n];
    var t = Math.floor(n / 10), u = n % 10;
    if (t === 7 || t === 9) u += 10;
    if (u === 0) return TENS[t] + (t === 8 ? "s" : "");
    return TENS[t] + ((u === 1 || u === 11) && t < 8 ? " et " : "-") + UNITS[u];
  }
  function words(n, plural) {   // plural: false before "mille", where "cent" and "vingt" stay singular
    if (n >= 1e9) return words(Math.floor(n / 1e9)) + (n >= 2e9 ? " milliards" : " milliard") + (n % 1e9 ? " " + words(n % 1e9) : "");
    if (n >= 1e6) return words(Math.floor(n / 1e6)) + (n >= 2e6 ? " millions" : " million") + (n % 1e6 ? " " + words(n % 1e6) : "");
    if (n >= 1000) return (n >= 2000 ? words(Math.floor(n / 1000), false) + " " : "") + "mille" + (n % 1000 ? " " + words(n % 1000) : "");
    if (n >= 100) {
      var c = Math.floor(n / 100), r = n % 100;
      return (c > 1 ? UNITS[c] + " " : "") + "cent" + (c > 1 && !r && plural !== false ? "s" : "") + (r ? " " + (plural === false ? under100(r).replace(/vingts$/, "vingt") : under100(r)) : "");
    }
    return plural === false ? under100(n).replace(/vingts$/, "vingt") : under100(n);
  }
  var MONEY = { TND: ["DINARS", "MILLIMES", 1000], EUR: ["EUROS", "CENTIMES", 100], USD: ["DOLLARS", "CENTS", 100] };
  function amountWords(v, cur) {
    var m = MONEY[cur], all = Math.round(v * m[2]), a = Math.floor(all / m[2]), b = all % m[2];
    return (words(a) + " " + m[0] + (b ? " et " + words(b) + " " + m[1] : "")).toUpperCase();
  }

  /* ---------- the TEIF file ---------- */
  function node(tag, attrs, kids) { return { t: tag, a: attrs || {}, k: kids == null ? [] : kids }; }
  function esc(s, q) { s = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); return q ? s.replace(/"/g, "&quot;") : s; }
  function write(n, ind) {   // ind: the indentation of the copy shown on the page; without it, one single line, as TTN asks
    var open = (ind == null ? "" : ind) + "<" + n.t + Object.keys(n.a).map(function (k) { return " " + k + '="' + esc(String(n.a[k]), true) + '"'; }).join("");
    if (!Array.isArray(n.k)) return open + ">" + esc(n.k) + "</" + n.t + ">";
    if (!n.k.length) return open + "/>";
    var nl = ind == null ? "" : "\n";
    return open + ">" + nl + n.k.map(function (c) { return write(c, ind == null ? null : ind + "  "); }).join(nl) + nl + (ind == null ? "" : ind) + "</" + n.t + ">";
  }
  function txt(tag, value, max, attrs) {
    var s = clean(String(value).replace(/[\u0000-\u001f\u007f\ufffe\uffff]+/g, " "));
    return node(tag, attrs, max ? s.slice(0, max).trim() : s);
  }
  function dec(v, min, max) {
    var s = (v + 0).toFixed(max);
    while (s.charAt(s.length - 1) === "0" && s.split(".")[1].length > Math.max(min, 1)) s = s.slice(0, -1);
    return min === 0 && /\.0$/.test(s) ? s.slice(0, -2) : s;
  }
  var docNumber = function (s) { return clean(s).replace(/\//g, "_"); };   // TTN refuses "/" in the number, because it also names the file
  function day(d, code_) { return txt("DateText", d.slice(8, 10) + d.slice(5, 7) + d.slice(2, 4), 0, { format: "ddMMyy", functionCode: code_ }); }

  function tree(inv) {
    var T = totals(inv), S = inv.seller, B = inv.buyer, sid = idClean(S.id), bid = idClean(B.id), cur = inv.currency;
    var moa = function (c, v, max) { return node("Moa", { amountTypeCode: c, currencyCodeList: "ISO_4217" }, [txt("Amount", dec(v, 3, max || 3), 0, { currencyIdentifier: cur })]); };
    var partner = function (fn, idType, id, p, refs) {
      var addr = [txt("AdressDescription", p.street, 500), txt("CityName", p.city, 35)];
      if (clean(p.zip)) addr.push(txt("PostalCode", p.zip, 17));
      addr.push(txt("Country", idType === "I-04" ? p.country.toUpperCase() : "TN", 0, { codeList: "ISO_3166-1" }));
      var kids = [node("Nad", {}, [txt("PartnerIdentifier", id, 0, { type: idType }), txt("PartnerName", p.name, 200, { nameType: idType === "I-02" || idType === "I-03" ? "Physical" : "Qualification" }), node("PartnerAdresses", { lang: "fr" }, addr)])];
      refs.forEach(function (r) { kids.push(node("RffSection", {}, [txt("Reference", r[1], 200, { refID: r[0] })])); });
      return node("PartnerDetails", { functionCode: fn }, kids);
    };
    var credit = inv.type === "I-12", bgm = [txt("DocumentIdentifier", docNumber(inv.number), 70), txt("DocumentType", credit ? "Facture d'avoir" : "Facture", 0, { code: inv.type })];
    if (credit && clean(inv.origin)) bgm.push(node("DocumentReferences", {}, [node("DocumentReference", {}, [txt("Reference", docNumber(inv.origin), 200, { refID: "I-89" })])]));
    var dtm = [day(inv.date, "I-31")];
    if (inv.due) dtm.push(day(inv.due, "I-32"));

    var lins = inv.lines.map(function (l, i) {
      var kids = [txt("ItemIdentifier", i + 1), node("LinImd", { lang: "fr" }, [txt("ItemCode", "PROD"), txt("ItemDescription", l.desc, 500)]), node("LinQty", {}, [txt("Quantity", dec(+l.qty, 1, 5), 0, { measurementUnit: "UNIT" })]),
        node("LinTax", {}, [txt("TaxTypeName", "TVA", 0, { code: "I-1602" }), node("TaxDetails", {}, [txt("TaxRate", dec(+l.vat, 0, 2))])])];
      if (+l.disc > 0) kids.push(node("LinAlc", {}, [node("Alc", { allowanceCode: "I-151" }), node("Pcd", {}, [txt("Percentage", dec(+l.disc, 0, 2)), txt("PercentageBasis", dec(l.pu * l.qty, 3, 3))])]));
      kids.push(node("LinMoa", {}, [node("MoaDetails", {}, [moa("I-183", +l.pu, 5)]), node("MoaDetails", {}, [moa("I-171", T.lines[i])])]));
      return node("Lin", {}, kids);
    });

    var total = moa("I-180", T.ttc);
    total.k.push(txt("AmountDescription", amountWords(T.ttc, cur), 500, { lang: "fr" }));
    var tax = function (c, name, rate, base, amount) {
      return node("InvoiceTaxDetails", {}, [node("Tax", {}, [txt("TaxTypeName", name, 200, { code: c }), node("TaxDetails", {}, [txt("TaxRate", dec(rate, 0, 2))])])]
        .concat(base == null ? [] : [node("AmountDetails", {}, [moa("I-177", base)])], [node("AmountDetails", {}, [moa("I-178", amount)])]));
    };
    var taxes = T.taxes.map(function (g) { return tax("I-1602", "TVA", g.rate, g.base, g.amount); });
    if (inv.fodec) taxes.unshift(tax("I-162", "FODEC", 1, T.ht, T.fodec));
    if (T.stamp) taxes.push(tax("I-1601", "Droit de timbre", 0, null, T.stamp));
    var sum = function (m) { return node("AmountDetails", {}, [m]); };

    return node("TEIF", { controlingAgency: "TTN", version: VERSION }, [
      node("InvoiceHeader", {}, [txt("MessageSenderIdentifier", sid, 0, { type: "I-01" }), txt("MessageRecieverIdentifier", bid, 0, { type: B.type })]),
      node("InvoiceBody", {}, [
        node("Bgm", {}, bgm), node("Dtm", {}, dtm),
        node("PartnerSection", {}, [partner("I-62", "I-01", sid, S, []), partner("I-64", B.type, bid, B, [["I-81", bid]])]),
        node("LinSection", {}, lins),
        node("InvoiceMoa", {}, [sum(total), sum(moa("I-176", T.ht)), sum(moa("I-182", T.base)), sum(moa("I-181", round(T.tva + T.fodec, 3)))]),
        node("InvoiceTax", {}, taxes)
      ])
    ]);
  }
  // "note" is a sentence of the page saying that this is a trial: it is written in the file as a comment, so the file says it wherever it goes
  function xml(inv, note, pretty) {
    var nl = pretty ? "\n" : "";
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + (note ? "<!-- " + clean(note).replace(/-{2,}/g, "-").replace(/-$/, "") + " -->\n" : "") + write(tree(inv), pretty ? "" : null) + nl;
  }
  var fileName = function (inv) { return "TEIF_essai_" + (docNumber(inv.number).replace(/[^\w.\-]+/g, "_") || "facture") + ".xml"; };

  GD.teif = { VERSION: VERSION, RATES: RATES, page: page, clean: clean, num: num, dateIn: dateIn, mfIn: mfIn, idClean: idClean, mfKeyOk: mfKeyOk, blank: blank, read: read, rowsOf: rowsOf, totals: totals, check: check, words: words, amountWords: amountWords, xml: xml, fileName: fileName, decimals: decimals };
})();
