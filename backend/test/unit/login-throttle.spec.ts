/* eslint-disable @typescript-eslint/no-explicit-any -- doublures de test (faux DataSource, faux requêtes) */
import { LoginThrottleService } from '../../src/common/security/login-throttle.service';

/** Mode mémoire (aucun DataSource) : même comportement que l'ancien limiteur. */
describe('LoginThrottleService (mémoire)', () => {
  it('bloque après le nombre d’échecs permis, et pas avant', async () => {
    const t = new LoginThrottleService();
    for (let i = 0; i < 4; i++) await t.fail('a@x.tn|1.1.1.1');
    await expect(t.assertNotBlocked('a@x.tn|1.1.1.1')).resolves.toBeUndefined();
    await t.fail('a@x.tn|1.1.1.1');
    await expect(t.assertNotBlocked('a@x.tn|1.1.1.1')).rejects.toMatchObject({ status: 429 });
  });

  it('les clés sont indépendantes, et reset débloque', async () => {
    const t = new LoginThrottleService();
    for (let i = 0; i < 5; i++) await t.fail('k1');
    await expect(t.assertNotBlocked('k1')).rejects.toMatchObject({ status: 429 });
    await expect(t.assertNotBlocked('k2')).resolves.toBeUndefined();
    await t.reset('k1');
    await expect(t.assertNotBlocked('k1')).resolves.toBeUndefined();
  });

  it('respecte une limite personnalisée (30 par adresse email)', async () => {
    const t = new LoginThrottleService();
    for (let i = 0; i < 29; i++) await t.fail('mail', 30);
    await expect(t.assertNotBlocked('mail')).resolves.toBeUndefined();
    await t.fail('mail', 30);
    await expect(t.assertNotBlocked('mail')).rejects.toMatchObject({ status: 429 });
  });
});

/** Mode PostgreSQL : un faux DataSource qui se comporte comme la table, pour vérifier le SQL attendu et le repli. */
describe('LoginThrottleService (base)', () => {
  it('lit blockedUntil dans la table et bloque en conséquence', async () => {
    const ds: any = { query: jest.fn(async (sql: string) => (/^SELECT/i.test(sql.trim()) ? [{ blockedUntil: String(Date.now() + 120_000) }] : [])) };
    const t = new LoginThrottleService(ds);
    await expect(t.assertNotBlocked('k')).rejects.toMatchObject({ status: 429 });
    expect(ds.query).toHaveBeenCalledWith(expect.stringContaining('FROM "auth_attempts"'), ['k']);
  });

  it('incrémente par un seul INSERT … ON CONFLICT (atomique)', async () => {
    // Le service lance un ménage une fois sur cent (`Math.random() < 0.01`), ce qui ajoute une requête DELETE : sans cette
    // doublure, ce test échouait au hasard environ une fois sur cent (vu dans la vérification du ZIP v4, code du service inchangé).
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const ds: any = { query: jest.fn(async () => []) };
      const t = new LoginThrottleService(ds);
      await t.fail('k', 5);
      expect(ds.query).toHaveBeenCalledTimes(1);
      expect(ds.query.mock.calls[0][0]).toMatch(/INSERT INTO "auth_attempts"[\s\S]*ON CONFLICT \("key"\) DO UPDATE/);
    } finally {
      random.mockRestore();
    }
  });

  it('base en panne : repli en mémoire, le blocage continue de fonctionner', async () => {
    const ds: any = { query: jest.fn(async () => { throw new Error('connexion perdue'); }) };
    const t = new LoginThrottleService(ds);
    for (let i = 0; i < 5; i++) await t.fail('k');
    await expect(t.assertNotBlocked('k')).rejects.toMatchObject({ status: 429 });
  });
});
