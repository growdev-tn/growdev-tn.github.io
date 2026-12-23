// Makes the example invoice of the trial page (/essai-facture-electronique/): site/assets/efacture/exemple.pdf, one A4 page with real text, like the PDF of an invoicing program.
// Everything in it is made up and says so: the companies, the tax numbers (their control letter is right, so that the checks of the page pass) and the amounts.
// The page reads it with the same code as a visitor's own invoice, and tools/check.mjs checks that the file is there and small.
// Needs Playwright, like make-og.cjs, on the developer machine only.     Run: node tools/make-sample.cjs, then the build
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "site", "assets", "efacture", "exemple.pdf");
const font = fs.readFileSync(path.join(ROOT, "site", "assets", "fonts", "manrope-latin-wght.woff2")).toString("base64");

const LINES = [["Maintenance informatique, décembre 2026", 1, 450], ["Installation d’un poste de travail", 3, 80], ["Formation de l’équipe (heures)", 4, 60]];
const RATE = 19, STAMP = 1;
const dt = (n) => n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(/\s/g, " ");
const ht = LINES.reduce((s, l) => s + l[1] * l[2], 0), tva = Math.round(ht * RATE * 10) / 1000;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Facture d’exemple</title><style>
@font-face{font-family:Manrope;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:200 800}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{width:210mm;padding:18mm;font:400 10.5pt/1.5 Manrope,sans-serif;color:#101828}
.top{display:flex;justify-content:space-between;align-items:flex-start}
h1{font-size:22pt;line-height:1.2;color:#0f6b4f}
b{font-weight:700}
.who{display:flex;justify-content:space-between;margin-top:14mm}
.who>div{width:80mm}
.who .to{padding:5mm;border:1px solid #d0d5dd;border-radius:3mm}
.k{color:#475467}
table{width:100%;margin-top:14mm;border-collapse:collapse}
th,td{padding:3mm 2mm;border-bottom:1px solid #d0d5dd;text-align:right;font-variant-numeric:tabular-nums}
th{font-weight:700;background:#f4f6f3}
th:first-child,td:first-child{text-align:left}
.sums{width:80mm;margin:8mm 0 0 auto}
.sums div{display:flex;justify-content:space-between;padding:1.6mm 2mm}
.sums .all{border-top:2px solid #0f6b4f;font-weight:700;font-size:12pt}
.note{margin-top:20mm;padding-top:4mm;border-top:1px solid #d0d5dd;color:#475467;font-size:9pt}
</style></head><body>
<div class="top"><h1>Facture</h1><div style="text-align:right"><p>N° : <b>FA-2026-0042</b></p><p>Date : 15/12/2026</p><p>Échéance : 14/01/2027</p></div></div>
<div class="who">
  <div><p><b>Société Exemple SARL</b></p><p>12 rue de l’Exemple</p><p>2013 Ben Arous</p><p>MF : 1234567R/A/M/000</p></div>
  <div class="to"><p class="k">Client :</p><p><b>Entreprise Modèle SUARL</b></p><p>5 avenue de l’Essai</p><p>1002 Tunis</p><p>MF : 1111111F/A/M/000</p></div>
</div>
<table><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire HT</th><th>TVA</th><th>Total HT</th></tr></thead><tbody>
${LINES.map(([d, q, p]) => `<tr><td>${d}</td><td>${q}</td><td>${dt(p)}</td><td>${RATE} %</td><td>${dt(q * p)}</td></tr>`).join("\n")}
</tbody></table>
<div class="sums"><div><span>Total HT</span><span>${dt(ht)}</span></div><div><span>TVA ${RATE} %</span><span>${dt(tva)}</span></div><div><span>Timbre fiscal</span><span>${dt(STAMP)}</span></div><div class="all"><span>Total TTC</span><span>${dt(ht + tva + STAMP)} DT</span></div></div>
<p class="note">Facture d’exemple : les entreprises, les matricules et les montants sont inventés.</p>
</body></html>`;

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await page.pdf({ path: OUT, format: "A4", printBackground: true, tagged: false });
  await browser.close();
  console.log(`${path.relative(ROOT, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
})().catch((e) => { console.error("make-sample: " + e.message); process.exit(1); });
