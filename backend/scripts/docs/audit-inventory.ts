/**
 * Génère docs/AUDIT-INVENTAIRE.md : inventaire RÉEL de la plateforme (Phase 1 de l'audit).
 *
 *   DATABASE_URL=postgres://… npx ts-node -T scripts/docs/audit-inventory.ts
 *
 * Ce que le script fait : il LIT le code (contrôleurs, routes, DTO, entités, tests, appels de l'interface) et, si DATABASE_URL
 * est défini, il interroge le catalogue PostgreSQL (tables, RLS, politiques). Ce qu'il ne fait pas : il n'exécute aucun test et
 * ne prouve donc pas qu'une fonctionnalité marche. « Présent dans le code » n'est pas « vérifié » ; les tests réellement
 * exécutés sont dans docs/AUDIT-PHASE1-RAPPORT.md. Sans DATABASE_URL, la section « Isolation » est omise (jamais inventée).
 * Les colonnes « indice » sont des heuristiques de lecture du code : elles orientent la vérification, elles ne la remplacent pas.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs';
import { dirname, join, relative, sep } from 'path';
import { Client } from 'pg';
import { resourceForPath } from '../../src/modules/auth/permissions.service';
import { ALL_PACKS } from '../../src/modules/sector-modules/sector-modules.defs';
import { maturityOf } from '../../src/modules/sector-modules/sector-modules.maturity';

const BACKEND = join(__dirname, '..', '..');
const REPO = join(BACKEND, '..');
const SRC = join(BACKEND, 'src');
const FRONT = join(REPO, 'frontend');

// ───────────────────────────── Parcours du dépôt ─────────────────────────────
const SKIP = new Set(['node_modules', 'dist', '.next', 'coverage', 'test-results', '.git']);
function walk(dir: string, accept: (file: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, accept, out);
    else if (accept(p)) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(REPO, p).split(sep).join('/');
const read = (p: string) => readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const countCalls = (text: string, re: RegExp) => (text.match(re) ?? []).length;

// ───────────────────────────── Index des types ─────────────────────────────
const allTs = walk(SRC, (f) => f.endsWith('.ts'));
/** Classes (exportées OU locales au fichier : beaucoup de DTO sont déclarés dans leur contrôleur) avec leur texte. */
const classText = new Map<string, string>();
const nonClassTypes = new Set<string>();
/** Corps des `interface` / `type` objet, pour lire leurs champs. */
const typeText = new Map<string, string>();
for (const f of allTs) {
  const text = read(f);
  const starts: Array<{ name: string; at: number }> = [];
  for (const m of text.matchAll(/^[ \t]*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/gm)) starts.push({ name: m[1], at: m.index! });
  starts.forEach((s, i) => { if (!classText.has(s.name)) classText.set(s.name, text.slice(s.at, i + 1 < starts.length ? starts[i + 1].at : text.length)); });
  for (const t of text.matchAll(/^[ \t]*(?:export\s+)?(?:interface|type)\s+(\w+)/gm)) {
    nonClassTypes.add(t[1]);
    // Corps de l'interface ou du type objet : accolades équilibrées (utile pour lire les paramètres de requête d'un `@Query() q: ListQuery`).
    const open = text.indexOf('{', t.index!);
    if (open < 0 || open - t.index! > 200) continue;
    let depth = 0;
    let end = open;
    for (; end < text.length; end++) { if (text[end] === '{') depth++; else if (text[end] === '}') { depth--; if (depth === 0) break; } }
    typeText.set(t[1], text.slice(open, end + 1));
  }
}
/** Décorateur de validation : tout décorateur de propriété qui n'est pas purement documentaire (Swagger) ni d'entité. Les décorateurs maison (@OneOf, @Money…) comptent. */
const VALIDATOR = /@(?!Api\w*\(|Expose\(|Exclude\(|Injectable\(|Entity\(|Column\(|PrimaryGeneratedColumn\(|Index\(|StrictFields\(\))\w+\s*\(/;
/** Une classe est validée si elle porte un décorateur de validation, ou hérite (extends, PartialType, OmitType…) d'une classe qui en porte un. */
function isValidated(name: string, seen = new Set<string>()): boolean {
  if (seen.has(name)) return false;
  seen.add(name);
  const text = classText.get(name);
  if (!text) return false;
  const head = text.split('{')[0];
  const body = text.slice(head.length);
  if (VALIDATOR.test(body)) return true;
  const parents = [...head.matchAll(/\b([A-Z][A-Za-z0-9_]*)\b/g)].map((m) => m[1]).filter((n) => n !== name && !/^(PartialType|OmitType|PickType|IntersectionType|Type|Dto)$/.test(n));
  return parents.some((n) => isValidated(n, seen));
}

// ───────────────────────────── Analyse des contrôleurs ─────────────────────────────
type Verb = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type BodyKind = 'none' | 'dto' | 'dto-sans-decorateur' | 'interface' | 'inline' | 'any' | 'non-resolu';
interface BodyInfo { kind: BodyKind; type: string }
interface RouteInfo {
  verb: Verb; path: string; handler: string; body: BodyInfo; queryNames: string[]; queryType: string | null; queryLoose: boolean;
  text: string; uiCalls: number;
}
interface ControllerInfo { file: string; dir: string; className: string; base: string; guards: string[]; routes: RouteInfo[]; handlerChecks: string[] }

/** Texte entre la parenthèse ouvrante en `open` et sa parenthèse fermante (chaînes de caractères respectées). */
function balanced(text: string, open: number): { inner: string; end: number } {
  let depth = 0;
  let quote = '';
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return { inner: text.slice(open + 1, i), end: i }; }
  }
  return { inner: text.slice(open + 1), end: text.length };
}

/** Découpe une liste de paramètres aux virgules de niveau 0 (génériques, objets et tableaux respectés). */
function splitParams(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (quote) { cur += c; if (c === '\\') { cur += list[++i] ?? ''; } else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; cur += c; continue; }
    if ('({[<'.includes(c) && !(c === '<' && list[i - 1] === '=')) depth++;
    else if (')}]>'.includes(c) && !(c === '>' && list[i - 1] === '=')) depth--;
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Méthode qui suit un décorateur de route : saute les autres décorateurs (parenthèses équilibrées) puis lit « nom( ». */
function findSignature(text: string, from: number): { name: string; open: number } | null {
  let i = from;
  for (;;) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== '@') break;
    i++;
    while (i < text.length && /[\w.]/.test(text[i])) i++;
    if (text[i] === '(') i = balanced(text, i).end + 1;
  }
  const m = /^(?:(?:public|private|protected|async|static|readonly)\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\(/.exec(text.slice(i, i + 200));
  return m ? { name: m[1], open: i + m[0].length - 1 } : null;
}

const stripDecorators = (param: string) => param.replace(/@\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*/g, '').trim();

function classifyBody(param: string): BodyInfo {
  const bare = stripDecorators(param);
  const colon = bare.indexOf(':');
  const type = (colon >= 0 ? bare.slice(colon + 1) : '').trim();
  if (!type) return { kind: 'any', type: '(sans type)' };
  if (type.startsWith('{')) return { kind: 'inline', type: type.replace(/\s+/g, ' ').slice(0, 70) };
  if (/^(any|unknown|object|Record<|Partial<|Array<any)/.test(type)) return { kind: 'any', type: type.replace(/\s+/g, ' ').slice(0, 60) };
  const name = /^([A-Za-z_]\w*)/.exec(type)?.[1] ?? type;
  if (classText.has(name)) return { kind: isValidated(name) ? 'dto' : 'dto-sans-decorateur', type: name };
  if (nonClassTypes.has(name)) return { kind: 'interface', type: name };
  return { kind: 'non-resolu', type: name };
}

const HANDLER_CHECK = /isPlatformAdmin\(|permissions\.can\(|this\.permissions\b|PermissionsService|ForbiddenException|assertOwner|requireOwner/;

function parseController(file: string): ControllerInfo[] {
  const text = read(file);
  const heads = [...text.matchAll(/@Controller\(([^)]*)\)/g)];
  const out: ControllerInfo[] = [];
  heads.forEach((h, idx) => {
    const after = text.slice(h.index! + h[0].length, idx + 1 < heads.length ? heads[idx + 1].index! : text.length);
    const classMatch = /export\s+class\s+(\w+)/.exec(after);
    if (!classMatch) return;
    const decorators = after.slice(0, classMatch.index);
    const before = text.slice(Math.max(0, h.index! - 400), h.index!);
    const guards = [...(decorators + before).matchAll(/@UseGuards\(([^)]*)\)/g)].flatMap((g) => g[1].split(',').map((s) => s.trim()).filter(Boolean));
    const base = (/['"`]([^'"`]*)['"`]/.exec(h[1])?.[1] ?? '').replace(/^\/+|\/+$/g, '');
    const body = after.slice(classMatch.index + classMatch[0].length);
    const marks = [...body.matchAll(/@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/g)];
    const routes: RouteInfo[] = [];
    marks.forEach((d, i) => {
      const region = body.slice(d.index!, i + 1 < marks.length ? marks[i + 1].index! : body.length);
      const sig = findSignature(body, d.index! + d[0].length);
      if (!sig) return;
      const open = sig.open;
      const { inner } = balanced(body, open);
      const params = splitParams(inner);
      let bodyInfo: BodyInfo = { kind: 'none', type: '' };
      const queryNames: string[] = [];
      let queryType: string | null = null;
      let queryLoose = false;
      for (const p of params) {
        if (/@Body\(/.test(p)) bodyInfo = classifyBody(p);
        const q = /@Query\(([^)]*)\)/.exec(p);
        if (q) {
          const named = /['"`](\w+)['"`]/.exec(q[1]);
          if (named) queryNames.push(named[1]);
          else { const c = classifyBody(p); queryType = c.type; if (c.kind === 'any' || c.kind === 'inline') queryLoose = true; }
        }
      }
      routes.push({
        verb: d[1].toUpperCase() as Verb, path: (/['"`]([^'"`]*)['"`]/.exec(d[2])?.[1] ?? '').replace(/^\/+|\/+$/g, ''), handler: sig.name,
        body: bodyInfo, queryNames, queryType, queryLoose, text: region, uiCalls: 0,
      });
    });
    const checks = [...new Set([...(decorators + body).matchAll(new RegExp(HANDLER_CHECK.source, 'g'))].map((m) => m[0].replace(/\($/, '')))];
    out.push({ file: rel(file), dir: dirname(file), className: classMatch[1], base, guards, routes, handlerChecks: checks });
  });
  return out;
}

const controllers = allTs.filter((f) => /@Controller\(/.test(read(f))).flatMap(parseController).sort((a, b) => a.base.localeCompare(b.base) || a.className.localeCompare(b.className));
const fullPath = (c: ControllerInfo, r: RouteInfo) => [c.base, r.path].filter(Boolean).join('/');

const PAGING = /\b(page|limit|offset|pageSize|per_?page|skip|take)\b/;
const SEARCH = /\b(search|q|query|term|keyword)\b/;
const PAGING_USE = /(?:\.|\[['"])(page|limit|offset|pageSize|perPage|skip|take)\b/;
const SEARCH_USE = /(?:\.|\[['"])(search|q|term|keyword)\b/;
/** Texte d'une classe de requête AVEC celui de ses parents (`ProductListQuery extends PageQuery` hérite de page/limit/search). */
function queryTextDeep(name: string | null, seen = new Set<string>()): string | undefined {
  if (!name || seen.has(name)) return undefined;
  seen.add(name);
  const own = classText.get(name) ?? typeText.get(name);
  if (own === undefined) return undefined;
  const head = own.split('{')[0];
  const parents = [...head.matchAll(/\bextends\s+([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1]);
  return [own, ...parents.map((p) => queryTextDeep(p, seen) ?? '')].join('\n');
}
function pagingOf(route: RouteInfo): boolean {
  if (route.queryNames.some((n) => PAGING.test(n))) return true;
  const qt = queryTextDeep(route.queryType);
  if (qt && PAGING.test(qt)) return true;
  return route.queryLoose && PAGING_USE.test(route.text);
}
function searchOf(route: RouteInfo): boolean {
  if (route.queryNames.some((n) => SEARCH.test(n))) return true;
  const qt = queryTextDeep(route.queryType);
  if (qt && SEARCH.test(qt)) return true;
  return route.queryLoose && SEARCH_USE.test(route.text);
}

// ───────────────────────────── Appels de l'interface ─────────────────────────────
interface UiCall { file: string; line: number; verb: Verb; segments: string[]; raw: string }
const frontFiles = ['app', 'components', 'lib'].flatMap((d) => walk(join(FRONT, d), (f) => /\.(ts|tsx)$/.test(f)));
const uiCalls: UiCall[] = [];
function toSegments(raw: string): string[] {
  const noQuery = raw.split('?')[0];
  return noQuery.split('/').filter(Boolean).map((seg) => {
    if (seg.startsWith('${')) return ':p';
    const cut = seg.indexOf('${');
    return cut > 0 ? seg.slice(0, cut) : seg;
  }).filter((s) => s !== '');
}
/** Arguments de l'appel qui porte le chemin : le `fetch(` qui précède (le verbe est dans ses options) ou l'appel `api(` / `fetchFile(` lui-même. */
function windowFor(text: string, at: number, ownHead: boolean): string {
  let open = -1;
  if (ownHead) open = text.indexOf('(', at);
  else {
    const from = Math.max(0, at - 140);
    const back = text.slice(from, at);
    const k = Math.max(back.lastIndexOf('fetch('), back.lastIndexOf('fetchWithRetry('), back.lastIndexOf('fetchFile('));
    if (k >= 0) open = text.indexOf('(', from + k);
  }
  return open >= 0 ? balanced(text, open).inner : text.slice(at, at + 200);
}
const isAsset = (raw: string) => /^\/uploads\//.test(raw) || /\.(webp|png|jpe?g|gif|svg|ico|mp4|webm|vtt|json|css|js|pdf|txt|xml)(\?|$)/i.test(raw.split('?')[0]);
let assetCalls = 0;
for (const f of frontFiles) {
  const text = read(f);
  const lineAt = (i: number) => text.slice(0, i).split('\n').length;
  const push = (i: number, raw: string, verbHint: string | undefined, ownHead: boolean) => {
    if (isAsset(raw)) { assetCalls++; return; }
    const method = (verbHint ?? /method\s*:\s*['"`](\w+)['"`]/.exec(windowFor(text, i, ownHead))?.[1] ?? 'GET').toUpperCase() as Verb;
    const segments = toSegments(raw);
    if (!segments.length || !/^[a-z]/i.test(segments[0])) return;
    uiCalls.push({ file: rel(f), line: lineAt(i), verb: method, segments, raw });
  };
  for (const m of text.matchAll(/\bapi(?:<[^>()]*>)?\(\s*([`'"])(\/[^`'"]*)\1/g)) push(m.index!, m[2], undefined, true);
  for (const m of text.matchAll(/\bfetchFile\(\s*([`'"])(\/[^`'"]*)\1/g)) push(m.index!, m[2], 'GET', true);
  for (const m of text.matchAll(/\bapiUrl\(\s*([`'"])(\/[^`'"]*)\1/g)) push(m.index!, m[2], undefined, false);
  for (const m of text.matchAll(/\$\{(?:process\.env\.NEXT_PUBLIC_API_URL|API_URL|API_BASE|API|api|BASE_URL|apiBase|base|BASE)\}(\/[^`'"\s)]*)/g)) push(m.index!, m[1], undefined, false);
}
const same = (a: string, b: string) => a === b || a === ':p' || b.startsWith(':') || a.startsWith(':');
function matchRoute(call: UiCall): Array<{ c: ControllerInfo; r: RouteInfo }> {
  const hits: Array<{ c: ControllerInfo; r: RouteInfo }> = [];
  for (const c of controllers) for (const r of c.routes) {
    if (r.verb !== call.verb) continue;
    const segs = fullPath(c, r).split('/').filter(Boolean);
    if (segs.length === call.segments.length && segs.every((s, i) => same(call.segments[i], s))) hits.push({ c, r });
  }
  return hits;
}
const unmatchedCalls: UiCall[] = [];
for (const call of uiCalls) {
  const hits = matchRoute(call);
  if (!hits.length) unmatchedCalls.push(call);
  else for (const h of hits.slice(0, 1)) h.r.uiCalls++; // une route atteinte par un appel dynamique ne compte qu'une fois par appel
}

// ───────────────────────────── Entités : colonnes d'archivage ─────────────────────────────
const entities = allTs.filter((f) => f.endsWith('.entity.ts'));
const ARCHIVE_COL = /@DeleteDateColumn|\b(archived|isArchived|archivedAt|deletedAt|isActive|active)\b\s*[?!]?\s*:/;
// Désactivation PAR STATUT : clients, fournisseurs et salariés passent à « inactive » (PATCH :id/status), projets, ventes, achats et
// commandes à « cancelled ». Sans cette règle, le script les déclarait « sans archivage » alors que la fiche n'est jamais perdue.
const STATUS_COL = /@Column\([^)]*\)\s*\n\s*status\s*[?!]?\s*:\s*string/;
const entityByName = new Map(entities.map((f) => [f.split(sep).pop()!.replace('.entity.ts', ''), f]));
/** Colonne d'archivage ou de désactivation des entités nommées (liste explicite par module : pas de devinette par dossier). */
function archiveColumns(names: string[]): { found: string[]; missing: string[] } {
  const found: string[] = [];
  const missing: string[] = [];
  for (const n of names) {
    const f = entityByName.get(n);
    if (!f) { missing.push(n); continue; }
    const text = read(f);
    const m = ARCHIVE_COL.exec(text);
    if (m) found.push(`${n}:${m[1] ?? 'deletedAt'}`);
    else if (STATUS_COL.test(text)) found.push(`${n}:status`);
  }
  return { found, missing };
}

// ───────────────────────────── Tests, pages, composants ─────────────────────────────
const unitSpecs = walk(join(BACKEND, 'test', 'unit'), (f) => f.endsWith('.spec.ts'));
const e2eSuites = walk(join(BACKEND, 'test', 'e2e'), (f) => f.endsWith('.e2e.js'));
const e2eText = e2eSuites.map((f) => ({ name: relative(join(BACKEND, 'test', 'e2e'), f), text: read(f) }));
const unitTestCount = unitSpecs.reduce((n, f) => n + countCalls(read(f), /^\s*(?:it|test)(?:\.each\([^)]*\))?\(/gm), 0);
const frontPages = walk(join(FRONT, 'app'), (f) => /[\\/]page\.tsx$/.test(f));
const frontComponents = walk(join(FRONT, 'components'), (f) => f.endsWith('.tsx'));
const vitestFiles = walk(join(FRONT, 'tests'), (f) => /\.test\.tsx?$/.test(f));
const vitestCount = vitestFiles.reduce((n, f) => n + countCalls(read(f), /^\s*(?:it|test)\(/gm), 0);
const playwrightSpecs = walk(join(FRONT, 'e2e'), (f) => f.endsWith('.spec.ts'));
const playwrightCount = playwrightSpecs.reduce((n, f) => n + countCalls(read(f), /^\s*test\(/gm), 0);
const migrations = walk(join(SRC, 'database', 'migrations'), (f) => f.endsWith('.ts'));

// ───────────────────────────── Les modules cœur de la mission ─────────────────────────────
interface CoreModule { label: string; bases: string[]; pages: string[]; entities: string[] }
const CORE: CoreModule[] = [
  { label: 'Recherche globale (le tableau de bord agrège les autres modules)', bases: ['workspace-search'], pages: ['dashboard/page.tsx'], entities: [] },
  { label: 'Clients', bases: ['clients'], pages: ['dashboard/clients'], entities: ['client'] },
  { label: 'Fournisseurs', bases: ['suppliers'], pages: ['dashboard/suppliers'], entities: ['supplier'] },
  { label: 'Produits et catégories', bases: ['products', 'categories', 'products/suggestions'], pages: ['dashboard/products', 'dashboard/categories'], entities: ['product', 'category'] },
  { label: 'Stock', bases: ['stock'], pages: ['dashboard/stock'], entities: ['warehouse', 'stock-movement', 'stock-lot', 'stock-count', 'stock-level'] },
  { label: 'Ventes', bases: ['sales'], pages: ['dashboard/sales'], entities: ['sale'] },
  { label: 'Achats', bases: ['purchases'], pages: ['dashboard/purchases'], entities: ['purchase'] },
  { label: 'Devis, factures, avoirs, règlements', bases: ['documents', 'invoices'], pages: ['dashboard/documents', 'dashboard/invoices'], entities: ['document', 'payment', 'invoice'] },
  { label: 'Commandes', bases: ['orders'], pages: ['dashboard/orders'], entities: ['order'] },
  { label: 'Comptabilité', bases: ['accounting'], pages: ['dashboard/accounting'], entities: ['account', 'journal-entry', 'bank-statement-line'] },
  { label: 'Trésorerie et finance', bases: ['finance', 'expenses'], pages: ['dashboard/finance'], entities: ['expense', 'bank-account', 'budget'] },
  { label: 'Caisse (POS)', bases: ['pos'], pages: ['dashboard/pos'], entities: ['cash-session'] },
  { label: 'Ressources humaines et paie', bases: ['hr', 'employees', 'departments'], pages: ['dashboard/hr'], entities: ['employee', 'department', 'leave-request', 'payslip'] },
  { label: 'CRM et rendez-vous', bases: ['crm', 'appointments'], pages: ['dashboard/crm', 'dashboard/appointments'], entities: ['interaction', 'price-list', 'appointment'] },
  { label: 'Projets et objectifs', bases: ['projects', 'objectives'], pages: ['dashboard/projects', 'dashboard/objectives'], entities: ['project', 'objective'] },
  { label: 'Logistique et transporteurs', bases: ['logistics', 'transporteurs', 'transporteur'], pages: ['dashboard/logistics'], entities: ['shipment', 'transporteur'] },
  { label: 'Notifications', bases: ['notifications'], pages: [], entities: ['notification'] },
  { label: 'Rapports, analyses et exports', bases: ['reports', 'reports/business'], pages: ['dashboard/reports', 'dashboard/analytics'], entities: ['saved-report'] },
  { label: 'Assistant IA', bases: ['ia'], pages: ['dashboard/ai'], entities: ['ia-chat'] },
  { label: 'Utilisateurs, équipe et société', bases: ['users', 'team', 'company', 'auth', 'auth/invitation', 'onboarding', 'upload'], pages: ['dashboard/company', 'dashboard/settings', 'dashboard/profile'], entities: ['user', 'team-invitation', 'company'] },
  { label: 'Plateforme SaaS (compte, administration)', bases: ['account', 'admin', 'public', 'audit', 'client-modules'], pages: ['admin', 'account'], entities: ['saas', 'sector', 'admin', 'client-modules'] },
  { label: 'Modules métier par secteur', bases: ['sector'], pages: ['dashboard/sector'], entities: ['sector-record'] },
];
const pagesUnder = (p: string): number => (p.endsWith('.tsx') ? (existsSync(join(FRONT, 'app', p)) ? 1 : 0) : frontPages.filter((f) => relative(join(FRONT, 'app'), f).split(sep).join('/').startsWith(`${p}/`)).length);
const e2eRefs = (base: string) => {
  const re = new RegExp(`['"\`]/${base.replace(/[/-]/g, '\\$&')}(?=['"\`/?])`, 'g');
  return e2eText.reduce((n, s) => n + countCalls(s.text, re), 0);
};

// ───────────────────────────── Base PostgreSQL (facultatif) ─────────────────────────────
interface TableRow { table: string; rls: boolean; force: boolean; tenant: string[]; policy: string }
interface FkRow { child: string; col: string; parent: string; onDelete: string }
interface IdCol { table: string; col: string }
interface DbFacts { tables: TableRow[]; role: { name: string; superuser: boolean; bypass: boolean }; fks: FkRow[]; idCols: IdCol[] }
async function inspectDatabase(): Promise<DbFacts | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const client = new Client({ connectionString: url });
  try {
    await client.connect();
    const t = await client.query(`
      SELECT c.relname AS "table", c.relrowsecurity AS rls, c.relforcerowsecurity AS force,
             COALESCE((SELECT array_agg(column_name::text ORDER BY column_name) FROM information_schema.columns k
                        WHERE k.table_schema = 'public' AND k.table_name = c.relname AND k.column_name IN ('userId','clientId','ownerId','companyId','company_id','tenantId')), '{}') AS tenant,
             COALESCE((SELECT string_agg(DISTINCT qual, ' ') FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname), '') AS policy
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname`);
    const r = await client.query(`SELECT current_user AS name, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
    const fk = await client.query(`
      SELECT cl.relname AS child, a.attname AS col, pf.relname AS parent,
             CASE c.confdeltype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS "onDelete"
        FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        JOIN pg_class cl ON cl.oid = c.conrelid
        JOIN pg_class pf ON pf.oid = c.confrelid
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
       WHERE c.contype = 'f' AND n.nspname = 'public'
       ORDER BY 1, 2`);
    const ids = await client.query(`
      SELECT c.table_name AS "table", c.column_name AS col
        FROM information_schema.columns c
        JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
       WHERE c.table_schema = 'public' AND c.column_name ~ 'Id$' AND c.column_name NOT IN ('userId', 'ownerId')
       ORDER BY 1, 2`);
    return {
      tables: t.rows as TableRow[],
      role: { name: r.rows[0].name, superuser: r.rows[0].rolsuper, bypass: r.rows[0].rolbypassrls },
      fks: fk.rows as FkRow[],
      idCols: ids.rows as IdCol[],
    };
  } catch (e) {
    console.error(`Base inaccessible (${(e as Error).message}) : section « Isolation » omise.`);
    return null;
  } finally {
    await client.end().catch(() => undefined);
  }
}

// ───────────────────────────── Rédaction ─────────────────────────────
const out: string[] = [];
const p = (s = '') => out.push(s);
const esc = (s: string) => s.replace(/\|/g, '\\|');
const unique = <T>(a: T[]) => [...new Set(a)];

async function main() {
  const db = await inspectDatabase();
  const verbs = (c: ControllerInfo) => (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as Verb[]).map((v) => c.routes.filter((r) => r.verb === v).length);
  const allRoutes = controllers.flatMap((c) => c.routes.map((r) => ({ c, r })));
  const totalRoutes = allRoutes.length;
  const totalModules = ALL_PACKS.reduce((n, pk) => n + pk.modules.length, 0);
  const findings: string[] = [];

  p('# Audit d\'inventaire — état réel de la plateforme (Phase 1)');
  p();
  p('> Généré par `backend/scripts/docs/audit-inventory.ts` (analyse statique du code' + (db ? ' + catalogue PostgreSQL' : '') + '). Ne pas modifier à la main : relancer le script.');
  p('>');
  p('> **Lecture honnête** : ce document compte et classe ce qui EXISTE dans le code. Il ne prouve pas qu\'une fonctionnalité marche : « présent » ≠ « vérifié ». Les tests réellement exécutés (avec leurs résultats) figurent dans `docs/AUDIT-PHASE1-RAPPORT.md`. Les colonnes « indice » sont des heuristiques de lecture du code, à confirmer par un test.');
  p();

  // 1. Chiffres clés
  p('## 1. Chiffres clés (comptés par le script)');
  p();
  p('| Élément | Nombre |');
  p('|---|---:|');
  const keyRows: Array<[string, string | number]> = [
    ['Classes de contrôleurs (API)', controllers.length],
    ['Routes HTTP déclarées', totalRoutes],
    ['Entités TypeORM', entities.length],
    ['Migrations versionnées', migrations.length],
    ['Tests unitaires jest : fichiers / cas écrits (`it`/`test`)', `${unitSpecs.length} / ${unitTestCount}`],
    ['Suites de bout en bout serveur (e2e, vraie base PostgreSQL)', e2eSuites.length],
    ['Pages de l\'interface (Next.js)', frontPages.length],
    ['Composants React (fichiers .tsx)', frontComponents.length],
    ['Tests d\'interface vitest : fichiers / cas écrits', `${vitestFiles.length} / ${vitestCount}`],
    ['Parcours Playwright (navigateur réel) : fichiers / cas écrits', `${playwrightSpecs.length} / ${playwrightCount}`],
    ['Appels d\'API repérés dans l\'interface (analyse statique)', uiCalls.length],
    ['Secteurs / modules métier par secteur', `${ALL_PACKS.length} / ${totalModules}`],
  ];
  for (const [k, v] of keyRows) p(`| ${k} | ${v} |`);
  p();
  p('« Cas écrits » = appels `it(`/`test(` comptés dans le code. Le nombre de cas EXÉCUTÉS est plus élevé quand un test est répété par une boucle ou `it.each` : voir le rapport pour les nombres réellement obtenus.');
  p();

  // 2. Contrôleurs
  p('## 2. Contrôleurs et routes');
  p();
  p('Colonnes : routes GET / POST / PUT / PATCH / DELETE ; **RBAC** = ressource du garde global `AccessGuard` (`resourceForPath`) — « aucune » : aucun droit par rôle appliqué par le garde global ; **Contrôle dans le code** = le fichier du contrôleur contient un contrôle explicite (heuristique : `isPlatformAdmin`, `permissions.can`, `ForbiddenException`…) ; **Corps hors DTO validé** = `@Body()` qui n\'est pas une classe à décorateurs `class-validator` (littéral, `any`, `interface`, classe sans décorateur) : le pipe global ne le valide pas, la validation éventuelle se fait dans le service (non mesurée ici) ; **Requête libre** = `@Query() q: any` ; **Appelées par l\'UI** = routes atteintes par au moins un appel repéré dans l\'interface (heuristique, sous-estime les appels dynamiques).');
  p();
  p('| Contrôleur | Chemin | GET | POST | PUT | PATCH | DEL | Garde | RBAC | Contrôle dans le code | Corps hors DTO validé | Requête libre | Appelées par l\'UI |');
  p('|---|---|--:|--:|--:|--:|--:|---|---|---|--:|--:|--:|');
  const noRbac: Array<{ c: ControllerInfo; checks: string }> = [];
  for (const c of controllers) {
    const v = verbs(c);
    const resources = new Set(c.routes.map((r) => resourceForPath(fullPath(c, r).toLowerCase().split('/').filter(Boolean))).filter((x): x is string => !!x));
    const unvalidated = c.routes.filter((r) => ['interface', 'inline', 'any', 'non-resolu', 'dto-sans-decorateur'].includes(r.body.kind));
    const loose = c.routes.filter((r) => r.queryLoose);
    const guard = c.guards.length ? c.guards.join(', ') : 'aucun (public ou garde de route)';
    const checks = c.handlerChecks.length ? c.handlerChecks.slice(0, 2).join(', ') : '—';
    const called = c.routes.filter((r) => r.uiCalls > 0).length;
    if (!resources.size && c.guards.length) noRbac.push({ c, checks });
    p(`| ${c.className} | /${c.base} | ${v.join(' | ')} | ${esc(guard)} | ${resources.size ? [...resources].join(', ') : 'aucune'} | ${esc(checks)} | ${unvalidated.length} | ${loose.length} | ${called}/${c.routes.length} |`);
  }
  p();

  // 2b. Corps de requête
  const kinds: Record<BodyKind, number> = { none: 0, dto: 0, 'dto-sans-decorateur': 0, interface: 0, inline: 0, any: 0, 'non-resolu': 0 };
  for (const { r } of allRoutes) kinds[r.body.kind]++;
  const withBody = totalRoutes - kinds.none;
  p('### Corps de requête (`@Body()`)');
  p();
  p('| Type du corps | Routes | Validé par le pipe global ? |');
  p('|---|--:|---|');
  p(`| Classe DTO avec décorateurs \`class-validator\` | ${kinds.dto} | oui (liste blanche ; \`@StrictFields()\` = champ en trop refusé) |`);
  p(`| Classe sans aucun décorateur | ${kinds['dto-sans-decorateur']} | non : la liste blanche retire tous les champs — à vérifier |`);
  p(`| \`interface\` / \`type\` | ${kinds.interface} | non (effacé à l'exécution) |`);
  p(`| Objet littéral \`{ … }\` | ${kinds.inline} | non |`);
  p(`| \`any\` / \`object\` / \`Record<…>\` / sans type | ${kinds.any} | non |`);
  p(`| Type introuvable dans \`src\` | ${kinds['non-resolu']} | non (type importé d'ailleurs) |`);
  p(`| **Routes avec un corps** | **${withBody}** | |`);
  p();
  const unvalidatedRoutes = allRoutes.filter(({ r }) => ['interface', 'inline', 'any', 'non-resolu', 'dto-sans-decorateur'].includes(r.body.kind));
  if (unvalidatedRoutes.length) {
    p(`Routes dont le corps n'est pas validé par le pipe global (${unvalidatedRoutes.length}) — la validation peut exister dans le service : à confirmer route par route, en commençant par celles qui engagent de l'argent ou des droits :`);
    p();
    p('| Route | Type du corps | Nature |');
    p('|---|---|---|');
    for (const { c, r } of unvalidatedRoutes) p(`| ${r.verb} /${fullPath(c, r)} | \`${esc(r.body.type)}\` | ${r.body.kind} |`);
    p();
  }

  // 3. Modules cœur
  p('## 3. Modules cœur demandés par la mission');
  p();
  p('Chaque ligne agrège les contrôleurs du module. « Indice » = heuristique de lecture du code, pas une vérification fonctionnelle. **Archivage (colonne)** = l\'entité du module porte une colonne d\'archivage ou de désactivation (`deletedAt`, `archived`, `isActive`…) ou un `status` qui permet de désactiver/annuler la fiche (clients, fournisseurs, salariés : `inactive` ; projets, ventes, achats, commandes : `cancelled`), sinon la suppression est définitive ; **UI → API** = routes du module atteintes par l\'interface / routes du module ; **Références e2e** = appels de test serveur qui visent le chemin du module (plus il est bas, moins le module est exercé).');
  p();
  p('| Module | Routes | Liste / fiche | Créer | Modifier | Supprimer | Archivage (colonne) | Export (indice) | Pagination serveur (indice) | Recherche serveur (indice) | Pages UI | UI → API | Références e2e |');
  p('|---|--:|:-:|:-:|:-:|:-:|---|:-:|:-:|:-:|--:|--:|--:|');
  const noPaging: string[] = [];
  const noArchive: string[] = [];
  const lowE2e: string[] = [];
  const notCoveredByUi: string[] = [];
  const coreRows: Array<{ m: CoreModule; routes: number; pages: number; refs: number }> = [];
  for (const m of CORE) {
    const cs = controllers.filter((c) => m.bases.includes(c.base));
    const rs = cs.flatMap((c) => c.routes.map((r) => ({ c, r })));
    const has = (f: (x: { c: ControllerInfo; r: RouteInfo }) => boolean) => (rs.some(f) ? 'oui' : 'non');
    const isList = (x: { r: RouteInfo }) => x.r.verb === 'GET' && (!x.r.path.includes(':') || /^(list|findAll|all|index|search|getAll)/i.test(x.r.handler));
    const list = rs.filter(isList);
    const one = rs.filter((x) => x.r.verb === 'GET' && !isList(x));
    const paging = list.some((x) => pagingOf(x.r));
    const search = list.some((x) => searchOf(x.r));
    const exp = rs.some((x) => /export|pdf|csv|xlsx|teif|download/i.test(fullPath(x.c, x.r)));
    const archived = archiveColumns(m.entities);
    const archive = archived.found;
    if (archived.missing.length) findings.push(`**Audit** : entité(s) introuvable(s) pour « ${m.label} » : ${archived.missing.join(', ')} (corriger la liste du script).`);
    const pages = m.pages.reduce((n, pg) => n + pagesUnder(pg), 0);
    const refs = m.bases.reduce((n, b) => n + e2eRefs(b), 0);
    const called = rs.filter((x) => x.r.uiCalls > 0).length;
    coreRows.push({ m, routes: rs.length, pages, refs });
    p(`| ${m.label} | ${rs.length} | ${list.length ? (one.length ? 'liste + fiche' : 'liste') : (one.length ? 'fiche' : 'non')} | ${has((x) => x.r.verb === 'POST')} | ${has((x) => x.r.verb === 'PUT' || x.r.verb === 'PATCH')} | ${has((x) => x.r.verb === 'DELETE')} | ${m.entities.length ? (archive.length ? esc(archive.join(', ')) : 'aucune') : 'sans objet'} | ${exp ? 'oui' : 'non'} | ${paging ? 'oui' : 'non'} | ${search ? 'oui' : 'non'} | ${pages} | ${called}/${rs.length} | ${refs} |`);
    if (!rs.length) findings.push(`**${m.label}** : aucune route trouvée sous ${m.bases.map((b) => `/${b}`).join(', ')} (module servi autrement ou absent — à vérifier).`);
    else {
      if (list.length && !paging) noPaging.push(m.label);
      if (list.length && !archive.length && has((x) => x.r.verb === 'DELETE') === 'oui') noArchive.push(m.label);
      if (refs < 5) lowE2e.push(`${m.label} (${refs})`);
      if (rs.length && called === 0 && pages > 0) notCoveredByUi.push(m.label);
    }
  }
  p();

  // 4. Isolation
  p('## 4. Isolation entre sociétés (RLS) — mesurée sur la base');
  p();
  if (!db) p('_Section omise : `DATABASE_URL` n\'était pas défini au moment de la génération. Relancer avec une base migrée pour la remplir._');
  else {
    const prot = db.tables.filter((t) => t.rls);
    const notProt = db.tables.filter((t) => !t.rls);
    const rlsDoc = existsSync(join(REPO, 'docs', 'RLS.md')) ? read(join(REPO, 'docs', 'RLS.md')) : '';
    const exclusionLines = rlsDoc.split('\n').filter((l) => /Exclues volontairement/.test(l));
    const docCount = /(\d+)\s+tables protégées/i.exec(rlsDoc)?.[1] ?? '?';
    p(`Mesure faite sur la base de la génération (compte « ${db.role.name} »${db.role.superuser || db.role.bypass ? ' — super-utilisateur : ce compte contourne RLS, il ne sert ici qu\'à LIRE le catalogue ; l\'API et les tests RLS utilisent un rôle ordinaire' : ''}).`);
    p();
    p('| Mesure | Valeur |');
    p('|---|---:|');
    p(`| Tables dans le schéma public | ${db.tables.length} |`);
    p(`| Tables avec RLS activé | ${prot.length} |`);
    p(`| Tables avec RLS **forcé** (appliqué même au propriétaire de la table) | ${prot.filter((t) => t.force).length} |`);
    p(`| Tables sans RLS | ${notProt.length} |`);
    p(`| Nombre annoncé par \`docs/RLS.md\` | ${docCount} |`);
    p();
    const noRlsWithTenant = notProt.filter((t) => t.tenant.length);
    p('**Tables sans RLS portant une colonne de société** (là, seul le code filtre par société) :');
    p();
    p('| Table | Colonne(s) | Exclusion documentée dans `docs/RLS.md` ? |');
    p('|---|---|:-:|');
    const undocumented: string[] = [];
    for (const t of noRlsWithTenant) {
      const doc = exclusionLines.some((l) => l.includes(`\`${t.table}\``));
      if (!doc) undocumented.push(t.table);
      p(`| ${t.table} | ${t.tenant.join(', ')} | ${doc ? 'oui' : '**non**'} |`);
    }
    p();
    p('Tables sans RLS et sans colonne de société (données de plateforme : plans, secteurs, réglages…) : ' + (notProt.filter((t) => !t.tenant.length).map((t) => t.table).join(', ') || 'aucune') + '.');
    p();
    const byKey = (re: RegExp) => prot.filter((t) => re.test(t.policy));
    p(`Politiques : ${byKey(/"userId"/).length} tables filtrent sur \`userId\`, ${byKey(/"clientId"/).length} sur \`clientId\`, ${byKey(/EXISTS/).length} par jointure sur leur table mère.`);
    const companyCols = db.tables.filter((t) => t.tenant.some((c) => /company/i.test(c)));
    p();
    p(`**Nommage** : la clé de société du code est la colonne \`userId\` (identifiant du PROPRIÉTAIRE de la société), pas \`company_id\`. Colonnes nommées \`companyId\`/\`company_id\` trouvées : ${companyCols.length ? companyCols.map((t) => t.table).join(', ') : 'aucune'}.`);
    if (undocumented.length) findings.push(`**RLS** : ${undocumented.length} table(s) avec colonne de société, sans RLS et sans exclusion documentée dans \`docs/RLS.md\` : ${undocumented.join(', ')}.`);
    if (prot.length !== prot.filter((t) => t.force).length) findings.push('**RLS** : des tables ont RLS activé mais non forcé.');
    if (String(prot.length) !== docCount) findings.push(`**RLS** : \`docs/RLS.md\` annonce ${docCount} tables protégées, la base en compte ${prot.length}.`);
  }
  p();

  // 4 bis. Intégrité référentielle
  p('### Intégrité référentielle (clés étrangères) — mesurée sur la base');
  p();
  if (!db) p('_Section omise : `DATABASE_URL` n\'était pas défini au moment de la génération._');
  else {
    // Identifiants qui ne peuvent pas (ou ne doivent pas) porter de clé étrangère : externes (fiscaux, fournisseur de paiement) ou polymorphes.
    const EXTERNAL = /^(taxId|partyTaxId|issuerTaxId|priceId|customerId|subscriptionId|eventId|familyId|paddle\w*)$/;
    const POLYMORPHIC = /^(entityId|refId|actorId|partyId)$/;
    const fkKey = new Set(db.fks.map((f) => `${f.child}.${f.col}`));
    const internal = db.idCols.filter((c) => !EXTERNAL.test(c.col) && !POLYMORPHIC.test(c.col));
    const withFk = internal.filter((c) => fkKey.has(`${c.table}.${c.col}`));
    const withoutFk = internal.filter((c) => !fkKey.has(`${c.table}.${c.col}`));
    p('| Mesure | Valeur |');
    p('|---|---:|');
    p(`| Clés étrangères déclarées dans le schéma public | ${db.fks.length} |`);
    p(`| Colonnes \`*Id\` (hors \`userId\`/\`ownerId\`) | ${db.idCols.length} |`);
    p(`| …dont identifiants externes ou références polymorphes (pas de clé étrangère possible : \`taxId\`, \`paddle*\`, \`entityId\`, \`refId\`, \`actorId\`, \`partyId\`…) | ${db.idCols.length - internal.length} |`);
    p(`| Colonnes de référence interne | ${internal.length} |`);
    p(`| …avec clé étrangère | ${withFk.length} |`);
    p(`| …**sans** clé étrangère (intégrité garantie par le code seul) | ${withoutFk.length} |`);
    p();
    p('Clés étrangères existantes : ' + (db.fks.map((f) => `\`${f.child}.${f.col}\` → \`${f.parent}\` (${f.onDelete})`).join(' ; ') || 'aucune') + '.');
    p();
    const byTable = new Map<string, string[]>();
    for (const c of withoutFk) byTable.set(c.table, [...(byTable.get(c.table) ?? []), c.col]);
    p('Colonnes de référence interne sans clé étrangère, par table : ' + [...byTable].map(([t, cols]) => `\`${t}\` (${cols.join(', ')})`).join(' ; ') + '.');
    p();
    p('_La classification « externe / polymorphe » est une heuristique sur le NOM des colonnes (listée dans le script) ; elle sert à ne pas surcompter, pas à prouver qu\'une colonne ne devrait pas avoir de clé étrangère._');
    if (withoutFk.length > withFk.length) findings.push(`**Intégrité référentielle** : ${withFk.length} colonne(s) de référence interne sur ${internal.length} ont une clé étrangère (${db.fks.length} clés étrangères au total dans le schéma) — ${withoutFk.length} références ne sont garanties que par le code (suppression d'un parent, orphelins). Mesure faite sur le schéma, pas sur des données de production.`);
  }
  p();

  // 5. Interface ↔ API
  p('## 5. Interface ↔ API : appels sans route correspondante');
  p();
  const matched = uiCalls.length - unmatchedCalls.length;
  p(`${uiCalls.length} appels d'API repérés dans \`frontend/app\`, \`components\` et \`lib\` (chemin littéral ou gabarit \`\${…}\` ; ${assetCalls} chemins de fichiers statiques — images, vidéos, \`/uploads\` — exclus) ; **${matched}** retrouvent une route du serveur (même verbe, mêmes segments, paramètres comme jokers) ; **${unmatchedCalls.length}** n'en retrouvent aucune. Un appel « sans route » est soit un lien cassé (écran qui échoue), soit un appel dont le chemin est construit dynamiquement et que l'analyse ne sait pas lire : chaque ligne est à vérifier, aucune n'est présumée cassée.`);
  p();
  if (unmatchedCalls.length) {
    p('| Fichier : ligne | Verbe | Chemin lu |');
    p('|---|---|---|');
    for (const c of unmatchedCalls.slice(0, 80)) p(`| ${c.file}:${c.line} | ${c.verb} | \`${esc(c.raw.split('?')[0])}\` |`);
    if (unmatchedCalls.length > 80) p(`| … | | ${unmatchedCalls.length - 80} autres |`);
    p();
    findings.push(`**Interface → API** : ${unmatchedCalls.length} appel(s) de l'interface sans route correspondante (section 5) : à confirmer un par un, aucun n'est présumé cassé.`);
  }
  const orphanRoutes = allRoutes.filter(({ c, r }) => r.uiCalls === 0 && !/^(auth|public|admin|account)/.test(c.base) && !/transporteur$/.test(c.base));
  p(`Routes du serveur qu'aucun appel repéré n'atteint (hors authentification, administration et pages publiques) : **${orphanRoutes.length}** sur ${totalRoutes}. Ce n'est pas une anomalie en soi (webhooks, API externes, appels dynamiques) ; c'est la liste de départ pour chercher des fonctions sans écran.`);
  p();

  // 6. Secteurs
  p('## 6. Secteurs et modules métier — maturité mesurée sur les définitions');
  p();
  p('Niveau 1 = suivi structuré (statuts libres) ; niveau 2 = workflow ; niveau 3 = règle métier exécutée par le serveur (calcul, disponibilité, traçabilité, écriture de stock, facture en brouillon). Source unique : `sector-modules.maturity.ts`. Un module de niveau 3 n\'est « vérifié » que si une suite e2e l\'exerce (voir `sector.e2e.js`).');
  p();
  p('| Secteur | Modules | Niveau 1 | Niveau 2 | Niveau 3 | Indicateurs (KPI) | Modules couverts par un KPI |');
  p('|---|--:|--:|--:|--:|--:|--:|');
  const tot = { m: 0, n1: 0, n2: 0, n3: 0, k: 0, kc: 0 };
  const level1: string[] = [];
  for (const pk of ALL_PACKS) {
    const lv = { 1: 0, 2: 0, 3: 0 };
    for (const m of pk.modules) { const l = maturityOf(m.code); lv[l]++; if (l === 1) level1.push(m.code); }
    const covered = new Set(pk.kpis.map((x) => x.module)).size;
    tot.m += pk.modules.length; tot.n1 += lv[1]; tot.n2 += lv[2]; tot.n3 += lv[3]; tot.k += pk.kpis.length; tot.kc += covered;
    p(`| ${pk.code} | ${pk.modules.length} | ${lv[1]} | ${lv[2]} | ${lv[3]} | ${pk.kpis.length} | ${covered}/${pk.modules.length} |`);
  }
  p(`| **Total** | **${tot.m}** | **${tot.n1}** | **${tot.n2}** | **${tot.n3}** | **${tot.k}** | **${tot.kc}/${tot.m}** |`);
  p();

  // 7. Tests
  p('## 7. Tests existants (inventaire écrit, pas résultats)');
  p();
  p('| Suite e2e serveur | Appels `check(` écrits |');
  p('|---|--:|');
  for (const s of e2eText) p(`| ${s.name} | ${countCalls(s.text, /\bcheck\(/g)} |`);
  p();
  p(`Tests unitaires jest : ${unitSpecs.length} fichiers, ${unitTestCount} cas écrits. Interface : ${vitestFiles.length} fichiers vitest (${vitestCount} cas écrits) et ${playwrightSpecs.length} fichiers Playwright (${playwrightCount} parcours, navigateur réel). Les e2e répètent leurs vérifications dans des boucles : le nombre exécuté est supérieur au nombre écrit.`);
  p();

  // 8. Constats
  p('## 8. Constats dérivés des mesures ci-dessus');
  p();
  p('Chaque constat renvoie à une table de ce document. Le classement P1/P2/P3 et le jugement sur la gravité sont dans `docs/AUDIT-PHASE1-RAPPORT.md`.');
  p();
  if (unvalidatedRoutes.length) {
    const byCtl = new Map<string, number>();
    for (const { c } of unvalidatedRoutes) byCtl.set(c.className, (byCtl.get(c.className) ?? 0) + 1);
    findings.push(`**Corps de requête** : ${unvalidatedRoutes.length} routes sur ${withBody} (avec corps) ne passent pas par un DTO validé : ${[...byCtl].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(', ')}.`);
  }
  const loose = allRoutes.filter(({ r }) => r.queryLoose);
  if (loose.length) findings.push(`**Requêtes libres** : ${loose.length} routes lisent \`@Query() q: any\` : ${unique(loose.map(({ c, r }) => `/${fullPath(c, r)}`)).join(', ')}.`);
  if (noRbac.length) findings.push(`**Aucune ressource RBAC dans le garde global** : ${noRbac.map(({ c, checks }) => `/${c.base} [${c.className} ; garde de contrôleur : ${c.guards.join(', ')} ; contrôle dans le code : ${checks}]`).join(' ; ')}. Un contrôleur sans ressource RBAC n'est pas forcément ouvert : lire le garde de contrôleur et le contrôle dans le code (ex. \`AdminGuard\` pour /admin).`);
  if (noPaging.length) findings.push(`**Pas de pagination serveur détectée** sur les listes de : ${noPaging.join(', ')}.`);
  if (noArchive.length) findings.push(`**Suppression sans archivage ni statut** (la route DELETE existe, aucune colonne \`deletedAt\`/\`archived\`/\`isActive\` ni \`status\` dans les entités du module ; depuis la phase 2, la suppression d'une fiche encore référencée est de toute façon refusée en 409) : ${noArchive.join(', ')}.`);
  if (lowE2e.length) findings.push(`**Peu exercés par les e2e serveur** (moins de 5 appels de test visant le chemin du module) : ${lowE2e.join(', ')}.`);
  if (notCoveredByUi.length) findings.push(`**Pages sans appel repéré vers les routes du module** : ${notCoveredByUi.join(', ')} (peut venir d'appels dynamiques).`);
  if (level1.length) findings.push(`**Maturité sectorielle** : ${level1.length} modules sur ${totalModules} restent au niveau 1 (suivi structuré, sans règle métier exécutée) : ${level1.join(', ')}.`);
  findings.forEach((f, i) => p(`${i + 1}. ${f}`));
  p();

  writeFileSync(join(REPO, 'docs', 'AUDIT-INVENTAIRE.md'), out.join('\n') + '\n', 'utf8');
  console.log(`écrit : docs/AUDIT-INVENTAIRE.md (${controllers.length} contrôleurs, ${totalRoutes} routes, ${uiCalls.length} appels UI${db ? `, ${db.tables.length} tables` : ', sans base'})`);
}

main().catch((e) => { console.error(e); process.exit(1); });
