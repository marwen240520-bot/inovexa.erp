import { decryptSecret, encryptedColumn, encryptSecret, isEncrypted, SECRET_PREFIX } from '../../src/common/security/secret-box';
import { sslOptions } from '../../src/database/typeorm.config';

describe('secret-box (chiffrement du secret 2FA)', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.TOTP_ENCRYPTION_KEY = 'cle-de-test-cle-de-test-cle-de-test-123456';
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it('chiffre puis déchiffre', () => {
    const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    const stored = encryptSecret(secret);
    expect(stored.startsWith(SECRET_PREFIX)).toBe(true);
    expect(stored).not.toContain(secret);
    expect(decryptSecret(stored)).toBe(secret);
  });

  it('deux chiffrements du même secret donnent des valeurs différentes (IV aléatoire)', () => {
    expect(encryptSecret('ABCDEFGH')).not.toBe(encryptSecret('ABCDEFGH'));
  });

  it('ne chiffre pas deux fois et accepte les anciens secrets en clair', () => {
    const stored = encryptSecret('ABCDEFGH');
    expect(encryptSecret(stored)).toBe(stored);
    expect(isEncrypted('ABCDEFGH')).toBe(false);
    expect(decryptSecret('ABCDEFGH')).toBe('ABCDEFGH');
  });

  it('la valeur chiffrée tient dans la colonne (255 caractères)', () => {
    expect(encryptSecret('A'.repeat(32)).length).toBeLessThan(255);
  });

  it('une valeur altérée est rejetée', () => {
    const stored = encryptSecret('ABCDEFGH');
    const tampered = stored.slice(0, -2) + (stored.endsWith('AA') ? 'BB' : 'AA');
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('une autre clé ne déchiffre pas', () => {
    const stored = encryptSecret('ABCDEFGH');
    process.env.TOTP_ENCRYPTION_KEY = 'une-autre-cle-une-autre-cle-une-autre-123';
    expect(() => decryptSecret(stored)).toThrow();
  });

  it('transformateur de colonne : null et vide traversent, clé inconnue → null (jamais d’accès accordé)', () => {
    expect(encryptedColumn.to(null)).toBeNull();
    expect(encryptedColumn.from(null)).toBeNull();
    const stored = encryptedColumn.to('ABCDEFGH') as string;
    expect(encryptedColumn.from(stored)).toBe('ABCDEFGH');
    process.env.TOTP_ENCRYPTION_KEY = 'une-autre-cle-une-autre-cle-une-autre-123';
    expect(encryptedColumn.from(stored)).toBeNull();
  });
});

describe('SSL de la base', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('désactivé par défaut', () => {
    delete process.env.DB_SSL;
    expect(sslOptions()).toBe(false);
  });
  it('activé : certificat vérifié par défaut', () => {
    process.env.DB_SSL = 'true';
    delete process.env.DB_SSL_INSECURE;
    delete process.env.DB_SSL_CA;
    expect(sslOptions()).toEqual({ rejectUnauthorized: true });
  });
  it('avec une autorité (DB_SSL_CA) : vérifié avec cette autorité', () => {
    process.env.DB_SSL = 'true';
    process.env.DB_SSL_CA = '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----';
    expect(sslOptions()).toMatchObject({ rejectUnauthorized: true });
    expect((sslOptions() as any).ca).toContain('\n');
  });
  it('DB_SSL_INSECURE=true : ancien comportement, explicite', () => {
    process.env.DB_SSL = 'true';
    process.env.DB_SSL_INSECURE = 'true';
    expect(sslOptions()).toEqual({ rejectUnauthorized: false });
  });
});
