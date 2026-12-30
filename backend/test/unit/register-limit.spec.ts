/**
 * Limite d'inscription réglable (src/modules/auth/register-limit.ts) : valeurs par défaut inchangées (20 par 10 minutes et par adresse
 * IP), réglages valides pris en compte, valeurs invalides ou dangereuses (0, négatif, texte, tranche trop courte) ramenées aux défauts,
 * maximum imposé, et lecture à CHAQUE requête par la route POST /auth/register. Aucun réseau, aucune base.
 */
import 'reflect-metadata';
import { AuthController } from '../../src/modules/auth/auth.controller';
import { boundedIntFromEnv, registerLimit, registerWindowMs } from '../../src/modules/auth/register-limit';

const NAMES = ['AUTH_REGISTER_LIMIT', 'AUTH_REGISTER_WINDOW_SECONDS'] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  NAMES.forEach((name) => {
    saved[name] = process.env[name];
    delete process.env[name];
  });
});
afterEach(() => {
  NAMES.forEach((name) => {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  });
});

describe('Limite d’inscription : valeurs par défaut', () => {
  it('sans réglage : 20 inscriptions par tranche de 10 minutes, comme avant', () => {
    expect(registerLimit()).toBe(20);
    expect(registerWindowMs()).toBe(600_000);
  });
});

describe('Limite d’inscription : réglages valides', () => {
  it('un atelier de 80 personnes sur une même adresse : 100 par heure', () => {
    process.env.AUTH_REGISTER_LIMIT = '100';
    process.env.AUTH_REGISTER_WINDOW_SECONDS = '3600';
    expect(registerLimit()).toBe(100);
    expect(registerWindowMs()).toBe(3_600_000);
  });

  it('les espaces autour du nombre sont ignorés', () => {
    process.env.AUTH_REGISTER_LIMIT = ' 12 ';
    expect(registerLimit()).toBe(12);
  });

  it('les bornes elles-mêmes sont acceptées : 1 inscription, tranche de 10 secondes', () => {
    process.env.AUTH_REGISTER_LIMIT = '1';
    process.env.AUTH_REGISTER_WINDOW_SECONDS = '10';
    expect(registerLimit()).toBe(1);
    expect(registerWindowMs()).toBe(10_000);
  });
});

describe('Limite d’inscription : valeurs invalides ou dangereuses', () => {
  it.each(['', '   ', 'abc', '0', '-5', '1.5', '10e2', '0x10', '+3', 'vingt'])('« %s » redonne la valeur par défaut (la protection ne se coupe pas)', (raw) => {
    process.env.AUTH_REGISTER_LIMIT = raw;
    process.env.AUTH_REGISTER_WINDOW_SECONDS = raw;
    expect(registerLimit()).toBe(20);
    expect(registerWindowMs()).toBe(600_000);
  });

  it('une tranche de moins de 10 secondes redonne la valeur par défaut', () => {
    process.env.AUTH_REGISTER_WINDOW_SECONDS = '9';
    expect(registerWindowMs()).toBe(600_000);
  });

  it('une valeur trop grande est ramenée au maximum (1000 inscriptions, 24 heures)', () => {
    process.env.AUTH_REGISTER_LIMIT = '5000';
    process.env.AUTH_REGISTER_WINDOW_SECONDS = '999999';
    expect(registerLimit()).toBe(1000);
    expect(registerWindowMs()).toBe(86_400_000);
  });

  it('un nombre immense ne fait pas planter la lecture', () => {
    process.env.AUTH_REGISTER_LIMIT = '9'.repeat(40);
    expect(registerLimit()).toBe(1000);
  });

  it('l’environnement fourni à la fonction est utilisé (pas seulement process.env)', () => {
    expect(boundedIntFromEnv('X', 7, 1, 9, { X: '4' })).toBe(4);
    expect(boundedIntFromEnv('X', 7, 1, 9, {})).toBe(7);
  });
});

describe('Route POST /auth/register : la limite est lue à chaque requête', () => {
  const metadata = (key: string): unknown => Reflect.getMetadata(key, AuthController.prototype.register);

  it('la route utilise les deux fonctions de réglage (et non des nombres figés au chargement)', () => {
    expect(metadata('THROTTLER:LIMITdefault')).toBe(registerLimit);
    expect(metadata('THROTTLER:TTLdefault')).toBe(registerWindowMs);
  });

  it('le garde de débit obtient la valeur du moment : un changement de réglage est pris en compte sans recompiler', () => {
    const limit = metadata('THROTTLER:LIMITdefault') as () => number;
    const ttl = metadata('THROTTLER:TTLdefault') as () => number;
    expect([limit(), ttl()]).toEqual([20, 600_000]);
    process.env.AUTH_REGISTER_LIMIT = '3';
    process.env.AUTH_REGISTER_WINDOW_SECONDS = '60';
    expect([limit(), ttl()]).toEqual([3, 60_000]);
  });

  it('les autres routes d’authentification gardent leurs limites propres (connexion : 10 par minute)', () => {
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', AuthController.prototype.login)).toBe(10);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', AuthController.prototype.login)).toBe(60_000);
  });
});
