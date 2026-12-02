import { describe, expect, it } from 'vitest';
import { parseNumber, validateForm } from '../lib/formValidation';
import { apiMessage, isEmail } from '../lib/apiError';

describe('parseNumber', () => {
  it.each([
    ['12,5', 12.5],
    ['1 200,50', 1200.5],
    ['1.200,50', 1200.5],
    ['1,200.50', 1200.5],
    ['-3', -3],
    ['42', 42],
  ])('%s → %d', (input, expected) => expect(parseNumber(input)).toBe(expected));

  it.each(['', 'abc', '1,2,3x', '12abc', null, undefined, {}])('%j → NaN', (input) => expect(parseNumber(input as unknown)).toBeNaN());

  it('laisse passer un nombre tel quel', () => expect(parseNumber(7)).toBe(7));
});

describe('validateForm', () => {
  const rules = [
    { key: 'name', label: 'Nom *', required: true },
    { key: 'email', label: 'Email', type: 'email' as const },
    { key: 'qty', label: 'Quantité', type: 'int' as const, min: 1 },
  ];

  it('renvoie la première erreur seulement', () => {
    const err = validateForm('fr', { name: '', email: 'x', qty: 0 }, rules);
    expect(err?.key).toBe('name');
  });

  it('champ facultatif vide : accepté', () => {
    expect(validateForm('fr', { name: 'Ali', email: '', qty: '' }, rules)).toBeNull();
  });

  it('email invalide', () => {
    expect(validateForm('fr', { name: 'Ali', email: 'pas-un-email', qty: 1 }, rules)?.key).toBe('email');
  });

  it('entier : refuse les décimaux et les valeurs sous le minimum', () => {
    expect(validateForm('fr', { name: 'Ali', qty: '1,5' }, rules)?.key).toBe('qty');
    expect(validateForm('fr', { name: 'Ali', qty: '0' }, rules)?.key).toBe('qty');
    expect(validateForm('fr', { name: 'Ali', qty: '3' }, rules)).toBeNull();
  });

  it('le message existe dans les trois langues', () => {
    for (const lang of ['fr', 'en', 'es']) {
      expect(validateForm(lang, { name: '' }, rules)?.message.length).toBeGreaterThan(3);
    }
  });
});

describe('apiMessage / isEmail', () => {
  it('aplatit un tableau de messages', () => {
    expect(apiMessage({ message: ['Nom obligatoire.', 'Email invalide.'] }, 'x')).toBe('Nom obligatoire. · Email invalide.');
  });
  it('texte simple, sinon valeur par défaut', () => {
    expect(apiMessage({ message: 'Refusé' }, 'x')).toBe('Refusé');
    expect(apiMessage(null, 'défaut')).toBe('défaut');
    expect(apiMessage({ message: [] }, 'défaut')).toBe('défaut');
  });
  it('isEmail', () => {
    expect(isEmail(' a@b.tn ')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
    expect(isEmail('a b@c.tn')).toBe(false);
  });
});
