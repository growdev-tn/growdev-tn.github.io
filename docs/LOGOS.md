# Client logos

The only logos on the site are those of **clients who agreed to be shown**. They sit in one row under the main button of the home page's first screen, below a short line ("Ils nous font confiance", "Trusted by", «يثق بنا»). No other page shows them. Logos of technologies (Odoo, WordPress, Python…) existed until the redesign of December 2026 and were removed with the old technical profile, the marquee and the service tags; see "What is not here" at the end.

## The rule that matters

**A logo goes live only when the client has said yes, in writing** (a message is enough; keep it). For work delivered through an employer, the employer must agree too. This is what `"confirmed"` records in `src/site.json`:

- `"confirmed": false` (Bonayaty today): the logo is **not** in the page, **not** in `llms.txt`, **not** in `llms-full.txt`. The first screen shows the first promise in text instead ("Un seul interlocuteur…", `p1.t` and `p1.p`, class `.proof--promise`).
- `"confirmed": true`: the logo appears, in the order of the list, and the name goes into `llms.txt` and `llms-full.txt`.

The build and the checker cannot know whether a client agreed. They only make sure nothing is shown while the answer is `false`.

## Where things are

| What | Where |
|---|---|
| The list | `"clients"` in `src/site.json`: `{ "name", "logo", "confirmed", "lang"? }`, in display order |
| The files | `site/assets/img/clients/` (WebP, PNG, JPEG or SVG) |
| The row under the button | `tools/build.mjs` (search for `heroProof`), the line above it is `hero.proof` in the three dictionaries |
| The text shown while nobody is confirmed | `p1.t` and `p1.p` in the dictionaries |
| The look | `.proof`, `.logos` and `.client` in `site/assets/css/styles.css` (block "Home: 1. first screen") |
| The checks | `tools/check.mjs`: "clients (the logo wall)", the first-screen block of the per-page checks, and "client logos" in the theme section |

Today's six: Hijabella, Nutrichem, متجر المسلم (`"lang": "ar"`), Galerie des Décors (`"lang": "fr"`) and Aratex (added 18 Dec) are `confirmed: true` since the owner said on 18 Dec that all five agreed in writing; Bonayaty stays `confirmed: false`, and so does MCS (added 19 Dec, written yes not yet received). The smallest file is 238 px on its long side and four of the five are under 400 px, so on a high-density phone they look a little soft: **ask each client for an SVG, or at least 400 px**, when you ask for the agreement.

## Showing a logo that is already in the list

1. Get the client's written agreement.
2. In `src/site.json`, change that client to `"confirmed": true`.
3. `node tools/build.mjs`, then `node tools/check.mjs`. When the first logo is confirmed, the promise line disappears and the row of logos takes its place. Look at the home page in the three languages, in both themes, at 390 px and 1440 px.
The share images do not show the logos or the promise line, so they need no new run.

To take a logo down, set `"confirmed": false` and rebuild.

## Adding a new client

1. Put the logo in `site/assets/img/clients/` (lower case, no spaces; WebP is best: lossless for flat artwork, high-quality lossy otherwise; at most 40 KB).
2. Add one line to `"clients"`: `{ "name": "Acme", "logo": "acme.webp", "confirmed": false }`. Add `"lang": "ar"` (or `"fr"`, `"en"`) when the name is written in a language that is not the page's, so a screen reader pronounces it correctly. The build writes `lang` only on the pages in another language, and the checker fails an Arabic name without `"lang": "ar"`.
3. Build and check. Switch it to `true` only after step 1 of the section above.

Check a new logo's edges: the Bonayaty file once had its drop shadow cut by the bottom edge, which shows as a hard line on a white plate, so its last rows were faded to white.

## How a logo is drawn

- The build opens every logo and writes its **real** `width` and `height` (`tools/imgsize.mjs`: PNG, JPEG, WebP, GIF and SVG, no dependency) and ends its URL with `?v=` and a hash of the file. **Never type these by hand.**
- `alt` is the client's name. The logo is not a link (no extra tab stop). It is on the first screen, so it is `decoding="async"` and never `loading="lazy"`.
- **A white plate in both themes.** The files have white backgrounds and some drawings are dark, so each logo sits on a plate (`--logo-plate`, `#fff` in both token blocks): 56 px high, 8 px radius, a 1 px border (`--line-2`), the picture fitted inside with `object-fit: contain`, so a logo of any shape is neither stretched nor cropped. The plates are a grid of at least 96 px each, 8 px apart.
- **Never recolour a logo**: no `filter`, blend mode or `opacity`, not even to suit the dark theme.

## What the checker enforces

The home page's row equals the confirmed clients of `src/site.json` (same number, same order, `alt` = name, file in `assets/img/clients/`, `width` and `height` equal to the real file, version up to date, right `lang`); with no confirmed client there is no logo and the promise line is present. In `src/site.json`: `"confirmed"` is a true or false on every client, no two clients share a name or a file, an Arabic name carries `"lang": "ar"`. Each logo is at most 40 KB (a warning under 200 px on the long side). A file that no client uses is reported as a warning. In `styles.css`: `--logo-plate` is `#fff` in both themes, `.client` uses it, `.client img` keeps `object-fit: contain` and has no filter, blend mode or opacity. `llms.txt` lists only the confirmed clients.

## What is not here

The fourteen technology logos (`site/assets/img/tech/`, the `data-logo` attribute, the footer credit line `foot.logos`) were deleted in the redesign, with the checks that went with them. If technology logos ever come back, read the previous version of this file first (`git log -- docs/LOGOS.md`): it records the licences (most are CC0 from Simple Icons; the Git logo is CC BY 3.0 and needs its author's name in the footer; the JavaScript logo is MIT) and the trademark note (a logo says GrowDev *works with* a tool, never that it is endorsed by or partnered with its owner).
