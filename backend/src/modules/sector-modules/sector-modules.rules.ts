/**
 * Règles métier des modules de secteur (niveau 3) — fonctions PURES, sans base de données ni NestJS : elles prennent l'état FINAL de
 * l'enregistrement (après fusion de la saisie) et l'état précédent (null à la création), et renvoient soit des valeurs que le SERVEUR
 * calcule (écart, remise, consommation, solde…), soit un refus (400) avec un message lisible.
 *
 * Deux principes :
 *  - un champ DÉRIVÉ est recalculé à chaque enregistrement (on ne peut pas saisir un écart de caisse incohérent avec le compté et l'attendu) ;
 *  - un REFUS ne s'applique que si la saisie touche aux champs concernés (`touched`) : un enregistrement ancien, devenu incohérent avant
 *    l'existence de la règle, reste modifiable pour tout le reste (« préserver les données existantes »).
 *
 * Ajouter une règle ici suffit à faire passer le module au niveau 3 (sector-modules.maturity.ts lit ce tableau) ; le test
 * test/unit/sector-modules-rules.spec.ts exige un cas par règle, et test/e2e/sector-rules.e2e.js l'exerce par l'API.
 */

export interface RuleState {
  status: string;
  amount: number;
  quantity: number;
  recordDate: string | null;
  dueDate: string | null;
  data: Record<string, unknown>;
}

/** Valeurs à appliquer à l'enregistrement, ou refus. `data` est fusionné dans le `data` existant. */
export interface RuleOutcome {
  status?: string;
  amount?: number;
  quantity?: number;
  data?: Record<string, unknown>;
  error?: string;
}

export interface ModuleRule {
  /** Texte lu dans le catalogue (docs/CATALOGUE-SECTEURS.md) et sur la page des éditions. */
  text: string;
  apply(next: RuleState, prev: RuleState | null): RuleOutcome | null;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const filled = (v: unknown) => v !== null && v !== undefined && !(typeof v === 'string' && v.trim() === '');
/** Nombre lu dans `data` (null si absent ou illisible). */
const num = (v: unknown): number | null => (filled(v) && Number.isFinite(Number(v)) ? Number(v) : null);

type Column = 'status' | 'amount' | 'quantity';
/** Vrai à la création, ou si la saisie a changé une des colonnes ou un des champs `data` cités. */
export function touched(prev: RuleState | null, next: RuleState, columns: Column[], keys: string[] = []): boolean {
  if (prev === null) return true;
  if (columns.some((c) => prev[c] !== next[c])) return true;
  return keys.some((k) => String(prev.data?.[k] ?? '') !== String(next.data?.[k] ?? ''));
}

const fmt = (n: number) => String(round3(n)).replace('.', ',');

export const MODULE_RULES: Readonly<Record<string, ModuleRule>> = {
  // ── Commerce ───────────────────────────────────────────────────────────────
  'commerce.cash_audit': {
    text: 'écart = compté − attendu, calculé par le serveur ; un écart non nul ne se justifie qu’avec une explication',
    apply(n, p) {
      const expected = num(n.data.expected), counted = num(n.data.counted);
      const out: RuleOutcome = {};
      let amount = n.amount;
      if (expected !== null && counted !== null) { amount = round2(counted - expected); out.amount = amount; }
      if (n.status === 'justified' && amount !== 0 && !filled(n.data.explanation) && touched(p, n, ['status', 'amount'], ['explanation', 'expected', 'counted'])) {
        return { error: `Un écart de caisse de ${fmt(amount)} ne se justifie qu’avec une explication.` };
      }
      return out;
    },
  },
  'commerce.promotions': {
    text: 'remise en pourcentage limitée à 100 % ; une promotion active a une valeur positive',
    apply(n, p) {
      if (!touched(p, n, ['status'], ['kind', 'value'])) return null;
      const kind = String(n.data.kind ?? ''), value = num(n.data.value);
      if (kind === 'percent' && value !== null && value > 100) return { error: `Une remise de ${fmt(value)} % dépasse 100 %.` };
      if (n.status === 'active' && (kind === 'percent' || kind === 'amount') && !(value !== null && value > 0)) return { error: 'Une promotion active a une valeur de remise positive.' };
      return null;
    },
  },

  // ── Négoce de gros ─────────────────────────────────────────────────────────
  'wholesale.rebates': {
    text: 'remise = chiffre d’affaires × taux, calculée par le serveur ; une remise approuvée ou payée est positive',
    apply(n, p) {
      const turnover = num(n.data.turnover), rate = num(n.data.rate);
      const out: RuleOutcome = {};
      let amount = n.amount;
      if (turnover !== null && rate !== null) { amount = round2((turnover * rate) / 100); out.amount = amount; }
      if ((n.status === 'approved' || n.status === 'paid') && !(amount > 0) && touched(p, n, ['status', 'amount'], ['turnover', 'rate'])) {
        return { error: 'Une remise approuvée ou payée doit être positive (chiffre d’affaires × taux).' };
      }
      return out;
    },
  },
  'wholesale.credit_limits': {
    text: 'encours supérieur à la limite accordée : le dossier passe automatiquement « À réviser »',
    apply(n, p) {
      const outstanding = num(n.data.outstanding);
      if (touched(p, n, ['status', 'amount'], ['outstanding']) && n.status === 'approved' && n.amount > 0 && outstanding !== null && outstanding > n.amount) return { status: 'under_review' };
      return null;
    },
  },

  // ── Énergie ────────────────────────────────────────────────────────────────
  'energy.meter_readings': {
    text: 'consommation (kWh) = index actuel − index précédent, calculée par le serveur ; un index qui recule est refusé',
    apply(n, p) {
      const previous = num(n.data.previous), current = num(n.data.current);
      if (previous === null || current === null) return null;
      if (current < previous) {
        return touched(p, n, [], ['previous', 'current'])
          ? { error: `Index en recul (${fmt(current)} < ${fmt(previous)}) : vérifiez le relevé ; si le compteur a été remplacé, laissez les index vides et saisissez la consommation.` }
          : null;
      }
      return { quantity: round3(current - previous) };
    },
  },

  // ── Santé ──────────────────────────────────────────────────────────────────
  'healthcare.cold_chain': {
    text: 'relevé hors de la plage min–max classé automatiquement en alerte ; il ne redevient « conforme » qu’avec une action corrective',
    apply(n, p) {
      if (!touched(p, n, ['status', 'quantity'], ['min', 'max', 'action'])) return null;
      const min = num(n.data.min), max = num(n.data.max);
      if (min === null || max === null) return null;
      if (min > max) return { error: `Plage invalide : le minimum (${fmt(min)} °C) dépasse le maximum (${fmt(max)} °C).` };
      const outOfRange = n.quantity < min || n.quantity > max;
      if (!outOfRange || n.status !== 'ok' || filled(n.data.action)) return null;
      if (p === null) return { status: 'alert' };
      return { error: `Relevé hors plage (${fmt(n.quantity)} °C pour ${fmt(min)} à ${fmt(max)} °C) : indiquez l’action corrective avant de le classer conforme.` };
    },
  },

  // ── Beauté ─────────────────────────────────────────────────────────────────
  'beauty.gift_cards': {
    text: 'solde ≤ valeur de la carte (égal à la valeur à la création) ; carte soldée = « Utilisée » ; une carte ne s’utilise pas avec un solde restant',
    apply(n, p) {
      const value = n.amount;
      const out: RuleOutcome = {};
      let balance = num(n.data.balance);
      if (balance === null) {
        if (p === null && value > 0) { balance = value; out.data = { balance: value }; } else return null;
      }
      if (touched(p, n, ['status', 'amount'], ['balance'])) {
        if (balance > value) return { error: `Le solde (${fmt(balance)}) dépasse la valeur de la carte (${fmt(value)}).` };
        if (n.status === 'redeemed' && balance > 0) return { error: `Une carte « utilisée » a un solde nul (solde actuel : ${fmt(balance)}).` };
        if (balance === 0 && value > 0 && n.status === 'active') out.status = 'redeemed';
      }
      return out;
    },
  },
  'beauty.memberships': {
    text: 'séances restantes ≤ séances achetées (un nouveau forfait démarre plein) ; forfait épuisé = « Utilisé »',
    apply(n, p) {
      const total = num(n.data.total_sessions);
      if (total === null || total <= 0) return null;
      const out: RuleOutcome = {};
      let remaining = n.quantity;
      if (p === null && remaining === 0 && n.status === 'active') { remaining = total; out.quantity = total; }
      if (touched(p, n, ['status', 'quantity'], ['total_sessions'])) {
        if (remaining > total) return { error: `Il reste ${fmt(remaining)} séances pour ${fmt(total)} achetées.` };
        if (remaining === 0 && n.status === 'active') out.status = 'used';
      }
      return out;
    },
  },
  'beauty.commissions': {
    text: 'commission = chiffre généré × taux, calculée par le serveur ; pas de paiement à 0',
    apply(n, p) {
      const revenue = num(n.data.revenue), rate = num(n.data.rate);
      const out: RuleOutcome = {};
      let amount = n.amount;
      if (revenue !== null && rate !== null) { amount = round2((revenue * rate) / 100); out.amount = amount; }
      if (n.status === 'paid' && !(amount > 0) && touched(p, n, ['status', 'amount'], ['revenue', 'rate'])) {
        return { error: 'Une commission payée est positive (chiffre généré × taux).' };
      }
      return out;
    },
  },

  // ── Textile ────────────────────────────────────────────────────────────────
  'textile.subcontracting': {
    text: 'pièces rendues ≤ pièces envoyées ; un retour se saisit avec le nombre de pièces rendues',
    apply(n, p) {
      if (!touched(p, n, ['status', 'quantity'], ['returned'])) return null;
      const returned = num(n.data.returned);
      if (returned !== null && returned > n.quantity) return { error: `${fmt(returned)} pièces rendues pour ${fmt(n.quantity)} envoyées.` };
      if (n.status === 'returned' && !(returned !== null && returned > 0)) return { error: 'Un retour de façonnage se saisit avec le nombre de pièces rendues.' };
      return null;
    },
  },
  'textile.quality': {
    text: 'pièces défectueuses ≤ pièces contrôlées ; un contrôle avec des défauts n’est jamais classé conforme',
    apply(n, p) {
      if (!touched(p, n, ['status', 'quantity'], ['defects'])) return null;
      const defects = num(n.data.defects);
      if (defects !== null && defects > n.quantity) return { error: `${fmt(defects)} pièces défectueuses pour ${fmt(n.quantity)} contrôlées.` };
      if (n.status === 'passed' && defects !== null && defects > 0) return { error: 'Des défauts sont déclarés : classez le contrôle en seconds choix ou à retoucher, pas conforme.' };
      return null;
    },
  },

  // ── Formation ──────────────────────────────────────────────────────────────
  'education.sessions': {
    text: 'inscrits ≤ places : une session complète n’accepte plus d’inscription',
    apply(n, p) {
      if (!touched(p, n, ['quantity'], ['enrolled'])) return null;
      const enrolled = num(n.data.enrolled);
      if (enrolled !== null && n.quantity > 0 && enrolled > n.quantity) return { error: `Session complète : ${fmt(enrolled)} inscrits pour ${fmt(n.quantity)} places.` };
      return null;
    },
  },
  'education.trainers': {
    text: 'rémunération = heures × taux horaire, calculée par le serveur ; pas de paiement à 0',
    apply(n, p) {
      const rate = num(n.data.hourly_rate);
      const out: RuleOutcome = {};
      let amount = n.amount;
      if (rate !== null && rate > 0 && n.quantity > 0) { amount = round2(n.quantity * rate); out.amount = amount; }
      if (n.status === 'paid' && !(amount > 0) && touched(p, n, ['status', 'amount', 'quantity'], ['hourly_rate'])) {
        return { error: 'Une vacation payée a une rémunération positive (heures × taux horaire).' };
      }
      return out;
    },
  },

  // ── Associations ───────────────────────────────────────────────────────────
  'nonprofit.activities': {
    text: 'femmes et jeunes ≤ bénéficiaires de l’activité (chaque catégorie est comprise dans le total)',
    apply(n, p) {
      if (!touched(p, n, ['quantity'], ['women', 'youth'])) return null;
      for (const [key, label] of [['women', 'femmes'], ['youth', 'jeunes']] as const) {
        const v = num(n.data[key]);
        if (v !== null && v > n.quantity) return { error: `${fmt(v)} ${label} pour ${fmt(n.quantity)} bénéficiaires : le total doit couvrir chaque catégorie.` };
      }
      return null;
    },
  },
};
