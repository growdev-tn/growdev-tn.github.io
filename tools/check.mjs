#!/usr/bin/env node
// GrowDev site checker — zero dependencies (Node 18+). Run after `node tools/build.mjs`; CI runs both before every deploy.
// It checks what search engines, AI assistants and visitors depend on: metadata, hreflang, structured data, FAQ parity,
// links and assets, CSP, sitemap / robots / llms.txt, the Tunisia-first signals, the first screen and the phone bar, the design rules of the stylesheet and size budgets.
// Usage: node tools/check.mjs [--site DIR]. Exit code 1 when anything fails; warnings do not fail the run.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { FAQ_COUNT, SERVICES, PROMISES, STORY, PLAN, shownClients, PRODUCT, productPath, productUrl, pageUrl, AI_SEARCH, AI_TRAINING, pagesOf, subPath, subUrl, SERVICE, TOOL, TUNISIA, crumbKey, serviceNameKey, priceList, priceCats, catKeys, catGroups, catFrom, planPoints, priceText, packPoints } from "./seo.mjs";
import { imageSize } from "./imgsize.mjs";
import { analyticsProblems, analyticsOf, analyticsAttrs, analyticsTextProblems, applyAnalyticsTexts, EVENT_NAMES } from "./analytics.mjs";
import heroText from "./hero-text.cjs";   // the words of a page's first screen: the same reader as tools/make-og.cjs, which writes them on the share image

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteArg = process.argv.indexOf("--site");
const SITE = siteArg > -1 ? path.resolve(process.argv[siteArg + 1]) : path.join(ROOT, "site"); // --site DIR: check another build (used to test the checker itself)
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "src/site.json"), "utf8"));
const origin = cfg.url;
const hostname = new URL(origin).hostname;
const PROFILES = cfg.profiles && typeof cfg.profiles === "object" ? cfg.profiles : {};   // the developer's public profiles (src/site.json); an empty one is left out of the page
const PAGES = pagesOf(cfg);   // the Odoo, Websites, Products, Contact and Legal pages (src/site.json "pages"); the build ignores anything that is not a list, so does the checker
const PRODUCTS = Array.isArray(cfg.products) ? cfg.products : [];   // the products with their own page (src/site.json); the build ignores anything that is not a list, so does the checker
const CLIENTS = Array.isArray(cfg.clients) ? cfg.clients : [];   // the clients (src/site.json); only those with "confirmed": true are shown. The build ignores anything that is not a list, so does the checker
const DICT = Object.fromEntries(cfg.langs.map((L) => [L.code, JSON.parse(fs.readFileSync(path.join(ROOT, "src/i18n", `${L.code}.json`), "utf8"))]));   // the three source dictionaries: the texts the pages are built from
const ANALYTICS_TEXT_PROBLEMS = analyticsTextProblems(DICT);
const ANALYTICS = analyticsOf(cfg);   // the self-hosted Umami of src/site.json "analytics", or null while the visit statistics are off
applyAnalyticsTexts(ANALYTICS, DICT);   // the same wording the build used (the "<key>.on" texts when the statistics are on)
const CSP_HOST = ANALYTICS ? " " + ANALYTICS.origin : "";
const EXPECT_CSP = `default-src 'self'; script-src 'self'${CSP_HOST}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'${CSP_HOST}; base-uri 'self'; form-action 'self'; object-src 'none'`;   // the statistics host is the only addition, and only while the statistics are on
// The statistics script is the one script that may come from another address (a subdomain of this site); every attribute must be exactly what tools/analytics.mjs writes.
const isAnalyticsScript = (el, a) => el === "script" && !!ANALYTICS && JSON.stringify(Object.entries(a)) === JSON.stringify(Object.entries(analyticsAttrs(ANALYTICS)));

// Budgets (gzip, per page). Generous on purpose: they exist to catch accidents, not to police every byte.
const BUDGET = { htmlKB: 45, cssKB: 22, jsKB: 30, ogKB: 200, logoKB: 40, logoMinPx: 200, titleMax: 60, titleMin: 20, descMax: 160, descMin: 70 };

const fails = [], warns = [];
let passed = 0;
function check(cond, msg, level = "fail") {
  if (cond) passed++;
  else (level === "warn" ? warns : fails).push(msg);
  return !!cond;
}
const read = (rel) => fs.readFileSync(path.join(SITE, rel), "utf8");
const has = (rel) => fs.existsSync(path.join(SITE, rel));
const gzKB = (buf) => zlib.gzipSync(buf, { level: 9 }).length / 1024;
const kb = (n) => n.toFixed(1) + " KB";

// ---------- small HTML helpers (the pages are generated, so their markup is predictable) ----------
const ENT = { "&amp;": "&", "&quot;": '"', "&lt;": "<", "&gt;": ">", "&#39;": "'", "&#x27;": "'", "&nbsp;": " " };
const decode = (s) => s.replace(/&(amp|quot|lt|gt|#39|#x27|nbsp);/g, (m) => ENT[m]);
const flat = (s) => s.replace(/[  \s]+/g, " ").trim();
const textOf = (s) => flat(decode(s.replace(/<[^>]+>/g, " ")));
const parseAttrs = (tag) => {
  const o = {}, body = tag.replace(/^<\w+/, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(/\s([^\s=]+)(?:="([^"]*)")?/g)) o[m[1]] = m[2] === undefined ? "" : decode(m[2]);
  return o;
};
const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
// Money. Since 18 Dec 2026 the owner publishes starting prices ("à partir de", before tax), written once in src/site.json "prices". Every amount
// on the site must be one of those approved figures: an invented amount, a typo or a forgotten old figure fails. Still no price in the structured data
// (no "offers", no price* key), and none on the Planifixator pages. An amount is a number written next to a currency (30 DT, 1 200 TND, €20, 20 $, 15 د.ت, 10 euros).
// A currency named without an amount stays fine ("quote in DT, € or $"). The unit must be a whole word, so "5 days" or "10 DAYS" is not "10 DA".
const CURRENCY = "DT|TND|DH|MAD|DA|DZD|EGP|XOF|EUR|USD|F\\s?CFA|[Dd]inars?|[Dd]irhams?|[Ee]uros?|[Dd]ollars?|[Pp]ounds?|€|\\$|د\\.ت|د\\.م|د\\.ج|ج\\.م|دينار|دينارًا|دولار|يورو|درهم|جنيه";
const AMOUNT = new RegExp(`(?<![\\p{L}\\p{N}])\\d[\\d\\s.,\\u00a0\\u202f]*\\s?(?:${CURRENCY})(?![\\p{L}\\p{N}])|[€$]\\s?\\d`, "u");
const amountIn = (s) => (AMOUNT.exec(s) || [])[0];
const PRICES = cfg.prices && cfg.prices.from && typeof cfg.prices.from === "object" ? cfg.prices.from : {};
const PLANS = cfg.prices && cfg.prices.plans && typeof cfg.prices.plans === "object" ? cfg.prices.plans : {};   // the monthly Odoo support plans (owner, 20 Dec 2026), also HT
const PACKS = priceList(cfg).flatMap((g) => Object.values(g.packs || {})).filter((n) => n !== null);   // the price list (owner, 28 Dec 2026), page /tarifs/, also HT
const APPROVED = new Set([...Object.values(PRICES), ...Object.values(PLANS), ...PACKS].map(String));
const AMOUNTS = new RegExp(AMOUNT.source, "gu");
const amountsIn = (s) => [...String(s).matchAll(AMOUNTS)].map((m) => m[0]);
const strayAmount = (s) => amountsIn(s).find((a) => !APPROVED.has(a.replace(/\D/g, "")));   // the first amount that is not an approved price
// The e-invoicing page (owner, 23 Dec 2026) quotes the fines of the law: 100 to 500 DT per paper invoice, at most 50 000 DT (loi de finances 2025, art. 71). They are not prices:
// they live in src/site.json "efacture.fines" with the date the rules were checked, and may appear only in the keys of that page (and in llms-full.txt, which copies them).
const EFA = cfg.efacture && typeof cfg.efacture === "object" ? cfg.efacture : {};
const FINES = new Set(Object.values(EFA.fines || {}).map(String));
const EFA_DICT = ((cfg.pages || []).find((p) => p && p.id === "efacture") || {}).dict;
const strayAmountOrFine = (s) => amountsIn(s).find((a) => { const n = a.replace(/\D/g, ""); return !APPROVED.has(n) && !FINES.has(n); });
const JARGON = /(?<![\w-])(ERP|API|SaaS|CRM|back-?end|front-?end|framework|stack|workflow|DevOps|CI\/CD|cron)(?![\w-])/i;   // words that visitors who do not work in IT do not read: hero, #commande, #methode, contact and #tunisie
const withoutCode = (html) => html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, " ");   // what a visitor reads and what attributes say; not scripts, styles or drawings
const PRICE_KEYS = /^(?:price\w*|lowPrice|highPrice|minPrice|maxPrice)$/;   // schema.org keys that would put a price into the structured data (price, priceRange, priceCurrency, priceSpecification, ...)
const idCache = new Map();
const pageIds = (rel) => { if (!idCache.has(rel)) idCache.set(rel, idsOf(read(rel))); return idCache.get(rel); };

// Resolve a reference found in `pageRel` to a file inside site/. Returns { external } or { file, hash }.
function resolveRef(pageRel, ref) {
  if (/^(mailto:|tel:|data:)/i.test(ref)) return { skip: true };
  let u;
  try { u = new URL(ref, origin + "/" + pageRel); } catch (e) { return { bad: true }; }
  if (u.origin !== origin) return { external: true, url: u.href };
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith("/")) p += "index.html";
  return { file: p.slice(1), hash: u.hash.slice(1) };
}

// Asset versions (see tools/build.mjs): every stylesheet, script and client logo is requested as "file?v=<first 8 hex digits of its SHA-256>", so a
// browser that cached the old file can never be paired with a new page. A missing or stale version is a failure: it means the build was not run.
const sha8 = (file) => crypto.createHash("sha256").update(fs.readFileSync(path.join(SITE, file))).digest("hex").slice(0, 8);
const VERSIONED = new RegExp(`^assets/(?:css/[\\w.-]+\\.css|js/[\\w.-]+\\.js|img/(?:clients${PRODUCTS.map((P) => "|" + P.id).join("")})/[\\w.-]+|media/[\\w.-]+)$`);   // + the pictures and the video of each product
function checkVersion(where, ref, r) {
  if (!r || !r.file || !VERSIONED.test(r.file) || !has(r.file)) return;
  const v = (/(?:^|&)v=([0-9a-f]+)(?:&|$)/.exec(ref.split("#")[0].split("?")[1] || "") || [])[1], now = sha8(r.file);
  check(v === now, `${where}: ${ref} ${v ? `carries the version ?v=${v} but the file now hashes to ${now}` : "has no ?v= version"}. Run node tools/build.mjs (it writes the versions that stop a browser from mixing a new page with an old cached file)`);
}

function jpegSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// The text of every JPEG comment (COM) segment before the image data. tools/make-og.cjs writes "GrowDev share image for <host>" there.
function jpegComments(b) {
  const out = [];
  if (b[0] !== 0xff || b[1] !== 0xd8) return out;
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const len = b.readUInt16BE(i + 2);
    if (b[i + 1] === 0xfe) out.push(b.subarray(i + 4, i + 2 + len).toString("latin1"));
    i += 2 + len;
  }
  return out;
}

// The share images a page points at (the orphans are reported at the end), and the check that an image of its own still says what its page says: tools/make-og.cjs
// writes a fingerprint of the first screen into the JPEG ("wording <fingerprint>"), and a page edited since then no longer matches it. A warning, not a failure: an edit to
// the first screen should not stop a deploy, but the image then shows the old words until npm run og (it needs Playwright) and the build have run again.
const ogUsed = new Set();
function checkWording(tag, ogRel, html) {
  const hero = heroText.readHero(html);
  if (!check(!!hero, `${tag} the first screen of the page (section.hero / section.phero) could not be read`)) return;
  const stamp = jpegComments(fs.readFileSync(path.join(SITE, ogRel))).find((c) => c.startsWith("wording "));
  check(stamp === `wording ${heroText.fingerprint(hero)}`, `${tag} ${ogRel} was made from other words than the first screen of the page says now. Run npm run og (it needs Playwright), then the build`, "warn");
}

// ---------- per-page checks ----------
const pages = [];
const seen = { title: new Map(), desc: new Map() };

function checkPage(L) {
  const rel = L.path === "/" ? "index.html" : L.path.slice(1) + "index.html";
  const tag = `[${L.code}]`;
  if (!check(has(rel), `${tag} ${rel} is missing`)) return;
  const html = read(rel);
  const head = html.slice(html.indexOf("<head"), html.indexOf("</head>"));
  const body = html.slice(html.indexOf("<body"));
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const links = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const meta = (k) => (metas.find((a) => a.name === k || a.property === k) || {}).content;
  const url = pageUrl(cfg, L.code);

  // document basics
  check(/^<!doctype html>/i.test(html), `${tag} missing <!doctype html>`);
  const htmlTag = parseAttrs(html.match(/<html\b[^>]*>/)[0]);
  check(htmlTag.lang === L.code, `${tag} <html lang> is "${htmlTag.lang}", expected "${L.code}"`);
  check(htmlTag.dir === L.dir, `${tag} <html dir> is "${htmlTag.dir}", expected "${L.dir}"`);
  check(metas.some((a) => a.charset), `${tag} missing <meta charset>`);
  check((meta("viewport") || "").includes("width=device-width"), `${tag} missing responsive viewport meta`);
  check(!!meta("theme-color"), `${tag} missing theme-color`, "warn");
  check(meta("robots") === undefined || !/noindex/i.test(meta("robots")), `${tag} page is set to noindex`);

  // title + description
  const title = textOf((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
  const desc = meta("description") || "";
  check(title.length >= BUDGET.titleMin && title.length <= BUDGET.titleMax, `${tag} title is ${title.length} characters (want ${BUDGET.titleMin}-${BUDGET.titleMax}): "${title}"`);
  check(desc.length >= BUDGET.descMin && desc.length <= BUDGET.descMax, `${tag} description is ${desc.length} characters (want ${BUDGET.descMin}-${BUDGET.descMax})`);
  check(/GrowDev/.test(title), `${tag} title does not contain the brand name`);
  seen.title.set(title, [...(seen.title.get(title) || []), L.code]);
  seen.desc.set(desc, [...(seen.desc.get(desc) || []), L.code]);
  check(/(Tunisie|Tunisia|تونس)/.test(title + " " + desc), `${tag} title/description do not mention Tunisia (Tunisia-first positioning)`);

  // canonical + hreflang
  const canon = links.filter((a) => a.rel === "canonical");
  check(canon.length === 1 && canon[0].href === url, `${tag} canonical should be exactly ${url} (found: ${canon.map((c) => c.href).join(", ") || "none"})`);
  const alts = links.filter((a) => a.rel === "alternate" && a.hreflang);
  const want = { ...Object.fromEntries(cfg.langs.map((l) => [l.code, pageUrl(cfg, l.code)])), "x-default": pageUrl(cfg, cfg.xDefault) };
  for (const [code, href] of Object.entries(want)) {
    const found = alts.filter((a) => a.hreflang === code);
    check(found.length === 1 && found[0].href === href, `${tag} hreflang="${code}" should point to ${href} (found: ${found.map((f) => f.href).join(", ") || "none"})`);
  }
  check(alts.length === Object.keys(want).length, `${tag} unexpected number of hreflang links (${alts.length})`);

  // Open Graph / Twitter
  check(meta("og:url") === url, `${tag} og:url should be ${url}`);
  check(meta("og:locale") === L.ogLocale, `${tag} og:locale should be ${L.ogLocale}`);
  check(flat(meta("og:title") || "") === title, `${tag} og:title differs from <title>`);
  check(flat(meta("og:description") || "") === flat(desc), `${tag} og:description differs from the meta description`);
  const alternates = metas.filter((a) => a.property === "og:locale:alternate").map((a) => a.content).sort().join(",");
  const wantAlt = cfg.langs.filter((o) => o.code !== L.code).map((o) => o.ogLocale).sort().join(",");
  check(alternates === wantAlt, `${tag} og:locale:alternate should be ${wantAlt} (found ${alternates})`);
  const og = meta("og:image") || "";
  check(og.startsWith(origin + "/"), `${tag} og:image must be an absolute URL on ${origin}`);
  check(meta("twitter:image") === og && meta("twitter:card") === "summary_large_image", `${tag} twitter card should reuse og:image with summary_large_image`);
  check(!!meta("og:image:alt") && meta("twitter:image:alt") === meta("og:image:alt"), `${tag} og/twitter image alt text missing`);
  const ogRel = og.replace(origin + "/", "");
  if (check(has(ogRel), `${tag} og:image file is missing: ${ogRel}`)) {
    const dim = jpegSize(path.join(SITE, ogRel));
    check(dim && dim.w === 1200 && dim.h === 630, `${tag} ${ogRel} should be a 1200x630 JPEG (found ${dim ? dim.w + "x" + dim.h : "not a JPEG"})`);
    const size = fs.statSync(path.join(SITE, ogRel)).size / 1024;
    check(size <= BUDGET.ogKB, `${tag} ${ogRel} is ${kb(size)} (budget ${BUDGET.ogKB} KB: heavier images are skipped by some chat apps)`, "warn");
    // The image prints the site's address. tools/make-og.cjs tags each JPEG with the host it was made for, so a stale image is caught here.
    check(jpegComments(fs.readFileSync(path.join(SITE, ogRel))).includes(`GrowDev share image for ${hostname}`), `${tag} ${ogRel} was not made for ${hostname}, so it prints another address. Run npm run og (it needs Playwright) after changing "url" in src/site.json, then run the build`);
    ogUsed.add(path.basename(ogRel));
    check(og === `${origin}/assets/img/og-${L.code}.jpg`, `${tag} og:image should be ${origin}/assets/img/og-${L.code}.jpg (found ${og}): the home page has the image og-<language>.jpg`);
    checkWording(tag, ogRel, html);
  }
  check(meta("geo.region") === "TN", `${tag} geo.region should be TN`);

  // headings: one h1, no skipped levels
  const heads = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  check(heads.filter((h) => h === 1).length === 1, `${tag} expected exactly one <h1>, found ${heads.filter((h) => h === 1).length}`);
  let prev = 0, skipped = false;
  for (const h of heads) { if (h > prev + 1) skipped = true; prev = h; }
  check(!skipped, `${tag} heading levels skip a level (outline: ${heads.join(" ")})`);

  // structured data
  const ldRaw = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  let ld = null;
  try { ld = JSON.parse(ldRaw); } catch (e) { /* reported below */ }
  if (check(ld && Array.isArray(ld["@graph"]), `${tag} JSON-LD is missing or invalid`)) {
    const graph = ld["@graph"], ids = new Set(graph.map((n) => n["@id"]));
    const types = (n) => [].concat(n["@type"]);
    const byType = (t) => graph.filter((n) => types(n).includes(t));
    check(byType("Organization").length === 1 && types(byType("Organization")[0]).includes("ProfessionalService"), `${tag} JSON-LD needs one Organization + ProfessionalService node`);
    check(byType("WebSite").length === 1 && byType("WebPage").length === 1 && byType("Person").length === 1, `${tag} JSON-LD needs WebSite, WebPage and Person (founder) nodes`);
    check(byType("Service").length === SERVICES.length, `${tag} JSON-LD should describe ${SERVICES.length} services (found ${byType("Service").length})`);
    // every {"@id": ...} reference must point at a node of the graph
    const dangling = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") {
        const k = Object.keys(v);
        if (k.length === 1 && k[0] === "@id") { if (!ids.has(v["@id"])) dangling.push(v["@id"]); } else Object.values(v).forEach(walk);
      }
    })(graph.map((n) => { const c = { ...n }; delete c["@id"]; return c; }));
    check(dangling.length === 0, `${tag} JSON-LD references unknown @id: ${[...new Set(dangling)].join(", ")}`);
    const org = byType("Organization")[0] || {};
    const area = JSON.stringify(org.areaServed || []);
    check(/Tunisia/.test(area) && /Africa/.test(area) && /Worldwide/.test(area), `${tag} areaServed should list Tunisia, Africa and Worldwide`);
    check(JSON.stringify(org.knowsLanguage) === JSON.stringify(cfg.langs.map((l) => l.code)), `${tag} knowsLanguage should list ${cfg.langs.map((l) => l.code).join(", ")}`);
    check((byType("WebPage")[0] || {}).inLanguage === L.code, `${tag} WebPage.inLanguage should be ${L.code}`);
    // each service points at an anchor that exists on this page
    const idsHere = idsOf(html);
    for (const s of byType("Service")) {
      const S = SERVICES.find((x) => String(s["@id"] || "").endsWith("#service-" + x.id)), spg = S && PAGES.find((p) => p.id === S.id);
      if (spg) check(s.url === subUrl(cfg, spg, L.code) && has(subPath(cfg, spg, L.code).slice(1) + "index.html"), `${tag} service "${s.name}" should link to its own page (${subUrl(cfg, spg, L.code)}), and that page must exist (found ${s.url})`);
      else { const hash = (s.url || "").split("#")[1]; check(s.url && s.url.startsWith(url) && idsHere.has(hash), `${tag} service "${s.name}" links to a missing anchor (${s.url})`); }
    }
    // FAQ: the structured data must say exactly what the page says
    const faq = byType("FAQPage")[0];
    const visible = [...body.matchAll(/<details class="qa"[^>]*>\s*<summary>\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<\/summary>\s*<div class="qa__a">([\s\S]*?)<\/div>\s*<\/details>/g)]
      .map((m) => ({ q: textOf(m[1]), a: textOf(m[2]) }));
    check(visible.length === FAQ_COUNT, `${tag} expected ${FAQ_COUNT} visible FAQ items, found ${visible.length}`);
    if (check(faq && faq.mainEntity && faq.mainEntity.length === visible.length, `${tag} FAQPage should list the same ${visible.length} questions as the page`)) {
      faq.mainEntity.forEach((q, i) => {
        check(flat(q.name) === visible[i].q, `${tag} FAQ question ${i + 1} differs between page and JSON-LD`);
        check(flat(q.acceptedAnswer.text) === visible[i].a, `${tag} FAQ answer ${i + 1} differs between page and JSON-LD`);
        check(!/<[a-z]/i.test(q.acceptedAnswer.text), `${tag} FAQ answer ${i + 1} contains HTML in JSON-LD`);
      });
    }
    check(visible.every((v) => /[?؟]$/.test(v.q)), `${tag} every FAQ heading should be phrased as a question (ends with ? or ؟)`, "warn");
    // answer-first: the first sentence says the answer in full, so a search snippet, a voice assistant or llms.txt can quote it on its own ("Yes." alone says nothing)
    visible.forEach((v, i) => {
      const lead = (v.a.match(/^.+?[.!?؟](\s|$)/) || [v.a])[0].trim();
      check(lead.split(/\s+/).length >= 5, `${tag} FAQ answer ${i + 1} should open with a sentence that answers on its own, not "${lead}": a snippet or an assistant may quote only that sentence`);
    });
    // no price key in the structured data (no "offers"); the FAQ answers it repeats may name only the approved starting prices of src/site.json
    const priced = [], amounts = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") { for (const [k, x] of Object.entries(v)) { if (PRICE_KEYS.test(k)) priced.push(k); walk(x); } return; }
      if (typeof v === "string" && strayAmount(v)) amounts.push(strayAmount(v));
    })(graph);
    check(priced.length === 0, `${tag} JSON-LD states a price (${[...new Set(priced)].join(", ")}): the starting prices are said in words (FAQ, service cards), never as "offers" or a price key`);
    check(amounts.length === 0, `${tag} JSON-LD contains an amount that is not an approved price ("${amounts[0]}"): the approved figures are in src/site.json "prices"`);
  }

  // no price anywhere on the page: not in the text, not in an attribute, not in a meta tag
  const money = strayAmount(decode(withoutCode(html)));
  check(!money, `${tag} the page states an amount that is not an approved price ("${money}"): only the starting prices of src/site.json "prices" may appear`);
  // answer-engine structure: the FAQ section (the questions are repeated in the structured data above)
  check(/<section[^>]*id="faq"/.test(body), `${tag} FAQ section #faq is missing`);

  // language switcher
  const sw = [...body.matchAll(/<a\b[^>]*data-lang="(\w+)"[^>]*>/g)].map((m) => parseAttrs(m[0]));
  check(sw.length === cfg.langs.length, `${tag} language switcher should have ${cfg.langs.length} links`);
  check(sw.filter((a) => a["aria-current"] === "page").map((a) => a["data-lang"]).join() === L.code, `${tag} language switcher should mark ${L.code} as the current page`);
  check(sw.every((a) => a.hreflang === a["data-lang"] && a.lang === a["data-lang"]), `${tag} language links need matching hreflang and lang attributes`);

  // links, images, scripts: everything local must exist; nothing may come from another host
  const refs = [];
  for (const m of html.matchAll(/<(a|link|script|img|source|iframe)\b[^>]*>/g)) {
    const a = parseAttrs(m[0]);
    const r = m[1] === "a" || m[1] === "link" ? a.href : a.src;
    if (r) refs.push({ el: m[1], ref: r, a });
  }
  for (const m of body.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const a = parseAttrs(`<${m[1]}${m[2]}>`);
    const named = textOf(m[3]) || a["aria-label"] || a.title || /<img[^>]*\salt="[^"]+"/.test(m[3]);
    check(named, `${tag} <${m[1]}> without an accessible name: ${m[0].slice(0, 90).replace(/\s+/g, " ")}`);
  }
  for (const { el, ref, a } of refs) {
    if (el === "link" && ["canonical", "alternate"].includes(a.rel)) continue; // metadata URLs are checked above
    const r = resolveRef(rel, ref);
    if (r.skip) continue;
    if (!check(!r.bad, `${tag} unparsable reference "${ref}"`)) continue;
    if (r.external) {
      if (isAnalyticsScript(el, a)) continue;   // checked in checkAnalytics()
      const resource = el !== "a" && !(el === "link" && a.rel === "preconnect");
      check(!resource, `${tag} <${el}> loads a resource from another host (${ref}); the CSP only allows this site`);
      continue;
    }
    if (!check(has(r.file), `${tag} <${el}> points to a missing file: ${ref}`)) continue;
    if (el === "link" || el === "script") checkVersion(tag, ref, r);
    if (r.hash && r.file.endsWith(".html")) check(pageIds(r.file).has(r.hash), `${tag} anchor #${r.hash} does not exist in ${r.file} (from ${ref})`);
  }
  for (const m of body.matchAll(/<img\b[^>]*>/g)) {
    const a = parseAttrs(m[0]);
    check("alt" in a, `${tag} <img> without alt: ${m[0].slice(0, 80)}`);
    check(a.width && a.height, `${tag} <img> without width/height (layout shift): ${a.src}`, "warn");
    // the attributes give the picture its shape before it loads; with a wrong ratio the picture is drawn stretched
    const ir = a.src ? resolveRef(rel, a.src) : {}, real = ir.file && has(ir.file) ? imageSize(path.join(SITE, ir.file)) : null;
    if (real && a.width && a.height) check(Math.abs(a.width / a.height / (real.w / real.h) - 1) <= 0.02, `${tag} <img src="${a.src}"> says ${a.width}x${a.height} but the file is ${real.w}x${real.h}: the picture would be stretched`);
  }

  // The home page, block by block (src/index.template.html, filled by tools/build.mjs): the first screen, the two services, one order followed from the shop
  // to the invoice, how we work, why GrowDev, the questions, the last call; then the phone bar, the header menu and the footer.
  {
    const D = DICT[L.code];
    const section = (id) => {
      const open = (body.match(new RegExp(`<section\\b[^>]*\\sid="${id}"[^>]*>`)) || [])[0];
      return open ? { open, html: body.slice(body.indexOf(open)).split("</section>")[0] } : null;
    };
    const ownHeading = (sec, name) => {
      const h2id = (sec.html.match(/<h2\b[^>]*\sid="([^"]+)"/) || [])[1];
      check(!!h2id && parseAttrs(sec.open)["aria-labelledby"] === h2id, `${tag} #${name} must be labelled by its own <h2> (aria-labelledby = the id of the heading)`);
    };
    const at = (id) => body.indexOf(`id="${id}"`);
    const count = (h, re) => (h.match(re) || []).length;
    const FULL_NAME = L.code === "ar" ? D["trust.name"] : cfg.founder;

    // 1. the first screen: one offer, one button, the proof that is true today
    const hero = (body.match(/<section\b[^>]*class="hero"[^>]*>[\s\S]*?<\/section>/) || [])[0] || "";
    if (check(!!hero, `${tag} the first screen (<section class="hero">) is missing`)) {
      check(parseAttrs(hero.match(/^<section\b[^>]*>/)[0])["aria-labelledby"] === "hero-title" && /<h1\b[^>]*\sid="hero-title"/.test(hero), `${tag} the first screen must be labelled by its own <h1 id="hero-title">`);
      const mains = [...hero.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => /\bbtn-primary\b/.test(a.class || ""));
      check(mains.length === 1 && mains[0].href === "#contact", `${tag} the first screen needs exactly one main button, and it must lead to #contact (found ${mains.map((a) => a.href).join(", ") || "none"}): one offer, one action`);
      check(/<a\b[^>]*\shref="#commande"/.test(hero), `${tag} the first screen should lead to #commande ("follow an order from the shop to the invoice")`);
      const stage = (hero.match(/<figure\b[^>]*class="stage"[^>]*>[\s\S]*?<\/figure>/) || [])[0] || "";
      check(/<div\b[^>]*class="stage__art"[^>]*\saria-hidden="true"/.test(stage) && /<figcaption\b[^>]*\sid="stage-cap"/.test(stage) && parseAttrs((stage.match(/^<figure\b[^>]*>/) || [""])[0])["aria-labelledby"] === "stage-cap", `${tag} the picture of the first screen is drawn art: .stage__art needs aria-hidden="true", and the figure needs a figcaption (#stage-cap) that says the same in words`);
      check(textOf((hero.match(/class="hero__lead"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "").length >= 60, `${tag} the first screen needs its lead sentence (.hero__lead)`);
      // under the button: the logos of the clients who agreed ("confirmed": true in src/site.json); with none, the first promise
      const want = shownClients(cfg);
      const logos = [...hero.matchAll(/<li\b[^>]*class="client"[^>]*>\s*(<img\b[^>]*>)\s*<\/li>/g)].map((m) => parseAttrs(m[1]));
      if (!want.length) check(logos.length === 0 && !/class="logos"/.test(body) && /<p class="proof proof--promise">/.test(hero), `${tag} no client has agreed yet ("confirmed": true in src/site.json), so no logo may be shown: the first screen shows the first promise instead (.proof--promise)`);
      else if (check(logos.length === want.length && !/class="proof proof--promise"/.test(hero), `${tag} the first screen shows ${logos.length} logo(s) but src/site.json has ${want.length} client(s) with "confirmed": true`)) want.forEach((c, i) => {
        const a = logos[i], n = `${tag} client "${c.name}"`, cr = resolveRef(rel, a.src || "");
        check(a.alt === c.name, `${n}: the logo's alt text is "${a.alt}"; it should be the client's name (the order must match src/site.json)`);
        if (check(!!cr.file && cr.file.startsWith("assets/img/clients/") && has(cr.file), `${n}: the logo file is missing or is not in assets/img/clients/ (${a.src})`)) {
          const real = imageSize(path.join(SITE, cr.file));
          if (check(!!real, `${n}: the size of ${cr.file} cannot be read (PNG, JPEG, WebP, GIF or SVG expected)`)) {
            check(+a.width === real.w && +a.height === real.h, `${n}: width/height are ${a.width}x${a.height} but ${cr.file} is ${real.w}x${real.h}: the logo would be stretched. Run node tools/build.mjs`);
            check(Math.max(real.w, real.h) >= BUDGET.logoMinPx, `${n}: ${cr.file} is only ${real.w}x${real.h} px; under ${BUDGET.logoMinPx} px on its longest side it looks soft on a retina screen`, "warn");
          }
          checkVersion(n, a.src, cr);
          check(fs.statSync(path.join(SITE, cr.file)).size / 1024 <= BUDGET.logoKB, `${n}: ${cr.file} is over ${BUDGET.logoKB} KB. Export it again as WebP`);
        }
        check(a.decoding === "async" && a.loading !== "lazy", `${n}: the logo is on the first screen: decoding="async", and no loading="lazy"`);
        const wantLang = c.lang && c.lang !== L.code ? c.lang : undefined;
        check(a.lang === wantLang, `${n}: lang is ${a.lang ? `"${a.lang}"` : "not set"} but ${wantLang ? `"${wantLang}"` : "no lang attribute"} is expected (a name written in another language than the page needs lang, so a screen reader pronounces it correctly)`);
      });
    }

    // 2 to 7. the blocks, in this order, each labelled by its own heading
    const order = ["services", "commande", "methode", "about", "faq", "contact"];
    for (const id of order) { const sec = section(id); if (check(!!sec, `${tag} the #${id} section is missing`)) ownHeading(sec, id); }
    check(body.indexOf('class="hero"') < at("services") && order.every((id, i) => i === 0 || at(id) > at(order[i - 1])), `${tag} section order should be: the first screen, ${order.map((i) => "#" + i).join(", ")}`);

    const svc = section("services");
    if (svc) {
      const cards = [...svc.html.matchAll(/<article\b[^>]*class="svc"[^>]*>[\s\S]*?<\/article>/g)].map((m) => m[0]);
      if (check(cards.length === SERVICES.length, `${tag} #services has ${cards.length} card(s); SERVICES in tools/seo.mjs lists ${SERVICES.length}`)) SERVICES.forEach((S, i) => {
        check(parseAttrs(cards[i].match(/^<article\b[^>]*>/)[0]).id === S.anchor, `${tag} service ${i + 1} should carry id="${S.anchor}" (the menu, the structured data and the product pages link to it)`);
        check(count(cards[i], /<li\b/g) === 3 && /<h3\b/.test(cards[i]), `${tag} service ${i + 1} needs a question as its title (<h3>) and exactly three key points`);
        check(count(cards[i], /<p class="svc__from"/g) === 1 && /<p class="svc__from"[^>]*>[^<]*\d[^<]*<\/p>\s*<a\b[^>]*class="btn/.test(cards[i]), `${tag} service ${i + 1} should say where its price starts (<p class="svc__from">, ${S.key}.from) right before its button`);
        const spg = PAGES.find((p) => p.id === S.id), sbtn = [...cards[i].matchAll(/<a\b[^>]*class="btn[^"]*"[^>]*>/g)].map((m) => parseAttrs(m[0])).pop() || {};
        check(spg ? resolveRef(rel, sbtn.href || "").file === subPath(cfg, spg, L.code).slice(1) + "index.html" : sbtn.href === "#contact", `${tag} service ${i + 1} must end with a button to its page (${spg ? spg.folder + "/" : "#contact"})`);
      });
    }
    // 2. the e-invoicing band (23 Dec 2026): under the three cards, one button to the e-invoicing page
    if (svc) {
      const band = (svc.html.match(/<div class="efa-band"[\s\S]*?<\/a>\s*<\/div>/) || [""])[0], efaPg = PAGES.find((p) => p.id === "efacture"), bb = parseAttrs((band.match(/<a\b[^>]*>/) || [""])[0]);
      check(!!band && !!efaPg && svc.html.indexOf(band) > svc.html.lastIndexOf('class="svc"') && resolveRef(rel, bb.href || "").file === subPath(cfg, efaPg, L.code).slice(1) + "index.html" && textOf(band).includes(D["svc.efacture.cta"]) && !amountIn(textOf(band)), `${tag} #services should show the e-invoicing band (<div class="efa-band">) under the three cards, with no amount and one button to the e-invoicing page saying svc.efacture.cta`);
      const essPg = PAGES.find((p) => p.kind === "tool"), tb = parseAttrs((band.match(/<a\b[^>]*>/g) || [])[1] || "");
      check((band.match(/<a\b/g) || []).length === (essPg ? 2 : 1) && (!essPg || (resolveRef(rel, tb.href || "").file === subPath(cfg, essPg, L.code).slice(1) + "index.html" && textOf(band).includes(D["svc.efacture.try"]))), `${tag} the e-invoicing band should have a second button to the trial page saying svc.efacture.try`);
    }
    // 2a. the monthly Odoo plans are on the price list (owner, 31 Dec 2026): the home page keeps one line under the e-invoicing band, with the lowest plan and a link to them, and no card
    if (svc) {
      const line = (svc.html.match(/<p class="plans-more" id="accompagnement"[\s\S]*?<\/p>/) || [""])[0], tarPg = PAGES.find((p) => p.kind === "prices"), la = parseAttrs((line.match(/<a\b[^>]*>/) || [""])[0]), lr = resolveRef(rel, la.href || "");
      check(!!line && svc.html.indexOf(line) > svc.html.indexOf('class="efa-band"') && textOf(line).includes(flat(D["plans.more"])) && textOf(line).includes(flat(D["plans.cta"])) && !!tarPg && lr.file === subPath(cfg, tarPg, L.code).slice(1) + "index.html" && lr.hash === "accompagnement", `${tag} #services should end with one line on the monthly Odoo packs (<p class="plans-more" id="accompagnement">: plans.more, plans.cta), leading to #accompagnement on the price list`);
      check(!/\sclass="tiers?\b/.test(body), `${tag} the home page shows a price card (class "tier"): since 31 Dec 2026 every price list is on the page /${tarPg ? tarPg.folder : "tarifs"}/`);
    }
    // 2b. Réalisations (src/site.json "cases", owner's facts of 19 Dec 2026): only confirmed cases of clients who agreed in writing, each saying who did the work
    {
      const CASES = Array.isArray(cfg.cases) ? cfg.cases : [], shownCases = CASES.filter((k) => k && k.confirmed === true);
      const cs = section("realisations");
      check(shownCases.length ? !!cs : !cs, `${tag} #realisations should be on the page exactly when src/site.json "cases" has a confirmed case (${shownCases.length} confirmed)`);
      if (cs) {
        ownHeading(cs, "realisations");
        check(at("realisations") > at("services") && at("realisations") < at("commande"), `${tag} #realisations sits right after #services and before #commande`);
        const arts = [...cs.html.matchAll(/<article class="case" id="case-(\w+)"[^>]*>([\s\S]*?)<\/article>/g)];
        check(JSON.stringify(arts.map((m) => m[1])) === JSON.stringify(shownCases.map((k) => k.id)), `${tag} #realisations should show the confirmed cases in the order of src/site.json (${shownCases.map((k) => k.id).join(", ")})`);
        const own = Array.isArray(cfg.ownWork) ? cfg.ownWork : [], all = [...shownCases, ...own], seen = [...cs.html.matchAll(/<article class="case[^"]*" id="case-(\w+)" data-kinds="([^"]*)"/g)].map((m) => `${m[1]}:${m[2]}`);
        check(JSON.stringify(seen) === JSON.stringify(all.map((k) => `${k.id}:${k.kinds.join(" ")}`)), `${tag} #realisations should show the cases then "ownWork", each with its "kinds" (found ${seen.join(", ")})`);
        const btns = [...cs.html.matchAll(/<button type="button" data-kind="(\w+)" aria-pressed="(\w+)">([^<]+)</g)], kinds = ["all", ...["web", "odoo", "app"].filter((x) => all.some((k) => k.kinds.includes(x)))];
        check(JSON.stringify(btns.map((m) => [m[1], m[2], m[3]])) === JSON.stringify(kinds.map((x, i) => [x, String(i === 0), D[`cases.k.${x}`]])), `${tag} #realisations needs one filter button per kind in use (${kinds.join(", ")}), "all" pressed first`);
        for (const k of shownCases) {
          const m = arts.find((x) => x[1] === k.id); if (!m) continue;
          const html = m[2], cl = (cfg.clients || []).find((c) => c.name === k.client), role = textOf((html.match(/<p class="case__role">([\s\S]*?)<\/p>/) || [])[1] || "");
          check(!!cl && cl.confirmed === true && html.includes(`assets/img/clients/${cl.logo}?v=`) && textOf((html.match(/<p class="case__client"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "") === k.client, `${tag} case ${k.id}: the client must be a confirmed client ("clients"), shown with its logo and its name`);
          check(count(html, /<li\b/g) === k.points && textOf((html.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || "") === D[`cases.${k.id}.t`], `${tag} case ${k.id}: a title (cases.${k.id}.t) and ${k.points} key points`);
          check(role === D[`cases.${k.id}.role`] && (k.at ? role.includes(k.at) : role.includes("GrowDev")), `${tag} case ${k.id}: the role line must say who did the work: ${k.at ? `name ${k.at}, the company it was done for` : "a GrowDev project"}`);
        }
      }
      const figure = Object.entries(D).find(([key, v]) => key.startsWith("cases.") && /[0-9\u0660-\u0669]/.test(v));
      check(!figure, `src/i18n/${L.code}.json: "${figure && figure[0]}" holds a figure. A case states no number (result, turnover, size) unless the client has agreed to it in writing; ask the owner, then change this rule`);
    }

    const story = section("commande");
    if (story) {
      const frames = story.html.split(/(?=<li\b[^>]*class="frame")/).slice(1);   // not a lazy match up to </li>: picture 4 holds a list of its own
      check(/<ol class="story"/.test(story.html) && frames.length === STORY.length, `${tag} #commande should be an ordered list (<ol class="story">) of ${STORY.length} pictures (found ${frames.length})`);
      frames.forEach((f, i) => check(/<div class="frame__art" aria-hidden="true">/.test(f) && /<h3\b[^>]*>[^<]+<\/h3>/.test(f) && /<p\b(?![^>]*frame__n)[^>]*>[^<]+<\/p>/.test(f), `${tag} picture ${i + 1} of #commande: the drawing must be aria-hidden="true", and a title and a sentence must say the same in words`));
      frames.forEach((f, i) => check(new RegExp(`<p class="frame__n" aria-hidden="true">${i + 1}</p>`).test(f), `${tag} picture ${i + 1} of #commande needs its number (<p class="frame__n" aria-hidden="true">${i + 1}</p>): the number sits on the line that runs along the steps`));
      check(/<div class="story__cta"[\s\S]*?\shref="#contact"/.test(story.html), `${tag} #commande should end with the quote button (to #contact)`);
      // the box that assets/js/story.js grows into a pinned stage on a wide, tall window: it holds the list and nothing else, and it exists once on the page
      check(count(body, /<[a-z]+\b[^>]*\sdata-story\b/g) === 1 && count(story.html, /<div class="story-box" data-story>\s*<ol class="story"/g) === 1 && /<\/ol>\s*<\/div>\s*<div class="story__cta"/.test(story.html), `${tag} #commande: the list of pictures must sit alone inside one <div class="story-box" data-story> (assets/js/story.js builds the pinned stage from it), followed by the quote button`);
    }
    const plan = section("methode");
    if (plan) {
      check(count(plan.html, /<li\b[^>]*class="plan__step"/g) === PLAN.length, `${tag} #methode should hold ${PLAN.length} steps`);
      const audit = (plan.html.match(/<div\b[^>]*class="audit"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "", odooPg = PAGES.find((p) => p.id === "odoo"), alink = parseAttrs((audit.match(/<a\b[^>]*>/) || [""])[0]), ar = resolveRef(rel, alink.href || "");
      check(textOf((audit.match(/<p\b[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "").length >= 60, `${tag} #methode needs its paid assessment line (.audit): it is the entry offer inside the plan`);
      check(!!odooPg && ar.file === subPath(cfg, odooPg, L.code).slice(1) + "index.html" && ar.hash === odooPg.xid && textOf(audit.replace(/<p\b[\s\S]*?<\/p>/, "")).length >= 6, `${tag} the .audit line should end with a link to the assessment on the Odoo page (#${odooPg && odooPg.xid})`);
    }
    const about = section("about");
    if (about) {
      const img = parseAttrs((about.html.match(/<img\b[^>]*class="trust__photo"[^>]*>/) || [""])[0]);
      const ir = resolveRef(rel, img.src || ""), real = ir.file && has(ir.file) ? imageSize(path.join(SITE, ir.file)) : null;
      check(!!real && +img.width === real.w && +img.height === real.h && (img.alt || "").length >= 10 && ir.file === "assets/img/founder.webp", `${tag} #about needs the founder's photo (assets/img/founder.webp) with its true width and height and an alt text`);
      check(textOf((about.html.match(/<figcaption>\s*<b\b[^>]*>([\s\S]*?)<\/b>/) || [])[1] || "") === FULL_NAME, `${tag} the name under the photo should be "${FULL_NAME}"`);
      const aboutLi = [...(about.html.match(/<figcaption>[\s\S]*?<\/figcaption>/) || [""])[0].matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
      check(PROFILES.linkedin ? aboutLi.length === 1 && aboutLi[0].href === PROFILES.linkedin && /\bme\b/.test(aboutLi[0].rel || "") && /\bnoopener\b/.test(aboutLi[0].rel || "") : aboutLi.length === 0, `${tag} #about shows the founder's LinkedIn link under his name only when "profiles.linkedin" is set (rel="me noopener")`);
      check(count(about.html, /<article class="pr[" ]/g) === PROMISES.length, `${tag} #about should hold ${PROMISES.length} promises`);
    }

    // 7. the last call: WhatsApp first, then e-mail, no form
    const con = section("contact");
    if (con) {
      const mails = [...con.html.matchAll(/<a\b[^>]*\shref="(mailto:[^"]+)"/g)].map((m) => decode(m[1])).filter((h) => h.includes("?subject="));
      check(mails.length === 1 && mails[0].startsWith(`mailto:${cfg.email}?subject=`) && /&body=[^&]{20,}/.test(mails[0]) && /(connu|heard about|عرفت)/i.test(decodeURIComponent(mails[0].split("&body=")[1] || "")), `${tag} #contact needs one mailto: link to ${cfg.email} with a subject and a guided body that asks how the visitor heard about GrowDev`);
      check(/<a\b[^>]*class="mail"[^>]*\shref="mailto:/.test(con.html), `${tag} #contact should also show the plain address (a.mail)`);
      if (cfg.whatsapp) check(/<a\b[^>]*class="btn btn-primary btn-lg"[^>]*\shref="https:\/\/wa\.me\//.test(con.html), `${tag} in #contact the main button is WhatsApp (the e-mail button is the second one)`);
    }
    check(!/<form\b|<textarea\b|<select\b/.test(body) && !/<input\b/.test(body), `${tag} the page has a form field: the site has no form, a visitor writes on WhatsApp or by e-mail`);
    const waLinks = [...html.matchAll(/href="(https:\/\/wa\.me\/[^"]*)"/g)].map((m) => decode(m[1]));
    if (cfg.whatsapp) check(waLinks.length === 5 && /<div class="hero__cta">[\s\S]*?href="https:\/\/wa\.me\//.test(html) && waLinks.every((h) => h.startsWith(`https://wa.me/${cfg.whatsapp}?text=`) && decodeURIComponent(h.split("?text=")[1]).length >= 30), `${tag} WhatsApp should be offered five times (the first screen, the last call, the phone bar, the footer, the round button), each link to wa.me/${cfg.whatsapp} with a ready first message (found ${waLinks.length})`);
    else check(waLinks.length === 0, `${tag} no WhatsApp link may appear while "whatsapp" is empty in src/site.json (found ${waLinks.length})`);

    // the phone bar: the two ways to start, fixed to the bottom of a small screen (the CSS shows it below the menu breakpoint)
    const quick = (body.match(/<div\b[^>]*class="quick"[^>]*>[\s\S]*?<\/div>\s*<\/div>/) || [])[0] || "";
    if (check(!!quick && count(body, /class="quick"/g) === 1, `${tag} the phone bar (<div class="quick">) must exist once, after the footer`)) {
      const qa = parseAttrs(quick.match(/^<div\b[^>]*>/)[0]);
      check(qa.role === "region" && (qa["aria-label"] || "").length >= 3, `${tag} the phone bar needs role="region" and an aria-label in the page's language`);
      check(/<a\b[^>]*class="btn btn-primary"[^>]*\shref="#contact"/.test(quick) && (cfg.whatsapp ? /\shref="https:\/\/wa\.me\//.test(quick) : true), `${tag} the phone bar holds the quote button (to #contact) and, when a number is set, the WhatsApp button`);
      check(body.indexOf("</footer>") < body.indexOf('class="quick"'), `${tag} the phone bar should come after the footer in the page`);
    }

    // the header menu and the footer
    const nav = (body.match(/<nav\b[^>]*id="menu"[\s\S]*?<\/nav>/) || [""])[0], foot = (body.match(/<footer\b[\s\S]*?<\/footer>/) || [""])[0];
    const navLinks = [...nav.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
    check(navLinks.length === 6 && ["odoo", "web", "mobile"].every((id) => { const p = PAGES.find((x) => x.id === id); return p && navLinks.some((a) => a.href && resolveRef(rel, a.href).file === subPath(cfg, p, L.code).slice(1) + "index.html"); }) && navLinks.some((a) => a.href && resolveRef(rel, a.href).file === subPath(cfg, pgOf("tarifs"), L.code).slice(1) + "index.html") && navLinks.some((a) => a.href === "#about") && navLinks.some((a) => /\bnav__cta\b/.test(a.class || "") && a.href === "#contact"), `${tag} the header menu should lead to the Odoo, Websites, Mobile and Prices pages, to #about, and end with the quote button (to #contact)`);
    for (const id of ["odoo", "web", "mobile", "wordpress", "transformation", "prixodoo", "efacture", "tarifs", "products", "contact", "legal"]) { const p = PAGES.find((x) => x.id === id); check(!!p && [...foot.matchAll(/<a\b[^>]*>/g)].some((m) => { const h = parseAttrs(m[0]).href; return h && resolveRef(rel, h).file === subPath(cfg, p, L.code).slice(1) + "index.html"; }), `${tag} the footer should link to the ${id} page`); }
    const hdrCta = [...body.slice(0, body.indexOf("</header>")).matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => /\bbtn-primary\b/.test(a.class || ""));
    check(hdrCta.length === 1 && hdrCta[0].href === "#contact", `${tag} the header holds one quote button, and it leads to #contact`);
    for (const a of ["about", "faq"]) check(new RegExp(`\\shref="#${a}"`).test(foot), `${tag} the footer should link to #${a}`);
    const ghLinks = [...foot.matchAll(/<a\b[^>]*\shref="(https:\/\/github\.com[^"]*)"/g)].map((m) => m[1]);
    check(PROFILES.github ? ghLinks.length === 1 && ghLinks[0] === PROFILES.github : ghLinks.length === 0, `${tag} the footer shows the GitHub link only when "profiles.github" is set in src/site.json`);
    const liLinks = [...foot.matchAll(/<a\b[^>]*\shref="(https:\/\/(?:www\.)?linkedin\.com[^"]*)"/g)].map((m) => m[1]);
    check(PROFILES.linkedin ? liLinks.length === 1 && liLinks[0] === PROFILES.linkedin : liLinks.length === 0, `${tag} the footer shows the LinkedIn link only when "profiles.linkedin" is set in src/site.json`);

    check(PROFILES.facebook ? foot.includes(`href="${PROFILES.facebook}"`) : !/facebook\.com/.test(foot), `${tag} the footer shows the Facebook page only when "profiles.facebook" is set`);

    // plain words where visitors who do not work in IT read first; nothing invented; the full name everywhere
    const plain = {
      "the hero lead": (hero.match(/class="hero__lead"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "",
      "#commande": story ? story.html : "",
      "#methode": plan ? plan.html : "",
      "the contact text": con ? con.html.replace(/<a class="mail"[\s\S]*?<\/a>/, "") : ""
    };
    for (const [where, text] of Object.entries(plain)) {
      const m = JARGON.exec(textOf(text));
      check(!m, `${tag} ${where} uses the jargon word "${m && m[1]}": visitors who do not work in IT read it first. Say what it does instead`);
    }
    const seenText = textOf(withoutCode(body));
    const invented = INVENTED.exec(seenText);
    check(!invented, `${tag} the page contains "${invented && invented[0]}": no rating, no count of users or downloads, no testimonial: nothing is published that was not given`);
    check(seenText.includes(FULL_NAME), `${tag} the founder's full name "${FULL_NAME}" is not on the page`);
    const lone = L.code === "ar" ? /عزيز/ : /\bAziz\b/;
    check(!lone.test(seenText.split(FULL_NAME).join(" ")), `${tag} the founder is named without his full name ("${FULL_NAME}"): write the full name everywhere`);
  }

  // form fields need a label
  const labelled = new Set([...body.matchAll(/<label\b[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]));
  const wrapped = [...body.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].map((m) => m[1]);
  for (const m of body.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
    const a = parseAttrs(m[0]);
    if (a.type === "hidden") continue;
    const inLabel = wrapped.some((w) => w.includes(m[0]));
    check(inLabel || (a.id && labelled.has(a.id)) || a["aria-label"] || a["aria-labelledby"], `${tag} form field without a label: ${m[0].slice(0, 80)}`);
  }

  // CSP + no inline code
  const csp = (metas.find((a) => a["http-equiv"] === "Content-Security-Policy") || {}).content || "";
  check(/script-src 'self'/.test(csp) && !/unsafe-eval/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp), `${tag} Content-Security-Policy meta is missing or too loose`);
  check(csp === EXPECT_CSP, `${tag} Content-Security-Policy should be exactly: ${EXPECT_CSP}`);
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/\ssrc=/.test(m[1]) && !/application\/ld\+json/.test(m[1]));
  check(inline.length === 0, `${tag} inline <script> found (blocked by the CSP)`);
  check(!/\son(click|load|error|mouse\w+|key\w+|focus|blur|change|submit)=/i.test(body), `${tag} inline event handler found (blocked by the CSP)`);
  check(!/\{\{|\}\}/.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")), `${tag} unreplaced {{placeholder}} left in the page`);

  // fonts: Arabic fonts only on the Arabic page
  const pre = links.filter((a) => a.rel === "preload" && a.as === "font").map((a) => path.basename(a.href));
  check(L.code === "ar" ? pre.some((f) => f.startsWith("plex-arabic")) : !pre.some((f) => f.startsWith("plex-arabic")), `${tag} Arabic font preload should be on the Arabic page only (found: ${pre.join(", ") || "none"})`);

  // each page loads its own language dictionary and no other
  check(html.includes(`dict-${L.code}.js`) && !cfg.langs.some((o) => o.code !== L.code && html.includes(`dict-${o.code}.js`)), `${tag} should load dict-${L.code}.js and no other language dictionary`);

  // weight
  const htmlGz = gzKB(Buffer.from(html));
  const css = refs.filter((r) => r.el === "link" && r.a.rel === "stylesheet").map((r) => resolveRef(rel, r.ref).file).filter(Boolean);
  const js = refs.filter((r) => r.el === "script").map((r) => resolveRef(rel, r.ref).file).filter(Boolean);
  const cssGz = css.reduce((n, f) => n + (has(f) ? gzKB(fs.readFileSync(path.join(SITE, f))) : 0), 0);
  const jsGz = js.reduce((n, f) => n + (has(f) ? gzKB(fs.readFileSync(path.join(SITE, f))) : 0), 0);
  check(htmlGz <= BUDGET.htmlKB, `${tag} HTML is ${kb(htmlGz)} gzipped (budget ${BUDGET.htmlKB} KB)`);
  check(cssGz <= BUDGET.cssKB, `${tag} CSS is ${kb(cssGz)} gzipped (budget ${BUDGET.cssKB} KB)`);
  check(jsGz <= BUDGET.jsKB, `${tag} JavaScript is ${kb(jsGz)} gzipped (budget ${BUDGET.jsKB} KB)`);
  pages.push({ code: L.code, rel, htmlGz, cssGz, jsGz, scripts: js.length, title: title.length, desc: desc.length });
}

// ---------- products: the animation, the home card and the product pages ----------
// Each product in src/site.json ("products") has a card in #produits on the home page and one page per language (tools/build.mjs, src/product.template.html).
// These rules keep the promises made there: nothing is invented (no price, no "free", no rating, no download count), the video never starts by itself
// without a way to stop it, every language says the same things, and the structured data says what the page says.
const productSeen = { title: new Map(), desc: new Map(), label: new Map() };
const pRel = (P, code) => productPath(cfg, P, code).slice(1) + "index.html";
const WORD = (src) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, "iu");
// Words that put a price or a licence on the product. Until the price and the licence are confirmed, the page says neither "free" nor an amount.
const PRICE_WORDS = {
  en: WORD("free|freeware|gratis|price[sd]?|pricing|paid|premium|subscription|trial|discount|licen[sc]e[sd]?|open[- ]source"),
  fr: WORD("gratuit\\w*|gratis|prix|tarif\\w*|payant\\w*|abonnement|essai|remise|licence|open[- ]source"),
  ar: /مجاني|مجانا|مجانًا|بالمجان|سعر|أسعار|اشتراك|مدفوع|ترخيص|رخصة|مفتوح المصدر/
};
// Words that promise a health result. The product is a reminder, not a medical device: only its disclaimer (keys v7, q3, a3) may name health or medicine.
const HEALTH_WORDS = {
  en: WORD("cure[sd]?|heal(?:s|ed|ing|th|thy)?|treat(?:s|ed|ing|ment)?|therap\\w+|prevent(?:s|ed|ing|ion)?|relie(?:f|ve[sd]?)|pains?|posture|injur\\w+|disease\\w*|diagnos\\w+|clinical\\w*|proven|medical|medicine|doctors?"),
  fr: WORD("guéri\\w*|guérison|soign\\w*|thérap\\w*|prévenir|prévention|soulag\\w*|douleurs?|posture|blessure\\w*|maladies?|diagnostic\\w*|clinique\\w*|prouvé\\w*|santé|médic\\w*|médecin\\w*"),
  ar: /علاج|يعالج|شفاء|يشفي|يمنع|وقاية|يخفف|ألم|آلام|أمراض|مرض|تشخيص|سريري|مثبت|الصحة|طبيًا|طبية|طبيب|أطباء/
};
// Figures nobody gave us: stars, ratings, download counts, user counts, testimonials.
const INVENTED = /★|⭐|(?<![\p{L}\p{N}])\d[\d.,\s]*\+?\s*(?:users|utilisateurs|downloads|téléchargements|stars|étoiles|reviews|avis|مستخدم|تنزيل|نجمة|تقييم)(?![\p{L}\p{N}])|(?:rated|noté)\s+\d|testimonials?|témoignages?|شهادات العملاء/iu;
const DISCLAIMER = ["v7", "q3", "a3"];

// The animation: <figure class="pmedia"> holding a <video> and its Pause / Play button (assets/js/media.js). Used by the home card and by the product page.
function checkMedia(tag, rel, scope, html, P, L) {
  const fig = (scope.match(/<figure\b[^>]*class="pmedia"[^>]*>[\s\S]*?<\/figure>/) || [])[0];
  if (!check(!!fig, `${tag} the ${P.name} animation (<figure class="pmedia">) is missing`)) return;
  const v = parseAttrs((fig.match(/<video\b[^>]*>/) || [""])[0]);
  check(["muted", "loop", "playsinline"].every((k) => k in v), `${tag} the ${P.name} <video> needs muted, loop and playsinline (without them a phone refuses to play it, or opens it full screen)`);
  check(!("autoplay" in v) && !("controls" in v), `${tag} the ${P.name} <video> must not carry autoplay or controls: assets/js/media.js starts it only while it is on screen and only if the visitor allows motion, and the page draws its own Pause / Play button`);
  check(v.preload === "none", `${tag} the ${P.name} <video> needs preload="none": nothing is downloaded until the visitor can see it`);
  const pr = resolveRef(rel, v.poster || "");
  if (check(!!pr.file && pr.file.startsWith(`assets/img/${P.id}/`) && has(pr.file), `${tag} the ${P.name} video has no poster inside assets/img/${P.id}/ (found ${v.poster || "none"}): the poster is what stays on screen with reduced motion, with the data saver and before the video loads`)) {
    checkVersion(tag, v.poster, pr);
    const real = imageSize(path.join(SITE, pr.file));
    check(!!real && +v.width === real.w && +v.height === real.h, `${tag} the ${P.name} <video> says ${v.width}x${v.height} but its poster is ${real ? real.w + "x" + real.h : "unreadable"}: the box would jump or stretch. Run node tools/build.mjs`);
  }
  check((v["aria-label"] || "").trim().length >= 30, `${tag} the ${P.name} <video> needs an aria-label that describes what it shows (at least 30 characters): there is no sound and no caption`);
  const lbl = (v["aria-label"] || "").trim();
  productSeen.label.set(lbl, new Set([...(productSeen.label.get(lbl) || []), L.code]));   // the same text may repeat on the home card and on the page of one language, never across languages
  const srcs = [...fig.matchAll(/<source\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const wantFiles = (P.media && P.media.video) || [];
  if (check(srcs.length === wantFiles.length && srcs.length > 0, `${tag} the ${P.name} <video> should list ${wantFiles.length} <source> (${wantFiles.join(", ")}); found ${srcs.length}`)) srcs.forEach((s, i) => {
    const r = resolveRef(rel, s.src || "");
    check(!!r.file && r.file === `assets/media/${wantFiles[i]}` && has(r.file), `${tag} <source> ${i + 1} of ${P.name} should be assets/media/${wantFiles[i]} (found ${s.src})`);
    check(s.type === (wantFiles[i].endsWith(".webm") ? "video/webm" : "video/mp4"), `${tag} <source src="${s.src}"> has the wrong type (${s.type}); the browser picks a file by it`);
    if (r.file && has(r.file)) {
      checkVersion(tag, s.src, r);
      check(fs.statSync(path.join(SITE, r.file)).size / 1024 <= 400, `${tag} ${r.file} is ${kb(fs.statSync(path.join(SITE, r.file)).size / 1024)}: keep an animation under 400 KB`, "warn");
    }
  });
  const btn = (fig.match(/<button\b[^>]*>[\s\S]*?<\/button>/) || [""])[0], b = parseAttrs((btn.match(/^<button\b[^>]*>/) || [""])[0]);
  check(b.type === "button" && /\bpmedia__btn\b/.test(b.class || ""), `${tag} the ${P.name} animation needs its Pause / Play button (<button type="button" class="pmedia__btn">): a moving picture must be stoppable (WCAG 2.2.2)`);
  check(!!b["data-pause"] && !!b["data-play"] && b["data-pause"] !== b["data-play"] && b["aria-label"] === b["data-pause"], `${tag} the ${P.name} Pause / Play button needs two different labels (data-pause, data-play) and starts as Pause: its aria-label must equal data-pause`);
  const svgs = btn.match(/<svg\b[^>]*>/g) || [];
  check(svgs.length > 0 && svgs.every((x) => /\saria-hidden="true"/.test(x)), `${tag} the icons inside the ${P.name} Pause / Play button must be aria-hidden="true"`);
  for (const id of ["i-pause", "i-play"]) check(new RegExp(`<symbol\\b[^>]*\\sid="${id}"`).test(html), `${tag} the animation button uses #${id}, which is missing from the SVG sprite`);
  check(!/\sdata-reveal\b/.test((fig.match(/^<figure\b[^>]*>/) || [""])[0]), `${tag} the animation figure carries data-reveal: the reveal moves it with a transform`, "warn");
}

// One product page in one language.
function checkProduct(P, L) {
  const rel = pRel(P, L.code), tag = `[${L.code}/${P.id}]`, dk = (s) => `${P.dict}.${s}`;
  if (!check(has(rel), `${tag} ${rel} is missing. Run node tools/build.mjs`)) return;
  const html = read(rel), url = productUrl(cfg, P, L.code), homeUrl = pageUrl(cfg, L.code);
  const head = html.slice(html.indexOf("<head"), html.indexOf("</head>")), body = html.slice(html.indexOf("<body"));
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => parseAttrs(m[0])), links = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const meta = (k) => (metas.find((a) => a.name === k || a.property === k) || {}).content;
  const D = DICT[L.code];

  // document basics, title, description, canonical, hreflang, Open Graph
  check(/^<!doctype html>/i.test(html), `${tag} missing <!doctype html>`);
  const htmlTag = parseAttrs(html.match(/<html\b[^>]*>/)[0]);
  check(htmlTag.lang === L.code && htmlTag.dir === L.dir, `${tag} <html lang dir> are "${htmlTag.lang}" "${htmlTag.dir}", expected "${L.code}" "${L.dir}"`);
  check(metas.some((a) => a.charset) && (meta("viewport") || "").includes("width=device-width"), `${tag} charset or responsive viewport meta missing`);
  check(meta("robots") === undefined || !/noindex/i.test(meta("robots")), `${tag} page is set to noindex`);
  const title = textOf((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ""), desc = meta("description") || "";
  check(title.length >= BUDGET.titleMin && title.length <= BUDGET.titleMax, `${tag} title is ${title.length} characters (want ${BUDGET.titleMin}-${BUDGET.titleMax}): "${title}"`);
  check(desc.length >= BUDGET.descMin && desc.length <= BUDGET.descMax, `${tag} description is ${desc.length} characters (want ${BUDGET.descMin}-${BUDGET.descMax})`);
  check(/GrowDev/.test(title) && title.includes(P.name), `${tag} the title should name the product (${P.name}) and the brand (GrowDev)`);
  check(desc.includes(P.name) || /Windows/.test(desc), `${tag} the description should name the product or its system`, "warn");
  productSeen.title.set(title, [...(productSeen.title.get(title) || []), tag]);
  productSeen.desc.set(desc, [...(productSeen.desc.get(desc) || []), tag]);
  const canon = links.filter((a) => a.rel === "canonical");
  check(canon.length === 1 && canon[0].href === url, `${tag} canonical should be exactly ${url} (found: ${canon.map((c) => c.href).join(", ") || "none"})`);
  const alts = links.filter((a) => a.rel === "alternate" && a.hreflang);
  const want = { ...Object.fromEntries(cfg.langs.map((l) => [l.code, productUrl(cfg, P, l.code)])), "x-default": productUrl(cfg, P, cfg.xDefault) };
  for (const [code, href] of Object.entries(want)) {
    const found = alts.filter((a) => a.hreflang === code);
    check(found.length === 1 && found[0].href === href, `${tag} hreflang="${code}" should point to ${href} (found: ${found.map((f) => f.href).join(", ") || "none"})`);
  }
  check(alts.length === Object.keys(want).length, `${tag} unexpected number of hreflang links (${alts.length})`);
  check(meta("og:url") === url && meta("og:locale") === L.ogLocale, `${tag} og:url / og:locale should be ${url} / ${L.ogLocale}`);
  check(flat(meta("og:title") || "") === title && flat(meta("og:description") || "") === flat(desc), `${tag} og:title / og:description differ from <title> / the meta description`);
  check(metas.filter((a) => a.property === "og:locale:alternate").map((a) => a.content).sort().join() === cfg.langs.filter((o) => o.code !== L.code).map((o) => o.ogLocale).sort().join(), `${tag} og:locale:alternate should list the other two languages`);
  const og = meta("og:image") || "", wantOg = `${origin}/assets/img/og-${P.id}-${L.code}.jpg`;
  check(og === wantOg, `${tag} og:image should be ${wantOg} (found ${og}): each product page has its own share image (npm run og)`);
  check(meta("twitter:image") === og && meta("twitter:card") === "summary_large_image" && !!meta("og:image:alt") && meta("twitter:image:alt") === meta("og:image:alt"), `${tag} the twitter card should reuse og:image (summary_large_image) with the same alt text`);
  const ogRel = og.replace(origin + "/", "");
  if (check(has(ogRel), `${tag} og:image file is missing: ${ogRel}`)) {
    const dim = jpegSize(path.join(SITE, ogRel));
    check(dim && dim.w === 1200 && dim.h === 630, `${tag} ${ogRel} should be a 1200x630 JPEG (found ${dim ? dim.w + "x" + dim.h : "not a JPEG"})`);
    check(fs.statSync(path.join(SITE, ogRel)).size / 1024 <= BUDGET.ogKB, `${tag} ${ogRel} is over ${BUDGET.ogKB} KB`, "warn");
    check(jpegComments(fs.readFileSync(path.join(SITE, ogRel))).includes(`GrowDev share image for ${hostname}`), `${tag} ${ogRel} was not made for ${hostname}. Run npm run og, then the build`);
    ogUsed.add(path.basename(ogRel));
    checkWording(tag, ogRel, html);
  }

  // headings: one h1 that names the product, no skipped level; the sections a visitor expects, each labelled by its own <h2>
  const heads = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  check(heads.filter((h) => h === 1).length === 1, `${tag} expected exactly one <h1>, found ${heads.filter((h) => h === 1).length}`);
  let prev = 0, skipped = false;
  for (const h of heads) { if (h > prev + 1) skipped = true; prev = h; }
  check(!skipped, `${tag} heading levels skip a level (outline: ${heads.join(" ")})`);
  check(textOf((body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "").includes(P.name), `${tag} the <h1> should name the product`);
  // a name written in Latin letters inside Arabic text carries lang="en", so a screen reader pronounces it correctly (as the technology names and the preset names do)
  if (L.code === "ar") {
    const latin = new RegExp(`<(?:em|span|b|strong|h3)\\b[^>]*\\slang="en"[^>]*>\\s*${P.name}\\s*</`);
    check(latin.test((body.match(/<h1\b[\s\S]*?<\/h1>/) || [""])[0]), `${tag} the product name in the <h1> needs lang="en" on the Arabic page (e.g. <em lang="en">${P.name}</em> in the dictionary)`);
    check(latin.test((body.match(/<nav class="crumbs"[\s\S]*?<\/nav>/) || [""])[0]), `${tag} the product name in the breadcrumb needs lang="en" on the Arabic page`);
  }
  const ids = idsOf(html);
  const sec = (id) => { const o = (body.match(new RegExp(`<section\\b[^>]*\\sid="${id}"[^>]*>`)) || [])[0]; return o ? { open: o, html: body.slice(body.indexOf(o)).split("</section>")[0] } : null; };
  const order = ["comment", "pourquoi", "fonctions", "pour-qui", "telecharger", "faq", "sur-mesure"];
  for (const id of order) {
    const s = sec(id);
    if (!check(!!s, `${tag} the #${id} section is missing`)) continue;
    const h2 = (s.html.match(/<h2\b[^>]*\sid="([^"]+)"/) || [])[1];
    check(!!h2 && parseAttrs(s.open)["aria-labelledby"] === h2, `${tag} #${id} must be labelled by its own <h2> (aria-labelledby = the id of the heading)`);
  }
  check(order.every((id, i) => i === 0 || body.indexOf(`id="${id}"`) > body.indexOf(`id="${order[i - 1]}"`)), `${tag} section order should be: ${order.join(", ")}`);
  const count = (id, re) => ((sec(id) || { html: "" }).html.match(re) || []).length;
  check(count("comment", /<li class="how__step"/g) === PRODUCT.steps.length, `${tag} #comment should hold ${PRODUCT.steps.length} steps`);
  check(count("pourquoi", /<article class="pledge"/g) === PRODUCT.why.length, `${tag} #pourquoi should hold ${PRODUCT.why.length} reasons`);
  check(count("fonctions", /<article class="fcard"/g) === PRODUCT.features.length, `${tag} #fonctions should hold ${PRODUCT.features.length} features`);
  check(count("pour-qui", /<article class="fcard"/g) === PRODUCT.who.length, `${tag} #pour-qui should hold ${PRODUCT.who.length} audiences`);
  check(count("telecharger", /<dt\b/g) === PRODUCT.facts.length, `${tag} the facts block in #telecharger should hold ${PRODUCT.facts.length} lines`);

  // the animation, the screenshots and every other picture
  checkMedia(tag, rel, (sec("comment") ? body.slice(0, body.indexOf('id="comment"')) : body), html, P, L);
  const shotImgs = [...((sec("fonctions") || { html: "" }).html.match(/<ul class="shots">[\s\S]*?<\/ul>/) || [""])[0].matchAll(/<img\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  if (check(shotImgs.length === (P.screens || []).length, `${tag} the screenshots should be the ${(P.screens || []).length} listed in src/site.json (found ${shotImgs.length})`)) (P.screens || []).forEach((s, i) => {
    const r = resolveRef(rel, shotImgs[i].src || "");
    check(r.file === `assets/img/${P.id}/${s.file}`, `${tag} screenshot ${i + 1} should be assets/img/${P.id}/${s.file} (found ${shotImgs[i].src})`);
    check((shotImgs[i].alt || "").length >= 40, `${tag} screenshot ${i + 1} needs an alt text that says what the window shows (at least 40 characters)`);
    check(shotImgs[i].loading === "lazy" && shotImgs[i].decoding === "async", `${tag} screenshot ${i + 1} sits below the first screen: loading="lazy" decoding="async"`);
  });
  for (const m of body.matchAll(/<img\b[^>]*>/g)) {
    const a = parseAttrs(m[0]), ir = a.src ? resolveRef(rel, a.src) : {};
    check("alt" in a, `${tag} <img> without alt: ${m[0].slice(0, 80)}`);
    check(a.width && a.height, `${tag} <img> without width/height (layout shift): ${a.src}`);
    const real = ir.file && has(ir.file) ? imageSize(path.join(SITE, ir.file)) : null;
    if (real && a.width && a.height) check(Math.abs(a.width / a.height / (real.w / real.h) - 1) <= 0.02, `${tag} <img src="${a.src}"> says ${a.width}x${a.height} but the file is ${real.w}x${real.h}: the picture would be stretched`);
    if (ir.file && /^assets\/img\/(?:clients|tech)\//.test(ir.file) === false && /^assets\/img\/(?!emblem)/.test(ir.file) && has(ir.file)) checkVersion(tag, a.src, ir);
  }
  if (P.tray) {
    const t = [...body.matchAll(/<img\b[^>]*class="fcard__img"[^>]*>/g)].map((m) => parseAttrs(m[0]));
    check(t.length === 1 && resolveRef(rel, t[0].src || "").file === `assets/img/${P.id}/${P.tray.file}` && (t[0].alt || "").length >= 30, `${tag} the icon-menu picture (${P.tray.file}) should appear once, with a descriptive alt text`);
  }

  // the facts and the preset table come from the configuration, not from the copy
  const dd = [...((sec("telecharger") || { html: "" }).html.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>/g) || [])].map((x) => textOf(x));
  check(dd[0] === P.version, `${tag} the first fact should be the version ${P.version} (found "${dd[0]}")`);
  check((D[dk("v2")] || "").includes(P.os.replace(/ \d+$/, "")) && /\b11\b/.test(D[dk("v2")] || "") === /\b11\b/.test(P.os), `${tag} ${dk("v2")} ("${D[dk("v2")]}") should name the system ${P.os}`);
  check(textOf((body.match(/<ul class="phero__note">([\s\S]*?)<\/ul>/) || [])[1] || "").includes(`v${P.version}`) && textOf((body.match(/<ul class="phero__note">([\s\S]*?)<\/ul>/) || [])[1] || "").includes(P.os), `${tag} the line under the hero buttons should show v${P.version} and ${P.os}`);
  const rows = [...((body.match(/<table class="ptable">[\s\S]*?<\/table>/) || [""])[0].matchAll(/<tr><th scope="row"[^>]*>([^<]*)<\/th><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g))].map((m) => ({ name: m[1].trim(), work: parseInt(m[2].replace(/\D+/g, ""), 10), rest: parseInt(m[3].replace(/\D+/g, ""), 10) }));
  check(JSON.stringify(rows) === JSON.stringify(P.presets), `${tag} the routine table should list the presets of src/site.json, in order (name, work, rest)`);
  check(rows.length === 9 && D[dk("f1.p")] !== undefined, `${tag} the table should list nine routines (the copy says "nine")`, "warn");

  // links: everything local exists; an in-page anchor exists; the download link is the one real address; the quote button leads to the services and the contact form
  const refs = [];
  for (const m of html.matchAll(/<(a|link|script|img|source)\b[^>]*>/g)) { const a = parseAttrs(m[0]), r = m[1] === "a" || m[1] === "link" ? a.href : a.src; if (r) refs.push({ el: m[1], ref: r, a }); }
  for (const { el, ref, a } of refs) {
    if (el === "link" && ["canonical", "alternate"].includes(a.rel)) continue;
    const r = resolveRef(rel, ref);
    if (r.skip) continue;
    if (!check(!r.bad, `${tag} unparsable reference "${ref}"`)) continue;
    if (r.external) { if (isAnalyticsScript(el, a)) continue; check(el === "a" || (el === "link" && a.rel === "preconnect"), `${tag} <${el}> loads a resource from another host (${ref}); the CSP only allows this site`); continue; }
    if (!check(has(r.file), `${tag} <${el}> points to a missing file: ${ref}`)) continue;
    if (el === "link" || el === "script") checkVersion(tag, ref, r);
    if (r.hash && r.file.endsWith(".html")) check(pageIds(r.file).has(r.hash), `${tag} anchor #${r.hash} does not exist in ${r.file} (from ${ref})`);
  }
  for (const m of body.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const a = parseAttrs(`<${m[1]}${m[2]}>`);
    check(textOf(m[3]) || a["aria-label"] || a.title || /<img[^>]*\salt="[^"]+"/.test(m[3]), `${tag} <${m[1]}> without an accessible name: ${m[0].slice(0, 90).replace(/\s+/g, " ")}`);
  }
  const hrefs = [...body.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const mainHtml = body.slice(body.indexOf("<main"), body.indexOf("</main>"));   // the footer has the developer's GitHub profile; the page itself sends visitors to one other address
  const ext = [...mainHtml.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => /^https?:/.test(a.href || ""));
  check(ext.length === 1 && ext[0].href === P.download.url && /\bnoopener\b/.test(ext[0].rel || ""), `${tag} the page should link to exactly one other site, the download address ${P.download.url} (rel="noopener"); found ${ext.map((a) => a.href).join(", ") || "none"}`);
  check(hrefs.some((a) => a.href === "#telecharger" && /btn-primary/.test(a.class || "")), `${tag} the hero's main button should lead to #telecharger (the Windows warning and the unzip step are read before the file)`);
  for (const id of ["contact", "web", "odoo"]) {
    const p = PAGES.find((x) => x.id === id);
    check(!!p && hrefs.some((h) => h.href && resolveRef(rel, h.href).file === subPath(cfg, p, L.code).slice(1) + "index.html"), `${tag} the page should link to the ${id} page (the "custom tool" panel leads to the contact, websites and Odoo pages)`);
  }
  const pnav = (body.match(/<nav\b[^>]*id="menu"[\s\S]*?<\/nav>/) || [""])[0], pnavLinks = [...pnav.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])), cpg = PAGES.find((x) => x.id === "contact");
  check(pnavLinks.length === 6 && ["odoo", "web", "mobile"].every((id) => { const p = PAGES.find((x) => x.id === id); return p && pnavLinks.some((a) => a.href && resolveRef(rel, a.href).file === subPath(cfg, p, L.code).slice(1) + "index.html"); }) && pnavLinks.some((a) => a.href && resolveRef(rel, a.href).file === subPath(cfg, pgOf("tarifs"), L.code).slice(1) + "index.html") && pnavLinks.some((a) => /\bnav__cta\b/.test(a.class || "") && !!cpg && resolveRef(rel, a.href || "").file === subPath(cfg, cpg, L.code).slice(1) + "index.html"), `${tag} the header menu should lead to the Odoo, Websites, Mobile and Prices pages and end with the quote button (to the contact page: a product page has no contact block of its own)`);
  for (const a of hrefs) if (a.href && a.href.startsWith("#") && a.href.length > 1) check(ids.has(a.href.slice(1)), `${tag} in-page link ${a.href} has no target`);
  const sw = [...body.matchAll(/<a\b[^>]*data-lang="(\w+)"[^>]*>/g)].map((m) => parseAttrs(m[0]));
  check(sw.length === cfg.langs.length && sw.filter((a) => a["aria-current"] === "page").map((a) => a["data-lang"]).join() === L.code && sw.every((a) => a.hreflang === a["data-lang"] && a.lang === a["data-lang"]), `${tag} the language switcher needs ${cfg.langs.length} links with matching lang and hreflang, ${L.code} marked as the current page`);
  for (const a of sw) if (a["data-lang"] !== L.code) check(resolveRef(rel, a.href || "").file === pRel(P, a["data-lang"]), `${tag} the ${a["data-lang"]} link of the switcher should lead to the ${a["data-lang"]} version of this product page (${pRel(P, a["data-lang"])}), not to the home page (found ${a.href})`);
  const crumbs = [...((body.match(/<nav class="crumbs"[\s\S]*?<\/nav>/) || [""])[0].matchAll(/<li>([\s\S]*?)<\/li>/g))].map((m) => ({ name: textOf(m[1]), href: (m[1].match(/href="([^"]*)"/) || [])[1] }));
  const prodPg = PAGES.find((x) => x.id === "products");
  check(crumbs.length === 3 && crumbs[1].name === DICT[L.code]["nav.products"] && !!prodPg && resolveRef(rel, crumbs[1].href || "").file === subPath(cfg, prodPg, L.code).slice(1) + "index.html" && crumbs[2].name === P.name && /aria-current="page"/.test((body.match(/<nav class="crumbs"[\s\S]*?<\/nav>/) || [""])[0]), `${tag} the breadcrumb should have three levels (Home, Products, ${P.name}) with the last one marked aria-current="page"`);

  // structured data
  const ldRaw = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  let ld = null;
  try { ld = JSON.parse(ldRaw); } catch (e) { /* reported below */ }
  if (check(ld && Array.isArray(ld["@graph"]), `${tag} JSON-LD is missing or invalid`)) {
    const graph = ld["@graph"], gids = new Set(graph.map((n) => n["@id"])), types = (n) => [].concat(n["@type"]), byType = (t) => graph.filter((n) => types(n).includes(t));
    for (const t of ["Organization", "WebSite", "WebPage", "Person", "BreadcrumbList", "SoftwareApplication", "FAQPage"]) check(byType(t).length === 1, `${tag} JSON-LD needs exactly one ${t} node (found ${byType(t).length})`);
    check(types(byType("Organization")[0] || {}).includes("ProfessionalService"), `${tag} the Organization node should also be a ProfessionalService, as on the home page`);
    const dangling = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") { const k = Object.keys(v); if (k.length === 1 && k[0] === "@id") { if (!gids.has(v["@id"])) dangling.push(v["@id"]); } else Object.values(v).forEach(walk); }
    })(graph.map((n) => { const c = { ...n }; delete c["@id"]; return c; }));
    check(dangling.length === 0, `${tag} JSON-LD references unknown @id: ${[...new Set(dangling)].join(", ")}`);
    const app = byType("SoftwareApplication")[0] || {}, wp = byType("WebPage")[0] || {};
    check(app.applicationCategory === P.category && app.operatingSystem === P.os, `${tag} SoftwareApplication should say applicationCategory ${P.category} and operatingSystem ${P.os} (found ${app.applicationCategory}, ${app.operatingSystem})`);
    check(app.softwareVersion === P.version && app.version === P.version, `${tag} SoftwareApplication should say version ${P.version}`);
    check(app.name === P.name && app.url === url && wp.url === url && wp.inLanguage === L.code && wp.name === title, `${tag} SoftwareApplication / WebPage should carry the product name, the page address, inLanguage ${L.code} and the page title`);
    check(JSON.stringify([].concat(app.inLanguage)) === JSON.stringify(P.uiLanguages), `${tag} SoftwareApplication.inLanguage should list the languages of the product's own interface (${P.uiLanguages.join(", ")}), not the page's`);
    const feats = [...((sec("fonctions") || { html: "" }).html.matchAll(/<article class="fcard"[^>]*>\s*<span class="fcard__n">\d+<\/span><h3\b[^>]*>([\s\S]*?)<\/h3>/g))].map((m) => textOf(m[1]));
    check(JSON.stringify(app.featureList) === JSON.stringify(feats) && feats.length === PRODUCT.features.length, `${tag} featureList should repeat the ${PRODUCT.features.length} feature titles shown on the page, in order`);
    check(Array.isArray(app.screenshot) && app.screenshot.length === (P.screens || []).length && app.screenshot.every((s, i) => s.url === `${origin}/assets/img/${P.id}/${P.screens[i].file}` && has(s.url.replace(origin + "/", "")) && !!s.caption && s.width === imageSize(path.join(SITE, s.url.replace(origin + "/", ""))).w && s.height === imageSize(path.join(SITE, s.url.replace(origin + "/", ""))).h), `${tag} the screenshots in JSON-LD should be the files of src/site.json, with their caption and real size`);
    // no price until it is confirmed; a download address only when confirmed
    check(!("offers" in app), `${tag} SoftwareApplication has "offers": the price and the licence are not confirmed, so none is published (remove the rule only together with a confirmed price)`);
    const priced = [], amounts = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") { for (const [k, x] of Object.entries(v)) { if (PRICE_KEYS.test(k) || k === "isAccessibleForFree") priced.push(k); walk(x); } return; }
      if (typeof v === "string" && amountIn(v)) amounts.push(amountIn(v));
    })(graph);
    check(priced.length === 0 && amounts.length === 0, `${tag} JSON-LD states a price or says whether the product is free (${[...new Set(priced)].join(", ") || amounts[0]})`);
    check(P.download.confirmed ? app.downloadUrl === P.download.url : !("downloadUrl" in app), `${tag} downloadUrl should appear in JSON-LD only once the download address is confirmed (download.confirmed in src/site.json is ${!!P.download.confirmed})`);
    // the breadcrumb says what the page shows
    const bc = byType("BreadcrumbList")[0] || { itemListElement: [] };
    check(bc.itemListElement.length === crumbs.length && bc.itemListElement.every((it, i) => it.position === i + 1 && flat(it.name) === crumbs[i].name && it.item === (i === crumbs.length - 1 ? url : new URL(crumbs[i].href, url).href)), `${tag} the BreadcrumbList should mirror the visible breadcrumb (names and addresses)`);
    // FAQ: what the page says, answer first
    const faq = byType("FAQPage")[0];
    const visible = [...((sec("faq") || { html: "" }).html.matchAll(/<details class="qa"[^>]*>\s*<summary>\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<\/summary>\s*<div class="qa__a">([\s\S]*?)<\/div>\s*<\/details>/g))].map((m) => ({ q: textOf(m[1]), a: textOf(m[2]) }));
    check(visible.length === PRODUCT.faq, `${tag} expected ${PRODUCT.faq} visible FAQ items, found ${visible.length}`);
    if (check(faq && faq.mainEntity && faq.mainEntity.length === visible.length, `${tag} FAQPage should list the same ${visible.length} questions as the page`)) faq.mainEntity.forEach((q, i) => {
      check(flat(q.name) === visible[i].q && flat(q.acceptedAnswer.text) === visible[i].a && !/<[a-z]/i.test(q.acceptedAnswer.text), `${tag} FAQ item ${i + 1} differs between the page and the JSON-LD`);
    });
    check(visible.every((v) => /[?؟]$/.test(v.q)), `${tag} every FAQ heading should be phrased as a question`, "warn");
    visible.forEach((v, i) => { const lead = (v.a.match(/^.+?[.!?؟](\s|$)/) || [v.a])[0].trim(); check(lead.split(/\s+/).length >= 5, `${tag} FAQ answer ${i + 1} should open with a sentence that answers on its own, not "${lead}"`); });
    check(visible.some((v) => /Windows/.test(v.a)) && !visible.some((v) => PRICE_WORDS[L.code].test(v.q)), `${tag} the FAQ should answer the Windows warning, and carries no question about price or licence until they are confirmed`);
  }

  // nothing invented: no amount, no "free", no licence, no health promise, no rating or count (the words of this product in the dictionary, and the page)
  const mine = Object.entries(D).filter(([k]) => k.startsWith(P.dict + ".") || k.startsWith("prod.")).filter(([k]) => !DISCLAIMER.some((d) => k === dk(d)));
  const txt = mine.map(([, v]) => String(v).replace(/<[^>]+>/g, " ")).join(" ¶ ") + " ¶ " + P.presets.map((p) => p.name).join(" ¶ ");
  const bad = (re, what) => { const m = re.exec(txt); check(!m, `${tag} the copy contains "${m && m[0]}": ${what}`); };
  bad(PRICE_WORDS[L.code], "no price, no \"free\" and no licence until Aziz confirms them (docs/PLANIFIXATOR.md, \"Questions still open\")");
  bad(HEALTH_WORDS[L.code], "no health promise: Planifixator is a reminder, not a medical device. Only its disclaimer (keys v7, q3, a3) may name health or medicine");
  bad(INVENTED, "no rating, no download or user count, no testimonial: nothing is published that was not given");
  const money = amountIn(decode(withoutCode(html)));
  check(!money, `${tag} the page states an amount ("${money}")`);

  // the page as a whole: CSP, no inline code, no leftover placeholder, fonts, dictionary, weight
  const csp = (metas.find((a) => a["http-equiv"] === "Content-Security-Policy") || {}).content || "";
  check(/script-src 'self'/.test(csp) && !/unsafe-eval/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && /default-src 'self'/.test(csp), `${tag} Content-Security-Policy meta is missing or too loose (the video is served from this site, so default-src 'self' covers it)`);
  check(csp === EXPECT_CSP, `${tag} Content-Security-Policy should be exactly: ${EXPECT_CSP}`);
  check([...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/\ssrc=/.test(m[1]) && !/application\/ld\+json/.test(m[1])).length === 0, `${tag} inline <script> found (blocked by the CSP)`);
  check(!/\son(click|load|error|mouse\w+|key\w+|focus|blur|change|submit)=/i.test(body), `${tag} inline event handler found (blocked by the CSP)`);
  check(!/\{\{|\}\}/.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")), `${tag} unreplaced {{placeholder}} left in the page`);
  const pre = links.filter((a) => a.rel === "preload" && a.as === "font").map((a) => path.basename(a.href));
  check(L.code === "ar" ? pre.some((f) => f.startsWith("plex-arabic")) : !pre.some((f) => f.startsWith("plex-arabic")), `${tag} Arabic font preload should be on the Arabic page only`);
  check(html.includes(`dict-${L.code}.js`) && !cfg.langs.some((o) => o.code !== L.code && html.includes(`dict-${o.code}.js`)), `${tag} should load dict-${L.code}.js and no other language dictionary`);
  const iMedia = html.search(/<script\b[^>]*assets\/js\/media\.js/), iMain = html.search(/<script\b[^>]*assets\/js\/main\.js/);
  check(iMedia > -1 && iMedia < iMain, `${tag} media.js must load before main.js (main.js starts the animation)`);
  const css = refs.filter((r) => r.el === "link" && r.a.rel === "stylesheet").map((r) => resolveRef(rel, r.ref).file).filter(Boolean);
  const js = refs.filter((r) => r.el === "script").map((r) => resolveRef(rel, r.ref).file).filter(Boolean);
  const sum = (fs_) => fs_.reduce((n, f) => n + (has(f) ? gzKB(fs.readFileSync(path.join(SITE, f))) : 0), 0);
  const htmlGz = gzKB(Buffer.from(html)), cssGz = sum(css), jsGz = sum(js);
  check(htmlGz <= BUDGET.htmlKB, `${tag} HTML is ${kb(htmlGz)} gzipped (budget ${BUDGET.htmlKB} KB)`);
  check(cssGz <= BUDGET.cssKB, `${tag} CSS is ${kb(cssGz)} gzipped (budget ${BUDGET.cssKB} KB)`);
  check(jsGz <= BUDGET.jsKB, `${tag} JavaScript is ${kb(jsGz)} gzipped (budget ${BUDGET.jsKB} KB)`);
  if (L.code === cfg.langs[0].code) check(P.download.confirmed === true, `${P.name}: the download address (${P.download.url}) is a placeholder: set "download.confirmed": true in src/site.json once Aziz has confirmed where the file is published (a GitHub Release is recommended)`, "warn");
  pages.push({ code: `${L.code}/${P.id}`.slice(0, 12), rel, htmlGz, cssGz, jsGz, scripts: js.length, title: title.length, desc: desc.length });
}

// ---------- the other pages: Odoo, Websites, Products, Contact, Legal ----------
// Each entry of "pages" in src/site.json has one page per language (tools/build.mjs, src/service|tool|products|contact|legal.template.html). The kind decides the template and the structured data.
// These rules keep what every page promises: a title, a description and the three languages that say the same, one h1, working links, no amount of money,
// nothing invented, a way to write to us, and (per kind) the blocks and structured data the page is made of.
const subSeen = { title: new Map(), desc: new Map() };
const PAGE_IDS = ["odoo", "web", "mobile", "wordpress", "transformation", "prixodoo", "efacture", "essai", "tarifs", "products", "contact", "legal"];
const pgOf = (id) => PAGES.find((p) => p && p.id === id);
const subRel = (pg, code) => subPath(cfg, pg, code).slice(1) + "index.html";
const homeRel = (L) => (L.path === "/" ? "index.html" : L.path.slice(1) + "index.html");
const SECTIONS = { service: (pg) => [...(pg.reel ? ["ecosysteme"] : []), "gains", "contenu", ...(pg.tunisia ? ["tunisie"] : []), "comment", pg.xid, "faq", "contact"], tool: () => ["outil", "suite", "faq", "contact"], prices: () => [...priceCats(cfg).flatMap((c) => [c.anchor, ...(c.plans ? ["accompagnement"] : []), ...catGroups(cfg, c).map((g) => g.anchor).filter((a) => a !== c.anchor)]), "contact"], products: () => ["catalogue", "sur-mesure", "contact"], contact: () => ["contact", "infos", "suite"], legal: () => ["mentions"] };

// ---------- the animated overview ("reel") of a page: the words it needs, and the markup the build writes ----------
// "reels" in src/site.json holds the data (modules, where each sits, which are highlighted); the words are in the dictionaries under "<dict>.reel." and "reel.".
const REELS = cfg.reels && typeof cfg.reels === "object" ? cfg.reels : {};
const HUB_OWNERS = { odoo: /Odoo S\.A\./ };   // centre discs that imitate a third party's mark, with the owner the note must name; "growdev" is our own
const reelKeys = (pg) => {
  const R = REELS[pg.reel] || { modules: [], highlights: [] }, d = `${pg.dict}.reel.`;
  return [...["title", "lead", "label", "kicker", "end.a", "end.b", "endp", "legend", "facts", "note"].map((k) => d + k), ...R.modules.map((m) => `${d}m.${m.id}`), ...R.highlights.flatMap((h) => [`${d}h.${h}.t`, `${d}h.${h}.tip`]), "reel.play", "reel.pause", "reel.replay", `${pg.dict}.cta`];
};
function checkReelMarkup(tag, pg, L, D, sec, html) {
  const R = REELS[pg.reel], d = (k) => D[`${pg.dict}.reel.${k}`];
  if (!check(!!R && R.modules && R.highlights, `${tag} "reel": "${pg.reel}" is not defined in "reels" of src/site.json`)) return;
  const t = tag + " (animated overview)";
  check(/^[^>]*\saria-labelledby="reel-title"/.test(sec) && (html.match(/\sid="reel-title"/g) || []).length === 1, `${t} the section must be labelled by its one title, #reel-title`);
  const h = [...sec.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)];
  check(h.length === 1 && h[0][1] === "2" && textOf(h[0][2]) === d("title"), `${t} should hold exactly one heading, an h2 saying "${d("title")}" (the panel itself carries no heading, so the outline of the page stays right)`);
  check(textOf((sec.match(/<p class="lead">([\s\S]*?)<\/p>/) || [])[1] || "") === d("lead"), `${t} the lead under the title should be ${pg.dict}.reel.lead`);
  const panel = parseAttrs((sec.match(/<div class="reel"[^>]*>/) || [""])[0]);
  check(panel["data-reel"] === pg.reel && panel["data-hub"] === R.hub && panel.role === "group" && panel["aria-label"] === d("label"), `${t} the panel needs data-reel="${pg.reel}", data-hub="${R.hub}", role="group" and the aria-label of ${pg.dict}.reel.label`);
  check(/<div class="reel__scene" aria-hidden="true">/.test(sec) && /<div class="reel__cap" aria-hidden="true">/.test(sec), `${t} the drawn scene and its captions must be aria-hidden: the words are in the end card and in the list under the panel, so a screen reader would read everything twice`);
  // the modules: one per entry of "reels", in order, with the geometry of the config and the name from the dictionary
  const nodes = [...sec.matchAll(/<li class="reel__node reel__tone-(\w+)"([^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({ tone: m[1], a: parseAttrs(`<li${m[2]}>`), label: textOf((m[3].match(/class="reel__label">([\s\S]*?)<\/span>/) || [])[1] || ""), glyph: (m[3].match(/<use href="#reel-g-(\w+)"/) || [])[1] }));
  check(nodes.length === R.modules.length && R.modules.every((m, i) => { const n = nodes[i]; return n && n.a["data-m"] === m.id && n.tone === m.tone && n.glyph === m.glyph && Number(n.a["data-a"]) === m.a && Number(n.a["data-r"]) === m.r && Number(n.a["data-z"]) === m.z && Number(n.a["data-s"]) === m.s && n.label === d(`m.${m.id}`); }), `${t} the ${R.modules.length} modules should follow "reels.${pg.reel}.modules" of src/site.json (id, colour, drawing, place) and carry the name from ${pg.dict}.reel.m.<id>`);
  const sym = new Set([...sec.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1])), uses = [...sec.matchAll(/<use href="#([^"]+)"/g)].map((m) => m[1]).filter((u) => u.startsWith("reel-"));
  check(uses.length > 0 && uses.every((u) => sym.has(u)) && sym.has(`reel-hub-${R.hub}`), `${t} every drawing the panel uses (${[...new Set(uses)].join(", ")}) must be a <symbol> of the page, with the centre disc reel-hub-${R.hub}`);
  check(sym.size === new Set(uses).size, `${t} the page carries drawings that its panel does not use (${[...sym].filter((u) => !uses.includes(u)).join(", ")}): the build copies only the ones a reel needs`);
  // the end card: real content that the film only reveals
  const end = (sec.match(/<div class="reel__end">([\s\S]*?)<div class="reel__ui">/) || [])[1] || "";
  check(textOf((end.match(/class="reel__kicker">([\s\S]*?)<\/p>/) || [])[1] || "") === d("kicker") && textOf((end.match(/class="reel__big">([\s\S]*?)<\/p>/) || [])[1] || "") === `${d("end.a")} ${d("end.b")}` && textOf((end.match(/class="reel__endp">([\s\S]*?)<\/p>/) || [])[1] || "") === d("endp"), `${t} the end card should say ${pg.dict}.reel.kicker, end.a + end.b and endp`);
  const cta = parseAttrs((end.match(/<a\b[^>]*class="btn btn-primary[^"]*"[^>]*>/) || [""])[0]);
  check(cta.href === "#contact" && textOf((end.match(/<a\b[^>]*class="btn btn-primary[\s\S]*?<\/a>/) || [""])[0]) === D[`${pg.dict}.cta`], `${t} the end card needs one button, to #contact, saying "${D[`${pg.dict}.cta`]}"`);
  const legend = (end.match(/<ul class="reel__legend" aria-label="([^"]*)">([\s\S]*?)<\/ul>/) || []);
  const legendItems = [...(legend[2] || "").matchAll(/<li data-hl="(\w+)"><span>([\s\S]*?)<\/span><\/li>/g)].map((m) => [m[1], textOf(m[2])]);
  check(decode(legend[1] || "") === d("legend") && JSON.stringify(legendItems) === JSON.stringify(R.modules.map((m) => [m.id, d(`m.${m.id}`)])), `${t} the end card should list the ${R.modules.length} modules by name (a plain list: without JavaScript it is all a visitor gets), labelled "${d("legend")}"`);
  // the controls: a pause button (WCAG 2.2.2) and a replay button, each named; no field of any kind
  const btns = [...sec.matchAll(/<button\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const play = btns.find((b) => "data-reel-play" in b) || {}, replay = btns.find((b) => "data-reel-replay" in b) || {};
  check(btns.length === 2 && btns.every((b) => b.type === "button") && play["data-play"] === D["reel.play"] && play["data-pause"] === D["reel.pause"] && play["aria-label"] === D["reel.pause"] && replay["aria-label"] === D["reel.replay"], `${t} the panel needs exactly two buttons: play / pause (data-play, data-pause, aria-label reel.pause at first) and replay (aria-label reel.replay)`);
  check(!/<(?:input|textarea|select)\b/.test(sec), `${t} no input in the panel (no scrubber: the film is 15 seconds long and has a pause button)`);
  // under the panel: the highlights as a plain list (what the film's captions copy), and the trademark note
  const facts = (sec.match(/<ul class="reel__facts" aria-label="([^"]*)">([\s\S]*?)<\/ul>/) || []);
  const factItems = [...(facts[2] || "").matchAll(/<li data-for="(\w+)" data-tip="([^"]*)"><b>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/li>/g)].map((m) => [m[1], decode(m[2]), textOf(m[3]), textOf(m[4])]);
  check(decode(facts[1] || "") === d("facts") && JSON.stringify(factItems) === JSON.stringify(R.highlights.map((id) => [id, d(`h.${id}.tip`), d(`m.${id}`), d(`h.${id}.t`)])), `${t} the list under the panel should say the ${R.highlights.length} highlights of "reels.${pg.reel}.highlights" in words (module name, caption, and the chip text in data-tip)`);
  const note = textOf((sec.match(/<p class="reel__note">([\s\S]*?)<\/p>/) || [])[1] || "");
  const hubOwner = HUB_OWNERS[R.hub];   // a centre disc that draws somebody else's mark must say whose it is and that no partnership is claimed; GrowDev's own mark needs no such sentence
  check(R.hub === "growdev" || !!hubOwner, `${t} the centre disc reel-hub-${R.hub} is not GrowDev's own: name the owner of the mark it imitates in HUB_OWNERS of tools/check.mjs, and write the trademark sentence in ${pg.dict}.reel.note`);
  check(note === d("note") && (!hubOwner || hubOwner.test(note)) && sec.indexOf('class="reel__note"') > sec.indexOf('class="reel__facts"'), `${t} the note under the panel ("${d("note")}") must stand under the list of highlights${hubOwner ? ", and must name the owner of the mark the centre disc imitates (the drawing is unofficial and the page claims no partnership)" : ""}`);
  check(!/#[0-9a-fA-F]{3,8}\b/.test(sec.replace(/\shref="#[^"]*"/g, "").replace(/\sid="[^"]*"/g, "")) && !/<(?:linear|radial)Gradient\b/.test(sec), `${t} the markup carries no colour and no gradient: the drawings read custom properties set in assets/css/reel.css`);
}

function checkSubpage(pg, L) {
  const rel = subRel(pg, L.code), tag = `[${L.code}/${pg.id}]`, D = DICT[L.code];
  if (!check(has(rel), `${tag} ${rel} is missing`)) return;
  const html = read(rel), url = subUrl(cfg, pg, L.code);
  const head = html.slice(html.indexOf("<head"), html.indexOf("</head>")), body = html.slice(html.indexOf("<body"));
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => parseAttrs(m[0])), links = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const meta = (k) => (metas.find((a) => a.name === k || a.property === k) || {}).content;
  const main = body.slice(body.indexOf("<main"), body.indexOf("</main>"));
  const ids = idsOf(html);

  // document basics, title and description
  check(/^<!doctype html>/i.test(html), `${tag} missing <!doctype html>`);
  const rootTag = parseAttrs(html.match(/<html\b[^>]*>/)[0]);
  check(rootTag.lang === L.code && rootTag.dir === L.dir, `${tag} <html lang dir> should be "${L.code}" "${L.dir}" (found "${rootTag.lang}" "${rootTag.dir}")`);
  check(metas.some((a) => a.charset) && (meta("viewport") || "").includes("width=device-width"), `${tag} charset and responsive viewport meta are required`);
  check(meta("robots") === undefined || !/noindex/i.test(meta("robots")), `${tag} page is set to noindex`);
  check(/default-src 'self'/.test(meta("Content-Security-Policy") || metas.map((a) => a.content).join(" ")), `${tag} the Content-Security-Policy meta tag is missing`);
  check(((metas.find((a) => a["http-equiv"] === "Content-Security-Policy") || {}).content || "") === EXPECT_CSP, `${tag} Content-Security-Policy should be exactly: ${EXPECT_CSP}`);
  const title = textOf((head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ""), desc = meta("description") || "";
  check(title.length >= BUDGET.titleMin && title.length <= BUDGET.titleMax, `${tag} title is ${title.length} characters (want ${BUDGET.titleMin}-${BUDGET.titleMax}): "${title}"`);
  check(desc.length >= BUDGET.descMin && desc.length <= BUDGET.descMax, `${tag} description is ${desc.length} characters (want ${BUDGET.descMin}-${BUDGET.descMax})`);
  check(/GrowDev/.test(title), `${tag} title does not contain the brand name`);
  check(/(Tunisie|Tunisia|تونس)/.test(title + " " + desc), `${tag} title/description do not mention Tunisia (Tunisia-first positioning)`);
  check(title === D[`${pg.dict}.meta.title`] && desc === D[`${pg.dict}.meta.desc`], `${tag} title and description should be the ones of ${pg.dict}.meta.title / ${pg.dict}.meta.desc`);
  subSeen.title.set(title, [...(subSeen.title.get(title) || []), `${L.code}/${pg.id}`]);
  subSeen.desc.set(desc, [...(subSeen.desc.get(desc) || []), `${L.code}/${pg.id}`]);

  // canonical, hreflang, Open Graph
  const canon = links.filter((a) => a.rel === "canonical");
  check(canon.length === 1 && canon[0].href === url, `${tag} canonical should be exactly ${url} (found: ${canon.map((c) => c.href).join(", ") || "none"})`);
  const alts = links.filter((a) => a.rel === "alternate" && a.hreflang);
  const want = { ...Object.fromEntries(cfg.langs.map((l) => [l.code, subUrl(cfg, pg, l.code)])), "x-default": subUrl(cfg, pg, cfg.xDefault) };
  for (const [code, href] of Object.entries(want)) { const f = alts.filter((a) => a.hreflang === code); check(f.length === 1 && f[0].href === href, `${tag} hreflang="${code}" should point to ${href} (found: ${f.map((x) => x.href).join(", ") || "none"})`); }
  check(alts.length === Object.keys(want).length, `${tag} unexpected number of hreflang links (${alts.length})`);
  check(meta("og:url") === url && meta("og:locale") === L.ogLocale && flat(meta("og:title") || "") === title && flat(meta("og:description") || "") === flat(desc), `${tag} og:url, og:locale, og:title and og:description should match the page (${url}, ${L.ogLocale}, title, description)`);
  check(metas.filter((a) => a.property === "og:locale:alternate").map((a) => a.content).sort().join(",") === cfg.langs.filter((o) => o.code !== L.code).map((o) => o.ogLocale).sort().join(","), `${tag} og:locale:alternate should list the two other languages`);
  // The share image: the page's own (og-<id>-<lang>.jpg) when that file exists, else the home page's of the same language. The alt text describes the image that is shown.
  const og = meta("og:image") || "", ownRel = `assets/img/og-${pg.id}-${L.code}.jpg`, ownOg = has(ownRel), wantRel = ownOg ? ownRel : `assets/img/og-${L.code}.jpg`, altWanted = D[ownOg ? `${pg.dict}.meta.og.alt` : "meta.og.alt"];
  check(og === `${origin}/${wantRel}`, `${tag} og:image should be ${origin}/${wantRel} (found ${og}). ${ownOg ? "This page has its own share image: run the build again after npm run og, so that the page points at it" : "This page has no share image of its own, so it uses the one of the home page"}`);
  check(meta("twitter:image") === og && meta("twitter:card") === "summary_large_image" && !!meta("og:image:alt") && meta("twitter:image:alt") === meta("og:image:alt"), `${tag} twitter card should reuse og:image (summary_large_image) with its alt text`);
  check(meta("og:image:alt") === altWanted, `${tag} og:image:alt should be the text of ${ownOg ? `${pg.dict}.meta.og.alt` : "meta.og.alt"} in src/i18n/${L.code}.json (found "${meta("og:image:alt")}")`);
  if (has(wantRel)) {
    const dim = jpegSize(path.join(SITE, wantRel));
    check(dim && dim.w === 1200 && dim.h === 630, `${tag} ${wantRel} should be a 1200x630 JPEG (found ${dim ? dim.w + "x" + dim.h : "not a JPEG"})`);
    check(fs.statSync(path.join(SITE, wantRel)).size / 1024 <= BUDGET.ogKB, `${tag} ${wantRel} is over ${BUDGET.ogKB} KB (heavier images are skipped by some chat apps)`, "warn");
    check(jpegComments(fs.readFileSync(path.join(SITE, wantRel))).includes(`GrowDev share image for ${hostname}`), `${tag} ${wantRel} was not made for ${hostname}. Run npm run og, then the build`);
    ogUsed.add(path.basename(wantRel));
    if (ownOg) checkWording(tag, wantRel, html);
  } else check(false, `${tag} ${wantRel} is missing`);
  check(meta("geo.region") === "TN", `${tag} geo.region should be TN`);

  // headings: one h1, no skipped levels; every labelled section points at a heading that exists
  const heads = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  check(heads.filter((h) => h === 1).length === 1, `${tag} expected exactly one <h1>, found ${heads.filter((h) => h === 1).length}`);
  let prev = 0, skipped = false;
  for (const h of heads) { if (h > prev + 1) skipped = true; prev = h; }
  check(!skipped, `${tag} heading levels skip a level (outline: ${heads.join(" ")})`);
  check(/<h1\b[^>]*\sid="page-title"/.test(body) && /<main id="main"/.test(body), `${tag} the h1 should carry id="page-title" and the content should sit in <main id="main">`);
  for (const m of main.matchAll(/<section\b[^>]*\saria-labelledby="([^"]+)"/g)) check(ids.has(m[1]), `${tag} a section is labelled by #${m[1]}, which does not exist`);

  // the blocks of the page, in order
  const order = SECTIONS[pg.kind](pg), at = (id) => main.indexOf(`id="${id}"`);
  for (const id of order) check(at(id) > -1, `${tag} the #${id} block is missing`);
  check(order.every((id, i) => i === 0 || at(id) > at(order[i - 1])), `${tag} blocks should be in this order: ${order.map((i) => "#" + i).join(", ")}`);

  // breadcrumb: Home > this page, the last one marked
  const crumbNav = (body.match(/<nav class="crumbs"[\s\S]*?<\/nav>/) || [""])[0];
  const crumbs = [...crumbNav.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => ({ name: textOf(m[1]), href: (m[1].match(/href="([^"]*)"/) || [])[1] }));
  check(crumbs.length === 2 && crumbs[0].name === D["bc.home"] && crumbs[0].href && resolveRef(rel, crumbs[0].href).file === homeRel(L) && crumbs[1].name === D[crumbKey(pg)] && /aria-current="page"/.test(crumbNav), `${tag} the breadcrumb should be Home > ${D[crumbKey(pg)]}, the last one marked aria-current="page"`);

  // header menu, footer, phone bar
  const nav = (body.match(/<nav\b[^>]*id="menu"[\s\S]*?<\/nav>/) || [""])[0], foot = (body.match(/<footer\b[\s\S]*?<\/footer>/) || [""])[0], quick = (body.match(/<div class="quick"[\s\S]*?<\/div>\s*<\/div>/) || [""])[0];
  const navLinks = [...nav.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])), footLinks = [...foot.matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
  const to = (list, target, hash) => list.some((a) => a.href && (() => { const r = resolveRef(rel, a.href); return r.file === target && (hash === undefined || r.hash === hash); })());
  const svcPages = ["odoo", "web", "mobile", "tarifs"].map(pgOf);   // the menu reads: Odoo, Websites, Mobile, Prices (the price list, a page of its own since 28 Dec 2026), About, quote; Products is in the footer
  const hasContactBlock = ids.has("contact");
  check(navLinks.length === 6 && svcPages.every((p) => to(navLinks, subRel(p, L.code))) && to(navLinks, homeRel(L), "about") && navLinks.some((a) => /\bnav__cta\b/.test(a.class || "") && (hasContactBlock ? a.href === "#contact" : resolveRef(rel, a.href || "").file === subRel(pgOf("contact"), L.code))), `${tag} the header menu should lead to the Odoo, Websites, Mobile and Prices pages, to #about of the home page, and end with the quote button`);
  const own = navLinks.filter((a) => a["aria-current"] === "page").map((a) => resolveRef(rel, a.href || "").file);
  const inMenu = svcPages.includes(pg);   // the e-invoicing page (23 Dec 2026) is a service page that is not in the menu: nothing in the menu is marked there
  check(!inMenu ? own.length === 0 : own.length === 1 && own[0] === rel, `${tag} ${inMenu ? `the menu should mark its own page with aria-current="page"` : "this page is not in the menu, so no menu link may carry aria-current=\"page\""} (found ${own.join(", ") || "none"})`);
  const hdrCta = [...body.slice(0, body.indexOf("</header>")).matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => /\bbtn-primary\b/.test(a.class || ""));
  check(hdrCta.length === 1 && (hasContactBlock ? hdrCta[0].href === "#contact" : resolveRef(rel, hdrCta[0].href || "").file === subRel(pgOf("contact"), L.code)), `${tag} the header holds one quote button, leading to the contact block of the page (or to the contact page)`);
  check([...svcPages, ...["wordpress", "transformation", "prixodoo", "efacture"].map(pgOf)].every((p) => p && to(footLinks, subRel(p, L.code))) && to(footLinks, homeRel(L), "about") && to(footLinks, homeRel(L), "faq") && to(footLinks, subRel(pgOf("contact"), L.code)) && to(footLinks, subRel(pgOf("legal"), L.code)), `${tag} the footer should link to the Odoo, Websites, Mobile, Prices, WordPress, Digital transformation, Odoo price, E-invoicing, Contact and Legal pages and to #about and #faq of the home page`);
  const ghLinks = footLinks.filter((a) => /^https:\/\/github\.com/.test(a.href || "")).map((a) => a.href);
  check(PROFILES.github ? ghLinks.length === 1 && ghLinks[0] === PROFILES.github : ghLinks.length === 0, `${tag} the footer shows the GitHub link only when "profiles.github" is set`);
  const liLinks = footLinks.filter((a) => /^https:\/\/(www\.)?linkedin\.com/.test(a.href || "")).map((a) => a.href);
  check(PROFILES.linkedin ? liLinks.length === 1 && liLinks[0] === PROFILES.linkedin : liLinks.length === 0, `${tag} the footer shows the LinkedIn link only when "profiles.linkedin" is set`);
  check(PROFILES.facebook ? footLinks.some((a) => a.href === PROFILES.facebook) : !/facebook\.com/.test(foot), `${tag} the footer shows the Facebook page only when "profiles.facebook" is set`);
  if (check(!!quick, `${tag} the phone bar is missing`)) {
    check(/\bbtn-primary\b/.test(quick) && (cfg.whatsapp ? /\shref="https:\/\/wa\.me\//.test(quick) : true), `${tag} the phone bar holds the quote button and, when a number is set, the WhatsApp button`);
    check(body.indexOf("</footer>") < body.indexOf('class="quick"'), `${tag} the phone bar should come after the footer`);
  }
  const sw = [...body.matchAll(/<a\b[^>]*data-lang="(\w+)"[^>]*>/g)].map((m) => parseAttrs(m[0]));
  check(sw.length === cfg.langs.length && sw.filter((a) => a["aria-current"] === "page").map((a) => a["data-lang"]).join() === L.code && sw.every((a) => a.hreflang === a["data-lang"] && a.lang === a["data-lang"]), `${tag} the language switcher needs ${cfg.langs.length} links with matching lang and hreflang, ${L.code} marked as the current page`);
  for (const a of sw) if (a["data-lang"] !== L.code) check(resolveRef(rel, a.href || "").file === subRel(pg, a["data-lang"]), `${tag} the ${a["data-lang"]} link of the switcher should lead to this page in ${a["data-lang"]} (${subRel(pg, a["data-lang"])}), found ${a.href}`);

  // links, images and scripts: everything local exists, nothing comes from another host, every link and button has a name
  for (const m of html.matchAll(/<(a|link|script|img|source|iframe)\b[^>]*>/g)) {
    const a = parseAttrs(m[0]), ref = m[1] === "a" || m[1] === "link" ? a.href : a.src;
    if (!ref || (m[1] === "link" && ["canonical", "alternate"].includes(a.rel))) continue;
    const r = resolveRef(rel, ref);
    if (r.skip) continue;
    if (!check(!r.bad, `${tag} unparsable reference "${ref}"`)) continue;
    if (r.external) { if (isAnalyticsScript(m[1], a)) continue; check(m[1] === "a", `${tag} <${m[1]}> loads a resource from another host (${ref}); the CSP only allows this site`); continue; }
    if (!check(has(r.file), `${tag} <${m[1]}> points to a missing file: ${ref}`)) continue;
    if (m[1] === "link" || m[1] === "script") checkVersion(tag, ref, r);
    if (r.hash && r.file.endsWith(".html")) check(pageIds(r.file).has(r.hash), `${tag} anchor #${r.hash} does not exist in ${r.file} (from ${ref})`);
  }
  for (const m of body.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const a = parseAttrs(`<${m[1]}${m[2]}>`);
    check(textOf(m[3]) || a["aria-label"] || a.title || /<img[^>]*\salt="[^"]+"/.test(m[3]), `${tag} <${m[1]}> without an accessible name: ${m[0].slice(0, 90).replace(/\s+/g, " ")}`);
  }
  for (const m of body.matchAll(/<img\b[^>]*>/g)) { const a = parseAttrs(m[0]); check("alt" in a && a.width && a.height, `${tag} <img> needs alt, width and height: ${m[0].slice(0, 80)}`); }
  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)].filter((m) => !(ANALYTICS && m[1] === ANALYTICS.src)).map((m) => m[1].split("?")[0].split("/").pop());   // the statistics script is checked in checkAnalytics()
  const wantScripts = ["boot.js", `dict-${L.code}.js`, "i18n.js", "ui.js", "theme.js", ...(pg.reel ? ["reel.js"] : []), ...(pg.kind === "tool" ? ["teif.js", "essai.js"] : []), "main.js"];
  check(JSON.stringify(scripts) === JSON.stringify(wantScripts), `${tag} scripts should be ${wantScripts.join(", ")} in this order (found ${scripts.join(", ")}). reel.js belongs to the page with an animated overview ("reel" in src/site.json) and to no other, teif.js and essai.js to the trial e-invoice`);
  const sheets = links.filter((a) => a.rel === "stylesheet").map((a) => (a.href || "").split("?")[0].split("/").pop()), wantSheets = ["styles.css", ...(pg.reel ? ["reel.css"] : []), ...(pg.kind === "tool" ? ["essai.css"] : [])];
  check(JSON.stringify(sheets) === JSON.stringify(wantSheets), `${tag} stylesheets should be ${wantSheets.join(", ")} in this order (found ${sheets.join(", ")}). reel.css belongs to the page with an animated overview and to no other, essai.css to the trial e-invoice`);
  // one page has fields, the trial e-invoice (owner, 23 Dec 2026), and none of them can leave the browser: no <form>, no name, no address to send to
  if (pg.kind === "tool") check(!/<form\b|<textarea\b|\s(?:form)?action=/.test(body) && ![...body.matchAll(/<(?:input|select|button)\b[^>]*>/g)].some((m) => "name" in parseAttrs(m[0])) && [...body.matchAll(/<button\b[^>]*>/g)].every((m) => parseAttrs(m[0]).type === "button"), `${tag} the fields of the trial must stay fields of this page only: no <form>, no name attribute, no address to send to, and every button of type "button"`);
  else check(!/<form\b|<input\b|<textarea\b|<select\b/.test(body), `${tag} the page has no form: visitors write by WhatsApp or e-mail`);

  // WhatsApp and e-mail: one number, one address, a message that starts the conversation with the four lines to fill in
  const waLinks = [...body.matchAll(/\shref="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => m[1]);
  const mailLinks = [...body.matchAll(/\shref="mailto:([^"?]+)/g)].map((m) => m[1]);
  check(mailLinks.length > 0 && mailLinks.every((a) => a === cfg.email), `${tag} every mailto: link should go to ${cfg.email} (found ${[...new Set(mailLinks)].join(", ") || "none"})`);
  if (cfg.whatsapp) {
    check(waLinks.length >= 2 && waLinks.every((h) => h.startsWith(`https://wa.me/${cfg.whatsapp}?text=`)), `${tag} WhatsApp should be offered at least twice, always to ${cfg.whatsapp}`);
    for (const h of new Set(waLinks)) { const text = decodeURIComponent(h.split("?text=")[1] || ""); check(text.split("\n").length === 4 && /GrowDev/.test(text.split("\n")[0]) && text.split("\n").slice(1).every((l) => /[:：]\s*$/.test(l)), `${tag} the WhatsApp message should be four lines: a greeting naming GrowDev, then three fields to fill in`); }
  } else check(waLinks.length === 0, `${tag} no WhatsApp link without a number in src/site.json`);

  // nothing invented, no money, the founder's full name
  const seenText = textOf(withoutCode(body)), money = (pg.dict === EFA_DICT ? strayAmountOrFine : strayAmount)(decode(withoutCode(html)));
  check(!money, `${tag} the page states an amount that is not an approved price ("${money}"): only the starting prices of src/site.json "prices" may appear`);
  const invented = INVENTED.exec(seenText);
  check(!invented, `${tag} the page contains "${invented && invented[0]}": no rating, no count of users or downloads, no testimonial`);
  const FULL = L.code === "ar" ? D["trust.name"] : cfg.founder, lone = L.code === "ar" ? /عزيز/ : /\bAziz\b/;
  check(!lone.test(seenText.split(FULL).join(" ")), `${tag} the founder is named without his full name ("${FULL}")`);
  if (pg.kind === "legal") check(seenText.includes(FULL), `${tag} the legal notice should name the publisher in full ("${FULL}")`);

  // structured data
  const ldRaw = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  let ld = null;
  try { ld = JSON.parse(ldRaw); } catch (e) { /* reported below */ }
  if (check(ld && Array.isArray(ld["@graph"]), `${tag} JSON-LD is missing or invalid`)) {
    const graph = ld["@graph"], gids = new Set(graph.map((n) => n["@id"])), types = (n) => [].concat(n["@type"]), byType = (t) => graph.filter((n) => types(n).includes(t));
    check(byType("Organization").length === 1 && types(byType("Organization")[0]).includes("ProfessionalService") && byType("WebSite").length === 1 && byType("Person").length === 1, `${tag} JSON-LD needs one Organization + ProfessionalService, one WebSite and one Person (founder)`);
    const wp = byType("WebPage")[0] || {};
    check(byType("WebPage").length === 1 && wp.url === url && wp.inLanguage === L.code && wp.name === title, `${tag} WebPage should carry the page's url, language and title`);
    check(pg.kind === "contact" ? types(wp).includes("ContactPage") : pg.kind === "products" ? types(wp).includes("CollectionPage") : true, `${tag} WebPage should be typed ${pg.kind === "contact" ? "ContactPage" : "CollectionPage"}`);
    const bc = byType("BreadcrumbList")[0], items = (bc && bc.itemListElement) || [];
    check(items.length === 2 && items[0].item === pageUrl(cfg, L.code) && items[1].item === url && items[1].name === D[crumbKey(pg)] && items[0].name === D["bc.home"], `${tag} the BreadcrumbList should say Home > ${D[crumbKey(pg)]} with both addresses`);
    const dangling = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") { const k = Object.keys(v); if (k.length === 1 && k[0] === "@id") { if (!gids.has(v["@id"])) dangling.push(v["@id"]); } else Object.values(v).forEach(walk); }
    })(graph.map((n) => { const c = { ...n }; delete c["@id"]; return c; }));
    check(dangling.length === 0, `${tag} JSON-LD references unknown @id: ${[...new Set(dangling)].join(", ")}`);
    const priced = [], amounts = [];
    (function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object") { for (const [k, x] of Object.entries(v)) { if (PRICE_KEYS.test(k)) priced.push(k); walk(x); } return; }
      const stray = pg.dict === EFA_DICT ? strayAmountOrFine : strayAmount;
      if (typeof v === "string" && stray(v)) amounts.push(stray(v));
    })(graph);
    check(priced.length === 0 && amounts.length === 0, `${tag} JSON-LD states a price key or an amount that is not an approved price (${[...new Set(priced)].join(", ") || amounts[0]})`);
    check(!graph.some((n) => types(n).some((t) => ["Review", "AggregateRating", "Offer", "AggregateOffer"].includes(t))), `${tag} JSON-LD must not contain a Review, a rating or an Offer`);

    if (pg.kind === "tool") {
      const wa = byType("WebApplication");
      check(wa.length === 1 && wa[0].url === url && wa[0].provider && wa[0].provider["@id"] === origin + "/#organization" && wp.mainEntity && wp.mainEntity["@id"] === wa[0]["@id"], `${tag} JSON-LD should describe one WebApplication, the trial tool, at this page's address and provided by the organization`);
    }
    if (pg.kind === "service") {
      const sv = byType("Service");
      check(sv.length === 1 && sv[0].url === url && sv[0].provider && sv[0].provider["@id"] === origin + "/#organization", `${tag} JSON-LD should describe one Service, pointing to this page (${url}) and provided by the organization`);
    }
    if (pg.kind === "service" || pg.kind === "tool") {
      const faq = byType("FAQPage")[0], want = pg.kind === "tool" ? TOOL.faq : SERVICE.faq;
      const visible = [...main.matchAll(/<details class="qa"[^>]*>\s*<summary>\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<\/summary>\s*<div class="qa__a">([\s\S]*?)<\/div>\s*<\/details>/g)].map((m) => ({ q: textOf(m[1]), a: textOf(m[2]) }));
      check(visible.length === want, `${tag} expected ${want} visible FAQ items, found ${visible.length}`);
      if (check(faq && faq.mainEntity && faq.mainEntity.length === visible.length, `${tag} FAQPage should list the same ${visible.length} questions as the page`)) faq.mainEntity.forEach((q, i) => {
        check(flat(q.name) === visible[i].q && flat(q.acceptedAnswer.text) === visible[i].a && !/<[a-z]/i.test(q.acceptedAnswer.text), `${tag} FAQ item ${i + 1} differs between the page and the JSON-LD`);
      });
      check(visible.every((v) => /[?؟]$/.test(v.q)), `${tag} every FAQ heading should be a question (ends with ? or ؟)`);
      visible.forEach((v, i) => { const lead = (v.a.match(/^.+?[.!?؟](\s|$)/) || [v.a])[0].trim(); check(lead.split(/\s+/).length >= 5, `${tag} FAQ answer ${i + 1} should open with a sentence that answers on its own, not "${lead}"`); });
      check(visible.some((v) => /^.+?[.!?؟]/.test(v.a)) && flat(visible[0].a).length > 60, `${tag} FAQ 1 needs a full answer`);
    }
    if (pg.kind === "products") {
      const il = byType("ItemList")[0];
      check(il && il.itemListElement.length === PRODUCTS.length && PRODUCTS.every((P, i) => il.itemListElement[i].url === productUrl(cfg, P, L.code) && il.itemListElement[i].name === P.name), `${tag} the ItemList should list every product with the address of its ${L.code} page`);
    }
    if (pg.kind === "contact") {
      const cp = (byType("Organization")[0] || {}).contactPoint;
      check(cp && cp.email === cfg.email && JSON.stringify(cp.areaServed) === JSON.stringify(["TN", "Africa", "Worldwide"]), `${tag} the Organization should carry a contactPoint with ${cfg.email}`);
    }
  }

  // by kind
  const count = (s, re) => (s.match(re) || []).length;
  if (pg.kind === "service") {
    const hero = main.slice(0, at(order[0]));
    check(/<a\b[^>]*class="btn btn-primary[^"]*"[^>]*\shref="#contact"/.test(hero) && /<a\b[^>]*class="btn btn-ghost[^"]*"[^>]*\shref="#comment"/.test(hero), `${tag} the first screen needs the main button (to #contact) and a second one (to #comment)`);
    check(textOf((hero.match(/class="phero__free"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "") === D["hero.free"], `${tag} the first screen should say "${D["hero.free"]}" under the buttons (the first conversation is free, nothing else is)`);
    // the first screen: the drawing only on a page without a film; with a film it is text only, and the film comes right after it (owner, 20 Dec: no duplicate)
    if (pg.reel) check(!/<figure class="stage"/.test(hero) && /<section class="section section--reel" id="ecosysteme"/.test(main.slice(at(order[0]) - 120, at(order[0]) + 20)), `${tag} a page with a film has no drawing in its first screen, and the film (#ecosysteme) comes right after it`);
    else check(/<figure class="stage"[^>]*aria-labelledby="stage-cap"[\s\S]*?<div class="stage__art" aria-hidden="true">[\s\S]*?<figcaption id="stage-cap">/.test(hero) && textOf((hero.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1] || "").length >= 20, `${tag} the drawing must be aria-hidden="true" and its caption must say the same in words`);
    const part = (id) => { const i = at(id), nx = order[order.indexOf(id) + 1]; return main.slice(i, nx ? at(nx) : main.length); };
    check(count(part("gains"), /<h3\b/g) === SERVICE.gains.length && count(part("contenu"), /<h3\b/g) === SERVICE.scope.length && count(part("comment"), /<li\b[^>]*class="how__step"/g) === SERVICE.steps.length, `${tag} the page should hold ${SERVICE.gains.length} gains, ${SERVICE.scope.length} things we set up and ${SERVICE.steps.length} project steps`);
    if (!pg.tunisia) check(!ids.has("tunisie"), `${tag} carries the Tunisian-rules block (#tunisie) but "tunisia" is not set for this page in src/site.json`);
    else {
      // the Tunisian-rules block: a title, a short lead, TUNISIA.rows rows (name + one sentence) and a note; plain words, no amount
      const tn = part("tunisie"), rows = [...tn.matchAll(/<div>\s*<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>\s*<\/div>/g)].map((m) => [textOf(m[1]), textOf(m[2])]);
      const want = TUNISIA.rows.map((n) => [D[`${pg.dict}.tn.r${n}.t`], D[`${pg.dict}.tn.r${n}.p`]]);
      check(/<h2\b[^>]*\sid="tn-title"[^>]*>/.test(tn) && textOf((tn.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || "") === D[`${pg.dict}.tn.title`], `${tag} #tunisie needs an h2 (id="tn-title") that says ${pg.dict}.tn.title`);
      check(JSON.stringify(rows) === JSON.stringify(want), `${tag} #tunisie should list the ${TUNISIA.rows.length} rules (${pg.dict}.tn.r1..r${TUNISIA.rows.length}), each as a name and one sentence, in this order`);
      check(tn.includes(D[`${pg.dict}.tn.lead`].replace(/&/g, "&amp;")) || textOf(tn).includes(D[`${pg.dict}.tn.lead`]), `${tag} #tunisie should open with ${pg.dict}.tn.lead`);
      check(textOf(tn).includes(D[`${pg.dict}.tn.note`]), `${tag} #tunisie should end with the note ${pg.dict}.tn.note (the rules change: we confirm them with your accountant)`);
      check(!amountIn(textOf(tn)) && !/(official|certified|officiel|certifi(?!cat)|رسمي|معتمد)/i.test(textOf(tn)), `${tag} #tunisie must not state an amount, nor claim to be official or certified (a signature certificate, "certificat", may be named)`);
      if (pg.tnLink) { const tl = [...tn.matchAll(/<a\b[^>]*class="textlink"[^>]*>([\s\S]*?)<\/a>/g)]; check(tl.length === 1 && resolveRef(rel, parseAttrs(tl[0][0].match(/<a\b[^>]*>/)[0]).href || "").file === subRel(pgOf(pg.tnLink), L.code) && textOf(tl[0][1]) === D[`${pg.dict}.tn.link`], `${tag} #tunisie should end with one link to the ${pg.tnLink} page saying ${pg.dict}.tn.link ("tnLink" in src/site.json)`); }
      const jt = JARGON.exec(textOf(tn));
      check(!jt, `${tag} #tunisie uses the jargon word "${jt && jt[1]}": a manager reads it first. Say what it does instead`);
    }
    if (!pg.reel) check(!ids.has("ecosysteme") && !/class="reel"/.test(main), `${tag} carries an animated overview (#ecosysteme) but "reel" is not set for this page in src/site.json`);
    else checkReelMarkup(tag, pg, L, D, part("ecosysteme"), html);
    const x = part(pg.xid);
    check(/class="xpanel/.test(x) && count(x, /<li\b/g) === SERVICE.extra.length && /<h2\b/.test(x), `${tag} #${pg.xid} should be a panel with a title and ${SERVICE.extra.length} points`);
    const target = pg.xLink === "contact" ? "#contact" : null, xb = [...x.matchAll(/<a\b[^>]*class="btn[^"]*"[^>]*>/g)].map((m) => parseAttrs(m[0])).pop() || {};
    check(target ? xb.href === target : resolveRef(rel, xb.href || "").file === subRel(pgOf(pg.xLink), L.code), `${tag} the button of #${pg.xid} should lead to ${target || "the " + pg.xLink + " page"}`);
    if (["odoo", "transformation"].includes(pg.id)) check(/(\bpaid\b|payant|مدفوع)/i.test(textOf(x)) && !/(\bfree\b|gratuit|مجاني)/i.test(textOf(x)), `${tag} #${pg.xid} must say the assessment is paid, and must not call it free`);
    // the links between the service pages ("links" and "related" of src/site.json): the right page in the same language, named with the full name of the service, and nothing else
    const linkOf = (h) => { const m = h.match(/<a\b[^>]*class="textlink"[^>]*>([\s\S]*?)<\/a>/); return m ? [resolveRef(rel, parseAttrs(m[0].match(/<a\b[^>]*>/)[0]).href || "").file, textOf(m[1])] : null; };
    const wantLink = (id) => (pgOf(id) ? [subRel(pgOf(id), L.code), D[serviceNameKey(pgOf(id))]] : null);
    const cardHtml = [...part("contenu").matchAll(/<article\b[^>]*class="fcard"[\s\S]*?<\/article>/g)].map((m) => m[0]);
    check(JSON.stringify(cardHtml.map(linkOf)) === JSON.stringify(SERVICE.scope.map((n) => (pg.links && pg.links[`c${n}`] ? wantLink(pg.links[`c${n}`]) : null))), `${tag} the cards of #contenu should carry exactly the links of "links" in src/site.json, each to the ${L.code} page and named like the service`);
    const see = (main.match(/<nav class="seealso" aria-labelledby="see-title">[\s\S]*?<\/nav>/) || [""])[0];
    check(Array.isArray(pg.related) && pg.related.length >= 2 && JSON.stringify([...see.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => linkOf(m[1]))) === JSON.stringify(pg.related.map(wantLink)) && main.indexOf('class="seealso"') > at("faq") && main.indexOf('class="seealso"') < at("contact"), `${tag} the row "${D["see.title"]}" between #faq and #contact should link to the pages of "related" in src/site.json (${(pg.related || []).join(", ")}), in this order, in ${L.code}`);
    const fin = main.slice(at("contact"));
    check(/<h2\b/.test(fin) && /\bbtn-primary\b/.test(fin) && /\shref="mailto:/.test(fin) && (cfg.whatsapp ? /\shref="https:\/\/wa\.me\//.test(fin) : true), `${tag} the last call needs a title, the WhatsApp button (when a number is set) and the e-mail button`);
  }
  if (pg.kind === "tool") checkTool(tag, pg, L, D, { rel, main, html, at });
  // the band that leads to the trial ("tryLink" in src/site.json, the e-invoicing page): right under the first screen
  const tryBand = (main.match(/<div class="efa-band"[\s\S]*?<\/a>\s*<\/div>/) || [""])[0];
  if (pg.tryLink) check(resolveRef(rel, parseAttrs((tryBand.match(/<a\b[^>]*>/) || [""])[0]).href || "").file === subRel(pgOf(pg.tryLink), L.code) && ["t", "p", "cta"].every((x) => textOf(tryBand).includes(D[`${pg.dict}.try.${x}`])) && main.indexOf(tryBand) < at(order[0]), `${tag} the band to the trial page ("tryLink" in src/site.json) should come right after the first screen, with ${pg.dict}.try.t, .p and .cta, and lead to the ${L.code} page`);
  else if (pg.kind !== "prices") check(!tryBand, `${tag} carries a band (.efa-band) but no "tryLink" in src/site.json`);
  if (pg.kind === "prices") checkPriceList(tag, pg, L, D, main);
  if (pg.kind === "products") {
    const cat = main.slice(at("catalogue"), at("sur-mesure"));
    const cards = [...cat.matchAll(/<article\b[^>]*class="pcard"[\s\S]*?<\/article>/g)].map((m) => m[0]);
    if (check(cards.length === PRODUCTS.length, `${tag} the catalogue should hold ${PRODUCTS.length} card(s) (found ${cards.length})`)) PRODUCTS.forEach((P, i) => {
      const a = [...cards[i].matchAll(/<a\b[^>]*>/g)].map((m) => parseAttrs(m[0]));
      check(a.length === 1 && resolveRef(rel, a[0].href || "").file === pRel(P, L.code), `${tag} the card of ${P.name} should have one button, leading to its ${L.code} page`);
      check(new RegExp(`<h2\\b[^>]*>\\s*${P.name}\\s*</h2>`).test(cards[i]), `${tag} the card should be titled with the product's name, ${P.name}`);
      const t = textOf(cards[i]);
      check(!PRICE_WORDS[L.code].test(t) && !HEALTH_WORDS[L.code].test(t), `${tag} the card of ${P.name} says something about a price, a licence or health that nobody has confirmed`);
      check(t.includes(`v${P.version}`) && t.includes(P.os), `${tag} the card of ${P.name} should show its version (v${P.version}) and ${P.os}`);
    });
    check(/<a class="textlink" href="#contact"/.test(main.slice(at("sur-mesure"), at("contact"))), `${tag} #sur-mesure should end with a link to #contact`);
  }
  if (pg.kind === "contact") {
    const hero = main.slice(0, at("infos"));
    check(/id="contact"/.test(hero) && (cfg.whatsapp ? /\shref="https:\/\/wa\.me\//.test(hero) : true) && /\shref="mailto:/.test(hero), `${tag} the first screen should hold the WhatsApp button (when a number is set) and the e-mail button, inside #contact`);
    const info = main.slice(at("infos"), at("suite"));
    check(count(info, /<li\b/g) === 3 && count(info, /<dt\b/g) === (cfg.whatsapp ? 6 : 5), `${tag} #infos should hold the three things to say first and ${cfg.whatsapp ? 6 : 5} ways to reach us`);
    check(count(main.slice(at("suite")), /<li\b[^>]*class="how__step"/g) === 3, `${tag} #suite should hold 3 steps`);
    check(info.includes(`dir="ltr">${cfg.email}<`), `${tag} the address ${cfg.email} should be written out (left to right) on the page`);
  }
  if (pg.kind === "legal") {
    const prose = main.slice(at("mentions"));
    const h2 = [...prose.matchAll(/<h2\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    check(JSON.stringify(h2) === JSON.stringify(["editeur", "hebergement", "donnees", "cookies", "propriete"]), `${tag} the notice should have the five parts publisher, hosting, data, cookies, property, in this order (found ${h2.join(", ")})`);
    const LG = cfg.legal || {}, filled = ["registration", "taxId", "address"].filter((f) => LG[f] && String(LG[f]).trim()).length;
    check(count(prose, /<dt\b/g) === 4 + filled, `${tag} the publisher list should show 4 lines plus each line filled in "legal" of src/site.json (${filled}); found ${count(prose, /<dt\b/g)}`);
    check(count(prose, /(?<![\w-])(?:TODO|XXX|à compléter|to be completed)(?![\w-])/gi) === 0, `${tag} the notice contains a placeholder`);
    const cook = prose.slice(prose.indexOf('id="cookies"'), prose.indexOf('id="propriete"'));
    // what the page says it stores must be what the scripts store, and nothing else: no cookie anywhere
    const jsFiles = fs.readdirSync(path.join(SITE, "assets/js")).filter((f) => f.endsWith(".js") && !f.startsWith("dict-"));
    const keys = new Set(), usesCookie = [];
    for (const f of jsFiles) { const src = read("assets/js/" + f); for (const m of src.matchAll(/(?:localStorage|sessionStorage)\s*\.\s*(?:get|set|remove)Item\(\s*["']([^"']+)["']/g)) keys.add(m[1]); if (/document\.cookie/.test(src)) usesCookie.push(f); }
    check(keys.size > 0 && [...keys].every((k) => cook.includes(`<code dir="ltr">${k}</code>`)), `${tag} the cookies and storage part should name each key the scripts keep (${[...keys].join(", ")}) in <code dir="ltr">`);
    check(usesCookie.length === 0, `${tag} the notice says there is no cookie, but ${usesCookie.join(", ")} writes document.cookie`);
    check(/\d{4}/.test(textOf((main.match(/class="phero__lead"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || "")), `${tag} the notice should show the date of its last update`);
  }
  const loadedJs = scripts.map((f) => path.join(SITE, "assets/js", f)).filter((f) => fs.existsSync(f)), loadedCss = sheets.map((f) => path.join(SITE, "assets/css", f)).filter((f) => fs.existsSync(f));
  const row = { code: `${L.code}/${pg.id}`.slice(0, 12), rel, htmlGz: gzKB(Buffer.from(html)), cssGz: gzKB(Buffer.concat(loadedCss.map((f) => fs.readFileSync(f)))), jsGz: gzKB(Buffer.concat(loadedJs.map((f) => fs.readFileSync(f)))), scripts: scripts.length, title: title.length, desc: desc.length };
  check(row.htmlGz <= BUDGET.htmlKB, `${tag} HTML is ${kb(row.htmlGz)} gzipped (budget ${BUDGET.htmlKB} KB)`);
  check(row.cssGz <= BUDGET.cssKB, `${tag} CSS is ${kb(row.cssGz)} gzipped (budget ${BUDGET.cssKB} KB)`);
  check(row.jsGz <= BUDGET.jsKB, `${tag} JavaScript is ${kb(row.jsGz)} gzipped (budget ${BUDGET.jsKB} KB)`);   // pdf.js is not counted: the trial page downloads it only when a visitor picks a PDF
  pages.push(row);
}

// ---------- the price list ("kind": "prices", /tarifs/) ----------
// The page is a row of links, then one block per category of "priceList.categories" (owner, 31 Dec 2026: every price list of the site is here, by category). Every pack and every monthly
// Odoo plan is in its category, in order, with its own amount (or "on quote"), before tax, per month when it is a monthly service, and its points.
function checkPriceList(tag, pg, L, D, main) {
  const T = (k) => D[`${pg.dict}.${k}`], cats = priceCats(cfg), count = (h, re) => (h.match(re) || []).length, one = (h, re) => textOf((h.match(re) || [])[1] || "");
  // the links to the categories: name, lowest price of the category (never "from" a plan or a pack that is not there), before the first category
  const jump = (main.match(/<nav class="pjump"[\s\S]*?<\/nav>/) || [""])[0], links = [...jump.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: parseAttrs(`<a${m[1]}>`).href, text: textOf(m[2]) }));
  check(parseAttrs((jump.match(/<nav\b[^>]*>/) || [""])[0])["aria-label"] === T("cat.label") && main.indexOf(jump) < main.indexOf('<section class="pcat"'), `${tag} the links to the categories (<nav class="pjump">, named ${pg.dict}.cat.label) should come before the first category`);
  check(JSON.stringify(links) === JSON.stringify(cats.map((c) => { const f = catFrom(cfg, c); return { href: `#${c.anchor}`, text: flat(`${D[catKeys(pg, c).n]} ${T("from")} ${priceText(f.n, L.code)}${f.month ? ` ${T("month")}` : ""}`) }; })), `${tag} there should be one link per category of "priceList.categories", with its name and its lowest price (found ${links.map((x) => x.text).join(" | ")})`);
  const blocks = [...main.matchAll(/<section class="pcat" id="([\w-]+)"[^>]*>([\s\S]*?)<\/section>/g)].map((m) => ({ id: m[1], html: m[2] }));
  if (!check(JSON.stringify(blocks.map((x) => x.id)) === JSON.stringify(cats.map((c) => c.anchor)), `${tag} the page should hold one <section class="pcat"> per category, in this order: ${cats.map((c) => c.anchor).join(", ")}`)) return;
  cats.forEach((c, i) => {
    const h = blocks[i].html, K = catKeys(pg, c), groups = [...(c.plans ? [{ t: D["plans.title"], per: "month", want: Object.keys(PLANS).map((id) => ({ id: `plan-${id}`, cls: `tier--${id}`, name: D[`plan.${id}.t`], price: `${D[`plan.${id}.price`]} ${D["plans.per"]}`, points: planPoints(D, id) })) }] : []),
      ...catGroups(cfg, c).map((g) => ({ t: T(`${g.id}.t`), per: g.per, want: Object.entries(g.packs).map(([id, n]) => ({ id: `${g.id}-${id}`, cls: "tier--pack", name: T(`${g.id}.${id}.t`), price: n === null ? T("quote") : `${priceText(n, L.code)} ${g.per === "month" ? D["plans.per"] : T("per")}`, points: packPoints(D, pg, g.id, id) })) }))];
    check(one(h, /<h2\b[^>]*>([\s\S]*?)<\/h2>/) === flat(D[K.t]), `${tag} the category ${c.id} needs its name as an h2 (${K.t})`);
    // a starting price: the same sentence as on the home page, and a link to the page of the service
    const start = (h.match(new RegExp(`<article class="tier tier--from" id="start-${c.start}"[\\s\\S]*?<\\/article>`)) || [""])[0];
    check(c.start ? one(start, /<p class="tier__price">([\s\S]*?)<\/p>/) === flat(D[K.from]) && /<a class="textlink"/.test(start) && count(start, /<li\b/g) === 3 : !/tier--from/.test(h), `${tag} the category ${c.id} ${c.start ? `should open with its starting price (${K.from}), what it covers and a link` : "has no starting price of its own"}`);
    const parts = h.split(/<div class="tiers"/).slice(1);
    if (check(parts.length === groups.length, `${tag} the category ${c.id} should hold ${groups.length} group(s) of cards (found ${parts.length})`)) groups.forEach((g, j) => {
      const head = parts[j].slice(0, parts[j].indexOf('class="tier-grid')), cards = [...parts[j].matchAll(/<article class="tier ([\w-]+)" id="([\w-]+)">([\s\S]*?)<\/article>/g)];
      check(one(head, /<h3\b[^>]*>([\s\S]*?)<\/h3>/) === flat(g.t) && one(head, /<span class="tiers__per">([\s\S]*?)<\/span>/) === T(`tag.${g.per}`), `${tag} the group "${g.t}" needs its name as an h3 and says in words that its prices are per ${g.per}`);
      if (check(JSON.stringify(cards.map((m) => [m[1], m[2]])) === JSON.stringify(g.want.map((w) => [w.cls, w.id])), `${tag} the group "${g.t}" should hold the cards ${g.want.map((w) => w.id).join(", ")}, in this order`)) g.want.forEach((w, n) => {
        const x = cards[n][3], price = one(x, /<p class="tier__price">([\s\S]*?)<\/p>/);
        check(one(x, /<h4\b[^>]*>([\s\S]*?)<\/h4>/) === flat(w.name), `${tag} the card ${w.id} needs its name as an h4 ("${w.name}")`);
        check(price === flat(w.price), `${tag} the card ${w.id} should show "${flat(w.price)}" (found "${price}")`);
        check(w.points.length >= 2 && JSON.stringify([...x.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => textOf(m[1]))) === JSON.stringify(w.points.map((k) => flat(D[k]))), `${tag} the card ${w.id} should list its points ${w.points.join(", ")}, in order`);
      });
    });
  });
  check(count(main, /<article class="tier /g) === cats.filter((c) => c.start).length + Object.keys(PLANS).length + priceList(cfg).reduce((n, g) => n + Object.keys(g.packs).length, 0), `${tag} the page holds a price card that is not in src/site.json`);
  // e-invoicing has no price: one band after the last category says so and leads to its page
  const band = (main.match(/<div class="efa-band[^"]*"[\s\S]*?<\/a>\s*<\/div>/) || [""])[0], bandAt = main.indexOf(band);
  check(!!band && bandAt > main.lastIndexOf('<section class="pcat"') && textOf(band).includes(flat(T("efa.p"))) && !amountIn(textOf(band)) && resolveRef(subRel(pg, L.code), parseAttrs((band.match(/<a\b[^>]*>/) || [""])[0]).href || "").file === subRel(pgOf("efacture"), L.code), `${tag} the page should end with the e-invoicing band (${pg.dict}.efa.p), with no amount, leading to the e-invoicing page`);
}

// ---------- the trial e-invoice ("kind": "tool", /essai-facture-electronique/) ----------
// A visitor turns a PDF invoice into a TEIF file in the browser (assets/js/teif.js reads and writes, assets/js/essai.js runs the page, pdf.js opens the PDF). What must never break:
// nothing leaves the device, the page says that the file is a trial (unsigned, not registered, no legal value), and every sentence a script shows is in the page.
const PDFJS = "assets/vendor/pdfjs/";
const SAID = { js: (f) => (has("assets/js/" + f) ? read("assets/js/" + f) : "") };
function checkTool(tag, pg, L, D, { rel, main, html, at }) {
  const T = (k) => D[`${pg.dict}.${k}`], tool = main.slice(at("outil"), at("suite")), box = parseAttrs((tool.match(/<div class="ess"[^>]*>/) || [""])[0]), seen = textOf(tool);
  check(PAGES.some((p) => p && p.id === "efacture" && p.tryLink === pg.id), `src/site.json: the e-invoicing page should lead to the trial ("tryLink": "${pg.id}"): it is the page people find first`);
  // the files the script asks for: this site only, with their version, and the folder of the picture decoders
  for (const [k, file] of [["data-pdfjs", PDFJS + "pdf.js"], ["data-worker", PDFJS + "pdf.worker.js"], ["data-sample", "assets/efacture/exemple.pdf"]]) {
    const r = resolveRef(rel, box[k] || "");
    if (check(r.file === file && has(file), `${tag} ${k} of the trial tool should be ${file} on this site (found ${box[k] || "nothing"})`)) check((/\?v=([0-9a-f]{8})$/.exec(box[k]) || [])[1] === sha8(file), `${tag} ${k} carries an old version. Run node tools/build.mjs`);
  }
  check(resolveRef(rel, (box["data-codecs"] || "") + "jbig2_nowasm_fallback.js").file === PDFJS + "jbig2_nowasm_fallback.js", `${tag} data-codecs of the trial tool should be the folder ${PDFJS}`);
  // what the page must say, in the first screen, beside the button, on the result and inside the file
  check(textOf(main.slice(0, at("outil"))).includes(T("k1")) && textOf(main.slice(0, at("outil"))).includes(T("k3")) && seen.includes(T("drop.privacy")), `${tag} the page must say, before a file is chosen, that the invoice stays on the device (${pg.dict}.k1, ${pg.dict}.drop.privacy) and that the trial has no legal value (${pg.dict}.k3)`);
  const done = tool.slice(tool.indexOf('data-part="done"'));
  check([T("r.note"), T("r.badge"), T("r.c3"), T("r.c4")].every((x) => x && textOf(done).includes(x)), `${tag} the result must carry the notice (${pg.dict}.r.note), the badge and the two steps that remain (signature, El Fatoora)`);
  const NOT = { fr: [/ni signé/i, /ne remplace pas/i], en: [/neither signed nor registered/i, /does not replace/i], ar: [/غير مُمضى/, /لا يعوّض/] }[L.code] || [];
  check(NOT.every((re) => re.test(T("r.note") || "")) && /TEIF|El Fatoora|Tunisie TradeNet/.test(T("r.file") || "") && /ESSAI|TRIAL|تجربة/.test(T("r.file") || ""), `src/i18n/${L.code}.json: "${pg.dict}.r.note" must say that the file is not signed, not registered and does not replace an e-invoice; "${pg.dict}.r.file", written inside the file, must say it is a trial`);
  const hero = main.slice(0, at("outil"));
  check(/<div class="phero__media ess-art">\s*<figure class="stage"[^>]*aria-labelledby="stage-cap"[\s\S]*?<div class="stage__art" aria-hidden="true">/.test(hero) && textOf(hero).includes(T("stage.cap")) && textOf(hero).includes(D["mock.trial"]) && !textOf(hero).includes(D["mock.signed"]), `${tag} the drawing of the first screen shows a PDF that becomes a TEIF file, marked "${D["mock.trial"]}" (never "${D["mock.signed"]}"), with its caption in words`);
  check(/<a\b[^>]*class="btn btn-primary[^"]*"[^>]*\shref="#outil"/.test(hero) && textOf(hero).includes(T("cta")), `${tag} the first screen needs a main button to #outil saying ${pg.dict}.cta (on a small window the tool is below the fold)`);
  // every sentence and every place the scripts look for is in the page, and the page keeps none that no script uses
  const js = SAID.js("essai.js"), codes = new Set([...SAID.js("teif.js").matchAll(/(?:bad|warn)\([^;]*?"([a-z]+)"\)/g)].map((m) => m[1]).concat(["cin", "sejour", "mf", "need", "file"]));
  const inPage = (a) => new Set([...tool.matchAll(new RegExp(`\\sdata-${a}="([^"]+)"`, "g"))].map((m) => m[1]));
  const same = (what, want, got) => check([...want].every((x) => got.has(x)) && [...got].every((x) => want.has(x)), `${tag} ${what}: the page and assets/js/ disagree (page: ${[...got].join(", ")}; scripts: ${[...want].join(", ")})`);
  same("the sentences beside the fields (data-code)", codes, inPage("code"));
  const msgs = new Set([...js.matchAll(/say\(([^)]*)\)|says(?:\.push\(| = \[)([^;]*);|is: ("[a-z]+")/g)].flatMap((m) => [...(m[1] || m[2] || m[3] || "").matchAll(/"([a-z]+)"/g)].map((x) => x[1])).filter((x) => !["is", "PasswordException"].includes(x)));
  same("the sentences above the form (data-msg)", msgs, inPage("msg"));
  for (const a of inPage("act")) check(new RegExp(`\\b${a}(?::|, )|data-act="${a}"`).test(js), `${tag} the button data-act="${a}" does nothing: assets/js/essai.js does not know it`);
  const rates = [...(tool.match(/<select[^>]*data-l="vat"[\s\S]*?<\/select>/) || [""])[0].matchAll(/value="(\d+)"/g)].map((m) => +m[1]);
  check(JSON.stringify(rates) === JSON.stringify([19, 13, 7, 0]), `${tag} the VAT rates offered should be the Tunisian ones, 19, 13, 7 and 0 (found ${rates.join(", ")})`);
  for (const f of ["type", "number", "date", "due", "currency", "origin", "stamp", "fodec", "seller.name", "seller.id", "seller.street", "seller.zip", "seller.city", "buyer.type", "buyer.name", "buyer.id", "buyer.street", "buyer.zip", "buyer.city", "buyer.country"]) check((tool.match(new RegExp(`data-f="${f.replace(".", "\\.")}"`, "g")) || []).length === 1, `${tag} the trial needs exactly one field data-f="${f}"`);
  check(/<noscript>[\s\S]*?<\/noscript>/.test(tool) && /<div class="ess-says" role="status">/.test(tool), `${tag} the trial needs a sentence for visitors without JavaScript, and its messages in a role="status" block`);
  // after the trial: the three steps, the e-invoicing page, the last call
  const next = main.slice(at("suite"), at("faq"));
  check((next.match(/<li\b[^>]*class="how__step"/g) || []).length === TOOL.steps.length && [...next.matchAll(/<a\b[^>]*>/g)].some((m) => resolveRef(rel, parseAttrs(m[0]).href || "").file === subRel(pgOf("efacture"), L.code)), `${tag} #suite should hold ${TOOL.steps.length} steps and a link to the e-invoicing page`);
  const fin = main.slice(at("contact"));
  check(/<h2\b/.test(fin) && /\bbtn-primary\b/.test(fin) && /\shref="mailto:/.test(fin), `${tag} the last call needs a title, the WhatsApp button and the e-mail button`);
  // no promise that is not true: nobody approved or tested it, it is not called free (only the first conversation is)
  const OVER = /(homologu|agréé|approuvé|approved|certified|certifié|validé par (?:TTN|El Fatoora|Tunisie)|testé avec|tested (?:with|by)|garanti|guaranteed|officiel|official|معتمد|مصادق عليه|رسمي|gratuit|(?<!-)\bfree\b|مجاني)/i;
  const keys = Object.entries(DICT[L.code]).filter(([k, v]) => (k.startsWith(pg.dict + ".") || k.startsWith(`${EFA_DICT}.try.`) || k === "svc.efacture.try") && typeof v === "string"), over = keys.find(([, v]) => OVER.test(v));
  check(!over, `src/i18n/${L.code}.json: "${over && over[0]}" says "${over && OVER.exec(over[1])[0]}": the trial is a trial. Nobody approved, certified or tested it, and "free" is kept for the first conversation`);
  // the legal notice speaks of this page
  const LG = DICT[L.code], names = { fr: /page d’essai/i, en: /trial page/i, ar: /صفحة تجربة/ }[L.code];
  check(!names || names.test(LG["legal.data.p1"] || ""), `src/i18n/${L.code}.json: "legal.data.p1" should say what the trial page does with a PDF (read in the browser, not sent, not kept): the site is no longer without fields`);
}

function checkPagesConfig() {
  const kinds = new Set(["service", "tool", "prices", "products", "contact", "legal"]);
  check(PAGES.length > 0 && PAGE_IDS.every((id) => pgOf(id)), `src/site.json "pages" should define ${PAGE_IDS.join(", ")} (the menu, the footer and the home page link to them)`);
  check(PAGES.every((p) => p && kinds.has(p.kind) && /^[a-z][a-z0-9-]*$/.test(p.folder || "") && typeof p.dict === "string"), `every entry of "pages" needs a kind (${[...kinds].join(", ")}), a folder and a dict`);
  const folders = [...PAGES.map((p) => p.folder), ...PRODUCTS.map((P) => (productPath(cfg, P, "fr") || "").replace(/\//g, ""))];
  check(new Set(folders).size === folders.length, `two pages share a folder (${folders.join(", ")})`);
  for (const L of cfg.langs) for (const pg of PAGES) {
    const keys = [...["meta.title", "meta.desc", "eyebrow", "h1", "wa.text"], ...(["legal", "prices"].includes(pg.kind) ? [] : ["ld.desc"]), ...(pg.kind === "prices" ? ["lead", "note", "per", "quote", "from", "month", "tag.project", "tag.month", "cat.label", "efa.p", ...priceCats(cfg).filter((c) => !c.start).flatMap((c) => [`cat.${c.id}.t`, `cat.${c.id}.p`]), ...priceList(cfg).flatMap((g) => [`${g.id}.t`, `${g.id}.p`, ...Object.keys(g.packs).map((id) => `${g.id}.${id}.t`)])] : []), ...(pg.kind === "service" ? ["lead", "cta", "cta2", ...(pg.reel ? [] : ["stage.cap"]), "gain.title", "scope.title", "scope.lead", "steps.title", "x.eyebrow", "x.title", "x.p", "x.note", "x.cta", "faq.title"] : pg.kind === "tool" ? ["lead", "crumb", "cta", "stage.cap", "k1", "k3", "drop.privacy", "r.badge", "r.note", "r.file", "s.title", "s.lead", "s.cta", "faq.title"] : [])];
    const lack = keys.filter((k) => typeof DICT[L.code][`${pg.dict}.${k}`] !== "string" || !DICT[L.code][`${pg.dict}.${k}`].trim());
    check(lack.length === 0, `src/i18n/${L.code}.json: the ${pg.id} page lacks ${lack.map((k) => pg.dict + "." + k).join(", ")}`);
    if (pg.reel) {
      const lackReel = reelKeys(pg).filter((k) => typeof DICT[L.code][k] !== "string" || !DICT[L.code][k].trim());
      check(lackReel.length === 0, `src/i18n/${L.code}.json: the animated overview of the ${pg.id} page lacks ${lackReel.join(", ")}`);
    }
  }
}

// ---------- visit statistics: either off, or exactly the one self-hosted Umami script of src/site.json (see tools/analytics.mjs) ----------
function checkAnalytics() {
  const problems = analyticsProblems(cfg);
  check(problems.length === 0, `src/site.json "analytics": ${problems.join("; ")}`);
  check(ANALYTICS_TEXT_PROBLEMS.length === 0, `src/i18n: ${ANALYTICS_TEXT_PROBLEMS.join("; ")}`);
  const pagesFound = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(SITE, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!(dir === "" && e.name === "assets")) walk(rel); } else if (e.name.endsWith(".html")) pagesFound.push(rel);
    }
  })("");
  const OFF_CLAIMS = /aucun outil de mesure d’audience|aucun traceur|no visitor statistics tool|no trackers|ولا أداة لقياس الزيارات|ولا أدوات تتبّع/i;
  for (const f of pagesFound) {
    const html = read(f), is404 = f === "404.html";
    const tags = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => "data-website-id" in a);
    const want = ANALYTICS && !is404 ? 1 : 0;
    check(tags.length === want, `${f}: ${ANALYTICS ? "expected the visit-statistics script once" : "the visit statistics are off (src/site.json \"analytics\" is empty), but a tracking script is in the page"} (found ${tags.length})`);
    if (want && tags.length === 1) {
      check(isAnalyticsScript("script", tags[0]), `${f}: the statistics script must have exactly the attributes tools/analytics.mjs writes (src, website id, data-domains, Do Not Track, no search or hash)`);
      check(/data-website-id/.test((html.match(/<head>[\s\S]*?<\/head>/) || [""])[0]), `${f}: the statistics script belongs in <head>`);
    }
    const events = [...html.matchAll(/\sdata-umami-event(?:-[\w-]+)?="[^"]*"/g)].map((m) => m[0]);
    if (!ANALYTICS) check(events.length === 0 && !/data-umami/.test(html), `${f}: click events (data-umami-…) are in the page while the visit statistics are off`);
    else if (!is404) {
      for (const m of html.matchAll(/<a\b[^>]*>/g)) {
        const a = parseAttrs(m[0]);
        const wa = /^https:\/\/wa\.me\//.test(a.href || ""), mail = a.id === "mail-cta";
        if (wa) check(a["data-umami-event"] === "whatsapp-click" && ["hero", "final", "phone-bar", "footer", "contact-page", "float"].includes(a["data-umami-event-place"]), `${f}: a WhatsApp link should report "whatsapp-click" with its place: ${m[0].slice(0, 90)}`);
        if (mail) check(a["data-umami-event"] === "email-click" && a["data-umami-event-place"] === "final", `${f}: the e-mail button should report "email-click": ${m[0].slice(0, 90)}`);
        if (a["data-umami-event"] !== undefined) check(EVENT_NAMES.includes(a["data-umami-event"]), `${f}: unknown click event "${a["data-umami-event"]}"`);
      }
    }
  }
  // the wording must follow the setting: a page never says "no statistics" while the script runs, nor names Umami while it is off
  const texts = [...pagesFound.filter((f) => !f.startsWith("404")), "llms.txt", "llms-full.txt"].map((f) => [f, withoutCode(read(f))]);
  for (const [f, t] of texts) {
    if (ANALYTICS) check(!OFF_CLAIMS.test(t), `${f}: still says there is no statistics tool or tracker, but the visit statistics are on`);
    else check(!/Umami/i.test(t), `${f}: names Umami, but the visit statistics are off`);
  }
  if (ANALYTICS) for (const f of pagesFound.filter((f) => /(^|\/)legal\/index\.html$/.test(f))) check(read(f).includes(`<code dir="ltr">${ANALYTICS.host}</code>`) && /Umami/.test(read(f)), `${f}: the legal notice must name Umami and ${ANALYTICS.host}`);
}

checkAnalytics();
for (const L of cfg.langs) checkPage(L);
for (const P of PRODUCTS) for (const L of cfg.langs) checkProduct(P, L);
checkPagesConfig();
for (const pg of PAGES) for (const L of cfg.langs) checkSubpage(pg, L);
for (const [k, m, others] of [["title", subSeen.title, [seen.title, productSeen.title]], ["description", subSeen.desc, [seen.desc, productSeen.desc]]]) {
  for (const [v, tags] of m) check(tags.length === 1 && !others.some((o) => o.has(v)), `the ${k} of a page is identical on ${tags.join(", ")} or on another page ("${v.slice(0, 50)}…"): each page and each language needs its own`);
}
for (const [k, m] of [["product page title", productSeen.title], ["product page description", productSeen.desc]]) {
  for (const [v, tags] of m) check(tags.length === 1, `the ${k} is identical on ${tags.join(", ")} ("${v.slice(0, 50)}…"): each language needs its own`);
}
for (const [v, langs] of productSeen.label) check(!v || langs.size === 1, `the video description is identical on ${[...langs].join(", ")} ("${v.slice(0, 50)}…"): each language needs its own`);
for (const [k, m] of [["title", seen.title], ["meta description", seen.desc]]) {
  for (const [v, langs] of m) check(langs.length === 1, `the ${k} is identical on ${langs.join(", ")} ("${v.slice(0, 50)}…"): each language needs its own`);
}

// ---------- shared files ----------
// sitemap.xml
if (check(has("sitemap.xml"), "sitemap.xml is missing")) {
  const xml = read("sitemap.xml");
  const blocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  const locs = blocks.map((b) => (b.match(/<loc>([^<]+)<\/loc>/) || [])[1]);
  // one group per page: the home page and each product page, every one in all its languages
  const groups = [(code) => pageUrl(cfg, code), ...PAGES.map((pg) => (code) => subUrl(cfg, pg, code)), ...PRODUCTS.map((P) => (code) => productUrl(cfg, P, code))];
  check(JSON.stringify(locs.sort()) === JSON.stringify(groups.flatMap((g) => cfg.langs.map((l) => g(l.code))).sort()), `sitemap.xml should list exactly the ${groups.length * cfg.langs.length} pages (${cfg.langs.length} languages of the home page, of each page and of each product page; found: ${locs.join(", ")})`);
  for (const b of blocks) {
    const loc = (b.match(/<loc>([^<]+)<\/loc>/) || [])[1], g = groups.find((f) => cfg.langs.some((l) => f(l.code) === loc));
    const wantAlt = g ? [...cfg.langs.map((l) => `${l.code}=${g(l.code)}`), `x-default=${g(cfg.xDefault)}`].sort().join("|") : "";
    const alts = [...b.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`).sort().join("|");
    check(alts === wantAlt, `sitemap.xml: every <url> needs the full set of hreflang alternates (incl. itself and x-default); ${loc} does not have it`);
    check(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(b), "sitemap.xml: <lastmod> missing or not a date");
  }
}
// robots.txt
if (check(has("robots.txt"), "robots.txt is missing")) {
  const r = read("robots.txt");
  check(r.includes(`Sitemap: ${origin}/sitemap.xml`), "robots.txt should point to the sitemap");
  // Read the file the way a crawler does: consecutive User-agent lines share the rules that follow them.
  const groups = [];
  let cur = null;
  for (const raw of r.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && cur) cur.rules.push([key, val]);
  }
  const groupFor = (bot) => groups.find((g) => g.agents.includes(bot.toLowerCase())) || groups.find((g) => g.agents.includes("*"));
  const blocked = (bot) => { const g = groupFor(bot); return !!g && g.rules.some(([k, v]) => k === "disallow" && v === "/"); };
  const explicit = (bot) => groups.some((g) => g.agents.includes(bot.toLowerCase()));

  check(!blocked("*"), "robots.txt blocks the whole site");
  for (const bot of ["Googlebot", "Bingbot"]) check(!blocked(bot), `robots.txt blocks ${bot}, so the site could not appear in search`);
  for (const bot of AI_SEARCH) {
    check(explicit(bot), `robots.txt has no explicit rule for ${bot}`, "warn");
    check(!blocked(bot), `robots.txt blocks ${bot}, an AI assistant that answers questions with live web results`);
  }
  const trainOk = cfg.allowAiTraining === true;
  for (const bot of AI_TRAINING) {
    check(explicit(bot), `robots.txt has no explicit rule for ${bot}`, "warn");
    check(trainOk ? !blocked(bot) : blocked(bot), `robots.txt should ${trainOk ? "allow" : "block"} ${bot} ("allowAiTraining" is ${trainOk} in src/site.json)`);
  }
}
// llms.txt / llms-full.txt
if (check(has("llms.txt") && has("llms-full.txt"), "llms.txt and llms-full.txt are required")) {
  const l = read("llms.txt"), full = read("llms-full.txt");
  check(/^# GrowDev\n\n> .+/.test(l), "llms.txt must start with '# GrowDev' and a one-line summary in a blockquote");
  check(/Tunisia/.test(l) && /Odoo/.test(l), "llms.txt should state where GrowDev works (Tunisia) and what it does (Odoo, web, mobile)");
  for (const m of l.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    const r = resolveRef("llms.txt", m[1]);
    if (r.external) { check(false, `llms.txt links to another host: ${m[1]}`); continue; }
    if (check(has(r.file), `llms.txt links to a missing file: ${m[1]}`) && r.hash && r.file.endsWith(".html")) check(pageIds(r.file).has(r.hash), `llms.txt anchor does not exist: ${m[1]}`);
  }
  for (const L of cfg.langs) check(full.includes(pageUrl(cfg, L.code)), `llms-full.txt should contain the ${L.code} page`);
  // every other page is quotable too: listed once per language in llms.txt, one section per language in llms-full.txt
  for (const pg of PAGES) for (const L of cfg.langs) check(l.includes(`](${subUrl(cfg, pg, L.code)})`) && full.includes(`URL: ${subUrl(cfg, pg, L.code)}`), `llms.txt / llms-full.txt should carry the ${L.code} page "${pg.id}"`);
  // each product is quotable too: named with its version and system in llms.txt, one section per language in llms-full.txt, linking only to this site
  for (const P of PRODUCTS) {
    check(l.includes(`](${productUrl(cfg, P, "en")})`) && l.includes(`Version ${P.version}, ${P.os}`), `llms.txt should list ${P.name} (its English page, its version ${P.version} and ${P.os})`);
    for (const L of cfg.langs) check(l.includes(`](${productUrl(cfg, P, L.code)})`) && full.includes(`URL: ${productUrl(cfg, P, L.code)}`), `llms.txt / llms-full.txt should carry the ${L.code} page of ${P.name}`);
  }
  check(full.length > 8000, "llms-full.txt looks too short");
  // the confirmed clients are part of what an AI assistant can quote: once in llms.txt, once per language in llms-full.txt (none while every "confirmed" is false)
  for (const c of shownClients(cfg)) {
    check(l.includes(`\n- ${c.name}\n`), `llms.txt does not list the client "${c.name}"`);
    check(full.split(`\n- ${c.name}\n`).length - 1 === cfg.langs.length, `llms-full.txt should list the client "${c.name}" once per language (${cfg.langs.length} times)`);
  }
  // an assistant quotes these lines word for word: a product name keeps its capital ("specialised in Odoo", never "specialised in odoo")
  for (const [name, text] of [["llms.txt", l], ["llms-full.txt", full]]) {
    const lower = [...new Set(text.replace(/https?:\/\/\S+/g, " ").match(/\b(?:odoo|wordpress|prestashop|flutter|django|python)\b/g) || [])];
    check(lower.length === 0, `${name} writes a product name in lower case (${lower.join(", ")}); fix it where the line is built (tools/seo.mjs) or in the dictionary`);
  }
  // the price is a fact an assistant can quote: FAQ 1 opens with the starting prices, and llms.txt repeats that first sentence
  if (DICT.en) { const first = (DICT.en["faq.a1"].match(/^.+?[.!?](\s|$)/) || [DICT.en["faq.a1"]])[0].trim(); check(l.includes(first) && full.includes(first), "llms.txt and llms-full.txt should carry the first sentence of FAQ 1 (the starting prices)"); }
  // the founder's profiles are written as plain text (never as a markdown link to another host)
  for (const k of ["github", "linkedin"]) if (PROFILES[k]) check(l.includes(`: ${PROFILES[k]}\n`) && !l.includes(`](${PROFILES[k]}`), `llms.txt should write the founder's ${k} address as plain text (${PROFILES[k]})`);
}
// ---------- identity: one address, one contact e-mail ----------
// "url" and "email" in src/site.json are the only truth. The pages, the dictionaries, the llms files and 404.html are built from them or checked
// against them, so a leftover of an earlier address (the old host, the old mailbox) fails the build instead of reaching a visitor's mail client.
// "legacyHosts" lists the hosts the site used to have; none of them may be written anywhere in the built site.
{
  const legacy = Array.isArray(cfg.legacyHosts) ? cfg.legacyHosts : [];
  const mail = typeof cfg.email === "string" ? cfg.email.trim() : "";
  const validMail = /^[^\s@]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(mail);
  check(validMail, `"email" in src/site.json is not an e-mail address (got ${JSON.stringify(cfg.email)})`);
  check(legacy.every((h) => typeof h === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) && h !== hostname), `"legacyHosts" in src/site.json must be plain host names (no https://, no path) and must not contain the current host ${hostname}`);
  if (!hostname.endsWith(".github.io") && validMail) check(mail.toLowerCase().endsWith("@" + hostname), `the contact address ${mail} is not on the site's own domain ${hostname}; visitors may take "GrowDev" and that address for two companies (docs/UX-AUDIT.md)`, "warn");
  const pageFiles = [...cfg.langs.map((L) => (L.path === "/" ? "index.html" : L.path.slice(1) + "index.html")), ...PAGES.flatMap((pg) => cfg.langs.map((L) => subPath(cfg, pg, L.code).slice(1) + "index.html")), ...PRODUCTS.flatMap((P) => cfg.langs.map((L) => productPath(cfg, P, L.code).slice(1) + "index.html"))];
  const files = [...pageFiles, "404.html", ...cfg.langs.map((L) => `assets/js/dict-${L.code}.js`), "llms.txt", "llms-full.txt", "sitemap.xml", "robots.txt", "site.webmanifest"].filter(has);
  const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z][A-Za-z0-9-]*)*\.[A-Za-z]{2,}/g;   // a name, an @, a host that starts with a letter (so "logo@2x.png" is not an address)
  for (const f of files) {
    const text = read(f);
    const others = [...new Set((text.match(MAIL) || []).filter((a) => a.toLowerCase() !== mail.toLowerCase()))];
    check(others.length === 0, `${f} contains an e-mail address other than ${mail}: ${others.join(", ")}. Change it at the source: src/site.json, src/partials/final.html, src/partials/footer.html, src/contact.template.html and site/404.html (once per language) each write the address`);
    // the address of the source repository may contain an old host name (the repository kept its name when the site moved to its own domain)
    const scan = cfg.repo ? text.split(cfg.repo).join("") : text;
    const old = legacy.filter((h) => scan.includes(h));
    check(old.length === 0, `${f} still mentions an earlier address of the site: ${old.join(", ")}`);
  }
  // every page and the 404 page offer the configured address
  for (const f of [...pageFiles, "404.html"].filter(has)) check(read(f).includes(`href="mailto:${mail}`), `${f} has no mailto: link to ${mail}`);
}
// GitHub Pages essentials
check(new URL(origin).pathname === "/", `"url" in src/site.json must be the root of a host, without a path (got ${origin})`);
if (hostname.endsWith(".github.io")) check(!has("CNAME"), `CNAME must not exist on a github.io address (it is only for custom domains); run the build to remove it`);
else check(has("CNAME") && read("CNAME").trim() === hostname, `CNAME should contain exactly ${hostname}`);
check(has(".nojekyll"), ".nojekyll is missing (GitHub Pages would run Jekyll)");
check(has("favicon.ico") && has("assets/img/favicon.svg") && has("assets/img/apple-touch-icon.png"), "favicon.ico, favicon.svg or apple-touch-icon.png is missing");
if (check(has("404.html"), "404.html is missing")) {
  const h = read("404.html");
  check(/<meta name="robots" content="noindex">/.test(h), "404.html should be noindex");
  for (const l of cfg.langs) check(h.includes(`lang="${l.code}"`) && h.includes(`href="${l.path}"`), `404.html should offer the ${l.code} version`);
  for (const m of h.matchAll(/<(?:link|script|img)\b[^>]*(?:href|src)="([^"]+)"/g)) { const r = resolveRef("404.html", m[1]); if (!r.skip && !r.external) { if (check(has(r.file), `404.html points to a missing file: ${m[1]}`) && !/\srel="(?:icon|apple-touch-icon|manifest)"/.test(m[0])) checkVersion("404.html", m[1], r); } }
}
if (check(has("site.webmanifest"), "site.webmanifest is missing")) {
  try {
    const wm = JSON.parse(read("site.webmanifest"));
    check(wm.name === "GrowDev" && wm.icons && wm.icons.every((i) => has("assets/img/" + path.basename(i.src))), "site.webmanifest: name or icons are wrong");
  } catch (e) { check(false, "site.webmanifest is not valid JSON"); }
}
// CSS url() references
{
  const css = read("assets/css/styles.css");
  for (const m of css.matchAll(/url\(["']?([^)"']+)["']?\)/g)) {
    if (/^(data:|#)/.test(m[1])) continue;
    check(fs.existsSync(path.join(SITE, "assets/css", m[1])), `styles.css references a missing file: ${m[1]}`);
  }
  check(!/https?:\/\//.test(css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/xmlns=['"]?http[^'" >)]+/g, "")), "styles.css loads something from another host");
  // a font file that no @font-face asks for is weight for nothing, and a licence line for a font the site no longer uses
  if (has("assets/fonts")) for (const f of fs.readdirSync(path.join(SITE, "assets/fonts"))) check(css.includes(`fonts/${f}`), `assets/fonts/${f} is not used by styles.css (delete the file, and its credit in README.md)`, "warn");
  // a share image that no page points at (a page that was removed, or renamed)
  if (has("assets/img")) for (const f of fs.readdirSync(path.join(SITE, "assets/img"))) if (/^og-.*\.jpg$/.test(f)) check(ogUsed.has(f), `assets/img/${f} is not used by any page (delete the file, or check "pages" in src/site.json)`, "warn");
}
// ---------- the workflows that publish the site and watch it ----------
// live-check.yml starts after the deploy workflow, found by its NAME: rename one and not the other and the live check silently stops running.
{
  const wf = (f) => { const p = path.join(ROOT, ".github/workflows", f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null; };
  const pagesYml = wf("pages.yml"), liveYml = wf("live-check.yml");
  if (pagesYml && liveYml) {
    const deployName = ((pagesYml.match(/^name:\s*(.+?)\s*$/m) || [])[1] || "").replace(/^["']|["']$/g, "");
    const watched = (liveYml.match(/workflows:\s*\[\s*"([^"]+)"\s*\]/) || [])[1];
    check(deployName !== "" && watched === deployName, `.github/workflows/live-check.yml watches the workflow "${watched}", but pages.yml is named "${deployName}": the live check would never start after a deploy`);
    check(/bash tools\/verify-launch\.sh/.test(liveYml) && fs.existsSync(path.join(ROOT, "tools/verify-launch.sh")), ".github/workflows/live-check.yml should run tools/verify-launch.sh, and that file should exist");
  }
}

// ---------- prices: only the approved starting prices ----------
// Decision of 18 Dec 2026 (the owner, reversing the "no price" rule of 25 Nov): the site shows where each offer starts, before tax, in DT.
// The figures live once in src/site.json "prices"; the dictionaries write them out in each language. The page-level rules (text, attributes,
// meta tags, JSON-LD) are in checkPage and checkSubpage; these cover the configuration, the three source dictionaries, the 404 page and the files
// written for AI assistants. A price changes in src/site.json and in the dictionaries together, or the check fails.
{
  const P = cfg.prices || {}, F = P.from || {}, WANT = ["site", "shop", "mobile", "odoo"];
  check(P.currency === "DT" && P.tax === "HT" && /^\d{4}-\d{2}-\d{2}$/.test(P.approved || ""), `src/site.json: "prices" needs "currency": "DT", "tax": "HT" and the date the owner approved the figures ("approved": "YYYY-MM-DD")`);
  check(JSON.stringify(Object.keys(F).sort()) === JSON.stringify([...WANT].sort()) && WANT.every((k) => Number.isInteger(F[k]) && F[k] > 0), `src/site.json: "prices.from" must give a whole positive number for ${WANT.join(", ")}`);
  // the monthly Odoo support plans (owner, 20 Dec 2026): whole amounts, HT, per month, the date he gave them
  const PL = P.plans || {};
  check(JSON.stringify(Object.keys(PL)) === JSON.stringify(["bronze", "silver", "gold"]) && Object.values(PL).every((v) => Number.isInteger(v) && v > 0) && P.plansPer === "month" && /^\d{4}-\d{2}-\d{2}$/.test(P.plansApproved || ""), `src/site.json: "prices.plans" must give bronze, silver and gold as whole numbers, with "plansPer": "month" and "plansApproved": "YYYY-MM-DD"`);
  for (const L of cfg.langs) {
    const D = DICT[L.code], HT = { fr: /\bHT\b/, en: /excluding VAT/, ar: /دون اعتبار الأداءات/ }[L.code], MONTH = { fr: /\bmois\b/, en: /\bmonth\b/, ar: /شهر/ }[L.code];
    for (const id of Object.keys(PL)) { const said = amountsIn(D[`plan.${id}.price`] || "").map((a) => a.replace(/\D/g, "")); check(said.length === 1 && said[0] === String(PL[id]), `src/i18n/${L.code}.json: "plan.${id}.price" should state ${PL[id]} DT (src/site.json "prices.plans")`); }
    // the price page of Odoo says each plan in one line: its amount, before tax, per month
    Object.keys(PL).forEach((id, i) => { const k = `prx.x.c${i + 1}`, said = amountsIn(D[k] || "").map((a) => a.replace(/\D/g, "")); check(said.length === 1 && said[0] === String(PL[id]) && (!HT || HT.test(D[k])) && (!MONTH || MONTH.test(D[k])), `src/i18n/${L.code}.json: "${k}" should state the ${id} plan, ${PL[id]} DT per month before tax (src/site.json "prices.plans")`); });
    { const said = amountsIn(D["plans.more"] || "").map((a) => a.replace(/\D/g, "")); check(said.length === 1 && said[0] === String(Math.min(...Object.values(PL))) && (!HT || HT.test(D["plans.more"])) && (!MONTH || MONTH.test(D["plans.more"])), `src/i18n/${L.code}.json: "plans.more" should state the lowest monthly plan, ${Math.min(...Object.values(PL))} DT per month before tax`); }
    if (HT && MONTH) check(HT.test(D["plans.per"] || "") && MONTH.test(D["plans.per"] || ""), `src/i18n/${L.code}.json: "plans.per" should say the plan prices are per month and before tax`);
  }
  // the price list (owner, 28 Dec 2026): whole amounts or null ("on quote"), a date, rising prices in each group, and the same first price as the rest of the site
  const GL = priceList(cfg), first = (id) => Math.min(...Object.values((GL.find((g) => g.id === id) || { packs: {} }).packs).filter((n) => n !== null));
  check(GL.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test((cfg.priceList || {}).approved || "") && cfg.priceList.currency === "DT" && cfg.priceList.tax === "HT", `src/site.json: "priceList" needs "currency": "DT", "tax": "HT", its groups and the date the owner approved the figures ("approved": "YYYY-MM-DD")`);
  check(GL.every((g) => /^[a-z]+$/.test(g.id || "") && /^[a-z]+$/.test(g.anchor || "") && ["project", "month"].includes(g.per) && Object.values(g.packs || {}).length > 1 && Object.values(g.packs).every((n) => n === null || (Number.isInteger(n) && n > 0))), `src/site.json: each group of "priceList" needs "id", "anchor", "per" (project or month) and "packs" (whole numbers of DT, or null for "on quote")`);
  check(GL.every((g) => { const v = Object.values(g.packs).filter((n) => n !== null); return v.every((n, i) => i === 0 || n > v[i - 1]); }), `src/site.json: the packs of a group of "priceList" go from the lowest price to the highest`);
  for (const id of ["site", "shop"]) check(first(id) === F[id], `src/site.json: the first ${id} pack (${first(id)} DT, "priceList") and the starting price of the site ("prices.from.${id}", ${F[id]} DT) must be the same figure`);
  // which figures each text must carry
  const NEEDS = { "svc.odoo.from": ["odoo"], "svc.web.from": ["site", "shop"], "svc.mob.from": ["mobile"], "faq.a1": WANT, "odoo.a1": ["odoo"], "web.a1": ["site", "shop"], "mob.a1": ["mobile"], "wp.a1": ["site", "shop"], "dig.a4": WANT, "prx.h1": ["odoo"], "prx.a1": ["odoo"] };
  const text = (f) => (has(f) ? read(f) : "");
  for (const L of cfg.langs) {
    const D = DICT[L.code];
    const hit = Object.entries(D).find(([k, v]) => typeof v === "string" && (EFA_DICT && k.startsWith(EFA_DICT + ".") ? strayAmountOrFine : strayAmount)(v));
    check(!hit, `src/i18n/${L.code}.json: "${hit && hit[0]}" states an amount that is not an approved price ("${hit && strayAmount(hit[1])}")`);
    for (const [k, ids] of Object.entries(NEEDS)) {
      const said = new Set(amountsIn(D[k] || "").map((a) => a.replace(/\D/g, "")));
      const missing = ids.filter((id) => !said.has(String(F[id])));
      check(missing.length === 0, `src/i18n/${L.code}.json: "${k}" should state the starting price of ${missing.join(", ")} (${missing.map((id) => F[id]).join(", ")} DT, src/site.json "prices")`);
    }
    // the prices are before tax, and the Odoo one is for Odoo Community (owner, 19 Dec: no licence to pay, so no "licence not included" line): each language names it where it gives the Odoo figure
    const HT = { fr: /\bHT\b/, en: /excluding VAT/, ar: /دون اعتبار الأداءات/ }[L.code], NOLIC = /licence (?:Odoo )?non incluse|licence not included|دون احتساب (?:ال)?رخصة/;
    if (HT) for (const k of Object.keys(NEEDS)) check(HT.test(D[k] || ""), `src/i18n/${L.code}.json: "${k}" gives a price without saying it is before tax`);
    for (const k of ["svc.odoo.from", "faq.a1", "odoo.a1", "dig.a4", "prx.a1"]) check(/Odoo Community/.test(D[k] || "") && !NOLIC.test(D[k] || ""), `src/i18n/${L.code}.json: "${k}" gives the Odoo price: it must name Odoo Community and carry no "licence not included" line`);
  }
  for (const f of ["404.html", "llms.txt", "llms-full.txt", "site.webmanifest"].filter(has)) {
    const found = (f === "llms-full.txt" ? strayAmountOrFine : strayAmount)(decode(f.endsWith(".html") ? withoutCode(read(f)) : read(f)));
    check(!found, `${f} states an amount that is not an approved price ("${found}")`);
  }
}

// ---------- the e-invoicing page (owner, 23 Dec 2026): the law as it stood on the day it was checked ----------
// Sources: finance laws 2025 (art. 71, the fines), 2026 (art. 53, service providers since 1 Jan 2026) and 2027 (art. 73, fines from 1 Jan 2028; the obligation stays), idaraty.tn, elfatoora.tn.
// The page quotes the fines of src/site.json "efacture.fines", says the date the rules were checked, and a warning comes back after six months so that nobody forgets to check them again.
{
  const pg = PAGES.find((p) => p && p.id === "efacture"), F = EFA.fines || {};
  if (check(!!pg && !!EFA_DICT, `src/site.json "pages" should hold the e-invoicing page ("id": "efacture")`)) {
    check(JSON.stringify(Object.keys(F)) === JSON.stringify(["perPaperInvoiceMin", "perPaperInvoiceMax", "cap"]) && Object.values(F).every((n) => Number.isInteger(n) && n > 0) && F.perPaperInvoiceMin < F.perPaperInvoiceMax && F.perPaperInvoiceMax < F.cap && /^\d{4}-\d{2}-\d{2}$/.test(EFA.checked || "") && /^\d{4}-\d{2}-\d{2}$/.test(EFA.finesFrom || "") && Array.isArray(EFA.sources) && EFA.sources.length > 0, `src/site.json "efacture" needs "checked" (YYYY-MM-DD), "fines" (perPaperInvoiceMin, perPaperInvoiceMax, cap: whole numbers of DT), "finesFrom" (YYYY-MM-DD) and "sources"`);
    const age = (Date.now() - Date.parse(EFA.checked)) / 864e5;
    check(!(age > 183), `the e-invoicing rules were checked on ${EFA.checked}, more than six months ago: check them again (finance law, El Fatoora), then update the page and "efacture.checked" in src/site.json`, "warn");
    const [y, m, d] = String(EFA.checked || "").split("-").map(Number), fromYear = String(EFA.finesFrom || "").slice(0, 4);
    const MONTHS = { fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"], en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], ar: ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"] };
    for (const L of cfg.langs) {
      const D = DICT[L.code], plain = (k) => String(D[k] || "").replace(/(\d)[\s\u00a0\u202f,.](?=\d{3}(?!\d))/g, "$1");   // "50 000" and "50,000" read as 50000
      for (const k of [`${EFA_DICT}.g2.p`, `${EFA_DICT}.a3`]) check(Object.values(F).every((n) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(plain(k))) && plain(k).includes(fromYear), `src/i18n/${L.code}.json: "${k}" should state the fines of src/site.json "efacture.fines" (${Object.values(F).join(", ")} DT) and the year they start (${fromYear})`);
      check(plain(`${EFA_DICT}.tn.r5.p`).includes(fromYear), `src/i18n/${L.code}.json: "${EFA_DICT}.tn.r5.p" should say the year the fines start (${fromYear})`);
      // the Odoo module (owner's choice, 23 Dec 2026): the page says what it does, never that TTN approved or tested it (only a simulation and a test certificate were used)
      const OVERCLAIM = /(homologu|agréé|approuvé|approved|certified|certifié|validé par (?:TTN|El Fatoora)|testé avec (?:TTN|El Fatoora)|tested (?:with|by) (?:TTN|El Fatoora)|conforme garanti|conformité garantie|guaranteed|معتمد|مصادق عليه)/i;
      const over = Object.entries(D).find(([k, v]) => k.startsWith(EFA_DICT + ".") && typeof v === "string" && OVERCLAIM.test(v));
      check(!over, `src/i18n/${L.code}.json: "${over && over[0]}" says "${over && OVERCLAIM.exec(over[1])[0]}": the e-invoicing page may say what the Odoo module does, not that TTN or anyone approved, certified or tested it`);
      const note = String(D[`${EFA_DICT}.tn.note`] || "");
      check(!MONTHS[L.code] || (new RegExp(`(?<!\\d)${d}(?!\\d)`).test(note) && note.includes(String(y)) && note.includes(MONTHS[L.code][m - 1])), `src/i18n/${L.code}.json: "${EFA_DICT}.tn.note" should say the day the rules were checked (${EFA.checked}, src/site.json "efacture.checked")`);
    }
  }
}

// ---------- clients (the logo wall) ----------
// The list lives in src/site.json ("clients": [{ "name", "logo", "lang"?, "confirmed" }]). The build turns the clients with "confirmed": true into the row of logos under the
// button of the home page's first screen and into the lists in llms.txt; the per-page checks (checkPage above) compare each home page with it, and the CSS checks are in the theme section below.
{
  const CL = CLIENTS, dir = "assets/img/clients";
  check(cfg.clients === undefined || Array.isArray(cfg.clients), `src/site.json: "clients" must be a list`);
  const names = CL.map((c) => String(c.name).trim().toLowerCase());
  check(new Set(names).size === names.length, `src/site.json: two clients have the same name`);
  check(new Set(CL.map((c) => c.logo)).size === CL.length, `src/site.json: two clients use the same logo file`);
  for (const c of CL) {
    check(typeof c.name === "string" && c.name.trim() !== "" && typeof c.logo === "string" && c.logo.trim() !== "", `src/site.json: every client needs a "name" and a "logo" file name (got ${JSON.stringify(c)})`);
    check(typeof c.confirmed === "boolean", `src/site.json: client "${c.name}" needs "confirmed": true or false (a logo goes live only after that client has agreed in writing)`);
    if (c.lang !== undefined) check(cfg.langs.some((o) => o.code === c.lang), `src/site.json: client "${c.name}" has an unknown "lang" (${c.lang}); use one of ${cfg.langs.map((o) => o.code).join(", ")}`);
    if (/[؀-ۿ]/.test(c.name || "")) check(c.lang === "ar", `src/site.json: the client name "${c.name}" is written in Arabic, so it needs "lang": "ar" (screen readers use it to pronounce the name)`);
  }
  // a logo nobody shows is weight for nothing
  if (has(dir)) {
    const used = new Set(CL.map((c) => c.logo));
    for (const f of fs.readdirSync(path.join(SITE, dir))) check(used.has(f), `${dir}/${f} is not used by any client in src/site.json (delete the file, or add the client)`, "warn");
  } else check(!CL.length, `${dir}/ is missing but src/site.json lists clients`);
}

// ---------- keyboard focus ----------
// Every control shows a 2 px ring when it has keyboard focus (the global :focus-visible rule). The project builder's fields once switched it off and relied on a
// border colour change: in the light theme that goes from a grey to a blue of almost the same lightness (1.09:1, measured on 26 Nov 2026), so a keyboard user could lose their place.
{
  const focusCss = has("assets/css/styles.css") ? read("assets/css/styles.css") : "";
  check(/(?:^|\n):focus-visible\s*\{[^}]*outline\s*:\s*2px\s+solid\s+var\(--grow-ink\)/.test(focusCss), `styles.css: the global :focus-visible rule (2px solid var(--grow-ink)) is missing: controls would show no ring for keyboard users`);
}

// ---------- theme: light / dark ----------
// The site has two themes: "dark" (the GrowDev look, defined in :root) and "light" (:root[data-theme="light"], same names, other values).
// A visitor switches with the toggle in the header; the wave that plays on the switch is drawn by assets/js/theme.js.
// These checks keep the two themes in step, so that a colour added later cannot silently be unreadable in one of them.
{
  const DEFAULT_THEME = cfg.defaultTheme || "light";
  const THEME_COLOR = { dark: "#181818", light: "#fafaf7", ...(cfg.themeColor || {}) };
  check(["dark", "light", "system"].includes(DEFAULT_THEME), `src/site.json: "defaultTheme" must be "dark", "light" or "system" (got "${DEFAULT_THEME}")`);

  // --- colour helpers (WCAG 2 relative luminance) ---
  const hexRGB = (h) => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (h) => { const [r, g, b] = hexRGB(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const isHex = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v || "");

  // --- the two token blocks of styles.css ---
  const css = has("assets/css/styles.css") ? read("assets/css/styles.css") : "";
  const darkBlock =(css.match(/(?:^|\n)(:root\{[\s\S]*?\n\})/) || [])[1] || "";
  const lightBlock = (css.match(/(?:^|\n)(:root\[data-theme="light"\]\{[\s\S]*?\n\})/) || [])[1] || "";
  const tokensOf = (b) => Object.fromEntries([...b.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)[;}]/g)].map((m) => [m[1], m[2].trim()]));
  const dark = tokensOf(darkBlock), light = tokensOf(lightBlock);
  const L = { ...dark, ...light };                       // what the light theme really sees: its own values, the rest inherited
  check(Object.keys(dark).length > 20 && Object.keys(light).length > 20, "styles.css: could not read the theme tokens (:root and :root[data-theme=\"light\"] blocks)");

  // Tokens that are the same in both themes on purpose (typography, geometry, and values built from other tokens). Everything else needs a light value.
  const SHARED = new Set(["--ease", "--ease-toggle", "--font-body", "--font-display", "--gut", "--header-h", "--on-btn", "--logo-plate", "--r-btn", "--r-card", "--r-toggle", "--wrap"]);
  const missing = Object.keys(dark).filter((k) => !(k in light) && !SHARED.has(k));
  check(missing.length === 0, `styles.css: ${missing.join(", ")} defined for the dark theme only. Give each a value in :root[data-theme="light"] (or list it as shared in tools/check.mjs if it is the same in both)`);
  const stray = Object.keys(light).filter((k) => !(k in dark));
  check(stray.length === 0, `styles.css: ${stray.join(", ")} defined for the light theme only; the dark theme (:root) needs it too`);

  // --- the colour of the phone's address bar equals the page background, in each theme ---
  for (const th of ["dark", "light"]) {
    const bg = (th === "dark" ? dark : L)["--bg"];
    check(isHex(bg) && bg.toLowerCase() === THEME_COLOR[th].toLowerCase(), `styles.css --bg (${th}) is ${bg} but the ${th} theme-color is ${THEME_COLOR[th]} (src/site.json "themeColor"): the browser bar would not match the page`);
  }

  // --- the footer is dark in both themes: its own surface and texts, and the round WhatsApp button ---
  { const css = read("assets/css/styles.css"), all = (n) => [...css.matchAll(new RegExp(`(?<![\\w-])${n}:(#[0-9a-f]{6})(?=[;}])`, "gi"))].map((m) => m[1]);
    for (const [fg, bg, min] of [["--foot-ink", "--foot", 4.5], ["--foot-ink-2", "--foot", 4.5], ["--foot-accent", "--foot", 4.5], ["--foot-ink", "--foot-line", 3], ["--on-btn", "--wa", 3], ["--on-btn", "--wa-hover", 3]]) { const f = all(fg), b = all(bg); check(f.length === 2 && b.length === 2 && f.every((c, i) => ratio(c, b[i]) >= min), `styles.css: ${fg} on ${bg} must have a contrast of ${min}:1 in both themes`); } }
  // --- contrast: text 4.5:1, graphics and large gradient text 3:1, on every surface of the theme ---
  const resolve = (T, name, depth = 0) => {
    const v = T[name]; if (v === undefined) return null;
    const m = v.match(/^var\((--[\w-]+)\)$/);
    if (m && depth < 4) return resolve(T, m[1], depth + 1);
    return v;
  };
  const stopsOf = (T, name) => [...String(resolve(T, name) || "").matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0]);
  const SURF = ["--bg", "--bg-2", "--panel", "--panel-2"];
  for (const [th, T] of [["dark", dark], ["light", L]]) {
    const surf = SURF.map((n) => [n, resolve(T, n)]);
    check(surf.every(([, v]) => isHex(v)), `styles.css (${th}): the surface colours ${SURF.join(", ")} must be plain #rrggbb values (the contrast check needs them)`);
    if (!surf.every(([, v]) => isHex(v))) continue;
    const need = (names, min, what) => {
      for (const n of names) {
        const fg = resolve(T, n);
        if (!check(isHex(fg), `styles.css (${th}): ${n} must be a plain #rrggbb value so that its contrast can be checked`)) continue;
        for (const [sn, sv] of surf) check(ratio(fg, sv) >= min, `styles.css (${th}): ${what} ${n} (${fg}) on ${sn} (${sv}) has contrast ${ratio(fg, sv).toFixed(2)}:1, below ${min}:1`);
      }
    };
    need(["--ink", "--ink-2", "--muted", "--grow-ink"], 4.5, "text colour");
    need(["--grow"], 3, "graphic colour");
    // text on the green buttons (rest and hover) and on the tinted panels
    const onBtn = resolve(T, "--on-btn");
    for (const n of ["--btn", "--btn-hover"]) { const c = resolve(T, n); check(isHex(onBtn) && isHex(c) && ratio(onBtn, c) >= 4.5, `styles.css (${th}): button text ${onBtn} on ${n} (${c}) has contrast ${isHex(c) && isHex(onBtn) ? ratio(onBtn, c).toFixed(2) : "?"}:1, below 4.5:1`); }
    const tint = resolve(T, "--tint");
    for (const n of ["--ink", "--ink-2", "--grow-ink"]) { const c = resolve(T, n); check(isHex(tint) && isHex(c) && ratio(c, tint) >= 4.5, `styles.css (${th}): ${n} (${c}) on --tint (${tint}) has contrast ${isHex(c) && isHex(tint) ? ratio(c, tint).toFixed(2) : "?"}:1, below 4.5:1`); }
  }

  // --- no colour written directly in a rule: it would look the same in both themes ---
  // Colours built from tokens (rgba(var(--g-rgb), .3)) are fine. These few are drawn the same in both themes on purpose.
  const ALLOWED_RAW = new Set(["#000"]); // the mask cut of the theme toggle
  const rules = css.replace(darkBlock, "").replace(lightBlock, "");
  const raw = [...rules.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(?!var\()[^)]*\)|hsla?\([^)]*\)/g)].map((m) => m[0].replace(/\s+/g, "").toLowerCase());
  const bad = [...new Set(raw.filter((c) => !ALLOWED_RAW.has(c)))];
  check(bad.length === 0, `styles.css: colour(s) written directly in a rule: ${bad.join(", ")}. Use a token from the theme blocks (or, if it must be the same in both themes, add it to ALLOWED_RAW in tools/check.mjs)`);
  const lightOnly = (css.match(/:root\[data-theme="light"\][^{]*\{/g) || []).length;
  check(lightOnly >= 1, "styles.css: no light-theme override rules found");

  const MARKUP_OK = new Set(["#fff"]); // the toggle's mask
  const markupFiles = [path.join(ROOT, "src/index.template.html"), path.join(ROOT, "src/product.template.html"), ...["service", "tool", "products", "contact", "legal"].map((n) => path.join(ROOT, `src/${n}.template.html`)), ...(fs.existsSync(path.join(ROOT, "src/partials")) ? fs.readdirSync(path.join(ROOT, "src/partials")).sort().map((f) => path.join(ROOT, "src/partials", f)) : [])].filter((f) => fs.existsSync(f));
  const tplAll = markupFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  check(!/<(?:linear|radial)Gradient\b/.test(tplAll) && !/(?:linear|radial|conic)-gradient\(/.test(css), "the design is flat: no gradient in the templates or in styles.css");
  const strayMarkup = [...new Set([...tplAll.replace(/<style[\s\S]*?<\/style>/g, "").matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map((m) => m[0].toLowerCase()))].filter((c) => !MARKUP_OK.has(c));
  check(strayMarkup.length === 0, `the templates (src/index.template.html, src/product.template.html, src/partials/): colour(s) written in the markup: ${strayMarkup.join(", ")}. Colours belong in styles.css, where each theme can change them`);

  // --- every page: default theme, browser-bar colours, toggle, scripts in the right order ---
  const themePages = [...cfg.langs.map((Lg) => ({ Lg, rel: Lg.path === "/" ? "index.html" : Lg.path.slice(1) + "index.html", tag: `[${Lg.code}]`, product: false, home: true })),
    ...PAGES.flatMap((pg) => cfg.langs.map((Lg) => ({ Lg, rel: subPath(cfg, pg, Lg.code).slice(1) + "index.html", tag: `[${Lg.code}/${pg.id}]`, product: false }))),
    ...PRODUCTS.flatMap((P) => cfg.langs.map((Lg) => ({ Lg, rel: productPath(cfg, P, Lg.code).slice(1) + "index.html", tag: `[${Lg.code}/${P.id}]`, product: true })))];
  for (const { Lg, rel, tag, product, home } of themePages) {
    if (!has(rel)) continue;
    const html = read(rel);
    const root = parseAttrs((html.match(/<html\b[^>]*>/) || [""])[0]);
    check(root["data-theme-default"] === DEFAULT_THEME, `${tag} <html data-theme-default> is "${root["data-theme-default"]}" but src/site.json says "${DEFAULT_THEME}"`);
    const bar = parseAttrs((html.match(/<meta\b[^>]*name="theme-color"[^>]*>/) || [""])[0]);
    check(bar["data-dark"] === THEME_COLOR.dark && bar["data-light"] === THEME_COLOR.light, `${tag} theme-color needs data-dark="${THEME_COLOR.dark}" data-light="${THEME_COLOR.light}" (the script swaps them with the theme)`);
    check(bar.content === THEME_COLOR[DEFAULT_THEME === "light" ? "light" : "dark"], `${tag} theme-color content is ${bar.content}, expected the ${DEFAULT_THEME === "light" ? "light" : "dark"} colour for the first paint`);
    // boot.js applies the theme before the first paint, so it must run from <head>, without defer or async
    const head = (html.match(/<head>([\s\S]*?)<\/head>/) || [])[1] || "";
    const boot = (head.match(/<script\b[^>]*boot\.js[^>]*>/) || [])[0] || "";
    check(!!boot && !/\b(defer|async)\b/.test(boot), `${tag} boot.js must be a plain <script> in <head> (no defer/async): it sets the theme before the first paint, so the page never flashes`);
    const iTheme = html.search(/<script\b[^>]*assets\/js\/theme\.js/), iMain = html.search(/<script\b[^>]*assets\/js\/main\.js/);
    check(iTheme > -1 && iMain > -1 && iTheme < iMain, `${tag} theme.js must load before main.js`);
    // story.js moves the order story of the home page and nothing else: the home page loads it once, between theme.js and main.js (main.js starts it); no other page loads it
    const iStory = html.search(/<script\b[^>]*assets\/js\/story\.js/), nStory = (html.match(/<script\b[^>]*assets\/js\/story\.js/g) || []).length;
    if (home) check(nStory === 1 && iStory > iTheme && iStory < iMain, `${tag} assets/js/story.js must load once, after theme.js and before main.js (main.js starts it)`);
    else check(nStory === 0, `${tag} loads assets/js/story.js, which moves the order story of the home page: no other page has that story, so no other page should pay for the script`);
    // the toggle
    const btnHtml = (html.match(/<button\b[^>]*id="theme-toggle"[\s\S]*?<\/button>/) || [""])[0];
    const ba = parseAttrs((btnHtml.match(/^<button\b[^>]*>/) || [""])[0]);
    check(!!btnHtml && ba.type === "button", `${tag} the theme toggle (<button id="theme-toggle" type="button">) is missing`);
    const toLight = textOf((btnHtml.match(/class="to-light"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || ""), toDark = textOf((btnHtml.match(/class="to-dark"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "");
    check(toLight.length > 3 && toDark.length > 3 && toLight !== toDark, `${tag} the toggle needs two different visible labels (to-light / to-dark): that text is its accessible name`);
    check(/<svg\b[^>]*aria-hidden="true"/.test(btnHtml), `${tag} the toggle's icon must be aria-hidden (the label names the button)`);
    const st = parseAttrs((html.match(/<[a-z]+\b[^>]*id="theme-status"[^>]*>/) || [""])[0]);
    check(st.role === "status" && /sr-only/.test(st.class || ""), `${tag} #theme-status must be a visually hidden role="status" (it announces the change to screen readers)`);
    const dict = has(`assets/js/dict-${Lg.code}.js`) ? read(`assets/js/dict-${Lg.code}.js`) : "";
    for (const k of ["theme.nowLight", "theme.nowDark"]) check(new RegExp(`"${k.replace(".", "\\.")}":"[^"]{3,}"`).test(dict), `${tag} dict-${Lg.code}.js is missing "${k}" (spoken when the theme changes)`);
  }

  // --- 404.html follows the same settings (written by hand, kept in step by tools/build.mjs) ---
  if (has("404.html")) {
    const h = read("404.html");
    const root = parseAttrs((h.match(/<html\b[^>]*>/) || [""])[0]);
    const bar = parseAttrs((h.match(/<meta\b[^>]*name="theme-color"[^>]*>/) || [""])[0]);
    check(root["data-theme-default"] === DEFAULT_THEME, `404.html: data-theme-default is "${root["data-theme-default"]}", expected "${DEFAULT_THEME}" (run node tools/build.mjs)`);
    check(bar["data-dark"] === THEME_COLOR.dark && bar["data-light"] === THEME_COLOR.light, "404.html: theme-color data-dark / data-light do not match src/site.json (run node tools/build.mjs)");
    const hd = (h.match(/<head>([\s\S]*?)<\/head>/) || [])[1] || "";
    check(/<script\b[^>]*boot\.js/.test(hd), "404.html: boot.js must be loaded from <head> so the 404 page uses the visitor's theme");
    const inlineCss = (h.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";
    const rawIn404 = [...inlineCss.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(?!var\()[^)]*\)/g)].map((m) => m[0]);
    check(rawIn404.length === 0, `404.html: colour(s) written directly in its <style>: ${rawIn404.join(", ")}. Use the tokens (var(--…)), so it works in both themes`);
  }

  // --- privacy: the site sets no cookie and sends nothing anywhere. The only things kept on the visitor's device are the language and theme choices. ---
  const jsFiles = fs.readdirSync(path.join(SITE, "assets/js")).filter((f) => f.endsWith(".js") && !f.startsWith("dict-"));
  const KEYS_OK = new Set(["gd-lang", "gd-theme"]);
  for (const f of jsFiles) {
    const code = read(`assets/js/${f}`);
    check(!/document\.cookie/.test(code), `assets/js/${f}: uses document.cookie (the site promises no cookies)`);
    check(!/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), `assets/js/${f}: makes a network request (the site promises no tracking and no third-party calls)`);
    check(!/\b(sessionStorage|indexedDB)\b/.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), `assets/js/${f}: uses sessionStorage/indexedDB, which the privacy wording does not cover`);
    for (const m of code.matchAll(/["'](gd-[a-z-]+)["']/g)) check(KEYS_OK.has(m[1]), `assets/js/${f}: stores "${m[1]}" on the visitor's device. Only ${[...KEYS_OK].join(" and ")} are covered by the privacy wording; update the docs and KEYS_OK in tools/check.mjs together`);
  }

  // --- header menu: the width where the links move into the Menu button is written twice (a CSS media query and ui.js). The two numbers must be equal,
  //     otherwise the Menu button could be shown with no menu behind it, or the open menu would stay open after the window grows. ---
  {
    const ui = has("assets/js/ui.js") ? read("assets/js/ui.js") : "";
    const jsBp = (ui.match(/MENU_BREAKPOINT\s*=\s*(\d+)/) || [])[1];
    const cssBp = (css.match(/@media\s*\(max-width:\s*(\d+)px\)\s*\{\s*\.menu-btn\s*\{\s*display:\s*block/) || [])[1];
    check(!!jsBp && !!cssBp, "the menu breakpoint could not be read: expected `MENU_BREAKPOINT = <px>` in assets/js/ui.js and `@media (max-width:<px>px){ .menu-btn{display:block` in styles.css");
    if (jsBp && cssBp) check(jsBp === cssBp, `the Menu button appears below ${cssBp}px in styles.css but ui.js closes the menu above ${jsBp}px. Make the two numbers equal`);
  }

  // --- the order story (home page, #commande): assets/js/story.js and the rules it relies on in styles.css ---
  // The still version is what everybody gets first: four pictures in plain HTML, on a phone, with "reduce motion", without JavaScript, in an old browser.
  // On a window at least MIN_W wide and MIN_H tall, story.js adds .is-live to .story-box and builds one stage that is pinned beside the steps and follows the
  // scroll. That window size is written twice (in the script and in one media query of styles.css) and every rule of the live version must sit inside that
  // query: written outside it, a rule would also change the still pictures. The maths of the camera runs here, in Node, like the wave of theme.js.
  {
    const sjs = has("assets/js/story.js") ? read("assets/js/story.js") : "";
    if (check(!!sjs, "assets/js/story.js is missing: the home page loads it")) {
      const code = sjs.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");   // the comments do not run
      const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
      const win = (code.match(/MIN_W\s*=\s*(\d+)\s*,\s*MIN_H\s*=\s*(\d+)/) || []).slice(1);
      const queries = [...bare.matchAll(/@media\s*\(min-width:\s*(\d+)px\)\s*and\s*\(min-height:\s*(\d+)px\)\s*\{/g)];
      check(win.length === 2 && queries.length === 1, "the window size of the order story could not be read: expected `MIN_W = <px>, MIN_H = <px>` in assets/js/story.js and exactly one `@media (min-width:<px>px) and (min-height:<px>px){` in styles.css");
      if (win.length === 2 && queries.length === 1) {
        const q = queries[0];
        check(q[1] === win[0] && q[2] === win[1], `the order story starts at ${q[1]} x ${q[2]} px in styles.css but at ${win[0]} x ${win[1]} px in story.js. Make the numbers equal: otherwise the script could build a stage that the stylesheet does not lay out`);
        let depth = 1, end = q.index + q[0].length;
        while (end < bare.length && depth > 0) { const ch = bare[end++]; if (ch === "{") depth++; else if (ch === "}") depth--; }
        const inside = bare.slice(q.index + q[0].length, end - 1), outside = bare.slice(0, q.index) + bare.slice(end);
        // outside the query only the two rules of the still version may mention the story
        const STORY_SEL = /story-(?:box|stage|world|scene)|\.is-live\b|\.frame\.is-/;
        const stray = [...outside.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim().replace(/\s+/g, " "), m[2].trim().replace(/\s+/g, "").replace(/;$/, "")])
          .filter(([sel]) => STORY_SEL.test(sel)).filter(([sel, decl]) => !(sel === ".story-box" && decl === "position:relative") && !(sel === ".story-stage" && decl === "display:none"));
        check(stray.length === 0, `styles.css: rule(s) of the live order story outside its media query: ${stray.map(([s]) => s).join(" | ")}. Only \`.story-box{position:relative}\` and \`.story-stage{display:none}\` belong outside it; anything else would change the still pictures that phones, "reduce motion" and no-JavaScript visitors see`);
        check(/\.story-box\.is-live\b/.test(inside) && /\.story-stage\b/.test(inside) && /\.story-world\b/.test(inside) && /\.story-scene\b/.test(inside), "styles.css: the live order story (.story-box.is-live, .story-stage, .story-world, .story-scene) is not inside its media query");
        // one curve and two durations, like the rest of the design: movement 0.5 s, colour and opacity 0.3 s, any delay under 0.5 s
        const slow = [], badDelay = [];
        for (const m of inside.matchAll(/transition(-delay)?\s*:\s*([^;}]+)/g)) {
          const v = m[2].trim();
          if (m[1]) { if (!/^\d+ms$/.test(v) || parseInt(v, 10) >= 500) badDelay.push(v); continue; }
          if (v === "none") continue;
          for (const part of v.split(",").map((s) => s.trim())) {
            const p = /^([a-z-]+) (\.3s|\.5s) var\(--ease\)$/.exec(part);
            const want = p && (/^(?:transform|height|width|top|left|translate|scale)$/.test(p[1]) ? ".5s" : ".3s");
            if (!p || p[2] !== want) slow.push(part);
          }
        }
        check(slow.length === 0, `styles.css (order story): transition(s) off the design's rhythm: ${slow.join(" | ")}. Use \`<property> .5s var(--ease)\` for movement (transform, height, width) and \`<property> .3s var(--ease)\` for colour and opacity`);
        check(badDelay.length === 0, `styles.css (order story): transition-delay ${badDelay.join(", ")} is not a whole number of milliseconds under 500: the picture would wait too long to move`);
      }

      // what the script must do, and must not do (the privacy rules above already forbid cookies, stored keys and network requests in every script)
      check(/prefers-reduced-motion:\s*reduce/.test(code) && /matchMedia/.test(code), "assets/js/story.js: must look at prefers-reduced-motion: a visitor who asks for less motion keeps the still pictures");
      check(/setAttribute\(\s*"aria-hidden"\s*,\s*"true"\s*\)/.test(code), "assets/js/story.js: the stage it builds is a copy of drawings that the steps already say in words, so it must be aria-hidden (a screen reader would read the pictures twice)");
      check(!/\b(textContent|innerText|createTextNode|insertAdjacentText)\b|document\.write/.test(code), "assets/js/story.js: writes text. The script only copies the pictures (the HTML of .frame__art), which is how the three languages come along; words belong in src/i18n");
      check(/requestAnimationFrame/.test(code) && /IntersectionObserver/.test(code) && /addEventListener\(\s*"scroll"\s*,[^;]*passive\s*:\s*true/.test(code), "assets/js/story.js: the scroll work must be throttled with requestAnimationFrame, listen passively, and run only while the story is on screen (IntersectionObserver)");
      check(/if\s*\(\s*GD\.story\s*\)\s*GD\.story\.init\(\)/.test(has("assets/js/main.js") ? read("assets/js/main.js") : ""), "assets/js/main.js: must start the order story (`if (GD.story) GD.story.init();`), after theme.js, so the toggle works even if the story fails");

      // the maths, run here: the camera, the crossfade and the line along the steps
      const sandbox = { window: {}, document: { querySelector: () => null }, Math, Array, Object, Number, String };
      sandbox.window = sandbox;
      let S = null;
      try { vm.runInNewContext(sjs, sandbox, { filename: "story.js", timeout: 2000 }); S = sandbox.GD && sandbox.GD.story; } catch (e) { check(false, `assets/js/story.js does not load: ${e.message}`); }
      if (check(!!S && ["ease", "camAt", "showAt", "fillAt", "init"].every((f) => typeof S[f] === "function"), "assets/js/story.js: GD.story must offer ease, camAt, showAt, fillAt and init (tools/check.mjs runs them)")) {
        const near = (a, b) => Math.abs(a - b) < 1e-9, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
        check(S.QUERY === `(min-width:${S.MIN_W}px) and (min-height:${S.MIN_H}px)` && String(S.MIN_W) === win[0] && String(S.MIN_H) === win[1], "story.js: the query it asks the browser (GD.story.QUERY) must be built from MIN_W and MIN_H, in the form `(min-width:Npx) and (min-height:Npx)`");

        // ease: rests during the first and last 30 % of the way between two steps, is level at the middle, never goes back
        let easeOk = near(S.ease(0), 0) && near(S.ease(0.3), 0) && near(S.ease(0.5), 0.5) && near(S.ease(0.7), 1) && near(S.ease(1), 1) && near(S.ease(-5), 0) && near(S.ease(5), 1);
        for (let i = 1; i <= 400; i++) if (S.ease(i / 400) < S.ease((i - 1) / 400)) easeOk = false;
        check(easeOk, "story.js: ease() should rest for the first 30 % and the last 30 % of the way between two steps, pass 0.5 at the middle and never go backwards");

        // camAt: from 0 to n - 1, exactly k when the reader is level with step k, moves only forward as the reader goes down, no invalid number even for steps on top of each other
        let camBad = "";
        for (const c of [[100, 300, 500, 700], [60, 130, 560, 640, 1000], [0, 1], [250], [100, 100, 300]]) {
          let prev = -1;
          for (let line = -50; line <= c[c.length - 1] + 50 && !camBad; line += 0.5) {
            const v = S.camAt(c, line);
            if (!Number.isFinite(v) || v < 0 || v > c.length - 1 || v < prev - 1e-9) camBad = `${JSON.stringify(c)} at ${line} gives ${v}`;
            prev = v;
          }
          if (new Set(c).size === c.length) c.forEach((x, k) => { if (!camBad && !near(S.camAt(c, x), k)) camBad = `${JSON.stringify(c)}: ${S.camAt(c, x)} at its own centre ${x} (expected ${k})`; });
        }
        if (!camBad && !(S.camAt([], 10) === 0 && near(S.camAt([0, 100], 29), 0) && near(S.camAt([0, 100], 71), 1) && near(S.camAt([0, 100], 50), 0.5))) camBad = "the camera does not rest on a step for the first and last 30 % of the gap, or is not at the middle halfway";
        check(!camBad, `story.js: camAt() ${camBad}`);

        // showAt: the picture the camera is on shows whole, the next one fades in while this one fades out, and the pair never leaves the stage blank
        let showBad = "";
        if (!(S.showAt(0) === 1 && near(S.showAt(0.5), 0.5) && S.showAt(1) === 0 && S.showAt(3) === 0)) showBad = "does not show a picture whole up close, half at half a step and not at all one step away";
        for (let f = 0; f <= 1 && !showBad; f += 0.01) if (S.showAt(f) + S.showAt(1 - f) < 1 - 1e-9) showBad = `leaves the stage dim between two pictures (camera ${f.toFixed(2)} of the way)`;
        check(!showBad, `story.js: showAt() ${showBad}`);

        // fillAt: the line along the steps starts at the first number, ends at the last one and is continuous: stacked steps fill exactly as far as the reader has gone
        const F = S.fillAt;
        let fillOk = near(F(50, 100, 200, false, false), 0) && near(F(200, 100, 200, false, false), 0.5) && near(F(999, 100, 200, false, false), 1)
          && near(F(150, 100, 200, true, false), 0) && near(F(250, 100, 200, true, false), 0.5) && near(F(300, 100, 200, true, false), 1)
          && near(F(100, 100, 200, false, true), 0) && near(F(150, 100, 200, false, true), 0.5) && near(F(900, 100, 200, false, true), 1)
          && F(5, 0, 0, false, false) === 0;
        for (let line = -100; line <= 900 && fillOk; line += 7) {
          let drawn = 0;
          for (let k = 0; k < 4; k++) drawn += F(line, k * 200, 200, k === 0, k === 3) * (k === 0 || k === 3 ? 100 : 200);   // the rail is half a step long on the first and on the last step
          if (!near(drawn, clamp(line - 100, 0, 600))) fillOk = false;
        }
        check(fillOk, "story.js: fillAt() should fill the line from the first number to the last one, continuously from one step to the next, and be 0 for a step with no height");

        // init: does nothing when the page has no [data-story] box, and leaves the still pictures alone in a browser without matchMedia or IntersectionObserver
        let initOk = true;
        try { S.init(); } catch (e) { initOk = false; }
        sandbox.document = { querySelector: () => ({ querySelector() { throw new Error("touched"); }, querySelectorAll() { throw new Error("touched"); } }) };
        try { S.init(); } catch (e) { initOk = false; }
        check(initOk, "story.js: init() must do nothing when the page has no [data-story] box, and must not touch the box in a browser without matchMedia, IntersectionObserver or requestAnimationFrame");
      }
    }
  }

  // --- header: it hosts the fixed mobile menu. A blur, filter, transform or containment on the header itself makes the header the menu's container, and the
  //     menu then shrinks to a 48px strip as soon as the page is scrolled (found on a real iPhone, 15 Nov 2026). The frosted look lives on `.site-header::before`. ---
  {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");   // comments would end up inside the selectors
    const rules = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sels: m[1].split(",").map((x) => x.trim().replace(/\s+/g, " ")), decl: m[2].split(";").map((d) => { const i = d.indexOf(":"); return i < 0 ? null : [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim().toLowerCase()]; }).filter(Boolean) }));
    const makesContainer = (prop, val) => /^(?:-webkit-)?(?:backdrop-filter|filter)$/.test(prop) ? val !== "none"
      : /^(?:transform|translate|rotate|scale|perspective|container-type)$/.test(prop) ? !/^(?:none|normal)$/.test(val)
      : prop === "will-change" ? /transform|perspective|filter|backdrop/.test(val)
      : prop === "contain" ? /layout|paint|strict|content/.test(val) : false;
    const bad = [];
    for (const r of rules) if (r.sels.some((x) => /^\.site-header(?:\.[\w-]+|:[\w-]+)*$/.test(x))) for (const [prop, val] of r.decl) if (makesContainer(prop, val)) bad.push(`${r.sels.join(", ")} { ${prop}: ${val} }`);
    check(!bad.length, `the header must not carry a property that makes it the container of the fixed mobile menu (${bad.join("; ")}). Put the blur on .site-header::before instead`);

    // the open menu is a panel the links sit on: it must be nearly opaque, or the page shows through the links
    const nav = rules.find((r) => r.sels.includes(".nav") && r.decl.some(([p, v]) => p === "position" && v === "fixed"));
    const alpha = nav && (nav.decl.find(([p]) => p === "background") || [])[1] && Number(((nav.decl.find(([p]) => p === "background"))[1].match(/rgba\(var\(--bg-rgb\),\s*([\d.]+)\)/) || [])[1]);
    check(Number.isFinite(alpha) && alpha >= 0.9, "the open mobile menu (.nav, position:fixed) must have a background of the form rgba(var(--bg-rgb), 0.9 or more) so the page does not show through the links");
  }

  // --- images: an <img> with width and height attributes keeps the height from the attribute when CSS sets only a width, and the picture is stretched.
  //     (The About emblem was 140 x 200 px on phones for that reason.) A rule that sets a width on such an image needs a height (usually auto) in the same selector. ---
  {
    const html = has("index.html") ? read("index.html") : "";
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => parseAttrs(m[0])).filter((a) => a.width && a.height);
    const classes = new Set(imgs.flatMap((a) => (a.class || "").split(/\s+/).filter(Boolean)));
    const bySel = new Map();
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const decl = m[2].split(";").map((d) => d.split(":")[0].trim().toLowerCase());
      for (const sel of m[1].split(",").map((x) => x.trim().replace(/\s+/g, " "))) {
        const last = sel.split(/[\s>+~]+/).pop();
        const target = last === "img" || [...classes].some((c) => last === "." + c || last.endsWith("." + c));
        if (!target || /::?(before|after)/.test(sel)) continue;
        const e = bySel.get(sel) || { width: false, height: false }; e.width ||= decl.includes("width"); e.height ||= decl.includes("height"); bySel.set(sel, e);
      }
    }
    const stretched = [...bySel].filter(([, e]) => e.width && !e.height).map(([sel]) => sel);
    check(!stretched.length, `these rules set a width on an image that has width and height attributes, but no height, so the image can be stretched: ${stretched.join(", ")}. Add height:auto`);
  }

  // --- client logos (a still grid, shown only for clients with "confirmed": true): the logo files have white backgrounds, so each logo sits on a white plate in BOTH themes (--logo-plate). The picture is fitted
  //     inside the plate (object-fit: contain), so a logo of any shape is neither cropped nor stretched. A client's logo is shown as supplied: it is never
  //     recoloured (no filter, blend mode or opacity), not even to "fit" the dark theme. ---
  if (CLIENTS.length) {
    for (const [th, T] of [["dark", dark], ["light", L]]) check(/^#(?:fff|ffffff)$/i.test(T["--logo-plate"] || ""), `styles.css (${th}): --logo-plate must be #fff (found ${T["--logo-plate"] || "nothing"}). The client logo files have white backgrounds; on any other colour each logo would show as a white box`);
    const bareCss = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const declsOf = (sel) => [...bareCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1].split(",").some((x) => x.trim().replace(/\s+/g, " ") === sel))
      .flatMap((m) => m[2].split(";").map((d) => { const i = d.indexOf(":"); return i < 0 ? null : [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim().toLowerCase()]; }).filter(Boolean));
    const plate = declsOf(".client"), pic = declsOf(".client img");
    check(plate.some(([p, v]) => p === "background" && v === "var(--logo-plate)"), "styles.css: `.client` must have background: var(--logo-plate) (the plate stays white in both themes)");
    check(pic.some(([p, v]) => p === "object-fit" && v === "contain"), "styles.css: `.client img` needs object-fit: contain, so a logo of any shape is fitted in its plate and never stretched or cropped");
    const recoloured = pic.filter(([p, v]) => /^(?:-webkit-)?filter$/.test(p) && v !== "none" || p === "mix-blend-mode" && v !== "normal" || p === "opacity" && v !== "1").map(([p, v]) => `${p}: ${v}`);
    check(!recoloured.length, `styles.css: \`.client img\` changes the look of the client's logo (${recoloured.join("; ")}). Logos are shown exactly as supplied`);
  }

  // --- the wave: theme.js is run here, in Node, and the shape it draws is checked for every screen size ---
  // The wave is an outline that grows from the toggle until the whole viewport is inside it. If this ever stops being true, part of the page would be left in the old theme.
  if (has("assets/js/theme.js")) {
    const sandbox = { window: {}, document: { documentElement: {} }, Math, Date, Array, Object, Number, String, setTimeout, clearTimeout };
    sandbox.window = sandbox;
    let W = null;
    try { vm.runInNewContext(read("assets/js/theme.js"), sandbox, { filename: "theme.js", timeout: 2000 }); W = sandbox.GD && sandbox.GD.theme && sandbox.GD.theme.wave; } catch (e) { check(false, `assets/js/theme.js does not load: ${e.message}`); }
    if (check(!!W && typeof W.build === "function", "assets/js/theme.js: GD.theme.wave.build is missing")) {
      const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
      const segDist = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy)); };
      const inscribed = (poly, cx, cy) => Math.min(...poly.map((a, i) => segDist(cx, cy, a, poly[(i + 1) % poly.length])));
      let rng = 12345; const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };   // fixed seed: the same screens and shapes every run
      const screens = [[320, 568], [360, 640], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [390, 14000], [1440, 11000]];
      let worst = { gap: Infinity, where: "" }, uncovered = 0, nonFinite = 0, bigStart = 0, shrink = 0, wrongCount = 0, badDuration = 0, runs = 0, badCss = 0;
      for (const [w, h] of screens) {
        const spots = [[w - 44, 36], [44, 36], [w / 2, 36], [w / 2, h / 2], [w - 2, 2], [2, h - 2]];     // the toggle, mirrored (Arabic), centred, and extreme places
        for (const [cx, cy] of spots) for (let n = 0; n < 12; n++) {
          runs++;
          const r = W.build(cx, cy, w, h, W.newSeed(rand)), sh = r.shapes;
          if (sh.length !== W.STEPS + 1 || r.css.length !== W.STEPS + 1) wrongCount++;
          if (sh.some((poly) => poly.length !== W.POINTS || poly.some((q) => !Number.isFinite(q[0]) || !Number.isFinite(q[1])))) { nonFinite++; continue; }
          if (r.css.some((c) => !/^polygon\((-?[\d.]+px -?[\d.]+px,?){96}\)$/.test(c))) badCss++;
          const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
          const last = sh[sh.length - 1], gap = inscribed(last, cx, cy) - far;                // how far past the farthest corner the closest part of the outline is
          if (gap < worst.gap) worst = { gap, where: `${w}x${h} at ${Math.round(cx)},${Math.round(cy)}` };
          if (!(gap >= 0) || ![[0, 0], [w, 0], [0, h], [w, h]].every((c) => inside(c, last))) uncovered++;
          if (!inside([cx, cy], sh[0]) || Math.max(...sh[0].map((q) => Math.hypot(q[0] - cx, q[1] - cy))) > W.START_R * 1.3) bigStart++;
          for (let i = 1; i < sh.length; i++) if (inscribed(sh[i], cx, cy) < inscribed(sh[i - 1], cx, cy) * 0.97 - 1) { shrink++; break; }   // the wave never falls back
          const d = W.duration(cx, cy, w, h); if (!(d >= 700 && d <= 1400)) badDuration++;
        }
      }
      check(wrongCount === 0, `theme.js: a wave does not have ${W.STEPS + 1} keyframes of ${W.POINTS} points`);
      check(nonFinite === 0, `theme.js: the wave outline contains invalid numbers in ${nonFinite} of ${runs} test waves`);
      check(badCss === 0, `theme.js: ${badCss} keyframes are not valid CSS polygon() strings`);
      check(uncovered === 0, `theme.js: the wave does not cover the whole screen at the end in ${uncovered} of ${runs} test waves (worst: ${worst.where}, ${worst.gap.toFixed(1)}px short). Part of the page would stay in the old theme`);
      check(bigStart === 0, `theme.js: the wave does not start as a small shape around the toggle in ${bigStart} of ${runs} test waves`);
      check(shrink === 0, `theme.js: the wave falls back (shrinks by more than 3%) in ${shrink} of ${runs} test waves`);
      check(badDuration === 0, `theme.js: wave duration outside 0.7–1.4 s in ${badDuration} test waves`);
      check(worst.gap >= 8, `theme.js: the outline clears the farthest corner by only ${worst.gap.toFixed(1)}px at ${worst.where}; keep a margin of at least 8px`, "warn");
    }
    // reduced motion and old browsers
    const js = read("assets/js/theme.js");
    check(/prefers-reduced-motion:\s*reduce/.test(js), "theme.js: must respect prefers-reduced-motion (switch at once, no wave)");
    check(/startViewTransition/.test(js) && /theme-fade/.test(js), "theme.js: needs the fallback for browsers without View Transitions (the .theme-fade class)");
    check(css.includes("::view-transition-new(root)") && css.includes(".theme-fade"), "styles.css: needs the ::view-transition rules and the .theme-fade fallback");
  }
}

// ---------- the animated overview: assets/css/reel.css and assets/js/reel.js ----------
// A page with "reel" in src/site.json loads these two files and no other page does (checked per page above). reel.css is the one stylesheet where the flat design rule
// (no gradient, no glow, no shadow, colours from tokens) is lifted for the soft light of the scene (since 19 Dec the film sits on the page background, colours from the tokens). The exception is kept small: every selector starts with .reel,
// so nothing outside the panel can change, and the file may not load anything. reel.js is held to the rules of the order story: it moves the page's words and writes none.
{
  const reelPages = cfg.pages.filter((p) => p.reel), hasCss = has("assets/css/reel.css"), hasJs = has("assets/js/reel.js");
  const REEL_BUDGET = { cssKB: 8, jsKB: 10 };   // js raised from 9 on 18 Dec 2026: the film follows the scroll
  check(reelPages.length > 0 ? hasCss && hasJs : !hasCss && !hasJs, `assets/css/reel.css and assets/js/reel.js belong to the pages that set "reel" in src/site.json (${reelPages.length} do): ${reelPages.length > 0 ? "a file is missing" : "delete the files, or give a page a reel"}`);
  const styles = has("assets/css/styles.css") ? read("assets/css/styles.css") : "";
  check(!/\.reel\b/.test(styles), "styles.css: holds a .reel rule. The animated overview has its own file, assets/css/reel.css; the flat rules checked in styles.css do not apply to it");

  if (hasCss) {
    const raw = read("assets/css/reel.css"), code = raw.replace(/\/\*[\s\S]*?\*\//g, "");
    const stray = [];
    for (const m of code.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      for (const sel of m[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        if (/^(?:from|to|[\d.]+%)$/.test(sel) || /^\.reel(?:[\s.:\[>+~#_-]|$)/.test(sel)) continue;
        stray.push(sel);
      }
    }
    check(stray.length === 0, `reel.css: selector(s) outside the panel: ${stray.slice(0, 4).join(" | ")}. Every selector must start with .reel, which is what keeps its exception from the flat design rule from reaching the rest of the site`);
    check([...code.matchAll(/@keyframes\s+([\w-]+)/g)].every((m) => m[1].startsWith("reel-")) && [...code.matchAll(/animation(?:-name)?\s*:\s*([\w-]+)/g)].every((m) => m[1] === "none" || m[1].startsWith("reel-")), "reel.css: animation names must start with reel-");
    check(!/@import|@font-face/.test(code) && !/https?:|(?:^|[^:])\/\/[\w.-]+\.\w/.test(code) && [...code.matchAll(/url\(\s*["']?([^)"']*)/g)].every((m) => /^(?:data:|#)/.test(m[1])), "reel.css: loads nothing (no @import, no @font-face, no address, no url() but data: and #)");
    check(!/!important|position\s*:\s*fixed/.test(code), "reel.css: no !important and no position: fixed (the panel scrolls with the page and the header is never touched)");
    check(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)[^{]*\{[\s\S]*?animation\s*:\s*none/.test(code), "reel.css: the floor must stop for prefers-reduced-motion: reduce (animation: none)");
    check(["is-live", "is-end", "is-paused", "is-portrait"].every((c) => code.includes(`.${c}`)), "reel.css: must style the states the script sets: .is-live, .is-end, .is-paused and .is-portrait");
    check(/\.reel:lang\(ar\)\s*\{[^}]*--rl-track\s*:\s*0/.test(code), "reel.css: Arabic must have no letter-spacing (.reel:lang(ar) sets --rl-track to 0): spaced letters break Arabic joining");
    const ownHubs = [...new Set(reelPages.map((p) => (REELS[p.reel] || {}).hub).filter((h) => h && h !== "odoo"))];   // the base colours are the Odoo disc's; any other disc names its own
    check(ownHubs.every((h) => new RegExp(`\\.reel\\[data-hub="${h}"\\]\\s*\\{[^}]*--rl-hub-1[^}]*--rl-hub-5[^}]*--rl-hub-rgb[^}]*--rl-hub-deep[^}]*--rl-hub-lit[^}]*--rl-hub-shade`).test(code)), `reel.css: the centre disc of ${ownHubs.join(", ") || "(none)"} needs its own colours: a .reel[data-hub="<hub>"] rule setting --rl-hub-1 to --rl-hub-5, --rl-hub-rgb, --rl-hub-deep, --rl-hub-lit and --rl-hub-shade`);
    check(gzKB(Buffer.from(raw)) <= REEL_BUDGET.cssKB, `reel.css is ${kb(gzKB(Buffer.from(raw)))} gzipped (budget ${REEL_BUDGET.cssKB} KB)`);
  }

  if (hasJs) {
    const rjs = read("assets/js/reel.js"), rcode = rjs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/.*$/gm, "$1");
    check(gzKB(Buffer.from(rjs)) <= REEL_BUDGET.jsKB, `reel.js is ${kb(gzKB(Buffer.from(rjs)))} gzipped (budget ${REEL_BUDGET.jsKB} KB)`);
    check(/prefers-reduced-motion:\s*reduce/.test(rcode) && /matchMedia/.test(rcode), "reel.js: must look at prefers-reduced-motion: a visitor who asks for less motion gets the finished frame, still, and a Play button");
    check(/requestAnimationFrame/.test(rcode) && /IntersectionObserver/.test(rcode), "reel.js: must draw with requestAnimationFrame and only while the panel is on screen (IntersectionObserver)");
    check(!/\b(innerHTML|outerHTML|insertAdjacentHTML|insertAdjacentText|createTextNode)\b|document\.write|\beval\s*\(|new\s+Function/.test(rcode), "reel.js: writes markup or text of its own. The script only MOVES the words the page already holds (the list under the panel, the end card), which is how the three languages come along; words belong in src/i18n");
    check(!/\.textContent\s*=\s*["'`]/.test(rcode), "reel.js: assigns a literal to textContent. Take the text from the page (the dictionaries write it), never from the script");
    { const sc = Number((rcode.match(/\bSCROLL_SCREENS\s*=\s*([\d.]+)/) || [])[1]); check(sc >= 4 && /vh \* SCROLL_SCREENS/.test(rcode), `reel.js: in scroll mode the film should take at least four window heights of scrolling (SCROLL_SCREENS, found ${sc || "none"}): the owner asked for a slower film on 20 Dec 2026`); }
    check(["is-live", "is-end", "is-paused", "is-portrait"].every((c) => rcode.includes(`"${c}"`)), "reel.js: must set the states reel.css styles (.is-live, .is-end, .is-paused, .is-portrait)");
    check(/if\s*\(\s*GD\.reel\s*\)\s*GD\.reel\.init\(\)/.test(has("assets/js/main.js") ? read("assets/js/main.js") : ""), "assets/js/main.js: must start the overview (`if (GD.reel) GD.reel.init();`), after theme.js, so the toggle works even if the reel fails");

    // the film, run here: it is a pure function of time, so its promises can be checked frame by frame
    const load = (extra) => { const sb = { window: {}, document: { querySelectorAll: () => [] }, Math, Array, Object, Number, String, ...extra }; sb.window = sb; vm.runInNewContext(rjs, sb, { filename: "reel.js", timeout: 2000 }); return sb; };
    let Rl = null, sbx = null;
    try { sbx = load(); Rl = sbx.GD && sbx.GD.reel; } catch (e) { check(false, `assets/js/reel.js does not load: ${e.message}`); }
    if (check(!!Rl && ["plan", "timeline", "project", "init"].every((f) => typeof Rl[f] === "function"), "assets/js/reel.js: GD.reel must offer plan, timeline, project and init (tools/check.mjs runs them)")) {
      const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
      const p9 = Rl.plan(9, [0, 1, 4, 6]);
      check(near(p9.h0, 6.9) && near(p9.f0, 12.1) && near(p9.total, 14.6), `reel.js: plan(9 modules, 4 highlights) should give the highlights from 6.9 s, the finale from 12.1 s and 14.6 s in all (found ${p9.h0}, ${p9.f0}, ${p9.total})`);
      let film = "";
      for (const [n, hl] of [[9, [0, 1, 4, 6]], [6, [0, 2, 3]], [4, [1, 2]], [12, [0, 3, 6, 9, 11]]]) {
        if (film) break;
        const P = Rl.plan(n, hl), out = { nodes: [], logo: {} }, name = `${n} modules, ${hl.length} highlights`;
        let prev = null, lastIdx = -1;
        const peak = hl.map(() => 0);
        for (let t = 0; t <= P.total + 1 && !film; t = Math.round((t + 0.05) * 100) / 100) {
          const o = Rl.timeline(t, P, out);
          const cur = { bg: o.bg, fin: o.fin, la: o.logo.alpha, al: o.nodes.map((x) => x.alpha), lk: o.nodes.map((x) => x.link) };
          const nums = [o.bg, o.glow, o.shock, o.sweep, o.fin, o.zoom, o.logo.scale, o.logo.blur, o.logo.alpha, o.logo.yaw, ...o.nodes.flatMap((x) => [x.appear, x.alpha, x.link, x.ping, x.hl])];
          if (o !== out || o.nodes.length !== n) { film = `${name}: timeline must fill and return the object it is given, with one entry per module`; break; }
          if (nums.some((v) => !Number.isFinite(v))) { film = `${name}: a value is not a finite number at ${t} s`; break; }
          if ([cur.bg, cur.fin, cur.la, ...cur.al, ...cur.lk].some((v) => v < -1e-9 || v > 1 + 1e-9)) { film = `${name}: background, finale, disc, module or line left 0..1 at ${t} s`; break; }
          if (prev && (cur.bg < prev.bg - 1e-9 || cur.fin < prev.fin - 1e-9 || cur.la < prev.la - 1e-9 || cur.al.some((v, i) => v < prev.al[i] - 1e-9) || cur.lk.some((v, i) => v < prev.lk[i] - 1e-9))) { film = `${name}: something that has arrived goes away again at ${t} s`; break; }
          if (cur.al.some((v, i) => i > 0 && v > cur.al[i - 1] + 1e-9)) { film = `${name}: a module lands before the one that comes first, at ${t} s`; break; }
          const lit = o.nodes.map((x, i) => (x.hl > 1e-9 ? i : -1)).filter((i) => i >= 0);
          if (lit.length > 1 || (lit.length === 1 && lit[0] !== o.hlNode) || o.nodes.some((x) => x.hl < 0 || x.hl > 1 + 1e-9)) { film = `${name}: more than one module is lit at ${t} s (or the lit one is not hlNode)`; break; }
          if (o.hlIndex >= 0) { if (o.hlNode !== hl[o.hlIndex] || o.hlIndex < lastIdx) { film = `${name}: the highlights do not go in order at ${t} s`; break; } lastIdx = o.hlIndex; peak[o.hlIndex] = Math.max(peak[o.hlIndex], o.nodes[o.hlNode].hl); }
          else if (o.hlNode !== -1) { film = `${name}: hlNode is set while no highlight is on, at ${t} s`; break; }
          if (t < P.h0 - 1e-9 && o.hlIndex !== -1) { film = `${name}: a highlight starts before the last module has landed (${t} s < ${P.h0} s)`; break; }
          if (t >= P.f0 + 1e-9 && o.hlIndex !== -1) { film = `${name}: a highlight runs into the finale at ${t} s`; break; }
          if (t <= P.f0 && o.fin !== 0) { film = `${name}: the finale begins before ${P.f0} s`; break; }
          if (t >= P.f0 + Rl.FDUR && !near(o.fin, 1)) { film = `${name}: the finale is not complete ${Rl.FDUR} s after it starts`; break; }
          if (near(t, P.h0) && !o.nodes.every((x) => near(x.alpha, 1) && near(x.appear, 1))) { film = `${name}: not every module has landed when the highlights begin (${P.h0} s)`; break; }
          prev = cur;
        }
        if (!film && peak.some((v) => v < 0.99)) film = `${name}: a highlight never reaches full strength`;
        if (!film) {
          const z = Rl.timeline(0, P, { nodes: [], logo: {} }), e = Rl.timeline(P.total, P, { nodes: [], logo: {} });
          if (!(z.bg === 0 && z.nodes.every((x) => x.alpha === 0 && near(x.appear, 0)) && near(e.bg, 1) && near(e.fin, 1) && e.nodes.every((x) => near(x.appear, 1)))) film = `${name}: the film must start from nothing (t = 0) and end complete (t = total)`;
        }
        if (!film && !(P.n === n && near(P.f0, P.h0 + hl.length * Rl.HDUR) && near(P.total, P.f0 + Rl.FDUR + 0.9) && near(P.h0, Rl.N0 + (n - 1) * Rl.NDT + Rl.NDUR + 0.23))) film = `${name}: plan() does not follow its own rule (highlights ${Rl.HDUR} s each after the last module lands, the finale ${Rl.FDUR} s, then 0.9 s)`;
      }
      check(!film, `reel.js: timeline() ${film}`);

      const a = Rl.project(10, 20, 0, 0, 0, 1000), b = Rl.project(10, 20, 100, 0, 0, 1000), c = Rl.project(10, 20, -100, 0, 0, 1000), r = Rl.project(100, 0, 0, 0, Math.PI / 2, 1000);
      check(near(a.x, 10) && near(a.y, 20) && near(a.s, 1) && near(b.s, 1000 / 900) && c.s < 1 && near(b.x, 10 * 1000 / 900) && near(r.x, 0, 1e-9) && near(r.z, -100, 1e-9) && near(r.s, 1000 / 1100, 1e-9), "reel.js: project() must be a true perspective: a point on the focal plane keeps its place, nearer is larger, farther is smaller, and a quarter turn about the vertical axis sends x to depth");

      // init: nothing to do on a page without a panel, and a browser without matchMedia or IntersectionObserver leaves the end card alone
      let initOk = true;
      try {
        Rl.init();
        const touched = [], box = new Proxy({}, { get: (t, k) => { touched.push(String(k)); return undefined; } });
        const sb2 = load({ document: { querySelectorAll: () => [box] } });
        sb2.GD.reel.init();
        initOk = touched.length === 0;
      } catch (e) { initOk = false; }
      check(initOk, "reel.js: init() must do nothing on a page with no [data-reel] box, and must leave the panel as it is (the end card) in a browser without matchMedia, IntersectionObserver or requestAnimationFrame");
    }
  }
}

// ---------- the trial e-invoice: assets/js/teif.js, assets/js/essai.js, assets/css/essai.css and pdf.js ----------
{
  const toolPages = PAGES.filter((p) => p && p.kind === "tool"), files = ["assets/js/teif.js", "assets/js/essai.js", "assets/css/essai.css", "assets/efacture/exemple.pdf"];
  check(toolPages.length <= 1 && files.every((f) => has(f) === toolPages.length > 0), `${files.join(", ")} belong to the page of kind "tool" in src/site.json: ${toolPages.length ? "a file is missing" : "delete the files, or add the page"}`);
  // pdf.js (Mozilla, Apache-2.0), legacy build, copied unchanged from the npm package pdfjs-dist. To update it, copy the same files of the new version and write the new version and hashes here.
  // (compared with line endings ignored: git gives a Windows checkout CRLF)
  const sha8lf = (file) => crypto.createHash("sha256").update(fs.readFileSync(path.join(SITE, file), "latin1").replace(/\r\n/g, "\n"), "latin1").digest("hex").slice(0, 8);
  const VERSION_PDFJS = "6.5.438", VENDOR = { "LICENSE": "0d542e0c", "LICENSE_JBIG2": "9e66b7f1", "LICENSE_OPENJPEG": "a6af136f", "LICENSE_PDFJS_JBIG2": "aad3cce0", "LICENSE_PDFJS_OPENJPEG": "717fc62d", "jbig2_nowasm_fallback.js": "70150223", "openjpeg_nowasm_fallback.js": "2855f159", "pdf.js": "522ad2c8", "pdf.worker.js": "b4c8353d" };
  for (const [f, h] of Object.entries(VENDOR)) check(has(PDFJS + f) && sha8lf(PDFJS + f) === h, `${PDFJS}${f} is missing or is not the file of pdfjs-dist ${VERSION_PDFJS}: third-party code is copied unchanged, never edited (hash expected: ${h})`);
  if (has("assets/vendor")) for (const d of fs.readdirSync(path.join(SITE, "assets/vendor"))) check(d === "pdfjs", `assets/vendor/${d}: only pdf.js is used here (the trial page); a new library needs the owner's approval`);
  if (has(PDFJS)) for (const f of fs.readdirSync(path.join(SITE, PDFJS))) check(f in VENDOR, `${PDFJS}${f} is not one of the files of pdf.js the site uses`);
  if (has("assets/efacture/exemple.pdf")) { const b = fs.readFileSync(path.join(SITE, "assets/efacture/exemple.pdf")); check(b.subarray(0, 5).toString("latin1") === "%PDF-" && b.length < 150 * 1024, "assets/efacture/exemple.pdf should be a PDF under 150 KB (node tools/make-sample.cjs)"); }

  // essai.js: runs the page. It writes no sentence, keeps nothing, sends nothing
  const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{}(,])\/\/.*$/gm, "$1"), ejs = has(files[1]) ? bare(read(files[1])) : "", tjs = has(files[0]) ? read(files[0]) : "";
  if (ejs) {
    check(!/\b(innerHTML|outerHTML|insertAdjacentHTML|insertAdjacentText|createTextNode)\b|document\.write|\beval\s*\(|new\s+Function|\balert\(/.test(ejs), "essai.js: writes markup, or text of its own. An invoice is a file from a stranger: its words go into the page with textContent or as the value of a field, never as HTML");
    check(![...ejs.matchAll(/(?:textContent|innerText|title|placeholder|ariaLabel)\s*=\s*["'`]([^"'`]*)/g)].some((m) => m[1]), "essai.js: writes a sentence in the page. Every word belongs in the dictionaries; the script shows, hides or copies what the page holds");
    check([...ejs.matchAll(/\bimport\s*\(([^;]*?)\)\.then/g)].every((m) => m[1] === 'here("pdfjs")') && (ejs.match(/\bimport\b/g) || []).length === 1 && !/https?:/.test(ejs), "essai.js: loads something else than the site's own copy of pdf.js (data-pdfjs)");
    check(!/\b(localStorage|sessionStorage|indexedDB|caches|navigator\.(?:sendBeacon|serviceWorker)|postMessage)\b/.test(ejs), "essai.js: keeps or sends something. The page promises that the invoice stays on the device and that nothing is kept");
    check(/useWasm\s*=\s*false/.test(ejs), "essai.js: pdf.js must be told not to use WebAssembly (useWasm = false): the site's security rule does not allow it");
  }
  check(!/\b(document|location|navigator)\s*\./.test(bare(tjs)), "teif.js: touches the page. It holds pure functions only (essai.js does the rest), which is what lets this script run it here");

  // essai.css: the flat rules of styles.css hold here too
  if (has(files[2])) {
    const code = read(files[2]).replace(/\/\*[\s\S]*?\*\//g, ""), sheet = read("assets/css/styles.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const stray = [...code.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)].flatMap((m) => m[1].split(",")).map((s) => s.trim()).filter((s) => s && !/^(?:\[dir="rtl"\] )?\.ess\b/.test(s));
    check(stray.length === 0, `essai.css: selector(s) outside the tool: ${stray.slice(0, 4).join(" | ")}. Every selector starts with .ess`);
    check(!/\.ess\b/.test(sheet), "styles.css: holds a .ess rule. The trial tool has its own file, assets/css/essai.css");
    const rawC = [...code.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(?!var\()[^)]*\)|hsla?\([^)]*\)/g)].map((m) => m[0]);
    check(rawC.length === 0 && !/gradient\(|box-shadow|text-shadow|filter\s*:|!important|position\s*:\s*fixed|@import|@font-face|url\(/.test(code), `essai.css: the design is flat and its colours are tokens (found ${rawC.join(", ") || "a gradient, a shadow, a filter, !important, a fixed position or a loaded file"})`);
    check(!/(?:^|[;{])\s*(?:left|right|(?:margin|padding|border)-(?:left|right))\s*:/.test(code.replace(/border-right:2px solid var\(--on-btn\)/, "")), "essai.css: use logical properties (inset-inline-start, padding-inline-start…) so that the Arabic page mirrors by itself");
    const SPACES = new Set([0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96]), odd = [...code.matchAll(/(?:^|[;{])\s*(?:gap|padding|margin)(?:-[a-z-]+)?\s*:\s*([^;}]+)/g)].flatMap((m) => [...m[1].matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)].map((x) => +x[1])).filter((n) => !SPACES.has(n));
    check(odd.length === 0, `essai.css: spacing outside the scale of styles.css: ${odd.join(", ")} px`);
    const known = new Set([...sheet.matchAll(/var\((--[\w-]+)/g), ...sheet.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    check([...code.matchAll(/var\((--[\w-]+)/g)].every((m) => known.has(m[1])), "essai.css: uses a token that styles.css does not define");
  }

  // teif.js runs here: numbers, control letters, amounts in words, an invoice read from the place of its words, the checks and the file
  if (tjs) {
    let E = null;
    try { const sb = {}; sb.window = sb; vm.runInNewContext(tjs, sb, { filename: "teif.js", timeout: 2000 }); E = sb.GD && sb.GD.teif; } catch (e) { check(false, `teif.js does not load: ${e.message}`); }
    if (check(E && ["page", "read", "check", "totals", "xml", "fileName", "amountWords", "num", "mfKeyOk", "blank"].every((k) => typeof E[k] === "function"), "teif.js: GD.teif lacks a function the page needs")) {
      check(["1 250,500", "1.250,500", "1,250.500 DT", "1250.5"].every((s) => E.num(s, "TND") === 1250.5) && E.num("12.500", "TND") === 12.5 && E.num("1.250", "EUR") === 1250, "teif.js: num() misreads an amount");
      check(["0736202X", "0914089J", "1282182W", "1496298T"].every(E.mfKeyOk) && !E.mfKeyOk("0736202A"), "teif.js: mfKeyOk() no longer finds the control letter of a matricule fiscal");
      check(E.amountWords(1107.7, "TND") === "MILLE CENT SEPT DINARS et SEPT CENTS MILLIMES".toUpperCase() && E.amountWords(280.081, "TND") === "DEUX CENT QUATRE-VINGTS DINARS ET QUATRE-VINGT-UN MILLIMES" && E.amountWords(3571.97, "EUR") === "TROIS MILLE CINQ CENT SOIXANTE ET ONZE EUROS ET QUATRE-VINGT-DIX-SEPT CENTIMES" && E.amountWords(80200, "TND") === "QUATRE-VINGT MILLE DEUX CENTS DINARS", "teif.js: amountWords() writes an amount wrongly in French");
      // one A4 page, words placed as an invoicing program would
      const words = [[40, 60, "Atelier Essai SARL"], [40, 76, "12 rue de Carthage"], [40, 92, "2013 Ben Arous"], [40, 108, "MF : 1234567R/A/M/000"], [380, 60, "Facture N° F-2026-7"], [380, 76, "Date : 15/12/2026"], [320, 140, "Client :"], [320, 156, "Boutique Essai"], [320, 172, "5 avenue de la Liberté"], [320, 188, "4000 Sousse"], [320, 204, "MF : 1111111F/A/M/000"],
        [40, 260, "Désignation"], [280, 260, "Quantité"], [350, 260, "PU HT"], [430, 260, "TVA"], [490, 260, "Total HT"], [40, 280, "Pose d'une enseigne"], [300, 280, "2"], [350, 280, "125,250"], [430, 280, "19%"], [490, 280, "250,500"], [40, 300, "Transport"], [300, 300, "1"], [350, 300, "30,000"], [430, 300, "7%"], [490, 300, "30,000"],
        [380, 360, "Total HT"], [490, 360, "280,500"], [380, 376, "TVA"], [490, 376, "49,695"], [380, 392, "Timbre"], [490, 392, "1,000"], [380, 408, "Total TTC"], [490, 408, "331,195"]];
      const pageOf = (list) => E.page({ width: 595, height: 842, transform: [1, 0, 0, -1, 0, 842] }, list.map(([x, y, str]) => ({ str, dir: "ltr", width: str.length * 5, height: 10, transform: [10, 0, 0, 10, x, 842 - y] })));
      const inv = E.read([pageOf(words)]), sum = E.totals(inv);
      const got = [inv.type, inv.number, inv.date, inv.currency, inv.stamp, inv.seller.name, inv.seller.id, inv.seller.zip, inv.seller.city, inv.buyer.name, inv.buyer.id, inv.buyer.city, inv.lines.length, inv.lines[0] && inv.lines[0].desc, inv.lines[0] && inv.lines[0].pu, inv.lines[1] && inv.lines[1].vat, inv.printed.ttc];
      check(JSON.stringify(got) === JSON.stringify(["I-11", "F-2026-7", "2026-12-15", "TND", 1, "Atelier Essai SARL", "1234567RAM000", "2013", "Ben Arous", "Boutique Essai", "1111111FAM000", "Sousse", 2, "Pose d'une enseigne", 125.25, 7, 331.195]), `teif.js: read() misreads the test invoice of this checker (${JSON.stringify(got)})`);
      check(sum.ht === 280.5 && sum.tva === 49.695 && sum.ttc === 331.195 && E.check(inv).length === 0, `teif.js: totals() or check() are wrong on the test invoice (${JSON.stringify(sum)}, ${JSON.stringify(E.check(inv))})`);
      check(E.read([pageOf([])]).chars === 0, "teif.js: a scan (a page without words) must be recognised (chars = 0)");
      const wrong = E.blank(); wrong.seller.id = "123"; wrong.buyer.type = "I-02"; wrong.buyer.id = "12"; wrong.date = "2026-12-15"; wrong.due = "2026-01-01";
      const found = E.check(wrong).map((x) => `${x.field}:${x.code}`);
      check(["seller.name:need", "seller.id:mf", "buyer.id:cin", "due:due", "number:need", "lines.0.desc:need", "lines.0.pu:need"].every((x) => found.includes(x)), `teif.js: check() misses a mistake (found ${found.join(", ")})`);
      inv.buyer.name = 'A & B <b>"x"</b>'; inv.number = "F/2026/7";
      const x = E.xml(inv, "note -- of the page"), tagsOf = [...x.matchAll(/<(\/?)([A-Za-z]+)[^>]*?(\/?)>/g)], open = [];
      let sound = true;
      for (const m of tagsOf) { if (m[3]) continue; if (!m[1]) open.push(m[2]); else if (open.pop() !== m[2]) sound = false; }
      const order = ["<InvoiceHeader>", "<Bgm>", "<Dtm>", "<PartnerSection>", "<LinSection>", "<InvoiceMoa>", "<InvoiceTax>"].map((t) => x.indexOf(t));
      check(sound && !open.length && order.every((n, i) => n > 0 && (!i || n > order[i - 1])), "teif.js: xml() writes a file whose parts are missing, unclosed or in the wrong order");
      check(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<!-- note - of the page -->\n<TEIF controlingAgency="TTN" version="1.8.8">') && x.includes("A &amp; B &lt;b&gt;") && !x.includes("<b>") && x.includes(">F_2026_7<") && E.fileName(inv) === "TEIF_essai_F_2026_7.xml", "teif.js: xml() must open with the sentence that says it is a trial, escape the words of the invoice and write the number without /");
      check(!/RefTtnVal|<ds:|Signature/.test(x), "teif.js: xml() must not write a signature or a TTN reference: only TTN gives a reference, and the trial signs nothing");
      check(x.includes('currencyIdentifier="TND">331.195<') && (x.match(/<Lin>/g) || []).length === 2, "teif.js: xml() loses an amount or a line");
    }
  }
}

// ---------- report ----------
console.log("GrowDev site check\n");
console.log("  page  html(gz)  css(gz)   js(gz)  scripts  title  description");
for (const p of pages) console.log(`  ${p.code.padEnd(4)}  ${kb(p.htmlGz).padStart(8)}  ${kb(p.cssGz).padStart(7)}  ${kb(p.jsGz).padStart(7)}  ${String(p.scripts).padStart(7)}  ${String(p.title).padStart(5)}  ${String(p.desc).padStart(11)}`);
console.log(`\n  ${passed} checks passed`);
if (warns.length) console.log(`\n  ${warns.length} warning(s):\n   - ${warns.join("\n   - ")}`);
if (fails.length) { console.error(`\n  ${fails.length} failure(s):\n   - ${fails.join("\n   - ")}\n`); process.exit(1); }
console.log("\n  All checks passed.\n");
