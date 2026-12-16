# SEO, GEO, AEO, analytics and production audit (14 to 15 Dec 2026)

Audit of the live site `https://growdev.tn/` (commit `329643a`, the last one on `main` at the time) and of its sources. Everything below was measured or read in this session; where a tool could not give an answer, the text says so and does not fill the gap. The changes made are in `src/` and `tools/` (list in §9); nothing was committed or pushed.

**In one paragraph.** The site is technically sound: 21 of 21 pages answer 200, are indexable, are in the sitemap and link to each other; Lighthouse scores are 100 on almost every page and category. **No Critical problem was found.** What limits GrowDev today is not code but visibility: Google's copy of the home page is the pre-redesign one, the site does not appear in the first results for the queries it targets, no Search Console or visit data exists yet, and the brand name is shared with other companies. This audit fixed the five snippets that were too long, added a self-hosted, cookieless visit counter (off until its server exists), tightened the checker, and wrote down the actions that only the owner can take.

## 1. Scope and method

| Area | How it was looked at | Limit |
|---|---|---|
| Site health, indexability, internal links | OpenSEO crawl of `https://growdev.tn/` (21 pages) | A crawl, not Google's own view |
| Lighthouse (performance, accessibility, best practices, SEO) | OpenSEO's hosted Lighthouse, desktop and mobile, 20 runs | Lab runs from a data centre; **no local Lighthouse was run**; no real-user data exists |
| Search results | OpenSEO SERP checks, Tunisia, French (and one Arabic query), about 8 queries | A snapshot of one day, from one location |
| Sources | Read `README.md`, `docs/HANDOVER.md`, `docs/SEO-GEO-AEO.md`, `src/site.json`, the build and the checker; baseline build and check in a scratch copy | |
| Analytics | No Umami exists yet, so **no analytics data was available or used** | See §5 |
| Search Console | **Not connected** in OpenSEO or anywhere else this session could reach | See §5 |
| Sentry | Connected; organisation `growdev-3m` has **no project** | See §5 |

Cost: the OpenSEO account went from 500 to about 356 credits during this audit. A project `GrowDev` (`growdev.tn`) was created in the account (its default market is US/English, which is wrong for this site: Tunisia is location 2788; it can be archived or corrected).

## 2. What is in good shape

- All 21 pages and `404.html`: HTTP 200 (404 for the missing page), indexable, canonical, in `sitemap.xml`, 7 to 9 internal links each. No broken link, no redirect chain, no duplicate title or description (the checker also enforces it on every build).
- Lighthouse: almost every page scores 100 in all four categories on desktop and on mobile; mobile LCP 1.2 to 2.0 s, server response under 200 ms.
- Page text is readable without JavaScript; one URL per language with reciprocal `hreflang`; structured data per page type, no price, no rating, no review; `llms.txt` and `llms-full.txt`; a `robots.txt` that allows search and answer engines and blocks the AI-training crawlers (a decision of the owner: `"allowAiTraining": false`).
- 6,266 automated checks passed on the unchanged repository before this work (one intended warning: Planifixator's download address is still a placeholder).

## 3. Findings

Severity: **Critical** = the site cannot be found or is broken; **High** = a large, measurable loss of visibility or of knowledge; **Medium** = a real but bounded defect; **Low** = polish. "Fixed" means fixed in this working copy, to be shipped when the owner builds, checks and pushes.

### Critical

None.

### High

| # | Finding | Evidence | Status |
|---|---|---|---|
| H1 | **Google shows the old page.** The indexed title is the pre-redesign "GrowDev ¦ Odoo, sites web et applications mobiles en Tunisie". The December redesign is not in Google's copy yet | SERP check for `growdev.tn` and for "GrowDev" (Tunisia, French): the site is first for its own address and 7th for the brand, with the old title | **Owner action:** Search Console → URL inspection → *Request indexing* for `/`, `/ar/`, `/en/`, `/odoo/`, `/websites/`, and re-submit `sitemap.xml` (§7, A1) |
| H2 | **No search data exists.** Search Console is not connected to anything, so impressions, queries, clicks and indexing errors are unknown | `list_search_console_sites` and `get_search_console_performance` could not be used: no site connected in OpenSEO | **Owner action** (§7, A1). Workflow written in `CLAUDE.md` |
| H3 | **No visit data exists.** The site records nothing about its visitors, so the questions "which page, which language, which button" cannot be answered | By design until now ("no tracker") | **Fixed in code:** self-hosted cookieless Umami, off until the server exists (`docs/ANALYTICS.md`). **Owner action:** the server (§7, A2) |
| H4 | **The site is not in the visible top 10 to 15 for its target queries.** Not found for "intégrateur Odoo Tunisie", "ERP Odoo Tunisie", "Odoo ERP Tunisia", "création site web Tunisie" or the Arabic "نظام Odoo تونس". Those results are held by official Odoo partners (Shazler, SIAT, Hadooc, Veganet, Fogits and Odoo's own pages) and by agencies | OpenSEO SERP checks, 14 to 15 Dec | Not a code defect: a new site against established ones, and GrowDev does not claim to be an official partner and must not. See the targets in §6 and the off-page list in `docs/SEO-GEO-AEO.md` §6 |

### Medium

| # | Finding | Evidence | Status |
|---|---|---|---|
| M1 | **Five snippets too long.** Four French meta descriptions over 160 characters (home 162, `/odoo/` 162, `/websites/` 165, `/en/websites/` 163) and one title over 60 (Arabic Planifixator, 63). Google cuts them | OpenSEO audit, the only five issues it reported | **Fixed:** rewritten to 156, 158, 159, 159 and 60 characters. The checker's limits were tightened from 65/165 to 60/160 so it cannot happen again |
| M2 | **Brand-name collisions.** "GrowDev" is also an accounting firm (`cabinet-growdev.com`), `growdev.net`, `growdev.com.br` and others. One unattributed result, "GrowDev Solutions ¦ Tunis", shows an Odoo and websites description: very likely GrowDev's own profile, but the domain was not shown | SERP check on "GrowDev" | **Owner action:** confirm what "GrowDev Solutions ¦ Tunis" is; use one name everywhere (§7, A3) |
| M3 | **Arabic layout shift.** On three Arabic pages (`/ar/`, `/ar/legal/`, `/ar/websites/`) mobile CLS is 0.033 to 0.048 when the Arabic font replaces the fallback. Below Google's 0.1 "good" limit, so no ranking risk; it is `docs/HANDOVER.md` task 12 | Lighthouse, mobile | **Investigated, not fixed.** Preloading the 600 weight was tested with a simulated 700 ms font delay and changed nothing (CLS 0.003 to 0.022 with and without): the cause is the font swap itself. Options in §8 |
| M4 | **Browser cache lifetime is 10 minutes** for fonts, stylesheet, scripts and images. Repeat visitors re-download them | Lighthouse "efficient cache policy" | **Platform limit:** GitHub Pages fixes it. Only a CDN in front (for example Cloudflare, free) changes it, and would also allow HSTS and other headers. Owner decision (§8) |
| M5 | **Four mobile Lighthouse scores below 100:** `/ar/products/` 72, `/contact/` 79, `/ar/websites/` 90, `/ar/planifixator/` 99. The flagged item is "minimise main-thread work", which scores 100 on pages with the same scripts | Lighthouse, mobile | Looks like lab variance, not a defect; **re-measure on PageSpeed Insights** (§7, A5). Nothing changed |

### Low

| # | Finding | Status |
|---|---|---|
| L1 | Render-blocking stylesheet, about 150 ms on mobile Lighthouse | Not changed: removing it would mean inlining or splitting the stylesheet; the gain is small |
| L2 | `docs/SEO-GEO-AEO.md` was a November snapshot with limits that no longer matched the checker | **Refreshed** (header, limits, live findings) |
| L3 | Dependabot pull request #1 (`actions/checkout` v6 to v7) open since 25 Nov | Owner action: `docs/HANDOVER.md` task 14 |
| L4 | The checker accepted "Aucun traceur" with a capital letter in a page that had gone on to name a tracker | **Fixed** (found by this audit's own negative tests) |

### Information

- **Sentry:** nothing to monitor. The site has no backend and none of its scripts makes a network call. Not added; reasons in §5.
- The Search Console and Google Analytics integrations of OpenSEO were not connected, so `inspect_urls`, search performance and the GA reports are unavailable until the owner connects them. Google Analytics is **not** recommended for this site (cookies, a third party); Umami replaces it.

## 4. What was changed

| Change | Why | Files |
|---|---|---|
| Visit statistics: self-hosted Umami, cookieless, Do Not Track respected, no search string or hash, only on `growdev.tn`, click events as HTML attributes, off while `analytics.umami` is empty; the build refuses any address that is not a subdomain of the site's domain | H3 and the owner's decision of 14 Dec | `tools/analytics.mjs` (new), `tools/build.mjs`, `src/site.json`, `src/partials/head.html`, `final.html`, `footer.html`, `src/contact.template.html`, `src/i18n/*.json` (six paired texts each) |
| Legal text and footer line that switch with the setting ("no tracker" is only said while it is true) | A privacy page that is wrong is worse than none | `src/i18n/*.json`, `tools/check.mjs` |
| Snippets shortened to the new limits | M1 | `src/i18n/fr.json`, `en.json`, `ar.json` |
| Checker: exact CSP comparison on every page; exact script attributes; events present or absent as the setting says; wording follows the setting; title 60 and description 160 | Guard rails for the above | `tools/check.mjs` |
| Live check: new "Visit statistics" block (off: nothing live carries the script and the legal page does not name Umami; on: all three home pages carry it with the configured address and id, the legal page names Umami, and the script answers 200 as JavaScript) | A stopped statistics server would otherwise fail silently | `tools/verify-launch.sh` |
| Documentation | | `CLAUDE.md` (new), `docs/ANALYTICS.md` (new), `docs/SEO-AUDIT.md` (this file), `docs/SEO-GEO-AEO.md`, `docs/ARCHITECTURE.md`, `docs/HANDOVER.md`, `README.md` |

**Not changed on purpose:** design, any visible content other than the five snippets, the CSP while the statistics are off, prices, claims about partners or clients, `theme.js`, the preload list, the robots policy.

## 5. Analytics, Search Console, Sentry

**Umami.** Built and tested, not live. No Umami figure appears anywhere in this repository because none exists. Setup, privacy design and the monthly reading routine: `docs/ANALYTICS.md`. Core Web Vitals and JavaScript error capture (`data-performance`, `data-errors`) were **not** enabled: Umami's documentation does not say whether they load another script (this site's CSP would block it) and both would change what the legal page must say.

**Search Console.** Nothing to report: not connected. Connect it in OpenSEO at the project's *Search performance* page (<https://app.openseo.so/p/dbe48604-5587-44b2-a89c-10bc784f0101/search-performance>), and verify a *Domain* property for `growdev.tn` with a TXT record in the OVH zone if it does not exist yet (`docs/DEPLOY.md`). The first useful reading comes two to four weeks after indexing. The workflow is in `CLAUDE.md`.

**Sentry.** Connected; organisation `growdev-3m` (EU region) exists and has **zero projects**. Adding the Sentry browser SDK to this site would add a third-party script and request, break the "no third-party request" rule, the CSP and the checker, and receive nothing worth having: pages are static and readable without JavaScript, and the few scripts make no network call and have no state to break. A broken deploy is already caught by the checker (before deploy) and by the live check (after). **Recommendation: do not add Sentry here.** Use it for a project that has a server (IqrarSanté), where its standard setup (errors, tracing and logs together) earns its place.

## 6. SEO, GEO and AEO observations

- **Queries worth a page or a paragraph, from the live results.** "Boutique en ligne Tunisie" is owned by fashion shops (people who want to *buy*); the intent that matches GrowDev is "**créer** une boutique en ligne Tunisie". The head terms with "intégrateur Odoo" belong to official partners; GrowDev's honest opening is the specific one: Odoo for **retail and distribution businesses of 5 to 50 people** in Tunisia, in French **and in Arabic**, with a web shop connected to Odoo. These are hypotheses until Search Console shows real queries.
- **Arabic.** Arabic Odoo queries return partner pages and marketplaces; few Tunisian companies have a real Arabic page. `/ar/` is the cheapest ranking opportunity, and the one that most needs a native reader (`docs/HANDOVER.md`, task 3).
- **Entity.** Make GrowDev one thing everywhere: the same name, address, e-mail, description and website on LinkedIn (company page), GitHub (organisation and repository *About → Website*), Google Business Profile and the profile behind "GrowDev Solutions ¦ Tunis". The company's `sameAs` in the structured data should then list the confirmed ones (`src/site.json`, `profiles`). Whether to add a disambiguating name such as "GrowDev Tunisie" to the structured data (`alternateName`) or to titles is a branding decision for the owner, not made here.
- **AEO.** The answer-first FAQ, the facts block and `llms.txt` are in place. What AI assistants can quote depends on being indexed and mentioned elsewhere: ask the same five questions every quarter and keep the answers (`docs/REAL-WORLD-TESTING.md` §8).
- **Nothing was invented:** no client, review, count, rating, price or partner claim was added, and none may be added to improve a ranking.

## 7. Remaining actions (in order of value)

**Owner actions** (an account, a server, a person's yes):

| # | Action | Why |
|---|---|---|
| A1 | Connect **Search Console** (Domain property, DNS TXT in OVH) to OpenSEO; submit `sitemap.xml`; *Request indexing* for the five main URLs | H1, H2: replaces the old Google snippet and starts real search data |
| A2 | Deploy the **Umami server** (`docs/ANALYTICS.md` §2), then fill `analytics.umami.src` and `websiteId`, update `legal.updated.on` to the go-live date, build, check, push | H3 |
| A3 | Confirm what **"GrowDev Solutions ¦ Tunis"** is; align names across LinkedIn, GitHub and Google Business Profile | M2 |
| A4 | **Native Arabic read** of the new `.on` texts, of the shortened Arabic Planifixator title, and of `legal.*`; legal read of the statistics wording | The legal text is not legal advice |
| A5 | **PageSpeed Insights** on the five main pages (mobile), twice, a day apart | M3, M5: real figures instead of lab variance |
| A6 | Decide on a **CDN** in front of GitHub Pages | M4 |

**Already listed in `docs/HANDOVER.md`** (unchanged): client logo agreements, Planifixator download address, a real phone test, Dependabot, off-page signals.

## 8. Recommendations

1. **First 30 days:** A1, A2, A3. Then do nothing to the copy for four weeks and read the real queries (a monthly routine is in `CLAUDE.md` and `docs/ANALYTICS.md` §7).
2. **Arabic layout shift (M3), if PageSpeed confirms it:** `font-display: optional` for the Arabic fonts (no swap, so no shift, at the price of the first view sometimes keeping the fallback font), or a fallback font whose metrics match IBM Plex Sans Arabic (`size-adjust`, `ascent-override`). Both are a visible-looking change and need the owner's yes; neither was applied.
3. **CDN (M4):** Cloudflare's free plan in front of GitHub Pages gives long cache lifetimes for the versioned assets (their URLs already carry a hash, so a long lifetime is safe) and the response headers GitHub Pages cannot set (HSTS, `frame-ancestors`). It adds a third party in front of the site and changes the privacy wording: decide on purpose.
4. **Content, once a client agrees to be named:** one short case study per client in the three languages: the best source of citations for search and for AI answers, and the proof the site lacks.
5. **Do not buy links, do not claim "official Odoo partner", do not add keywords to the brand name.**

## 9. Evidence of verification

| Check | Result |
|---|---|
| Baseline: build and checker on the unchanged repository, scratch copy | 6,266 checks passed, 1 expected warning |
| After the changes, statistics off (as shipped) | **6,356 checks passed**, same single warning. Built pages differ from the committed ones only in the five snippets and the two `llms` files that quote them (Planifixator pages also differ by the known `media.js?v=` line-ending hash, which is why the archive carries no generated `site/`) |
| After the changes, statistics on (test configuration with a made-up id, never shipped) | 6,571 checks passed, same single warning |
| Guard rails | 25 deliberate breakages, each fails with the intended message (configuration, texts, built pages, in both states) |
| `tools/verify-launch.sh`, served from the built output through a stand-in for `curl` | Off: 251 passed (247 before); on: 255 passed; six failing situations (script 404, served as HTML, server unreachable, live site off while the setting is on, and the reverse) each fail with the right message. **The real run against the live site is for the owner**: the build environment cannot reach `growdev.tn` |
| Not done | Local Lighthouse; PageSpeed Insights; any real browser test of the statistics (no server exists); Arabic native review |

## 10. Files created or modified

Created: `CLAUDE.md`, `docs/ANALYTICS.md`, `docs/SEO-AUDIT.md`, `tools/analytics.mjs`.
Modified: `README.md`, `docs/HANDOVER.md`, `docs/ARCHITECTURE.md`, `docs/SEO-GEO-AEO.md`, `src/site.json`, `src/contact.template.html`, `src/partials/head.html`, `src/partials/final.html`, `src/partials/footer.html`, `src/i18n/fr.json`, `src/i18n/ar.json`, `src/i18n/en.json`, `tools/build.mjs`, `tools/check.mjs`, `tools/verify-launch.sh`.
