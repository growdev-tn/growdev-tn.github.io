# MARKETING PLAN — Planifixator on GitHub (one page, nine squares)

| | |
|---|---|
| **Offer** | Planifixator v1.3.1: a focus and movement-break timer for Windows 11 (PowerShell 5.1 + Windows Forms). Public repository `aziz-art/Planifixator`, shown on the site at `/planifixator/`, `/ar/planifixator/`, `/en/planifixator/` |
| **Goal** | More people who find the repository, try the app and star it; and, as a side effect, more people who see GrowDev behind it |
| **Framework** | *The 1-Page Marketing Plan* by Allan Dib: nine squares in three phases (Before, During, After). This plan paraphrases the framework and quotes nothing from the book |
| **Version** | 2026-11-30 · v1.0 |
| **Status** | Living document. Review after the first 30 days, then every quarter |
| **Companion files** | `docs/PLANIFIXATOR.md` (what the site shows, open decisions), `docs/MARKETING-PLAN.md` (the GrowDev plan), `docs/CREATIVE-BRIEF.md` (tone and claims) |
| **Ready-made pieces** | `planifixator-github-kit/`: README, About text and topics, release notes, social preview, issue templates, `apply-kit.ps1` |

**How to read this file.** Section 1 is the plan on one page. Section 2 lists the rules we never break. Sections 3 to 5 are the working parts (square by square, the path from visitor to star, how to count). Section 6 is a 30-day calendar, section 7 holds post drafts, section 8 the licence question, section 9 what GitHub forbids.

**A word about stars.** A star is a free, public "this looked useful" from one person. It follows usage: people star what they tried and liked, or what looks credible at first glance. So this plan works on two things only: make the repository convincing in the first ten seconds, and put the app in front of the right people. It makes no promise of a number, and it never buys, trades or automates a star (section 9).

---

## 1. The page

| Phase | Square | Plan for Planifixator | First action |
|---|---|---|---|
| **Before** (stranger → visitor) | **1. Target market** | Windows 11 users who sit for hours at a screen (developers, office workers, students, writers) and want a break reminder that stays on their own PC: no account, no browser tab, no administrator rights. Not for macOS, Linux or Windows 10, and not for anyone who wants posture or health tracking | Write the first ten testers' names down (section 6, week 1) |
| | **2. Message** | *"The Windows 11 timer that reminds you to move. Nine ready-made routines. Offline, no account, no administrator rights."* Proof: the demo GIF, the screenshots, and a source you can read before you run it | README + About text from the kit (already written) |
| | **3. Media** | Three channels, in this order: (A) the GitHub page itself, (B) one technical write-up and one Show HN, (C) your own network on LinkedIn (FR, AR, EN) | Apply the kit, then post in the order of the calendar |
| **During** (visitor → fan) | **4. Lead capture** | No email list (the site has no forms, cookies or trackers, by design). A "lead" is anyone who stars, watches Releases, opens an issue or joins a discussion | README asks once, softly: Watch > Custom > Releases, then a star if it helped |
| | **5. Lead nurture** | Each release notifies every watcher. One small, real release per month beats a big one a year later. Answer every issue | Turn on Discussions (About box), then pin: "Which language first for the interface: French or Arabic?" |
| | **6. Sales conversion** | "Sale" = download and first run. The friction is the SmartScreen warning and "unzip first". Both are explained in the README and the release notes, with a SHA-256 to check | Test the install on a clean Windows 11 account before any post |
| **After** (user → fan) | **7. Experience** | First 48 hours: install, first reminder, the mascot. The two ideas worth testing: a first-run tip that says where the tray icon is, and a "Project page" link in the tray menu | Ask each of the ten testers what confused them first |
| | **8. Lifetime value** | Not decided, because the licence and price are not. Options in section 8: sponsorship, a custom tool built by GrowDev (the page already has this door), translated interfaces as a reason to come back | Decide the licence before the first public post |
| | **9. Referrals** | Ask the ten testers for one thing: forward the link to one colleague who sits all day. Quote anyone only with their written yes | One sentence at the end of the tester message |

**Where to start.** Before any public post: decide the licence and the download method, publish the site page, run the kit, and install the ZIP once on a clean Windows 11 user account. Then ten real testers, then the write-up, then Show HN. A launch on a repository that is not ready wastes the one first impression it gets.

---

## 2. Rules of the house

1. **No invented proof.** No fake stars, reviews, user counts, download counts, testimonials or "trusted by". Numbers come from GitHub itself, with the date.
2. **No invented offers.** No "free", price, "open source" or guarantee until the licence and price are decided (section 8). The README says "No license file is included yet" because that is the truth today.
3. **Say you are the author.** Every post says "I made this" or "my company made this". Nobody should have to discover it.
4. **Say the awkward thing first.** Windows 11 only, English interface for now, installer not code-signed yet (SmartScreen will warn). Say it in the post, not in a reply to an angry comment.
5. **No health claims.** It is a reminder, not a medical device. Never "prevents back pain", never "improves your health".
6. **Never ask for stars or upvotes in a post, and never reward them.** The README mentions a star once, after the feedback line. That is all. Hacker News forbids asking friends to upvote or comment (section 7.1); star-for-a-gift offers are against GitHub's rules (section 9).
7. **Answer every comment and issue**, including the unfriendly ones, with facts. Thank people who found a problem.
8. **One community per day, never the same text twice.** Each community gets a post written for it.
9. **Personal details stay private.** The WhatsApp number is for the site's button only. Never write it in a post, a README or an issue.

---

## 3. Square by square

### 3.1 Target market

A person who has just looked up and found three hours gone, on a Windows 11 PC they cannot (or do not want to) fill with accounts and admin installs. Developers and students are the first circle, because they read repositories and star the ones that look credible; office workers and writers are the wider one.

*Hypotheses to test with the first ten users, not facts:* some will choose it because it needs no administrator rights (company PCs); some because it works offline; some because of the routines. Ask each one which, and keep the answers. Those answers decide what the next README headline says.

*Not for:* people on macOS, Linux or Windows 10; people who want posture, eye or health advice; teams that want a shared dashboard. Say so in the README and do not chase them.

### 3.2 Message (USP)

- **Headline (README, site):** The Windows 11 timer that reminds you to move.
- **One line (About box, 138 characters):** Focus and movement-break timer for Windows 11. Nine ready-made routines, offline, no account, no admin rights. PowerShell + Windows Forms.
- **Elevator, 20 seconds:** "Most timers count. This one tells you to stand up. It sits in the notification area, runs your work and break sessions back to back, and when a session ends it shows a reminder with a small mascot. Nine routines to pick from, nothing to sign up for, nothing leaves your PC."
- **Mechanism no generic timer states:** breaks are the point, not an afterthought: a reminder in three layouts, rotating messages you can edit, and daily statistics of focus time and break time.
- **Risk reversal (real, not a guarantee):** it installs for your own Windows account only, uninstalls from Settings > Apps, and asks before it deletes your settings. The source is in the repository.

### 3.3 Media

| Priority | Channel | Why this one | How we count it |
|---|---|---|---|
| **A** | The GitHub page: About text, 14 topics, README, Release, social preview, pinned on the profile | Anyone looking for a pomodoro or break timer for Windows searches with those words, and the About text and the topics use them. It compounds and costs only care | Insights > Traffic: visitors and referring sites |
| **B** | One technical write-up (dev.to or LinkedIn article) and one Show HN | The honest story for developers is the build: a tray app in PowerShell 5.1 and Windows Forms, no dependencies, a per-user installer. Hacker News rules (section 7.1) fit a tryable tool made by the person posting it | Referrers in Traffic, stars before and after (section 5) |
| **C** | Your own network, in three languages | The first ten testers and the first honest feedback come from people who know you | Replies and issues; ask "how did you find it?" |

Reddit is optional and comes after B, in the one or two communities whose rules allow a tool post (section 7.3). Do not open more channels until A, B and C each have a number next to them.

### 3.4 Lead capture

There is no email list on purpose: no form, no cookie, no tracker on the site, and a mailing list would need all three plus privacy wording. The signals we can use cost nothing and need no data:

- **Star**: asked once, softly, in the README (after the feedback line).
- **Watch > Custom > Releases**: the README explains it. This is the real lead, because it lets you reach the person again.
- **Issue or discussion**: the issue templates (`bug_report`, `feature_request`) make it easy to write something useful.

The lead magnet is the app itself, plus the 60-second look at the README (GIF, four screenshots).

### 3.5 Lead nurture

- Every release page says what changed in plain words, with the SHA-256 of the ZIP.
- One small release a month for the first three months, even if it only fixes one thing. Watchers get a notification each time.
- Pinned discussion (turn on Discussions in the About box first): "Which interface language first, French or Arabic?" The answer is real information and gives people a reason to come back.
- A tester who opened an issue gets a reply the same day when possible, and a message when it is fixed. Do not promise a response time in public.

### 3.6 Sales conversion (download and first run)

What stops a visitor between "looks useful" and "it runs":

| Friction | What the plan does |
|---|---|
| "Windows protected your PC" (the installer is not signed) | Explained before the download, in the README and the release notes, with the exact buttons: **More info**, then **Run anyway**. The source is readable. A code-signing certificate is a paid decision for later |
| Running the installer from inside the ZIP | README step 2: "Unzip the whole file" |
| "Is this safe?" | SHA-256 in the release notes, source in the repository, offline by design |
| "Does it do what the title says?" | Demo GIF at the top, four settings screenshots, nine-routine table |

### 3.7 World-class experience

Three small things that cost little, to be tried only if the testers confirm the need. They are changes to the app, not to this repository's documentation:

1. A first-run tip: "Planifixator now lives in the notification area. Right-click the icon for the menu."
2. A "Project page" entry in the tray menu, linking to the repository (this is also where a user who liked it finds the star button without being nagged).
3. A visible version number somewhere in the app (the settings window or the tray menu), so that a bug report says which version. The source has no About window today.

### 3.8 Lifetime value

Nothing is sold today, and nothing should be promised until the licence and price are decided. Honest options, to choose from later:

- **A custom tool from GrowDev.** The product page already ends with it ("a tool made for your team"). It is the one that fits the business.
- **Sponsorship.** GitHub Sponsors or a link to another platform. Check that the programme is open to your country before you plan on it.
- **A paid edition** of the same app (for example translated interfaces or team settings) next to a free one. Only after a free tier is a real decision.
- **Nothing**: a free tool as a business card for GrowDev. A valid choice, if it is a decision and not a default.

### 3.9 Referrals

The ask is one sentence, sent only to people who used the app: *"If a colleague also sits all day, would you forward them the link?"* Add a second ask, separate: *"May I quote your feedback, with your first name?"* Quote nobody without a written yes. No reward for forwarding.

---

## 4. The path from visitor to star

1. **Search result or shared link.** The About text (138 characters) and the social preview picture are all the visitor sees. Both are in the kit.
2. **The first screen of the README.** The demo GIF, the one-line promise, the Download button. If it does not say what the app is in five seconds, nothing below it gets read.
3. **Trust.** Screenshots of the real settings, the honest SmartScreen note, the requirements, the privacy paragraph, a source they can read.
4. **Download and first run.** The Release ZIP with its SHA-256.
5. **The star.** It comes after step 4, when the app has been useful, not before. That is why the README asks once, at the bottom, and why the posts never ask.

No benchmark rate (for example visitors per star) is quoted here, because none was verified. Measure your own (section 5) and improve against it.

---

## 5. How to count

GitHub's Insights > Traffic keeps only the last 14 days, so record the numbers **every Monday** or they are gone. Put them in a spreadsheet or a plain file, one row per week:

| Monday | Stars | Unique visitors (14 days) | Top 3 referring sites | Release downloads | New issues or discussions | What I did this week |
|---|---:|---:|---|---:|---:|---|
| (baseline, before the first post) | | | | | | |

Ready-to-paste commands for the first four numbers (GitHub CLI, signed in as the repository owner; they use GitHub's documented REST endpoints and were not run from here, because that needs your account):

```powershell
gh api repos/aziz-art/Planifixator --jq ".stargazers_count"
gh api repos/aziz-art/Planifixator/traffic/views --jq "{views: .count, unique: .uniques}"
gh api repos/aziz-art/Planifixator/traffic/popular/referrers
gh api repos/aziz-art/Planifixator/releases --jq ".[].assets[] | {name, download_count}"
```

The site has no analytics, so the only view of visitors who came from `growdev.tn` is the **referrers** list above. That is enough.

**Targets.** Set them from your own baseline after week 0. Until then, count what you control: ten testers contacted, one write-up published, one Show HN posted, every issue answered within a day when you can.

---

## 6. The 30 days

"Day 0" is the day the site page is live and the kit is applied.

| When | What | Done when |
|---|---|---|
| **Week 0** (3 to 5 days before) | Decide the licence and the download method (section 8, `docs/PLANIFIXATOR.md`). Apply the site zip, run the checks, push. Run `apply-kit.ps1`. Upload the social preview, pin the repository, set Watch. **Install the ZIP on a clean Windows 11 user account** and read the README as a stranger would. Record the baseline row | The page is live, the Release exists, the install works on a second account, the baseline is written down |
| **Week 1** | Message ten real people (LinkedIn FR and AR, direct messages, colleagues, fellow students): the 7.4 text. Ask for one thing: install it, use it for two days, tell you what confused them. Fix the top three problems. If a fix changes the app, publish a patch release with real notes | Ten asked, answers collected, top three problems fixed or written down |
| **Week 2** | Publish the technical write-up (7.5). Share it once on LinkedIn in the language of your network | One article live, linked to the repository |
| **Week 3** | Show HN (7.1), on a weekday when you can stay at the screen for several hours. Not the same day as any other post. If the rules of one community allow it, one post there (7.3) a few days later | One post per day, every comment answered |
| **Week 4** | Compare the numbers with the baseline. Which referrer sent visitors? What did testers and commenters ask for most? Publish the next small release. Write the "what I learned" note. Decide the next 30 days | A new row in the table, a written decision |

---

## 7. Post drafts

Square brackets are for you to fill with something true and yours. Do not post a draft with a bracket still in it. Every draft says who wrote the app, says what it cannot do, and asks for feedback, not for a star.

### 7.1 Show HN

What the Show HN rules say (read from `news.ycombinator.com/showhn.html` on 2026-11-29): it is for "something you've made that other people can play with"; the project "should be non-trivial" and made by you, and you must be "around to discuss it"; "Don't post landing pages or fundraisers"; version releases such as "Foo 1.3.1 is out" usually do not qualify; and "Please don't ask friends to upvote or comment." Consequences here: link to the **GitHub repository**, not to the site page; no version number in the title; do not ask anyone to upvote.

**Title** (72 characters; the limit is 80):

    Show HN: Planifixator, a Windows 11 focus timer that reminds you to move

**URL:** `https://github.com/aziz-art/Planifixator`

**First comment (posted by you right after submitting):**

> Hi, I'm the author. Planifixator is a focus and movement-break timer for Windows 11. It lives in the notification area, runs work sessions and breaks back to back, and when a session ends it shows a reminder to stand up and move (it has a small mascot, Coach).
>
> - Nine routines (Pomodoro 25/5, Deep Work 90/15, Developer 50/10 and others) with adjustable durations
> - Offline: no account, no connection; settings and daily statistics stay in %APPDATA%\Planifixator
> - Written in PowerShell 5.1 and Windows Forms, so it needs nothing beyond what Windows 11 includes; it installs for your own user, without admin rights
>
> What it cannot do: it is Windows 11 only, the interface is in English for now (French and Arabic are planned), and the installer is not code-signed yet, so SmartScreen will say "Windows protected your PC" (More info, then Run anyway). The whole source is in the repository so you can read it before you run it. [One sentence on the licence: see section 8.]
>
> [One honest sentence on why you built it, in your own words.] I would like to know [one or two specific questions: which routine is missing, whether the reminder layout works with your setup, how the install went]. I'm here to answer questions.

### 7.2 Reddit, technical angle (a PowerShell community)

Check the community's rules and its self-promotion policy the same day: they differ from one community to the next, and they were **not** verified for this plan.

**Title:** A tray timer in PowerShell 5.1 and Windows Forms: notification icon, per-user installer, no dependencies

> I'm the author. I wrote a focus and break timer for Windows 11 using only Windows PowerShell 5.1 and Windows Forms: notification-area icon and menu, three reminder layouts, settings and statistics in JSON files, and an installer that works per user without admin rights. Repository: [link]. [Two or three real technical points from building it. One that is already in the source: Windows PowerShell 5.1 hands a JSON array back as a single object, so the app reads its lists through a small helper.] The installer is not signed yet, so SmartScreen warns. I would welcome code review, especially on [one real area you are unsure about].

### 7.3 Reddit, tool angle (a Windows 11 community)

Same rule: read the sidebar first; skip this one if tool posts are not allowed.

**Title:** I made a small offline timer for Windows 11 that reminds you to stand up

> I'm the author. It runs work and break sessions from the notification area, shows a reminder when it is time to move, and has nine ready-made routines. No account, no connection, no admin rights. Windows 11 only, English interface for now, installer not signed yet (SmartScreen will warn). [Link]. What would you want it to do that it does not?

### 7.4 LinkedIn, French (for the ten testers; translate for AR and EN)

> Je viens de publier Planifixator, un petit minuteur pour Windows 11 qui alterne séances de travail et pauses, et vous rappelle de vous lever au bon moment.
>
> Hors ligne, sans compte, sans droits administrateur. Neuf routines prêtes à l'emploi (Pomodoro, Deep Work, Study...) aux durées réglables.
>
> Je cherche 10 personnes qui passent leurs journées devant un écran pour l'essayer deux jours et me dire ce qui manque ou ce qui les a gênées. L'installateur n'est pas encore signé : Windows affichera un avertissement (« Informations complémentaires », puis « Exécuter quand même »).
>
> Téléchargement et captures : [lien du dépôt]
>
> #Windows11 #Productivité #PowerShell

For Arabic, translate this text and reuse the wording of the Arabic page (`plx.*` keys in `src/i18n/ar.json`); the Arabic must be read by a native speaker before it is posted. Keep "Planifixator" and "Windows 11" in Latin letters.

### 7.5 Technical write-up (dev.to or a LinkedIn article)

**Working title:** A desktop app with nothing but PowerShell 5.1 and Windows Forms: tray icon, installer without admin rights, no dependencies

Outline (every point below must come from what you really did):

1. What it is and why a timer needs a tray icon (a GIF of the reminder).
2. Why PowerShell 5.1 and Windows Forms: what Windows 11 already includes. What you gave up.
3. [A real problem you hit and how you solved it.]
4. The per-user installer: where files and settings go (`%LOCALAPPDATA%` and `%APPDATA%`), how uninstall works from Settings > Apps.
5. What is not good yet: unsigned installer, English-only interface. What is next.
6. Link to the repository and one question for readers.

### 7.6 Short post (X or similar, 176 characters)

> Planifixator: a Windows 11 timer that reminds you to stand up. Nine routines, offline, no account, no admin rights. Looking for 10 people to try it and tell me what is missing. [link]

---

## 8. The licence question

This must be decided before the first public post, because some communities ask "is it open source?" in the first comment, and because the README, the release notes and the site all stay silent on it until it is. I am not a lawyer; read the full text of any licence before you choose it.

| Option | What it means, as far as I know | Consequence for this plan |
|---|---|---|
| **No licence file** (today) | The code is visible, but nobody has the right to reuse or redistribute it. GitHub's terms let people view and fork a public repository, and nothing more | The README says exactly this. Some communities and "awesome" lists only list open-source tools, so this limits channel B |
| **MIT or Apache-2.0** | Open-source licences: anyone may use, change and redistribute the code, including in paid products. A published version cannot be taken back | Widest acceptance and easiest to promote; GrowDev would earn from services, not from the code |
| **Source-available, noncommercial** (for example PolyForm Noncommercial) | People may read and use the code for the allowed purposes; commercial use needs your permission. It is not "open source" | Keeps a commercial option open; must not be called open source in any post |
| **Private source, public releases only** | The repository would hold the README and releases, not the code | The README can no longer say "read the source"; SmartScreen trust is harder to build |

Wording for the first comment of each outcome (use only the one that is true):

- No licence: "The source is public to read; there is no licence yet, so please ask before reusing it."
- MIT or Apache-2.0: "It is open source under the [MIT] licence."
- Noncommercial: "The source is available under [the chosen licence]; it is not open source in the OSI sense."

The same decision includes the price: until you confirm "free", "paid" or "name your price", the site and the README say neither. Once decided, `docs/PLANIFIXATOR.md` shows what to change.

---

## 9. What GitHub does not allow

Read from GitHub's Acceptable Use Policies, section 4 "Spam and Inauthentic Activity on GitHub", on 2026-11-29. The text prohibits, among other things:

- "inauthentic interactions, such as fake accounts and automated inauthentic activity"
- "rank abuse, such as automated starring or following"
- "creation of or participation in secondary markets for the purpose of the proliferation of inauthentic activity"
- activity "incentivized by (or incentivizes inauthentic engagement with) rewards such as cryptocurrency airdrops"

The page does not use the words "buying stars", but the secondary-markets line is the closest and the intent is clear. The consequences for this plan are simple: no star services, no star exchanges between repositories ("star for star"), no scripts that star or follow, no gift or prize for starring, no asking a crowd to star on the same day. A hundred real users who never star are worth more than a thousand bought stars, and a flagged repository loses the credibility the stars were meant to build.

---

## 10. Open questions

1. **Licence** (section 8). Needed before the first public post.
2. **Price or "free"** (section 8). Needed before the site or README says either.
3. **Download method.** The site's download button points to the repository page until you confirm; the plan assumes a GitHub Release with the ZIP and its SHA-256 (the kit creates it).
4. **Code signing.** A certificate removes the SmartScreen warning and costs money; a later decision.
5. **Interface languages.** The pinned discussion asks users which comes first, French or Arabic.
6. **Who reviews the Arabic.** The Arabic page and any Arabic post need a native reader; that is you.

## 11. Changelog

- 2026-11-30 · v1.0: first version, written with the site's Planifixator pages and the GitHub kit.
