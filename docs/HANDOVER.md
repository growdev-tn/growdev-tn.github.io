# Handover: where the project stands (2026-12-07)

Read this first in a new session. Then `README.md` (commands, what to edit) and `docs/ARCHITECTURE.md` (how it is built and why).

## State

- **What the site is.** A trilingual static site (French `/`, Arabic `/ar/` right-to-left, English `/en/`) for **businesses in Tunisia that sell or distribute goods** (5 to 50 people), Odoo first. Two services (**ERP Odoo**, **websites and online shops**, with a link to Odoo as an option), a **Products** page (Planifixator, the only product), a Contact page and a Legal notice. 21 pages (7 × 3 languages) plus `404.html`, generated from `src/` by `tools/build.mjs`. The founder's developer profile and the recruiter door are **gone** from this site (the profile moves to a personal portfolio, a separate project).
- **The home page** is short: one screen that says what GrowDev sells ("Vendez en ligne. Gérez tout au même endroit.") with one button; the two services; **"Follow one order"** (`#commande`: four small pictures, an order going from the shop to Odoo, to the stock and the invoice, to the customer's phone; animated on a wide screen, plain pictures elsewhere); how a project goes (`#methode`); who is behind GrowDev (`#about`, with the photo); six questions (`#faq`); the last call (WhatsApp or e-mail, **no form**).
- **Look.** Flat and light: Manrope, IBM Plex Sans Arabic on the Arabic pages, a green accent, no gradient, no glow, no shadow. A first-time visitor sees the **light** theme (`"defaultTheme": "light"`); the dark theme is behind the sun/moon button, with its wave. **That button and its wave (`theme.js`, 7,727 bytes) were kept exactly as they were, at the owner's explicit request.**
- **Say-nothing rules.** No price anywhere (decision of 25 Nov 2026: the price depends on the client and on the project; a quote follows a first conversation, in DT in Tunisia, in € or $ abroad). "Free" is used only for the **first conversation**. No invented client, review, count or response time. No cookie, no tracker, no third-party request; the only things stored in the browser are `gd-theme` and `gd-lang`, each when the visitor clicks the matching control, and the legal page says exactly that.
- **Clients.** Five logos are in `src/site.json` (Bonayaty, Hijabella, Nutrichem, متجر المسلم, Galerie des Décors), all `"confirmed": false`, so **none is shown**: the first screen carries the first promise ("Un seul interlocuteur") instead. `docs/LOGOS.md`.
- **Checks.** `node tools/build.mjs && node tools/check.mjs` ends with **All checks passed**: 5,982 checks on 7 Dec, one intended warning (Planifixator's download address is still a placeholder, `download.confirmed` is `false`). `bash tools/verify-launch.sh` tests the live site (229 checks against a local copy served as if it were the live site; the real run is for you or for the Live check workflow, because the build environment cannot reach `growdev.tn`).
- **Speed** (measured 7 Dec on the built site, local server with gzip, phone profile: 390 px wide, CPU 4× slower, slow 4G): French home page LCP about 0.7 s, layout shift 0, 60 KB transferred before scrolling (the November design: 1.30 s and about 250 KB). A local server has no network distance: confirm on the live address (open task 12).
- **Address and hosting.** `https://growdev.tn/` (domain, DNS zone and mailbox at OVHcloud; served by GitHub Pages from GitHub Actions). GitHub user `aziz-art`, organization `growdev-tn`, repository `growdev-tn/growdev-tn.github.io`. `url`, `email` and `legacyHosts` in `src/site.json` are the address settings. `robots.txt` blocks the AI training crawlers (`"allowAiTraining": false`) and allows search engines and assistants that answer with live results. `docs/DEPLOY.md`, `docs/INFRA-AUDIT.md`.

## The redesign of December 2026, in four steps

Decided on 1 and 2 Dec after a direction document and the owner's answers (audience, services, WhatsApp and e-mail only, light first, one animation). Each step arrives as its own archive; the owner applies it, runs the build and the checks, and commits himself (`git log` shows which steps are in).

| Step | Date | What it did |
|---|---|---|
| 1. Base and home | 3 Dec | New stylesheet and tokens (two themes, same names), Manrope, flat surfaces, solid header, phone bar (WhatsApp and quote), home in seven blocks, the client-logo rule (`confirmed`), new 404 page; deleted the old scripts (simulator, carousel, project builder, hero chart), the 14 technology logos and a font |
| 2. Pages | 5 Dec | Odoo, Websites, Products, Contact and Legal in three languages; pages declared in `"pages"` of `src/site.json`, one template per kind; structured data per page type; per-page checks; live at commit `4f32196` |
| 3. The order story | 6 Dec | `story.js`: a pinned stage that follows the order while the page scrolls (window at least 1024 × 600 px, no reduced motion); the same four pictures stay plain HTML everywhere else; 55 new checks, each rule broken on purpose to see it caught |
| 4. Clean-up and handover | 7 Dec | Share images redrawn: 15, one per page type and language, **read from the built pages** (`tools/hero-text.cjs`), each stamped with what it says; pages point at their own image and alt text; the checker warns about unused fonts, unused share images and images made from old words; the Sora and IBM Plex Mono fonts deleted; the live check also fetches every page's share image; search titles reviewed (no change needed); README and docs rewritten |

The old single-page site (hero chart, project builder, simulator, situation guide, technical profile, technology logos, clients carousel) is described in the documents marked *snapshot* in the README. Git history has the code.

## Open tasks

**Needs you (a decision, a person's yes, or a file)**

1. **Client agreements.** Ask each of the five clients for a written yes to show their logo, and for an SVG or a file of at least 400 px (four of the five are under 400 px). Then set `"confirmed": true` and rebuild (`docs/LOGOS.md`).
2. **Legal text.** Have `legal.*` read by someone competent (it is not legal advice). If GrowDev is registered, fill `legal.registration`, `legal.taxId` and `legal.address` in `src/site.json`: each line appears on the page only when its field is filled. Confirm the English labels "Responsible for publication" and "Tax identification number".
3. **Arabic.** A native reader should read `src/i18n/ar.json`, above all the new pages (`odoo.*`, `web.*`, `products.*`, `cpage.*`, `legal.*`, `mock.*` and the home blocks). Confirm the spelling of the founder's name, «محمد عزيز الشايبي» (`trust.name`).
4. **The Odoo "diagnostic" block** (`#diagnostic`) mentions an optional monthly follow-up: confirm it. No price, and "free" stays reserved for the first conversation. Before offering the paid assessment to a real client: a written confidentiality agreement (their data goes to an AI tool), and check your employment contract. A page of its own only after a **first measured case**; "5 minutes instead of an hour" only if measured.
5. **A better photo** of the founder (`founder.webp` is 400 × 400 and the face is small in the frame).
6. **WhatsApp.** Confirm that the number in `src/site.json` ("whatsapp") is on WhatsApp, or empty it and rebuild: every WhatsApp button disappears.
7. **English wording:** the Odoo page says "safe copies of your data" where the home FAQ says "backups". Pick one.
8. **Planifixator** (`docs/PLANIFIXATOR.md` §8): where the file is published (`download.confirmed`), price and licence, the Arabic review, the "planned" claim. The GitHub kit (`planifixator-github-kit/`, outside this repository) is applied with `apply-kit.ps1`; decide the licence first.

**To look at, on the live site and on real devices**

9. **After each push** the *Live check* workflow runs `bash tools/verify-launch.sh` by itself (Actions tab; green means every line is `ok`). Run it by hand only to read the details. If not done yet, do the launch checklist of `docs/SEO-GEO-AEO.md` §3 (Search Console as a *Domain* property, Bing, Rich Results test).
10. **A real phone** (an iPhone in Safari and an Android phone), light and dark, the sun/moon button, the menu, the phone bar, and the four stacked order pictures. Everything so far was seen in headless Chromium only.
11. **A real computer, and an older one,** for the animated order story: only your eyes can say whether the scroll is smooth. If it stutters on a weak machine, say so; the fix is to raise `MIN_W` and `MIN_H` (in `story.js` and in the one media query of `styles.css`, together).
12. **Lighthouse / PageSpeed** on the live address (the numbers in `docs/ARCHITECTURE.md` §4 come from a local server).
13. **AI assistants.** Two to four weeks after the pages are indexed, ask a few assistants who builds Odoo ERP or online shops in Tunisia, and compare what they say with `llms.txt` (`docs/REAL-WORLD-TESTING.md` §8, already updated for the new site).
14. **Dependabot.** Pull request #1 only raises `actions/checkout` from v6 to v7 (status unknown since 25 Nov; `pages.yml` and `live-check.yml` still say v6). Open it, check that the checks are green, merge, then `git pull` before the next push.

**Domain, mail and search (last known: DNS, GitHub verification, custom domain and HTTPS enforcement done on 24 Nov)**

15. Send a test mail in both directions and read SPF, DKIM and DMARC in the received message (`docs/REAL-WORLD-TESTING.md` §7); add the site to Search Console (Domain property) and Bing and submit the sitemap; decide whether to keep forwarding `contact@werchti.tn` (6 to 12 months is reasonable); check the domain's renewal date and turn on automatic renewal. **Never delete OVH's free hosting: it holds the mailbox.** Re-run the infrastructure audit on the live domain (`docs/INFRA-AUDIT.md` lists what could not be measured before the switch).
16. On the repository page on GitHub, set *About → Website* to `https://growdev.tn`. A minute, and it gives search engines a second trusted link.
17. **Off-page signals** matter more than anything in the code now (`docs/SEO-GEO-AEO.md` §6): Google Business Profile, a LinkedIn company page, and a "Site by GrowDev" credit link in the footers of client sites, each with the client's permission.

## Questions for the owner

- Official Odoo partner? (Nothing in the copy claims it.)
- Case studies: which projects may be named (Werchti, IqrarSanté, the clients above)? A line per client saying what GrowDev did, once they agree?
- A phone number shown for calls? The WhatsApp number is used only as a button link; it is not printed.
- Is the paid assessment (an entry offer inside the method, not a third service) still the plan, and in which words?

## Rules and gotchas

- **Edit `src/` and the hand-written files in `site/assets/` only.** Pages, `dict-*.js`, sitemap, robots and the `llms` files are generated. Build and check after every change. The owner commits and pushes; an assistant prepares an archive and the commands, and never commits or pushes for him.
- **Asset versions.** Every local stylesheet, script and image URL ends in `?v=` and a hash of the file's raw bytes. After editing any of them, run the build (the check says "carries the version … but the file now hashes to …" otherwise). **Line endings count:** the owner's `site/assets/js/media.js` has Windows line endings (hash `556706d1`, which the committed Planifixator pages carry) while a Linux checkout hashes the same file differently. The CI rebuilds before it checks, so both pass. Do not "fix" the hash by hand; if you re-save the file with Unix line endings, rebuild and commit the three Planifixator pages. A `.gitattributes` line `* text=auto eol=lf` would end the difference for good (optional).
- **Dates.** The sitemap's `lastmod` comes from `git log`. The Docker image has no `git`, so a local build writes today's date instead; the CI has the history. This changes nothing else.
- **Colours: tokens only.** Never write a colour straight into a rule. Every token has a value in both themes (`:root` is dark, `:root[data-theme="light"]` is light); text colours must reach 4.5:1 and graphics 3:1 on every surface, which the checker computes.
- **Flat design.** No gradient, glow or shadow (the toggle's tooltip is the one exception, `--pop-shadow`); spacing from 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px; the type scale of the stylesheet's header comment; one easing curve, `var(--ease)`, over .5 s for movement and .3 s for colour and opacity. The checker enforces all of it.
- **`theme.js` stays as it is,** and `boot.js` stays a plain script in `<head>` without `defer`, or the page flashes the wrong theme before settling.
- **Never put `backdrop-filter`, `filter` or `transform` on `.site-header`.** It hosts the fixed mobile menu; any of them shrinks the open menu to a strip once the page is scrolled (found on an iPhone, 15 Nov). The checker enforces it.
- **The order story.** Its window size (1024 × 600 px) is written in `story.js` and in one media query of `styles.css`; the checker compares them. All of the moving version's rules live inside that one query. The script writes no text (it copies the four pictures, so the three languages come along) and the stage is `aria-hidden`.
- **No price** (the `AMOUNT` rule in `tools/check.mjs`): an amount of money anywhere, a `price*` key in the structured data or an `offers` property on a page fails the build. Naming a currency without an amount ("quote in DT, in € or $") is fine. To ever publish a price, change that rule on purpose and the documents that rely on it.
- **Plain words** where a visitor who does not work in IT reads first: the checker fails the jargon words (ERP, API, CRM, SaaS, workflow, stack…) in the hero lead, `#commande`, `#methode` and the contact text. FAQ answers open with a sentence that answers on its own (a search snippet or `llms.txt` quotes only that).
- **Storage.** If a script ever needs another stored key, update the legal page in the same change: the checker compares what the scripts store with what the legal page says.
- **Share images** are made on the developer machine only (Playwright), in three steps: build, `npm run og`, build again. Each JPEG records the first-screen words it was made from; the checker warns when a page's words changed afterwards. Contact and Legal use the home image.
- **The e-mail address** is written in `src/site.json` and, as plain text, in `src/partials/final.html`, `src/partials/footer.html`, `src/contact.template.html` and `site/404.html`. The check names any file that disagrees.
- **Placeholders.** `{{name}}` in a template must exist in `tools/build.mjs`, or the build fails. `data-i18n` replaces text up to the first closing tag of the same name, so keep it on elements without children of the same name.
- **Images** with `width` and `height` attributes need `height:auto` in any rule that sets their width, or they stretch. The checker enforces it.
- **`site/404.html`** uses absolute paths: it works at the root of a host, which is where the site lives.
- **The CSP is a `<meta>` tag** (GitHub Pages cannot set headers). A few inline `style="--d:N"` attributes (animation delays; 12 on the French home page) keep `style-src 'unsafe-inline'`; scripts are strict.
- **`tools/verify-launch.sh`** reads `src/site.json` and `site/`; `live-check.yml` finds the deploy workflow by its `name:` and the checker fails if the two names differ.
- **Open the finished site on a real phone** after every layout change. A desktop browser has missed real defects before.
