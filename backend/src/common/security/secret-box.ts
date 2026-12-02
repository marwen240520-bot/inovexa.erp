import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import type { ValueTransformer } from 'typeorm';

/**
 * Chiffrement des secrets gardés en base (AES-256-GCM) — aujourd'hui : le secret TOTP de la double authentification.
 * Une copie de la base ne suffit plus à fabriquer les codes à 6 chiffres des utilisateurs.
 *
 * Clé : TOTP_ENCRYPTION_KEY (recommandé, distincte de JWT_SECRET), sinon JWT_SECRET.
 * ⚠️ Changer cette clé rend les secrets existants illisibles : les utilisateurs devraient refaire la configuration 2FA.
 *
 * Format stocké : "enc:v1:" + base64url(iv[12] | étiquette[16] | texte chiffré).
 * Une valeur sans ce préfixe est un ancien secret en clair : elle est lue telle quelle, puis chiffrée à sa prochaine écriture
 * (et par la migration EncryptTwoFactorSecret).
 */
export const SECRET_PREFIX = 'enc:v1:';

let cached: { material: string; key: Buffer } | null = null;

function keyMaterial(): string {
  const material = (process.env.TOTP_ENCRYPTION_KEY || process.env.JWT_SECRET || '').trim();
  if (!material) {
    // Hors production, la clé de développement de jwt.strategy est utilisée : mêmes valeurs en local sans configuration.
    if (process.env.NODE_ENV === 'production') throw new Error('TOTP_ENCRYPTION_KEY ou JWT_SECRET est requis pour chiffrer les secrets 2FA.');
    return 'dev-only-secret-not-for-production';
  }
  return material;
}

function key(): Buffer {
  const material = keyMaterial();
  if (!cached || cached.material !== material) cached = { material, key: scryptSync(material, 'inovexa:secret-box:v1', 32) };
  return cached.key;
}

export const isEncrypted = (value: string): boolean => value.startsWith(SECRET_PREFIX);

export function encryptSecret(plain: string): string {
  if (isEncrypted(plain)) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return SECRET_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** Déchiffre ; une valeur en clair (ancien format) est renvoyée telle quelle. */
export function decryptSecret(stored: string): string {
  if (!isEncrypted(stored)) return stored;
  const raw = Buffer.from(stored.slice(SECRET_PREFIX.length), 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

/** Transformateur de colonne TypeORM : chiffre à l'écriture, déchiffre à la lecture. Le reste du code manipule le secret en clair. */
export const encryptedColumn: ValueTransformer = {
  to: (value?: string | null) => (value == null || value === '' ? value : encryptSecret(value)),
  from: (value?: string | null) => {
    if (value == null || value === '') return value;
    try {
      return decryptSecret(value);
    } catch {
      // Clé changée ou valeur corrompue : le 2FA de ce compte est inutilisable (la connexion échoue, jamais d'accès accordé).
      return null;
    }
  },
};
