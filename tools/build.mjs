#!/usr/bin/env node
// GrowDev static build — zero dependencies (Node 18+).
//   src/index.template.html + src/i18n/{fr,ar,en}.json  ->  site/index.html, site/ar/index.html, site/en/index.html
//   src/product.template.html + the "products" of src/site.json  ->  one page per product and language (site/planifixator/, site/ar/planifixator/, site/en/planifixator/)
//   src/{service,tool,products,contact,legal}.template.html + the "pages" of src/site.json  ->  one page per page and language (site/odoo/, site/websites/, site/products/, site/contact/, site/legal/ and their /ar/ and /en/ twins)
//   src/partials/*.html (head, header, footer, phone bar, last call, icon sprite) are shared by all the templates.
//   a page with a "reel" in src/site.json (the Odoo and Websites pages) also gets the animated overview built from "reels" (see reelSection below) and loads assets/css/reel.css and assets/js/reel.js.
//   plus runtime dictionaries, sitemap.xml, robots.txt, llms.txt, llms-full.txt and (custom domains only) CNAME.
//   The site address is the single "url" setting in src/site.json; everything above is derived from it.
// Usage: node tools/build.mjs [--out DIR] [--index-links]
//   --out DIR       copy site/ to DIR and write the generated files there (site/ stays untouched)
//   --index-links   link to ".../index.html" instead of ".../" (for file:// previews and artifact hosts)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { jsonLd, productJsonLd, pageJsonLd, sitemap, robots, llms, llmsFull, pageUrl, productPath, productUrl, pagesOf, subPath, subUrl, crumbKey, serviceNameKey, TUNISIA, SERVICE, SERVICES, priceList, priceText, packPoints, priceCats, catKeys, catGroups, catFrom, planPoints } from "./seo.mjs";
import { imageSize } from "./imgsize.mjs";
import { analyticsProblems, analyticsOf, analyticsHead, analyticsTextProblems, applyAnalyticsTexts, eventAttrs } from "./analytics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
const INDEX_LINKS = flag("--index-links");

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "src/site.json"), "utf8"));
const template = fs.readFileSync(path.join(ROOT, "src/index.template.html"), "utf8");
const productTemplate = fs.readFileSync(path.join(ROOT, "src/product.template.html"), "utf8");
const D = Object.fromEntries(cfg.langs.map((l) => [l.code, JSON.parse(fs.readFileSync(path.join(ROOT, `src/i18n/${l.code}.json`), "utf8"))]));

let OUT = path.join(ROOT, "site");
if (opt("--out")) {
  OUT = path.resolve(opt("--out"));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, "site"), OUT, { recursive: true });
}

const problems = [];
const fail = (m) => problems.push(m);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const used = new Set();

// Shared pieces (src/partials/<name>.html): the head, the header, the icon sprite and the footer are written once and used by the home page and by every
// product page. A template holds a line <!--include:name--> where a piece goes. "%%key%%" inside a piece is filled in right here (it sits in front of a
// data-i18n-attr, which is resolved before the {{placeholders}} are); every other {{placeholder}} is filled in per page, like in the templates.
const partial = (name, vars) => {
  const f = path.join(ROOT, "src/partials", name + ".html");
  if (!fs.existsSync(f)) { fail(`src/partials/${name}.html does not exist`); return ""; }
  return fs.readFileSync(f, "utf8").replace(/\n$/, "").replace(/%%(\w+)%%/g, (m, k) => { if (k in vars) return vars[k]; fail(`src/partials/${name}.html: unknown %%${k}%%`); return m; });
};
const withPartials = (tpl, vars) => tpl.replace(/^<!--include:([\w-]+)-->$/gm, (m, name) => partial(name, vars));
const HOME_TEMPLATE = withPartials(template, { brandKey: "brand.aria" });
const PRODUCT_TEMPLATE = withPartials(productTemplate, { brandKey: "brand.home" });
// The other pages ("pages" in src/site.json, see tools/seo.mjs): one template per kind.
const PAGES = pagesOf(cfg);
const KINDS = ["service", "tool", "prices", "products", "contact", "legal"];   // "tool": the trial e-invoice (step 24), the one page with fields and with a program of its own
const PAGE_TEMPLATES = Object.fromEntries(KINDS.map((kind) => {
  const f = path.join(ROOT, `src/${kind}.template.html`);
  if (!fs.existsSync(f)) { fail(`src/${kind}.template.html does not exist`); return [kind, ""]; }
  return [kind, withPartials(fs.readFileSync(f, "utf8"), { brandKey: "brand.home" })];
}));
const MOCK_NAMES = ["mockShop", "mockOdoo", "mockStock", "mockTrack", "mockPhone", "mockEinv", "mockPdf", "mockTeif"];
const HAS_CONTACT_BLOCK = ["service", "tool", "prices", "products", "contact"];   // these pages carry a #contact block themselves; the others send the visitor to the contact page

// Asset versions. GitHub Pages lets a browser keep a stylesheet or a script for about ten minutes without asking again, and nothing in
// a file name changes when the file does. After a deploy a visitor could therefore receive the NEW page with the OLD stylesheet: a broken
// layout until the cache expires. So every local stylesheet, script and client logo is requested as "file?v=<8 hex digits>", where the digits
// are the start of the file's SHA-256. The address changes exactly when the content changes, and never otherwise.
// tools/check.mjs recomputes the same digits and fails the build on any reference that is missing one or carries a stale one.
const assetVersion = (relPath, where) => {
  const f = path.join(OUT, relPath);
  if (!fs.existsSync(f)) { fail(`${where}: ${relPath} does not exist`); return "missing"; }
  return crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 8);
};
const CODE_REF = /(<(?:link|script)\b[^>]*?\s(?:href|src)=")((?:(?:\.\.\/)+|\/)?assets\/(?:css|js)\/[\w.-]+\.(?:css|js))(?:\?v=[0-9a-f]*)?(")/g;
const versionCodeRefs = (html, where) => html.replace(CODE_REF, (m, a, ref, c) => `${a}${ref}?v=${assetVersion(ref.replace(/^(?:(?:\.\.\/)+|\/)/, ""), where)}${c}`);

// Theme: "light" is what a first-time visitor sees (palette A). "defaultTheme" is what a first-time visitor sees ("dark", "light", or "system" = follow the device);
// a choice made with the toggle always wins (boot.js, theme.js). The two colours feed <meta name="theme-color"> (the browser bar on phones)
// and tools/check.mjs checks that they equal --bg in each theme of styles.css.
const THEME_DEFAULT = cfg.defaultTheme || "dark";
if (!["dark", "light", "system"].includes(THEME_DEFAULT)) fail(`"defaultTheme" in src/site.json must be "dark", "light" or "system" (got "${THEME_DEFAULT}")`);
const THEME_COLOR = { dark: "#181818", light: "#fafaf7", ...(cfg.themeColor || {}) };
for (const [k, v] of Object.entries(THEME_COLOR)) if (!/^#[0-9a-f]{6}$/i.test(v)) fail(`"themeColor.${k}" in src/site.json must be a #rrggbb colour (got "${v}")`);

// Clients: the logos in the first screen. One entry per client in src/site.json ("clients"); the picture lives in site/assets/img/clients/.
// A logo is shown (and the client named in llms.txt) only when "confirmed": true, that is when the client has agreed. Until then the first screen shows the first promise instead.
// The build reads each picture's real size, so the width and height attributes in the pages are always right and a logo can never be stretched by a wrong attribute.
// "lang" (optional) is the language of the name when it is not the page's own (the Arabic name shown on the French and English pages gets lang="ar").
const CLIENTS = Array.isArray(cfg.clients) ? cfg.clients : [];
const clientDims = CLIENTS.map((c, i) => {
  const where = `src/site.json clients[${i}]${c && c.name ? ` ("${c.name}")` : ""}`;
  if (!c || typeof c.name !== "string" || !c.name.trim()) { fail(`${where}: "name" is required`); return null; }
  if (typeof c.logo !== "string" || !/^[\w.-]+\.(webp|png|jpe?g|svg)$/i.test(c.logo)) { fail(`${where}: "logo" must be a file name such as acme.webp (webp, png, jpg or svg)`); return null; }
  if (typeof c.confirmed !== "boolean") fail(`${where}: "confirmed" must be true or false (true only once the client has agreed to be shown)`);
  if (c.lang !== undefined && !cfg.langs.some((l) => l.code === c.lang)) fail(`${where}: "lang" must be one of ${cfg.langs.map((l) => l.code).join(", ")}`);
  const file = path.join(OUT, "assets/img/clients", c.logo);
  const dim = fs.existsSync(file) ? imageSize(file) : null;
  if (!dim) { fail(`${where}: site/assets/img/clients/${c.logo} is missing or is not a readable image`); return null; }
  return dim;
});

// Cases ("Réalisations", home page, right after the services): one entry per project in src/site.json ("cases"), owner's facts of 19 Dec 2026.
// A case is shown only when "confirmed": true AND its client is a confirmed client (written yes, see "clients"); its logo comes from there.
// "at" names the company the work was done for (the integrator, e.g. Tech Compétences) when it was not GrowDev's own contract: the role line must say so.
// "points" is how many key points it has (cases.<id>.c1 to cN in the dictionaries). The words are under cases.<id>.t, .c<n> and .role. No figure, ever.
const CASES = Array.isArray(cfg.cases) ? cfg.cases : [];
CASES.forEach((k, i) => {
  const where = `src/site.json cases[${i}]${k && k.id ? ` ("${k.id}")` : ""}`;
  if (!k || !/^[a-z][a-z0-9]*$/.test(k.id || "")) fail(`${where}: "id" must be a short lowercase word`);
  else if (CASES.findIndex((o) => o && o.id === k.id) !== i) fail(`${where}: the id is used twice`);
  const c = CLIENTS.find((x) => x && x.name === k.client);
  if (!c) fail(`${where}: "client" must be the exact name of an entry of "clients"`);
  if (typeof k.confirmed !== "boolean") fail(`${where}: "confirmed" must be true or false`);
  else if (k.confirmed && !(c && c.confirmed === true)) fail(`${where}: a case is shown only for a client who agreed in writing ("confirmed": true in "clients")`);
  if (!Number.isInteger(k.points) || k.points < 1 || k.points > 6) fail(`${where}: "points" must be a whole number from 1 to 6`);
  if (k.at !== undefined && (typeof k.at !== "string" || !k.at.trim())) fail(`${where}: "at" must be the name of the company the work was done for, or left out`);
});
// "kinds" sorts a project under the filters (web, odoo, app). "shot" (optional): a screenshot in site/assets/img/work/, shown instead of the logo.
// "ownWork": our own projects, whose words already exist on their page ("t", "p", "role" are dictionary keys).
const CASE_KINDS = ["web", "odoo", "app"], OWN_WORK = Array.isArray(cfg.ownWork) ? cfg.ownWork : [];
for (const k of [...CASES, ...OWN_WORK]) if (!k || !Array.isArray(k.kinds) || !k.kinds.length || k.kinds.some((x) => !CASE_KINDS.includes(x))) fail(`src/site.json: the project "${k && k.id}" needs "kinds", from ${CASE_KINDS.join(", ")}`);
function casesBlock(tr, L, base) {
  const shown = CASES.filter((k) => k && k.confirmed === true);
  if (!shown.length) return "";
  const t = (key) => `<span data-i18n="${key}">${esc(tr(key))}</span>`;
  const tags = (k) => `<p class="case__tags">${k.kinds.map((x) => `<span>${esc(tr(`cases.k.${x}`))}</span>`).join(" ")}</p>`;
  const cover = (f, cls) => { const file = f.includes("/") ? f : `assets/img/work/${f}`, abs = path.join(OUT, file), d = fs.existsSync(abs) ? imageSize(abs) : null; if (!d) { fail(`site/${file} is missing or is not a readable image`); return ""; } return `<div class="case__cover${cls}"><img src="${base}${file}?v=${assetVersion(file, L.code)}" width="${d.w}" height="${d.h}" alt="" loading="lazy" decoding="async"></div>`; };
  return `<section class="section" id="realisations" aria-labelledby="cases-title">
  <div class="wrap">
    <div class="sec-head" data-reveal>
      <h2 class="h2" id="cases-title" data-i18n="cases.title">${esc(tr("cases.title"))}</h2>
      <p class="lead" data-i18n="cases.lead">${esc(tr("cases.lead"))}</p>
    </div>
    <div class="case-filter" role="group" aria-label="${esc(tr("cases.filter"))}" data-reveal>
      ${["all", ...CASE_KINDS.filter((x) => [...shown, ...OWN_WORK].some((k) => k.kinds.includes(x)))].map((x, i) => `<button type="button" data-kind="${x}" aria-pressed="${i === 0}">${esc(tr(`cases.k.${x}`))}</button>`).join("\n      ")}
    </div>
    <div class="case-grid">
${shown.map((k) => {
    const ci = CLIENTS.findIndex((x) => x && x.name === k.client), c = CLIENTS[ci], d = clientDims[ci];
    const lang = c.lang && c.lang !== L.code ? ` lang="${c.lang}"` : "";
    const pts = Array.from({ length: k.points }, (_, n) => `<li data-i18n="cases.${k.id}.c${n + 1}">${esc(tr(`cases.${k.id}.c${n + 1}`))}</li>`).join("");
    const logo = `<img src="${base}assets/img/clients/${esc(c.logo)}?v=${assetVersion("assets/img/clients/" + c.logo, L.code)}" width="${d.w}" height="${d.h}" alt="" loading="lazy" decoding="async">`;
    return `      <article class="case" id="case-${k.id}" data-kinds="${k.kinds.join(" ")}" data-reveal>
        ${k.shot ? `${cover(k.shot, " case__cover--shot")}
        <div class="case__top"><span class="client case__logo">${logo}</span><p class="case__client"${lang}>${esc(c.name)}</p></div>` : `<div class="case__cover">${logo}</div>
        <p class="case__client"${lang}>${esc(c.name)}</p>`}
        ${tags(k)}
        <h3 data-i18n="cases.${k.id}.t">${esc(tr(`cases.${k.id}.t`))}</h3>
        <ul class="checks">${pts}</ul>
        <p class="case__role">${t(`cases.${k.id}.role`)}</p>
      </article>`;
  }).join("\n")}
${OWN_WORK.map((k) => `      <article class="case case--own" id="case-${k.id}" data-kinds="${k.kinds.join(" ")}" data-reveal>
        ${k.img ? cover(k.img, "") : `<div class="case__cover case__cover--mark" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-pin"/></svg></div>`}
        ${tags(k)}
        <h3>${esc(tr(k.t))}</h3>
        <p>${esc(tr(k.p))}</p>
        <a class="textlink" href="${esc(k.href)}"><span>${esc(tr("cases.see"))}<span class="sr-only"> ${k.id === "ecotrack" ? "EcoTrack" : "Planifixator"}</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
        <p class="case__role">${esc(tr(k.role))}</p>
      </article>`).join("\n")}
    </div>
  </div>
</section>`;
}

// Optional links and contact switches (all in src/site.json). Nothing is shown for a setting that is empty or missing.
const HTTPS = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s"'<>]*)?$/i;
const PROFILES = cfg.profiles && typeof cfg.profiles === "object" ? cfg.profiles : {};
if (cfg.repo !== undefined && cfg.repo !== "" && !HTTPS.test(cfg.repo)) fail(`"repo" in src/site.json must be an https:// address (got ${JSON.stringify(cfg.repo)})`);
for (const [k, v] of Object.entries(PROFILES)) {
  if (!["github", "linkedin", "facebook"].includes(k)) fail(`"profiles.${k}" in src/site.json is not supported; use "github", "linkedin" or "facebook"`);
  else if (v !== "" && !HTTPS.test(v)) fail(`"profiles.${k}" in src/site.json must be an https:// address (got ${JSON.stringify(v)})`);
}
if (cfg.whatsapp !== undefined && cfg.whatsapp !== "" && !/^\d{8,15}$/.test(String(cfg.whatsapp))) fail(`"whatsapp" in src/site.json must be the number in international format, digits only, for example 21620123456 (got ${JSON.stringify(cfg.whatsapp)})`);

function lastmod() {
  try {
    const d = execSync("git log -1 --format=%cs -- src site/assets", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  } catch (e) { /* not a git checkout */ }
  return new Date().toISOString().slice(0, 10);
}
const LASTMOD = lastmod();

// ---------- dictionary checks ----------
const allKeys = Object.keys(D.fr);   // includes the "<key>.on" wordings used when the visit statistics are on (see tools/analytics.mjs)
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const tags = (s) => [...s.matchAll(/<\/?(\w+)/g)].map((m) => m[1]).join(",");
for (const l of cfg.langs) {
  for (const k of allKeys) {
    if (!(k in D[l.code])) { fail(`${l.code}: missing key "${k}"`); continue; }
    if (vars(D.fr[k]) !== vars(D[l.code][k])) fail(`${l.code}: placeholders differ for "${k}"`);
    if (tags(D.fr[k]) !== tags(D[l.code][k])) fail(`${l.code}: HTML tags differ for "${k}"`);
  }
  for (const k of Object.keys(D[l.code])) if (!(k in D.fr)) fail(`${l.code}: unknown key "${k}"`);
}

// ---------- visit statistics (src/site.json "analytics"; off while it is empty) ----------
// On: the footer and the legal notice use their "<key>.on" wording, the head gets the one script and the CSP its host, the buttons report their clicks. Off: nothing changes.
for (const p of analyticsProblems(cfg)) fail(p);
for (const p of analyticsTextProblems(D)) fail(p);
const ANALYTICS = analyticsOf(cfg);
applyAnalyticsTexts(ANALYTICS, D);
const baseKeys = Object.keys(D.fr);
const SHARED_VALS = { ...analyticsHead(ANALYTICS), evMail: eventAttrs(ANALYTICS, "email-click", "final"), evMailFoot: eventAttrs(ANALYTICS, "email-click", "footer") };   // placeholders every page can use

// ---------- page generation ----------
const rel = (from, to) => {
  const base = from.path === "/" ? "" : "../";
  const r = base + (to.path === "/" ? "" : to.path.slice(1));
  return (r || "./") + (INDEX_LINKS && r.endsWith("/") ? "index.html" : "");
};
// The same for any two page addresses of any depth ("/ar/planifixator/" -> "/en/planifixator/" gives "../../en/planifixator/").
const relPath = (from, to) => {
  const f = from.split("/").filter(Boolean), t = to.split("/").filter(Boolean);
  let i = 0;
  while (i < f.length && i < t.length && f[i] === t[i]) i++;
  const r = "../".repeat(f.length - i) + t.slice(i).map((s) => s + "/").join("");
  return (r || "./") + (INDEX_LINKS && r.endsWith("/") ? "index.html" : "");
};

// The links between the pages. "from" is the address of the page being written, "current" the id of that page ("home", a page id, or "product"),
// "parent" the id of the page it belongs to (a product page belongs to the products page).
const pageOf = (id) => PAGES.find((p) => p && p.id === id);
function navVals(L, from, current, parent) {
  const to = (id) => (pageOf(id) ? relPath(from, subPath(cfg, pageOf(id), L.code)) : "#top");
  const attr = (id) => (current === id ? ' aria-current="page"' : parent === id ? ' aria-current="true"' : "");
  return {
    odooHref: to("odoo"), odooAttr: attr("odoo"),
    webHref: to("web"), webAttr: attr("web"),
    mobHref: to("mobile"), mobAttr: attr("mobile"),
    wpHref: to("wordpress"), digHref: to("transformation"), prxHref: to("prixodoo"),   // three pages for what people type into Google (step 25, 23 Dec 2026): in the footer and in the links between the pages, not in the menu
    essHref: to("essai"),   // the trial e-invoice (step 24, 23 Dec 2026): on the home page (#services) and on the e-invoicing page ("tryLink")
    efaHref: to("efacture"),   // the e-invoicing page (23 Dec 2026): in the footer, on the home page (#services) and under the Tunisian rules of the Odoo page; not in the menu
    plansHref: `${to("tarifs")}#accompagnement`,   // the monthly Odoo packs, on the price list since 31 Dec 2026
    pricesHref: to("tarifs"), pricesAttr: attr("tarifs"),   // the price list (28 Dec 2026): "Prices" in the menu used to lead to the service cards of the home page
    productsHref: to("products"), productsAttr: attr("products"),
    contactPageHref: to("contact"), contactHref: to("contact"), legalHref: to("legal")
  };
}

// The text of one language: tr("key") gives a dictionary entry and remembers that the key is used.
const makeTr = (L) => {
  const T = D[L.code];
  return (k) => { if (!(k in T)) { fail(`${L.code}: template uses missing key "${k}"`); return k; } used.add(k); return T[k]; };
};

// The two passes that turn a template into the text of one language: data-i18n and data-i18n-attr.
function translate(html, L, tr) {
  html = html.replace(/(<(\w+)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g, (m, open, tag, key, inner, close) => open + tr(key) + close);
  html = html.replace(/<(\w+)\b[^>]*?\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tagStr, tag, spec) => {
    let out = tagStr;
    for (const pair of spec.split(";")) {
      const i = pair.indexOf(":"), attr = pair.slice(0, i), val = esc(tr(pair.slice(i + 1)));
      const re = new RegExp(`(\\s${attr}=")[^"]*(")`);
      out = re.test(out) ? out.replace(re, (mm, a, b) => a + val + b) : out.replace(/>$/, ` ${attr}="${val}">`);
    }
    return out;
  });

  return html;
}

// The last steps for every page: fill the {{placeholders}}, version the stylesheets and scripts, check the result, write the file.
function finish(html, L, vals, file) {
  const all = { ...SHARED_VALS, ...vals };
  html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in all)) { fail(`${L.code}: unknown placeholder ${m}`); return m; } return all[k]; });
  html = versionCodeRefs(html, L.code);

  // sanity checks on the final page
  if (/\{\{\w+\}\}/.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, ""))) fail(`${L.code}: unreplaced placeholder left in page`);
  if (/data-i18n="[^"]+"[^>]*><\/\w+>/.test(html)) fail(`${L.code}: an element with data-i18n is still empty`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) fail(`${L.code}: duplicate ids ${[...new Set(dup)].join(", ")}`);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return path.relative(ROOT, file);
}

// The WhatsApp address with a ready first message (the page the visitor comes from is named in it). Empty when no number is set in src/site.json.
const waHref = (text) => (cfg.whatsapp ? `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}` : "");
const socialIcon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const chatIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chat"/></svg>`;
// The links to WhatsApp of a page (first screen of the home page, final block, phone bar, footer, round button of wide screens); each is written only when a number is set.
function whatsapp(tr, textKey) {
  const text = tr(textKey), href = waHref(text);
  const parts = { waButton: tr("contact.wa"), quickWa: tr("quick.wa"), footWa: tr("foot.wa") };
  if (!href) return { waButton: "", quickWa: "", footWa: "", waFloat: "", heroWa: "" };
  return {
    heroWa: `<a class="btn btn-ghost btn-lg" href="${href}" rel="noopener"${eventAttrs(ANALYTICS, "whatsapp-click", "hero")}>${chatIcon}<span>${esc(parts.quickWa)}</span></a>`,
    waButton: `<a class="btn btn-primary btn-lg" href="${href}" rel="noopener"${eventAttrs(ANALYTICS, "whatsapp-click", "final")}>${chatIcon}<span>${esc(parts.waButton)}</span></a>`,
    quickWa: `<a class="btn btn-ghost" href="${href}" rel="noopener"${eventAttrs(ANALYTICS, "whatsapp-click", "phone-bar")}>${chatIcon}<span>${esc(parts.quickWa)}</span></a>`,
    footWa: `<li>${socialIcon("wa")}<a href="${href}" rel="noopener" dir="ltr"${eventAttrs(ANALYTICS, "whatsapp-click", "footer")}><span class="sr-only">${esc(parts.footWa)} </span>${waDisplay(cfg.whatsapp)}</a></li>`,
    waFloat: `<a class="wa-float" href="${href}" rel="noopener" aria-label="${esc(parts.waButton)}"${eventAttrs(ANALYTICS, "whatsapp-click", "float")}>${socialIcon("wa")}</a>`
  };
}

// The small pictures of the first screen and of "Follow one order". They are drawn in HTML and CSS (no image file), aria-hidden: the sentence under each
// picture says the same thing in words. They hold no real data: skeleton bars stand for names and amounts, so the site invents no client, no figure and no price.
function mocks(tr) {
  const t = (k) => esc(tr(k));
  const item = `<span class="mock__item"><span class="sk sk--img"></span><span class="sk-col"><span class="sk sk--l"></span><span class="sk sk--s"></span></span></span>`;
  const line = `<span class="mock__line"><span class="sk sk--l"></span><span class="sk sk--xs"></span></span>`;
  const check = `<svg viewBox="0 0 24 24"><use href="#i-check"/></svg>`;
  return {
    mockPhone: `<div class="mock mock--phone"><div class="phone"><span class="phone__bar"></span><span class="phone__brand">${t("mock.shop")}</span>${item}${item}<span class="mock__btn">${t("mock.order")}</span></div></div>`,
    mockShop: `<div class="mock mock--shop"><div class="mock__bar"><span class="mock__dots"><i></i><i></i><i></i></span><span class="mock__title">${t("mock.shop")}</span></div><div class="mock__body">${item}${item}<div class="mock__sum"><span>${t("mock.cart")}</span><b>${t("mock.items")}</b></div><span class="mock__btn">${t("mock.order")}</span></div></div>`,
    mockOdoo: `<div class="mock mock--odoo"><div class="mock__bar"><span class="mock__brand" dir="ltr">Odoo</span><span class="mock__title">${t("mock.sale")}</span><span class="pill">${t("mock.confirmed")}</span></div><div class="mock__body">${line}${line}${line}</div></div>`,
    mockStock: `<div class="mock mock--stock"><div class="tile"><span class="tile__k">${t("mock.stock")}</span><span class="bars"><i style="--h:84%"></i><i style="--h:62%"></i><i style="--h:38%"></i></span></div><div class="tile"><span class="tile__k">${t("mock.invoice")}</span><span class="pill pill--ok">${check}${t("mock.ready")}</span><span class="sk sk--l"></span><span class="sk sk--s"></span></div></div>`,
    mockTrack: `<div class="mock mock--phone"><div class="phone"><span class="phone__bar"></span><span class="phone__brand" dir="ltr">Odoo</span><ol class="track"><li class="is-done"><i>${check}</i>${t("mock.received")}</li><li class="is-done"><i>${check}</i>${t("mock.prepared")}</li><li class="is-now"><i></i>${t("mock.shipped")}</li></ol></div></div>`,
    mockEinv: `<div class="mock mock--einv"><div class="mock__bar"><span class="mock__brand" dir="ltr">El Fatoora</span><span class="mock__title">${t("mock.invoice")}</span><span class="pill">${check}${t("mock.signed")}</span></div><div class="mock__body"><span class="einv"><span class="einv__qr"></span><span class="sk-col"><span class="einv__k">${t("mock.ref")}</span><span class="sk sk--l"></span><span class="sk sk--s"></span></span></span></div></div>`,
    // the trial e-invoice: a PDF becomes a structured file (the tags are the ones of a real TEIF file); marked "Trial", never "Signed"
    mockPdf: `<div class="mock mock--shop"><div class="mock__bar"><span class="mock__brand" dir="ltr">PDF</span><span class="mock__title">${t("mock.invoice")}</span></div><div class="mock__body">${line}${line}${line}</div></div>`,
    mockTeif: `<div class="mock mock--odoo"><div class="mock__bar"><span class="mock__brand" dir="ltr">TEIF</span><span class="mock__title">${t("mock.invoice")}</span><span class="pill">${t("mock.trial")}</span></div><div class="mock__body">${["InvoiceHeader", "PartnerSection", "LinSection", "InvoiceTax"].map((x) => `<span class="mock__line"><span class="einv__k" dir="ltr">&lt;${x}&gt;</span><span class="sk sk--s"></span></span>`).join("")}</div></div>`
  };
}

function render(L) {
  const tr = makeTr(L);
  const base = L.path === "/" ? "" : "../";
  const html = translate(HOME_TEMPLATE, L, tr);

  // First screen, under the button: the logos of the clients who agreed (src/site.json, "confirmed": true); with none, the first promise, which is true today.
  const shown = CLIENTS.map((c, i) => ({ c, d: clientDims[i] })).filter((x) => x.c && x.c.confirmed === true && x.d);
  const proofTitle = esc(tr("hero.proof"));
  const heroProof = shown.length
    ? `<div class="proof"><p class="proof__t">${proofTitle}</p><ul class="logos">${shown.map(({ c, d }) =>
      `<li class="client"><img src="${base}assets/img/clients/${esc(c.logo)}?v=${assetVersion("assets/img/clients/" + c.logo, L.code)}" width="${d.w}" height="${d.h}" alt="${esc(c.name)}"${c.lang && c.lang !== L.code ? ` lang="${c.lang}"` : ""} decoding="async"></li>`).join("")}</ul></div>`
    : `<p class="proof proof--promise"><b>${esc(tr("p1.t"))}.</b> ${esc(tr("p1.p"))}</p>`;

  const ogFile = `og-${L.code}.jpg`;
  if (!fs.existsSync(path.join(OUT, "assets/img", ogFile))) fail(`${L.code}: missing assets/img/${ogFile} (run: node tools/make-og.cjs)`);
  const ogImage = `${cfg.url}/assets/img/${ogFile}`;
  const others = cfg.langs.filter((o) => o.code !== L.code);
  const xdef = cfg.langs.find((o) => o.code === cfg.xDefault);
  const entry = L.path === "/";
  const vals = {
    lang: L.code, dir: L.dir, base,
    themeDefault: THEME_DEFAULT,
    themeColorInit: THEME_COLOR[THEME_DEFAULT === "light" ? "light" : "dark"], themeColorDark: THEME_COLOR.dark, themeColorLight: THEME_COLOR.light,
    title: esc(tr("meta.title")), description: esc(tr("meta.desc")),
    canonical: pageUrl(cfg, L.code), ogImage, ogAlt: esc(tr("meta.og.alt")), ogLocale: L.ogLocale,
    ogAlternates: others.map((o) => `<meta property="og:locale:alternate" content="${o.ogLocale}">`).join("\n"),
    hreflang: [...cfg.langs.map((o) => `<link rel="alternate" hreflang="${o.code}" href="${pageUrl(cfg, o.code)}">`),
      `<link rel="alternate" hreflang="x-default" href="${pageUrl(cfg, xdef.code)}">`].join("\n"),
    preload: (cfg.preload[L.code] || []).map((f) => `<link rel="preload" href="${base}assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join("\n"),
    entryAttrs: entry ? " data-entry" + others.map((o) => ` data-${o.code}="${rel(L, o)}"`).join("") : "",
    home: "", brandHref: "#top",
    ...navVals(L, L.path, "home"), contactHref: "#contact",
    langLinks: cfg.langs.map((o) => `<a href="${o.code === L.code ? "#top" : rel(L, o)}" hreflang="${o.code}" lang="${o.code}" data-lang="${o.code}" title="${o.name}"${o.code === L.code ? ' aria-current="page"' : ""}>${o.label}</a>`).join(""),
    headExtra: "",
    heroProof, cases: casesBlock(tr, L, base), ...mocks(tr),
    mailSubject: encodeURIComponent(tr("contact.mailsubject")),
    mailBody: encodeURIComponent(tr("contact.mailbody")),
    ...whatsapp(tr, "contact.wa.text"),
    footFacebook: PROFILES.facebook ? `<li><a href="${esc(PROFILES.facebook)}" rel="noopener" aria-label="Facebook">${socialIcon("facebook")}</a></li>` : "",
    footGithub: PROFILES.github ? `<li><a href="${esc(PROFILES.github)}" rel="me noopener" aria-label="GitHub">${socialIcon("github")}</a></li>` : "",
    footLinkedin: PROFILES.linkedin ? `<li><a href="${esc(PROFILES.linkedin)}" rel="me noopener" aria-label="LinkedIn">${socialIcon("linkedin")}</a></li>` : "",
    aboutLinkedin: PROFILES.linkedin ? `<a class="textlink" href="${esc(PROFILES.linkedin)}" rel="me noopener" dir="ltr">LinkedIn</a>` : "",
    jsonld: JSON.stringify(jsonLd(cfg, D, L.code, { ogImage, lastmod: LASTMOD })).replace(/</g, "\\u003c")
  };
  const file = path.join(OUT, L.path === "/" ? "index.html" : L.path.slice(1), L.path === "/" ? "" : "index.html");
  return finish(html, L, vals, file);
}

// ---------- product pages ----------
// One page per product and language, from src/product.template.html and the "products" entries of src/site.json. The product's own text lives in the
// dictionaries under "plx." (the Planifixator page) and "prod." (the animation button); the facts (name, version, system, download, pictures) live in site.json.
const PRODUCTS = Array.isArray(cfg.products) ? cfg.products : [];
const MEDIA_DIR = "assets/media";
const productImg = (P, file) => `assets/img/${P.id}/${file}`;
const productDims = new Map();
function checkProductConfig() {
  const ids = new Set();
  PRODUCTS.forEach((P, i) => {
    const where = `src/site.json products[${i}]${P && P.name ? ` ("${P.name}")` : ""}`;
    if (!P || !/^[a-z][a-z0-9-]*$/.test(P.id || "")) return fail(`${where}: "id" must be lowercase letters, digits and hyphens (it names site/assets/img/<id>/)`);
    if (ids.has(P.id)) fail(`${where}: duplicate id "${P.id}"`);
    ids.add(P.id);
    for (const k of ["name", "slug", "version", "os", "category"]) if (typeof P[k] !== "string" || !P[k].trim()) fail(`${where}: "${k}" is required`);
    if (!/^[a-z][a-z0-9-]*$/.test(P.slug || "")) fail(`${where}: "slug" must be lowercase letters, digits and hyphens`);
    if (!/^[a-z]+$/.test(P.dict || "")) fail(`${where}: "dict" is the prefix of the product's keys in src/i18n/*.json (lowercase letters, for example "plx")`);
    if (!/^\d+\.\d+\.\d+$/.test(P.version || "")) fail(`${where}: "version" must look like 1.3.1`);
    if (!P.download || !HTTPS.test(P.download.url || "")) fail(`${where}: download.url must be an https:// address`);
    if (!P.media || !Array.isArray(P.media.video) || !P.media.video.length || !P.media.poster) fail(`${where}: media.video (a list of files in site/${MEDIA_DIR}/) and media.poster (a file in site/assets/img/${P.id}/) are required`);
    else {
      for (const v of P.media.video) if (!fs.existsSync(path.join(OUT, MEDIA_DIR, v))) fail(`${where}: site/${MEDIA_DIR}/${v} does not exist`);
      const d = imageSize(path.join(OUT, productImg(P, P.media.poster)));
      if (!d) fail(`${where}: site/${productImg(P, P.media.poster)} is missing or is not a readable image`);
      else productDims.set(`${P.id}/poster`, d);
    }
    if (!Array.isArray(P.uiLanguages) || !P.uiLanguages.length || P.uiLanguages.some((c) => !cfg.langs.some((l) => l.code === c))) fail(`${where}: "uiLanguages" is the list of languages the product's own interface speaks, from ${cfg.langs.map((l) => l.code).join(", ")} (for example ["en"])`);
    if (!P.download || typeof P.download.confirmed !== "boolean") fail(`${where}: download.confirmed must be true or false (false until the download address is final: the page then carries no downloadUrl in its structured data and the checker warns)`);
    if (!Array.isArray(P.presets) || !P.presets.length || P.presets.some((r) => !r || typeof r.name !== "string" || !r.name.trim() || !Number.isInteger(r.work) || !Number.isInteger(r.rest))) fail(`${where}: "presets" must be a list of { "name", "work", "rest" } with the minutes as whole numbers`);
    if (P.tray) {
      const d = imageSize(path.join(OUT, productImg(P, P.tray.file || "")));
      if (!d) fail(`${where}: tray.file must be a readable image in site/${productImg(P, "")}`);
      else productDims.set(`${P.id}/tray`, d);
    }
    for (const s of P.screens || []) {
      const d = imageSize(path.join(OUT, productImg(P, s.file || "")));
      if (!/^[a-z]+$/.test(s.id || "") || !d) fail(`${where}: screen "${s.id}": "id" must be lowercase letters and "file" must be a readable image in site/${productImg(P, "")}`);
      else productDims.set(`${P.id}/${s.id}`, d);
    }
    if (!cfg.langs.some((l) => l.code === cfg.xDefault)) fail(`"xDefault" must be one of the languages`);
  });
}
checkProductConfig();

function checkPagesConfig() {
  const ids = new Set(), folders = new Set([...PRODUCTS.map((P) => P.slug), ...cfg.langs.map((l) => l.path.replace(/\//g, "")).filter(Boolean), "assets"]);
  for (const id of ["odoo", "web", "mobile", "wordpress", "transformation", "prixodoo", "efacture", "essai", "tarifs", "products", "contact", "legal"]) if (!PAGES.some((p) => p && p.id === id)) fail(`src/site.json "pages" must list the page "${id}": the menu, the footer and the home page link to it`);
  PAGES.forEach((pg, i) => {
    const where = `src/site.json pages[${i}]${pg && pg.id ? ` ("${pg.id}")` : ""}`;
    if (!pg || !/^[a-z][a-z0-9-]*$/.test(pg.id || "")) return fail(`${where}: "id" must be lowercase letters, digits and hyphens`);
    if (ids.has(pg.id)) fail(`${where}: duplicate id`);
    ids.add(pg.id);
    if (!/^[a-z][a-z0-9-]*$/.test(pg.folder || "")) fail(`${where}: "folder" must be lowercase letters, digits and hyphens (it is the address: /<folder>/)`);
    else if (folders.has(pg.folder)) fail(`${where}: the folder "${pg.folder}" is already used (by a product, a language or assets)`);
    else folders.add(pg.folder);
    if (!KINDS.includes(pg.kind)) fail(`${where}: "kind" must be one of ${KINDS.join(", ")}`);
    if (!/^[a-z]+$/.test(pg.dict || "")) fail(`${where}: "dict" is the prefix of the page's keys in src/i18n/*.json (lowercase letters)`);
    else if (!(`${pg.dict}.meta.title` in D.fr)) fail(`${where}: src/i18n/fr.json has no "${pg.dict}.meta.title"`);
    if (pg.kind === "service") {
      if (!/^[a-z][a-z0-9-]*$/.test(pg.xid || "")) fail(`${where}: a service page needs "xid", the anchor of its extra offer`);
      // the drawing of the first screen: only for a service page without a film (since 20 Dec the film, right under the first screen, is the page's picture)
      if (!pg.reel && (!Array.isArray(pg.stage) || pg.stage.length !== 2 || pg.stage.some((m) => !MOCK_NAMES.includes(m)))) fail(`${where}: "stage" must name two of ${MOCK_NAMES.join(", ")} (a service page without a "reel" shows this drawing in its first screen)`);
      if (pg.reel && pg.stage !== undefined) fail(`${where}: a page with a "reel" has no "stage" drawing (the film is its picture): remove "stage"`);
      if (pg.xLink !== "contact" && !PAGES.some((p) => p && p.id === pg.xLink)) fail(`${where}: "xLink" must be "contact" or the id of another page`);
      // "tnLink": the Tunisian rules end with a link to another page (the Odoo page links to the e-invoicing page), saying <dict>.tn.link
      if (pg.tnLink !== undefined && (!pg.tunisia || pg.tnLink === pg.id || !PAGES.some((p) => p && p.id === pg.tnLink) || !(`${pg.dict}.tn.link` in D.fr))) fail(`${where}: "tnLink" needs "tunisia": true, the id of another page and the key "${pg.dict}.tn.link"`);
    }
    // "links": a card of "What we set up" leads to another service page ({ "c1": "odoo" }); "related": two to four service pages under the questions. The words of the links are the names of the services (svc.<…>.t).
    const isOther = (id) => id !== pg.id && PAGES.some((p) => p && p.id === id && p.kind === "service");
    if (pg.links !== undefined && (pg.kind !== "service" || !pg.links || typeof pg.links !== "object" || Object.entries(pg.links).some(([c, id]) => !SERVICE.scope.some((n) => c === `c${n}`) || !isOther(id)))) fail(`${where}: "links" goes on a service page and maps a card (c1 to c${SERVICE.scope.length}) to the id of another service page`);
    // "tryLink": a band under the first screen leads to the trial page (the e-invoicing page), saying <dict>.try.t, .p and .cta
    if (pg.tryLink !== undefined && (pg.kind !== "service" || !PAGES.some((p) => p && p.id === pg.tryLink && p.kind === "tool") || ["t", "p", "cta"].some((x) => !(`${pg.dict}.try.${x}` in D.fr)))) fail(`${where}: "tryLink" goes on a service page, names a page of kind "tool" and needs the keys "${pg.dict}.try.t", ".p" and ".cta"`);
    if (pg.kind === "service" && (!Array.isArray(pg.related) || pg.related.length < 2 || pg.related.length > 4 || new Set(pg.related).size !== pg.related.length || !pg.related.every(isOther))) fail(`${where}: a service page needs "related", a list of two to four other service pages (the row "see.title" under the questions)`);
    if (pg.kind === "tool" && JSON.stringify(pg.stage) !== JSON.stringify(["mockPdf", "mockTeif"])) fail(`${where}: the trial page shows its own drawing, "stage": ["mockPdf", "mockTeif"] (a PDF becomes a TEIF file)`);
    if (pg.tunisia !== undefined) {
      if (pg.tunisia !== true || pg.kind !== "service") fail(`${where}: "tunisia" can only be true, and only on a service page (it adds the section #tunisie)`);
      else for (const x of ["title", "lead", "note", ...TUNISIA.rows.flatMap((n) => [`r${n}.t`, `r${n}.p`])]) if (!(`${pg.dict}.tn.${x}` in D.fr)) fail(`${where}: src/i18n/fr.json has no "${pg.dict}.tn.${x}" (the section #tunisie needs it)`);
    }
  });
  // the price list: whole amounts (or null for "on quote"), and every text it needs
  const pp = PAGES.find((p) => p && p.kind === "prices");
  if (pp) for (const g of priceList(cfg)) for (const [id, n] of Object.entries(g.packs || {})) {
    if (n !== null && !(Number.isInteger(n) && n > 0)) fail(`src/site.json "priceList": ${g.id}.${id} must be a whole number of DT, or null for "on quote"`);
    if (!(`${pp.dict}.${g.id}.${id}.t` in D.fr) || packPoints(D.fr, pp, g.id, id).length < 2) fail(`src/i18n/fr.json: the pack ${g.id}.${id} needs "${pp.dict}.${g.id}.${id}.t" and at least two points (.c1, .c2)`);
  }
  // every group of packs is in exactly one category, and a category says where its price comes from
  if (pp) {
    const used = priceCats(cfg).flatMap((c) => c.groups || []), all = priceList(cfg).map((g) => g.id);
    if (!priceCats(cfg).length || JSON.stringify([...used].sort()) !== JSON.stringify([...all].sort())) fail(`src/site.json "priceList": each group (${all.join(", ")}) must be in exactly one of "categories" (found ${used.join(", ") || "none"})`);
    for (const c of priceCats(cfg)) if (!/^[a-z]+$/.test(c.anchor || "") || (!c.start && !(c.groups || []).length) || (c.start && !["odoo", "mobile"].includes(c.start))) fail(`src/site.json "priceList.categories": ${c.id} needs an "anchor", and "start" (odoo or mobile) or "groups"`);
  }
  const LG = cfg.legal;
  if (LG !== undefined && (typeof LG !== "object" || Object.values(LG).some((v) => typeof v !== "string"))) fail(`src/site.json: "legal" must be an object of texts ("registration", "taxId", "address"); an empty text is left out of the page`);
}
checkPagesConfig();

// ---------- the Tunisian rules of a service page ----------
// A page with "tunisia": true in src/site.json (the Odoo page) carries a section #tunisie between "What we set up" and "How a project goes": the rules a manager asks about first
// (VAT, stamp duty, withholding tax, retention money, e-invoicing) as a list of rows, with a note that the rules change. The words live in the dictionaries under "<page dict>.tn.".
// It reuses the "facts" list of the legal page and the muted small text of ".phero__free": no new style. No amount, no claim of certification or of a partnership.
function tunisiaSection(pg, tr, linkHref) {
  const t = (x) => esc(tr(`${pg.dict}.tn.${x}`));
  const rows = TUNISIA.rows.map((n) => `<div><dt>${t(`r${n}.t`)}</dt><dd>${t(`r${n}.p`)}</dd></div>`).join("\n        ");
  return `<section class="section" id="tunisie" aria-labelledby="tn-title">
  <div class="wrap">
    <div class="sec-head" data-reveal>
      <h2 class="h2" id="tn-title">${t("title")}</h2>
      <p class="lead">${t("lead")}</p>
    </div>
    <div class="facts" data-reveal>
      <dl>
        ${rows}
      </dl>
    </div>
    <p class="phero__free" data-reveal>${t("note")}</p>${pg.tnLink ? `
    <a class="textlink" href="${linkHref}">${t("link")}<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>` : ""}
  </div>
</section>

`;
}

// ---------- the animated overview ("reel") of a page ----------
// A page with "reel": "<id>" in src/site.json (the Odoo and Websites pages) carries a section #ecosysteme between "What you gain" and "What we set up": a dark cinematic panel in which
// the applications of a tool light up one after another around a central disc. The data lives in "reels" of src/site.json (the modules, where each one sits, which four
// are highlighted); the words live in the dictionaries under "<page dict>.reel." (the panel, the module names, the four captions) and "reel." (the three buttons).
// Everything a visitor can read is in the page as plain HTML: the four captions as a list under the panel, the module names in the end card. assets/js/reel.js only
// MOVES that text (it copies it into the captions of the animation); it writes no words of its own, so the three languages come along. The drawings are the <symbol>s
// of src/partials/reel-icons.html; a page receives only the ones its reel uses. The same markup serves every film: add an entry to "reels", its drawings to the partial and its words to the dictionaries. The centre disc is chosen by "hub" (the drawing reel-hub-<hub>), and the colours of the disc by [data-hub="<hub>"] in assets/css/reel.css.
const REELS = cfg.reels && typeof cfg.reels === "object" && !Array.isArray(cfg.reels) ? cfg.reels : {};
const REEL_TONES = ["emerald", "cyan", "gold"];
const REEL_SYMBOLS = (() => {
  const f = path.join(ROOT, "src/partials/reel-icons.html");
  if (!fs.existsSync(f)) return {};
  return Object.fromEntries([...fs.readFileSync(f, "utf8").matchAll(/<symbol id="([^"]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1], m[0]]));
})();
function checkReelsConfig() {
  for (const pg of PAGES) if (pg && pg.reel !== undefined) {
    const where = `src/site.json pages[${PAGES.indexOf(pg)}] ("${pg.id}")`;
    if (pg.kind !== "service") fail(`${where}: only a service page can carry a "reel"`);
    if (!REELS[pg.reel]) fail(`${where}: "reel" names "${pg.reel}", which is not in "reels"`);
  }
  for (const [id, R] of Object.entries(REELS)) {
    const where = `src/site.json reels.${id}`;
    if (!/^[a-z][a-z0-9-]*$/.test(id)) fail(`${where}: the id must be lowercase letters, digits and hyphens`);
    if (!REEL_SYMBOLS[`reel-hub-${R && R.hub}`]) fail(`${where}: "hub" must name a drawing "reel-hub-<hub>" of src/partials/reel-icons.html`);
    const mods = Array.isArray(R && R.modules) ? R.modules : [];
    if (mods.length < 4 || mods.length > 12) fail(`${where}: "modules" needs 4 to 12 entries (found ${mods.length})`);
    const seen = new Set();
    mods.forEach((m, i) => {
      const w = `${where}.modules[${i}]`;
      if (!m || !/^[a-z][a-z0-9]*$/.test(m.id || "")) return fail(`${w}: "id" must be lowercase letters and digits`);
      if (seen.has(m.id)) fail(`${w}: duplicate id "${m.id}"`);
      seen.add(m.id);
      if (!REEL_SYMBOLS[`reel-g-${m.glyph}`]) fail(`${w}: "glyph" must name a drawing "reel-g-<glyph>" of src/partials/reel-icons.html`);
      if (!REEL_TONES.includes(m.tone)) fail(`${w}: "tone" must be one of ${REEL_TONES.join(", ")}`);
      const rng = { a: [-360, 360], r: [0.5, 1.5], z: [-400, 400], s: [0.5, 1.5] };
      for (const [k, [lo, hi]] of Object.entries(rng)) if (typeof m[k] !== "number" || !(m[k] >= lo && m[k] <= hi)) fail(`${w}: "${k}" must be a number from ${lo} to ${hi}`);
    });
    const hl = Array.isArray(R && R.highlights) ? R.highlights : [];
    if (hl.length < 2 || hl.length > 6 || new Set(hl).size !== hl.length || hl.some((h) => !seen.has(h))) fail(`${where}: "highlights" needs 2 to 6 different module ids (found ${JSON.stringify(R && R.highlights)})`);
  }
}
checkReelsConfig();
const REEL_ANCHOR = "ecosysteme";   // the id of the section; tools/check.mjs expects it between #gains and #contenu

function reelSection(pg, R, L, tr, base) {
  const t = (k) => esc(tr(k)), rk = (k) => `${pg.dict}.reel.${k}`;
  const mods = R.modules, byId = Object.fromEntries(mods.map((m) => [m.id, m]));
  const used = [`reel-hub-${R.hub}`, ...new Set(mods.map((m) => `reel-g-${m.glyph}`))];
  const sprite = `<svg class="reel__sprite" width="0" height="0" aria-hidden="true" focusable="false">${used.map((id) => REEL_SYMBOLS[id]).join("")}</svg>`;
  const nodes = mods.map((m) => `<li class="reel__node reel__tone-${m.tone}" data-m="${m.id}" data-a="${m.a}" data-r="${m.r}" data-z="${m.z}" data-s="${m.s}"><i class="reel__halo"></i><span class="reel__disc"><svg viewBox="0 0 64 64" focusable="false"><use href="#reel-g-${m.glyph}"/></svg></span><span class="reel__label">${t(rk(`m.${m.id}`))}</span></li>`).join("\n          ");
  const legend = mods.map((m) => `<li data-hl="${m.id}"><span>${t(rk(`m.${m.id}`))}</span></li>`).join("\n          ");
  const facts = R.highlights.map((id) => `<li data-for="${id}" data-tip="${t(rk(`h.${id}.tip`))}"><b>${t(rk(`m.${id}`))}</b><span>${t(rk(`h.${id}.t`))}</span></li>`).join("\n      ");
  const arrow = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg>`;
  return `<section class="section section--reel" id="${REEL_ANCHOR}" aria-labelledby="reel-title">
  <div class="wrap">
    <div class="sec-head sr-only">
      <h2 class="h2" id="reel-title">${t(rk("title"))}</h2>
      <p class="lead">${t(rk("lead"))}</p>
    </div>
    <div class="reel" data-reel="${pg.reel}" data-hub="${R.hub}" role="group" aria-label="${t(rk("label"))}">
      ${sprite}
      <div class="reel__scene" aria-hidden="true">
        <div class="reel__bg"><div class="reel__glow"></div><div class="reel__floor"></div><canvas class="reel__dust"></canvas></div>
        <svg class="reel__links" focusable="false"></svg>
        <div class="reel__hub"><div class="reel__hub-glow"></div><div class="reel__hub-body"><svg class="reel__hub-mark" focusable="false"><use href="#reel-hub-${R.hub}" width="100%" height="100%"/></svg><i class="reel__hub-sweep"></i></div></div>
        <ul class="reel__nodes">
          ${nodes}
        </ul>
        <div class="reel__tip"><i></i><span></span></div>
        <div class="reel__shade"></div>
      </div>
      <div class="reel__cap" aria-hidden="true"><p class="reel__cap-k"></p><p class="reel__cap-line"></p></div>
      <div class="reel__end">
        <p class="reel__kicker">${t(rk("kicker"))}</p>
        <p class="reel__big"><span>${t(rk("end.a"))}</span> <em>${t(rk("end.b"))}</em></p>
        <p class="reel__endp">${t(rk("endp"))}</p>
        <div class="reel__cta"><a class="btn btn-primary btn-lg" href="#contact"><span>${t(`${pg.dict}.cta`)}</span>${arrow}</a></div>
        <ul class="reel__legend" aria-label="${t(rk("legend"))}">
          ${legend}
        </ul>
      </div>
      <div class="reel__ui">
        <button class="reel__btn" type="button" data-reel-play data-play="${t("reel.play")}" data-pause="${t("reel.pause")}" aria-label="${t("reel.pause")}">
          <svg class="reel__i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>
          <svg class="reel__i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
        </button>
        <button class="reel__btn" type="button" data-reel-replay aria-label="${t("reel.replay")}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"/></svg>
        </button>
        <div class="reel__bar" aria-hidden="true"><i></i></div>
      </div>
    </div>
    <ul class="reel__facts" aria-label="${t(rk("facts"))}">
      ${facts}
    </ul>
    <p class="reel__note">${t(rk("note"))}</p>
  </div>
</section>

`;
}

// The picture/animation widget used by the product page. The animation is muted, loops and plays inline, and it is
// started by assets/js/media.js (only when it is on screen and the visitor has not asked for less motion), so that it is not downloaded before it is needed.
// Without JavaScript, or with reduced motion, the poster stays: the same picture, standing still. The button pauses and resumes it (WCAG 2.2.2).
function pmedia(P, L, tr, base) {
  const v = (rel) => `${base}${rel}?v=${assetVersion(rel, L.code)}`;
  const d = productDims.get(`${P.id}/poster`) || { w: 480, h: 480 };
  const type = (f) => (f.endsWith(".webm") ? "video/webm" : "video/mp4");
  return `<figure class="pmedia" data-pmedia>
          <video class="pmedia__video" width="${d.w}" height="${d.h}" poster="${v(productImg(P, P.media.poster))}" muted loop playsinline preload="none" aria-label="${esc(tr(`${P.dict}.media.alt`))}">
${P.media.video.map((f) => `            <source src="${v(`${MEDIA_DIR}/${f}`)}" type="${type(f)}">`).join("\n")}
          </video>
          <button class="pmedia__btn" type="button" data-pause="${esc(tr("prod.media.pause"))}" data-play="${esc(tr("prod.media.play"))}" aria-label="${esc(tr("prod.media.pause"))}">
            <svg class="i-pause" width="16" height="16" aria-hidden="true"><use href="#i-pause"/></svg><svg class="i-play" width="16" height="16" aria-hidden="true"><use href="#i-play"/></svg>
          </button>
        </figure>`;
}

function renderProduct(P, L) {
  const tr = makeTr(L);
  const pp = (o) => productPath(cfg, P, o.code);
  const base = "../".repeat(pp(L).split("/").filter(Boolean).length);
  const html = translate(PRODUCT_TEMPLATE, L, tr);
  const ogFile = `og-${P.id}-${L.code}.jpg`;
  if (!fs.existsSync(path.join(OUT, "assets/img", ogFile))) fail(`${L.code}: missing assets/img/${ogFile} (run: node tools/make-og.cjs)`);
  const ogImage = `${cfg.url}/assets/img/${ogFile}`;
  const others = cfg.langs.filter((o) => o.code !== L.code);
  const xdef = cfg.langs.find((o) => o.code === cfg.xDefault);
  const home = "../" + (INDEX_LINKS ? "index.html" : "");
  const screens = (P.screens || []).map((s) => {
    const d = productDims.get(`${P.id}/${s.id}`);
    const src = `${base}${productImg(P, s.file)}?v=${assetVersion(productImg(P, s.file), L.code)}`;
    return `<li><figure class="shot shot--${s.id}"><img src="${src}" width="${d.w}" height="${d.h}" alt="${esc(tr(`${P.dict}.shot.${s.id}.alt`))}" loading="lazy" decoding="async"><figcaption>${esc(tr(`${P.dict}.shot.${s.id}.cap`))}</figcaption></figure></li>`;
  }).join("\n          ");
  // the nine routines and their default durations (the names are the product's own, in English: they are what its interface shows)
  const unit = esc(tr(`${P.dict}.unit`));
  const presets = (P.presets || []).map((r) => `<tr><th scope="row" translate="no"${L.code !== "en" ? ' lang="en"' : ""}>${esc(r.name)}</th><td>${r.work} ${unit}</td><td>${r.rest} ${unit}</td></tr>`).join("\n          ");
  const trayDim = productDims.get(`${P.id}/tray`);
  const tray = P.tray && trayDim ? `<img class="fcard__img" src="${base}${productImg(P, P.tray.file)}?v=${assetVersion(productImg(P, P.tray.file), L.code)}" width="${trayDim.w}" height="${trayDim.h}" alt="${esc(tr(`${P.dict}.shot.tray.alt`))}" loading="lazy" decoding="async">` : "";
  const vals = {
    lang: L.code, dir: L.dir, base,
    themeDefault: THEME_DEFAULT,
    themeColorInit: THEME_COLOR[THEME_DEFAULT === "light" ? "light" : "dark"], themeColorDark: THEME_COLOR.dark, themeColorLight: THEME_COLOR.light,
    title: esc(tr(`${P.dict}.meta.title`)), description: esc(tr(`${P.dict}.meta.desc`)),
    canonical: productUrl(cfg, P, L.code), ogImage, ogAlt: esc(tr(`${P.dict}.meta.og.alt`)), ogLocale: L.ogLocale,
    ogAlternates: others.map((o) => `<meta property="og:locale:alternate" content="${o.ogLocale}">`).join("\n"),
    hreflang: [...cfg.langs.map((o) => `<link rel="alternate" hreflang="${o.code}" href="${productUrl(cfg, P, o.code)}">`),
      `<link rel="alternate" hreflang="x-default" href="${productUrl(cfg, P, xdef.code)}">`].join("\n"),
    preload: (cfg.preload[L.code] || []).map((f) => `<link rel="preload" href="${base}assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join("\n"),
    entryAttrs: "",
    home, brandHref: home,
    ...navVals(L, pp(L), "product", "products"),
    ...whatsapp(tr, `${P.dict}.wa.text`),
    langLinks: cfg.langs.map((o) => `<a href="${o.code === L.code ? "#top" : relPath(pp(L), pp(o))}" hreflang="${o.code}" lang="${o.code}" data-lang="${o.code}" title="${o.name}"${o.code === L.code ? ' aria-current="page"' : ""}>${o.label}</a>`).join(""),
    footFacebook: PROFILES.facebook ? `<li><a href="${esc(PROFILES.facebook)}" rel="noopener" aria-label="Facebook">${socialIcon("facebook")}</a></li>` : "",
    footGithub: PROFILES.github ? `<li><a href="${esc(PROFILES.github)}" rel="me noopener" aria-label="GitHub">${socialIcon("github")}</a></li>` : "",
    footLinkedin: PROFILES.linkedin ? `<li><a href="${esc(PROFILES.linkedin)}" rel="me noopener" aria-label="LinkedIn">${socialIcon("linkedin")}</a></li>` : "",
    headExtra: "",
    productName: esc(P.name), nameLang: L.code === "ar" ? ' lang="en"' : "", version: esc(P.version), os: esc(P.os), downloadUrl: esc(P.download.url),
    pmedia: pmedia(P, L, tr, base), screens, tray, presets,
    jsonld: JSON.stringify(productJsonLd(cfg, D, L.code, P, { ogImage, lastmod: LASTMOD, tr, dims: productDims })).replace(/</g, "\\u003c")
  };
  const file = path.join(OUT, pp(L).slice(1), "index.html");
  return finish(html, L, vals, file);
}

// ---------- the other pages ----------
// One page per entry of "pages" in src/site.json and per language. The page's own text lives in the dictionaries under its "dict" prefix (odoo., web., products., cpage., legal.).
// A page without a share image of its own (og-<id>-<lang>.jpg) uses the one of the home page in the same language, and the alt text of that image (meta.og.alt);
// a page with its own image has the alt text of it in the dictionary: <dict>.meta.og.alt.
const waDisplay = (n) => { const d = String(n || ""); return /^216\d{8}$/.test(d) ? `+216 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : d ? `+${d}` : ""; };

// The trial e-invoice (kind "tool"): the files its script asks for only when a visitor picks a PDF. pdf.js (Mozilla, Apache-2.0) is copied into the site: no other host is
// ever asked. "data-codecs" is a folder: pdf.js adds the name of the picture decoder it needs (scanned invoices). The example is made by tools/make-sample.cjs.
const TOOL_DIR = "assets/vendor/pdfjs/";
function toolFiles(L, base) {
  const at = (f) => `${base}${f}?v=${assetVersion(f, L.code)}`;
  return { vendorPdfjs: at(TOOL_DIR + "pdf.js"), vendorWorker: at(TOOL_DIR + "pdf.worker.js"), vendorCodecs: base + TOOL_DIR, sampleInvoice: at("assets/efacture/exemple.pdf") };
}

function renderPage(pg, L) {
  const tr = makeTr(L), dk = (x) => `${pg.dict}.${x}`;
  const here = subPath(cfg, pg, L.code);
  const base = "../".repeat(here.split("/").filter(Boolean).length);
  const home = "../" + (INDEX_LINKS ? "index.html" : "");
  const tpl = PAGE_TEMPLATES[pg.kind].replace(/%%dict%%/g, pg.dict).replace(/%%crumb%%/g, crumbKey(pg)).replace(/%%xid%%/g, pg.xid || "plus");
  const html = translate(tpl, L, tr);
  const own = `og-${pg.id}-${L.code}.jpg`, hasOwn = fs.existsSync(path.join(OUT, "assets/img", own)), ogFile = hasOwn ? own : `og-${L.code}.jpg`;
  if (!fs.existsSync(path.join(OUT, "assets/img", ogFile))) fail(`${L.code}: missing assets/img/${ogFile} (run: node tools/make-og.cjs)`);
  const ogImage = `${cfg.url}/assets/img/${ogFile}`;
  const others = cfg.langs.filter((o) => o.code !== L.code);
  const xdef = cfg.langs.find((o) => o.code === cfg.xDefault);
  const nav = navVals(L, here, pg.id);
  const reel = pg.reel ? REELS[pg.reel] : null;   // the animated overview of this page, if it has one
  const row = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  const arrow = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg>`;

  // service pages: the two drawings, and where the button of the extra offer leads
  const M = mocks(tr);
  const [stageA, stageB] = (pg.stage || ["mockShop", "mockOdoo"]).map((n) => M[n]);
  const pheroMedia = !["service", "tool"].includes(pg.kind) || reel ? "" : `    <div class="phero__media${pg.kind === "tool" ? " ess-art" : ""}">
      <figure class="stage" aria-labelledby="stage-cap">
        <div class="stage__art" aria-hidden="true">
          ${stageA}
          <span class="stage__link"><svg viewBox="0 0 24 24"><use href="#i-arrow"/></svg></span>
          ${stageB}
        </div>
        <figcaption id="stage-cap"><span>${esc(tr(`${pg.dict}.stage.cap`))}</span></figcaption>
      </figure>
    </div>
`;
  const tryBand = !pg.tryLink ? "" : `<div class="wrap">
  <div class="efa-band" data-reveal>
    <p class="svc__k">${esc(tr(dk("try.t")))}</p>
    <p class="efa-band__p">${esc(tr(dk("try.p")))}</p>
    <a class="btn btn-ghost" href="${relPath(here, subPath(cfg, pageOf(pg.tryLink), L.code))}"><span>${esc(tr(dk("try.cta")))}</span>${arrow}</a>
  </div>
</div>

`;
  const xTo = pg.xLink && pg.xLink !== "contact" && pageOf(pg.xLink) ? relPath(here, subPath(cfg, pageOf(pg.xLink), L.code)) : "#contact";

  // the links to the other service pages: under a card ("links") and in a row between the questions and the last call ("related")
  const pageLink = (id) => `<a class="textlink" href="${relPath(here, subPath(cfg, pageOf(id), L.code))}">${esc(tr(serviceNameKey(pageOf(id))))}${arrow}</a>`;
  const cardLinks = Object.fromEntries(SERVICE.scope.map((n) => [`cardLink${n}`, pg.links && pageOf(pg.links[`c${n}`]) ? pageLink(pg.links[`c${n}`]) : ""]));
  const relatedRow = pg.kind !== "service" ? "" : `<nav class="seealso" aria-labelledby="see-title">
  <div class="wrap seealso__in">
    <p class="seealso__t" id="see-title">${esc(tr("see.title"))}</p>
    <ul>${(pg.related || []).filter(pageOf).map((id) => `<li>${pageLink(id)}</li>`).join("")}</ul>
  </div>
</nav>
`;

  // the price list: one block per category of src/site.json "priceList.categories"; the amounts come from src/site.json (the plans' from "plan.<id>.price", which the checker compares with it)
  const card = (cls, id, name, price, points) => `<article class="tier ${cls}" id="${id}">
          <h4 class="tier__name">${name}</h4>
          <p class="tier__price">${price}</p>
          <ul class="checks">
            ${points.map((k) => `<li>${esc(tr(k))}</li>`).join("\n            ")}
          </ul>
        </article>`;
  const packCard = (g, id, n) => card("tier--pack", `${g.id}-${id}`, esc(tr(dk(`${g.id}.${id}.t`))), n === null ? `<b>${esc(tr(dk("quote")))}</b>` : `<b>${priceText(n, L.code)}</b> <span>${esc(tr(g.per === "month" ? "plans.per" : dk("per")))}</span>`, packPoints(D[L.code], pg, g.id, id));
  const planCard = (id) => card(`tier--${id}`, `plan-${id}`, `<span class="tier__medal" aria-hidden="true"></span><span>${esc(tr(`plan.${id}.t`))}</span>`, `<b>${esc(tr(`plan.${id}.price`))}</b> <span>${esc(tr("plans.per"))}</span>`, planPoints(D[L.code], id));
  // a group of cards: its name, "per project" or "per month" in words, one line, the cards; the first group of a category needs no id when the category already carries its anchor
  const tierGroup = (id, title, lead, per, cards) => `<div class="tiers"${id ? ` id="${id}"` : ""}>
      <div class="tiers__head" data-reveal>
        <h3 class="tiers__title">${esc(tr(title))}</h3>
        <span class="tiers__per">${esc(tr(dk(`tag.${per}`)))}</span>
        <p>${esc(tr(lead))}</p>
      </div>
      <div class="tier-grid${cards.length === 2 ? " tier-grid--2" : ""}" data-reveal>
        ${cards.join("\n        ")}
      </div>
    </div>`;
  // a starting price: one wide card with the same sentence as the home page, its amount in large, what it covers and the way to its page
  const startCard = (c, K) => {
    const amount = priceText(cfg.prices.from[c.start], L.code), text = esc(tr(K.from)), name = `${pg.dict}.start.${c.start}.t`;
    const said = text.match(new RegExp(amount.replace(/\u00a0/g, "[ \u00a0]")));   // English writes a plain space before DT
    if (!said) fail(`src/i18n/${L.code}.json: "${K.from}" should hold "${amount}" as the price list writes it`);
    const [href, label] = c.start === "odoo" ? [nav.prxHref, "svc.prixodoo.t"] : [nav.mobHref, `${K.svc}.cta`];
    return `<article class="tier tier--from" id="start-${c.start}" data-reveal>
      <div class="tier__side">
        ${name in D.fr ? `<h3 class="tier__name">${esc(tr(name))}</h3>\n        ` : ""}<p class="tier__price">${said ? text.replace(said[0], `<b>${amount}</b>`) : text}</p>
        <a class="textlink" href="${href}"><span>${esc(tr(label))}</span>${arrow}</a>
      </div>
      <ul class="checks">
        ${[1, 2, 3].map((n) => `<li>${esc(tr(`${K.svc}.c${n}`))}</li>`).join("\n        ")}
      </ul>
    </article>`;
  };
  const CATS = pg.kind === "prices" ? priceCats(cfg) : [];
  const priceJump = !CATS.length ? "" : `<nav class="pjump" aria-label="${esc(tr(dk("cat.label")))}">
  <ul class="wrap">
    ${CATS.map((c) => { const f = catFrom(cfg, c); return `<li><a href="#${c.anchor}"><b>${esc(tr(catKeys(pg, c).n))}</b> <span>${esc(tr(dk("from")))} ${priceText(f.n, L.code)}${f.month ? ` ${esc(tr(dk("month")))}` : ""}</span></a></li>`; }).join("\n    ")}
  </ul>
</nav>`;
  const priceCatBlocks = CATS.map((c) => { const K = catKeys(pg, c); return `<section class="pcat" id="${c.anchor}" aria-labelledby="cat-${c.id}">
  <div class="wrap"><div class="pcat__in">
    <div class="sec-head" data-reveal>
      <h2 class="h2" id="cat-${c.id}">${esc(tr(K.t))}</h2>
      <p class="lead">${esc(tr(K.p))}</p>
    </div>
    ${[...(c.start ? [startCard(c, K)] : []), ...(c.plans ? [tierGroup("accompagnement", "plans.title", "plans.lead", "month", Object.keys(cfg.prices.plans).map(planCard))] : []),
      ...catGroups(cfg, c).map((g) => tierGroup(g.anchor === c.anchor ? "" : g.anchor, dk(`${g.id}.t`), dk(`${g.id}.p`), g.per, Object.entries(g.packs).map(([id, n]) => packCard(g, id, n))))].join("\n    ")}
  </div></div>
</section>`; }).join("\n\n");

  // the products page: one card per product
  const productCards = pg.kind !== "products" ? "" : PRODUCTS.map((P) => {
    const d = productDims.get(`${P.id}/poster`) || { w: 480, h: 480 };
    const src = `${base}${productImg(P, P.media.poster)}?v=${assetVersion(productImg(P, P.media.poster), L.code)}`;
    return `<article class="pcard" data-reveal>
        <img class="pcard__img" src="${src}" width="${d.w}" height="${d.h}" alt="" loading="lazy" decoding="async">
        <div class="pcard__body">
          <p class="pcard__k">${esc(tr(`${P.dict}.card.kind`))}</p>
          <h2 translate="no"${L.code === "ar" ? ' lang="en"' : ""}>${esc(P.name)}</h2>
          <p class="pcard__p">${esc(tr(`${P.dict}.card.p`))}</p>
          <ul class="phero__note"><li dir="ltr">v${esc(P.version)}</li><li dir="ltr">${esc(P.os)}</li></ul>
          <a class="btn btn-primary" href="${relPath(here, productPath(cfg, P, L.code))}"><span>${esc(tr("prod.card.cta"))}<span class="sr-only"> ${esc(P.name)}</span></span>${arrow}</a>
        </div>
      </article>`;
  }).join("\n      ");

  // the contact page: the WhatsApp line of the list of ways to reach us (left out when no number is set)
  const factWa = pg.kind === "contact" && cfg.whatsapp ? row(tr(dk("k2")), `<a href="${waHref(tr(dk("wa.text")))}" rel="noopener" dir="ltr"${eventAttrs(ANALYTICS, "whatsapp-click", "contact-page")}>${waDisplay(cfg.whatsapp)}</a>`) : "";

  // the legal page: who publishes the site; the lines the company has not filled in ("legal" in src/site.json) are left out
  let legalRows = "";
  if (pg.kind === "legal") {
    const LG = cfg.legal || {};
    const rows = [[tr("legal.k.name"), esc(cfg.name)], [tr("legal.k.owner"), esc(tr("trust.name"))], [tr("legal.k.country"), esc(tr("legal.v.country"))], [tr("legal.k.mail"), `<a href="mailto:${esc(cfg.email)}" dir="ltr">${esc(cfg.email)}</a>`]];
    for (const [key, field] of [["legal.k.reg", "registration"], ["legal.k.tax", "taxId"], ["legal.k.addr", "address"]]) { const label = tr(key); if (LG[field] && LG[field].trim()) rows.push([label, esc(LG[field].trim())]); }
    legalRows = rows.map(([l, v]) => row(l, v)).join("\n        ");
  }

  const vals = {
    lang: L.code, dir: L.dir, base,
    themeDefault: THEME_DEFAULT,
    themeColorInit: THEME_COLOR[THEME_DEFAULT === "light" ? "light" : "dark"], themeColorDark: THEME_COLOR.dark, themeColorLight: THEME_COLOR.light,
    title: esc(tr(dk("meta.title"))), description: esc(tr(dk("meta.desc"))),
    canonical: subUrl(cfg, pg, L.code), ogImage, ogAlt: esc(tr(hasOwn ? `${pg.dict}.meta.og.alt` : "meta.og.alt")), ogLocale: L.ogLocale,
    ogAlternates: others.map((o) => `<meta property="og:locale:alternate" content="${o.ogLocale}">`).join("\n"),
    hreflang: [...cfg.langs.map((o) => `<link rel="alternate" hreflang="${o.code}" href="${subUrl(cfg, pg, o.code)}">`),
      `<link rel="alternate" hreflang="x-default" href="${subUrl(cfg, pg, xdef.code)}">`].join("\n"),
    preload: (cfg.preload[L.code] || []).map((f) => `<link rel="preload" href="${base}assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join("\n"),
    entryAttrs: "",
    home, brandHref: home,
    ...nav, contactHref: HAS_CONTACT_BLOCK.includes(pg.kind) ? "#contact" : nav.contactPageHref,
    langLinks: cfg.langs.map((o) => `<a href="${o.code === L.code ? "#top" : relPath(here, subPath(cfg, pg, o.code))}" hreflang="${o.code}" lang="${o.code}" data-lang="${o.code}" title="${o.name}"${o.code === L.code ? ' aria-current="page"' : ""}>${o.label}</a>`).join(""),
    ...whatsapp(tr, dk("wa.text")),
    mailSubject: encodeURIComponent(tr("contact.mailsubject")),
    mailBody: encodeURIComponent(tr("contact.mailbody")),
    footFacebook: PROFILES.facebook ? `<li><a href="${esc(PROFILES.facebook)}" rel="noopener" aria-label="Facebook">${socialIcon("facebook")}</a></li>` : "",
    footGithub: PROFILES.github ? `<li><a href="${esc(PROFILES.github)}" rel="me noopener" aria-label="GitHub">${socialIcon("github")}</a></li>` : "",
    footLinkedin: PROFILES.linkedin ? `<li><a href="${esc(PROFILES.linkedin)}" rel="me noopener" aria-label="LinkedIn">${socialIcon("linkedin")}</a></li>` : "",
    stageA, stageB, pheroMedia, pheroSolo: pg.kind === "service" && reel ? " phero__grid--solo" : "", xHref: xTo, ...cardLinks, relatedRow, tryBand, ...(pg.kind === "tool" ? toolFiles(L, base) : {}), productCards, priceJump, priceCats: priceCatBlocks, factWa, legalRows,
    headExtra: reel || pg.kind === "tool" ? `\n<link rel="stylesheet" href="${base}assets/css/${reel ? "reel" : "essai"}.css">` : "",
    reelSection: reel ? reelSection(pg, reel, L, tr, base) : "",
    tunisiaSection: pg.tunisia ? tunisiaSection(pg, tr, pg.tnLink ? relPath(here, subPath(cfg, pageOf(pg.tnLink), L.code)) : "") : "",
    reelScript: reel ? `<script src="${base}assets/js/reel.js"></script>\n` : "",
    jsonld: JSON.stringify(pageJsonLd(cfg, D, L.code, pg, { ogImage, lastmod: LASTMOD, tr })).replace(/</g, "\\u003c")
  };
  const file = path.join(OUT, here.slice(1), "index.html");
  return finish(html, L, vals, file);
}

function runtimeDict(L) {
  const { prefixes, exact } = cfg.runtimeKeys, T = D[L.code], out = {};
  for (const k of Object.keys(T)) if (exact.includes(k) || prefixes.some((p) => k.startsWith(p))) out[k] = T[k];
  const file = path.join(OUT, `assets/js/dict-${L.code}.js`);
  fs.writeFileSync(file, `/* generated by tools/build.mjs — do not edit */\nwindow.GD = window.GD || {};\nGD.dict = ${JSON.stringify(out)};\n`);
  return path.relative(ROOT, file);
}

const written = [];
for (const L of cfg.langs) {
  const dict = runtimeDict(L);   // the dictionary is written first: the page carries its version
  written.push(render(L));
  for (const pg of PAGES) written.push(renderPage(pg, L));
  for (const P of PRODUCTS) written.push(renderProduct(P, L));
  written.push(dict);
}
const put = (name, body) => { fs.writeFileSync(path.join(OUT, name), body); written.push(path.relative(ROOT, path.join(OUT, name))); };
put("sitemap.xml", sitemap(cfg, LASTMOD));
put("robots.txt", robots(cfg));
put("llms.txt", llms(cfg, D));
put("llms-full.txt", llmsFull(cfg, D));

// 404.html is written by hand (it needs absolute paths), but its theme settings come from src/site.json like every other page,
// and its stylesheet and script addresses carry the same asset versions as the other pages.
{
  const f = path.join(OUT, "404.html");
  if (fs.existsSync(f)) {
    const before = fs.readFileSync(f, "utf8");
    const after = versionCodeRefs(before, "404.html")
      .replace(/(<html\b[^>]*?\sdata-theme-default=")[^"]*(")/, `$1${THEME_DEFAULT}$2`)
      .replace(/<meta name="theme-color"[^>]*>/, `<meta name="theme-color" content="${THEME_COLOR[THEME_DEFAULT === "light" ? "light" : "dark"]}" data-dark="${THEME_COLOR.dark}" data-light="${THEME_COLOR.light}">`);
    if (after !== before) fs.writeFileSync(f, after);
  }
}

// CNAME is for custom domains only. A *.github.io address must not ship one; a custom domain must.
// So moving to your own domain later is a one-line change of "url" in src/site.json.
const HOST = new URL(cfg.url).hostname;
if (HOST.endsWith(".github.io")) fs.rmSync(path.join(OUT, "CNAME"), { force: true });
else put("CNAME", HOST);

// keys that no template uses and that the runtime does not load are dead weight
// (the one-line description of each service is no longer on the home cards since 19 Dec, but the JSON-LD Service and llms.txt still read it)
for (const S of SERVICES) used.add(S.key + ".p");
const { prefixes, exact } = cfg.runtimeKeys;
const dead = baseKeys.filter((k) => !used.has(k) && !exact.includes(k) && !prefixes.some((p) => k.startsWith(p)) && !k.startsWith("ld.") && !k.startsWith("meta.") && !/\.meta\.og\.alt$/.test(k));   // <dict>.meta.og.alt is read once npm run og has made the page's own share image
if (dead.length) console.warn("warning: unused keys:", dead.join(", "));

console.log(written.map((f) => "  " + f).join("\n"));
if (problems.length) { console.error("\nBUILD FAILED:\n - " + [...new Set(problems)].join("\n - ")); process.exit(1); }
console.log(`\nOK — ${cfg.langs.length} pages${PAGES.length ? ` + ${PAGES.length * cfg.langs.length} other pages` : ""}${PRODUCTS.length ? ` + ${PRODUCTS.length * cfg.langs.length} product pages` : ""}, lastmod ${LASTMOD}${opt("--out") ? ", output: " + OUT : ""}`);
