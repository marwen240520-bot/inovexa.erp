import { existsSync } from 'fs';
import { join } from 'path';
import { DEFAULT_SECTORS } from '../../src/modules/saas/saas-defaults';

/**
 * Le site public (frontend/lib/catalog.ts) et le contenu de départ de la plateforme (saas-defaults.ts) décrivent les
 * mêmes secteurs et modules. Ce test échoue dès que l'un change sans l'autre : le site ne peut pas annoncer un module
 * différent de ce que l'inscription ouvre réellement. Inovexa ERP est gratuit : ni l'un ni l'autre ne décrit de formule.
 */
const catalogPath = join(__dirname, '..', '..', '..', 'frontend', 'lib', 'catalog.ts');
const suite = existsSync(catalogPath) ? describe : describe.skip;

suite('catalogue du site = contenu de départ de la plateforme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const site = existsSync(catalogPath) ? require(catalogPath) : null;
  const sorted = (list: readonly string[]) => [...list].sort();

  it('mêmes secteurs, dans le même ordre, avec les mêmes noms', () => {
    expect(site.SECTORS.map((s: any) => s.code)).toEqual(DEFAULT_SECTORS.map((s) => s.code));
    for (const def of DEFAULT_SECTORS) {
      const shown = site.SECTORS.find((s: any) => s.code === def.code);
      expect([def.code, shown.name.fr, shown.name.en]).toEqual([def.code, def.name, def.nameEn]);
      for (const lang of ['fr', 'en', 'es']) expect(shown.desc[lang].length).toBeGreaterThan(10);
    }
  });

  it('mêmes modules par secteur (le site ajoute seulement le tableau de bord, toujours actif)', () => {
    for (const def of DEFAULT_SECTORS) {
      const shown = site.SECTORS.find((s: any) => s.code === def.code);
      expect([def.code, sorted(shown.modules)]).toEqual([def.code, sorted([...def.modules, 'dashboard'])]);
    }
  });

  it('chaque module affiché a un nom et une description dans les trois langues', () => {
    const shownModules = new Set<string>(site.SECTORS.flatMap((s: any) => s.modules));
    for (const key of shownModules) {
      expect(site.MODULE_INFO[key]).toBeDefined();
      for (const lang of ['fr', 'en', 'es']) {
        expect(site.MODULE_INFO[key].label[lang].length).toBeGreaterThan(1);
        expect(site.MODULE_INFO[key].desc[lang].length).toBeGreaterThan(10);
      }
    }
    const grouped = site.MODULE_GROUPS.flatMap((g: any) => g.modules);
    expect(sorted(grouped)).toEqual(sorted(site.ALL_MODULES));
  });

  it('ERP gratuit : le site n’annonce ni formule, ni prix, ni moyen de paiement', () => {
    for (const key of ['PLANS', 'PAYMENT_METHOD_LABELS', 'ONLINE_PAYMENT_METHODS', 'DEFAULT_PAYMENT_METHODS', 'DEFAULT_TRIAL_HOURS', 'trialLabel', 'planIncludes']) {
      expect(site[key]).toBeUndefined();
    }
    expect(site.FREE_ERP).toBe(true);
  });
});
