# CLAUDE.md: working rules for GrowDev's site

Read this first, then `docs/HANDOVER.md` (where the project stands, open tasks) and `docs/ARCHITECTURE.md` (why it is built this way). This file is short on purpose: it says what to run, what never to do, and how the SEO, statistics, Search Console and Sentry work is done here.

## 1. What this is

The company site of **GrowDev** (Tunisia), **https://growdev.tn/**: Odoo ERP and websites/online shops for retail and trading businesses of 5 to 50 people, plus the product Planifixator. Trilingual: French `/`, Arabic `/ar/` (right to left), English `/en/`. 42 pages (14 × 3) plus `404.html`. Owner: Aziz (Mohamed Aziz Chaibi). GitHub: organisation `growdev-tn`, repository `growdev-tn/growdev-tn.github.io`, served by GitHub Pages from GitHub Actions. Domain, DNS zone and mailbox: OVHcloud (**never delete OVH's free hosting: it holds the mailbox**).

**Language.** Reply to the owner in English. Project notes and memory are written in French.

## 2. Hard rules (security and safety)

1. **Never commit or push for the owner.** A push to `main` deploys production. Since 31 Dec 2026 he wants no archive: edit his local folder directly, then give him the git commands; he commits and pushes himself. A clone made in an assistant session is read-only anyway.
2. **PowerShell commands one at a time**, and remind him to start Docker first. Windows PowerShell has no `&&`. To apply an archive: `Expand-Archive -Force -Path "$HOME\Downloads\GrowDev-stepN.zip" -DestinationPath .` (with the final dot). Always write the live check as `bash tools/verify-launch.sh`.
3. **Edit only** `src/`, the hand-written files of `site/assets/`, `tools/`, `docs/` (and this file). `site/**/index.html`, `site/assets/js/dict-*.js`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt` and `CNAME` are generated: never edit them by hand, and do not ship them in an archive.
4. **Never run `node tools/build.mjs` inside the main clone's working tree.** It rewrites the three Planifixator pages' `media.js?v=` hash because of line endings. Build in a scratch copy: `node tools/build.mjs --out /some/scratch/dir`, then `node tools/check.mjs --site /some/scratch/dir`.
5. **Back up before changing configuration** (`src/site.json`, workflows, DNS values): a copy next to it, or a clean git state, so the old value can be restored.
6. **Never invent**: clients, reviews, ratings, counts, response times, prices, partner status, analytics, search or error data. If a tool cannot give an answer, say so and say what access or manual step is needed.

## 3. Commands

| Task | Command |
|---|---|
| Build (src to site) | `node tools/build.mjs` (Node 18+; or Docker below). Fails on a missing or mismatched translation |
| Check | `node tools/check.mjs` (about 14,500 checks; exit 1 on any failure; one intended warning: Planifixator's download address is a placeholder) |
| Preview | `npm run serve` (http://localhost:8080, needs python3) |
| Live check | `bash tools/verify-launch.sh` (about 250 checks against the live site; the *Live check* workflow runs it after each deploy and every Monday) |
| Share images | `node tools/build.mjs`, `npm run og`, `node tools/build.mjs` again (only after a first-screen change; needs Playwright locally) |
| Docker (owner's PC) | `docker run --rm -v "${PWD}:/app" -w /app node:22-alpine node tools/build.mjs`, then the same with `tools/check.mjs` |

The Docker image has no `git`, so a local build dates the pages with today's date; CI has the history. Nothing else differs.

## 4. Stack and structure

No framework, no runtime dependency. A zero-dependency Node build turns templates and dictionaries into real HTML pages.

```
src/site.json                 the single configuration (address, e-mail, pages, products, reels, clients, profiles, analytics…)
src/i18n/{fr,ar,en}.json      all texts, flat keys, IDENTICAL keys in the three (source 521, built 515: see "visit statistics")
src/*.template.html           one template per page kind (home, service, products, contact, legal, product)
src/partials/*.html           head, header, footer, final call, reel icons…
tools/build.mjs               the build · tools/check.mjs the checker · tools/seo.mjs JSON-LD, sitemap, robots, llms files
tools/analytics.mjs           the visit-statistics rules (config validation, script tag, CSP, click events, wording switch)
tools/verify-launch.sh        the live check
site/assets/                  hand-written css, js, fonts, images (everything else in site/ is generated)
docs/                         HANDOVER, ARCHITECTURE, ANALYTICS, SEO-AUDIT, SEO-GEO-AEO, DEPLOY, …
.github/workflows/            pages.yml (build, check, deploy) · live-check.yml
```

Every local stylesheet, script and image URL ends in `?v=<hash of the file>`: after editing one, run the build, or the check fails with "carries the version … but the file now hashes to …". Do not fix a hash by hand.

## 5. Design system and coding standards

- **Look:** flat and light. Manrope (Latin), IBM Plex Sans Arabic (Arabic pages only), one green accent, no gradient, no glow, no shadow (exceptions are listed in the stylesheet and the checker: the theme toggle's tooltip, the dark film panel). A first visit sees the light theme; the dark theme is behind the sun/moon button.
- **Colours only from tokens** (the two blocks at the top of `styles.css`: `:root` dark, `:root[data-theme="light"]` light). Every token has a value in both themes; text must reach 4.5:1 and graphics 3:1, which the checker computes.
- **Spacing scale** 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px; one easing `var(--ease)`; logical CSS properties (so right-to-left works).
- **JavaScript:** pages are readable without it; no `innerHTML`, no text written by script (the film and story scripts move words, they never write one); no network call in our own scripts; the only storage keys are `gd-theme` and `gd-lang`. `boot.js` stays a plain script in `<head>` without `defer`. `theme.js` stays exactly as it is (the owner asked for the button and its wave to stay).
- **No forms.** Contact is WhatsApp or e-mail. One page has fields to fill in, the e-invoice trial (below): they are read in the browser, never sent, never stored.
- **The e-invoice trial (step 24, 23 Dec 2026):** `/essai-facture-electronique/` (kind `tool`, dict `try.`) turns a PDF invoice into a TEIF 1.8.8 XML file **in the visitor's browser**. Always say that the file is a trial: not signed, not registered with TTN, no legal value. Never write approved, tested with TTN, compliant or free. `teif.js` holds the rules (reading, amounts, XML; no DOM), `essai.js` the page (no text of its own, no network, no storage). The reader is **pdf.js**, the only library of the site, self-hosted in `site/assets/vendor/pdfjs/`, never edited, and loaded only when a visitor chooses a file. After a change to `xml()`, validate the output against TTN's schema (`docs/ARCHITECTURE.md` §6.11).
- **Never put `backdrop-filter`, `filter` or `transform` on `.site-header`** (it hosts the fixed mobile menu).
- **Images with `width` and `height`** need `height:auto` in any rule that sets their width.
- **i18n:** same keys in FR, AR, EN, same `{vars}` and tags. Write each language for its readers; do not translate sentence by sentence. Arabic needs a native reader before it is called final.
- **Plain words** where a non-IT visitor reads first (hero, `#commande`, `#methode`, contact): the checker fails the jargon words.
- **Starting prices only** (decision of 18 Dec 2026, reversing the 25 Nov "no price" rule): "à partir de", before tax (HT), in DT, written once in `src/site.json` `prices` (showcase site 1,000, online shop 2,250 since 28 Dec, mobile app 4,000, Odoo 6,000 with Odoo Community) and spelled out in the dictionaries (`svc.*.from`, `faq.a1`, `odoo.a1`, `web.a1`, `mob.a1`, `wp.a1`, `dig.a4`, `prx.*`, and the titles and descriptions of the Odoo, Websites, Mobile, WordPress and price pages). The checker fails any other amount, a text that loses its figure, "HT" or the licence note, and any `price*` key or `offers` in the structured data. Changing a price means `src/site.json` and the three dictionaries together, on the owner's word only. Monthly Odoo plans (owner, 20 Dec 2026): Bronze 300, Silver 500, Gold 800 DT HT per month, in `src/site.json` `prices.plans`, his bullet points word for word (`plan.<id>.c<n>`). Planifixator stays without any price. The only other amounts are the e-invoicing fines of the law (100 to 500 DT per paper invoice, at most 50,000 DT, from 1 Jan 2028), in `src/site.json` `efacture` with the date they were checked, allowed only in `efa.*` keys; they are not prices. Re-check those rules every six months (the checker warns) and after each finance law. "Free" is used only for the first conversation. **No "official Odoo partner", "certified" or similar** unless Odoo lists GrowDev; nothing in the copy says so. Odoo is a trademark of Odoo S.A.; the Odoo film's note says no partnership is claimed.
- **Footer (step 29, 31 Dec 2026, owner):** dark in both themes (`--foot*` tokens): logo card, quick links, services, contact, then the legal line. No opening hours and no street address until the owner gives them. From 1141 px a round WhatsApp button (`.wa-float`) stays at the bottom; below, the phone bar does that job.
- **The price list (step 26, 28 Dec 2026):** `/tarifs/` (kind `prices`, dict `tar.`) is where "Tarifs" in the menu leads. Since step 27 (31 Dec 2026, owner) it is the only page with price cards, sorted into four categories (`priceList.categories`): Odoo (starting price, then Bronze, Silver, Gold), websites and online shops, mobile app, SEO and maintenance. The home page keeps the starting prices on its three cards and one line that leads to the Odoo packs. Eleven packs in four groups, approved by the owner on 28 Dec 2026. The amounts are written **once**, in `src/site.json` `priceList` (`null` = on quote), and printed by the build; the dictionaries hold only the names and the points (`tar.<group>.<pack>.t`, `.c<n>`). The first website pack and the first shop pack must equal `prices.from.site` and `prices.from.shop`: the checker fails if they differ. Do not add a delivery time, a response time, a number of backlinks or a position on Google to a pack. Odoo, its monthly plans and the mobile app keep their own prices (`prices`); e-invoicing has none and the page says so.
- **Pages for Google (step 25, 23 Dec 2026):** `/wordpress/` (dict `wp.`), `/transformation-digitale/` (`dig.`) and `/prix-odoo/` (`prx.`) answer what people in Tunisia type into Google. They are service pages outside the header menu, linked from the footer, from the cards of other pages (`"links"` in `src/site.json`) and from the row under the questions (`"related"`, two to four pages, required on every service page). "Intégrateur Odoo" describes the work; it is not a partner claim. Never promise a position on Google.
- **Clients:** a logo is shown only when `"confirmed": true` (a written yes). Today none is.
- Dependencies: avoid new ones; a third-party script or request is a decision for the owner (section 11).

## 6. SEO, GEO and AEO rules

- One prerendered HTML page per language and kind; unique `<title>` (20 to **60** characters) and meta description (70 to **160**) per page and language, mentioning Tunisia; canonical; reciprocal `hreflang` fr / ar / en plus `x-default` (English); Open Graph and Twitter tags with the page's own share image (1200 × 630). The checker enforces all of it.
- One `<h1>`, no skipped heading level. Structured data per page type (Organization and ProfessionalService, WebSite, WebPage, Service with FAQPage, ItemList, ContactPage, SoftwareApplication): **valid, no `offers`, no `aggregateRating`, no review**. FAQ text identical on the page and in JSON-LD; every FAQ answer opens with a sentence of at least five words that answers on its own.
- `robots.txt` allows search and answer engines, blocks the AI-training crawlers (`"allowAiTraining": false`, the owner's decision); `llms.txt` and `llms-full.txt` are generated from the same sources and name only confirmed clients. Never hand-edit them.
- Evidence comes before advice: measure on the live site (section 7), say what could not be measured, and write findings in `docs/SEO-AUDIT.md` or a dated note. Rankings and AI citations cannot be promised.
- Off-page work (Search Console, Business Profile, LinkedIn company page, directories, "Site by GrowDev" links with each owner's permission) is listed in `docs/SEO-GEO-AEO.md` §6. Anchor text is the brand name, never keywords. No bought links.

## 7. OpenSEO (hosted connector)

- The owner's own OpenSEO account (this repository is public: no account e-mail is written here). **About 356 credits were left on 15 Dec 2026.** Use focused queries; ask before any batch that would cost a large share of what is left. Do not spend credits to re-do what is already in `docs/SEO-AUDIT.md`.
- Project **`GrowDev`**, id `dbe48604-5587-44b2-a89c-10bc784f0101`, domain `growdev.tn`. Its default market (US, English) is wrong: Tunisia is DataForSEO location **2788** (use `search_serp_locations`), languages `fr`, `ar`, `en`. Correct it before using keyword tools, or archive it (`archive_project`).
- Useful: `run_site_audit` and `get_audit_status` / `get_audit_issues` / `get_audit_pages` / `get_audit_lighthouse` (crawl and hosted Lighthouse), `get_serp_results` (where the site stands for a query, Tunisia), `inspect_urls` and `get_search_console_performance` (after Search Console is connected). Read the data back; never write a figure from memory.
- **Search Console and Google Analytics are not connected in OpenSEO.** The owner connects them at https://app.openseo.so/p/dbe48604-5587-44b2-a89c-10bc784f0101/search-performance (Analytics from the project's Integrations page). Google Analytics is not wanted on the site (section 8).
- Lighthouse from OpenSEO is a lab run from a data centre. For real figures use PageSpeed Insights on the live address, twice, on different days.

## 8. Visit statistics: Umami workflow

- Decision of 14 Dec 2026: **self-hosted, cookieless Umami on `stats.growdev.tn`**. Built and tested; **off** until `analytics.umami.src` and `websiteId` in `src/site.json` are both filled. Full procedure, privacy design, server skeleton, events and the monthly routine: **`docs/ANALYTICS.md`**.
- Order of work: server first, then the two fields, then `legal.updated.on` (three languages) set to the day of the push, build, check, owner pushes, `bash tools/verify-launch.sh`, visitor test.
- The build refuses an address that is not a subdomain of the site's domain, a made-up id (it only checks the UUID shape: **never type one**), only one field filled, or any option other than `umami.src` and `umami.websiteId`. The checker compares the whole CSP and the script's exact attributes. **Never add** `data-performance`, `data-errors`, `data-host-url`, `data-before-send`, a second counter or another host without the owner's approval (CSP, legal text and checker change together).
- Events are HTML attributes written by the build (`whatsapp-click`, `email-click` with a `place`); our scripts add no listener to those links.
- **Claude has no connector to Umami data.** Work from numbers the owner pastes or exports; if there are none, there is nothing to analyse. Never present a figure that did not come from the owner's Umami.
- Monthly: pages, referrers, language and country, devices, the two events per page and `place`; with fewer than about 100 visits a month look at lists, not percentages; write three sentences and try one change at a time.

## 9. Search Console workflow

- Status 15 Dec 2026: **not connected**; Google still shows the pre-redesign home title. A *Domain* property for `growdev.tn` (DNS TXT in the OVH zone), the sitemap `https://growdev.tn/sitemap.xml`, and *Request indexing* for `/`, `/ar/`, `/en/`, `/odoo/`, `/websites/` are the owner's actions (they happen in Google's interface). Bing Webmaster Tools imports from Search Console.
- Once connected through OpenSEO: monthly, read Performance by query, page, country and device; turn real queries into FAQ entries or page wording; read the Pages report for "not indexed" reasons; use `inspect_urls` after a significant change. Compare queries with the targets in `docs/SEO-AUDIT.md` §6 and `docs/SEO-GEO-AEO.md` §2b.
- Search Console says who found the site; Umami says what they did. Use both, and ask new clients how they heard about GrowDev.

## 10. Sentry workflow

- Connected organisation: `growdev-3m` (EU region). **It has no project, and no SDK was added to this site, on purpose:** the site is static, has no backend and none of its scripts makes a network call, so there is nothing for Sentry to receive, and its browser SDK would be a third-party script and request. Deploy failures are caught by the checker (before) and the live check (after).
- If the owner starts a project that has a server (IqrarSanté, for example), create its Sentry project then, with the standard setup: errors, tracing and logs together. Do not create projects "just in case".

## 11. Never change without the owner's approval

- The CSP, any third-party host or script, any cookie or storage key, any form.
- The legal text (`legal.*`, `*.on`, `src/site.json` `legal`), and the wording of what the site claims about privacy.
- Prices, partner or client claims, reviews, ratings, "official", "certified".
- `url`, `email`, `whatsapp`, `legacyHosts`, `profiles`, the DNS, the domain, the AI-crawler policy (`allowAiTraining`).
- Design: layout, colours, fonts, the theme button and its wave, the order story, the films. No redesign unless he asks.
- Removing any page, section, feature or text; renaming a URL.
- Anything in the generated `site/`, and any risky production step (a push, a DNS change, a CDN).

## 12. QA before saying "done"

1. Build in a scratch copy, then `node tools/check.mjs --site <scratch>`: **All checks passed**, only the one intended warning. Say how many checks.
2. If a rule was added or changed, break it on purpose in a copy and see the checker fail (the 25 cases of the statistics rules are the model).
3. If `site.json`'s `analytics` was touched, check both states (off as shipped; on with a **test-only** copy and fake id that never ships).
4. `bash -n tools/verify-launch.sh`; the real run needs the live site, which an assistant's environment usually cannot reach: say so, and give the owner the command.
5. Compare the built pages with the committed ones: only intended differences (the known Planifixator `media.js?v=` line-ending difference is not one).
6. Check arithmetic and counts by running them; check facts against their source; say what was **not** measured (real phones, PageSpeed, native Arabic review).
7. An archive carries source files only (`src/`, `tools/`, `docs/`, `CLAUDE.md`, `README.md`), never `site/` pages, never a test id.

## 13. Deployment

Push to `main`: GitHub Actions builds, runs the checks, deploys to GitHub Pages (about a minute); a broken page never goes live. The *Live check* workflow then runs `tools/verify-launch.sh` (it finds the deploy workflow by its `name:`; the checker fails if the two names differ). A red run needs a look. GitHub Pages sets headers itself: cache 10 minutes, no HSTS; the CSP is a `<meta>` tag. Details, OVH DNS and mail, rollback: `docs/DEPLOY.md`.

## 14. Where things are written

`docs/HANDOVER.md` state and open tasks (update it at the end of each piece of work) · `docs/ARCHITECTURE.md` decisions · `docs/ANALYTICS.md` statistics · `docs/SEO-AUDIT.md` the 15 Dec audit · `docs/SEO-GEO-AEO.md` what is built in and the off-page list. The owner's Claude project "git hub portfilio" holds the dated step notes (in French).
