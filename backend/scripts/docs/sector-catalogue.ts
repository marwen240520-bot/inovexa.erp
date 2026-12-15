/**
 * Génère docs/CATALOGUE-SECTEURS.md à partir des définitions réelles des modules (jamais écrit à la main : il ne peut pas
 * diverger du code).   npx ts-node -T scripts/docs/sector-catalogue.ts
 */
import { STOCK_POSTINGS } from '../../src/modules/sector-modules/sector-modules.stock';
import { BILLABLE } from '../../src/modules/sector-modules/sector-modules.billing';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { MODULE_FAMILY } from '../../src/modules/sector-modules/sector-modules.access';
import { LINK_INFO, linksOf, workflowOf } from '../../src/modules/sector-modules/sector-modules.links';
import { ALL_PACKS } from '../../src/modules/sector-modules/sector-modules.defs';
import { CORE_META } from '../../src/modules/sector-modules/sector-modules.service';
import type { FieldDef, ModuleDef, RecordKpi, SectorPack } from '../../src/modules/sector-modules/sector-modules.types';

const FAMILY_LABEL: Record<string, string> = { finance: 'Finance (`sector_finance`)', hr: 'Rémunérations (`sector_hr`)', personal: 'Données personnelles (`sector_personal`)' };
const LINK_LABEL: Record<string, string> = { client: 'Client', supplier: 'Fournisseur', product: 'Produit', employee: 'Employé' };
const TYPE_LABEL: Record<string, string> = { text: 'texte', longtext: 'texte long', number: 'nombre', money: 'montant', date: 'date', select: 'choix', bool: 'oui/non' };

const fieldLine = (f: FieldDef) => {
  const bits = [TYPE_LABEL[f.type] ?? f.type];
  if (f.required) bits.push('obligatoire');
  if (f.unique) bits.push('unique');
  if (f.max !== undefined) bits.push(`${f.min ?? 0}–${f.max}`);
  if (f.signed) bits.push('peut être négatif');
  if (f.options?.length) bits.push(f.options.map((o) => o.label.fr).join(' / '));
  return `- ${f.label.fr} (${bits.join(' ; ')})`;
};

const scopeText = (k: RecordKpi) => {
  const s = k.scope;
  const base = typeof s === 'object' ? `statuts ${s.status.join(', ')}` : ({ all: 'tous (hors annulés)', open: 'non terminés', done: 'terminés', overdue: 'en retard', month: 'du mois (hors annulés)' } as Record<string, string>)[s];
  return `${k.metric === 'count' ? 'nombre' : k.metric === 'amount' ? 'montant' : 'quantité'} · ${base}${k.counted ? ` · seuls : ${k.counted.join(', ')}` : ''}`;
};

function moduleSection(pack: SectorPack, m: ModuleDef, n: number): string {
  const out: string[] = [];
  out.push(`#### ${n}. ${m.label.fr} (\`${m.code}\`, réf. ${m.refPrefix}-AAAA-0001)`);
  out.push(`Un enregistrement = un(e) **${m.one.fr}**.`);
  const cols = [
    `Intitulé : ${m.titleLabel?.fr ?? 'Titre'}`, m.party && `Tiers : ${m.party.fr}`, m.quantity && `Quantité : ${m.quantity.fr}${m.signedQuantity ? ' (peut être négative)' : ''}`,
    m.amount && `Montant : ${m.amount.fr}${m.signedAmount ? ' (peut être négatif)' : ''}`, m.date && `Date : ${m.date.fr}`, m.due && `Échéance : ${m.due.fr}`,
  ].filter(Boolean);
  out.push(`- **Colonnes communes** : ${cols.join(' · ')}`);
  const own = [...m.fields.map(fieldLine)];
  out.push(`- **Champs propres** :${own.length ? '\n' + own.map((l) => '  ' + l).join('\n') : ' aucun (les notes libres suffisent)'}`);
  out.push(`- **Statuts** : ${m.statuses.map((s) => `${s.label.fr}${s.void ? ' ✖ (neutralisé)' : s.done ? ' ✔ (final)' : ''}`).join(' → ')}`);
  const flow = workflowOf(m.code);
  if (flow) {
    const lab = (v: string) => m.statuses.find((s) => s.value === v)?.label.fr ?? v;
    out.push(`- **Workflow** (transitions permises) : ${Object.entries(flow).filter(([, to]) => to.length).map(([from, to]) => `${lab(from)} → ${to.map(lab).join(' / ')}`).join(' ; ')}`);
  } else out.push('- **Workflow** : cycle libre (le statut peut être changé dans n’importe quel sens).');
  const links = linksOf(m.code);
  const rel = [...links.kinds.map((k) => `${LINK_LABEL[k]} (fiche ${LINK_INFO[k].table})`), ...(links.parent ? [`parent : ${pack.modules.find((x) => x.key === links.parent)?.label.fr}`] : [])];
  out.push(`- **Relations** : ${rel.length ? rel.join(' ; ') : 'aucune'}`);
  const fam = MODULE_FAMILY[m.code];
  out.push(`- **Droits** : ${fam ? `données sensibles — ${FAMILY_LABEL[fam]}` : 'opérationnel (`sector`)'} · actions voir / créer / modifier / archiver / restaurer`);
  const LEVEL3: Record<string, string> = {
    'manufacturing.bom': 'composants (produits du stock × quantités) et coût estimé recalculé',
    'restaurant.recipes': 'ingrédients (produits du stock × quantités), coût matière et coût par portion',
    'hospitality.bookings': 'une chambre ne se réserve pas deux fois (disponibilités), facturation en brouillon',
    'hospitality.rooms': 'disponibilité par période (chambre libre, occupée, en travaux)',
    'realestate.leases': 'génération de l’échéancier de loyers (rejouable sans doublon)',
    'wholesale.arrivals': 'conversion des colis en unités (colis × unités par colis) et entrée en stock au coût unitaire',
    'construction.budgets': 'budget approuvé par chantier et lot, comparé aux métrés et aux situations (synthèse budgétaire)',
    'construction.quantities': 'valeur exécutée = quantité × prix unitaire, dépassement de budget signalé',
    'textile.collections': 'nomenclature du modèle (tissus et fournitures × quantités) et coût de revient',
    'textile.production_orders': 'besoins matières = nomenclature du modèle × pièces, avec stock disponible et manque',
    'agrifood.harvests': 'numéro de lot d’apport, base de la traçabilité',
    'agrifood.batches': 'traçabilité d’un lot dans les deux sens (apports → lot fabriqué → expéditions)',
    'agrifood.export_files': 'lots expédiés, rattachés à la traçabilité',
    'construction.progress_claims': 'avancement cumulé cohérent d’une situation à l’autre, n° unique par chantier, facturation en brouillon',
    'manufacturing.work_orders': 'terminer = sortie des matières, entrée du produit fini au coût de revient, une seule fois (tout ou rien)',
  };
  const posting = STOCK_POSTINGS[m.code];
  const bill = BILLABLE[m.code];
  const extra = [posting ? `mouvement de stock unique (${posting.direction === 'in' ? 'entrée' : 'sortie'}, depuis : ${posting.statuses.join(', ')})` : '', bill ? `facturation en brouillon (depuis : ${bill.statuses.join(', ')})` : ''].filter(Boolean).join(' ; ');
  if (extra && !LEVEL3[m.code]) LEVEL3[m.code] = extra;
  const level = LEVEL3[m.code] ? `niveau 3 — module métier avancé : ${LEVEL3[m.code]}` : flow ? 'niveau 2 — suivi structuré avec workflow' : 'niveau 1 — suivi structuré (statuts libres)';
  out.push(`- **Maturité métier** : ${level}${links.kinds.length || links.parent ? ', relié au cœur de l’ERP' : ''}. ${LEVEL3[m.code] ? '' : 'Pas encore de lignes de détail, de calcul automatique ni d’écriture vers le stock, les ventes ou la comptabilité.'}`);
  const kpis = pack.kpis.filter((k) => k.module === m.key);
  if (kpis.length) out.push(`- **Indicateurs alimentés** : ${kpis.map((k) => `${k.label.fr} (${scopeText(k)})`).join(' ; ')}`);
  return out.join('\n');
}

const out: string[] = [];
const total = ALL_PACKS.reduce((t, p) => t + p.modules.length, 0);
out.push('# Catalogue des secteurs et de leurs modules');
out.push('');
out.push(`> Généré automatiquement depuis le code (\`backend/scripts/docs/sector-catalogue.ts\`) : ${ALL_PACKS.length} secteurs, ${total} modules.`);
out.push('> Ne pas modifier à la main : relancer le script après un changement de définition.');
out.push('');
out.push('Chaque module partage les mêmes règles : référence automatique, archivage (jamais de suppression), historique des changements, recherche, filtres statut et « en retard », notes libres, isolation par société. Les montants et quantités ne sont jamais négatifs (sauf mention), les échéances ne précèdent jamais la date, les statuts neutralisés (✖) ne comptent dans aucun total.');
out.push('');
out.push('## Niveaux de maturité (lecture honnête)');
out.push('');
out.push('- **Niveau 1** — suivi structuré : champs, statuts, échéances, archivage, historique, droits, indicateurs fiables, liens vers clients/fournisseurs/produits/employés. Ce n’est PAS un module ERP métier complet.');
out.push('- **Niveau 2** — niveau 1 + workflow : seules les transitions du cycle réel sont permises (ordres de fabrication, réservations, situations de travaux, loyers, subventions…).');
out.push('- **Niveau 3** — module métier avancé (lignes de détail, calculs, écritures de stock/facturation) : **réalisé pour les modules marqués « niveau 3 » ci-dessous** (Industrie, Hôtellerie, Immobilier, BTP, Restauration, plus les réceptions/retours/pertes qui mouvementent le stock et les modules facturables des autres secteurs) ; les autres modules restent aux niveaux 1 et 2. Prévu ensuite dans cet ordre : industrie (suite : besoins matières, qualité), hôtellerie (chambres, disponibilités), BTP (budgets, métrés, situations), immobilier (baux, échéanciers, quittances), restauration (recettes, coûts, stock).');
out.push('');
out.push('## Sommaire');
out.push('');
out.push('| Secteur | Édition | Modules |');
out.push('|---|---|---|');
for (const p of ALL_PACKS) out.push(`| \`${p.code}\` | ${p.edition.fr} | ${p.modules.map((m) => m.label.fr).join(', ')} |`);
out.push('');
for (const pack of ALL_PACKS) {
  out.push(`## ${pack.edition.fr}`);
  out.push('');
  out.push(`*${pack.tagline.fr}* — code secteur \`${pack.code}\`, ${pack.modules.length} modules.`);
  out.push('');
  out.push('**Étapes du métier (ordre conseillé)** : ' + pack.modules.map((m, i) => `${i + 1}. ${m.label.fr}`).join(' → '));
  out.push('');
  out.push(`**Tableau de bord** : courbe sur « ${pack.modules.find((m) => m.key === pack.chart)?.label.fr} » (6 mois) et répartition par statut.`);
  out.push('');
  out.push('Indicateurs du secteur : ' + pack.kpis.map((k) => `${k.label.fr} — ${scopeText(k)}`).join(' ; ') + '.');
  out.push('');
  out.push('Indicateurs du socle ERP : ' + pack.core.map((c) => CORE_META[c].label.fr).join(', ') + '.');
  out.push('');
  pack.modules.forEach((m, i) => { out.push(moduleSection(pack, m, i + 1)); out.push(''); });
}
const file = join(__dirname, '..', '..', '..', 'docs', 'CATALOGUE-SECTEURS.md');
writeFileSync(file, out.join('\n'), 'utf8');
console.log(`catalogue écrit : ${file} (${ALL_PACKS.length} secteurs, ${total} modules)`);
