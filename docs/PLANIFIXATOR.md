# Planifixator on the site (product pages)

| | |
|---|---|
| **What** | Planifixator v1.3.1 (focus and movement-break timer for Windows 11, repository `aziz-art/Planifixator`) shown as GrowDev's first product: a card on the home page ("Our products") and one page per language |
| **Pages** | `/planifixator/` (fr), `/ar/planifixator/`, `/en/planifixator/` |
| **Added** | 26 to 30 Nov 2026. Since the redesign of December 2026 (step 2, 5 Dec) the product has its place on the **Products page** (`/products/`) and in the header menu; the home page no longer has a product section |
| **Status** | Live on `growdev.tn`. The questions at the end are still open: none blocks the build, two decide the wording |
| **Companion files** | `docs/PLANIFIXATOR-MARKETING.md` (the GitHub and star plan), `docs/SEO-GEO-AEO.md`, `docs/CREATIVE-BRIEF.md` |

## 1. What a visitor sees

- **Products page** (`/products/`, `/ar/products/`, `/en/products/`): Planifixator is the only product for now. Its card shows the name, one line, three points, a button to the product page and a second to the Contact page; below it, the offer of a custom tool. "Products" is a link in the header and the footer. The product page has a three-level breadcrumb (Home, Products, Planifixator).
- **Product page:** the hero (headline, one line, the animation, a "Download" button that scrolls to `#telecharger`), how it works in four steps, why it is different, the features, who it is for, the nine routines, screenshots (Routine, Appearance, Messages, General) and the tray menu, a FAQ (including the Windows security warning), the download block with the requirements, and a closing door to a custom tool from GrowDev (`#contact`, `#svc-web`, `#svc-auto`).
- **Arabic:** the product name stays in Latin letters (`lang="en"`), the page is right-to-left like the rest of the site.
- **No price, no "free", no licence, no rating, no user or download count, no testimonial, no health promise.** The checker fails the build if any of them appears.

## 2. Where things live

| What | Where |
|---|---|
| The facts of the product (name, slug, version, OS, UI languages, download address, media, screenshots, tray menu, the nine presets) | `"products"` in `src/site.json` |
| The text, in three languages | the `plx.*` keys in `src/i18n/{fr,ar,en}.json` (120 per language, same keys everywhere); `prod.*` for the card on the Products page; `bc.*` for the breadcrumb |
| The page structure | `src/product.template.html` |
| The shared parts (head, header, icons, footer, last call, phone bar) | `src/partials/{head,header,icons,footer,final,quick}.html` (used by every page) |
| The card on the Products page | `productCards` in `tools/build.mjs` (filled from `src/site.json`) and `src/products.template.html` |
| Structured data, sitemap, `llms.txt` | `tools/seo.mjs` (`productJsonLd`, the product groups in the sitemap, the product sections in `llms*.txt`) |
| Pictures and video | `site/assets/img/planifixator/` (poster, four settings screens, tray menu), `site/assets/media/planifixator.{webm,mp4}` |
| The video's start/pause logic | `site/assets/js/media.js` |
| Share images | `site/assets/img/og-planifixator-{fr,ar,en}.jpg` (the product's poster, its heading, the first sentence of its lead and its facts, all read from the built page), made by `tools/make-og.cjs` from `tools/og.html` (`npm run og`, developer machine only; README, "Share images"). The Products page has its own image too, `og-products-{fr,ar,en}.jpg`, which shows the same poster |
| The look | the product block in `site/assets/css/styles.css`, before the `prefers-reduced-motion` rule |
| The checks | the "products" block of `tools/check.mjs`; the live checks of `tools/verify-launch.sh` ("Products") |

## 3. Rules built into the page

- **Media.** The video loops, is muted, has a poster, and starts from JavaScript (there is no `autoplay` attribute and `preload` is `none`), so a visitor with reduced-motion settings or without JavaScript sees the poster only. A Pause/Play button is always present (WCAG 2.2.2).
- **One real download link.** The hero button goes to `#telecharger`; the block there holds the only link that downloads. Its address is `download.url` in `src/site.json`.
- **Structured data.** A `SoftwareApplication` and a `BreadcrumbList`. No `offers` (no price), no `aggregateRating`, no review. `downloadUrl` appears only when `download.confirmed` is `true`.
- **Privacy.** No cookie, tracker, font or script from another site. The page uses the same content-security policy as the rest.
- **WhatsApp.** The number (`whatsapp` in `src/site.json`) appears only as the link of the WhatsApp buttons (the phone bar, the last call, the Contact page); it is never printed as text or put in structured data.

## 4. Confirming the download address

Today `download.url` is `https://github.com/aziz-art/Planifixator` (the repository page) and `download.confirmed` is `false`. The checker prints one warning for it and the JSON-LD has no `downloadUrl`.

1. Publish the release (the kit's `apply-kit.ps1` does it): `https://github.com/aziz-art/Planifixator/releases/latest` is the recommended address, because the release carries the ZIP built from the tested files and its SHA-256.
2. In `src/site.json`, set `"url"` to the address you chose and `"confirmed": true`.
3. `node tools/build.mjs && node tools/check.mjs`. The warning disappears and `downloadUrl` appears in the JSON-LD of the three pages.

## 5. When the price and the licence are decided

Until then the product copy contains neither. To say "free", a price, a licence, "open source" or "premium", all of this changes together, and only once it is true:

1. The text: `plx.*` keys in the three dictionaries (the hero line, the download block, and a FAQ question if you want one: "Is it free?").
2. The word guard `PRICE_WORDS` and its two uses in `tools/check.mjs` (the "no question about price" rule on the FAQ and the `bad(PRICE_WORDS…)` rule on the copy). Remove or narrow them in the same change.
3. The structured data: add `offers` in `productJsonLd` (`tools/seo.mjs`), and remove the rule that forbids it in `tools/check.mjs` ("SoftwareApplication has offers").
4. The repository: the README's "License" section and, if there is a licence, the `LICENSE` file (see `docs/PLANIFIXATOR-MARKETING.md` §8 for the options).

Keep the site and the repository saying the same thing.

## 6. Changing the version, or adding a second product

- **New version of Planifixator:** change `"version"` in `src/site.json` (it feeds the page, the JSON-LD and `llms.txt`). One sentence is typed by hand in the three dictionaries and does not follow it: `plx.shots.lead` ("Screenshots of version 1.3.1"). Change it with the version, and replace the screenshots only if the settings window changed.
- **A second product:** add an entry to `"products"` in `src/site.json` (a new `id`, `dict` and `slug`), add its `<dict>.*` keys to the three dictionaries (the build lists what is missing), add its pictures under `site/assets/img/<id>/` and its media under `site/assets/media/`, make its share images with `npm run og` (build, `npm run og`, build again), and run the build and the checks. Its card on the Products page, the sitemap, `llms.txt` and the live checks pick it up by themselves. Note that the Products page's own share image shows the poster of the **first** product in the list.

## 7. What the checker enforces (products)

Per product and language: title 20 to 65 characters and description 70 to 165, unique across pages; canonical, `hreflang` group and `x-default`; Open Graph and Twitter tags, share image 1200 x 630 JPEG; JSON-LD graph (`SoftwareApplication`, `BreadcrumbList`, no `offers`); one `h1`, heading order; every image with `alt`, `width`, `height`; the video rules above; no `autoplay`; one download link and no other; FAQ answers that open with a sentence that answers on its own; the price, licence, health, rating and count guards; size budgets (HTML 45, CSS 22, JS 30 KB gzipped); the three dictionaries with the same keys; sitemap and `llms.txt` entries. On 30 Nov 2026 `node tools/check.mjs` ran 5,625 checks and ended with **All checks passed**, with one intended warning (the download address is still a placeholder). The product rules were tested with deliberate breakages; each was caught.

## 8. Questions still open

Everything below has a default that keeps the site true and publishable. Change it only when you decide.

| # | Question | What the site does until you answer |
|---|---|---|
| 1 | **Where is the file published, and how does the visitor download it?** (GitHub Release recommended; also decides the file name) | The button leads to the repository page. `download.confirmed` is `false` (section 4) |
| 2 | **Price and licence.** Free, paid, or something else? Which licence, or none? | The site says neither. No `offers` in the JSON-LD. The README says "No license file is included yet" (section 5 and `docs/PLANIFIXATOR-MARKETING.md` §8) |
| 3 | **Menu label and addresses.** "Products" / "Produits" / «المنتجات», and the slug `planifixator` | The label is "Products" in each language; the address is `/planifixator/` in French and `/<lang>/planifixator/` in the others |
| 4 | **Pictures and the mascot.** The four settings screenshots and the tray menu are used as supplied; the animated mascot is the hero picture and the card picture. The tray-icons screenshot was left out because it shows other vendors' icons | Used as supplied. Say if you want another picture or a different crop |
| 5 | **Arabic review.** A native reader should read `plx.*` in `src/i18n/ar.json`, including the Windows security-warning button names and the sentence saying that French and Arabic interfaces are planned | Written, not reviewed |
| 6 | **The "planned" claim.** The site and the README say French and Arabic interfaces are planned. Is that still true, and do you want a date or no date? | "Planned", no date |
| 7 | ~~The About paragraph on the home page~~ | Settled by the redesign of December 2026: the home page has no product section and its About block names no project; Planifixator is on the Products page |

Things this work could not do, and should be done once on your side:

- Install the release ZIP on a clean Windows 11 user account and read the page and the README as a stranger would.
- Look at the three product pages on a real phone, in both themes.
- Run `apply-kit.ps1` for the first time on Windows: it was checked for logic on a scratch clone, but not run in PowerShell here.
