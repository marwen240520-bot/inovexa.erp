/**
 * docs/DEPENDANCES.md garde une alerte d'audit « moyenne » sans la corriger (cron-parser, embarqué par pg-boss) et corrige les autres par des
 * « overrides » de package.json (unzipper, minimatch). Ces choix reposent sur des faits que ce test vérifie dans les sources et dans le verrou :
 * si l'un d'eux cesse d'être vrai, la CI le dit et renvoie au document, au lieu de laisser une exception devenir atteignable en silence.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const BACKEND = join(__dirname, '..', '..');
const SRC = join(BACKEND, 'src');
const DOC = 'docs/DEPENDANCES.md';

/** Tous les fichiers TypeScript sous `dir` (chemin relatif à `src`, contenu). */
function sources(dir: string = SRC): Array<{ file: string; text: string }> {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.ts') ? [{ file: relative(SRC, path).split('\\').join('/'), text: readFileSync(path, 'utf8') }] : [];
  });
}

/** Retire les commentaires : une phrase qui cite « .schedule( » dans un commentaire n'est pas un appel. */
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

type Version = [number, number, number];

/** Version d'une plage « ^X.Y.Z », « ~X.Y.Z » ou « X.Y.Z » (son plancher), ou d'une version exacte « X.Y.Z », sous forme de trois nombres. */
function versionOf(range: unknown): Version {
  const match = /^[\^~]?(\d+)\.(\d+)\.(\d+)$/.exec(String(range));
  if (!match) throw new Error(`Plage de version inattendue : ${String(range)}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Vrai si la version `a` est supérieure ou égale à `b`. */
const atLeast = (a: Version, b: Version) => (a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] >= b[2]);

interface PackageJson {
  dependencies: Record<string, string>;
  overrides: Record<string, Record<string, unknown>>;
}
interface LockFile {
  packages: Record<string, { version?: string }>;
}
const pkg = JSON.parse(readFileSync(join(BACKEND, 'package.json'), 'utf8')) as PackageJson;
const lock = JSON.parse(readFileSync(join(BACKEND, 'package-lock.json'), 'utf8')) as LockFile;

/** Versions installées d'un paquet d'après le verrou (toutes les copies, hoistées ou imbriquées). */
const installed = (name: string): string[] =>
  Object.entries(lock.packages)
    .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
    .map(([, entry]) => entry.version ?? '');

describe('Exceptions et correctifs de dépendances (voir docs/DEPENDANCES.md)', () => {
  it('le document existe et nomme l’alerte gardée (cron-parser, embarqué par pg-boss)', () => {
    const doc = readFileSync(join(BACKEND, '..', DOC), 'utf8');
    expect(doc).toContain('GHSA-r9w7-75q6-r884');
    expect(doc).toContain('cron-parser');
    expect(doc).toContain('pg-boss');
  });

  describe('cron-parser, embarqué par pg-boss : jamais atteint tant que le code ne planifie rien', () => {
    it('pg-boss n’est importé que par la file de tâches (common/jobs/job-queue.service.ts)', () => {
      const importers = sources()
        .filter((s) => /from 'pg-boss'|require\('pg-boss'\)|import PgBoss = require/.test(withoutComments(s.text)))
        .map((s) => s.file);
      expect(importers).toEqual(['common/jobs/job-queue.service.ts']);
    });

    it('aucun code ne planifie de tâche récurrente : ni « .schedule( », ni « .unschedule( », ni expression cron saisie', () => {
      for (const { file, text } of sources()) {
        const code = withoutComments(text);
        expect({ file, planifie: /\.(un)?schedule\s*\(/.test(code) }).toEqual({ file, planifie: false });
      }
    });

    it('la file de tâches n’utilise de pg-boss que « start », « stop », « createQueue », « work », « send » et « on » : rien qui écrive une planification', () => {
      const code = withoutComments(sources().find((s) => s.file === 'common/jobs/job-queue.service.ts')?.text ?? '');
      const used = new Set([...code.matchAll(/\bboss\.(\w+)/g)].map((m) => m[1]));
      expect([...used].filter((name) => !['start', 'stop', 'createQueue', 'work', 'send', 'on'].includes(name))).toEqual([]);
      expect(used.has('work') && used.has('send')).toBe(true); // le test ne tourne pas à vide
    });

    it('aucun code ni aucune migration n’écrit dans la table des planifications de pg-boss (schéma « pgboss »)', () => {
      // « start » lance le chronomètre de pg-boss, qui relit cette table : tant qu'elle reste vide, aucune expression cron n'est analysée.
      for (const { file, text } of sources()) {
        const code = withoutComments(text);
        expect({ file, ecrit: /pgboss["']?\s*\.\s*["']?schedule|INSERT\s+INTO\s+["']?pgboss/i.test(code) }).toEqual({ file, ecrit: false });
      }
    });

    it('la version de pg-boss déclarée est celle qu’examine le document (10.x)', () => {
      expect(pkg.dependencies['pg-boss']).toMatch(/^\^10\./);
    });
  });

  describe('unzipper, embarqué par exceljs : seule la lecture en flux d’un classeur l’appelle', () => {
    it('le serveur n’écrit que des classeurs : aucune lecture de classeur, aucune lecture en flux, aucun appel direct à unzipper', () => {
      const reads = /\.xlsx\.(load|read|readFile)\s*\(|stream\.xlsx|WorkbookReader|from 'unzipper'|require\('unzipper'\)/;
      for (const { file, text } of sources()) {
        expect({ file, lit: reads.test(withoutComments(text)) }).toEqual({ file, lit: false });
      }
    });

    it('le plancher d’unzipper (faille GHSA-2756-j7rr-9464, « Zip Slip ») reste 0.12.5 ou plus dans package.json', () => {
      expect(atLeast(versionOf(pkg.overrides.exceljs.unzipper), [0, 12, 5])).toBe(true);
    });

    it('le verrou n’installe aucun unzipper antérieur à 0.12.5', () => {
      const versions = installed('unzipper');
      expect(versions.length).toBeGreaterThan(0); // le test ne tourne pas à vide
      for (const version of versions) expect(atLeast(versionOf(version), [0, 12, 5])).toBe(true);
    });
  });

  describe('minimatch 11 (failles GHSA-3924-r96c-gp9w et GHSA-p9q2-3w37-w9wr : versions 11.0.0 à 11.0.24) : plancher 11.0.25', () => {
    const floors: Array<[string, unknown]> = [
      ['typeorm › glob', (pkg.overrides.typeorm.glob as Record<string, unknown>).minimatch],
      ['@nestjs/cli › glob', (pkg.overrides['@nestjs/cli'].glob as Record<string, unknown>).minimatch],
      ['@typescript-eslint/typescript-estree', pkg.overrides['@typescript-eslint/typescript-estree'].minimatch],
      ['eslint', pkg.overrides.eslint.minimatch],
      ['@eslint/config-array', pkg.overrides['@eslint/config-array'].minimatch],
    ];

    it.each(floors)('override « %s »', (_name, range) => {
      expect(atLeast(versionOf(range), [11, 0, 25])).toBe(true);
    });

    it('le verrou n’installe aucun minimatch 11.0.x antérieur à 11.0.25 (les lignes 3.x, 5.x, 9.x et 10.x ne sont pas visées)', () => {
      const elevens = installed('minimatch').filter((version) => version.startsWith('11.'));
      expect(elevens.length).toBeGreaterThan(0); // le test ne tourne pas à vide
      for (const version of elevens) expect(atLeast(versionOf(version), [11, 0, 25])).toBe(true);
    });
  });
});
