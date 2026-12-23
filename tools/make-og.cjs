// Regenerates the social share images (site/assets/img/og-*.jpg, 1200 x 630) from tools/og.html, in the look of the site (light theme, flat).
//
//   og-<lang>.jpg               the home page                  (fr, ar, en)
//   og-<page>-<lang>.jpg        a service page ("kind": "service" in src/site.json: odoo, web), the trial e-invoice ("kind": "tool") and the products page ("kind": "products")
//   og-<product>-<lang>.jpg     each product page              (planifixator)
//
// The contact and legal pages have no image of their own: tools/build.mjs gives them the one of the home page in the same language.
// The words and the drawing of an image are READ FROM THE BUILT PAGE of the same language (site/index.html, site/odoo/index.html, ...), so an image never says
// anything that its page does not say. Run the build first; after this script, run the build again so that each page points at its own image.
// The paragraph under the heading is shown in whole sentences only (tools/og.html): if the first sentence cannot be shown whole, the paragraph is left out, and this script says so.
// The text of the first screen is read by tools/hero-text.cjs, the same code that tools/check.mjs uses; each JPEG carries a fingerprint of that text ("wording <fingerprint>"),
// so that the checker notices when the page was edited after its image was made.
// The address printed on the images is the host of "url" in src/site.json, and each JPEG is tagged with it (see tagJpeg), so that tools/check.mjs can tell when
// the images were made for another address. Run this again whenever "url" or the wording of a page changes.
// Needs: npm i playwright && npx playwright install chromium     Run: node tools/build.mjs && node tools/make-og.cjs && node tools/build.mjs   (npm run og does the middle one)
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const { readHero, fingerprint } = require("./hero-text.cjs");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "site");
const OUT = path.join(SITE, "assets", "img");
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "site.json"), "utf8"));
const host = new URL(cfg.url).hostname;
const TAG = `GrowDev share image for ${host}`;   // tools/check.mjs looks for exactly this text
const SHARE = { service: "stage", tool: "stage", products: "poster" };   // which kinds of page get an image of their own, and what the right-hand side shows

// Adds JPEG comment (COM) segments right after the JFIF header. They do not change a single pixel; viewers and chat apps ignore them.
function tagJpeg(file, ...texts) {
  const b = fs.readFileSync(file);
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error(`${file} is not a JPEG`);
  let at = 2;
  if (b[2] === 0xff && b[3] === 0xe0) at = 4 + b.readUInt16BE(4);   // keep the APP0 (JFIF) segment first, as the format asks
  const segs = texts.map((text) => {
    const body = Buffer.from(text, "latin1");
    const seg = Buffer.concat([Buffer.from([0xff, 0xfe, 0, 0]), body]);
    seg.writeUInt16BE(body.length + 2, 2);
    return seg;
  });
  fs.writeFileSync(file, Buffer.concat([b.subarray(0, at), ...segs, b.subarray(at)]));
}

// Runs inside a built page: the drawing of its first screen (the words are read by tools/hero-text.cjs) and the sprite of icons the drawing uses.
function readArt() {
  const hero = document.querySelector("section.hero, section.phero"), stage = hero && hero.querySelector("figure.stage"), sprite = document.querySelector("svg:has(symbol)");
  return { stage: stage ? stage.outerHTML : "", sprite: sprite ? sprite.outerHTML : "" };
}

(async () => {
  const browser = await chromium.launch();
  const reader = await browser.newPage();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const made = [], left = [];

  const pageFile = (L, folder) => path.join(SITE, L.path.replace(/^\//, ""), folder || "", "index.html");
  async function read(L, folder) {
    const file = pageFile(L, folder), rel = path.relative(ROOT, file);
    if (!fs.existsSync(file)) throw new Error(`${rel} is missing: run node tools/build.mjs first`);
    const hero = readHero(fs.readFileSync(file, "utf8"));
    if (!hero || !hero.eyebrow || !hero.lines[0] || !hero.lead) throw new Error(`${rel}: could not read the eyebrow, the heading and the lead of its first screen`);
    await reader.goto("file://" + file);
    return { ...hero, ...(await reader.evaluate(readArt)), wording: fingerprint(hero) };   // stage: the words of the drawing for the fingerprint, then its HTML for the picture
  }
  async function shoot(data, name) {
    await page.goto("file://" + path.join(__dirname, "og.html"));
    await page.evaluate(() => document.fonts.ready);   // the fonts first: the text is measured to make it fit
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const fit = await page.evaluate((d) => window.renderOg(d), { host, ...data });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.waitForTimeout(200);
    const file = path.join(OUT, name);
    await page.screenshot({ path: file, type: "jpeg", quality: 92 }); // JPEG: far lighter than PNG, so WhatsApp and LinkedIn previews load reliably
    tagJpeg(file, TAG, `wording ${data.wording}`);
    made.push(name);
    console.log(`${name} (${Math.round(fs.statSync(file).size / 1024)} KB) heading ${fit.h1} px, paragraph ${fit.leadLeftOut ? "LEFT OUT (its first sentence is too long to be shown whole)" : fit.lead || "none"}`);
    if (fit.leadLeftOut) left.push(name);
  }

  for (const L of cfg.langs) {
    // the home page
    await shoot({ lang: L.code, path: "", kind: "stage", ...(await read(L, "")) }, `og-${L.code}.jpg`);
    // the service pages and the products page
    for (const pg of cfg.pages || []) {
      const kind = SHARE[pg.kind];
      if (!kind) continue;
      const d = await read(L, pg.folder);
      const extra = kind === "poster" ? { poster: "file://" + path.join(OUT, cfg.products[0].id, cfg.products[0].media.poster) } : {};
      if (kind === "stage" && !d.stage) {   // a page with a film has no drawing in its first screen (since 20 Dec): its image borrows the home page's drawing
        const home = await read(L, ""); d.stage = home.stage; d.sprite = home.sprite;
      }
      await shoot({ lang: L.code, path: L.path + pg.folder, kind, ...d, ...extra }, `og-${pg.id}-${L.code}.jpg`);
    }
    // each product: its own page, like the others (the heading, the paragraph and the facts under the buttons), and its poster
    for (const P of cfg.products || []) {
      const d = await read(L, P.slug);
      await shoot({ lang: L.code, path: L.path + P.slug, kind: "poster", ...d, poster: "file://" + path.join(OUT, P.id, P.media.poster) }, `og-${P.id}-${L.code}.jpg`);
    }
  }
  await browser.close();
  console.log(`\n${made.length} images. Run node tools/build.mjs again so that each page points at its own image.`);
  if (left.length) console.log(`Note: the paragraph is left out of ${left.join(", ")}. Shorten the first sentence of that paragraph on the page if you want it on the image.`);
})().catch((e) => { console.error("make-og: " + e.message); process.exit(1); });
