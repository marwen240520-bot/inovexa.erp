import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { editionCatalog, renderEditionModules } from '../../src/modules/sector-modules/sector-modules.editions';

describe('catalogue public des éditions', () => {
  const catalog = editionCatalog();

  it('couvre les 19 secteurs, chacun avec un nom « Inovexa ERP … » et une accroche dans les trois langues', () => {
    expect(catalog).toHaveLength(19);
    for (const e of catalog) {
      for (const lang of ['fr', 'en', 'es'] as const) {
        expect(e.name[lang]).toMatch(/^Inovexa ERP /);
        expect(e.tagline[lang].length).toBeGreaterThan(10);
      }
    }
  });

  it('liste 91 modules, tous nommés dans les trois langues', () => {
    expect(catalog.reduce((n, e) => n + e.modules.length, 0)).toBe(91);
    for (const e of catalog) for (const m of e.modules) for (const lang of ['fr', 'en', 'es'] as const) expect(m.label[lang].length).toBeGreaterThan(2);
  });

  it('ne promet que ce que le code fait : facturation, stock, étapes, composants', () => {
    const find = (sector: string, key: string) => catalog.find((e) => e.code === sector)!.modules.find((m) => m.key === key)!;
    expect(find('hospitality', 'bookings').badges).toEqual(expect.arrayContaining(['invoice', 'workflow']));
    expect(find('wholesale', 'arrivals').badges).toContain('stock');
    expect(find('restaurant', 'recipes').badges).toEqual(expect.arrayContaining(['stock', 'lines']));
    expect(find('manufacturing', 'bom').badges).toContain('lines');
    expect(find('manufacturing', 'bom').badges).not.toContain('stock');
    expect(find('other', 'requests').badges).toEqual([]);
  });

  it('est exactement celui du fichier frontend/lib/editionModules.ts (relancer le script s\'il diverge)', () => {
    const file = join(__dirname, '..', '..', '..', 'frontend', 'lib', 'editionModules.ts');
    if (!existsSync(file)) return; // dépôt réduit au seul backend : rien à comparer
    expect(readFileSync(file, 'utf8')).toBe(renderEditionModules());
  });
});
