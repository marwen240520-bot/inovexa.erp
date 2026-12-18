import { MODULE_RULES, RuleState, touched } from '../../src/modules/sector-modules/sector-modules.rules';
import { ADVANCED_RULES, maturityOf } from '../../src/modules/sector-modules/sector-modules.maturity';
import { findModuleByCode } from './sector-helpers';

/** Règles métier du niveau 3 : une règle = des cas de calcul, de refus, et la protection des enregistrements anciens. */
const st = (o: Partial<RuleState> = {}): RuleState => ({ status: '', amount: 0, quantity: 0, recordDate: null, dueDate: null, ...o, data: { ...(o.data ?? {}) } });
const run = (code: string, next: RuleState, prev: RuleState | null = null) => MODULE_RULES[code].apply(next, prev);
const err = (code: string, next: RuleState, prev: RuleState | null = null) => run(code, next, prev)?.error;

describe('touched : quand une règle de refus s’applique', () => {
  it('toujours à la création ; ensuite seulement si une colonne ou un champ cité a changé', () => {
    const a = st({ status: 'x', quantity: 5, data: { k: 1 } });
    expect(touched(null, a, [])).toBe(true);
    expect(touched(a, st({ ...a, data: { k: 1 } }), ['status', 'quantity'], ['k'])).toBe(false);
    expect(touched(a, st({ ...a, quantity: 6, data: { k: 1 } }), ['quantity'])).toBe(true);
    expect(touched(a, st({ ...a, data: { k: 2 } }), [], ['k'])).toBe(true);
    // un champ non cité ne déclenche rien
    expect(touched(a, st({ ...a, data: { k: 1, autre: 'z' } }), ['status'], ['k'])).toBe(false);
  });
});

const CASES: Record<string, () => void> = {
  'commerce.cash_audit': () => {
    expect(run('commerce.cash_audit', st({ status: 'to_review', data: { expected: 500, counted: 470.5 } }))?.amount).toBe(-29.5);
    expect(run('commerce.cash_audit', st({ status: 'to_review', amount: 99, data: { expected: 100, counted: 100 } }))?.amount).toBe(0); // un écart saisi à la main ne contredit pas le compté
    expect(err('commerce.cash_audit', st({ status: 'justified', data: { expected: 500, counted: 470.5 } }))).toMatch(/explication/);
    expect(err('commerce.cash_audit', st({ status: 'justified', data: { expected: 500, counted: 470.5, explanation: 'monnaie rendue en trop' } }))).toBeUndefined();
    expect(err('commerce.cash_audit', st({ status: 'justified', data: { expected: 100, counted: 100 } }))).toBeUndefined(); // écart nul : rien à justifier
    const legacy = st({ status: 'justified', amount: -10 });
    expect(err('commerce.cash_audit', legacy, legacy)).toBeUndefined();
  },
  'commerce.promotions': () => {
    expect(err('commerce.promotions', st({ status: 'planned', data: { kind: 'percent', value: 150 } }))).toMatch(/100 %/);
    expect(err('commerce.promotions', st({ status: 'active', data: { kind: 'percent', value: 0 } }))).toMatch(/positive/);
    expect(err('commerce.promotions', st({ status: 'active', data: { kind: 'amount' } }))).toMatch(/positive/);
    expect(err('commerce.promotions', st({ status: 'active', data: { kind: 'bogo' } }))).toBeUndefined();
    expect(err('commerce.promotions', st({ status: 'active', data: { kind: 'percent', value: 20 } }))).toBeUndefined();
    const legacy = st({ status: 'active', data: { kind: 'percent', value: 150 } });
    expect(err('commerce.promotions', legacy, legacy)).toBeUndefined();
  },
  'wholesale.rebates': () => {
    expect(run('wholesale.rebates', st({ status: 'to_compute', data: { turnover: 12500, rate: 2.5 } }))?.amount).toBe(312.5);
    expect(err('wholesale.rebates', st({ status: 'approved', data: { turnover: 0, rate: 3 } }))).toMatch(/positive/);
    expect(err('wholesale.rebates', st({ status: 'to_compute' }))).toBeUndefined();
    expect(err('wholesale.rebates', st({ status: 'approved', amount: 40 }))).toBeUndefined(); // montant saisi sans CA ni taux : accepté
    const legacy = st({ status: 'paid' });
    expect(err('wholesale.rebates', legacy, legacy)).toBeUndefined();
  },
  'wholesale.credit_limits': () => {
    expect(run('wholesale.credit_limits', st({ status: 'approved', amount: 10000, data: { outstanding: 12000 } }))?.status).toBe('under_review');
    expect(run('wholesale.credit_limits', st({ status: 'approved', amount: 10000, data: { outstanding: 9000 } }))).toBeNull();
    expect(run('wholesale.credit_limits', st({ status: 'blocked', amount: 10000, data: { outstanding: 12000 } }))).toBeNull();
    const legacy = st({ status: 'approved', amount: 10000, data: { outstanding: 12000 } });
    expect(run('wholesale.credit_limits', legacy, legacy)).toBeNull();
  },
  'energy.meter_readings': () => {
    expect(run('energy.meter_readings', st({ status: 'recorded', data: { previous: 1200, current: 1475.5 } }))?.quantity).toBe(275.5);
    expect(err('energy.meter_readings', st({ status: 'recorded', data: { previous: 1200, current: 1100 } }))).toMatch(/recul/);
    expect(run('energy.meter_readings', st({ status: 'recorded', quantity: 300 }))).toBeNull(); // sans index : consommation saisie (compteur remplacé)
    const legacy = st({ status: 'recorded', quantity: 5, data: { previous: 1200, current: 1100 } });
    expect(run('energy.meter_readings', legacy, legacy)).toBeNull();
  },
  'healthcare.cold_chain': () => {
    const range = { min: 2, max: 8 };
    expect(run('healthcare.cold_chain', st({ status: 'ok', quantity: 12, data: range }))?.status).toBe('alert');
    expect(run('healthcare.cold_chain', st({ status: 'ok', quantity: 5, data: range }))).toBeNull();
    expect(run('healthcare.cold_chain', st({ status: 'ok', quantity: -10, data: { min: -25, max: -15 } }))?.status).toBe('alert'); // chambre négative
    expect(run('healthcare.cold_chain', st({ status: 'ok', quantity: -20, data: { min: -25, max: -15 } }))).toBeNull();
    const alert = st({ status: 'alert', quantity: 12, data: range });
    expect(err('healthcare.cold_chain', st({ ...alert, status: 'ok' }), alert)).toMatch(/action corrective/);
    expect(err('healthcare.cold_chain', st({ ...alert, status: 'ok', data: { ...range, action: 'porte refermée, produits contrôlés' } }), alert)).toBeUndefined();
    expect(err('healthcare.cold_chain', st({ status: 'ok', quantity: 1, data: { min: 8, max: 2 } }))).toMatch(/Plage invalide/);
    const legacy = st({ status: 'ok', quantity: 12, data: range });
    expect(err('healthcare.cold_chain', legacy, legacy)).toBeUndefined();
    expect(run('healthcare.cold_chain', st({ status: 'ok', quantity: 12 }))).toBeNull(); // sans plage : rien à comparer
  },
  'beauty.gift_cards': () => {
    expect(run('beauty.gift_cards', st({ status: 'active', amount: 100 }))?.data).toEqual({ balance: 100 }); // une carte neuve a son solde plein
    expect(err('beauty.gift_cards', st({ status: 'active', amount: 100, data: { balance: 120 } }))).toMatch(/dépasse la valeur/);
    expect(run('beauty.gift_cards', st({ status: 'active', amount: 100, data: { balance: 0 } }))?.status).toBe('redeemed');
    expect(err('beauty.gift_cards', st({ status: 'redeemed', amount: 100, data: { balance: 30 } }))).toMatch(/solde nul/);
    expect(err('beauty.gift_cards', st({ status: 'redeemed', amount: 100, data: { balance: 0 } }))).toBeUndefined();
    const legacy = st({ status: 'redeemed', amount: 100 }); // ancienne carte sans solde : rien n'est exigé
    expect(run('beauty.gift_cards', legacy, legacy)).toBeNull();
  },
  'beauty.memberships': () => {
    expect(run('beauty.memberships', st({ status: 'active', data: { total_sessions: 10 } }))?.quantity).toBe(10); // un forfait neuf démarre plein
    expect(run('beauty.memberships', st({ status: 'active', quantity: 4, data: { total_sessions: 10 } }))).toEqual({}); // séances déjà consommées : conservées
    expect(err('beauty.memberships', st({ status: 'active', quantity: 12, data: { total_sessions: 10 } }))).toMatch(/pour 10 achetées/);
    const prev = st({ status: 'active', quantity: 1, data: { total_sessions: 10 } });
    expect(run('beauty.memberships', st({ status: 'active', quantity: 0, data: { total_sessions: 10 } }), prev)?.status).toBe('used');
    const legacy = st({ status: 'active', quantity: 0, data: { total_sessions: 10 } });
    expect(run('beauty.memberships', legacy, legacy)?.status).toBeUndefined();
    expect(run('beauty.memberships', st({ status: 'active' }))).toBeNull(); // sans total : rien à vérifier
  },
  'beauty.commissions': () => {
    expect(run('beauty.commissions', st({ status: 'to_pay', data: { revenue: 8000, rate: 15 } }))?.amount).toBe(1200);
    expect(err('beauty.commissions', st({ status: 'paid', data: { revenue: 0, rate: 15 } }))).toMatch(/positive/);
    expect(err('beauty.commissions', st({ status: 'paid', amount: 90 }))).toBeUndefined();
    const legacy = st({ status: 'paid' });
    expect(err('beauty.commissions', legacy, legacy)).toBeUndefined();
  },
  'textile.subcontracting': () => {
    expect(err('textile.subcontracting', st({ status: 'in_progress', quantity: 100, data: { returned: 120 } }))).toMatch(/120 pièces rendues pour 100 envoyées/);
    expect(err('textile.subcontracting', st({ status: 'returned', quantity: 100 }))).toMatch(/nombre de pièces rendues/);
    expect(err('textile.subcontracting', st({ status: 'returned', quantity: 100, data: { returned: 96 } }))).toBeUndefined(); // retour partiel : accepté
    const legacy = st({ status: 'returned', quantity: 100 });
    expect(err('textile.subcontracting', legacy, legacy)).toBeUndefined();
  },
  'textile.quality': () => {
    expect(err('textile.quality', st({ status: 'to_check', quantity: 10, data: { defects: 12 } }))).toMatch(/12 pièces défectueuses pour 10/);
    expect(err('textile.quality', st({ status: 'passed', quantity: 50, data: { defects: 2 } }))).toMatch(/seconds choix/);
    expect(err('textile.quality', st({ status: 'seconds', quantity: 50, data: { defects: 2 } }))).toBeUndefined();
    expect(err('textile.quality', st({ status: 'passed', quantity: 50, data: { defects: 0 } }))).toBeUndefined();
    const legacy = st({ status: 'passed', quantity: 50, data: { defects: 2 } });
    expect(err('textile.quality', legacy, legacy)).toBeUndefined();
  },
  'education.sessions': () => {
    expect(err('education.sessions', st({ status: 'open', quantity: 20, data: { enrolled: 21 } }))).toMatch(/Session complète : 21 inscrits pour 20 places/);
    expect(err('education.sessions', st({ status: 'open', quantity: 20, data: { enrolled: 20 } }))).toBeUndefined();
    expect(err('education.sessions', st({ status: 'open', quantity: 0, data: { enrolled: 5 } }))).toBeUndefined(); // places non renseignées
    const legacy = st({ status: 'open', quantity: 20, data: { enrolled: 25 } });
    expect(err('education.sessions', legacy, legacy)).toBeUndefined();
  },
  'education.trainers': () => {
    expect(run('education.trainers', st({ status: 'to_pay', quantity: 12.5, data: { hourly_rate: 80 } }))?.amount).toBe(1000);
    expect(err('education.trainers', st({ status: 'paid', quantity: 0, data: { hourly_rate: 80 } }))).toMatch(/positive/);
    expect(err('education.trainers', st({ status: 'paid', amount: 500 }))).toBeUndefined();
    const legacy = st({ status: 'paid' });
    expect(err('education.trainers', legacy, legacy)).toBeUndefined();
  },
  'nonprofit.activities': () => {
    expect(err('nonprofit.activities', st({ status: 'done', quantity: 40, data: { women: 45 } }))).toMatch(/45 femmes pour 40 bénéficiaires/);
    expect(err('nonprofit.activities', st({ status: 'done', quantity: 40, data: { youth: 41 } }))).toMatch(/41 jeunes/);
    expect(err('nonprofit.activities', st({ status: 'done', quantity: 40, data: { women: 25, youth: 30 } }))).toBeUndefined(); // catégories qui se recoupent : chacune ≤ total
    const legacy = st({ status: 'done', quantity: 10, data: { women: 20 } });
    expect(err('nonprofit.activities', legacy, legacy)).toBeUndefined();
  },
};

describe('règles métier du niveau 3 (sector-modules.rules.ts)', () => {
  it('chaque règle vise un module qui existe, avec un texte pour le catalogue', () => {
    for (const [code, rule] of Object.entries(MODULE_RULES)) {
      expect({ code, exists: !!findModuleByCode(code) }).toEqual({ code, exists: true });
      expect(rule.text.length).toBeGreaterThan(20);
    }
  });

  it('les règles passent le module au niveau 3 et leur texte alimente le catalogue', () => {
    for (const [code, rule] of Object.entries(MODULE_RULES)) {
      expect(maturityOf(code)).toBe(3);
      expect(ADVANCED_RULES[code]).toBe(rule.text);
    }
  });

  it('UNE règle ne s’ajoute pas sans ses cas de test (calcul, refus, enregistrement ancien)', () => {
    expect(Object.keys(CASES).sort()).toEqual(Object.keys(MODULE_RULES).sort());
  });

  for (const code of Object.keys(CASES)) {
    it(`${code} : ${MODULE_RULES[code]?.text ?? ''}`.slice(0, 160), () => CASES[code]());
  }

  it('les règles sont pures : mêmes entrées, mêmes sorties, entrée non modifiée', () => {
    const input = st({ status: 'to_review', data: { expected: 500, counted: 470.5 } });
    const frozen = JSON.stringify(input);
    expect(run('commerce.cash_audit', input)).toEqual(run('commerce.cash_audit', input));
    expect(JSON.stringify(input)).toBe(frozen);
  });
});
