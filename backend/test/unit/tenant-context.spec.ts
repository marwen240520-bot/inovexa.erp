/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux DataSource, faux requêtes) */
import { currentTenant, installTenantConnections, isTenantScoped, runInTenant } from '../../src/common/security/tenant-context';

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

describe('contexte de société', () => {
  it('est visible dans les appels asynchrones imbriqués, et disparaît ensuite', async () => {
    expect(currentTenant()).toBeNull();
    await runInTenant(42, async () => {
      await new Promise((r) => setTimeout(r, 5));
      expect(currentTenant()).toBe(42);
    });
    expect(currentTenant()).toBeNull();
  });
  it('deux contextes simultanés ne se mélangent pas', async () => {
    const seen = await Promise.all([1, 2, 3, 4].map((id) => runInTenant(id, async () => { await new Promise((r) => setTimeout(r, 10 - id)); return currentTenant(); })));
    expect(seen).toEqual([1, 2, 3, 4]);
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

  it('pose la société de la requête sur la connexion, et ne répète pas si elle n’a pas changé', async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    await runInTenant(5, async () => { await driver.obtainMasterConnection(); await driver.obtainMasterConnection(); });
    expect(calls).toEqual([['5']]);
    await runInTenant(6, () => driver.obtainMasterConnection());
    expect(calls).toEqual([['5'], ['6']]);
  });

  it('hors contexte, la connexion est remise à « aucune société » (rien ne fuit d’une requête à l’autre)', async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    await runInTenant(5, () => driver.obtainMasterConnection());
    await driver.obtainMasterConnection();
    expect(calls).toEqual([['5'], ['']]);
  });

  it('si la pose échoue, la connexion est rendue au pool en erreur et l’erreur remonte', async () => {
    const { ds, conn, release, driver } = fakeDs();
    conn.query.mockRejectedValueOnce(new Error('boom'));
    installTenantConnections(ds);
    await expect(runInTenant(5, () => driver.obtainMasterConnection())).rejects.toThrow('boom');
    expect(release).toHaveBeenCalledWith(expect.any(Error));
  });

  it('est idempotent', async () => {
    const { ds, driver, calls } = fakeDs();
    installTenantConnections(ds);
    installTenantConnections(ds);
    await runInTenant(5, () => driver.obtainMasterConnection());
    expect(calls).toEqual([['5']]);
  });
});
