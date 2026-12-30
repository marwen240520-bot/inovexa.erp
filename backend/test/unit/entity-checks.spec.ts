/**
 * Les contraintes CHECK créées par une migration doivent aussi être déclarées sur l'entité (@Check). Sinon « migration:generate »
 * voit une dérive entre les entités et les migrations, et l'étape « Les entités et les migrations sont synchronisées » de la CI
 * échoue : c'est ce qui l'avait rendue rouge à partir de la v18 (CHK_companies_documentLanguage). Ce test le détecte tout de suite,
 * sans base de données : il lit les migrations et le registre des entités de TypeORM.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { getMetadataArgsStorage } from 'typeorm';

const SRC = join(__dirname, '..', '..', 'src');

/** Tous les fichiers dont le nom se termine par `suffix`, sous `dir`. */
function filesUnder(dir: string, suffix: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path, suffix);
    return path.endsWith(suffix) ? [path] : [];
  });
}

/** Noms des contraintes CHECK ajoutées par les migrations (instruction ADD CONSTRAINT, jamais le « down »). */
function checksCreatedByMigrations(): string[] {
  const names = new Set<string>();
  for (const file of filesUnder(join(SRC, 'database', 'migrations'), '.ts')) {
    for (const match of readFileSync(file, 'utf8').matchAll(/ADD CONSTRAINT "(CHK_[A-Za-z0-9_]+)"/g)) names.add(match[1]);
  }
  return [...names].sort();
}

describe('Entités et migrations : contraintes CHECK', () => {
  beforeAll(async () => {
    // Importer les entités suffit : leurs décorateurs s'enregistrent dans le registre global de TypeORM.
    await Promise.all(filesUnder(SRC, '.entity.ts').map((file) => import(file)));
  });

  const declared = () => getMetadataArgsStorage().checks;

  it('les migrations créent bien au moins la contrainte de la langue des documents (le test ne tourne pas à vide)', () => {
    expect(checksCreatedByMigrations()).toContain('CHK_companies_documentLanguage');
  });

  it.each(checksCreatedByMigrations())('%s, créée par une migration, est déclarée sur une entité avec @Check', (name) => {
    expect(declared().map((check) => check.name)).toContain(name);
  });

  it('la langue des documents n’accepte que fr, en et es, comme la migration', () => {
    const check = declared().find((c) => c.name === 'CHK_companies_documentLanguage');
    expect(check?.expression).toBe(`"documentLanguage" IN ('fr', 'en', 'es')`);
  });
});
