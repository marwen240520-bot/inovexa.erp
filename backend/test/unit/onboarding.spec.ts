import {
  MAX_TIPS, applyPatch, availableSteps, buildChecklist, cleanPatch, newlyReached, pendingSteps, pickLang, readState, welcomeMessages,
} from '../../src/modules/onboarding/onboarding';

const NOW = '2026-12-01T14:00:00.000Z';
/** Modules d'une société : seules les clés listées sont ouvertes. */
const only = (...keys: string[]) => Object.fromEntries(['dashboard', 'profile', 'settings', 'clients', 'products', 'invoices', 'sales', 'pos', 'ai', 'stock'].map((k) => [k, keys.includes(k) || ['dashboard', 'profile', 'settings'].includes(k)]));

describe('readState — la colonne jsonb peut contenir n’importe quoi', () => {
  it('rien, ou autre chose qu’un objet : état vide (première ouverture)', () => {
    for (const raw of [null, undefined, 'x', 42, [], true]) expect(readState(raw)).toEqual({});
  });

  it('ne garde que des valeurs bien formées', () => {
    const state = readState({
      welcomeSeenAt: '2026-11-30T10:00:00+00:00', checklistHiddenAt: 'pas une date', messagesAt: 12,
      tips: ['clients', 'Clients', 'clients', '../x', 'pos-sessions', 3], tipsOff: 'oui', checked: ['ai', 'pirate', 'ai'], reached: ['client', 'x'],
      legacy: true, autre: 'ignoré',
    });
    expect(state).toEqual({ welcomeSeenAt: '2026-11-30T10:00:00+00:00', tips: ['clients', 'pos-sessions'], checked: ['ai'], reached: ['client'], legacy: true });
  });

  it('dates écrites par PostgreSQL (now() en jsonb, microsecondes) : reconnues — un ancien compte ne revoit pas la visite', () => {
    const pg = '2026-12-01T14:43:42.051684+00:00';
    expect(readState({ welcomeSeenAt: pg, messagesAt: pg, checklistHiddenAt: pg, tipsOff: true, legacy: true }))
      .toEqual({ welcomeSeenAt: pg, messagesAt: pg, checklistHiddenAt: pg, tipsOff: true, legacy: true });
  });
});

describe('availableSteps — les étapes suivent les modules ouverts', () => {
  it('compte jamais configuré (aucun module enregistré) : tout est ouvert', () => {
    expect(availableSteps({})).toEqual(['avatar', 'company', 'client', 'product', 'document', 'ai']);
    expect(availableSteps(null)).toEqual(['avatar', 'company', 'client', 'product', 'document', 'ai']);
  });

  it('la fiche société est toujours proposée', () => {
    expect(availableSteps(only())).toEqual(['avatar', 'company']);
  });

  it('sans « Factures & devis » : la première vente remplace la première pièce (caisse ou ventes)', () => {
    expect(availableSteps(only('clients', 'products', 'pos'))).toEqual(['avatar', 'company', 'client', 'product', 'sale']);
    expect(availableSteps(only('sales'))).toEqual(['avatar', 'company', 'sale']);
    expect(availableSteps(only('invoices', 'pos'))).toEqual(['avatar', 'company', 'document']);
  });
});

describe('buildChecklist — guide de démarrage du propriétaire', () => {
  const modules = only('clients', 'products', 'invoices', 'ai');

  it('compte neuf : rien n’est fait', () => {
    const c = buildChecklist({}, {}, modules);
    expect(c).toEqual({
      hidden: false, done: 0, total: 6, completed: false,
      steps: ['avatar', 'company', 'client', 'product', 'document', 'ai'].map((key) => ({ key, done: false, manual: false })),
    });
  });

  it('une étape constatée dans les données est faite ; une étape cochée à la main aussi, marquée « manual »', () => {
    const c = buildChecklist({ checked: ['ai'] }, { client: true, product: false }, modules);
    expect(c.steps.find((s) => s.key === 'client')).toEqual({ key: 'client', done: true, manual: false });
    expect(c.steps.find((s) => s.key === 'ai')).toEqual({ key: 'ai', done: true, manual: true });
    expect(c.done).toBe(2);
    expect(c.completed).toBe(false);
  });

  it('une étape constatée une fois reste faite (reached), même sans nouvelle lecture de la base', () => {
    const c = buildChecklist({ reached: ['avatar', 'company', 'client', 'product', 'document', 'ai'] }, {}, modules);
    expect(c.completed).toBe(true);
    expect(c.steps.every((s) => s.done && !s.manual)).toBe(true);
  });

  it('guide masqué : indiqué, les étapes restent calculées', () => {
    expect(buildChecklist({ checklistHiddenAt: NOW }, {}, modules).hidden).toBe(true);
  });

  it('pendingSteps : seules les étapes ni constatées ni cochées interrogent la base', () => {
    expect(pendingSteps({ reached: ['client'], checked: ['ai'] }, modules)).toEqual(['avatar', 'company', 'product', 'document']);
    expect(pendingSteps({ reached: ['avatar', 'company', 'client', 'product', 'document'], checked: ['ai'] }, modules)).toEqual([]);
  });

  it('newlyReached : seules les nouvelles constatations sont gardées', () => {
    expect(newlyReached({ reached: ['client'] }, { client: true, product: true, document: false })).toEqual(['product']);
    expect(newlyReached({}, {})).toEqual([]);
  });
});

describe('cleanPatch / applyPatch — seules des modifications connues et bien formées', () => {
  it('requête vide ou inconnue : rien à modifier (null)', () => {
    for (const body of [null, undefined, 'x', [], {}, { welcomeSeen: false }, { tipSeen: 'A B' }, { check: 'pirate' }, { onboarding: { legacy: true } }]) {
      expect(cleanPatch(body)).toBeNull();
    }
  });

  it('garde les champs valides et ignore le reste', () => {
    expect(cleanPatch({ welcomeSeen: true, checklistHidden: false, tipSeen: 'clients', tipsOff: true, tipsReset: true, check: 'ai', uncheck: 'client', aiUsed: true, legacy: true }))
      .toEqual({ welcomeSeen: true, checklistHidden: false, tipSeen: 'clients', tipsOff: true, tipsReset: true, check: 'ai', uncheck: 'client', aiUsed: true });
  });

  it('membre d’équipe : le guide de démarrage de la société ne le concerne pas', () => {
    expect(cleanPatch({ checklistHidden: true, check: 'ai', aiUsed: true }, { owner: false })).toBeNull();
    expect(cleanPatch({ welcomeSeen: true, checklistHidden: true }, { owner: false })).toEqual({ welcomeSeen: true });
  });

  it('visite vue : la date n’est posée qu’une fois', () => {
    const once = applyPatch({}, { welcomeSeen: true }, NOW);
    expect(once.welcomeSeenAt).toBe(NOW);
    expect(applyPatch(once, { welcomeSeen: true }, '2027-01-01T00:00:00.000Z').welcomeSeenAt).toBe(NOW);
  });

  it('guide de démarrage masqué puis réaffiché', () => {
    const hidden = applyPatch({}, { checklistHidden: true }, NOW);
    expect(hidden.checklistHiddenAt).toBe(NOW);
    expect(applyPatch(hidden, { checklistHidden: false }, NOW)).toEqual({});
  });

  it('astuces : lues sans doublon, réaffichées, désactivées puis réactivées', () => {
    let s = applyPatch({}, { tipSeen: 'clients' }, NOW);
    s = applyPatch(s, { tipSeen: 'clients' }, NOW);
    s = applyPatch(s, { tipSeen: 'products' }, NOW);
    expect(s.tips).toEqual(['clients', 'products']);
    expect(applyPatch(s, { tipsReset: true }, NOW).tips).toEqual([]);
    const off = applyPatch(s, { tipsOff: true }, NOW);
    expect(off.tipsOff).toBe(true);
    expect(applyPatch(off, { tipsOff: false }, NOW).tipsOff).toBeUndefined();
  });

  it(`astuces : ${MAX_TIPS} au plus (les plus anciennes partent)`, () => {
    let s = {};
    for (let i = 0; i < MAX_TIPS + 5; i++) s = applyPatch(s, { tipSeen: `page-${i}` }, NOW);
    const tips = (s as { tips: string[] }).tips;
    expect(tips).toHaveLength(MAX_TIPS);
    expect(tips[0]).toBe('page-5');
  });

  it('étapes cochées puis décochées à la main', () => {
    const s = applyPatch(applyPatch({}, { check: 'ai' }, NOW), { check: 'ai' }, NOW);
    expect(s.checked).toEqual(['ai']);
    expect(applyPatch(s, { uncheck: 'ai' }, NOW).checked).toEqual([]);
  });

  it('première conversation avec l’assistant IA : l’étape est faite (constatée), pas « passée »', () => {
    const s = applyPatch(applyPatch({ reached: ['client'] }, { aiUsed: true }, NOW), { aiUsed: true }, NOW);
    expect(s.reached).toEqual(['client', 'ai']);
    const c = buildChecklist(s, {}, only('ai'));
    expect(c.steps.find((x) => x.key === 'ai')).toEqual({ key: 'ai', done: true, manual: false });
  });

  it('l’état reçu n’est pas modifié, les autres clés sont conservées', () => {
    const state = Object.freeze({ messagesAt: NOW, legacy: true, reached: ['client'] as const });
    const next = applyPatch(state as any, { welcomeSeen: true }, NOW);
    expect(next).toEqual({ messagesAt: NOW, legacy: true, reached: ['client'], welcomeSeenAt: NOW });
  });
});

describe('welcomeMessages — messages de bienvenue de la cloche', () => {
  it('dans la langue de l’écran, puis celle du compte, sinon en français', () => {
    expect(pickLang('es', 'en')).toBe('es');
    expect(pickLang(undefined, 'en')).toBe('en');
    expect(pickLang('EN-us')).toBe('en');
    expect(pickLang('de', null)).toBe('fr');
  });

  it('tous les modules : accueil, import, assistant IA, guides — clés uniques, liens internes', () => {
    const list = welcomeMessages('fr', { name: 'Sami Trabelsi', modules: {} });
    expect(list.map((m) => m.key)).toEqual(['welcome:hello', 'welcome:import', 'welcome:ai', 'welcome:guides']);
    expect(list[0].title).toBe('Bienvenue sur Inovexa ERP, Sami Trabelsi !');
    for (const m of list) {
      expect(m.link.startsWith('/dashboard')).toBe(true);
      expect(m.title.length).toBeLessThanOrEqual(200);
      expect(m.body.length).toBeGreaterThan(20);
    }
  });

  it('seuls les messages des modules ouverts', () => {
    expect(welcomeMessages('en', { name: 'Sam', modules: only('invoices') }).map((m) => m.key)).toEqual(['welcome:hello', 'welcome:guides']);
    const products = welcomeMessages('en', { name: 'Sam', modules: only('products') });
    expect(products.find((m) => m.key === 'welcome:import')?.link).toBe('/dashboard/guides#products');
  });

  it('anglais et espagnol traduits ; sans nom, la formule reste correcte', () => {
    expect(welcomeMessages('en', { name: 'Sam', modules: {} })[0].title).toBe('Welcome to Inovexa ERP, Sam!');
    expect(welcomeMessages('es', { name: 'Ana', modules: {} })[0].title).toBe('Le damos la bienvenida a Inovexa ERP, Ana');
    expect(welcomeMessages('fr', { name: '   ', modules: {} })[0].title).toBe('Bienvenue sur Inovexa ERP !');
    expect(welcomeMessages('en', { name: null, modules: {} })[0].title).toBe('Welcome to Inovexa ERP!');
  });

  it('un nom est écrit tel quel (pas de motif de remplacement), sur une ligne, 60 caractères au plus', () => {
    expect(welcomeMessages('fr', { name: 'Tom $& Co $1', modules: {} })[0].title).toBe('Bienvenue sur Inovexa ERP, Tom $& Co $1 !');
    const long = welcomeMessages('fr', { name: `A\n${'b'.repeat(100)}`, modules: {} })[0].title;
    expect(long).not.toContain('\n');
    expect(long.length).toBeLessThanOrEqual('Bienvenue sur Inovexa ERP,  !'.length + 60);
  });
});
