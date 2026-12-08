# CREATIVE BRIEF — GrowDev portfolio site

> **Snapshot of the first version (November 2026).** The audience, the tone of voice, the claims to avoid and the open questions below still hold. The **visual direction and the signature ideas do not**: the redesign of December 2026 replaced the dark navy and green-to-sky gradient, the gold coin, the asymmetric corners, Sora and IBM Plex, the growth-chart hero, the project builder and the simulator with a flat, light-first design (Manrope, IBM Plex Sans Arabic for Arabic, a deep green accent, 16 px cards), two services and one animation that follows an order. The current design system is in `docs/ARCHITECTURE.md` §6 and the decisions in `docs/HANDOVER.md`.

| | |
|---|---|
| **Project** | GrowDev portfolio: one animated page in three languages (`/` français, `/ar/` العربية, `/en/` English) |
| **Brand** | GrowDev — slogan « Votre croissance, notre code. » |
| **Date / version** | 2026-11-05 · v1.0 |
| **Brief owner** | Aziz Chaibi, founder |
| **Written with** | the *ad-creative-brief* structure, adapted from an ad brief to a website (one brief = one concept) |

---

## 1. Project overview

**Purpose.** Turn a visitor, first an owner or manager of a Tunisian small or medium business, into a project conversation by e-mail. GrowDev has no website today; this one has to create trust, explain seven services without jargon, and be found in search and in AI assistants.

**Campaign context**

| | |
|---|---|
| Type | Always-on website (not a time-boxed campaign) |
| Funnel | Awareness (hero, services) → consideration (method, "compose your system", simulator, FAQ) → conversion (project brief by e-mail) |
| Platforms | Web, mobile first. Link previews on WhatsApp, LinkedIn, Facebook, X |
| Address | `https://growdev.tn/` (GitHub Pages on an own domain registered at OVHcloud; the earlier `growdev-tn.github.io` redirects to it) |
| Flight dates | Live as soon as the first deploy is done. No end date |
| Budget | No hosting cost for the site (GitHub Pages). The domain `growdev.tn` is registered at OVHcloud and has to be renewed: the site and the mailbox both depend on it |

**Success looks like.** A visitor can say in one sentence what GrowDev does, finds the service that matches their problem in under 30 seconds, and sends a brief without having to know any IT vocabulary.

---

## 2. Target audience

| Priority | Who | Language |
|---|---|---|
| **1. Tunisia** | Owner, manager or "the person in charge of IT" in an SME of 5–50 people: trading and distribution, retail, light manufacturing, services, clinics | French and Arabic, some English |
| **2. Africa** | The same profile in the Maghreb and in French-speaking Africa; Arabic-speaking markets | French, Arabic |
| **3. World** | Start-ups and agencies abroad that want Odoo, web or mobile work from a Tunisian team | English, French |

**Their situation**

- *Problem:* sales, stock and invoices live in separate Excel files and WhatsApp chats; double entry; late invoices; no online presence, or a site nobody maintains.
- *Desire:* see the whole business in one place, sell online, have an app, stop depending on one person's spreadsheet.
- *Current behaviour:* ask friends and Facebook groups, call a local agency, hire a freelancer on a marketplace.
- *Barriers:* "how much will it cost?", "will it take a year?", "I won't understand it", no references to check, a project that fails halfway.

**What resonates:** plain words, a concrete first step, a quote given in DT, an Arabic version that reads like it was written in Arabic, and seeing what they would get before they write.

**Audience insight:** *"I don't know exactly what I need. I only know my files are a mess, and I don't want to be sold software I don't understand."*

---

## 3. Messaging

**Key message (one sentence):** GrowDev builds the digital tools your business needs (Odoo, websites, shops and apps), in your language, step by step.

| Priority | Element | Content |
|---|---|---|
| 1 | Hook | « Votre croissance, notre code. » · «نموّكم، برمجتنا.» · "Your growth, our code." |
| 2 | Value proposition | We digitalise your business with Odoo ERP, websites, online shops, mobile apps and automation, from the first conversation to going live. |
| 3 | Benefit 1 | One tool for sales, purchasing, stock and invoicing (Odoo), instead of scattered files. |
| 4 | Benefit 2 | Everything under one roof: Odoo, custom web, WordPress, PrestaShop, mobile, automation. |
| 5 | Benefit 3 | Delivered in phases, in French, Arabic or English, quoted in DT in Tunisia. |
| 6 | Proof | A visible five-step method; a live tool that draws *your* system; a simulator that shows the hours saved from your own numbers (no money: the price depends on the client and on the complexity of the project); no cookies, no trackers. A Clients carousel shows five client logos (a still wall on 17 Nov 2026, a carousel on 18 Nov); client case studies are still **pending** (see §8). |
| 7 | CTA | « Parlons de votre projet » · «ناقش مشروعك معنا» · "Talk about my project" → composes an e-mail brief |

**Claims we can make**

- GrowDev is a software company based in Tunisia.
- Services: Odoo ERP, digital transformation, web development, WordPress, PrestaShop, mobile apps, automation.
- Work in French, Arabic and English; Tunisia first, then Africa and abroad, remotely.
- Quotes in DT for Tunisia, in € or $ abroad; no fixed price list and no figure anywhere on the site, because the price depends on the client and on the complexity of the project (decision of 25 Nov 2026); each project is quoted after a first conversation.
- No cookies and no trackers on this site.
- GrowDev has worked for the five businesses in the Clients section (Bonayaty, Hijabella, Nutrichem, متجر المسلم, Galerie des Décors): names and logos supplied by the owner. Say nothing more about any of them (what was built, results) until the owner confirms it and the client agrees.

**Claims to avoid** (until they are true and provable)

- "Official Odoo partner", "certified", "#1", "leader".
- Number of clients or projects, testimonials, ratings. Client logos only for clients who agreed to be shown.
- "From X DT", guaranteed deadlines, guaranteed savings. The simulator is an estimate built from the visitor's own inputs, and says so.

**Tone of voice.** Warm, direct, calm: a competent colleague who explains things simply. No buzzwords, no hype, no fear. French: *vous*, short sentences. English: plain, international. Arabic: simple Modern Standard Arabic, written natively (not translated word for word), addressing the reader in the plural.

---

## 4. Creative direction

**Format.** Responsive single page, three language versions. Checked at 320, 390, 768 and 1440 px in the three languages and both themes (the header at every width from 320 to 1400 px). Link-preview image 1200×630 JPEG, one per language.

**Visual style**

| Dimension | Direction |
|---|---|
| Polish | Highly produced, but not glossy |
| Mood | Confident, optimistic, calm |
| Energy | Medium: motion has a job (explain, guide), and stops when asked (`prefers-reduced-motion`) |
| Density | Minimal to medium: one idea per screen |
| Dark ↔ bright | Dark canvas, bright growth accents. Since 15 Nov 2026 a light theme exists as a visitor's choice (button in the header); dark stays the default |
| Corporate ↔ casual | Friendly-professional |

**Signature idea: growth as architecture.** The bars and arrow of the logo become the page's structure. Hero bars are the seven services, each a link. The "compose your system" map grows as modules are chosen. The method timeline draws itself with the scroll. Coins stack in the simulator.

**Palette** (taken from the logo): night blue `#020b18` / `#041424` / `#06192c`; growth green `#2fe56a` → `#10ce97` → sky `#00bafc` (the gradient); gold `#f2b230` for coins and "parallel" work; text `#f2f6fa`, `#b9c6d3`, `#8fa2b5`.

**Type.** Sora (headlines), IBM Plex Sans (text), IBM Plex Mono (labels and numbers), IBM Plex Sans Arabic (Arabic only). Self-hosted, no external font service.

**Shapes.** Asymmetric corners (`6px 28px`), echoing the leaf-and-arrow gesture of the emblem. No uniform "pill and card" grid.

**Reference direction**

✅ *Like this:* one idea per screen; the product shown as a live diagram instead of a screenshot; large numerals; one accent family on a calm dark background; text that a non-technical owner can read aloud.

❌ *Not like this:* stock photos of handshakes and laptops; purple-to-blue gradients with floating blobs; rows of identical icon cards; fake client logos or reviews; neon "hacker" looks; centred everything; a cookie banner.

**Visual must-haves**

- [x] Logo emblem in the header and share images. The emblem is a dark disc that carries its own background, so it is shown unchanged in both themes; the share images stay on the dark canvas
- [x] A hero that shows growth within three seconds (bars + arrow + coin)
- [x] Each service reachable in one click and linked to the composer
- [x] A visible contact path in every section's reach (header button, hero, composer, footer)
- [x] Arabic page truly right-to-left (layout, arrows, timeline, chart labels), not a mirrored afterthought

---

## 5. Deliverables

| Deliverable | Specs | Quantity |
|---|---|---|
| Website pages | Static HTML, CSS, JS; `/`, `/ar/`, `/en/` | 3 |
| 404 page | Trilingual, picks the visitor's language | 1 |
| Link-preview images | 1200×630 JPEG, about 110 KB each | 3 |
| Icons | favicon `.ico` + `.svg`, apple-touch 180, PWA 192 and 512 | 1 set |
| Machine-readable | `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, JSON-LD in every page | 1 set |
| Source + tooling | `src/` (template and translations), `tools/` (build, checker, share images) | 1 repo |
| Documents | this brief, `ARCHITECTURE.md`, `SEO-GEO-AEO.md`, `DEPLOY.md`, `UX-AUDIT.md` | 5 |

**Timeline**

| Milestone | Date |
|---|---|
| Brief and first preview | 2026-11-05 |
| Owner feedback | to be set by the owner |
| Go-live | first deploy on `growdev-tn.github.io` (7 Nov 2026); move to `growdev.tn` prepared on 19 Nov 2026 |

**Revision policy.** Two rounds of copy and layout changes after the first preview. Copy lives in three JSON files, so wording changes never touch the layout.

---

## 6. Requirements checklist

**Must-haves**

- [x] Three complete languages (French, Arabic, English), each at its own URL
- [x] No price or hourly cost anywhere on the site (25 Nov 2026); the simulator shows hours only; currencies are named ("quote in DT, € or $"), never given an amount
- [x] Works without cookies, analytics, or third-party requests
- [x] Readable and usable without a mouse, and with animations switched off
- [x] Fast on mid-range phones and slow connections
- [x] Findable: SEO, GEO and AEO layer (see `SEO-GEO-AEO.md`)

**Nice-to-haves**

- [ ] WhatsApp contact button (needs the number; very common for Tunisian SMEs)
- [ ] Case studies with client permission (the Clients section already lists names and logos; it says nothing about the work)
- [ ] A short video demo of the composer

**Things to avoid:** invented proof, a pricing table, jargon in headlines, auto-playing sound, any pop-up.

**Brand guidelines.** The emblem disc is used as drawn, on either theme; never recoloured or stretched. Wordmark: "Grow" in the text colour (white on dark, dark ink on light) and "Dev" in green (the bright green on dark, the deeper text green on light, so it stays readable). Colours and type as in §4 and `docs/ARCHITECTURE.md` §6.2 and §6.3.

**Compliance.** The site sets no cookies and collects nothing. The only storage is the visitor's two choices, language and theme (`localStorage`, keys `gd-lang` and `gd-theme`, written only when they press the matching control). The project brief is composed in the visitor's own mail client and only leaves their device when they press send. If forms, analytics or newsletters are added later, review Tunisian personal-data rules (organic law 2004-63) and get legal advice first.

---

## 7. Success criteria

**Primary KPI:** qualified enquiries, meaning e-mails that arrive with a project brief.

| Metric | Proposed target (adjust to your goals) | Baseline |
|---|---|---|
| Qualified enquiries per month | 3+ within 90 days of launch | none (new site) |
| Search Console impressions, by language | growing every month; all three languages present | none |
| Share of visitors on mobile whose page loads under 2.5 s (LCP) | 75%+ (Google's "good" threshold) | lab: 1.3 to 1.4 s on a slowed phone, local server, 15 Nov 2026; real-visitor data will come from Search Console |
| Accessibility | no serious or critical issues in an automated scan | 0 violations of any level on 18 page states (axe-core, 15 Nov 2026) |

**How we evaluate.** Count the briefs received (each has a recognisable subject line), read Search Console monthly, and run the checker (`npm run check`) before every change. Because the site has no analytics on purpose, the e-mails themselves are the conversion data.

---

## 8. Appendix

**Assets provided:** logo (emblem and wordmark) supplied by the owner; fonts self-hosted (SIL Open Font License).

**Contact:** Aziz Chaibi, `contact@growdev.tn`.

**Open questions for the owner**

1. GitHub username and organization (answered: `aziz-art` and `growdev-tn`).
2. Founder name as it should appear, and its Arabic spelling (currently «عزيز الشايبي»).
3. Which projects may be shown as case studies, and with what wording (the owner's own products, such as Werchti and IqrarSanté, are natural first candidates).
4. A WhatsApp or phone number to add as a second contact path.
5. Is the quote policy in the FAQ right? (no price published, because it depends on the client and on the complexity of the project; a clear quote after a first conversation; DT in Tunisia; € or $ abroad)
6. *(Answered on 25 Nov 2026: the simulator's hourly costs were removed, so there is nothing left to approve.)* Do you want to keep the decorative "DT" coin in the hero?
7. Is GrowDev an official Odoo partner? If yes, say so (and link the Odoo listing); if not, the copy stays as it is.
