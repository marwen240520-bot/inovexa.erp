import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTRY_CODES } from '../lib/countries';
import { FLAGS_DIR, LANGUAGE_FLAG, flagCodeForLanguage, flagSrc } from '../lib/flags';
import { SETUP_LANGS } from '../lib/setup';

const DIR = join(__dirname, '..', 'public', 'flags');
const files = readdirSync(DIR);
const svgs = files.filter((f) => f.endsWith('.svg'));

describe('drapeaux : un fichier par pays de la liste, rien en trop', () => {
  it('chaque pays proposé (assistant de configuration, paramètres) a son drapeau dans public/flags', () => {
    const missing = COUNTRY_CODES.filter((code) => !svgs.includes(`${code.toLowerCase()}.svg`));
    expect(missing, `pays sans drapeau : ${missing.join(', ')}`).toEqual([]);
  });

  it('aucun fichier orphelin : tout drapeau du dossier correspond à un pays de la liste', () => {
    const known = new Set(COUNTRY_CODES.map((code) => `${code.toLowerCase()}.svg`));
    expect(svgs.filter((f) => !known.has(f))).toEqual([]);
    expect(svgs).toHaveLength(COUNTRY_CODES.length);
  });

  it('seuls des SVG et la licence se trouvent dans le dossier', () => {
    expect(files.filter((f) => !f.endsWith('.svg')).sort()).toEqual(['LICENSE.txt']);
    expect(readFileSync(join(DIR, 'LICENSE.txt'), 'utf8')).toContain('MIT License');
  });

  it('chaque drapeau est un vrai SVG, sans script, sans gestionnaire d’événement ni lien vers l’extérieur', () => {
    const bad: string[] = [];
    for (const file of svgs) {
      const text = readFileSync(join(DIR, file), 'utf8');
      const external = text.replace('xmlns="http://www.w3.org/2000/svg"', '').replace(/xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/, '');
      if (!/^\s*<svg[\s>]/.test(text) || !/viewBox="/.test(text)) bad.push(`${file} : pas un SVG avec viewBox`);
      if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(text)) bad.push(`${file} : contenu actif`);
      if (/https?:\/\//i.test(external)) bad.push(`${file} : adresse externe`);
      if (text.length > 20_000) bad.push(`${file} : ${text.length} octets, trop lourd pour une liste`);
    }
    expect(bad).toEqual([]);
  });
});

describe('flagSrc : adresse du drapeau d’un pays', () => {
  it('majuscules ou minuscules, avec ou sans espaces : la même adresse', () => {
    expect(flagSrc('TN')).toBe(`${FLAGS_DIR}/tn.svg`);
    expect(flagSrc('tn')).toBe('/flags/tn.svg');
    expect(flagSrc(' Fr ')).toBe('/flags/fr.svg');
  });

  it('pas de drapeau pour un code inconnu ou vide, ni pour une tentative de sortir du dossier', () => {
    for (const code of ['', '  ', null, undefined, 'XX', 'ZZZ', 'T', '../tn', 'tn/../fr', 'tn.svg', 'EU']) expect(flagSrc(code as string | null | undefined), String(code)).toBeNull();
  });

  it('le Kosovo (XK, hors norme ISO mais proposé) a bien son drapeau', () => {
    expect(flagSrc('XK')).toBe('/flags/xk.svg');
  });
});

describe('drapeau d’une langue', () => {
  it('français → France, anglais → Royaume-Uni, espagnol → Espagne', () => {
    expect(LANGUAGE_FLAG).toEqual({ fr: 'FR', en: 'GB', es: 'ES' });
    expect(flagCodeForLanguage('fr')).toBe('FR');
    expect(flagCodeForLanguage('EN')).toBe('GB');
    expect(flagCodeForLanguage('es')).toBe('ES');
  });

  it('chaque langue de l’assistant a un drapeau qui existe ; une langue inconnue n’en a pas', () => {
    for (const language of SETUP_LANGS) expect(flagSrc(flagCodeForLanguage(language)), language).not.toBeNull();
    expect(flagCodeForLanguage('ar')).toBeNull();
    expect(flagCodeForLanguage('')).toBeNull();
    expect(flagCodeForLanguage(null)).toBeNull();
  });
});

describe('page Réglages et sécurité : aucun drapeau ne vient d’un service tiers', () => {
  const ROOT = join(__dirname, '..');
  const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

  /** Fichiers de code du site (hors dépendances, build et tests) : on y cherche l'adresse du service de drapeaux. */
  function sources(dir: string): string[] {
    return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return ['node_modules', '.next', 'public'].includes(entry.name) ? [] : sources(path);
      return /\.(tsx?|jsx?|mjs|css)$/.test(entry.name) ? [path] : [];
    });
  }

  it('la page Réglages montre le drapeau de la langue choisie depuis public/flags (drapeau du site, sans requête externe)', () => {
    const page = read('app/dashboard/settings/page.tsx');
    expect(page).not.toMatch(/flagcdn/i);
    expect(page).toContain('flagSrc(flagCodeForLanguage(settings.language))');
    expect(page).not.toMatch(/src=\{`https?:\/\//);
  });

  it('aucun fichier du site (app, components, lib, contexts, hooks) ni proxy.ts / next.config.js ne cite flagcdn.com', () => {
    const files = ['app', 'components', 'lib', 'contexts', 'hooks'].flatMap((dir) => sources(dir)).concat(['proxy.ts', 'next.config.js']);
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => /flagcdn/i.test(read(file)))).toEqual([]);
  });

  it('la politique de sécurité (img-src) n’autorise plus aucun service de drapeaux', () => {
    const csp = read('proxy.ts');
    const imgSrc = csp.slice(csp.indexOf("'img-src': ["), csp.indexOf("'font-src': ["));
    expect(imgSrc).toContain("'self'");
    expect(imgSrc).not.toMatch(/flag/i);
  });

  it('les trois drapeaux de langue de la page Réglages existent dans public/flags', () => {
    for (const language of ['fr', 'en', 'es']) {
      const src = flagSrc(flagCodeForLanguage(language));
      expect(src, language).not.toBeNull();
      expect(files, language).toContain(String(src).replace(`${FLAGS_DIR}/`, ''));
    }
  });
});
