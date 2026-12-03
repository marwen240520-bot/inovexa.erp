#!/usr/bin/env node
// Cliquet de qualité de l'interface : la dette connue ne peut que DIMINUER.
//
//   npm run quality              échoue si un compteur dépasse sa valeur de référence (quality-baseline.json)
//   npm run quality -- --update  enregistre les nouvelles valeurs (à faire quand un compteur a baissé)
//
// Compteurs suivis :
//   rawTokenReads      lectures directes du jeton hors lib/token.ts (doit rester à 0 ; aussi interdit par ESLint)
//   rawFetchCalls      appels fetch() écrits à la main dans les écrans (à remplacer par api() de lib/api.ts)
//   inlineStyles       objets style={{ … }} (à remplacer par des classes Tailwind / des composants)
//   filesOver1000Lines fichiers de plus de 1 000 lignes (à découper)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const baselineFile = join(root, "quality-baseline.json");
const DIRS = ["app", "components", "lib", "contexts", "hooks"];
// Couche technique qui a le droit d'appeler fetch() : le client de l'API et ce qui l'entoure.
const FETCH_INFRA = new Set(["lib/api.ts", "lib/apiCache.ts", "lib/saas.ts", "lib/cookieAuth.ts", "lib/company-profile.ts", "lib/routeData.ts", "lib/token.ts"]);

function files(dir) {
  const out = [];
  let entries = [];
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

const count = (text, re) => (text.match(re) || []).length;
const current = { rawTokenReads: 0, rawFetchCalls: 0, inlineStyles: 0, filesOver1000Lines: 0 };
const bigFiles = [];
for (const file of DIRS.flatMap((d) => files(join(root, d)))) {
  const rel = relative(root, file).split("\\").join("/");
  const text = readFileSync(file, "utf8");
  if (rel !== "lib/token.ts") current.rawTokenReads += count(text, /localStorage\.(getItem|setItem|removeItem)\((["'])token\2\)/g);
  if (!FETCH_INFRA.has(rel) && !rel.startsWith("app/api/")) current.rawFetchCalls += count(text, /\bfetch\(/g);
  current.inlineStyles += count(text, /style=\{\{/g);
  const lines = text.split("\n").length;
  if (lines > 1000) { current.filesOver1000Lines++; bigFiles.push(`${rel} (${lines})`); }
}

if (process.argv.includes("--update")) {
  writeFileSync(baselineFile, JSON.stringify(current, null, 2) + "\n");
  console.log("Valeurs de référence enregistrées :", current);
  process.exit(0);
}

const baseline = JSON.parse(readFileSync(baselineFile, "utf8"));
let failed = false;
for (const [key, value] of Object.entries(current)) {
  const ref = baseline[key];
  if (ref === undefined) continue;
  if (value > ref) { failed = true; console.log(`✘ ${key} : ${value} (référence ${ref}) — la dette augmente.`); }
  else if (value < ref) console.log(`✔ ${key} : ${value} (référence ${ref}) — en baisse : lancez « npm run quality -- --update » et commitez.`);
  else console.log(`· ${key} : ${value}`);
}
if (failed) {
  console.log("\nRemèdes : lib/token.ts pour le jeton, api() de lib/api.ts pour les appels, classes Tailwind au lieu de style={{…}}, découper les gros fichiers.");
  if (bigFiles.length) console.log("Fichiers de plus de 1 000 lignes :\n  " + bigFiles.join("\n  "));
}
process.exit(failed ? 1 : 0);
