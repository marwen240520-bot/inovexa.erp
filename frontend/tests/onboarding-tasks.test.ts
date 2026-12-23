// Guide « Bien démarrer avec Inovexa ERP » 100 % dynamique (lib/onboardingTasks.ts) : clés des tâches, page où chacune se fait,
// textes dans les trois langues et phrase sous le titre. Le serveur choisit les tâches ; ces règles décident comment les afficher.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MODULE_TASK_KEYS, STEP_KEYS, checklistSubtitle, isCoreTaskKey, isSectorTaskKey, isTaskKey, sectorModuleOf, taskTarget, taskTexts,
  type TaskLike,
} from '../lib/onboardingTasks';
import { ONBOARDING_TEXTS } from '../lib/onboardingTexts';

const LANGS = ['fr', 'en', 'es'] as const;
const CORE_KEYS = [...STEP_KEYS, ...MODULE_TASK_KEYS];

describe('clés des tâches', () => {
  it('7 étapes d\'origine + 12 tâches de modules, toutes différentes', () => {
    expect(STEP_KEYS).toHaveLength(7);
    expect(MODULE_TASK_KEYS).toHaveLength(12);
    expect(new Set(CORE_KEYS).size).toBe(19);
  });

  it('une clé de module ERP ou d\'étape est reconnue, pas une clé de module du métier', () => {
    for (const key of CORE_KEYS) {
      expect(isCoreTaskKey(key), key).toBe(true);
      expect(isTaskKey(key), key).toBe(true);
      expect(isSectorTaskKey(key), key).toBe(false);
    }
  });

  it('une tâche de module du métier : « sector: » puis la clé du module', () => {
    for (const key of ['sector:bookings', 'sector:work_orders', 'sector:a', 'sector:x9_y']) {
      expect(isSectorTaskKey(key), key).toBe(true);
      expect(isTaskKey(key), key).toBe(true);
      expect(isCoreTaskKey(key), key).toBe(false);
    }
    expect(sectorModuleOf('sector:bookings')).toBe('bookings');
    expect(sectorModuleOf('sector:work_orders')).toBe('work_orders');
    expect(sectorModuleOf('client')).toBeNull();
  });

  it('une clé inventée est refusée', () => {
    const bad: unknown[] = [
      'pirate', '', 'sector:', 'sector:Bookings', 'sector:1abc', 'sector:a-b', 'sector:a b', 'sector:a.b', ' sector:bookings', 'sector:bookings ',
      'sector:' + 'a'.repeat(41), 'Sector:bookings', 'constructor', '__proto__', 'toString', 'hasOwnProperty', null, undefined, 3, {}, [], ['client'],
    ];
    for (const key of bad) {
      expect(isTaskKey(key), String(key)).toBe(false);
      expect(isCoreTaskKey(key), String(key)).toBe(false);
    }
    expect(isSectorTaskKey('sector:' + 'a'.repeat(40))).toBe(true);
    expect(sectorModuleOf('pirate')).toBeNull();
    expect(sectorModuleOf('sector:Bookings')).toBeNull();
  });

  it('mêmes listes de clés que le serveur', () => {
    const file = resolve(__dirname, '../../backend/src/modules/onboarding/onboarding.ts');
    // Le dossier du serveur n'est pas toujours présent (frontend déployé seul) : alors seule cette comparaison est sautée.
    if (!existsSync(file)) return;
    const source = readFileSync(file, 'utf8');
    const list = (name: string) => {
      const match = new RegExp(`export const ${name} = \\[([^\\]]+)\\] as const;`).exec(source);
      expect(match, name).not.toBeNull();
      return [...match![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    };
    expect([...STEP_KEYS]).toEqual(list('STEP_KEYS'));
    expect([...MODULE_TASK_KEYS]).toEqual(list('MODULE_TASK_KEYS'));
    const regex = /const SECTOR_TASK_KEY = (\/.+\/);/.exec(source);
    expect(regex, 'SECTOR_TASK_KEY').not.toBeNull();
    // Même forme de clé qu'au serveur : une clé acceptée d'un côté l'est de l'autre.
    const server = new RegExp(regex![1].slice(1, -1));
    for (const key of ['sector:bookings', 'sector:work_orders', 'sector:', 'sector:Bookings', 'sector:1x', 'sector:' + 'a'.repeat(41), 'sector:a-b', 'client']) {
      expect(isSectorTaskKey(key), key).toBe(server.test(key));
    }
  });
});

describe('page où se fait la tâche', () => {
  it('chaque tâche de module ou d\'étape mène à une page du tableau de bord, avec un guide', () => {
    for (const key of CORE_KEYS) {
      const target = taskTarget(key, false);
      expect(target, key).not.toBeNull();
      expect(target!.href.startsWith('/dashboard/'), key).toBe(true);
      expect(target!.guide, key).not.toBeNull();
    }
  });

  it('la première vente se fait à la caisse si le module Caisse est ouvert, sinon dans les ventes', () => {
    expect(taskTarget('sale', true)).toEqual({ href: '/dashboard/pos', guide: 'pos' });
    expect(taskTarget('sale', false)).toEqual({ href: '/dashboard/sales', guide: 'sales' });
    // Les autres tâches ne dépendent pas de la caisse.
    for (const key of CORE_KEYS.filter((k) => k !== 'sale')) expect(taskTarget(key, true), key).toEqual(taskTarget(key, false));
  });

  it('chaque module ERP mène à sa page', () => {
    const pages: Record<string, string> = {
      category: '/dashboard/categories', supplier: '/dashboard/suppliers', purchase: '/dashboard/purchases', order: '/dashboard/orders',
      stock: '/dashboard/stock', finance: '/dashboard/finance/expenses', hr: '/dashboard/hr', appointment: '/dashboard/appointments',
      project: '/dashboard/projects', shipment: '/dashboard/logistics/shipments', objective: '/dashboard/objectives', report: '/dashboard/reports/generate',
    };
    expect(Object.keys(pages).sort()).toEqual([...MODULE_TASK_KEYS].sort());
    for (const [key, href] of Object.entries(pages)) expect(taskTarget(key, false)!.href, key).toBe(href);
  });

  it('un module du métier mène à sa page, sans guide pas à pas', () => {
    expect(taskTarget('sector:bookings', false)).toEqual({ href: '/dashboard/sector/bookings', guide: null });
    expect(taskTarget('sector:work_orders', true)).toEqual({ href: '/dashboard/sector/work_orders', guide: null });
  });

  it('une clé inconnue de cet écran : aucune page (la tâche n\'est pas affichée)', () => {
    for (const key of ['pirate', '', 'sector:', 'sector:Bookings', 'constructor', '__proto__']) expect(taskTarget(key, false), key).toBeNull();
  });

  it('le guide de chaque tâche existe, dans les trois langues', () => {
    // Le guide est une clé de la page « Guides et aide » (#guide) : son texte doit exister partout.
    for (const lang of LANGS) {
      const guides = (ONBOARDING_TEXTS[lang].guides as unknown as { items: Record<string, { title: string; steps: string[] }> }).items;
      for (const key of CORE_KEYS) {
        const guide = taskTarget(key, true)!.guide!;
        expect(guides[guide], `${lang}:${key}→${guide}`).toBeDefined();
        expect(guides[guide].title.trim(), `${lang}:${guide}`).not.toBe('');
        expect(guides[guide].steps.length, `${lang}:${guide}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('textes des tâches, dans les trois langues', () => {
  it('chaque tâche de module ou d\'étape a un titre, un texte et un bouton, sans texte vide', () => {
    for (const lang of LANGS) {
      const checklist = ONBOARDING_TEXTS[lang].checklist;
      for (const key of CORE_KEYS) {
        const texts = taskTexts({ key }, checklist, lang);
        expect(texts, `${lang}:${key}`).not.toBeNull();
        for (const part of [texts!.title, texts!.text, texts!.action]) {
          expect(part.trim(), `${lang}:${key}`).not.toBe('');
          expect(part, `${lang}:${key}`).not.toMatch(/[{}]/);
        }
      }
    }
  });

  it('les trois langues ont exactement les mêmes tâches, le même modèle de module du métier et les mêmes sous-titres', () => {
    const keys = (lang: string) => Object.keys(ONBOARDING_TEXTS[lang].checklist.steps).sort();
    for (const lang of LANGS) expect(keys(lang), lang).toEqual([...CORE_KEYS].sort());
    for (const lang of LANGS) {
      expect(Object.keys(ONBOARDING_TEXTS[lang].checklist.sector).sort(), lang).toEqual(['action', 'text', 'title']);
      expect(Object.keys(ONBOARDING_TEXTS[lang].checklist.sources).sort(), lang).toEqual(['mixed', 'modules', 'sector']);
    }
  });

  it('une tâche d\'un module du métier : le nom du module et de ses enregistrements entrent dans le modèle', () => {
    const task: TaskLike = {
      key: 'sector:bookings',
      label: { fr: 'Réservations', en: 'Bookings', es: 'Reservas' },
      one: { fr: 'réservation', en: 'booking', es: 'reserva' },
    };
    const fr = taskTexts(task, ONBOARDING_TEXTS.fr.checklist, 'fr')!;
    expect(fr.title).toContain('Réservations');
    expect(fr.text).toContain('réservation');
    const en = taskTexts(task, ONBOARDING_TEXTS.en.checklist, 'en')!;
    expect(en.title).toContain('Bookings');
    expect(en.text).toContain('booking');
    const es = taskTexts(task, ONBOARDING_TEXTS.es.checklist, 'es')!;
    expect(es.title).toContain('Reservas');
    expect(es.text).toContain('reserva');
    for (const texts of [fr, en, es]) for (const part of [texts.title, texts.text, texts.action]) {
      expect(part.trim()).not.toBe('');
      expect(part).not.toMatch(/[{}]/);
    }
  });

  it('une langue manquante retombe sur le français, un nom manquant sur la clé du module', () => {
    const noEs: TaskLike = { key: 'sector:rooms', label: { fr: 'Chambres', en: 'Rooms', es: '' }, one: { fr: 'chambre', en: 'room', es: '' } };
    const es = taskTexts(noEs, ONBOARDING_TEXTS.es.checklist, 'es')!;
    expect(es.title).toContain('Chambres');
    expect(es.text).toContain('chambre');
    const bare = taskTexts({ key: 'sector:rooms' }, ONBOARDING_TEXTS.en.checklist, 'en')!;
    expect(bare.title).toContain('rooms');
    expect(bare.text).toContain('rooms');
    // Une langue que l'écran ne connaît pas : le français.
    const de = taskTexts({ key: 'sector:rooms', label: { fr: 'Chambres', en: 'Rooms', es: 'Habitaciones' } }, ONBOARDING_TEXTS.fr.checklist, 'de')!;
    expect(de.title).toContain('Chambres');
  });

  it('un nom qui contient « $& » ou des accolades reste écrit tel quel', () => {
    const task: TaskLike = { key: 'sector:odd', label: { fr: 'A$&B {one}', en: 'A$&B {one}', es: 'A$&B {one}' }, one: { fr: 'x', en: 'x', es: 'x' } };
    const texts = taskTexts(task, ONBOARDING_TEXTS.fr.checklist, 'fr')!;
    expect(texts.title).toContain('A$&B {one}');
  });

  it('une clé inconnue ou piégée : aucun texte (la tâche n\'est pas affichée)', () => {
    for (const key of ['pirate', '', 'sector:', 'sector:Bookings', 'constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(taskTexts({ key }, ONBOARDING_TEXTS.fr.checklist, 'fr'), key).toBeNull();
    }
  });

  it('les tâches du métier ne reprennent pas les textes d\'une étape ERP', () => {
    // « sector:client » n'est pas « client » : un module du métier qui s'appellerait ainsi garde son propre modèle.
    const texts = taskTexts({ key: 'sector:client', label: { fr: 'Dossiers', en: 'Files', es: 'Expedientes' }, one: { fr: 'dossier', en: 'file', es: 'expediente' } }, ONBOARDING_TEXTS.fr.checklist, 'fr')!;
    expect(texts.title).toContain('Dossiers');
    expect(texts.title).not.toBe(ONBOARDING_TEXTS.fr.checklist.steps.client.title);
  });
});

describe('phrase sous le titre du guide', () => {
  it('elle dit d\'où viennent les tâches, dans chaque langue', () => {
    for (const lang of LANGS) {
      const checklist = ONBOARDING_TEXTS[lang].checklist;
      const phrases = (['modules', 'mixed', 'sector'] as const).map((source) => checklistSubtitle(checklist, source));
      expect(new Set(phrases).size, lang).toBe(3);
      for (const phrase of phrases) {
        expect(phrase.trim(), lang).not.toBe('');
        expect(phrase, lang).not.toBe(checklist.subtitle);
      }
    }
  });

  it('sans indication du serveur (ancien serveur) ou avec une valeur inconnue : la phrase d\'origine', () => {
    for (const lang of LANGS) {
      const checklist = ONBOARDING_TEXTS[lang].checklist;
      expect(checklistSubtitle(checklist, undefined)).toBe(checklist.subtitle);
      expect(checklistSubtitle(checklist, 'inconnu')).toBe(checklist.subtitle);
      expect(checklistSubtitle(checklist, 'constructor')).toBe(checklist.subtitle);
      expect(checklistSubtitle(checklist, '')).toBe(checklist.subtitle);
    }
  });
});
