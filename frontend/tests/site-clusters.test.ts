// Maillage interne du blog : chaque article a un cluster, et chaque cluster mène à des pages de marché et de secteur qui existent,
// dans les trois langues, avec le nom et le résumé de la page cible.
import { describe, expect, it } from 'vitest';
import { EDITIONS } from '@/lib/editions';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { CLUSTERS, POST_CLUSTER, allPostBases, clusterOf, nextSteps } from '@/lib/site/clusters';
import { isMissingSitePage } from '@/lib/site/knownPaths';
import { MARKET_CODES, MARKET_NAMES } from '@/lib/site/marketCodes';
import { localizedPath } from '@/lib/site/paths';

describe('clusters du blog', () => {
  it('chaque article du catalogue a un cluster, et aucun cluster ne vise un article qui n\'existe pas', () => {
    const bases = allPostBases();
    expect(bases.length).toBeGreaterThanOrEqual(46);
    expect(bases.filter((base) => !(base in POST_CLUSTER)), 'articles sans cluster').toEqual([]);
    expect(Object.keys(POST_CLUSTER).filter((base) => !bases.includes(base)), 'clusters orphelins').toEqual([]);
    for (const base of bases) expect(Object.keys(CLUSTERS)).toContain(clusterOf(base));
  });

  it('un article inconnu retombe sur les guides généraux', () => {
    expect(clusterOf('un-article-pas-encore-classe')).toBe('choisir');
  });

  it('chaque cluster propose au plus deux pays ou régions et deux secteurs, tous existants', () => {
    for (const [id, cluster] of Object.entries(CLUSTERS)) {
      expect(cluster.markets.length, id).toBeGreaterThanOrEqual(1);
      expect(cluster.markets.length, id).toBeLessThanOrEqual(2);
      expect(cluster.sectors.length, id).toBeGreaterThanOrEqual(1);
      expect(cluster.sectors.length, id).toBeLessThanOrEqual(2);
      for (const market of cluster.markets) expect(MARKET_CODES as readonly string[], `${id} → ${market}`).toContain(market);
      for (const sector of cluster.sectors) expect(EDITIONS[sector], `${id} → ${sector}`).toBeTruthy();
    }
  });

  it('chaque article mène, dans chaque langue, à des pages qui existent et portent le nom de la page cible', () => {
    for (const base of allPostBases()) {
      for (const lang of SUPPORTED_LANGUAGES) {
        const steps = nextSteps(base, lang);
        expect(steps.length, `${base} ${lang}`).toBeGreaterThanOrEqual(2);
        expect(new Set(steps.map((step) => step.href)).size, `${base} ${lang} : liens en double`).toBe(steps.length);
        for (const step of steps) {
          expect(step.name.trim().length, `${base} ${lang} ${step.href}`).toBeGreaterThan(0);
          expect(isMissingSitePage(localizedPath(step.href, lang)), `${lang} ${step.href}`).toBe(false);
          if (step.kind === 'market') expect(step.name).toBe(MARKET_NAMES[step.code as keyof typeof MARKET_NAMES][lang]);
        }
      }
    }
  });

  it('les articles sur la Tunisie mènent à la page Tunisie ; ceux sur l\'Europe à la page Europe', () => {
    expect(nextSteps('prix-erp-tunisie', 'fr').map((step) => step.href)).toContain('/markets/tunisia');
    expect(nextSteps('el-fatoora-facture-electronique-erp', 'fr').map((step) => step.href)).toContain('/markets/tunisia');
    expect(nextSteps('top-erp-france', 'fr').map((step) => step.href)).toContain('/markets/europe');
    expect(nextSteps('tunisia-textile-erp', 'en').map((step) => step.href)).toContain('/sectors/textile');
  });
});

describe('listes du blog et articles écrits dans une seule langue', () => {
  it('un article seulement français est dans la liste française, jamais dans la liste anglaise ni espagnole ; les articles anglais restent proposés partout', async () => {
    const { listPosts } = await import('@/lib/site/content');
    const frenchOnly = ['prix-erp-tunisie-fr', 'comment-choisir-un-erp-pme-tunisie-fr', 'el-fatoora-facture-electronique-erp-fr', 'logiciel-gestion-de-stock-fr', 'eviter-rupture-surstock-pme-fr', 'gestion-achats-fournisseurs-fr', 'erp-cloud-ou-sur-site-fr'];
    const french = listPosts('fr').map((post) => post.slug);
    const english = listPosts('en').map((post) => post.slug);
    const spanish = listPosts('es').map((post) => post.slug);
    for (const slug of frenchOnly) {
      expect(french, slug).toContain(slug);
      expect(english, slug).not.toContain(slug);
      expect(spanish, slug).not.toContain(slug);
    }
    expect(english).toHaveLength(39);
    expect(french).toHaveLength(39 + 7);
    expect(spanish).toHaveLength(39);
    expect(french[0]).toBe('comment-choisir-un-erp-pme-tunisie-fr');
  });
});
