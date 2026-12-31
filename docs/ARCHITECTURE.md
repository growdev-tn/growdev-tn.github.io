# GrowDev site: architecture constitution

Version: 1.3 | Date: 2026-12-15 | Author: Aziz Chaibi (with Claude). Replaces version 0.4 of 18 Nov 2026, which described the single-page site that the redesign of December 2026 replaced. Version 1.1 adds the animated overview of the Odoo page (§6.10); version 1.2 gives the Websites page the same film, with GrowDev's own mark in the centre; version 1.3 adds the optional self-hosted visit statistics (§1, §3, `docs/ANALYTICS.md`) and the audit of 15 Dec (`docs/SEO-AUDIT.md`).

Written with the *dev-architect* method: constitution first, then architecture, security, performance, the share images, the design system and the checker. The discovery questions are answered by the brief:

| Question | Answer |
|---|---|
| Project type | Marketing site, static, three languages, 42 pages |
| Users | Owners and managers of businesses that sell or distribute goods, 5 to 50 people: Tunisia first, then Africa, then the world. Often on a phone. Reading Arabic, French or English |
| Scale | Low traffic with spikes (a shared link on WhatsApp or LinkedIn) |
| Team and budget | One developer; no hosting budget |
| Deployment | GitHub Pages from GitHub Actions at `https://growdev.tn/` (domain, DNS zone and mailbox at OVHcloud; organization `growdev-tn`, repository `growdev-tn.github.io`) |
| Compliance | The site collects no personal data (§3); the one optional exception is the self-hosted visit counter, described in §3 and `docs/ANALYTICS.md` |

---

## 1. Constitution

### Mission

A fast, accessible site that tells an owner who does not work in IT, in one screen and in their own language, what GrowDev does (websites and online shops, Odoo for sales, stock and invoices), shows how an order moves through those systems, and lets them start a conversation on WhatsApp or by e-mail. It is also easy for search engines and AI assistants to read. Success: a visitor writes to GrowDev, and nothing on the site needs maintenance beyond editing text.

### Core principles

1. **Readable without JavaScript.** Every page is prerendered HTML. Scripts add behaviour, never content. The animated order story is a layer over four plain pictures that are already in the page, and the Odoo overview film is a layer over a finished card and a list of words that are already in the page.
2. **No runtime dependencies, no third-party requests.** No framework, CDN, third-party analytics or web-font service. (Privacy, speed, security, nothing to patch.) **One optional exception, since 15 Dec 2026:** a visit counter that GrowDev hosts itself, on a subdomain of the site's own domain (`stats.growdev.tn`). It is not a third party: the visitor's browser talks to GrowDev's own server. It is off until `src/site.json` names its address, and the build refuses any address that is not a subdomain of the site's domain.
3. **One source of truth.** `src/` generates everything. Generated files are output; nobody edits them by hand.
4. **Three languages are equal.** Same keys, same structure; the build fails if a key, a placeholder or an HTML tag differs between languages. Arabic is right-to-left by design, not a mirror afterthought.
5. **Say less.** One offer and one action per screen; short sections; plain words. The checker fails IT jargon where a visitor reads first.
6. **Motion has a job and can be switched off.** Animation explains (the order story, the overview films of the Odoo and Websites pages) or answers a click (the theme wave), and every moving part respects `prefers-reduced-motion`.
7. **Honesty.** No invented clients, reviews, counts, response times or prices. A client logo is shown only after the client agreed (`docs/LOGOS.md`). "Free" means the first conversation, nothing else.
8. **Simple enough for a junior.** Change copy in a JSON file, run two commands, push.

### Hard constraints

| Area | Rule |
|---|---|
| Languages | French (`/`), Arabic (`/ar/`, `dir="rtl"`), English (`/en/`) |
| Hosting | GitHub Pages: static files only, no custom response headers, no server logic |
| Address | `https://growdev.tn/`, set once as `url` in `src/site.json`, next to `email` and `legacyHosts` (the earlier hosts, forbidden anywhere in the built site). For a custom domain the build writes `site/CNAME` itself; GitHub ignores it for Actions deployments (the domain is set in Settings → Pages) and the checker keeps it equal to the host |
| Price | Starting prices only since 18 Dec 2026 (reverses 25 Nov): "à partir de", HT, in DT, from `src/site.json` `prices`; the final price comes with the quote. The checker fails any other amount |
| Data | No cookies, no form. The e-invoice trial (§6.11) has fields, read in the browser only: no `<form>`, no `name`, nothing sent, nothing stored. Two `localStorage` keys only, each written when the visitor clicks the matching control: `gd-lang` (language link) and `gd-theme` (light/dark button). The checker fails the build if any other key, a cookie or a network call appears in the scripts, and compares the keys with what the legal page says. With the optional visit statistics off, no personal data is stored or sent. With them on, Umami receives the page, referrer, browser, system, screen class, country and language of each visit (no cookie, nothing stored in the browser, Do Not Track respected, no search string or `#hash`) and the legal page says so |
| Contact | WhatsApp and e-mail links only (subject and body prefilled at build time). No form endpoint |
| Browsers | Current evergreen browsers (2022 onward). The FAQ's one-at-a-time behaviour (`<details name>`) needs Chrome 120, Safari 17.2 or Firefox 130; older browsers simply allow several answers open |
| Must not | Load anything from another host (the one exception: the site's own statistics subdomain, when switched on); add a cookie banner; claim unverifiable facts |

### Definition of done (every change)

- [ ] `node tools/build.mjs` and `node tools/check.mjs` both pass
- [ ] Looked at in the three languages, in both themes, at 390 px and 1440 px (and 320 px if the header or a card changed; and a 1280 × 800 window if the order story changed)
- [ ] Keyboard pass on anything interactive that changed
- [ ] Copy updated in all three JSON files (the build enforces it)
- [ ] Animations checked with reduced motion on
- [ ] If a first screen changed: the share images made again (§5; the checker warns)
- [ ] Opened on a real phone if the layout changed

---

## 2. Architecture

### 2.1 Stack decisions

| Layer | Options considered | Chosen | Why |
|---|---|---|---|
| Rendering | Client-side i18n · Astro or Eleventy · a small custom build | **Custom Node build (`tools/build.mjs`, zero dependencies)** | Templates and three dictionaries produce 21 real HTML pages. No `node_modules`, CI runs in seconds. Astro or Eleventy become worth it only when a blog arrives |
| Runtime JS | React · Alpine · vanilla | **Vanilla, 8 small scripts, 5 to 13.5 KB gzipped per page** | Interactions are few and local; no framework to load |
| CSS | Tailwind · CSS-in-JS · one hand-written stylesheet | **One stylesheet (11.3 KB gzipped), custom properties, logical properties; a second one (4.7 KB) on the pages that have an overview film (Odoo, Websites), for that film** | Logical properties give RTL almost for free; no build step; tokens keep two themes in step. The film's stylesheet is scoped to `.reel` so it cannot touch the rest |
| Hosting | GitHub Pages · Cloudflare Pages · Netlify · OVH hosting | **GitHub Pages** | Free, automatic HTTPS, deploy from Actions |
| Fonts | Google Fonts · self-hosted woff2 | **Self-hosted: Manrope (variable, Latin) and IBM Plex Sans Arabic 400/600/700** | Privacy and one less connection. The Arabic files load only on the Arabic pages: the French and English pages draw their one Arabic word (the language link) with the system font, and `unicode-range` keeps the files out of any text without Arabic letters |
| Images | PNG · WebP · SVG | **WebP and SVG for the page, JPEG for share images** | Smallest sizes; share images 70 to 102 KB each for reliable chat previews |
| Small pictures (web shop, Odoo, stock, tracking, phone) | Image files · screenshots · HTML and CSS | **HTML and CSS drawn by the build (`mockShop`, `mockOdoo`, `mockStock`, `mockTrack`, `mockPhone`)** | They follow the language and the theme, weigh nothing, stay sharp at any size, and cannot show real data (grey bars stand for names and amounts) |
| CI/CD | Manual upload · Actions | **GitHub Actions: build, check, deploy; a second workflow tests the live site** | A broken page never goes live, and a lapsed certificate or a changed record is noticed within a week |
| Analytics | Google Analytics · a cloud privacy analytics (Umami Cloud, Plausible) · self-hosted Umami · none | **Self-hosted Umami, cookieless, on `stats.<domain>`, off until its server exists** (owner's decision of 14 Dec 2026; before that: none); Search Console and Bing for search data | Cloud services are third parties (a request to someone else's server, a privacy text to maintain); Google Analytics also sets cookies. A self-hosted counter on the site's own domain keeps "no cookie, no third-party request" true and answers the questions a small business needs (which page, which language, which button). Enquiries are still also counted from messages ("how did you hear about us?"). Sentry was rejected: the site has no backend and no network JavaScript (`docs/SEO-AUDIT.md` §5) |

**Decision record: React and Tailwind.** For a public site that must rank in search and be quoted by AI assistants, client-rendered React would hide content behind JavaScript, add a runtime and a build chain, and gain nothing. What was kept from the *web-artifacts-builder* skill is its design discipline: no centred-everything layouts, no purple gradients, no uniform rounded cards, no default fonts.

**Decision record: one animation, built from the pictures already in the page.** The order story (§6.8) does not draw new scenes. The script copies the four plain pictures into a pinned stage and moves a camera over them. So there is one source for each picture, the three languages and both themes come along for free, and a visitor who gets no script (or no motion) sees exactly the content the animation was made from.

**Decision record: the overview film (11 Dec 2026).** The owner asked for motion on the Odoo page after the first redesign felt "basic". Two concepts were built as standalone demos (a cinematic reel and a slider, outside the repository) and compared on the same nine modules; the owner chose the reel. It was ported with one change of principle: the demo wrote its words with script, the site's rule is that scripts never write text, so the build now writes every word as plain HTML and `reel.js` only moves it. Dropped on the way: the range scrubber (the site has no form field, §3) and the film-grain picture (one more request for a barely visible gain). The same component serves the Websites page (next record): a second entry in `"reels"`, not a second script.

**Decision record: the e-invoice trial (23 Dec 2026).** The owner asked that visitors can "upload a PDF invoice and transform it to e-facture" on the site while TTN's answer is awaited. The site is static and an invoice is confidential, so nothing is uploaded: the PDF is read in the browser. Reading a PDF needs a real parser, hence the site's first library, **pdf.js** (Mozilla, Apache-2.0), self-hosted, unchanged, loaded by `import()` only when a visitor has chosen a file; the CSP did not change (its WebAssembly decoders are off, the plain JavaScript ones are used). Refused: a server or a third-party conversion service (the invoice would leave the device), text recognition of scans (several megabytes more, and errors on amounts), a signature or a sending to El Fatoora (they need the company's own certificate and its TTN account).

**Decision record: the same film on the Websites page (12 Dec 2026).** The owner asked for "the same with web and mobile development" and answered three questions: the film belongs on the Websites page; it shows web topics only (mobile development is not one of the site's two services, direction of 1 and 2 Dec); its centre disc shows GrowDev's own mark, not words, while the Odoo page keeps its "odoo" disc as it is. Result: a second entry in `"reels"` (`web`: website, online shop, languages, WhatsApp, payment, search, link with Odoo, speed, phone-ready; four of them lit), eight new drawings and the GrowDev mark in `reel-icons.html`, and a `data-hub` attribute on the panel so that each film colours its own disc. No new script. The only change to the Odoo film is the button rule at 400 px or less (§6.10).

### 2.2 System overview

```
 src/*.template.html  (home, service, products, contact, legal, product)
 src/partials/*.html  (head, header, icons, footer, final, quick)  ─┐
 src/i18n/{fr,ar,en}.json  (515 keys each, identical; 521 in the source files, see below)               ├─► tools/build.mjs ─┬─► site/index.html · ar/ · en/        home
 src/site.json  (address, e-mail, pages, products, clients, …)      │   (strict: fails   ├─► site/{odoo,websites,products,contact,legal}/ × 3 languages
 tools/seo.mjs  (JSON-LD, sitemap, robots, llms)                    ┘    on any gap)      ├─► site/planifixator/ × 3 languages (a product page)
                                                                                           ├─► site/assets/js/dict-{fr,ar,en}.js   the runtime strings
                                                                                           └─► sitemap.xml · robots.txt · llms.txt · llms-full.txt · CNAME

 tools/hero-text.cjs ─► the first screen of each BUILT page, read as text ─┬─► tools/make-og.cjs ─► site/assets/img/og-*.jpg   (developer machine only)
                                                                           └─► tools/check.mjs   compares each image's stamp with its page

 tools/check.mjs ──► reads site/ and fails the build on SEO, links, accessibility basics, CSP, the design rules, the order story, size budgets

 git push ─► GitHub Actions: build → check → upload-pages-artifact → deploy-pages ─► Live check: tools/verify-launch.sh against the live site
                                                  │
 Visitor ─► growdev.tn (OVH DNS: A, AAAA, www CNAME) ─► GitHub Pages (HTTPS)
```

### 2.3 Content model (instead of a database)

| Piece | Where | Rules |
|---|---|---|
| Templates | `src/index.template.html` (home), `service`, `products`, `contact`, `legal`, `product`, `tool` | `data-i18n="key"` shells, `data-i18n-attr="attr:key"`, `{{placeholder}}` filled by `tools/build.mjs`, `<!--include:name-->` for partials. One template per page *kind* |
| Partials | `src/partials/{head,header,icons,footer,final,quick}.html` | Shared by every page: the head, the header, the icon sprite, the footer, the last call, the phone bar. Written once. `src/partials/reel-icons.html` is the exception: the nine module glyphs and the hub mark of the overview film; the build copies into a page only the symbols its film uses |
| Dictionaries | `src/i18n/{fr,ar,en}.json`, flat keys | Same keys in all three (521 in the source files, 515 in the built dictionaries: six `<key>.on` texts per language are the wording for "visit statistics on" and replace their base key when the setting is filled; they are removed from the built dictionaries either way); same `{vars}` and tags. Families: `meta`, `ld`, `nav`, `quick`, `hero`, `mock`, `svc`, `story`, `how`, `trust`, `p1`–`p4`, `faq`, `contact`, `foot`, `theme`, `reel`, `odoo`, `web`, `products`, `cpage`, `legal`, `plx`, `prod`, `bc` |
| Site facts | `src/site.json` | `url`, `email`, `legacyHosts`, `allowAiTraining`, `defaultTheme`, `themeColor`, `name`, `founder`, `xDefault`, `sameAs`, `repo`, `profiles` (github, linkedin), `whatsapp`, `clients`, `pages`, `reels`, `legal`, `products`, `langs`, `preload`, `runtimeKeys`. Empty means "leave it out"; the build validates their shape and the checker verifies the pages |
| Pages | `src/site.json` → `pages`: `{ id, folder, kind, dict, xid, xLink, stage, reel, tunisia, tryLink }` | `kind` picks the template (`service`, `products`, `contact`, `legal`, `tool`); `tryLink` (e-invoicing page) names the trial page its band leads to; `dict` is the key family; for a service page `xid` names its extra block (`diagnostic`, `liaison-odoo`), `xLink` the page its button leads to, `stage` the small pictures in its first screen, `reel` the overview film shown between `#gains` and `#contenu` (an id from `reels`), and `tunisia` (`true` only) the block `#tunisie` shown after `#contenu` (Odoo: the Tunisian tax rules, keys `<dict>.tn.*`, five rows in `TUNISIA` of `tools/seo.mjs`). A new page of an existing kind is one entry plus its keys |
| Overview films | `src/site.json` → `reels` | `{ hub, modules: [{ id, glyph, tone, a, r, z, s }], highlights }`: each module's glyph, colour tone and place in space (angle, radius, depth, size), and which four or so light up, in order. `hub` names the centre disc (`odoo`: the word, redrawn; `growdev`: GrowDev's own mark in teal); it is also written on the panel as `data-hub`, which `reel.css` reads for the disc's colours. The words are the page's `<dict>.reel.*` keys. §6.10 |
| Products | `src/site.json` → `products` | Facts, media, screenshots and the download address of each product; one page per language from `product.template.html`. `docs/PLANIFIXATOR.md` |
| Clients | `src/site.json` → `clients`, logos in `site/assets/img/clients/` | `{ name, logo, confirmed, lang? }`; shown only when `confirmed` is true. `docs/LOGOS.md` |
| Runtime slice | `site/assets/js/dict-<lang>.js` (generated) | Only the keys that scripts create text from: `theme.` (the sentence the toggle announces). `runtimeKeys` in `src/site.json` |
| Structured data | `tools/seo.mjs` | One JSON-LD `@graph` per page, stable `@id`s, by page type: `Service` with `FAQPage` (Odoo, Websites), `ItemList` (Products), `ContactPage`, `SoftwareApplication` (product pages, never with `offers`), a `Person` for the founder. No `price*` key anywhere |

### 2.4 Pages and URLs

`/` French, `/ar/` Arabic, `/en/` English; each page kind lives in a folder of that language: `odoo/`, `websites/`, `products/`, `contact/`, `legal/`, `planifixator/` (so `/ar/odoo/`, `/en/products/`…). Trailing slashes; reciprocal `hreflang`; `x-default` is English. Language links are plain `<a>` elements, so they work without JavaScript. The remembered choice is honoured only on `/` (the entry page, `data-entry`), never on `/ar/` or `/en/`, so crawlers and shared links always get the page they asked for. `404.html` picks the visitor's language.

### 2.5 Runtime modules

| File | Gz size | Responsibility | Loaded on |
|---|---|---|---|
| `boot.js` | 0.8 KB | Blocking script in `<head>`: adds the `js` class, sets the theme and the browser-bar colour before first paint, remembered-language redirect on `/` | every page |
| `dict-<lang>.js` | tiny | Generated runtime strings (`theme.`) | every page |
| `i18n.js` | 0.4 KB | `t()` and the language facts | every page |
| `ui.js` | 1.4 KB | Header (a line under the bar once scrolled, the section being read), the mobile menu (button, Escape, closes on resize past the breakpoint), reveal on scroll, language memory, the year in the footer | every page |
| `theme.js` | 3.1 KB | Light/dark toggle, memory, the wave (View Transitions), fallbacks, the announcement. **Unchanged since 15 Nov (7,727 bytes) by the owner's explicit request** | every page |
| `story.js` | 2.9 KB | "Follow one order": builds the pinned stage and moves it with the scroll (§6.8) | home only |
| `media.js` | 1.0 KB | A muted looping video that plays only on screen and only when motion is allowed, with a Pause/Play button | product pages only |
| `reel.js` | 8.9 KB | The overview film (§6.10): reads the panel's plain HTML, moves nine modules in a small 3D space, lights four of them, plays or rests on the final frame | pages with a `reel` entry (Odoo, Websites), between `theme.js` and `main.js` |
| `main.js` | 0.3 KB | Starts the modules in order (`theme` first, so the toggle works even if something below fails) | every page |
| `404.js` | 0.8 KB | Chooses the 404 language | `404.html` only |

---

## 3. Security

There are no accounts, no database, no uploads, no forms and no secrets, so the posture is "small surface, strict defaults".

| Area | Decision |
|---|---|
| Authentication | None |
| Personal data | None collected. The contact links open the visitor's own WhatsApp or mail app with a prefilled message; nothing passes through the site. Only `gd-lang` and `gd-theme` (the two choices the visitor made) are stored locally |
| Transport | HTTPS by GitHub Pages, *Enforce HTTPS* on (verified 24 Nov) |
| CSP | Set by `<meta>`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'`. No inline scripts, no `eval`. **With the visit statistics on, exactly one origin is added to `script-src` and to `connect-src` (`https://stats.<domain>`) and nothing else changes.** The checker compares the whole policy, character by character, on every page, in both states |
| Output handling | One page reads visitor input: the e-invoice trial (§6.11). The words of the invoice, a file that may come from a stranger, go into the page with `textContent` or as the value of a field, and into the XML escaped, without control characters; nobody else ever sees them. No other script reads visitor input. Page HTML comes only from our own dictionaries at build time; the scripts write no text except the theme announcement (`textContent`) |
| Supply chain | One runtime library, pdf.js 6.5.438, on the trial page only: a copy of the files of the npm package `pdfjs-dist` (legacy build), whose hashes the checker compares; no package manager at build time, so **nobody is told of its security updates: look at its releases twice a year** (§6.11 says how to update). The build tool has no dependency. Playwright is used only on a developer machine for share images. Actions are pinned to major versions (`actions/checkout` v6 and the Pages actions) and updated by Dependabot |
| DNS and domain | `growdev.tn` is registered at OVHcloud. The zone holds the website records (four `A` and four `AAAA` on the bare domain, `www` as a `CNAME` to `growdev-tn.github.io.`), the mail records of the MX Plan mailbox (`MX`, SPF, DMARC) and the proofs of ownership (`TXT`). Rules: no wildcard record; delete the old OVH hosting records so that no foreign address sits next to GitHub's; verify the domain in GitHub (organization Settings → Pages) so that nobody else can claim it; a `CAA` record, if any, must allow `letsencrypt.org`; mail records are never edited for a website change. The `.tn` registry does not offer DNSSEC (OVH panel). The mail of `werchti.tn` (Zimbra) is a different system and is unrelated to this site. Details and findings: `docs/INFRA-AUDIT.md` |
| Spam | The address is public text; the mailbox's filtering is the defence. Obfuscating it would hurt accessibility |
| Monitoring | Actions logs, the *Live check* workflow (after every deploy and every Monday), Search Console's security report |

**Known limits of GitHub Pages.** Response headers cannot be set. A `<meta>` CSP cannot carry `frame-ancestors`, and there is no `X-Frame-Options`, so the page can be framed by another site. With no login and no actions this is low risk. If it ever matters, put Cloudflare (free) in front to add headers.

**Improvement for later.** The inline `style="--d:N"` attributes (animation delays; 12 on the French home page, up to 17 on the Planifixator page) are why `style-src` still allows `'unsafe-inline'`. Moving them to classes would let the CSP drop it. Scripts are already strict, which is the part that matters most.

**Privacy note.** With no cookies, no statistics and no forms, the site itself processes no personal data (the e-invoice trial reads the invoice on the visitor's own device; the legal page says so since 23 Dec 2026). With the optional statistics on, the self-hosted Umami processes the visit data listed under "Data" in §1 (no cookie); `docs/ANALYTICS.md` §6 says what changes on the legal page, and the text must be read by a competent person. If you add anything else (a form, another counter, a cookie), review Tunisian personal-data rules (organic law 2004-63) and the data-protection authority's requirements with a lawyer first. The legal page (`legal.*`) must keep saying what the scripts really store; the checker compares them.

---

## 4. Performance

| Metric | Target | Alert | Measured 2026-12-07 |
|---|---|---|---|
| LCP (phone 390 px, CPU 4× slower, slow 4G) | < 2.5 s | > 4 s | French home 0.71 to 0.78 s; Odoo page 0.67 to 0.70 s (0.68 to 0.77 s with the overview film); Websites page 0.63 to 0.70 s (0.66 to 0.70 s with its film; Arabic 0.91 to 0.93 s, 0.94 to 1.00 s with it); Planifixator 0.70 to 0.76 s; Arabic home 1.03 to 1.30 s (it loads the Arabic font files). The November design: 1.30 s |
| LCP (desktop, no throttling) | | | 0.07 to 0.10 s |
| CLS | < 0.1 | > 0.25 | 0 on every run, except an intermittent 0.03 on the Arabic Odoo page's first screen when the Arabic font arrives (3 runs in 20 without the film too); the Websites page gave 0 in 4 runs per language, with and without its film |
| INP | < 200 ms | > 500 ms | not measured (needs a real device or field data) |
| Transferred before scrolling (phone) | | | French home 60 KB; Odoo 56 KB (72 KB with the overview film; Arabic 203 KB); Websites 56 KB (72 KB with its film; Arabic 187 KB, 203 KB with it); Planifixator 187 KB (its poster); Arabic home 191 KB. The November design: about 250 KB |
| HTML, gzipped | ≤ 45 KB per page | checker fails | 4.5 to 9.7 KB |
| CSS, gzipped | ≤ 22 KB | checker fails | 11.3 KB on every page; 15.2 KB on the pages with a film (Odoo, Websites: `styles.css` with `reel.css`, which is 4.7 KB alone) |
| JavaScript, gzipped | ≤ 30 KB | checker fails | 5.0 KB (service, products, contact, legal pages), 7.0 KB (product pages), 8.8 to 8.9 KB (home, with the order story), 13.4 to 13.5 KB (Odoo and Websites, with the overview film: `reel.js` is 9.2 KB alone) |
| Share images | ≤ 200 KB each | checker warns | 70 to 102 KB each, 15 files |
| Client logos | ≤ 40 KB each | checker fails | 7.7 to 11.8 KB each; none is shown until its client agrees |
| Third-party requests | 0 (the optional statistics subdomain is the site's own server) | any | 0 |

**How the speed numbers were taken** (`speed.cjs`, kept in the session's scratch folder, not in the repo): headless Chromium against the built `site/` on a local server with gzip, median of three runs, LCP and CLS read from the browser's own entries. Two sets of runs on 7 Dec gave the ranges above; the spread between runs is 10 to 25 %. **A local server has no network distance: the numbers compare builds, they do not predict what a visitor in Sfax sees.** Re-measure with Lighthouse or PageSpeed Insights on the live address (`docs/HANDOVER.md`, open tasks).

- **Rendering:** content is in the HTML, so first paint does not wait for scripts. Only the critical font is preloaded (Manrope; the Arabic pages also preload two Plex Arabic weights). `font-display: swap`.
- **Animation:** transforms and opacity only (plus the SVG lines of the overview film, whose paths follow the moving modules) (the theme wave animates one `clip-path` on the browser's own snapshot, not the page). `story.js` does nothing until the order story is on screen (`IntersectionObserver`), works in `requestAnimationFrame` with a passive scroll listener, and does not start at all on a phone, on a window smaller than 1024 × 600 px, or with reduced motion. `reel.js` does nothing until 25 % of the film's panel is on screen, draws nothing while it is off screen, and with reduced motion shows a still final frame (Play runs it); on a phone it plays, in the portrait layout. Measured on 11 Dec in headless Chromium without a GPU, with the film playing: 44 frames a second at 1440 px (31 with the CPU 4× slower), 55 at 390 px with the CPU 4× slower; the script itself costs 36 ms of every second (78 to 102 ms at 4× slower). Frame rates there are a floor, not a real device. The same measurement on the Websites film (12 Dec): 56 frames a second at 1440 px (44 with the CPU 4× slower), 60 at 390 px with the CPU 4× slower; the script costs 47 ms of every second (71 to 85 ms at 4× slower).
- **Caching:** GitHub Pages sends a short cache lifetime (about 10 minutes) that cannot be changed, and file names carry no hash. Every local stylesheet, script and client logo is therefore requested as `file?v=<first eight hex digits of its SHA-256>`: `tools/build.mjs` writes the versions into every page and into `404.html`, and `tools/check.mjs` recomputes them and fails on a missing or stale one, so a file edited without a build cannot reach the live site. A changed file has a new URL, so a fresh page can no longer pair with an old cached file. What is left is the reverse (an old cached page whose old file left the cache gets the new file, because the server ignores the query), which heals itself within 10 minutes. **The hash is taken over the file's raw bytes**, so a Windows checkout with CRLF line endings hashes differently from the Linux CI (`docs/HANDOVER.md`, gotchas); the CI rebuilds before it checks, so both pass, and `verify-launch.sh` compares with line endings ignored.
- **Database, queues, workers:** not applicable.
- **Scalability ceiling:** GitHub Pages documents soft limits of 1 GB of site size (today 2.9 MB) and 100 GB of bandwidth per month. At about 60 KB per first visit of the home page that is over a million visits a month, far above the goal. Past that, put a CDN in front.

---

## 5. Share images (WhatsApp, LinkedIn, X)

Fifteen JPEGs of 1200 × 630 px in `site/assets/img/`:

| Image | Used by |
|---|---|
| `og-<lang>.jpg` | the home page, the Contact page and the Legal page |
| `og-odoo-<lang>.jpg`, `og-web-<lang>.jpg` | the Odoo and Websites pages (the picture of the page's first screen) |
| `og-products-<lang>.jpg` | the Products page (the poster of the first product) |
| `og-planifixator-<lang>.jpg` | the three Planifixator pages (the product's poster) |

**The pipeline.** `node tools/build.mjs` → `node tools/make-og.cjs` (`npm run og`; Playwright and Chromium, developer machine only) → `node tools/build.mjs` again, so each page picks `og-<id>-<lang>.jpg` when it exists and falls back to `og-<lang>.jpg`; the image's alt text (`<dict>.meta.og.alt`) follows the same rule. `tools/og.html` is the single template: it loads the site's own stylesheet in the light theme and lays out two columns (the words on the left, 504 px; the picture on the right, 544 px), with the brand row mirrored in Arabic.

**The words come from the built pages, not from the dictionaries.** `tools/hero-text.cjs` reads the first screen of a built page as plain text (eyebrow, heading lines, lead, the facts under a product's buttons, the words inside the drawing). Both `make-og.cjs` (to print it) and `check.mjs` (to compare) use that one reader, so they cannot disagree. The heading is fitted from 60 down to 40 px in at most four lines; the lead is shown in whole sentences only, at 24, 22 or 20 px, and is **left out** rather than cut with "…" when not even one sentence fits.

**The stamp.** Each JPEG carries two comments: the host it was made for (`GrowDev share image for growdev.tn`) and a fingerprint of the first-screen words (`wording <10 hex digits>`). The checker **fails** when the host is wrong and **warns** when a page's first screen changed after its image was made ("was made from other words than the first screen of the page says now"). It also warns about a share image that no page uses, and about an unused font file (README, "Share images").

---

## 6. Design system

### 6.1 Principles

Mobile-first. RTL-native. Flat: a 1 px border all around, no gradient, no glow, no shadow (the toggle's tooltip is one exception; the overview film's dark panel is the other, §6.10). Two themes with the same token names: **light is what a first-time visitor sees** (`"defaultTheme": "light"` in `src/site.json`; `"dark"` or `"system"` are possible) and dark is behind the toggle. WCAG 2.2 AA is the target. One accent family (a deep green); nothing else carries meaning by colour alone.

### 6.2 Colour tokens

Components only ever say `var(--panel)`, never a colour: the checker fails a colour written straight into a rule or the markup, and fails a token that exists in one theme only (unless listed as shared). `:root` holds the dark values and `:root[data-theme="light"]` gives the same names light values.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` / `--bg-2` | `#181818` / `#131209` | `#fafaf7` / `#f2f4ef` | Page; bands and the footer. `--bg` is also the browser-bar colour (`themeColor` in `src/site.json`; the checker keeps them equal) |
| `--panel` / `--panel-2` | `#1f1f1f` / `#272727` | `#ffffff` / `#f4f6f3` | Cards; pictures' frames |
| `--ink` / `--ink-2` / `--muted` | `#f4f5f2` / `#c3c7c1` / `#a3a8a1` | `#101828` / `#475467` / `#636d80` | Headlines and body; secondary text; labels and hints |
| `--grow` / `--grow-ink` | `#6fd0a6` | `#0f6b4f` | Accent for lines and for text (the two tokens hold the same value in each theme) |
| `--btn` / `--btn-hover` / `--on-btn` | `#1e7f5f` / `#17694e` / `#ffffff` | `#0f6b4f` / `#0b5640` / `#ffffff` | Button fill and its text |
| `--tint` | `#1b2d25` | `#e8f3ee` | Eyebrow pills, the current menu link, the step numbers |
| `--line` / `--line-2` | `#313131` / `#444444` | `#e4e7ec` / `#d0d5dd` | Hairlines; control borders |
| `--logo-plate` | `#fff` | `#fff` | The plate behind a client logo, white in both themes |
| `--sky` (with `--s-rgb`), `--pop-shadow` | `#00bafc`, `none` | `#0086c3`, a soft shadow | The toggle's hover look and its tooltip, nothing else: the one place a shadow is allowed, and only in the light theme |

Contrast (computed from these values by the checker's own formula; the checker requires 4.5:1 for text and 3:1 for graphics on every surface of each theme):

| Pair | Dark (worst of bg, bg-2, panel, panel-2) | Light (worst of the four) |
|---|---|---|
| `--ink` | 13.7 : 1 | 16.0 : 1 |
| `--ink-2` | 8.7 : 1 | 6.9 : 1 |
| `--muted` | 6.2 : 1 | 4.7 : 1 (4.6 : 1 on `--tint`) |
| `--grow-ink` | 8.0 : 1 | 5.9 : 1 |
| `--on-btn` on `--btn` | 4.9 : 1 (6.6 : 1 on hover) | 6.5 : 1 (8.7 : 1 on hover) |

### 6.3 Type, space, shape, motion

- **Type.** Manrope for everything; IBM Plex Sans Arabic for Arabic letters. Sizes follow the Tailwind scale in `rem` with its line heights (12/16, 14/20, 16/24, 18/28, 20/28, 24/32, 30/36, 36/40, 48/48, 60/60). Section headings are 30/36 on a phone, 36/40 from 640 px and 48/48 from 1024 px. Arabic: root size +6.25 %, body line-height 1.75, `letter-spacing: 0` (letters join; any spacing breaks the words).
- **Space.** Only 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px. Page gutter 16 px (24 from 640 px, 40 from 1024 px), maximum width 1200 px, section padding 64 / 80 / 96 px.
- **Shape.** Cards 16 px, pictures 12 px, buttons 8 px, 4 px inside a 12 px frame. The toggle keeps its own corners (`--r-toggle`, `4px 16px 4px 16px`).
- **Motion.** One curve, `var(--ease)`; movement .5 s, colour and opacity .3 s; reveal on scroll .7 s with a delay of `--d` × 80 ms. The toggle keeps its own curve, `var(--ease-toggle)`. The checker enforces the rhythm of the order story's transitions.
- **Targets.** Buttons are at least 44 px high (the large button 56 px); the toggle and the menu button are 44 px.

### 6.4 Components

Hand-built, no library: a solid header (the bar is `.site-header::before`), a language switch, the light/dark button, a full-screen mobile menu below 1140 px whose links enter one after the other (Escape closes it), a **phone bar** (WhatsApp and the quote button, fixed at the bottom wherever the header menu is shown), primary and ghost buttons, eyebrow pills, cards with a 1 px border, step numbers, one-at-a-time FAQ (`details`), definition lists for facts, a footer with links to the five pages, the FAQ, the legal notice and the contact details. **Focus:** a 2 px ring (`--grow-ink`) on every control, set once by `:focus-visible`; no rule removes it.

### 6.5 Locale and RTL

- Layout uses logical properties (`inline-start`, `padding-inline`…). Arrows flip. The order story's two columns mirror by themselves in Arabic (text on the right, stage on the left); its movement is vertical, so there is no direction to invert.
- Pictures stay as drawn (the small pictures, the language switch) and are forced `direction: ltr`; only the text inside them follows the language.
- Numbers use Latin digits. The site shows no amount of money, so there are no currency patterns, and no Hijri dates.
- A word that is not in the page's language carries `lang` (a client's Arabic name on the French page, the product name on the Arabic page), so a screen reader pronounces it correctly.

### 6.6 Themes and the wave

- **Two themes, one set of names** (§6.2). `boot.js` is a plain `<script>` in `<head>` (no `defer`): it sets `data-theme` and the browser-bar colour before the first paint, so the page never flashes the wrong theme. `404.html` does the same. A visitor's click is stored in `localStorage["gd-theme"]` and wins over the default; `"system"` follows the device, including a later change.
- **The wave** (`theme.js`, unchanged). It uses the View Transitions API. The browser takes a picture of the old page, the new theme is applied, and the *new* page is revealed through an organic outline that grows from the toggle (a 96-point polygon, 49 keyframes, three sine lobes with a random seed, about 0.8 s on a phone and 1.3 s on a large screen) until it is past the farthest corner of the screen. It is a reveal, not a coloured layer laid over the page: every pixel is wholly the old theme or wholly the new one, so text and cards stay readable throughout, in both directions. In Arabic the toggle sits on the left and the wave starts there.
- **Fallbacks.** Reduced motion: instant switch, no wave. A browser without View Transitions: a short cross-fade (`.theme-fade`). Storage blocked: the switch still works for the visit. A second open tab follows through the `storage` event.
- **Accessibility.** The toggle is a `<button type="button">` named by its visible label ("Passer en mode clair", "Switch to dark mode", «التبديل إلى الوضع الفاتح»), shown on hover and keyboard focus. It is 44 px, 42 px from 360 to 374 px and 40 px below. The change is announced in a `role="status"` region.
- **Header width.** The links, the language switch, the toggle and the quote button fit side by side from 1141 px. Below that the links move into the Menu button (`@media (max-width:1140px)` in `styles.css`, `MENU_BREAKPOINT` in `ui.js`; the checker fails if they differ). Under 340 px the "GrowDev" word beside the logo is dropped; the logo link keeps its accessible name. **The header must never carry `backdrop-filter`, `filter`, `transform` or containment itself:** it hosts the fixed menu, and any of those makes the header the menu's container, so the menu collapses to a strip once the page is scrolled (found on a real iPhone, 15 Nov). The open menu is opaque and scrolls on its own.

### 6.7 The home page and the small pictures

Blocks, in this order (the checker enforces it): the **first screen** (eyebrow, a two-line heading, lead, one main button that leads to `#contact` with the note that the first conversation is free, a link to `#commande`, a picture of a web shop beside Odoo marked "Example", and under the button either the confirmed client logos or the first promise); **`#services`** (two cards, each a question, three points and a button to its page); **`#commande`** (§6.8); **`#methode`** (how a project goes, with the paid assessment as one line, no price); **`#about`** ("Why choose GrowDev": the founder's photo, full name and role, and four short promises, the first of which also stands under the first screen's button while no client has agreed); **`#faq`** (six questions, answer-first); **`#contact`** (the last call: WhatsApp and e-mail, no form). The small pictures are HTML and CSS, not image files (§2.1); they hold no real data and are `aria-hidden` (the text around them says the same thing).

### 6.8 The order story ("Follow one order", `#commande`)

- **The fixed version is the base.** Four frames in a list: the web shop, the order arriving in Odoo, the stock and the invoice, the customer's phone with the tracking. Stacked on a phone, a grid of two on a tablet, four across on a desktop. This is also what a visitor sees without JavaScript, with "reduce motion" or in an old browser.
- **The moving version** starts only when the window is at least **1024 × 600 px** and the visitor has not asked for less motion. `story.js` adds `.is-live` to `.story-box` and builds one stage from copies of the four pictures, pinned (`position: sticky`) beside the steps. While the page scrolls it sets `--cam` on the stage (0 to 3: which picture the camera is on; a whole number while a step is level with the stage, a fraction while the camera travels to the next), `--v` on each scene (how much of it shows: a cross-fade, never an empty stage), `--p` on each step (how far the rail beside it is filled, from the first number to the last) and `.is-on` on the scene whose small animation should play (the cart, the Odoo line, the badges, the stock bars, the tracking). The camera rests on each step and travels in the middle of the gap between two (30 % of rest on each side, a smooth step between).
- **The numbers that must agree.** `MIN_W` and `MIN_H` in `story.js` and the one `@media (min-width:1024px) and (min-height:600px)` query in `styles.css`; the checker compares them and fails any rule of the moving version outside that query. Outside it, the stylesheet has only `.story-box{position:relative}` and `.story-stage{display:none}`.
- **Rules.** The script writes no text, only copies; the stage is `aria-hidden` (the steps already say everything); nothing is stored or requested; it reacts live to a resized window and to the reduced-motion setting; it works only while the story is on screen. The pure functions (`ease`, `camAt`, `showAt`, `fillAt`) are exported as `GD.story` and the checker runs them in Node (§8).

### 6.9 Client logos

A row of white plates under the first screen's button, only for clients who agreed. Everything about it (the list, the rule, the plate, the checks): `docs/LOGOS.md`.

### 6.10 The overview films (Odoo and Websites pages, `#ecosysteme`)

A dark panel of about 15 seconds between `#gains` and `#contenu`. One hub (the word "odoo", redrawn as an original mark) and nine modules (customers, sales, online shop, shop till, stock, purchasing, invoicing, team, reports) arrive one after the other and connect to it; four of them (customers, sales, stock, invoicing) light up in turn, each with a one-line caption; the film ends on a held card, "Every operation. Connected.", with the page's quote button. The owner chose it on 11 Dec 2026 over a second concept (decision record, §2.1).

The Websites page carries the same film with its own content (12 Dec 2026): GrowDev's own mark in the centre (the three rising bars and the arrow of the favicon, on a teal disc) and nine parts of a website (website, online shop, languages, WhatsApp, payment, search, link with Odoo, speed, phone-ready), four of them lit in turn (website, shop, payment, link with Odoo); it ends on "Every part. In sync." with the page's own button. The rules below apply to both.

- **Data and words.** The film is data: `"reels"` in `src/site.json` (§2.3) and `reelSection()` in `tools/build.mjs`, which writes the whole panel as HTML. Words are the page's own `<dict>.reel.*` keys (`odoo.reel.*`, `web.reel.*`; title, lead, label, kicker, end card, legend, facts, note, nine module names, four captions with their chips) and the shared `reel.play`, `reel.pause`, `reel.replay`. `checkReelsConfig()` fails the build on a film with fewer than 4 or more than 12 modules, an unknown tone or glyph, a number out of range, or fewer than 2 or more than 6 highlights.
- **The base without script.** A dark box showing the end card (title, the line, the button, the legend), and under it the list of module captions and a note. Nothing is hidden behind the script, nothing needs it to be read. Old browsers, no JavaScript and no `IntersectionObserver` all give this.
- **The live version.** `reel.js` adds `.is-live`, which switches on the scene and the controls. It starts when 25 % of the panel is on screen (`IntersectionObserver`), draws nothing while off screen, and caps each step at 0.05 s so a slow machine plays in slow motion instead of jumping. Controls: Play/Pause and Replay (buttons), and a progress line that is not interactive (a range scrubber would be a form field, and the site has none). The legend becomes buttons that light the matching module on hover, focus or click, and hovering a module lights it too. The mouse tilts the scene a little (not on touch, not in calm mode).
- **Reduced motion.** The film rests on its final frame; Play runs it once from the start.
- **Phones and right-to-left.** A panel narrower than 821 px, or taller than wide, takes the portrait layout (`is-portrait`): the cluster above, the card below, a smaller label size, no legend. In Arabic the script mirrors the layout and the style uses logical properties; `.reel:lang(ar)` sets letter spacing to 0. Two lessons from the Websites film: a long label under a module next to the hub falls on the hub on a 390 px screen (the French shop module is therefore one word, "Boutique"), and a long button label (the French Websites button) is wider than the card, so the button may wrap onto two lines; at 400 px or less it takes 16 px type, which keeps every Odoo button on one line.
- **Look.** The panel stays dark in both themes and is the one place on the site where a gradient and a glow are allowed. Its colours are local to `reel.css` (`--rl-*`), every selector starts with `.reel`, keyframes start with `reel-`. The centre disc's colours follow the panel's `data-hub`: the base values are the Odoo disc's, and `.reel[data-hub="growdev"]` replaces them with teal. Never put its rules in `styles.css`.
- **The timeline** is a pure function, `timeline(t, plan, out)`, with `plan(n, highlights)` fixing the times: modules every 0.34 s from 3.0 s, highlights 1.3 s each, the end card at 12.1 s, the end at 14.6 s for nine modules and four highlights. They are exported as `GD.reel` with `project()`, and the checker runs them in Node (§8).
- **Honesty.** On the Odoo page the hub is drawn by GrowDev, not copied from Odoo's files. The note under the panel says Odoo is a trademark of Odoo S.A. and that the page claims no partnership. Odoo S.A.'s permission to use the word as a mark was not asked (`docs/HANDOVER.md`, question for the owner). The Websites film's hub is GrowDev's own mark, so its note says only that the drawing is GrowDev's illustration and names no one else's trademark.
- **Seen so far** in headless Chromium only (no GPU, so the frame rate is a floor), at 390, 768, 1024 and 1440 px, in French, English and Arabic, in both themes, with reduced motion and without JavaScript. Not seen: a real GPU, Safari, Firefox, a real phone. The Websites film was seen the same way on 12 Dec (desktop, tablet and phone sizes in the three languages, both themes, reduced motion, no JavaScript, and the end-card button at 360, 390 and 430 px).

### 6.11 The e-invoice trial (`/essai-facture-electronique/`, kind `tool`)

- **What it does.** The visitor chooses a PDF (or the sample, or an empty form), checks the fields next to the invoice, and downloads the invoice as a **TEIF 1.8.8** XML file, the format of El Fatoora. The file is a trial: not signed, not registered, no legal value. The page says it in the first screen, in the result and in the first line of the file (an XML comment).
- **Files.** `src/tool.template.html` (every word and every message, from `try.*`), `site/assets/js/teif.js` (`GD.teif`: reading, amounts, amounts in words, checks, XML; pure functions, run by the checker in Node), `site/assets/js/essai.js` (`GD.essai`: the page), `site/assets/css/essai.css` (every selector starts with `.ess`), `site/assets/efacture/exemple.pdf` (an invented invoice, made by `node tools/make-sample.cjs`), `site/assets/vendor/pdfjs/`.
- **Reading.** pdf.js gives the pieces of text with their places; `teif.js` rebuilds the lines and the table, then looks for the number, the dates, the two tax ids (with their control letter), the names, the lines, the VAT, the stamp duty and the totals. It proposes, the visitor decides: totals are always computed again from the lines and compared with the total read in the PDF. On ten test invoices (Odoo and LibreOffice layouts, French, Arabic, several pages) the number, dates, lines and totals were right; the buyer's name or town was missing on two. A scan holds no text: the form opens empty beside the picture.
- **The XML** follows the Odoo module `tech_teif_facture` 17.0.3.0.0. 618 generated files (rates, discounts, exemptions, credit notes, currencies, long texts…) were valid against TTN's schema 1.8.8 (the version without signature, `data/xsd/teif-1.8.8-withoutSig.xsd` in that module). **After any change to `xml()`, do it again:** write a few files with `GD.teif.xml()` in Node and run `xmllint --noout --schema teif-1.8.8-withoutSig.xsd file.xml`. The schema says nothing about TTN's own controls: no file was ever sent to TTN.
- **Limits.** 15 MB; the first 10 pages are read and the first 3 are shown; one invoice at a time; VAT 19, 13, 7 and 0 %.
- **To update pdf.js:** `npm pack pdfjs-dist@<version>`, copy from `legacy/build/` `pdf.min.mjs` and `pdf.worker.min.mjs` as `pdf.js` and `pdf.worker.js`, from `wasm/` the two `*_nowasm_fallback.js` files, and the licences; write the version and the new hashes in `tools/check.mjs` (`VENDOR`); then try a PDF with text, a scan and a protected one in a browser.
- **Seen so far** in headless Chromium only, at 320, 390, 820 and 1280 px, in the three languages and both themes. Not seen: Safari, Firefox, a real phone, a real client's invoice.

---

### 6.12 The price list (`/tarifs/`, kind `prices`)

Every price list of the site is on this page, by category (owner, 31 Dec 2026). `"priceList.categories"` in `src/site.json` gives the four blocks and their order: **Odoo** (starting price, then the monthly packs Bronze, Silver, Gold, `#accompagnement`), **websites and online shops** (`#sites`, `#boutiques`), **mobile app** (`#mobile`), **SEO and maintenance** (`#referencement`, `#maintenance`). A category has a `start` (a key of `prices.from`), `plans`, or `groups` of packs. A row of links with the lowest price of each category comes first (`.pjump`; pinned under the header from 900 px wide and 640 px high). Then the e-invoicing band (no price) and the last call.

- **Project or month.** Each group of cards says it in words (`tar.tag.project`, `tar.tag.month`), not by colour.
- **Home page.** No price card any more: one line (`plans.more`, `plans.cta`) leads to `/tarifs/#accompagnement`; the line keeps the id `accompagnement`, for old links.
- **Movement.** Cards rise one after the other (`.is-in`), then, once half of a card is on the screen (`.is-drawn`, `reveal()` in `ui.js`), its top line draws, its price settles by 8 px and its check marks are ticked. Once, in less than a second. Refused: a price that counts up (it shows false prices), a card that lifts under the pointer (it is not a link), a pack that pulses (a hidden "most popular"). All hidden states are inside `@media screen and (prefers-reduced-motion:no-preference)` and behind `.js`. `reveal()` now counts what a jump has passed as seen, on every page.
- **One source for the amounts.** `priceText()` in `tools/seo.mjs` prints them as each language writes them (1 080 DT, 1,080 DT, 1080 د.ت). No `tar.*` text holds an amount. `null` prints "on quote".
- **Rules in the checker.** The links and the blocks follow the categories; every pack and monthly plan in its category, in order, with its name, amount, "before tax", "per month" when it is monthly, and its points; rising prices in each group; the first website and shop packs equal to `prices.from`; an amount that is neither in `prices` nor in `priceList` fails anywhere on the site.
- **Look.** The packs are `.tier--pack`, the monthly Odoo plans `.tier--bronze/silver/gold`, a starting price `.tier--from` (wide, no coloured line: it is not a pack); `.tier-grid--2` is for two cards. No new script, no share image of its own (the home page's is used), no price in the structured data.

## 7. What each page kind holds

| Kind | Template | Blocks (ids) |
|---|---|---|
| Home | `index.template.html` | first screen · `#services` · `#commande` · `#methode` · `#about` · `#faq` · last call (`final`) |
| Prices | `prices.template.html` | `#sites` · `#boutiques` · `#referencement` · `#maintenance` · `#autres` · last call (`final`) |
| Service (Odoo, Websites) | `service.template.html` | first screen with two small pictures · `#gains` · `#ecosysteme` (only on a page that has a `reel`: Odoo and Websites, §6.10) · `#contenu` · `#tunisie` (only on a page with `"tunisia": true`: Odoo, step 9) · `#comment` · the extra block (`#diagnostic` on Odoo: the paid assessment, no price; `#liaison-odoo` on Websites: the link with Odoo as a service of its own) · `#faq` (five questions) · last call |
| Products | `products.template.html` | `#catalogue` (a card per product) · `#sur-mesure` (a custom tool) |
| Contact | `contact.template.html` | WhatsApp and e-mail first (no form) · `#infos` (what to say in the first message, the details) · `#suite` (what happens next) |
| Legal | `legal.template.html` | `#mentions`: publisher, hosting (GitHub Pages and OVHcloud), data, cookies and local storage (its data and cookie texts, and the footer line, switch with the visit-statistics setting), intellectual property. A line appears only when its `legal` field in `src/site.json` is filled. **It is not legal advice; have it read** |
| Product | `product.template.html` | first screen with the video · `#comment` · `#pourquoi` · `#fonctions` · `#pour-qui` · `#telecharger` · `#faq` · `#sur-mesure`. `docs/PLANIFIXATOR.md` |
| Tool (the e-invoice trial) | `tool.template.html` | first screen with two small pictures · `#outil` (choose, check, download) · `#suite` (what a real e-invoice needs: three steps, link to the e-invoicing page) · `#faq` (five questions) · last call. §6.11 |
| 404 | `site/404.html` (hand-written) | trilingual message, buttons home and e-mail; `404.js` picks the language |

---

## 8. The checker (`tools/check.mjs`)

Zero dependencies; reads `site/` and `src/`; prints a table of sizes per page, then the number of checks and every failure or warning; **exit code 1 on any failure, which stops the deploy**. 6,356 checks on 15 Dec 2026 with the visit statistics off (6,571 in the test configuration with them on; 6,266 on 12 Dec, 6,166 before the Websites film, 5,982 before the first one). The 15 Dec rules (exact CSP, script attributes, click events, wording that follows the setting) were each broken on purpose and seen to fail: 25 cases, one intended warning (Planifixator's download address is a placeholder). It runs in the same job as the build, before the upload.

| Section | What it enforces |
|---|---|
| Per page (home, three languages) | Title and description lengths (20–65 and 70–165) and uniqueness; canonical, `hreflang` group and `x-default`; Open Graph and Twitter tags with the right image and alt; the JSON-LD graph; one `h1` and heading order; every link and anchor resolves; every image has `alt`, `width`, `height` in the real ratio of its file; CSP and script rules; the first screen (one main button to `#contact`, a link to `#commande`, drawn art `aria-hidden`); the six blocks in order, each labelled by its own heading; the service cards; the phone bar, the header menu, the footer; plain words (jargon list) in the hero, `#commande`, `#methode` and the contact text; no invented rating, count or testimonial; the founder's full name everywhere; the share image's host stamp and wording stamp; size budgets |
| Other pages (Odoo, Websites, Products, Contact, Legal) | The same, per kind: meta, `hreflang`, one `h1`, the FAQ mirrored in the JSON-LD, links, WhatsApp and e-mail, the extra block, no amount, nothing invented, what the legal page says against what the scripts store, the page's own share image and its alt |
| Product pages | Per product and language: the structured data (`SoftwareApplication`, no `offers`), the video rules (no `autoplay`, a poster, Pause/Play), one download link and no other, the price, licence, health, rating and count guards, answer-first FAQ |
| Shared files | `sitemap.xml`, `robots.txt` (AI training crawlers per `allowAiTraining`), `llms.txt` and `llms-full.txt` (facts, FAQ opener, only confirmed clients), web manifest, icons, `CNAME` |
| Identity and workflows | One address and one contact e-mail everywhere; no earlier host anywhere; the live-check workflow watches the deploy workflow by its exact `name` |
| Prices | Any amount that is not an approved starting price (`src/site.json` `prices`), a figure missing from `svc.*.from` / `faq.a1` / `odoo.a1` / `web.a1`, a missing "HT" or licence note, a `price*` key in the JSON-LD, or `offers` on a page fails the build |
| Clients | `src/site.json` shape, `confirmed`, no duplicates, Arabic names carry `lang`; the logo row equals the confirmed list; logo files and sizes; unused files (`docs/LOGOS.md`) |
| Keyboard focus | The global `:focus-visible` ring is present |
| Theme and design | Every token in both themes; contrast of text (4.5:1) and graphics (3:1) on every surface; browser-bar colour equals `--bg`; no colour written in a rule; spacing, radius and type values on their scales; no gradient, glow or shadow; one curve and the motion rhythm; the menu breakpoint equal in CSS and JS; nothing on `.site-header` can become the menu's container; the open menu is opaque; an image with width and height attributes also gets a height; the toggle and wave code present, and **the wave's geometry** (`theme.js` run in Node over 12 screen sizes, 6 starting points and 12 seeds: it must cover the screen, start small and never shrink); reduced-motion code; **the order story** (one `data-story` box holding the list then the quote button; the script once, after `theme.js` and before `main.js`, on the home page only; `MIN_W` and `MIN_H` equal to the media query; no moving rule outside it; the script respects reduced motion, writes no text, keeps the stage `aria-hidden`, uses `requestAnimationFrame`, `IntersectionObserver` and a passive listener; and its maths run in Node: the camera goes from 0 to 3, never back, and rests on each step; the fade never leaves an empty stage; the rail runs continuously from the first number to the last; `init()` is harmless without a box, `matchMedia` or `IntersectionObserver`) |
| The overview film (pages with a `reel`) | The block between `#gains` and `#contenu`: a labelled heading and a lead; the panel's attributes and its `aria-hidden` scene and captions; every module's markup equal to its `reels` entry, its glyph symbol present and used; the end card's words and a button to `#contact`; the legend; two buttons and no `input`, `form`, `select` or `textarea`; the facts list and a note that names the owner of the mark the centre disc imitates (`HUB_OWNERS` in the checker: Odoo S.A. for `odoo`; GrowDev's own mark has none to name); the panel's `data-hub` equal to the entry's `hub`, which is `growdev` or has an owner; no colour or gradient written in the markup; a page without a `reel` has none of it. **`reel.css`:** every selector starts with `.reel`, every hub other than `odoo` has its own `.reel[data-hub="…"]` rule with the colours of its disc, keyframes start with `reel-`, no `@import`, `@font-face`, outside address or `url()` (except `data:` and `#`), no `!important`, no `position: fixed`, `animation: none` under reduced motion, the four state classes styled, Arabic letter spacing 0, 8 KB gzipped at most. **`reel.js`:** respects reduced motion, uses `requestAnimationFrame` and `IntersectionObserver`, no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `createTextNode`, `document.write`, `eval` or `new Function`, no literal assigned to `textContent`, sets the four state classes, 9 KB gzipped at most, started from `main.js`; and its maths run in Node: `plan(9, 4 highlights)` gives 6.9, 12.1 and 14.6 s; over four plan shapes every value is finite and in range, modules arrive in order and never leave, one highlight at a time, nothing lights before the modules are in or after the end card starts, and the film starts and ends clean; `project()` keeps the middle in place; `init()` is harmless without a panel or without the browser APIs. A sub-page's HTML, CSS and JS budgets are now measured on the files the page really loads |
| The e-invoice trial | No `<form>`, no `name`, a label for every field, the sentences the scripts ask for (`data-code`) present in the page; the words "not signed", "not registered" in three languages and no "approved", "free"…; `essai.js` without markup, sentence, network or storage; `teif.js` run in Node (control letter, amounts, words, reading, escaped XML); pdf.js equal to the published files; `essai.css` on the design's scales |
| Share images and fonts | Host stamp, wording stamp, size, 1200 × 630; warnings for an unused share image or font file |
| Asset versions | Every stylesheet, script and client logo URL ends in `?v=` and the right hash, in every page and in `404.html` |

**How the rules were tested.** Each new rule is run against a copy of the site broken on purpose, and must catch it: 10 breakages for the order story (wrong window size, a rule outside the query, a camera that overshoots, a wrong rail, a fade that goes dark, `aria-hidden` removed, text written, the script on another page, a box without `data-story`, a transition off the rhythm), 5 for the share-image and font rules, and many more for the earlier rules (the theme wave, the header, prices, the address, the logos, the keyboard focus). The mutation scripts and the browser tests (Chromium: layout at many widths in both themes and three languages, the story, an axe scan, speed) were run from a scratch folder and are not in the repo; their results are in the project notes and in `docs/UX-AUDIT.md`.

**How the film's rules were tested (11 Dec).** Five breakages on a copy of the built site, each caught: a script that writes HTML, `!important` in `reel.css`, a bare selector in `reel.css`, a changed word in the end card, an `input` in the panel. (The first attempt at the last one changed text that is not in the markup and so tested nothing; it was redone against the real markup.)

**The Websites film's rules (12 Dec).** Seven breakages on copies of the built site, each caught, and an unchanged copy passing: no `data-hub` on the panel, the `growdev` colour rule removed from `reel.css`, an unknown hub, the Odoo hub on a film whose note names no owner, an Arabic module name removed, `!important` added to `reel.css`, an `input` in the panel.

**The live check (`tools/verify-launch.sh`).** Since 12 Dec it also reads the pages that carry a `reel` in `src/site.json`: every language of such a page must hold the panel (`data-reel="<id>"`) and name the two film files, and the versions that every film page and home page name must be the ones in the checkout (251 checks against a local copy served as if it were live, 255 with the visit statistics on; 247 before 15 Dec, 229 before 12 Dec; the 15 Dec block "Visit statistics" is described in `docs/ANALYTICS.md`). It was tried against a copy of the previous deploy (10 failures, each saying what is missing, and "the live site is not this checkout yet"), a page without its script, a page naming an old stylesheet, and a page without its panel. It compares the version a live page names, not the downloaded file, like the check it extends.

**What it cannot see.** How the order story and the overview film feel (smoothness on a weak machine), contrast on photos, how the wave looks frame by frame, Safari and real phones, how a screen reader speaks the pages, whether the Arabic reads well to a native reader, whether the legal text is right, and **whether a client agrees to be shown**.

---

## 9. Roadmap, risks and debt

| Phase | Content | Status |
|---|---|---|
| **0 Foundation** | Repo, build tool, tokens, CSP, CI | ✅ |
| **1 First site** (Nov 2026) | Single page: hero chart, project builder, simulator, services; Arabic RTL; SEO, GEO, AEO; share images; 404 | ✅ replaced |
| **2 Hardening and themes** (15 Nov) | UX/UI audit and fixes, accessibility scan, light/dark with the wave | ✅ the theme and wave are kept as they were |
| **3 Launch** (Nov 2026) | `growdev.tn` on GitHub Pages, HTTPS enforced, mailbox, Live check workflow | ✅ Search Console and Bing: see `docs/HANDOVER.md` |
| **4 Products** (30 Nov) | Planifixator pages, video, structured data | ✅ |
| **5 Redesign** (3 to 7 Dec 2026) | Step 1 base and home · step 2 five pages · step 3 the order story · step 4 clean-up, share images, docs | ✅ |
| **5b Overview film** (10 to 12 Dec 2026) | Two concepts built as demos, the owner chose the cinematic one, ported into the Odoo page as `#ecosysteme` (§6.10); the same film, with GrowDev's own mark, on the Websites page on 12 Dec | ✅ Odoo (11 Dec) · ✅ Websites (12 Dec) |
| **6 Iteration** | Confirmed client logos; a first measured case and the page for the paid assessment; native Arabic review; real-device tests; Lighthouse on the live address; the founder's personal portfolio (a separate site); case studies or a blog once there is real material | Backlog |

### Risk matrix

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Arabic copy reads stiff to native readers | Medium | Medium | A native reader reviews `ar.json`, above all the new pages; wording changes need no code |
| A client logo shown without the client's agreement | Low | High | `"confirmed": false` shows nothing; the checker keeps the page equal to the list; the agreement is the owner's to obtain |
| Search visibility is slow on a new site | High | Medium | Search Console and Bing, off-page signals (`docs/SEO-GEO-AEO.md` §6), steady content |
| The overview film is slow on a weak phone or computer | Medium | Low | Steps are capped at 0.05 s (slow motion, no jump); nothing runs while off screen; reduced motion gets a still frame and a Play button; raise the portrait threshold or drop the dust layer if a real device shows a problem |
| The Odoo page's hub mark is read as an Odoo endorsement | Low | Medium | The mark is redrawn, the note says no partnership and names Odoo S.A.'s trademark, and no "partner" claim is made anywhere; if Odoo S.A. objects, swap the symbol `reel-hub-odoo` for plain text |
| The order story stutters on a weak computer | Low | Low | It starts only at 1024 × 600 px with motion allowed and does nothing off screen; if needed, raise `MIN_W` and `MIN_H` together |
| A share image says something its page no longer says | Medium | Low | The wording stamp: the checker warns until the images are made again |
| Visitors without WhatsApp or a mail app cannot write | Low | Medium | Both channels, the address visible as text; add a form endpoint only if real data shows friction (it would add a third party and a privacy notice) |
| The domain lapses | Low | High | Renewal date checked, automatic renewal on; the site and the mailbox both stop with it |
| Someone edits generated HTML by hand | Medium | Low | README warning; the CI rebuilds and overwrites |
| GitHub Pages feature or limit changes | Low | Low | `site/` is plain static files and can move to any host |

### Technical debt budget

Acceptable now, to be repaid:

- Inline `style="--d:N"` attributes (§3).
- The e-mail address is written by hand in four files (`src/partials/final.html`, `src/partials/footer.html`, `src/contact.template.html`, `site/404.html`); the checker catches a mismatch, but a `{{email}}` placeholder would be cleaner.
- Asset hashes depend on line endings; a `.gitattributes` (`* text=auto eol=lf`) would end the Windows/Linux difference.
- Share images need Playwright on a developer machine; CI cannot make them (it only checks them).
- No automated visual regression tests: the checker covers structure, tokens, the wave's geometry and the story's maths, not looks.
- The browser-level test scripts are not in the repo.
- pdf.js is a copy without an automatic update notice (§6.11).
- The overview films have been seen in headless Chromium only: no GPU, no Safari or Firefox, no real phone (`docs/HANDOVER.md`).

Never acceptable, even in an MVP: invented proof, third-party trackers, content that needs JavaScript to be read, an untested language.

---

## Next steps

The open tasks, with who does what, are in `docs/HANDOVER.md`. In short: get the clients' agreements for the logos, have the Arabic and the legal text read, test on real phones, run PageSpeed on the live address, and confirm Planifixator's download address.
