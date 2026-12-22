// Règles de sélection du sélecteur de modules (lib/modulePicker.ts) et textes du sélecteur (lib/modulePickerTexts.ts).
import { describe, expect, it } from 'vitest';
import {
  CORE_MODULE_KEYS, groupCountLabel, isCoreModule, moduleBlurb, moduleName, orderedSelection, pickerLayout, recommendedSelection, selectableModules,
  setModules, summarize, toggleGroup, toggleModule,
} from '../lib/modulePicker';
import { MODULE_PICKER_TEXTS, modulePickerTextsFor } from '../lib/modulePickerTexts';
import { MODULE_GROUPS, MODULE_INFO, SECTORS, pick } from '../lib/catalog';

describe('modules à choisir', () => {
  it('19 modules : tout le catalogue sauf tableau de bord, profil et paramètres', () => {
    const all = selectableModules();
    expect(all).toHaveLength(19);
    for (const core of CORE_MODULE_KEYS) expect(all).not.toContain(core);
    expect(new Set(all).size).toBe(all.length);
  });
  it('mêmes modules de base que le serveur', () => {
    expect([...CORE_MODULE_KEYS]).toEqual(['dashboard', 'profile', 'settings']);
    expect(isCoreModule('settings')).toBe(true);
    expect(isCoreModule('stock')).toBe(false);
  });
  it('chaque module conseillé par un secteur du catalogue est un module à choisir ou un module de base', () => {
    const all = new Set(selectableModules());
    for (const sector of SECTORS) for (const key of sector.modules) expect(all.has(key) || isCoreModule(key), `${sector.code}:${key}`).toBe(true);
  });
});

describe('groupes', () => {
  it('mêmes groupes que la barre latérale, dans l’ordre du catalogue, sans les modules de base', () => {
    const layout = pickerLayout(selectableModules(), 'fr');
    expect(layout.groups.map((g) => g.id)).toEqual(MODULE_GROUPS.map((g) => g.id));
    expect(layout.others).toEqual([]);
    expect(layout.groups.flatMap((g) => g.keys).sort()).toEqual([...selectableModules()].sort());
    expect(layout.groups.find((g) => g.id === 'insights')?.keys).not.toContain('dashboard');
  });
  it('le nom des groupes suit la langue', () => {
    expect(pickerLayout(['sales'], 'en').groups[0].label).toBe('Sales and customers');
    expect(pickerLayout(['sales'], 'es').groups[0].label).toBe('Ventas y clientes');
    expect(pickerLayout(['sales'], 'ar').groups[0].label).toBe('Vente et relation client');
  });
  it('un groupe sans module disponible n’est pas montré ; un module inconnu va à la suite', () => {
    const layout = pickerLayout(['sales', 'stock', 'mystere', 'dashboard'], 'fr');
    expect(layout.groups.map((g) => g.id)).toEqual(['commercial', 'supply']);
    expect(layout.others).toEqual(['mystere']);
  });
  it('l’ordre des modules est celui du catalogue, quel que soit l’ordre donné', () => {
    expect(pickerLayout(['stock', 'products', 'purchases'], 'fr').groups[0].keys).toEqual(['purchases', 'products', 'stock']);
  });
});

describe('sélection', () => {
  const keys = ['sales', 'orders', 'invoices'];
  it('résumé d’un groupe : aucun, une partie, tout', () => {
    expect(summarize(keys, new Set())).toEqual({ count: 0, total: 3, state: 'none' });
    expect(summarize(keys, new Set(['sales', 'hr']))).toEqual({ count: 1, total: 3, state: 'some' });
    expect(summarize(keys, new Set(keys))).toEqual({ count: 3, total: 3, state: 'all' });
    expect(groupCountLabel(summarize(keys, new Set(['sales'])))).toBe('1 / 3');
  });
  it('cocher ou décocher un module ne modifie pas la sélection d’origine', () => {
    const before = new Set(['sales']);
    const after = toggleModule(before, 'stock');
    expect([...before]).toEqual(['sales']);
    expect([...after].sort()).toEqual(['sales', 'stock']);
    expect([...toggleModule(after, 'sales')]).toEqual(['stock']);
  });
  it('case d’un groupe : vide ou partiel → tout cocher ; tout coché → tout décocher', () => {
    expect([...toggleGroup(new Set(), keys)].sort()).toEqual([...keys].sort());
    expect([...toggleGroup(new Set(['sales', 'hr']), keys)].sort()).toEqual(['hr', 'invoices', 'orders', 'sales']);
    expect([...toggleGroup(new Set([...keys, 'hr']), keys)]).toEqual(['hr']);
  });
  it('setModules ne touche pas aux modules des autres groupes', () => {
    expect([...setModules(new Set(['hr']), keys, true)].sort()).toEqual(['hr', 'invoices', 'orders', 'sales']);
    expect([...setModules(new Set(['hr', 'sales']), keys, false)]).toEqual(['hr']);
  });
  it('liste envoyée au serveur : ordre du catalogue, sans module de base, sans inconnu', () => {
    const all = selectableModules();
    expect(orderedSelection(['stock', 'dashboard', 'sales', 'zzz', 'sales'], all)).toEqual(['sales', 'stock']);
    expect(orderedSelection([], all)).toEqual([]);
    expect(orderedSelection(new Set(all), all)).toHaveLength(19);
  });
  it('modules conseillés d’un secteur : seulement ceux qui existent et ne sont pas de base', () => {
    const all = selectableModules();
    expect(recommendedSelection(['dashboard', 'products', 'pos', 'sales', 'pas-un-module'], all)).toEqual(['sales', 'pos', 'products']);
    expect(recommendedSelection(undefined, all)).toEqual([]);
    expect(recommendedSelection(null, all)).toEqual([]);
  });
});

describe('noms et descriptions', () => {
  it('rendez-vous et projets portent le vocabulaire du métier', () => {
    expect(moduleName('appointments', 'restaurant', 'fr')).toBe('Réservations');
    expect(moduleName('appointments', 'commerce', 'fr')).not.toBe('Réservations');
    // Les autres modules gardent le nom du catalogue, quel que soit le secteur.
    expect(moduleName('stock', 'restaurant', 'en')).toBe(pick(MODULE_INFO.stock.label, 'en'));
  });
  it('module inconnu : sa clé ; description vide', () => {
    expect(moduleName('mystere', null, 'fr')).toBe('mystere');
    expect(moduleBlurb('mystere', 'fr')).toBe('');
    expect(moduleBlurb('stock', 'fr').length).toBeGreaterThan(10);
  });
});

describe('textes du sélecteur', () => {
  it('les trois langues portent les mêmes clés et les mêmes marqueurs', () => {
    const keys = Object.keys(MODULE_PICKER_TEXTS.fr).sort();
    for (const lang of ['fr', 'en', 'es'] as const) {
      expect(Object.keys(MODULE_PICKER_TEXTS[lang]).sort()).toEqual(keys);
      for (const [key, value] of Object.entries(MODULE_PICKER_TEXTS[lang])) expect(value.trim().length, `${lang}.${key}`).toBeGreaterThan(1);
      expect(MODULE_PICKER_TEXTS[lang].groupAll).toContain('{group}');
      expect(MODULE_PICKER_TEXTS[lang].groupCount).toContain('{n}');
      expect(MODULE_PICKER_TEXTS[lang].groupCount).toContain('{total}');
    }
  });
  it('langue inconnue : français', () => {
    expect(modulePickerTextsFor('ar')).toBe(MODULE_PICKER_TEXTS.fr);
    expect(modulePickerTextsFor('es')).toBe(MODULE_PICKER_TEXTS.es);
  });
});
