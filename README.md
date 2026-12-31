# GrowDev: the company site

The site of **GrowDev** (Tunisia): **Odoo ERP** and **websites and online shops** for retail and trading businesses with 5 to 50 people, plus the company's own products (**Planifixator** for now). In **French, Arabic and English**.

Live address: **https://growdev.tn/** · French `/` · Arabic `/ar/` (right-to-left) · English `/en/`

No framework, no runtime dependencies, no cookies, no third-party requests (the optional visit counter is self-hosted on the site's own domain, off until configured: `docs/ANALYTICS.md`). A zero-dependency Node script turns a few templates and three dictionaries into **39 real HTML pages** (13 pages × 3 languages: the home page, Odoo, Websites, Mobile, WordPress, Digital transformation, Price of Odoo, E-invoicing, E-invoice trial, Products, Contact, Legal notice, Planifixator).

**What a visitor sees.** The home page says in one screen what GrowDev sells and offers one button (WhatsApp or e-mail, never a form). Then two services, a short animated story that follows one order from the web shop to Odoo to the customer's phone ("Follow one order"), how a project goes, who is behind GrowDev, six questions, and the last call. The animation is an extra: the same four pictures are plain HTML on a phone, with "reduce motion", and without JavaScript. The Odoo page and the Websites page each have a second one, a 15-second film in a dark panel (`#ecosysteme`): nine modules (Odoo: customers, sales, shop, till, stock, purchasing, invoicing, team, reports; Websites: website, shop, languages, WhatsApp, payment, search, link with Odoo, speed, phone-ready) connect around one hub (the word "odoo" redrawn, or GrowDev's own mark) and four of them light up in turn; without JavaScript, or with "reduce motion", the panel shows its last card, with the same words. The look is flat and light (Manrope; IBM Plex Sans Arabic on the Arabic pages), with a dark theme behind the sun/moon button in the header, which switches with a wave that starts at the button. The visitor's two choices (theme, language) are kept on their device (`localStorage`: `gd-theme`, `gd-lang`; no cookie).

## ⚠️ The one rule

**Edit `src/` and the hand-written files in `site/assets/` (stylesheet, scripts, fonts, pictures). Never edit a generated file.** Every build (locally and in CI) overwrites them:

`site/**/index.html` (the 42 pages) · `site/assets/js/dict-*.js` · `site/sitemap.xml` · `site/robots.txt` · `site/llms.txt` · `site/llms-full.txt`

`site/CNAME` is managed by the build too: it exists only when `url` in `src/site.json` is a custom domain. `site/404.html` is hand-written, but the build gives it its file versions and theme settings.

**After you edit a stylesheet, a script or a picture, run the build again.** Every local stylesheet, script and logo is requested as `file?v=<hash of the file>`; the build writes that version into every page. It stops a visitor's browser from pairing a new page with an old cached stylesheet. The check fails with "carries the version … but the file now hashes to …" if you forget.

## Everyday commands

You need Node 18 or newer, or Docker. Nothing else to install.

```bash
node tools/build.mjs          # src/ → site/   (fails if a translation is missing or inconsistent)
node tools/check.mjs          # about 14,400 checks: SEO, links, accessibility basics, CSP, the design rules, size budgets (fails the deploy)
npm run serve                 # preview at http://localhost:8080  (needs python3)
bash tools/verify-launch.sh   # tests the LIVE site (about 250 checks, visit statistics included); after every deploy the "Live check" workflow runs it for you
```

Without Node on your PC (Windows, PowerShell), run the same two commands in Docker, from the project folder:

```powershell
docker run --rm -v "${PWD}:/app" -w /app node:22-alpine node tools/build.mjs
docker run --rm -v "${PWD}:/app" -w /app node:22-alpine node tools/check.mjs
```

(The Docker image has no `git`, so the build dates the pages with today's date instead of the date of the last commit. The CI has the full history and uses it. Nothing else differs.)

## What to edit

| To change… | Edit |
|---|---|
| Any text (all three languages) | `src/i18n/fr.json`, `ar.json`, `en.json`. Keep the same keys in all three; the build tells you what is missing |
| The home page: blocks, order | `src/index.template.html` (`data-i18n="key"` marks translated text) |
| The Odoo and Websites pages, Products, Contact, Legal | The template of their kind (`src/service.template.html`, `products`, `contact`, `legal`) and their text family in the dictionaries (`odoo.*`, `web.*`, `products.*`, `cpage.*`, `legal.*`). The pages are declared in `"pages"` of `src/site.json` |
| The price list (`/tarifs/`) | The amounts in `"priceList"` of `src/site.json`, its categories and their order in `"priceList.categories"`, the names and points in the `tar.*` keys (monthly Odoo packs: `"prices.plans"`, `plan.*`), the page in `src/prices.template.html`. The first website and shop packs must equal `"prices.from"` |
| The Planifixator page | `src/product.template.html`, the `"products"` entry of `src/site.json`, the `plx.*` keys. `docs/PLANIFIXATOR.md` |
| The little pictures (web shop, Odoo, stock, tracking, phone) | They are HTML and CSS, not image files: the text is `mock.*` in the dictionaries, the markup is in `tools/build.mjs` (`mockShop`, `mockOdoo`…), the look is "the small pictures" in `styles.css` |
| The overview films (Odoo and Websites pages; a third page is one more entry) | `"reels"` in `src/site.json` (the modules and where they sit), `"reel"` in the page's entry, the `odoo.reel.*`, `web.reel.*` and shared `reel.*` keys, the drawings in `src/partials/reel-icons.html`, the markup in `tools/build.mjs` (`reelSection`), the look in `site/assets/css/reel.css` and the movement in `site/assets/js/reel.js`. `docs/ARCHITECTURE.md` §6.10 |
| The e-invoice trial (`/essai-facture-electronique/`) | `src/tool.template.html` and the `try.*` keys; the reading of the PDF, the amounts and the XML in `site/assets/js/teif.js`; the page's behaviour in `site/assets/js/essai.js`; the look in `site/assets/css/essai.css`. The sample invoice is made by `tools/make-sample.cjs`. pdf.js in `site/assets/vendor/pdfjs/` is a copy: never edit it. `docs/ARCHITECTURE.md` §6.11 |
| The animated order story | `site/assets/js/story.js` and the block "Home: 3" of `styles.css`. The window size at which it starts (1024 × 600 px) is written in both and the checker compares them |
| **Client logos** (shown under the first button only when the client has agreed) | `"clients"` in `src/site.json` and the file in `site/assets/img/clients/`. Today every client is `"confirmed": false`, so no logo is shown. `docs/LOGOS.md` |
| **Visit statistics** (self-hosted Umami, off while empty) | `"analytics"` in `src/site.json`: `umami.src` and `umami.websiteId`, both or neither. `docs/ANALYTICS.md` says how to set up the server first |
| WhatsApp number, founder, profiles, **site address (`url`)**, languages, the legal notice's registration details, whether AI training crawlers are allowed | `src/site.json` (an empty value leaves the item out) |
| The contact **e-mail address** | `"email"` in `src/site.json` **and** the address written in `src/partials/final.html`, `src/partials/footer.html`, `src/contact.template.html` and `site/404.html`. The check names any file that still has the old one |
| Which theme a first-time visitor sees (`"defaultTheme"`: `"light"` now, `"dark"` or `"system"`) and the browser-bar colours | `src/site.json`, then build |
| Colours | The two token blocks at the top of `styles.css` (`:root` = dark, `:root[data-theme="light"]` = light). Every colour has a value in both; the checker fails a text colour that is too pale |
| Structured data, sitemap, robots, `llms.txt` | `tools/seo.mjs` |
| The light/dark button and its wave | `site/assets/js/theme.js` (unchanged on purpose since the redesign: the owner asked for the button and the wave to stay as they were) |
| **Share images** (WhatsApp, LinkedIn, X) | They are drawn by `tools/og.html` from the words and pictures of the built pages. After you change a first screen, or `url`: `node tools/build.mjs`, then `npm run og`, then `node tools/build.mjs` again. See below |

The site shows **starting prices only** (since 18 Dec 2026, before tax, in DT, from `src/site.json` `prices`); the checker fails any other amount of money.

### Share images

Fifteen JPEGs of 1200 × 630 px in `site/assets/img/`: `og-<lang>.jpg` (home), `og-<page>-<lang>.jpg` (Odoo, Websites, Products) and `og-<product>-<lang>.jpg` (Planifixator). Contact and Legal use the home image. Each image shows the heading, the first sentence of the lead and the picture of **the built page of the same language**, so an image never says what its page does not say.

```bash
node tools/build.mjs                                         # the pages the images are read from
npm i --no-save playwright && npx playwright install chromium   # once, on the computer that makes the images (CI does not need it)
npm run og                                                   # writes the 15 images
node tools/build.mjs                                         # so that every page points at its own image
node tools/check.mjs
```

Each image carries the address it was made for and a fingerprint of the first screen it was made from. The checker fails if the address is wrong and **warns** if a first screen was edited afterwards ("was made from other words than the first screen of the page says now"): the image then shows the old words until you run the three steps again.

## Project layout

```
src/                  sources: templates (home, service, products, contact, legal, product, tool), partials, translations, site facts (site.json)
site/                 what gets published: generated pages and files, plus the hand-written css, js, fonts and pictures
tools/                build.mjs · check.mjs · seo.mjs · analytics.mjs · imgsize.mjs · hero-text.cjs · make-og.cjs · make-sample.cjs · og.html · verify-launch.sh
docs/                 documentation (see below)
.github/workflows/    pages.yml (build → check → deploy to GitHub Pages) · live-check.yml (tests the live site after each deploy and every Monday)
branding/             the original logo file
```

## Publish

Push to `main`. GitHub Actions builds, runs the checks and deploys in about a minute; the **Live check** workflow then tests the live site (a red run means a look is needed). Everyday commands (PowerShell, Docker, SSH), the domain and mailbox setup at OVHcloud, Search Console, the AI-crawler policy and a first-time setup: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Documentation

Start with **HANDOVER**, then **ARCHITECTURE**. An assistant also reads **`CLAUDE.md`** (the working rules). The documents marked *snapshot* describe the single-page site of November 2026 (hero chart, project builder, simulator, situation guide, technical profile, technology logos, clients carousel). The redesign of December 2026 removed those parts; each snapshot starts with a note saying what still applies.

| File | What it is |
|---|---|
| [CLAUDE.md](CLAUDE.md) | The working rules for an AI assistant on this repository: commands, what never to do, SEO, statistics, Search Console and Sentry workflows, QA and deployment |
| [docs/ANALYTICS.md](docs/ANALYTICS.md) | The visit statistics: privacy design, how to switch them on (server first), the two events, the monthly reading routine |
| [docs/SEO-AUDIT.md](docs/SEO-AUDIT.md) | The SEO, GEO, AEO, analytics and production audit of 14 to 15 Dec 2026: findings by severity, what was fixed, what is left |
| [docs/FEEDBACK-2026-12-18.md](docs/FEEDBACK-2026-12-18.md) | A prospect’s six remarks of 18 Dec 2026: what was built (Tunisian tax rules on the Odoo page, LinkedIn link), what was not and why (cases, continuity, price, mobile), the facts the owner must supply, templates and drafts |
| [docs/HANDOVER.md](docs/HANDOVER.md) | **Where the project stands**: what exists, what was decided, the open tasks, the questions for the owner, the rules and traps. Read first |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Principles, how the site is built, security, performance (measured), the design system, the checker, the roadmap |
| [docs/LOGOS.md](docs/LOGOS.md) | Client logos: when one may be shown, how to add one, how it is drawn and checked |
| [docs/PLANIFIXATOR.md](docs/PLANIFIXATOR.md) | The Planifixator pages: where the facts and the text live, the download address, how to add a second product, the open questions |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Publishing on `growdev.tn` (GitHub Pages, OVHcloud DNS and mail), commands, Search Console, AI-crawler policy, troubleshooting |
| [docs/INFRA-AUDIT.md](docs/INFRA-AUDIT.md) | Infrastructure audit of 19 Nov 2026 (domain, DNS, mail, HTTPS, headers, performance): what was measured and what to re-run |
| [docs/SEO-GEO-AEO.md](docs/SEO-GEO-AEO.md) | *Snapshot, header refreshed 15 Dec.* What is built in for search engines and AI assistants, the no-price principle, launch checklist, off-page signals |
| [docs/REAL-WORLD-TESTING.md](docs/REAL-WORLD-TESTING.md) | *Snapshot.* How to test the live site as visitors, search engines and AI assistants meet it: phones, screen readers, share previews, mail, Search Console, PageSpeed, AI prompts, five real people |
| [docs/UX-AUDIT.md](docs/UX-AUDIT.md) | *Snapshot.* UX/UI audit of 15 Nov 2026 and its addenda (evidence: accessibility scan, contrast, layout, speed) |
| [docs/MARKETING-PLAN.md](docs/MARKETING-PLAN.md) | *Snapshot.* One-page marketing plan after Allan Dib's book, with only true claims, and how to measure without trackers |
| [docs/CREATIVE-BRIEF.md](docs/CREATIVE-BRIEF.md) | *Snapshot.* Audience, messaging, tone, visual direction and open questions of the first version |
| [docs/PLANIFIXATOR-MARKETING.md](docs/PLANIFIXATOR-MARKETING.md) | The one-page marketing plan for Planifixator on GitHub (nine squares, 30-day calendar, post drafts, licence options) |

## Credits and licence

Fonts (self-hosted, SIL Open Font License 1.1): [Manrope](https://github.com/sharanda/manrope) (Latin) and [IBM Plex Sans Arabic](https://github.com/IBM/plex) (Arabic pages only).

No open-source licence is granted for the code or the brand assets: all rights reserved by GrowDev unless the owner adds a `LICENSE` file.
