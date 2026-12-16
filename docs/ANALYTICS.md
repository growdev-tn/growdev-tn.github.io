# Visit statistics: Umami, self-hosted, no cookie

**Status (15 Dec 2026): built, tested, switched OFF.** The owner decided on 14 Dec 2026 to count visits with a self-hosted, cookieless Umami. The site is ready for it, but `analytics.umami` in `src/site.json` is empty until the server exists, so **today nothing is measured and the built pages are byte for byte what they were before** (apart from the other fixes of `docs/SEO-AUDIT.md`). No figure in this repository comes from Umami: there is no data yet, and none may be invented.

Details about Umami itself (image name, variables, attributes) were read on docs.umami.is on 14 Dec 2026. Versions move: re-read <https://docs.umami.is/docs/install> before you install.

## 1. Why this way

| Choice | Reason |
|---|---|
| **Self-hosted**, on a subdomain of `growdev.tn` (for example `stats.growdev.tn`) | The site's promise is "no third-party request". A subdomain of the site's own domain is the site's own server: the visitor's browser talks to GrowDev, nobody else. The build **refuses** any address that is not a subdomain of the site's domain (Umami Cloud, Google Analytics and look-alike hosts all fail) |
| **No cookie, nothing stored in the browser** | Umami's documented design. The scripts' allowed storage keys stay `gd-theme` and `gd-lang`; the checker still fails any other key |
| **Do Not Track respected** (`data-do-not-track="true"`) | A visitor whose browser says "do not track" is not counted |
| **No search string, no `#hash`** (`data-exclude-search`, `data-exclude-hash`) | Less to store, nothing personal that could be in a link |
| **Only `growdev.tn`** (`data-domains`) | A local preview, a `github.io` copy or a copied page never records |
| **Events written as HTML attributes** (`data-umami-event`) | No JavaScript of ours: the site's "pages readable without JS, no network call in our scripts" rules are unchanged |
| **Off until configured** | The site, the checker and the legal page stay true in both states: the legal text and the footer line switch with the setting (§6) |

What a visit records (Umami's standard fields): the page, the referrer, the browser, the system, the screen size class, the country, the language, and a session identifier that Umami computes from the address and the browser with a salt (as Umami documents it, the address itself is not kept: confirm on its privacy page for the version you install). Plus the two click events of §4. **Not recorded:** a name, an e-mail address, a phone number, anything typed (there is no form), a cookie.

## 2. Switch it on (in this order)

Do the server first. A page that names a script which does not answer is harmless to the visitor but records nothing, and the live check (`tools/verify-launch.sh`) fails until it answers.

1. **A server.** Any small Linux machine with Docker and a public address (a VPS; **not** the OVH free web hosting, which holds the mailbox). Open ports 80 and 443 only.
2. **DNS (OVH zone of `growdev.tn`).** An `A` record `stats` pointing to the server's address (and `AAAA` if it has IPv6). Wait until `stats.growdev.tn` resolves.
3. **Umami and its database** (§3), behind a reverse proxy that serves HTTPS on `stats.growdev.tn`.
4. **First login** at `https://stats.growdev.tn/`: user `admin`, password `umami`. Umami (since v3.5.0) makes you replace that password straight away. Do it, and store the new one in your password manager.
5. **Settings → Websites → Add website.** Name `GrowDev`, domain `growdev.tn`. Open it and copy the **Website ID** (a UUID).
6. **Check the script answers:** `https://stats.growdev.tn/script.js` must load as JavaScript.
7. **In the repository, edit `src/site.json`:**

   ```json
   "analytics": { "umami": { "src": "https://stats.growdev.tn/script.js", "websiteId": "<the UUID from step 5>" } },
   ```

   Both fields, or neither: the build stops if only one is filled, if the address is not `https://`, has a port, a query or a hash, is not a subdomain of the site's domain, or if the id is not a UUID. Never type a made-up id.
8. **Update the date of the legal text.** `legal.updated.on` in the three dictionaries says "15 décembre 2026" / "15 December 2026" / «15 ديسمبر 2026»: change it to the day you actually push.
9. **Build and check** (Docker running, project folder):

   ```powershell
   docker run --rm -v "${PWD}:/app" -w /app node:22-alpine node tools/build.mjs
   ```
   ```powershell
   docker run --rm -v "${PWD}:/app" -w /app node:22-alpine node tools/check.mjs
   ```

   The checker now also requires, on every page but `404.html`: the script once, in `<head>`, with exactly the attributes `tools/analytics.mjs` writes; the exact CSP (§5); the click attributes on every WhatsApp and e-mail link; and the legal page naming Umami and the address. It fails if any sentence still says "no tracker".
10. **Push (you, not an assistant).** Wait for the green deploy, then `bash tools/verify-launch.sh`: the "Visit statistics" block must be all `ok`, including "the statistics script answers 200 as JavaScript".
11. **Test it like a visitor:**
    - Open `https://growdev.tn/` in a normal window (not a private one with Do Not Track on). In Umami, **Realtime** shows one visit within a few seconds.
    - DevTools → Application → **Cookies:** none for `growdev.tn` and none for `stats.growdev.tn`. DevTools → Network: one `POST` to `…/api/send`, status 200.
    - Click a WhatsApp button: the event `whatsapp-click` appears in Realtime/Events with its `place`.
    - Turn on Do Not Track in the browser and reload: no new visit.
    - Open `https://www.growdev.tn/` or a local copy: no visit (the `data-domains` filter).

## 3. The server

Reference: Umami's own `docker-compose.yml` in its repository. The skeleton below is the same idea; if the two differ, follow theirs.

```yaml
services:
  umami:
    image: docker.umami.is/umami-software/umami:latest   # once it works, pin a version tag and update on purpose
    restart: unless-stopped
    ports: ["127.0.0.1:3000:3000"]                        # only the reverse proxy reaches it
    environment:
      DATABASE_URL: postgresql://umami:${DB_PASSWORD}@db:5432/umami
      APP_SECRET: ${APP_SECRET}                           # required; openssl rand -hex 32. Changing it signs everyone out
      DISABLE_TELEMETRY: "1"                              # Umami's own usage reports to its authors: off
      IGNORE_IP: ""                                       # your own addresses, comma-separated, so you do not count yourself
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17-alpine                             # Umami needs PostgreSQL 12.14 or newer; keep a supported major version
    restart: unless-stopped
    environment:
      POSTGRES_DB: umami
      POSTGRES_USER: umami
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes: ["umami-db:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U umami -d umami"]
      interval: 5s
      timeout: 5s
      retries: 5
volumes:
  umami-db:
```

A `.env` file next to it holds `APP_SECRET` and `DB_PASSWORD` (never commit it; this repository never holds either).

Reverse proxy with automatic certificates, Caddy for example (`/etc/caddy/Caddyfile`):

```
stats.growdev.tn {
    reverse_proxy 127.0.0.1:3000
}
```

Nginx with Let's Encrypt works equally. HTTPS is not optional: the site is HTTPS and its CSP only allows the exact `https://` origin.

**Keep it alive:** a daily `pg_dump` of the database kept off the server, an update routine (read the release notes, change the tag, `docker compose pull && docker compose up -d`), and Umami's page in your uptime watch. The live check fails if the script stops answering, but only after a deploy or on Mondays.

If a visitor's ad blocker removes `script.js` by name, a few visits go uncounted. That is normal for any counter; read the figures as a floor, not a census. Umami can rename the script (`TRACKER_SCRIPT_NAME`) and its endpoint (`COLLECT_API_ENDPOINT`); if you rename the script, put the new name in `"src"`. Do not rename it just to hide from visitors who chose to block it.

## 4. The two events

Written by the build as attributes, nothing else is tracked:

| Event | Where (`place`) | Meaning |
|---|---|---|
| `whatsapp-click` | `final` (the last call of each page and the contact buttons), `phone-bar` (the bar under the screen on phones), `footer`, `contact-page` (the number in the contact facts) | A visitor pressed a WhatsApp link |
| `email-click` | `final`, `footer` | A visitor pressed an e-mail link |

Umami also records the page on which the click happened, so "which page makes people write?" is a report, not a new event. A click is **not** an enquiry: someone may click and never write. Keep asking new clients "how did you hear about us?" and compare.

To add an event: add its name to `EVENT_NAMES` in `tools/analytics.mjs`, call `eventAttrs(ANALYTICS, "<name>", "<place>")` where the link is built (`tools/build.mjs`), and teach `checkAnalytics()` in `tools/check.mjs` the new place. Names are limited to 50 characters. **Umami's documentation notes that other event listeners on the same element do not fire**: if a script of ours ever attaches a click listener to one of these links, test it.

## 5. What the checker and the CSP hold fixed

- With the statistics on, the CSP is the previous one plus exactly one origin: `script-src 'self' https://stats.growdev.tn` and `connect-src 'self' https://stats.growdev.tn`. Nothing else changes. The checker compares the **whole** policy, character by character, on every page; a second host, a missing host or a widened rule fails the build.
- The script tag has exactly: `defer`, `src`, `data-website-id`, `data-domains`, `data-do-not-track="true"`, `data-exclude-search="true"`, `data-exclude-hash="true"`. An extra attribute (`data-performance`, `data-host-url`, `data-before-send`…) fails the build.
- With the statistics off, no page may carry the script or a `data-umami…` attribute, and "Umami" may not appear anywhere, including `llms.txt` and `llms-full.txt`.
- The dictionaries carry six paired texts, `<key>.on`, that replace `<key>` when the statistics are on (the footer line, the legal page's description, date, data paragraph and cookie section). They exist in the three languages or the build fails, and they are removed from the built dictionaries (502 keys) whether the statistics are on or off; the source dictionaries hold 508.

These rules were each broken on purpose and the checker was seen to fail (25 cases on 15 Dec 2026: addresses on the apex, on Umami Cloud, on a look-alike host, over `http`; a lonely id; an unknown option; a missing `.on` text in Arabic; an extra attribute; another id; a CSP without or with an extra host; a click event removed; a script from another host; a second script; a page without it; an old "no tracker" sentence; and every one of those that can happen while the statistics are off).

## 6. The wording that changes

When on, the footer line and the legal page stop saying "no tracker, no cookie" and say instead what is true: Umami is used, hosted by GrowDev on `stats.growdev.tn`, it sets no cookie, it respects Do Not Track, what it records, and that `gd-theme` and `gd-lang` remain the only things the site stores in the browser. **The legal text is not legal advice.** Have it read, and review Tunisia's personal-data rules (organic law 2004-63 and the data-protection authority's requirements) before you switch on. The Arabic text, like all Arabic, needs a native reader (`docs/HANDOVER.md`, task 3).

## 7. Reading the numbers: a monthly routine (20 minutes)

Do this once a month, together with Search Console (`CLAUDE.md`, "Search Console workflow"). Search Console says who **found** the site; Umami says what they **did**.

1. **Overview, last 30 days vs the previous 30.** Visits, visitors, bounce, time. With fewer than about 100 visits a month, do not compare percentages: look at the list, not the trend.
2. **Pages.** Which pages are entered first, and which of the seven are never read. A page nobody reaches is a candidate for a better link from the home page or a rewritten title in search.
3. **Referrers.** Search engines, WhatsApp, LinkedIn, GitHub, direct. Where the site is shared is where to write the next post.
4. **Languages and countries.** Does `/ar/` get its share? Do visitors from Tunisia land on the right language? A language with visits and no clicks has a copy problem; a language with no visits has a discovery problem (hreflang, links, Search Console).
5. **Devices.** The share of phones sets how much a mobile fix is worth (the phone bar, the order pictures, fonts).
6. **Events.** Per page and per `place`: which button gets pressed (WhatsApp vs e-mail, phone bar vs final call). If the phone bar is never pressed on phones, change it; if e-mail is never pressed, consider whether it earns its room.
7. **Write down three sentences** (what changed, what it probably means, one thing to try) in the project notes. One change at a time, so the next month can say whether it worked.

## 8. Not enabled, on purpose

- **Core Web Vitals from real visitors** (`data-performance`) and **JavaScript errors** (`data-errors`). Umami offers both and both are off by default. The documentation does not say whether they load a second script or only post data; a second script would be blocked by this site's CSP, and both change what the legal page must say. They are **not** on, and the checker fails them. If you want real-user speed later: read Umami's documentation for the installed version, test on a copy with the CSP unchanged, update `legal.*` and `analytics.mjs` together, and re-run everything.
- **Sentry.** The site has no backend and none of its scripts makes a network call; there is nothing for an error tracker to receive, and its SDK would be a third-party script and request. The Sentry organisation `growdev-3m` has no project, which is correct for this repository. Revisit it only for a project that has a server (IqrarSanté, for example).
- **Replays, heatmaps, form tracking:** not available here and not wanted (there is no form).

## 9. Switch it off

Empty `"src"` and `"websiteId"` in `src/site.json`, build, check, push. The legal text and the footer line go back to the "no cookie, no tracker" wording by themselves, and the checker then requires that nothing of the statistics remains. Keep or delete the server as you like; the data stays on it.

## 10. When no visit shows up

| Symptom | Look at |
|---|---|
| Realtime stays empty | The page really carries the script (view source). `https://stats.growdev.tn/script.js` loads. DevTools → Console: a CSP error would name the blocked address. Do Not Track is off in your browser. Your own address is not in `IGNORE_IP`. You opened `growdev.tn`, not `www` or a preview (`data-domains`) |
| `script.js` does not load | DNS record, certificate, proxy, container (`docker compose ps`), port 3000 bound to 127.0.0.1 only |
| The `POST` fails | The Website ID is not the one of the website you created; the Umami container or its database is down |
| Cookies appear | They are not Umami's: look at which host sets them, and stop everything until you know |
| `verify-launch.sh` fails on "Visit statistics" | The message names which of the three states is wrong: the live site, `src/site.json`, or the server |
