import { describe, expect, it } from 'vitest';
import { docText, typeName, type DocDict } from '../lib/documentsText';
import { ONBOARDING_TEXTS } from '../lib/onboardingTexts';

const LANGS = ['fr', 'en', 'es'] as const;

/** Tous les libellés (chaînes) d'un dictionnaire, à toutes les profondeurs ; les textes à paramètres sont ignorés. */
function labels(node: unknown, out = new Set<string>()): Set<string> {
  if (typeof node === 'string') out.add(node);
  else if (node && typeof node === 'object') for (const v of Object.values(node)) labels(v, out);
  return out;
}

/** Structure d'un dictionnaire : chemins des clés et type de chaque valeur. */
function shape(node: unknown, prefix = ''): string[] {
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => shape(v, `${prefix}.${k}`));
  return [`${prefix}:${typeof node}`];
}

describe('textes du module Factures & devis', () => {
  it('les trois langues ont exactement les mêmes clés, sans texte vide', () => {
    const fr = shape(docText('fr')).sort();
    for (const lang of LANGS) {
      expect(shape(docText(lang)).sort()).toEqual(fr);
      for (const label of labels(docText(lang))) expect(label.trim()).not.toBe('');
    }
  });

  it('une langue inconnue retombe sur le français', () => {
    expect(docText('de')).toBe(docText('fr'));
    expect(docText(undefined)).toBe(docText('fr'));
  });

  it('les textes à paramètres sont accordés dans chaque langue', () => {
    expect(docText('fr').list.imported(2, 1)).toBe('2 facture(s) reprise(s), 1 ligne(s) ignorée(s).');
    expect(docText('en').list.imported(3, 0)).toBe('3 invoice(s) imported.');
    expect(docText('es').detail.withholding(1.5)).toBe('Retención en la fuente 1.5 %');
  });

  it('le nom d’un type suit la langue, avec repli sur le libellé du serveur', () => {
    expect(typeName(docText('en'), 'credit_note')).toBe('Credit note');
    expect(typeName(docText('es'), 'goods_receipt')).toBe('Recepción');
    expect(typeName(docText('en'), 'inconnu', 'Pièce')).toBe('Pièce');
  });

  // Les guides pas à pas citent les boutons tels qu'ils s'affichent : [[Bouton]]. Un bouton suivi de « (…) » est un écran
  // encore en français (le guide donne alors la traduction entre parenthèses) : il n'est pas concerné.
  it.each(LANGS)('les guides (%s) citent les boutons du module tels qu’ils s’affichent', (lang) => {
    const L: DocDict = docText(lang);
    const known = labels(L);
    for (const label of Object.values(L.newDoc)) known.add(`+ ${label}`);
    const guides = ONBOARDING_TEXTS[lang].guides.items;
    for (const key of ['sales', 'payments', 'purchases'] as const) {
      for (const step of guides[key].steps) {
        for (const m of step.matchAll(/\[\[([^\]]+)\]\](?! \()/g)) expect(known, `${lang}.${key} : [[${m[1]}]]`).toContain(m[1]);
      }
    }
  });
});
