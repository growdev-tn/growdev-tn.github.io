// Visit statistics with a self-hosted Umami (https://umami.is). OFF by default: nothing below has any effect until src/site.json has
//   "analytics": { "umami": { "src": "https://stats.growdev.tn/script.js", "websiteId": "<the id Umami shows for this site>" } }
// The rules that keep the site's privacy promise are enforced here and re-checked by tools/check.mjs:
//   - the script must come from a SUBDOMAIN of the site's own domain (self-hosted: no Umami Cloud, no other provider), over https, with no query;
//   - the only attributes written are the ones below: no cookie, no performance or error tracking, "Do Not Track" respected, search and hash left out;
//   - the CSP gets that one host, in script-src and connect-src, and nothing else;
//   - the texts of the legal notice and the footer switch to their "<key>.on" variant (src/i18n/*.json), so the pages never claim "no statistics" while the script runs.
// Used by tools/build.mjs and tools/check.mjs, so both read the setting the same way.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ON_SUFFIX = ".on";   // dictionary keys written as "<key>.on" replace "<key>" when the statistics are on, and are dropped otherwise
export const EVENT_NAMES = ["whatsapp-click", "email-click"];   // the only events the pages report (a click on a WhatsApp or e-mail button or link)

const siteHost = (cfg) => new URL(cfg.url).hostname;

// What is wrong with the setting (empty list = fine, or not used). One problem per entry, in words the site owner can act on.
export function analyticsProblems(cfg) {
  const out = [];
  const a = cfg.analytics;
  if (a === undefined) return out;
  if (!a || typeof a !== "object" || Array.isArray(a)) return ['src/site.json "analytics" must be an object'];
  for (const k of Object.keys(a)) if (k !== "umami") out.push(`src/site.json "analytics.${k}" is not supported (only "umami")`);
  const u = a.umami;
  if (u === undefined) return out;
  if (!u || typeof u !== "object" || Array.isArray(u)) return [...out, 'src/site.json "analytics.umami" must be an object'];
  for (const k of Object.keys(u)) if (!["src", "websiteId"].includes(k)) out.push(`src/site.json "analytics.umami.${k}" is not supported (only "src" and "websiteId")`);
  const src = typeof u.src === "string" ? u.src.trim() : "", id = typeof u.websiteId === "string" ? u.websiteId.trim() : "";
  if (u.src !== undefined && typeof u.src !== "string") out.push('"analytics.umami.src" must be text');
  if (u.websiteId !== undefined && typeof u.websiteId !== "string") out.push('"analytics.umami.websiteId" must be text');
  if (!src && !id) return out;   // both empty: statistics are off
  if (!src || !id) return [...out, 'fill in both "analytics.umami.src" and "analytics.umami.websiteId", or leave both empty'];
  let url;
  try { url = new URL(src); } catch (e) { return [...out, `"analytics.umami.src" is not a web address: ${src}`]; }
  if (url.protocol !== "https:") out.push('"analytics.umami.src" must start with https://');
  if (url.username || url.password || url.search || url.hash || url.port) out.push('"analytics.umami.src" must be a plain address: no login, port, query or #');
  if (!/^\/[\w.-]*\.js$/.test(url.pathname)) out.push('"analytics.umami.src" must end with the script name, for example https://stats.growdev.tn/script.js');
  const h = siteHost(cfg);
  if (!url.hostname.endsWith("." + h)) out.push(`"analytics.umami.src" must be on a subdomain of ${h} (for example stats.${h}): the statistics are self-hosted, never sent to another provider`);
  if (!UUID.test(id)) out.push('"analytics.umami.websiteId" must be the website ID Umami shows (a UUID: 8-4-4-4-12 hexadecimal characters; copy it from Umami, never invent one)');
  return out;
}

// The setting when it is on and valid, otherwise null (callers report analyticsProblems separately).
export function analyticsOf(cfg) {
  if (analyticsProblems(cfg).length) return null;
  const u = cfg.analytics && cfg.analytics.umami;
  if (!u || !String(u.src || "").trim()) return null;
  const url = new URL(u.src.trim());
  return { src: url.href, host: url.hostname, origin: url.origin, websiteId: u.websiteId.trim(), domains: siteHost(cfg) };
}

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
// The attributes of the script, in a fixed order (the checker compares against this same list).
export function analyticsAttrs(a) {
  return { defer: "", src: a.src, "data-website-id": a.websiteId, "data-domains": a.domains, "data-do-not-track": "true", "data-exclude-search": "true", "data-exclude-hash": "true" };
}
export function analyticsTag(a) {
  if (!a) return "";
  return "\n" + `<script ${Object.entries(analyticsAttrs(a)).map(([k, v]) => (v === "" ? k : `${k}="${attr(v)}"`)).join(" ")}></script>`;
}

// What the head partial needs: the two CSP additions and the script. Off: three empty strings, so the pages stay byte-for-byte what they were.
export function analyticsHead(a) {
  return { cspScript: a ? " " + a.origin : "", cspConnect: a ? " " + a.origin : "", analytics: analyticsTag(a) };
}

// A click event written as attributes (no script of ours): " data-umami-event=… data-umami-event-place=…", or "" when the statistics are off.
export function eventAttrs(a, name, place) {
  if (!a) return "";
  if (!EVENT_NAMES.includes(name)) throw new Error(`unknown analytics event "${name}"`);
  return ` data-umami-event="${name}" data-umami-event-place="${place}"`;
}

// Dictionary keys "<key>.on" exist in all three languages. Problems = a lonely ".on" key (no base key, or missing in a language).
export function analyticsTextProblems(D) {
  const out = [], langs = Object.keys(D);
  const baseKeys = new Set();
  for (const l of langs) for (const k of Object.keys(D[l])) if (k.endsWith(ON_SUFFIX)) baseKeys.add(k.slice(0, -ON_SUFFIX.length));
  for (const b of baseKeys) for (const l of langs) {
    if (!(b in D[l])) out.push(`${l}: "${b}${ON_SUFFIX}" has no "${b}" to replace`);
    if (!((b + ON_SUFFIX) in D[l])) out.push(`${l}: "${b}${ON_SUFFIX}" is missing (it exists in another language)`);
  }
  return out;
}

// Applies the statistics wording in place: "<key>.on" replaces "<key>" when the statistics are on ({host} becomes the statistics host); the ".on" keys are removed either way.
export function applyAnalyticsTexts(a, D) {
  for (const l of Object.keys(D)) {
    for (const k of Object.keys(D[l])) {
      if (!k.endsWith(ON_SUFFIX)) continue;
      if (a) D[l][k.slice(0, -ON_SUFFIX.length)] = D[l][k].replaceAll("{host}", a.host);
      delete D[l][k];
    }
  }
  return D;
}
