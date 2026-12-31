// Generators for everything search engines and AI assistants read: JSON-LD, sitemap, robots.txt, llms.txt.
// Pure functions: (site config, dictionaries) -> strings. No dependencies.

export const SERVICES = [
  { id: "odoo", key: "svc.odoo", anchor: "odoo" },
  { id: "web", key: "svc.web", anchor: "web" },
  { id: "mobile", key: "svc.mob", anchor: "mobile" }
];
export const FAQ_COUNT = 6;
// The four promises of the "Why choose GrowDev" block (dictionary keys p<n>.t / p<n>.p) and the four pictures of "Follow one order" (story.<n>.t / .p)
export const PROMISES = [1, 4, 3];   // 2 (clear scope) repeated the method; 4 is now the 12 months of free support, backups and security guaranteed (owner, 19 Dec 2026)
export const STORY = [1, 2, 3, 4];
export const PLAN = [1, 2, 3];
const KNOWS = ["Odoo", "Python", "Django", "PostgreSQL", "Docker", "Nginx", "Linux", "Git", "JavaScript", "WordPress", "PrestaShop", "Flutter", "Kotlin", "Jetpack Compose", "Java", "Android"];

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

// The other pages ("pages" in src/site.json): /<folder>/ in French, /ar/<folder>/ and /en/<folder>/ beside the home pages.
// "kind" picks the template and the structured data: service (Odoo, Websites), products, contact, legal.
export const pagesOf = (cfg) => (Array.isArray(cfg.pages) ? cfg.pages : []);
// The price list (page of kind "prices", /tarifs/): its amounts are written once, in src/site.json "priceList", and the build prints them; the dictionaries hold only the words.
export const priceList = (cfg) => (cfg.priceList && Array.isArray(cfg.priceList.groups) ? cfg.priceList.groups : []);
/** An amount as each language writes it on this site: 1 080 DT, 1,080 DT, 1080 د.ت */
// The categories of the page ("priceList.categories"): a starting price ("start", a key of "prices.from"), the monthly Odoo plans ("plans"), or groups of packs. catKeys: where the words of a category are.
export const priceCats = (cfg) => (cfg.priceList && Array.isArray(cfg.priceList.categories) ? cfg.priceList.categories : []);
const START = { odoo: "svc.odoo", mobile: "svc.mob" };
export const catKeys = (pg, c) => (c.start ? { n: `nav.${c.start}`, t: `${START[c.start]}.t`, p: `${START[c.start]}.p`, from: `${START[c.start]}.from`, svc: START[c.start] } : { n: c.id === "web" ? "nav.web" : `${pg.dict}.cat.${c.id}.t`, t: `${pg.dict}.cat.${c.id}.t`, p: `${pg.dict}.cat.${c.id}.p` });
export const catGroups = (cfg, c) => (c.groups || []).map((id) => priceList(cfg).find((g) => g.id === id)).filter(Boolean);
// the lowest price of a category, shown in its link: { n, month }
export const catFrom = (cfg, c) => (c.start ? { n: cfg.prices.from[c.start], month: false } : { n: Math.min(...catGroups(cfg, c).flatMap((g) => Object.values(g.packs)).filter((n) => n !== null)), month: catGroups(cfg, c).every((g) => g.per === "month") });
export const planPoints = (T, id) => Object.keys(T).filter((k) => new RegExp(`^plan\\.${id}\\.c\\d+$`).test(k)).sort();
export const priceText = (n, lang) => (lang === "ar" ? `${n} د.ت` : `${String(n).replace(/\B(?=(\d{3})+$)/g, lang === "en" ? "," : "\u00a0")}\u00a0DT`);
/** The points of a pack, in order: <dict>.<group>.<pack>.c1, c2… */
export const packPoints = (T, pg, group, pack) => Object.keys(T).filter((k) => k.startsWith(`${pg.dict}.${group}.${pack}.c`)).sort();
export const pageById = (cfg, id) => pagesOf(cfg).find((p) => p && p.id === id);
export const subPath = (cfg, pg, lang) => cfg.langs.find((l) => l.code === lang).path + pg.folder + "/";
export const subUrl = (cfg, pg, lang) => cfg.url + subPath(cfg, pg, lang);
// The blocks a service page writes (dictionary keys <dict>.g<n>, c<n>, s<n>, x.c<n>, q<n> and a<n>)
export const SERVICE = { gains: [1, 2, 3, 4], scope: [1, 2, 3, 4, 5, 6], steps: [1, 2, 3, 4], extra: [1, 2, 3], faq: 5 };
// The trial e-invoice (kind "tool"): its questions (<dict>.q<n> / .a<n>) and the steps after the trial (<dict>.s<n>.t / .p)
export const TOOL = { steps: [1, 2, 3], faq: 5 };
// The Tunisian rules a service page may carry ("tunisia": true in src/site.json, the Odoo page): section #tunisie, keys <dict>.tn.title, tn.lead, tn.r<n>.t, tn.r<n>.p and tn.note
export const TUNISIA = { rows: [1, 2, 3, 4, 5] };
// The name of a page in the breadcrumb and in the lists: the word the menu already uses
const CRUMB = { odoo: "nav.odoo", web: "nav.web", mobile: "nav.mobile", efacture: "nav.efa", tarifs: "nav.prices", products: "nav.products", contact: "nav.contact", legal: "legal.crumb" };
// The name of a service in full ("Applications mobiles", "Prix d’Odoo"): the structured data, the links between the pages ("links" and "related" in src/site.json)
export const serviceNameKey = (pg) => `${(SERVICES.find((s) => s.id === pg.id) || { key: `svc.${pg.id}` }).key}.t`;
export const crumbKey = (pg) => CRUMB[pg.id] || (pg.kind === "service" ? serviceNameKey(pg) : `${pg.dict}.crumb`);   // WordPress, digital transformation and the price of Odoo (23 Dec 2026) use the name of the service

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
      ...(Number.isInteger(cfg.team) && cfg.team > 0 ? { numberOfEmployees: { "@type": "QuantitativeValue", value: cfg.team } } : {}),   // the team size the owner gave (18 Dec 2026)
      logo: { "@type": "ImageObject", url: url + "/assets/img/icon-512.png", width: 512, height: 512 },
      image: ctx.ogImage,
      slogan: T("foot.tag"),
      description: T("ld.desc"),
      email: cfg.email,
      address: { "@type": "PostalAddress", ...(cfg.city ? { addressLocality: cfg.city } : {}), addressCountry: "TN" },
      areaServed: AREA,
      knowsLanguage: cfg.langs.map((l) => l.code),
      knowsAbout: ["Odoo", "Odoo Community", "ERP", "Websites", "Online shops", "WordPress", "WooCommerce", "PrestaShop", "Mobile apps", "Flutter", "Kotlin", "E-invoicing in Tunisia (El Fatoora, TEIF)", "Digital transformation", "Business automation", "Python", "Django"],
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
      "@type": "Person", "@id": founder, name: cfg.founder, jobTitle: T("ld.founder.job"), url: page + "#about",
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
      provider: { "@id": org }, areaServed: AREA, url: pageById(cfg, s.id) ? subUrl(cfg, pageById(cfg, s.id), lang) : page + "#" + s.anchor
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
  const listing = pagesOf(cfg).find((p) => p.kind === "products");   // the products page, the middle level of the breadcrumb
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
      "@type": "Person", "@id": founder, name: cfg.founder, jobTitle: tr("ld.founder.job"), url: home + "#about", worksFor: { "@id": org },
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
        { "@type": "ListItem", position: 1, name: tr("bc.home"), item: home },
        ...(listing ? [{ "@type": "ListItem", position: 2, name: tr("nav.products"), item: subUrl(cfg, listing, lang) }] : []),
        { "@type": "ListItem", position: listing ? 3 : 2, name: P.name, item: page }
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

/** One @graph for one of the other pages ("pages" in src/site.json): the organisation, the founder, the site, the page and its breadcrumb, plus what the kind adds:
 *  service -> a Service (same @id as on the home page) and a FAQPage; tool -> a WebApplication and a FAQPage; products -> an ItemList of the products; contact -> a ContactPage with its contact point; legal -> nothing more.
 *  No price anywhere. ctx.tr(key) reads the page's own language and records the key as used. */
export function pageJsonLd(cfg, D, lang, pg, ctx) {
  const tr = ctx.tr, k = (x) => `${pg.dict}.${x}`;
  const url = cfg.url, page = subUrl(cfg, pg, lang), home = pageUrl(cfg, lang);
  const org = url + "/#organization", website = url + "/#website", founder = url + "/#founder";
  const webpage = page + "#webpage", crumbs = page + "#breadcrumb", service = url + "/#service-" + pg.id, list = page + "#products";
  const app = page + "#tool", isService = pg.kind === "service", isTool = pg.kind === "tool", isList = pg.kind === "products";
  const graph = [
    {
      "@type": ["Organization", "ProfessionalService"], "@id": org, name: cfg.name, url: url + "/",
      logo: { "@type": "ImageObject", url: url + "/assets/img/icon-512.png", width: 512, height: 512 },
      email: cfg.email, founder: { "@id": founder },
      ...(pg.kind === "contact" ? { contactPoint: { "@type": "ContactPoint", contactType: "sales", email: cfg.email, description: tr(k("ld.desc")), availableLanguage: cfg.langs.map((l) => l.englishName), areaServed: ["TN", "Africa", "Worldwide"] } } : {}),
      ...(cfg.sameAs && cfg.sameAs.length ? { sameAs: cfg.sameAs } : {})
    },
    {
      "@type": "Person", "@id": founder, name: cfg.founder, jobTitle: tr("ld.founder.job"), url: home + "#about", worksFor: { "@id": org },
      ...(personProfiles(cfg).length ? { sameAs: personProfiles(cfg) } : {})
    },
    { "@type": "WebSite", "@id": website, url: url + "/", name: cfg.name, publisher: { "@id": org }, inLanguage: cfg.langs.map((l) => l.code) },
    {
      "@type": pg.kind === "contact" ? ["WebPage", "ContactPage"] : isList ? ["WebPage", "CollectionPage"] : "WebPage",
      "@id": webpage, url: page, name: tr(k("meta.title")), description: tr(k("meta.desc")), inLanguage: lang,
      isPartOf: { "@id": website }, about: { "@id": isService ? service : isTool ? app : org }, breadcrumb: { "@id": crumbs },
      ...(isService || isTool ? { mainEntity: { "@id": isTool ? app : service } } : isList ? { mainEntity: { "@id": list } } : {}),
      primaryImageOfPage: { "@type": "ImageObject", url: ctx.ogImage, width: 1200, height: 630 },
      dateModified: ctx.lastmod
    },
    {
      "@type": "BreadcrumbList", "@id": crumbs,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: tr("bc.home"), item: home },
        { "@type": "ListItem", position: 2, name: tr(crumbKey(pg)), item: page }
      ]
    }
  ];
  if (isService) {
    graph.push({ "@type": "Service", "@id": service, name: tr(serviceNameKey(pg)), description: tr(k("ld.desc")), provider: { "@id": org }, areaServed: AREA, url: page });
  }
  // the trial tool: what it is, in the words of the page; no price, no rating, and "browserRequirements" says it runs in the browser
  if (isTool) graph.push({ "@type": "WebApplication", "@id": app, name: tr(crumbKey(pg)), url: page, description: tr(k("ld.desc")), applicationCategory: "BusinessApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", inLanguage: cfg.langs.map((l) => l.code), provider: { "@id": org }, mainEntityOfPage: { "@id": webpage } });
  if (isService || isTool) {
    graph.push({
      "@type": "FAQPage", "@id": page + "#faq", url: page + "#faq", inLanguage: lang, isPartOf: { "@id": webpage },
      mainEntity: Array.from({ length: isTool ? TOOL.faq : SERVICE.faq }, (_, i) => ({ "@type": "Question", name: tr(k(`q${i + 1}`)), acceptedAnswer: { "@type": "Answer", text: tr(k(`a${i + 1}`)) } }))
    });
  }
  if (isList) graph.push({
    "@type": "ItemList", "@id": list, name: tr(k("h1")), description: tr(k("ld.desc")),
    itemListElement: (cfg.products || []).map((P, i) => ({ "@type": "ListItem", position: i + 1, name: P.name, url: productUrl(cfg, P, lang) }))
  });
  return { "@context": "https://schema.org", "@graph": graph };
}

export function sitemap(cfg, lastmod) {
  // one group per page: the home page, then every product page; each page lists all its language versions and x-default
  const groups = [(l) => cfg.url + l.path, ...pagesOf(cfg).map((pg) => (l) => subUrl(cfg, pg, l.code)), ...(cfg.products || []).map((P) => (l) => productUrl(cfg, P, l.code))];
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

// Only the clients that agreed to be shown ("confirmed": true in src/site.json) are named anywhere.
export const shownClients = (cfg) => (Array.isArray(cfg.clients) ? cfg.clients : []).filter((c) => c && c.confirmed === true);

export function llms(cfg, D) {
  const E = D.en, url = cfg.url;
  const en = cfg.langs.find((l) => l.code === "en");
  const clients = shownClients(cfg);
  const lines = [
    `# ${cfg.name}`, "",
    `> ${E["ld.desc"]}`, "",
    "## Key facts", "",
    `- Name: ${cfg.name} (slogan: "${E["foot.tag"]}")`,
    `- Services: ${E["ld.fact.services"]}`,
    `- Based in: ${E["foot.where"]}`,
    `- Languages: ${E["foot.langs"]}`,
    `- How it starts: ${E["ld.fact.talk"]}`,
    ...(cfg.prices && cfg.prices.plans ? [`- ${E["plans.title"]}: ${Object.keys(cfg.prices.plans).map((id) => `${E[`plan.${id}.t`]} ${E[`plan.${id}.price`]}`).join(", ")}, ${E["plans.per"]}`] : []),
    `- Founder: ${cfg.founder}, ${lcFirst(E["ld.founder.job"])}`,
    ...["github", "linkedin"].filter((k) => cfg.profiles && cfg.profiles[k]).map((k) => `- Founder's ${k === "github" ? "GitHub" : "LinkedIn"}: ${cfg.profiles[k]}`),
    `- Contact: ${cfg.email}`, "",
    "## Pages", "",
    ...cfg.langs.map((l) => `- [${l.nativeName}](${url + l.path}): ${D[l.code]["meta.desc"]}`), "",
    "## Services", "",
    ...SERVICES.flatMap((s) => {
      const pg = pageById(cfg, s.id);
      if (!pg) return [`- [${E[s.key + ".t"]}](${url + en.path}#${s.anchor}): ${E[s.key + ".p"]}`];
      return [`- [${E[s.key + ".t"]}](${subUrl(cfg, pg, "en")}): ${E[s.key + ".p"]}`,
        ...cfg.langs.filter((l) => l.code !== "en").map((l) => `- [${D[l.code][s.key + ".t"]} (${l.name})](${subUrl(cfg, pg, l.code)}): ${D[l.code][`${pg.dict}.meta.desc`]}`)];
    }), "",
    ...(cfg.products && cfg.products.length ? ["## Products", "", ...cfg.products.flatMap((P) => [
      `- [${P.name}](${productUrl(cfg, P, "en")}): ${E[`${P.dict}.ld.desc`]} Version ${P.version}, ${P.os}.`,
      ...cfg.langs.filter((l) => l.code !== "en").map((l) => `- [${P.name} (${l.name})](${productUrl(cfg, P, l.code)}): ${D[l.code][`${P.dict}.meta.desc`]}`)
    ]), ""] : []),
    ...(pagesOf(cfg).some((pg) => !SERVICES.some((s) => s.id === pg.id)) ? ["## More pages", "", ...pagesOf(cfg).filter((pg) => !SERVICES.some((s) => s.id === pg.id)).flatMap((pg) => [   // every page that is not one of the three services: WordPress, digital transformation, price of Odoo and e-invoicing (23 Dec 2026), products, contact, legal
      `- [${E[crumbKey(pg)]}](${subUrl(cfg, pg, "en")}): ${E[`${pg.dict}.meta.desc`]}`,
      ...cfg.langs.filter((l) => l.code !== "en").map((l) => `- [${D[l.code][crumbKey(pg)]} (${l.name})](${subUrl(cfg, pg, l.code)}): ${D[l.code][`${pg.dict}.meta.desc`]}`)
    ]), ""] : []),
    ...(clients.length ? ["## Clients", "", ...clients.map((c) => `- ${c.name}`), ""] : []),
    "## FAQ", "",
    ...Array.from({ length: FAQ_COUNT }, (_, i) => `- [${E[`faq.q${i + 1}`]}](${url + en.path}#faq): ${firstSentence(E[`faq.a${i + 1}`])}`), "",
    "## Optional", "",
    `- [Full text of the site in French, Arabic and English](${url}/llms-full.txt)`,
    `- [Sitemap](${url}/sitemap.xml)`, ""
  ];
  return lines.join("\n");
}

const strip = (s) => s.replace(/<[^>]+>/g, "");

// One section per page and language in llms-full.txt: what the page says, in the words of the page.
function pageSection(out, cfg, T, L, pg) {
  const k = (x) => strip(T[`${pg.dict}.${x}`]);
  out.push(`## ${k("meta.title")}`, "", `URL: ${subUrl(cfg, pg, L.code)}`, "", k("meta.desc"), "");
  if (pg.kind === "service") {
    out.push(k("lead"), "", `### ${k("gain.title")}`, "");
    for (const n of SERVICE.gains) out.push(`- ${k(`g${n}.t`)}: ${k(`g${n}.p`)}`);
    out.push("", `### ${k("scope.title")}`, "", k("scope.lead"), "");
    for (const n of SERVICE.scope) out.push(`- ${k(`c${n}.t`)}: ${k(`c${n}.p`)}`);
    if (pg.tunisia) { out.push("", `### ${k("tn.title")}`, "", k("tn.lead"), ""); for (const n of TUNISIA.rows) out.push(`- ${k(`tn.r${n}.t`)}: ${k(`tn.r${n}.p`)}`); out.push("", k("tn.note")); }
    out.push("", `### ${k("steps.title")}`, "");
    for (const n of SERVICE.steps) out.push(`${n}. ${k(`s${n}.t`)}: ${k(`s${n}.p`)}`);
    out.push("", `### ${k("x.title")}`, "", k("x.p"), "");
    for (const n of SERVICE.extra) out.push(`- ${k(`x.c${n}`)}`);
    out.push("", k("x.note"), "", `### ${k("faq.title")}`, "");
    for (let i = 1; i <= SERVICE.faq; i++) out.push(`#### ${k(`q${i}`)}`, "", k(`a${i}`), "");
  } else if (pg.kind === "tool") {
    out.push(k("lead"), "", k("drop.privacy"), "", k("drop.tip"), "", k("r.note"), "", `### ${k("s.title")}`, "", k("s.lead"), "");
    for (const n of TOOL.steps) out.push(`${n}. ${k(`s${n}.t`)}: ${k(`s${n}.p`)}`);
    out.push("", `### ${k("faq.title")}`, "");
    for (let i = 1; i <= TOOL.faq; i++) out.push(`#### ${k(`q${i}`)}`, "", k(`a${i}`), "");
  } else if (pg.kind === "prices") {
    out.push(k("lead"), "", k("note"), "");
    for (const c of priceCats(cfg)) {
      const K = catKeys(pg, c);
      out.push(`### ${T[K.t]}`, "", strip(T[K.p]), "");
      if (c.start) out.push(`- ${T[K.from]}`, "");
      if (c.plans) {
        out.push(`#### ${T["plans.title"]}`, "", T["plans.lead"], "");
        for (const id of Object.keys(cfg.prices.plans)) out.push(`- ${T[`plan.${id}.t`]} (${T[`plan.${id}.price`]} ${T["plans.per"]}): ${planPoints(T, id).map((x) => T[x]).join("; ")}`);
        out.push("");
      }
      for (const g of catGroups(cfg, c)) {
        out.push(`#### ${k(`${g.id}.t`)}`, "", k(`${g.id}.p`), "");
        for (const [id, n] of Object.entries(g.packs)) out.push(`- ${k(`${g.id}.${id}.t`)} (${n === null ? k("quote") : `${priceText(n, L.code)} ${g.per === "month" ? T["plans.per"] : k("per")}`}): ${packPoints(T, pg, g.id, id).map((x) => strip(T[x])).join("; ")}`);
        out.push("");
      }
    }
    out.push(`### ${T["svc.efacture.t"]}`, "", k("efa.p"), "");
  } else if (pg.kind === "products") {
    out.push(k("lead"), "");
    for (const P of cfg.products || []) out.push(`- ${P.name}: ${strip(T[`${P.dict}.card.kind`])}. ${strip(T[`${P.dict}.card.p`])} Version ${P.version}, ${P.os}.`);
    out.push("", `### ${k("custom.title")}`, "", k("custom.p"), "");
  } else if (pg.kind === "contact") {
    out.push(k("lead"), "", `### ${k("ask.title")}`, "");
    for (const n of [1, 2, 3]) out.push(`- ${k(`ask.${n}.t`)}: ${k(`ask.${n}.p`)}`);
    out.push("", `### ${k("next.title")}`, "");
    for (const n of [1, 2, 3]) out.push(`${n}. ${k(`next.${n}.t`)}: ${k(`next.${n}.p`)}`);
    out.push("", `${cfg.email}${cfg.whatsapp ? ` · WhatsApp +${cfg.whatsapp}` : ""}`, "");
  } else if (pg.kind === "legal") {
    out.push(k("updated"), "");
    for (const [t, ps] of [["pub.title", ["pub.p"]], ["host.title", ["host.p"]], ["data.title", ["data.p1", "data.p2", "data.p3", "data.p4"]], ["cookies.title", ["cookies.p"]], ["ip.title", ["ip.p"]]]) {
      out.push(`### ${k(t)}`, "");
      for (const p of ps) out.push(k(p), "");
    }
  }
}

export function llmsFull(cfg, D) {
  const out = [`# ${cfg.name} — full text`, "", `Source: ${cfg.url}/ · Contact: ${cfg.email}`, ""];
  const clients = shownClients(cfg);
  for (const L of [cfg.langs.find((l) => l.code === "en"), ...cfg.langs.filter((l) => l.code !== "en")]) {
    const T = D[L.code];
    out.push(`# ${L.nativeName} (${L.code})`, "", `URL: ${cfg.url + L.path}`, "", `## ${T["meta.title"]}`, "", T["meta.desc"], "", `${T["hero.l1"]} ${T["hero.l2"]}`, "", strip(T["hero.lead"]), "", T["hero.free"], "", `## ${T["svc.title"]}`, "", T["svc.lead"], "");
    for (const s of SERVICES) {
      out.push(`### ${T[s.key + ".t"]}`, "", T[s.key + ".q"], "", T[s.key + ".p"], "");
      const bullets = Object.keys(T).filter((k) => k.startsWith(s.key + ".c") && k !== s.key + ".cta").sort();
      bullets.forEach((k) => out.push(`- ${T[k]}`));
      if (bullets.length) out.push("");
      if (T[s.key + ".from"]) out.push(T[s.key + ".from"], "");
    }
    // the monthly Odoo support plans: one line, as on the page; their detail is with the price list
    if (cfg.prices && cfg.prices.plans) out.push(T["plans.more"], "");
    for (const P of cfg.products || []) {
      const k = (s) => strip(T[`${P.dict}.${s}`]);
      out.push(`## ${P.name} — ${k("meta.title")}`, "", `URL: ${productUrl(cfg, P, L.code)}`, "", `${k("ld.desc")} Version ${P.version}, ${P.os}.`, "", k("lead"), "", `### ${k("how.title")}`, "");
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
    for (const pg of pagesOf(cfg)) pageSection(out, cfg, T, L, pg);
    out.push(`## ${T["story.title"]}`, "", T["story.lead"], "");
    for (const n of STORY) out.push(`${n}. ${T[`story.${n}.t`]}: ${T[`story.${n}.p`]}`);
    out.push("", `## ${T["how.title"]}`, "");
    for (const n of PLAN) out.push(`${n}. ${T[`how.${n}.t`]}: ${T[`how.${n}.p`]}`);
    out.push("", T["how.audit"], "", `## ${T["trust.title"]}`, "", `${T["trust.name"]}, ${T["trust.role"]}.`, "");
    for (const n of PROMISES) out.push(`- ${T[`p${n}.t`]}: ${T[`p${n}.p`]}`);
    out.push("");
    if (clients.length) out.push(`## ${T["hero.proof"]}`, "", ...clients.map((c) => `- ${c.name}`), "");
    out.push(`## ${T["faq.title"]}`, "");
    for (let i = 1; i <= FAQ_COUNT; i++) out.push(`### ${T[`faq.q${i}`]}`, "", T[`faq.a${i}`], "");
    out.push(`## ${T["contact.title"]}`, "", T["contact.lead"], "", T["contact.ask"], "", `${cfg.email}${cfg.whatsapp ? ` · WhatsApp +${cfg.whatsapp}` : ""}`, "");
  }
  return out.join("\n");
}
