// tests/post-cta.test.ts — bloc d'appel à l'action des articles : l'inscription gratuite est toujours proposée (lib/site/postCta.ts).
import { describe, expect, it } from 'vitest';
import { isRegisterHref, withRegisterAction } from '@/lib/site/postCta';
import { listPosts, loadPost, siteT } from '@/lib/site/content';

describe('isRegisterHref', () => {
  it("reconnaît l'inscription, avec ou sans paramètre, et rien d'autre", () => {
    expect(isRegisterHref('/auth/register')).toBe(true);
    expect(isRegisterHref('/auth/register?sector=retail')).toBe(true);
    expect(isRegisterHref('/auth/register#form')).toBe(true);
    expect(isRegisterHref('/auth/registered')).toBe(false);
    expect(isRegisterHref('/auth/login')).toBe(false);
    expect(isRegisterHref('/contact')).toBe(false);
    expect(isRegisterHref('/markets')).toBe(false);
  });
});

describe('withRegisterAction', () => {
  it("ajoute l'inscription en dernier quand l'article n'y mène pas, sans toucher à l'ordre existant", () => {
    const actions = [{ href: '/contact', label: 'Réserver un appel de 30 min' }];
    expect(withRegisterAction(actions, 'Commencer gratuitement')).toEqual([
      { href: '/contact', label: 'Réserver un appel de 30 min' },
      { href: '/auth/register', label: 'Commencer gratuitement' },
    ]);
    const two = [
      { href: '/markets', label: 'Marchés' },
      { href: '/contact', label: 'Contact' },
    ];
    expect(withRegisterAction(two, 'Go').map((a) => a.href)).toEqual(['/markets', '/contact', '/auth/register']);
  });

  it("ne duplique pas l'inscription quand elle est déjà là (même avec un paramètre)", () => {
    const one = [{ href: '/auth/register', label: 'Créer votre compte gratuit' }];
    expect(withRegisterAction(one, 'Go')).toEqual(one);
    const withSector = [
      { href: '/auth/register?sector=textile', label: 'Textile' },
      { href: '/sectors/textile', label: 'Secteur' },
    ];
    expect(withRegisterAction(withSector, 'Go')).toEqual(withSector);
  });

  it("ne modifie pas le tableau d'origine", () => {
    const actions = [{ href: '/contact', label: 'Contact' }];
    withRegisterAction(actions, 'Go');
    expect(actions).toHaveLength(1);
  });
});

describe("articles réels : chacun propose l'inscription gratuite en fin de page", () => {
  const langs = ['fr', 'en', 'es'] as const;
  const posts = langs.flatMap((lang) => listPosts(lang));

  it('il y a des articles dans les trois langues', () => {
    expect(posts.length).toBeGreaterThanOrEqual(70);
    for (const lang of langs) expect(listPosts(lang).length, lang).toBeGreaterThan(0);
  });

  it("chaque article a un appel à l'action ; une fois complété, il mène à l'inscription, avec un libellé dans sa langue, sans doublon", async () => {
    for (const summary of posts) {
      const post = await loadPost(summary.slug);
      expect(post, summary.slug).not.toBeNull();
      expect(post!.cta, summary.slug).not.toBeNull();
      const label = siteT(post!.lang)('cta.startFree');
      expect(label.length, summary.slug).toBeGreaterThan(0);
      const before = post!.cta!.actions.filter((a) => isRegisterHref(a.href)).length;
      const after = withRegisterAction(post!.cta!.actions, label).filter((a) => isRegisterHref(a.href)).length;
      expect(after, summary.slug).toBe(Math.max(before, 1));
    }
  });
});
