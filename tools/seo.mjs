// Generators for everything search engines and AI assistants read: JSON-LD, sitemap, robots.txt, llms.txt.
// Pure functions: (site config, dictionaries) -> strings. No dependencies.

export const SERVICES = [
  { id: "odoo", key: "svc.odoo", anchor: "svc-odoo" },
  { id: "digital", key: "svc.digital", anchor: "svc-digital" },
  { id: "web", key: "svc.web", anchor: "svc-web" },
  { id: "wordpress", key: "svc.wp", anchor: "svc-wp" },
  { id: "prestashop", key: "svc.shop", anchor: "svc-shop" },
  { id: "mobile", key: "svc.mobile", anchor: "svc-mobile" },
  { id: "automation", key: "svc.auto", anchor: "svc-auto" }
];
export const FAQ_COUNT = 10;
// "Which of these sounds like you?" (section #situations): the sentence a visitor recognises and the service card it leads to.
// The text is in the dictionaries (sit.<n>.q / .t / .p); tools/check.mjs compares the page with this list.
export const SITUATIONS = [
  { n: 1, anchor: "svc-odoo" }, { n: 2, anchor: "svc-auto" }, { n: 3, anchor: "svc-shop" },
  { n: 4, anchor: "svc-wp" }, { n: 5, anchor: "svc-web" }, { n: 6, anchor: "svc-digital" }
];
// The four areas of the technical profile (section #developpeur; dictionary keys dev.s<n>.t / .p)
export const DEV_AREAS = [1, 2, 3, 4];
const KNOWS = ["Odoo", "Python", "Django", "PostgreSQL", "Docker", "Nginx", "Linux", "Git", "JavaScript", "WordPress", "PrestaShop", "Flutter", "Java", "Kotlin", "Jetpack Compose"];

const AREA = [
  { "@type": "Country", name: "Tunisia" },
  { "@type": "Continent", name: "Africa" },
  "Worldwide"
];

export function pageUrl(cfg, lang) {
  return cfg.url + cfg.langs.find((l) => l.code === lang).path;
}

// Product pages ("products" in src/site.json): /<slug>/ in French, /ar/<slug>/ and /en/<slug>/ beside the home pages.
// The numbers say how many blocks the product template writes; the dictionaries hold the text under "<dict>.<block><n>" (plx.s1.t, plx.f3.p, plx.q2, ...).
export const PRODUCT = { steps: [1, 2, 3, 4], why: [1, 2, 3, 4], features: [1, 2, 3, 4, 5, 6, 7, 8], who: [1, 2, 3, 4, 5], facts: [1, 2, 3, 4, 5, 6, 7], faq: 6 };
export function productPath(cfg, P, lang) {
  return cfg.langs.find((l) => l.code === lang).path + P.slug + "/";
}
export function productUrl(cfg, P, lang) {
  return cfg.url + productPath(cfg, P, lang);
}

/** The founder's own public profiles (src/site.json "profiles"); empty entries are left out. */
export const personProfiles = (cfg) => ["github", "linkedin"].map((k) => cfg.profiles && cfg.profiles[k]).filter(Boolean);

/** One @graph per language page: organisation, founder, website, page, services and FAQ share stable @ids. */
export function jsonLd(cfg, D, lang, ctx) {
  const T = (k) => D[lang][k];
  const url = cfg.url, page = pageUrl(cfg, lang);
  const org = url + "/#organization", website = url + "/#website", founder = url + "/#founder", webpage = page + "#webpage";
  const graph = [
    {
      "@type": ["Organization", "ProfessionalService"],
      "@id": org,
      name: cfg.name,
      url: url + "/",
      logo: { "@type": "ImageObject", url: url + "/assets/img/icon-512.png", width: 512, height: 512 },
      image: ctx.ogImage,
      slogan: T("foot.tag"),
      description: T("ld.desc"),
      email: cfg.email,
      address: { "@type": "PostalAddress", addressCountry: "TN" },
      areaServed: AREA,
      knowsLanguage: cfg.langs.map((l) => l.code),
      knowsAbout: ["Odoo", "ERP", "Digital transformation", "WordPress", "PrestaShop", "Flutter", "Kotlin", "Jetpack Compose", "Python", "Django", "Business automation"],
      founder: { "@id": founder },
      contactPoint: {
        "@type": "ContactPoint", contactType: "sales", email: cfg.email,
        availableLanguage: cfg.langs.map((l) => l.englishName), areaServed: ["TN", "Africa", "Worldwide"]
      },
      hasOfferCatalog: {
        "@type": "OfferCatalog", name: T("ld.catalog"),
        itemListElement: SERVICES.map((s) => ({ "@type": "Offer", itemOffered: { "@id": url + "/#service-" + s.id } }))
      },
      ...(cfg.sameAs && cfg.sameAs.length ? { sameAs: cfg.sameAs } : {})
    },
    {
      "@type": "Person", "@id": founder, name: cfg.founder, jobTitle: T("ld.founder.job"), url: page + "#developpeur",
      worksFor: { "@id": org }, knowsLanguage: cfg.langs.map((l) => l.code), knowsAbout: KNOWS,
      ...(personProfiles(cfg).length ? { sameAs: personProfiles(cfg) } : {})
    },
    {
      "@type": "WebSite", "@id": website, url: url + "/", name: cfg.name,
      publisher: { "@id": org }, inLanguage: cfg.langs.map((l) => l.code)
    },
    {
      "@type": "WebPage", "@id": webpage, url: page, name: T("meta.title"), description: T("meta.desc"),
      inLanguage: lang, isPartOf: { "@id": website }, about: { "@id": org },
      primaryImageOfPage: { "@type": "ImageObject", url: ctx.ogImage, width: 1200, height: 630 },
      dateModified: ctx.lastmod
    },
    ...SERVICES.map((s) => ({
      "@type": "Service", "@id": url + "/#service-" + s.id, name: T(s.key + ".t"), description: T(s.key + ".p"),
      provider: { "@id": org }, areaServed: AREA, url: page + "#" + s.anchor
    })),
    {
      "@type": "FAQPage", "@id": page + "#faq", url: page + "#faq", inLanguage: lang, isPartOf: { "@id": webpage },
      mainEntity: Array.from({ length: FAQ_COUNT }, (_, i) => ({
        "@type": "Question", name: T(`faq.q${i + 1}`),
        acceptedAnswer: { "@type": "Answer", text: T(`faq.a${i + 1}`) }
      }))
    }
  ];
  return { "@context": "https://schema.org", "@graph": graph };
}

/** One @graph for a product page: the software, its page, the breadcrumb and the FAQ, plus the organisation, the founder and the site they point to.
 *  No "offers": the price is not published until it is confirmed, and "downloadUrl" appears only once the download address is confirmed (download.confirmed in src/site.json).
 *  ctx.tr(key) reads the page's own language and records the key as used; ctx.dims maps "<id>/<screen>" to the real size of each screenshot. */
export function productJsonLd(cfg, D, lang, P, ctx) {
  const tr = ctx.tr, k = (s) => `${P.dict}.${s}`;
  const url = cfg.url, page = productUrl(cfg, P, lang), home = pageUrl(cfg, lang);
  const org = url + "/#organization", website = url + "/#website", founder = url + "/#founder";
  const webpage = page + "#webpage", app = page + "#software", crumbs = page + "#breadcrumb";
  const shot = (s) => {
    const d = ctx.dims && ctx.dims.get(`${P.id}/${s.id}`);
    return { "@type": "ImageObject", url: `${url}/assets/img/${P.id}/${s.file}`, caption: tr(k(`shot.${s.id}.cap`)), ...(d ? { width: d.w, height: d.h } : {}) };
  };
  const graph = [
    {
      "@type": ["Organization", "ProfessionalService"], "@id": org, name: cfg.name, url: url + "/",
      logo: { "@type": "ImageObject", url: url + "/assets/img/icon-512.png", width: 512, height: 512 },
      email: cfg.email, founder: { "@id": founder },
      ...(cfg.sameAs && cfg.sameAs.length ? { sameAs: cfg.sameAs } : {})
    },
    {
      "@type": "Person", "@id": founder, name: cfg.founder, jobTitle: tr("ld.founder.job"), url: home + "#developpeur", worksFor: { "@id": org },
      ...(personProfiles(cfg).length ? { sameAs: personProfiles(cfg) } : {})
    },
    { "@type": "WebSite", "@id": website, url: url + "/", name: cfg.name, publisher: { "@id": org }, inLanguage: cfg.langs.map((l) => l.code) },
    {
      "@type": "WebPage", "@id": webpage, url: page, name: tr(k("meta.title")), description: tr(k("meta.desc")), inLanguage: lang,
      isPartOf: { "@id": website }, about: { "@id": app }, mainEntity: { "@id": app }, breadcrumb: { "@id": crumbs },
      primaryImageOfPage: { "@type": "ImageObject", url: ctx.ogImage, width: 1200, height: 630 },
      dateModified: ctx.lastmod
    },
    {
      "@type": "BreadcrumbList", "@id": crumbs,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: tr(k("bc.home")), item: home },
        { "@type": "ListItem", position: 2, name: tr("nav.products"), item: home + "#produits" },
        { "@type": "ListItem", position: 3, name: P.name, item: page }
      ]
    },
    {
      "@type": "SoftwareApplication", "@id": app, name: P.name, url: page, description: tr(k("ld.desc")),
      applicationCategory: P.category, operatingSystem: P.os, softwareVersion: P.version, version: P.version,
      inLanguage: P.uiLanguages && P.uiLanguages.length === 1 ? P.uiLanguages[0] : (P.uiLanguages || ["en"]),
      featureList: PRODUCT.features.map((n) => tr(k(`f${n}.t`))),
      image: ctx.ogImage, screenshot: (P.screens || []).map(shot),
      author: { "@id": founder }, publisher: { "@id": org }, mainEntityOfPage: { "@id": webpage },
      ...(P.download && P.download.confirmed ? { downloadUrl: P.download.url } : {})
    },
    {
      "@type": "FAQPage", "@id": page + "#faq", url: page + "#faq", inLanguage: lang, isPartOf: { "@id": webpage },
      mainEntity: Array.from({ length: PRODUCT.faq }, (_, i) => ({
        "@type": "Question", name: tr(k(`q${i + 1}`)),
        acceptedAnswer: { "@type": "Answer", text: tr(k(`a${i + 1}`)) }
      }))
    }
  ];
  return { "@context": "https://schema.org", "@graph": graph };
}

export function sitemap(cfg, lastmod) {
  // one group per page: the home page, then every product page; each page lists all its language versions and x-default
  const groups = [(l) => cfg.url + l.path, ...(cfg.products || []).map((P) => (l) => productUrl(cfg, P, l.code))];
  const xdef = cfg.langs.find((l) => l.code === cfg.xDefault);
  const urls = groups.flatMap((loc) => cfg.langs.map((l) => [
    "  <url>", `    <loc>${loc(l)}</loc>`, `    <lastmod>${lastmod}</lastmod>`,
    ...cfg.langs.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.code}" href="${loc(a)}"/>`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${loc(xdef)}"/>`,
    "  </url>"
  ].join("\n")));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

// Crawlers that fetch pages for search or live answers (always allowed) and for model training.
// Training crawlers follow "allowAiTraining" in src/site.json: false (the default here) blocks them, true allows them.
// Blocking Google-Extended does not affect Google Search ranking.
export const AI_SEARCH = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Applebot", "DuckAssistBot", "MistralAI-User"];
export const AI_TRAINING = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot"];

export function robots(cfg) {
  const block = (agents, rule) => agents.map((a) => `User-agent: ${a}`).join("\n") + `\n${rule}\n`;
  const train = cfg.allowAiTraining === true;
  return [
    train
      ? "# GrowDev — everyone is welcome, including search engines and AI assistants."
      : "# GrowDev — search engines and AI assistants that answer questions are welcome; model-training crawlers are not.",
    "User-agent: *\nAllow: /\n",
    "# AI assistants that answer questions with live web results (allowed)",
    block(AI_SEARCH, "Allow: /"),
    train
      ? "# AI crawlers used for model training (allowed)"
      : "# AI crawlers used for model training (blocked)",
    block(AI_TRAINING, train ? "Allow: /" : "Disallow: /"),
    `Sitemap: ${cfg.url}/sitemap.xml`,
    ""
  ].join("\n");
}

const firstSentence = (s) => (s.match(/^.+?[.!?](\s|$)/) || [s])[0].trim();
// "Full-stack developer specialised in Odoo" -> "full-stack developer specialised in Odoo": only the first letter changes, so a product name keeps its capital
const lcFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
// The founder's public profiles as plain "label: address" text. Never a markdown link: llms.txt only links to this site (the build check enforces it).
const profileText = (cfg, T) => ["github", "linkedin"].filter((k) => cfg.profiles && cfg.profiles[k]).map((k) => `${T[`dev.link.${k}`]}: ${cfg.profiles[k]}`);

export function llms(cfg, D) {
  const E = D.en, url = cfg.url;
  const en = cfg.langs.find((l) => l.code === "en");
  const lines = [
    `# ${cfg.name}`, "",
    `> ${E["ld.desc"]}`, "",
    "## Key facts", "",
    `- Name: ${cfg.name} (slogan: "${E["foot.tag"]}")`,
    `- ${E["facts.k2"]}: ${E["facts.v2"]}`,
    `- ${E["facts.k1"]}: ${E["facts.v1"]}`,
    `- ${E["facts.k3"]}: ${E["facts.v3"]}`,
    `- ${E["facts.k4"]}: ${E["facts.v4"]}`,
    `- ${E["facts.k5"]}: ${E["facts.v5"]}`,
    `- Founder: ${cfg.founder}, ${lcFirst(E["ld.founder.job"])}`,
    `- ${E["facts.k6"]}: ${cfg.email}`, "",
    "## Pages", "",
    ...cfg.langs.map((l) => `- [${l.nativeName}](${url + l.path}): ${D[l.code]["meta.desc"]}`), "",
    "## Services", "",
    ...SERVICES.map((s) => `- [${E[s.key + ".t"]}](${url + en.path}#${s.anchor}): ${E[s.key + ".p"]}`), "",
    ...(cfg.products && cfg.products.length ? ["## Products", "", ...cfg.products.flatMap((P) => [
      `- [${P.name}](${productUrl(cfg, P, "en")}): ${E[`${P.dict}.ld.desc`]} Version ${P.version}, ${P.os}.`,
      ...cfg.langs.filter((l) => l.code !== "en").map((l) => `- [${P.name} (${l.name})](${productUrl(cfg, P, l.code)}): ${D[l.code][`${P.dict}.meta.desc`]}`)
    ]), ""] : []),
    `## ${E["sit.title"]}`, "",
    ...SITUATIONS.map(({ n, anchor }) => `- [${E[`sit.${n}.t`]}](${url + en.path}#${anchor}): ${E[`sit.${n}.q`]} ${E[`sit.${n}.p`]}`), "",
    "## Developer profile", "",
    `- ${E["dev.lead"]}`,
    `- ${E["dev.how.t"]}: ${[1, 2, 3, 4, 5].map((i) => E[`dev.how.${i}`]).join(" ")}`,
    ...DEV_AREAS.map((i) => `- ${E[`dev.s${i}.t`]}: ${E[`dev.s${i}.p`]}`),
    ...(cfg.repo ? [`- ${E["dev.link.repo"]}: ${cfg.repo}`] : []),
    ...profileText(cfg, E).map((l) => `- ${l}`), "",
    ...(cfg.clients && cfg.clients.length ? ["## Clients", "", `${E["clients.lead"]}`, "", ...cfg.clients.map((c) => `- ${c.name}`), ""] : []),
    "## FAQ", "",
    ...Array.from({ length: FAQ_COUNT }, (_, i) => `- [${E[`faq.q${i + 1}`]}](${url + en.path}#faq): ${firstSentence(E[`faq.a${i + 1}`])}`), "",
    "## Optional", "",
    `- [Full text of the site in French, Arabic and English](${url}/llms-full.txt)`,
    `- [Sitemap](${url}/sitemap.xml)`, ""
  ];
  return lines.join("\n");
}

const strip = (s) => s.replace(/<[^>]+>/g, "");

export function llmsFull(cfg, D) {
  const out = [`# ${cfg.name} — full text`, "", `Source: ${cfg.url}/ · Contact: ${cfg.email}`, ""];
  for (const L of [cfg.langs.find((l) => l.code === "en"), ...cfg.langs.filter((l) => l.code !== "en")]) {
    const T = D[L.code];
    out.push(`# ${L.nativeName} (${L.code})`, "", `URL: ${cfg.url + L.path}`, "", `## ${T["meta.title"]}`, "", T["meta.desc"], "", strip(T["hero.lead"]), "", `## ${T["svc.title"]}`, "", T["svc.lead"], "");
    for (const s of SERVICES) {
      out.push(`### ${T[s.key + ".t"]}`, "", T[s.key + ".p"], "");
      const bullets = Object.keys(T).filter((k) => k.startsWith(s.key + ".c")).sort();
      bullets.forEach((k) => out.push(`- ${T[k]}`));
      if (bullets.length) out.push("");
    }
    for (const P of cfg.products || []) {
      const k = (s) => strip(T[`${P.dict}.${s}`]);
      out.push(`## ${P.name} — ${k("card.pitch")}`, "", `URL: ${productUrl(cfg, P, L.code)}`, "", `${k("ld.desc")} Version ${P.version}, ${P.os}.`, "", k("lead"), "", `### ${k("how.title")}`, "");
      for (const n of PRODUCT.steps) out.push(`${n}. ${k(`s${n}.t`)}: ${k(`s${n}.p`)}`);
      out.push("", `### ${k("why.title")}`, "");
      for (const n of PRODUCT.why) out.push(`- ${k(`w${n}.t`)}: ${k(`w${n}.p`)}`);
      out.push("", `### ${k("feat.title")}`, "");
      for (const n of PRODUCT.features) out.push(`- ${k(`f${n}.t`)}: ${k(`f${n}.p`)}`);
      out.push("", `### ${k("who.title")}`, "");
      for (const n of PRODUCT.who) out.push(`- ${k(`u${n}.t`)}: ${k(`u${n}.p`)}`);
      out.push("", `### ${k("facts.t")}`, "", `- ${k("k1")}: ${P.version}`);
      for (const n of PRODUCT.facts.slice(1)) out.push(`- ${k(`k${n}`)}: ${k(`v${n}`)}`);
      out.push("", `### ${k("faq.title")}`, "");
      for (let i = 1; i <= PRODUCT.faq; i++) out.push(`#### ${k(`q${i}`)}`, "", k(`a${i}`), "");
    }
    if (cfg.clients && cfg.clients.length) out.push(`## ${T["clients.title"]}`, "", T["clients.lead"], "", ...cfg.clients.map((c) => `- ${c.name}`), "");
    out.push(`## ${T["method.title"]}`, "", T["method.lead"], "");
    for (let i = 1; i <= 5; i++) out.push(`${i}. ${T[`m${i}.t`]}: ${T[`m${i}.p`]}`);
    out.push("", `## ${T["about.title"]}`, "", T["about.p1"], "", T["about.who"], "", `### ${T["facts.t"]}`, "");
    for (let i = 1; i <= 5; i++) out.push(`- ${T[`facts.k${i}`]}: ${T[`facts.v${i}`]}`);
    out.push(`- ${T["facts.k6"]}: ${cfg.email}`, "", `## ${T["sit.title"]}`, "", T["sit.lead"], "");
    for (const { n } of SITUATIONS) out.push(`- ${T[`sit.${n}.q`]} → ${T[`sit.${n}.t`]}: ${T[`sit.${n}.p`]}`);
    out.push("", `## ${T["dev.title"]}`, "", T["dev.lead"], "", `### ${T["dev.how.t"]}`, "");
    for (let i = 1; i <= 5; i++) out.push(`- ${T[`dev.how.${i}`]}`);
    out.push("", `### ${T["dev.stack.t"]}`, "");
    for (const i of DEV_AREAS) out.push(`- ${T[`dev.s${i}.t`]}: ${T[`dev.s${i}.p`]}`);
    out.push("", `### ${T["dev.proof.t"]}`, "", T["dev.proof.p"], "");
    const links = [cfg.repo && `${T["dev.link.repo"]}: ${cfg.repo}`, ...profileText(cfg, T)].filter(Boolean);
    if (links.length) out.push(...links.map((l) => `- ${l}`), "");
    out.push(`## ${T["faq.eyebrow"]}`, "");
    for (let i = 1; i <= FAQ_COUNT; i++) out.push(`### ${T[`faq.q${i}`]}`, "", T[`faq.a${i}`], "");
  }
  return out.join("\n");
}
