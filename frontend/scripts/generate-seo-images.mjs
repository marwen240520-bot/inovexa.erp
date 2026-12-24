// scripts/generate-seo-images.mjs — régénère les images de référencement du site public :
//   public/images/og/inovexa-erp-{fr,en,es}.png      image de partage 1200×630 (réseaux sociaux, messageries, Google Discover)
//   public/images/icons/icon-192.png, icon-512.png   icônes du manifeste (app/manifest.ts)
//   public/images/icons/icon-maskable-512.png        même icône avec marge de sécurité (masques Android)
//   public/images/icons/apple-touch-icon.png         icône 180×180 de l'écran d'accueil iPhone / iPad
//   public/images/logo-92.png                        logo des en-têtes et pieds de page publics (affiché à 46×39 px ; logo.png fait 256×214, 42 Ko)
//   public/images/hero/hero-<largeur>-<empreinte>.{avif,webp}   image de fond de l'accueil (public/images/3.png) en 4 largeurs, noms à empreinte
//                                                    (cache d'un an, voir next.config.js) ; lib/site/heroImages.ts est (ré)écrit avec leurs adresses
// Les textes reprennent ceux du site (components/home/homeSeo.ts) : aucune promesse ni chiffre ajouté.
// À lancer depuis frontend/ :  node scripts/generate-seo-images.mjs
// Prérequis : « sharp » (installé avec Next.js) et la police Poppins installée sur la machine (rendu du texte des images de partage).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMAGES = path.join(ROOT, "public", "images");
const MARK_SVG = path.join(IMAGES, "logo-inovexa-mark.svg");

const TEXTS = {
  fr: {
    title: ["ERP gratuit,", "100 % en ligne"],
    lines: ["Ventes, stock, factures, comptabilité,", "paie et caisse dans une seule application."],
    pill: "Sans carte bancaire",
  },
  en: {
    title: ["Free, 100% online", "ERP software"],
    lines: ["Sales, inventory, invoicing, accounting,", "payroll and point of sale in one app."],
    pill: "No credit card",
  },
  es: {
    title: ["ERP gratuito,", "100 % en línea"],
    lines: ["Ventas, inventario, facturas, contabilidad,", "nómina y caja en una sola aplicación."],
    pill: "Sin tarjeta",
  },
};

const esc = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function ogSvg(lang) {
  const t = TEXTS[lang];
  const pillWidth = 40 + t.pill.length * 15.5;
  return `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1030"/><stop offset="0.6" stop-color="#1b1260"/><stop offset="1" stop-color="#43198a"/></linearGradient>
    <radialGradient id="glow" cx="0.80" cy="0.46" r="0.46"><stop offset="0" stop-color="#8b5cf6" stop-opacity="0.60"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></radialGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b2fc9"/><stop offset="0.45" stop-color="#6a3fe0"/><stop offset="0.72" stop-color="#b244d6"/><stop offset="0.9" stop-color="#f0569a"/><stop offset="1" stop-color="#fda85a"/></linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect y="616" width="1200" height="14" fill="url(#bar)"/>
  <text x="72" y="118" font-family="Poppins" font-weight="800" font-size="34" letter-spacing="6" fill="#ffffff">INOVEXA <tspan fill="#b2aefc" font-size="26" letter-spacing="8">ERP</tspan></text>
  <text x="72" y="262" font-family="Poppins" font-weight="800" font-size="74" fill="#ffffff">${esc(t.title[0])}</text>
  <text x="72" y="350" font-family="Poppins" font-weight="800" font-size="74" fill="#ffffff">${esc(t.title[1])}</text>
  <text x="72" y="428" font-family="Poppins" font-weight="500" font-size="27" fill="#d6d7ff">${esc(t.lines[0])}</text>
  <text x="72" y="468" font-family="Poppins" font-weight="500" font-size="27" fill="#d6d7ff">${esc(t.lines[1])}</text>
  <rect x="72" y="508" rx="26" ry="26" width="${pillWidth}" height="52" fill="#ffffff" fill-opacity="0.14" stroke="#ffffff" stroke-opacity="0.35"/>
  <text x="${72 + 22}" y="543" font-family="Poppins" font-weight="600" font-size="24" fill="#ffffff">${esc(t.pill)}</text>
  <text x="1128" y="578" text-anchor="end" font-family="Poppins" font-weight="600" font-size="24" fill="#b2aefc">www.inovexa-erp.com</text>
</svg>`;
}

async function markPng(size) {
  return sharp(MARK_SVG, { density: 600 }).resize(size, size, { fit: "inside", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

async function writeOg() {
  const dir = path.join(IMAGES, "og");
  fs.mkdirSync(dir, { recursive: true });
  const mark = await markPng(330);
  const meta = await sharp(mark).metadata();
  for (const lang of Object.keys(TEXTS)) {
    const out = path.join(dir, `inovexa-erp-${lang}.png`);
    await sharp(Buffer.from(ogSvg(lang)))
      .composite([{ input: mark, left: Math.round(880 - (meta.width ?? 330) / 2 + 120), top: Math.round(315 - (meta.height ?? 330) / 2 - 30) }])
      .png({ compressionLevel: 9, palette: true, quality: 92 })
      .toFile(out);
    console.log("écrit", path.relative(ROOT, out), `${(fs.statSync(out).size / 1024).toFixed(0)} Ko`);
  }
}

/** Icône : le logo sur fond blanc ; `safe` = part du carré occupée par le logo (0,62 pour une icône « maskable »). */
async function icon(size, safe, out) {
  const inner = Math.round(size * safe);
  const mark = await markPng(inner);
  const meta = await sharp(mark).metadata();
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } })
    .composite([{ input: mark, left: Math.round((size - (meta.width ?? inner)) / 2), top: Math.round((size - (meta.height ?? inner)) / 2) }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log("écrit", path.relative(ROOT, out), `${(fs.statSync(out).size / 1024).toFixed(1)} Ko`);
}

async function writeIcons() {
  const dir = path.join(IMAGES, "icons");
  fs.mkdirSync(dir, { recursive: true });
  await icon(192, 0.82, path.join(dir, "icon-192.png"));
  await icon(512, 0.82, path.join(dir, "icon-512.png"));
  await icon(512, 0.62, path.join(dir, "icon-maskable-512.png"));
  await icon(180, 0.82, path.join(dir, "apple-touch-icon.png"));
}

// ─── Image de fond de l'accueil ───────────────────────────────────────────────────────────────────────────────────
const HERO_SOURCE = path.join(IMAGES, "3.png");
const HERO_WIDTHS = [640, 960, 1280, 1672];

async function writeHero() {
  const dir = path.join(IMAGES, "hero");
  fs.mkdirSync(dir, { recursive: true });
  for (const old of fs.readdirSync(dir)) if (/^hero-\d+-[0-9a-f]+\.(avif|webp)$/.test(old)) fs.unlinkSync(path.join(dir, old));
  const meta = await sharp(HERO_SOURCE).metadata();
  const width = meta.width ?? 1672;
  const height = meta.height ?? 941;
  const urls = { avif: [], webp: [] };
  for (const w of HERO_WIDTHS) {
    const h = Math.round((height * w) / width);
    const base = sharp(HERO_SOURCE).resize(w, h, { fit: "fill", kernel: "lanczos3" });
    const variants = {
      avif: await base.clone().avif({ quality: 52, effort: 7 }).toBuffer(),
      webp: await base.clone().webp({ quality: 80, effort: 6 }).toBuffer(),
    };
    for (const [ext, buffer] of Object.entries(variants)) {
      const hash = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 10);
      const file = `hero-${w}-${hash}.${ext}`;
      fs.writeFileSync(path.join(dir, file), buffer);
      urls[ext].push(`/images/hero/${file} ${w}w`);
      console.log("écrit", `public/images/hero/${file}`, `${(buffer.length / 1024).toFixed(0)} Ko`);
    }
  }
  const fallback = urls.webp.find((entry) => entry.endsWith(" 1280w")).replace(/ 1280w$/, "");
  fs.writeFileSync(
    path.join(ROOT, "lib", "site", "heroImages.ts"),
    `// lib/site/heroImages.ts — GÉNÉRÉ par scripts/generate-seo-images.mjs : ne pas modifier à la main.
// Image de fond de l'accueil (public/images/3.png, ${width}×${height}) en AVIF et WebP, ${HERO_WIDTHS.length} largeurs, noms à empreinte (cache d'un an).
export const HERO_WIDTH = ${width};
export const HERO_HEIGHT = ${height};
export const HERO_SIZES = "100vw";
export const HERO_AVIF_SRCSET = ${JSON.stringify(urls.avif.join(", "))};
export const HERO_WEBP_SRCSET = ${JSON.stringify(urls.webp.join(", "))};
/** Image de repli (navigateur sans AVIF ni WebP dans <picture>) : WebP 1280 px. */
export const HERO_FALLBACK = ${JSON.stringify(fallback)};
`,
  );
  console.log("écrit lib/site/heroImages.ts");
}

async function writeLogo() {
  const out = path.join(IMAGES, "logo-92.png");
  await sharp(path.join(IMAGES, "logo.png"))
    .resize(92, 77, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: "lanczos3" })
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(out);
  console.log("écrit", path.relative(ROOT, out), `${(fs.statSync(out).size / 1024).toFixed(1)} Ko`);
}

await writeOg();
await writeLogo();
await writeIcons();
await writeHero();
