/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux DataSource, faux requêtes) */
import { Observable, lastValueFrom } from 'rxjs';
import {
  ALL_TENANTS, TenantContextInterceptor, currentScope, currentTenant, installTenantConnections, isTenantScoped, rlsEnabled,
  runAsSystem, runInTenant, scopeRequestTo, tenantRequestScope, tenantSetting,
} from '../../src/common/security/tenant-context';

const withEnv = async (env: Record<string, string | undefined>, fn: () => unknown) => {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  try { return await fn(); } finally { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
};

describe('isTenantScoped', () => {
  it('cloisonne les clients et les membres d’équipe, pas les administrateurs ni les transporteurs', () => {
    expect(isTenantScoped({ role: 'client', userId: 7 })).toBe(true);
    expect(isTenantScoped({ role: 'comptable', userId: 7 })).toBe(true);
    expect(isTenantScoped({ role: 'admin', userId: 1 })).toBe(false);
    expect(isTenantScoped({ role: 'transporteur', userId: 9 })).toBe(false);
    expect(isTenantScoped(undefined)).toBe(false);
    expect(isTenantScoped({ role: 'client' })).toBe(false);
  });
});

describe('rlsEnabled — actif par défaut en production', () => {
  it('production sans variable : actif ; RLS_ENABLED=false le coupe ; ailleurs : seulement sur demande', async () => {
    await withEnv({ NODE_ENV: 'production', RLS_ENABLED: undefined }, () => expect(rlsEnabled()).toBe(true));
    await withEnv({ NODE_ENV: 'production', RLS_ENABLED: 'false' }, () => expect(rlsEnabled()).toBe(false));
    await withEnv({ NODE_ENV: 'development', RLS_ENABLED: undefined }, () => expect(rlsEnabled()).toBe(false));
    await withEnv({ NODE_ENV: 'test', RLS_ENABLED: 'true' }, () => expect(rlsEnabled()).toBe(true));
  });
});

describe('contexte de société', () => {
  it('est visible dans les appels asynchrones imbriqués, et disparaît ensuite', async () => {
    expect(currentTenant()).toBeNull();
    expect(currentScope()).toBeNull();
    await runInTenant(42, async () => {
      await new Promise((r) => setTimeout(r, 5));
      expect(currentTenant()).toBe(42);
    });
    expect(currentScope()).toBeNull();
  });
  it('deux contextes simultanés ne se mélangent pas', async () => {
    const seen = await Promise.all([1, 2, 3, 4].map((id) => runInTenant(id, async () => { await new Promise((r) => setTimeout(r, 10 - id)); return currentTenant(); })));
    expect(seen).toEqual([1, 2, 3, 4]);
  });
  it('runAsSystem déclare « toutes les sociétés » ; runInTenant refuse un identifiant invalide', async () => {
    await runAsSystem(async () => { expect(currentScope()).toBe(ALL_TENANTS); expect(currentTenant()).toBeNull(); });
    expect(() => runInTenant(0, () => 1)).toThrow(/invalide/);
    expect(() => runInTenant(Number.NaN, () => 1)).toThrow(/invalide/);
  });
});

describe('tenantSetting — refus par défaut', () => {
  it('RLS actif : aucun contexte → "" (la base ne montre rien) ; société → son id ; système → *', async () => {
    await withEnv({ RLS_ENABLED: 'true' }, async () => {
      expect(tenantSetting()).toBe('');
      await runInTenant(5, async () => expect(tenantSetting()).toBe('5'));
      await runAsSystem(async () => expect(tenantSetting()).toBe('*'));
    });
  });
  it('RLS coupé : toujours * (comportement d’avant, quel que soit le rôle de la base)', async () => {
    await withEnv({ RLS_ENABLED: 'false' }, async () => {
      expect(tenantSetting()).toBe('*');
      await runInTenant(5, async () => expect(tenantSetting()).toBe('*'));
    });
  });
});

describe('requête HTTP : contexte ouvert à *, restreint par JwtAuthGuard', () => {
  const inRequest = <T>(fn: () => Promise<T>) => new Promise<T>((resolve, reject) => tenantRequestScope({} as any, {} as any, () => { fn().then(resolve, reject); }));

  it('route publique : * ; client authentifié : sa société ; administrateur et transporteur : *', async () => {
    expect(await inRequest(async () => currentScope())).toBe('*');
    expect(await inRequest(async () => { const req: any = { user: { role: 'client', userId: 12 } }; scopeRequestTo(req); await new Promise((r) => setTimeout(r, 2)); return [currentScope(), req.__tenantScope]; })).toEqual(['12', '12']);
    expect(await inRequest(async () => { scopeRequestTo({ user: { role: 'admin', userId: 1 } }); return currentScope(); })).toBe('*');
    expect(await inRequest(async () => { scopeRequestTo({ user: { role: 'transporteur', userId: 3 } }); return currentScope(); })).toBe('*');
  });

  it('deux requêtes simultanées gardent chacune leur société', async () => {
    const seen = await Promise.all([21, 22, 23].map((id) => inRequest(async () => { scopeRequestTo({ user: { role: 'client', userId: id } }); await new Promise((r) => setTimeout(r, 25 - id)); return currentScope(); })));
    expect(seen).toEqual(['21', '22', '23']);
  });

  it('intercepteur sans middleware (application de test) : ouvre le contexte avec la décision du garde', async () => {
    const interceptor = new TenantContextInterceptor();
    const ctx = (req: any) => ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => req }) }) as any;
    // Le gestionnaire lit le contexte au moment où il s'exécute (à l'abonnement), comme un vrai contrôleur.
    const handler = { handle: () => new Observable((sub) => { sub.next(currentScope()); sub.complete(); }) } as any;
    expect(await lastValueFrom(interceptor.intercept(ctx({ __tenantScope: '8' }), handler))).toBe('8');
    expect(await lastValueFrom(interceptor.intercept(ctx({}), handler))).toBe('*');
  });
});

describe('installTenantConnections', () => {
  const fakeDs = () => {
    const calls: string[][] = [];
    const conn: any = { query: jest.fn(async (_sql: string, params: string[]) => { calls.push(params); }) };
    const release = jest.fn();
    const driver: any = { obtainMasterConnection: async () => [conn, release] };
    return { ds: { driver } as any, conn, release, calls, driver };
  };

  it('pose la société de la requête sur la connexion, et ne répète pas si elle n’a pas changé', () => withEnv({ RLS_ENABLED: 'true' }, async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    await runInTenant(5, async () => { await driver.obtainMasterConnection(); await driver.obtainMasterConnection(); });
    expect(calls).toEqual([['5']]);
    await runInTenant(6, () => driver.obtainMasterConnection());
    expect(calls).toEqual([['5'], ['6']]);
  }));

  it('hors contexte, la connexion est remise à "" : refus par défaut, rien ne fuit d’une requête à l’autre', () => withEnv({ RLS_ENABLED: 'true' }, async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    await runInTenant(5, () => driver.obtainMasterConnection());
    await driver.obtainMasterConnection();
    await runAsSystem(() => driver.obtainMasterConnection());
    expect(calls).toEqual([['5'], [''], ['*']]);
  }));

  it('RLS coupé : la connexion reçoit * une seule fois', () => withEnv({ RLS_ENABLED: 'false' }, async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    await driver.obtainMasterConnection();
    await runInTenant(5, () => driver.obtainMasterConnection());
    expect(calls).toEqual([['*']]);
  }));

  it('si la pose échoue, la connexion est rendue au pool en erreur et l’erreur remonte', () => withEnv({ RLS_ENABLED: 'true' }, async () => {
    const { ds, conn, release, driver } = fakeDs();
    conn.query.mockRejectedValueOnce(new Error('boom'));
    installTenantConnections(ds);
    await expect(runInTenant(5, () => driver.obtainMasterConnection())).rejects.toThrow('boom');
    expect(release).toHaveBeenCalledWith(expect.any(Error));
  }));

  it('est idempotent', () => withEnv({ RLS_ENABLED: 'true' }, async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    installTenantConnections(ds);
    await runInTenant(5, () => driver.obtainMasterConnection());
    expect(calls).toEqual([['5']]);
  }));

  it('pilote sans obtainMasterConnection (TypeORM modifié) : arrêt explicite plutôt qu’une API aveugle', () => {
    expect(() => installTenantConnections({ driver: {} } as any)).toThrow(/obtainMasterConnection/);
  });
});
