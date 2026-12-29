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
