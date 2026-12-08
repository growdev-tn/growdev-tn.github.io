// The first screen of a BUILT page, read as plain text. Two tools use it, so that they cannot disagree:
//   tools/make-og.cjs  prints it on the share image of the page, and writes a short fingerprint of it into the image (a JPEG comment: "wording <fingerprint>");
//   tools/check.mjs    reads the fingerprint back and compares it with the page as it is now. A page whose first screen was edited after its image was made is reported,
//                      so that an image never says anything but what its page says (run npm run og, then the build).
// The first screen is the <section class="hero"> of the home page and the <section class="phero"> of the other pages. Only plain regular expressions: no dependency.
const crypto = require("crypto");

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
  return NAMED[e.toLowerCase()] !== undefined ? NAMED[e.toLowerCase()] : m;
});
const plain = (html, glue = "") => decode(html.replace(/<[^>]*>/g, glue)).replace(/\s+/g, " ").trim();   // glue "": <em>a</em>, b  ->  "a, b" (like textContent)

// -> { eyebrow, lines: [..], lead, note, stage } or null when the page has no first screen
function readHero(html) {
  const sec = /<section\b[^>]*\sclass="(?:hero|phero)\b[^"]*"[^>]*>([\s\S]*?)<\/section>/.exec(html);
  if (!sec) return null;
  const h = sec[1];
  const byClass = (cls) => { const m = new RegExp(`<(\\w+)\\b[^>]*\\sclass="[^"]*\\b(?:${cls})\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/\\1>`).exec(h); return m ? m[2] : ""; };
  const h1 = (/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(h) || [])[1] || "";
  const lines = [...h1.matchAll(/<span\b[^>]*\sclass="ln"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => plain(m[1]));
  // the small facts under the buttons of a product page; the version number is left out (it would be out of date at the next release)
  const note = [...(/<ul\b[^>]*\sclass="phero__note"[^>]*>([\s\S]*?)<\/ul>/.exec(h) || [, ""])[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)]
    .map((m) => plain(m[1])).filter((t) => t && !/^v?\d+(\.\d+)*$/.test(t)).join(" · ");
  return {
    eyebrow: plain(byClass("eyebrow")),
    lines: lines.length ? lines : [plain(h1)],
    lead: plain(byClass("hero__lead|phero__lead")),
    note,
    stage: plain(((/<figure\b[^>]*\sclass="[^"]*\bstage\b[^"]*"[^>]*>([\s\S]*?)<\/figure>/.exec(h) || [])[1]) || "", " ")   // the words inside the drawing ("Shop", "Confirmed", "Example"...)
  };
}

// A short fingerprint of everything the image says
const fingerprint = (hero) => crypto.createHash("sha1").update(JSON.stringify([hero.eyebrow, hero.lines, hero.lead, hero.note, hero.stage])).digest("hex").slice(0, 10);

module.exports = { readHero, fingerprint };
