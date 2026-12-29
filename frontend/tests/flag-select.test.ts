import { describe, expect, it } from 'vitest';
import { countryOptions } from '../lib/countries';
import { LIST_KEYS, PAGE_STEP, TYPEAHEAD_MS, extendTyped, isSearching, normalizeText, placeList, stepIndex, typeaheadIndex } from '../lib/flagSelect';

const NAMES = ['Afrique du Sud', 'Albanie', 'Algérie', 'Allemagne', 'Égypte', 'Maroc', 'Marshall (Îles)', 'Tunisie', 'Turquie', 'Côte d’Ivoire'];

describe('normalizeText : comparer sans accents ni majuscules', () => {
  it('retire les accents et passe en minuscules', () => {
    expect(normalizeText('Éthiopie')).toBe('ethiopie');
    expect(normalizeText('Curaçao')).toBe('curacao');
    expect(normalizeText('España')).toBe('espana');
  });

  it('apostrophe typographique ou droite : la même', () => {
    expect(normalizeText('Côte d’Ivoire')).toBe("cote d'ivoire");
    expect(normalizeText("Côte d'Ivoire")).toBe("cote d'ivoire");
  });
});

describe('typeaheadIndex : trouver un nom en tapant son début', () => {
  it('plusieurs lettres : la première option qui commence ainsi, accents et majuscules ignorés', () => {
    expect(typeaheadIndex(NAMES, 'al', 0)).toBe(1);
    expect(typeaheadIndex(NAMES, 'alg', 0)).toBe(2);
    expect(typeaheadIndex(NAMES, 'EGY', 0)).toBe(4);
    expect(typeaheadIndex(NAMES, 'cote d', 0)).toBe(9);
    expect(typeaheadIndex(NAMES, "cote d'i", 0)).toBe(9);
  });

  it('affiner la frappe garde l’option en cours tant qu’elle convient (pas de saut vers la suivante)', () => {
    expect(typeaheadIndex(NAMES, 'mar', 5)).toBe(5);
    expect(typeaheadIndex(NAMES, 'mars', 5)).toBe(6);
    expect(typeaheadIndex(NAMES, 'al', 1)).toBe(1);
    expect(typeaheadIndex(NAMES, 'all', 1)).toBe(3);
  });

  it('une seule lettre : l’option SUIVANTE qui commence par cette lettre, en bouclant', () => {
    expect(typeaheadIndex(NAMES, 't', 0)).toBe(7);
    expect(typeaheadIndex(NAMES, 't', 7)).toBe(8);
    expect(typeaheadIndex(NAMES, 't', 8)).toBe(7);
    expect(typeaheadIndex(NAMES, 'm', -1)).toBe(5);
  });

  it('la même lettre répétée (« tt ») parcourt les options de cette lettre', () => {
    expect(typeaheadIndex(NAMES, 'tt', 7)).toBe(8);
    expect(typeaheadIndex(NAMES, 'ttt', 8)).toBe(7);
  });

  it('rien ne correspond, texte vide, liste vide : -1', () => {
    expect(typeaheadIndex(NAMES, 'zz', 0)).toBe(-1);
    expect(typeaheadIndex(NAMES, 'zimbabwe', 3)).toBe(-1);
    expect(typeaheadIndex(NAMES, '', 0)).toBe(-1);
    expect(typeaheadIndex([], 'a', 0)).toBe(-1);
  });

  it('sur les vrais pays, dans chaque langue de l’assistant : le début d’un nom mène à ce pays', () => {
    const expectations: Array<[string, string, string]> = [['fr', 'tun', 'tunisie'], ['fr', 'etats', 'etats-unis'], ['fr', 'alg', 'algerie'], ['en', 'tun', 'tunisia'], ['en', 'unite', 'united'], ['es', 'tun', 'tunez'], ['es', 'espa', 'espana']];
    for (const [language, typed, expected] of expectations) {
      const labels = countryOptions(language).map((c) => c.name);
      const found = typeaheadIndex(labels, typed, 0);
      expect(found, `${language} « ${typed} »`).toBeGreaterThanOrEqual(0);
      expect(normalizeText(labels[found]).startsWith(expected), `${language} « ${typed} » → ${labels[found]}`).toBe(true);
    }
  });
});

describe('extendTyped / isSearching : la frappe en cours', () => {
  it('les lettres se cumulent tant qu’elles se suivent de près, puis une nouvelle recherche commence', () => {
    let typed = extendTyped({ text: '', at: 0 }, 'm', 1000);
    typed = extendTyped(typed, 'a', 1000 + TYPEAHEAD_MS - 1);
    expect(typed.text).toBe('ma');
    typed = extendTyped(typed, 'r', typed.at + TYPEAHEAD_MS + 1);
    expect(typed.text).toBe('r');
  });

  it('un espace tapé en cours de recherche en fait partie ; hors recherche, il ne fait que valider', () => {
    const typed = extendTyped({ text: '', at: 0 }, 'c', 5000);
    expect(isSearching(typed, 5000 + 100)).toBe(true);
    expect(isSearching(typed, 5000 + TYPEAHEAD_MS + 1)).toBe(false);
    expect(isSearching({ text: '', at: 5000 }, 5001)).toBe(false);
  });
});

describe('stepIndex : déplacement au clavier', () => {
  const N = 40;
  it('flèches : une option à la fois, arrêt aux extrémités', () => {
    expect(stepIndex('ArrowDown', 3, N)).toBe(4);
    expect(stepIndex('ArrowUp', 3, N)).toBe(2);
    expect(stepIndex('ArrowUp', 0, N)).toBe(0);
    expect(stepIndex('ArrowDown', N - 1, N)).toBe(N - 1);
  });

  it('début, fin, pages', () => {
    expect(stepIndex('Home', 17, N)).toBe(0);
    expect(stepIndex('End', 17, N)).toBe(N - 1);
    expect(stepIndex('PageDown', 5, N)).toBe(5 + PAGE_STEP);
    expect(stepIndex('PageDown', N - 3, N)).toBe(N - 1);
    expect(stepIndex('PageUp', 5, N)).toBe(0);
    expect(stepIndex('PageUp', 25, N)).toBe(25 - PAGE_STEP);
  });

  it('aucune option en surbrillance : on commence en haut ; liste vide : -1', () => {
    expect(stepIndex('ArrowDown', -1, N)).toBe(0);
    expect(stepIndex('ArrowUp', -1, N)).toBe(0);
    expect(stepIndex('ArrowDown', 0, 0)).toBe(-1);
    expect(stepIndex('End', 0, 0)).toBe(-1);
  });

  it('LIST_KEYS recense exactement les touches gérées', () => {
    expect([...LIST_KEYS].sort()).toEqual(['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp']);
  });
});

describe('placeList : où ouvrir la liste et quelle hauteur', () => {
  it('beaucoup de place sous le champ : on ouvre dessous, en grand', () => {
    expect(placeList(500, 100)).toEqual({ up: false, size: 'l' });
    expect(placeList(340, 900)).toEqual({ up: false, size: 'l' });
  });

  it('place moyenne ou courte sous le champ : on ouvre dessous mais plus bas de plafond', () => {
    expect(placeList(300, 900)).toEqual({ up: false, size: 'm' });
    expect(placeList(230, 900)).toEqual({ up: false, size: 's' });
  });

  it('très peu de place dessous et nettement plus au-dessus : on ouvre au-dessus', () => {
    expect(placeList(120, 600)).toEqual({ up: true, size: 'l' });
    expect(placeList(60, 280)).toEqual({ up: true, size: 'm' });
  });

  it('peu de place des deux côtés : on reste dessous (la page défile) sans se coller à un côté plus petit', () => {
    expect(placeList(100, 90)).toEqual({ up: false, size: 's' });
  });
});
