import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { ILike } from 'typeorm';
import { assertSafeStructure, AppValidationPipe, STRUCTURE_LIMITS } from '../../src/common/validation';
import { describeUsage, USAGE_RULES, InUseException } from '../../src/common/integrity/usage';
import { escapeLike, listOrPage, MAX_PAGE_SIZE, periodStart } from '../../src/common/pagination';

describe('Garde de structure des corps sans DTO', () => {
  it('accepte un corps ordinaire', () => {
    expect(() => assertSafeStructure({ name: 'Ali', lines: [{ productId: 1, quantity: 2 }], meta: { a: { b: [1, 2, 3] } } })).not.toThrow();
    expect(() => assertSafeStructure([{ a: 1 }, { a: 2 }])).not.toThrow();
    expect(() => assertSafeStructure(null)).not.toThrow();
    expect(() => assertSafeStructure('texte')).not.toThrow();
  });

  it('refuse __proto__, constructor et prototype à tout niveau', () => {
    expect(() => assertSafeStructure(JSON.parse('{"__proto__":{"isAdmin":true}}'))).toThrow(BadRequestException);
    expect(() => assertSafeStructure(JSON.parse('{"a":{"b":[{"__proto__":1}]}}'))).toThrow(/__proto__/);
    expect(() => assertSafeStructure({ constructor: { prototype: {} } })).toThrow(/constructor/);
    expect(() => assertSafeStructure({ x: { prototype: 1 } })).toThrow(/prototype/);
  });

  it('refuse une imbrication trop profonde, une liste ou un objet démesurés', () => {
    let deep: any = { v: 1 };
    for (let i = 0; i < STRUCTURE_LIMITS.maxDepth + 3; i++) deep = { n: deep };
    expect(() => assertSafeStructure(deep)).toThrow(/imbriquée/);
    expect(() => assertSafeStructure(new Array(STRUCTURE_LIMITS.maxArray + 1).fill(0))).toThrow(/trop longue/);
    expect(() => assertSafeStructure(new Array(STRUCTURE_LIMITS.maxArray).fill(0))).not.toThrow();
    const wide: Record<string, number> = {};
    for (let i = 0; i <= STRUCTURE_LIMITS.maxKeys; i++) wide[`k${i}`] = i;
    expect(() => assertSafeStructure(wide)).toThrow(/trop de champs/);
  });

  it('le pipe applique le garde aux corps « any » mais pas aux paramètres typés', async () => {
    const pipe = new AppValidationPipe();
    const evil = JSON.parse('{"__proto__":{"role":"admin"},"name":"p"}');
    expect(() => pipe.transform(evil, { type: 'body', metatype: Object })).toThrow(BadRequestException);
    expect(() => pipe.transform(evil, { type: 'body', metatype: undefined })).toThrow(BadRequestException);
    expect(() => pipe.transform(evil, { type: 'query', metatype: Object })).toThrow(BadRequestException);
    // @Query('period') period?: string : paramètre simple, jamais touché
    await expect(pipe.transform('week', { type: 'query', metatype: String, data: 'period' })).resolves.toBe('week');
    // un chemin /:id n'est pas concerné non plus
    await expect(pipe.transform('12', { type: 'param', metatype: Object })).resolves.toBe('12');
  });
});

describe('Garde d’usage : messages', () => {
  it('décrit les usages au singulier et au pluriel, avec « et » final', () => {
    const rules = USAGE_RULES.client;
    expect(describeUsage([{ label: 'document', count: 1 }], rules)).toBe('1 document');
    expect(describeUsage([{ label: 'documents', count: 3 }, { label: 'projet', count: 1 }], rules)).toBe('3 documents et 1 projet');
    expect(describeUsage([{ label: 'documents', count: 2 }, { label: 'projet', count: 1 }, { label: 'commandes', count: 4 }], rules)).toBe('2 documents, 1 projet et 4 commandes');
  });

  it('construit un 409 stable (code IN_USE, détail chiffré, conseil)', () => {
    const err = new InUseException('product', [{ label: 'lignes de document', count: 2 }]);
    expect(err.getStatus()).toBe(409);
    const body = err.getResponse() as any;
    expect(body.code).toBe('IN_USE');
    expect(body.usage).toEqual([{ label: 'lignes de document', count: 2 }]);
    expect(body.message).toContain('Impossible de supprimer ce produit');
    expect(body.message).toContain('2 lignes de document');
    expect(body.message).toContain('Archivez-le');
    expect((new InUseException('category', [{ label: 'produit', count: 1 }]).getResponse() as any).message).toContain('elle est utilisée');
  });

  it('chaque règle est une requête de comptage paramétrée par la société ($1) et la fiche ($2)', () => {
    for (const [kind, rules] of Object.entries(USAGE_RULES)) {
      expect(rules.length).toBeGreaterThan(0);
      for (const rule of rules) {
        expect(rule.sql).toMatch(/^SELECT COUNT\(\*\)::int AS n FROM /);
        expect(rule.sql).toContain('$1');
        expect(rule.sql).toContain('$2');
        expect(rule.sql).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP)\b/i);
        expect(rule.label).toHaveLength(2);
      }
      // aucune règle ne fait confiance à l'absence de filtre de société
      expect(rules.every((r) => /"userId"/.test(r.sql))).toBe(true);
      expect(kind).toBeTruthy();
    }
  });
});

describe('Pagination optionnelle', () => {
  const makeRepo = () => {
    const calls: any = {};
    return {
      calls,
      find: jest.fn(async (opts: any) => { calls.find = opts; return [{ id: 2 }, { id: 1 }]; }),
      findAndCount: jest.fn(async (opts: any) => { calls.findAndCount = opts; return [[{ id: 2 }], 7]; }),
    } as any;
  };

  it('sans limit : tableau complet comme avant (find, ordre inchangé, aucun départage ajouté)', async () => {
    const repo = makeRepo();
    const out = await listOrPage(repo, { where: { userId: 1 } as any, order: { createdAt: 'DESC' } as any, q: {}, searchFields: ['name'] as any });
    expect(Array.isArray(out)).toBe(true);
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(repo.findAndCount).not.toHaveBeenCalled();
    expect(repo.calls.find.where).toEqual({ userId: 1 });
    expect(repo.calls.find.order).toEqual({ createdAt: 'DESC' });
  });

  it('avec limit : enveloppe { total, limit, offset, items } et départage par identifiant', async () => {
    const repo = makeRepo();
    const out: any = await listOrPage(repo, { where: { userId: 1 } as any, order: { createdAt: 'DESC' } as any, q: { limit: 5, offset: 10 }, searchFields: ['name'] as any });
    expect(out).toEqual({ total: 7, limit: 5, offset: 10, items: [{ id: 2 }] });
    expect(repo.calls.findAndCount).toMatchObject({ take: 5, skip: 10, order: { createdAt: 'DESC', id: 'DESC' } });
  });

  it('plafonne limit, ramène offset à 0 minimum', async () => {
    const repo = makeRepo();
    const out: any = await listOrPage(repo, { where: { userId: 1 } as any, order: {} as any, q: { limit: 99999, offset: -4 }, searchFields: [] });
    expect(out.limit).toBe(MAX_PAGE_SIZE);
    expect(out.offset).toBe(0);
  });

  it('la recherche devient un OU sur les champs, TOUJOURS combiné au filtre de société', async () => {
    const repo = makeRepo();
    await listOrPage(repo, { where: { userId: 7 } as any, order: {} as any, q: { search: '  Ali_50% ' }, searchFields: ['name', 'email'] as any });
    const where = repo.calls.find.where;
    expect(where).toHaveLength(2);
    expect(where.every((w: any) => w.userId === 7)).toBe(true);
    expect(where[0].name).toEqual(ILike('%Ali\\_50\\%%'));
    expect(where[1].email).toEqual(ILike('%Ali\\_50\\%%'));
  });

  it('décore uniquement les lignes renvoyées', async () => {
    const repo = makeRepo();
    const decorate = jest.fn((items: any[]) => items.map((i) => ({ ...i, extra: true })));
    const out: any = await listOrPage(repo, { where: {} as any, order: {} as any, q: { limit: 1 }, searchFields: [], decorate });
    expect(decorate).toHaveBeenCalledWith([{ id: 2 }]);
    expect(out.items).toEqual([{ id: 2, extra: true }]);
  });

  it('échappe les jokers de recherche', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('c:\\x')).toBe('c:\\\\x');
  });

  it('période : semaine, mois, année (si permis) ; le reste ne filtre rien', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    expect(periodStart('week', false, now)?.toISOString()).toBe('2026-12-09T10:00:00.000Z');
    expect(periodStart('month', false, now)?.toISOString()).toBe('2026-11-16T10:00:00.000Z');
    expect(periodStart('year', false, now)).toBeUndefined();
    expect(periodStart('year', true, now)?.toISOString()).toBe('2025-12-16T10:00:00.000Z');
    expect(periodStart('nimporte', true, now)).toBeUndefined();
    expect(periodStart(undefined, true, now)).toBeUndefined();
  });
});
