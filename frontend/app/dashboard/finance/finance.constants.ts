// Constantes de l'écran Finance. Extrait de FinanceApp.tsx.
export const animations = `
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes fadeInDown { from { opacity: 0; transform: translateY(-24px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes fadeInUp { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes slideIn { from { opacity: 0; transform: translateX(-20px); } to { opacity: 1; transform: translateX(0); } }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }
  @keyframes scaleIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
`;

export const STORAGE_KEYS = {
  EXPENSES: "finance_expenses",
  BUDGETS: "finance_budgets",
  BANK_ACCOUNTS: "finance_bank_accounts",
  CASHFLOW_FORECAST: "finance_cashflow_forecast"
};

// Icônes écrites en échappements Unicode : le fichier ne contient aucun caractère que l'éditeur ou l'encodage puisse abîmer
// (les emojis s'affichaient « ?? » après un enregistrement dans un autre encodage).
export const EXPENSE_CATEGORIES = {
  operational: [
    { value: "salaries", labelKey: "salary", icon: "\u{1F465}", color: "#3b82f6", group: "operational", taxDeductible: true },
    { value: "rent", labelKey: "rent", icon: "\u{1F3E2}", color: "#f59e0b", group: "operational", taxDeductible: true },
    { value: "utilities", labelKey: "utilities", icon: "\u{1F4A1}", color: "#10b981", group: "operational", taxDeductible: true },
    { value: "supplies", labelKey: "supplies", icon: "\u{1F4E6}", color: "#8b5cf6", group: "operational", taxDeductible: true },
    { value: "marketing", labelKey: "marketing", icon: "\u{1F4E3}", color: "#ec4899", group: "operational", taxDeductible: true },
    { value: "transport", labelKey: "transport", icon: "\u{1F69A}", color: "#06b6d4", group: "operational", taxDeductible: true },
    { value: "maintenance", labelKey: "maintenance", icon: "\u{1F527}", color: "#f97316", group: "operational", taxDeductible: true }
  ],
  administrative: [
    { value: "taxes", labelKey: "taxes", icon: "\u{1F3DB}️", color: "#ef4444", group: "administrative", taxDeductible: true },
    { value: "insurance", labelKey: "insurance", icon: "\u{1F6E1}️", color: "#6366f1", group: "administrative", taxDeductible: true },
    { value: "software", labelKey: "software", icon: "\u{1F4BB}", color: "#14b8a6", group: "administrative", taxDeductible: true },
    { value: "training", labelKey: "training", icon: "\u{1F393}", color: "#a855f7", group: "administrative", taxDeductible: true },
    { value: "legal", labelKey: "legal", icon: "⚖️", color: "#f43f5e", group: "administrative", taxDeductible: true },
    { value: "accounting", labelKey: "accounting", icon: "\u{1F9FE}", color: "#0ea5e9", group: "administrative", taxDeductible: true }
  ],
  financial: [
    { value: "interest", labelKey: "interest", icon: "\u{1F4C8}", color: "#eab308", group: "financial", taxDeductible: true },
    { value: "bank_fees", labelKey: "bankFees", icon: "\u{1F3E6}", color: "#a855f7", group: "financial", taxDeductible: true }
  ],
  other: [
    { value: "other", labelKey: "other", icon: "\u{1F4CC}", color: "#64748b", group: "other", taxDeductible: false }
  ]
};

export const bankAccountTypes = [
  { value: "checking", labelKey: "checking", icon: "\u{1F3E6}" },
  { value: "savings", labelKey: "savings", icon: "\u{1F4B0}" },
  { value: "cash", labelKey: "cash", icon: "\u{1F4B5}" }
];

export const paymentMethods = [
  { value: "cash", labelKey: "cash", icon: "\u{1F4B5}" },
  { value: "card", labelKey: "card", icon: "\u{1F4B3}" },
  { value: "transfer", labelKey: "transfer", icon: "\u{1F504}" },
  { value: "check", labelKey: "check", icon: "\u{1F4DD}" },
  { value: "online", labelKey: "online", icon: "\u{1F310}" }
];

// Textes de la page absents du dictionnaire ci-dessus. Les libellés des catégories de dépenses (« salary », « bankFees »…)
// n'y figuraient pas : la liste affichait les clés brutes.
export const EXTRA_TEXTS = {
  fr: {
    categories: { salary: "Salaires", rent: "Loyer", utilities: "Eau, électricité, télécoms", supplies: "Fournitures", marketing: "Marketing", transport: "Transport", maintenance: "Maintenance", taxes: "Impôts et taxes", insurance: "Assurances", software: "Logiciels", training: "Formation", legal: "Frais juridiques", accounting: "Comptabilité", interest: "Intérêts", bankFees: "Frais bancaires" } as Record<string, string>,
    realFigures: "Chiffres réels", realFiguresSuffix: "pièces validées (factures, caisse, dépenses)",
    invoicedRevenue: "CA facturé HT", invoices: "facture(s)", posSales: "Ventes caisse (Z)", closedSessions: "session(s) clôturée(s)",
    supplierPurchases: "Achats fournisseurs HT", recordedExpenses: "Dépenses saisies", inclTax: "TTC, écritures générées",
    receivables: "Encours clients", toCollect: "reste à encaisser", payables: "Dettes fournisseurs", toPay: "reste à payer",
    ledgerNote: "Les indicateurs ci-dessus viennent de la comptabilité (documents validés, rapports Z, dépenses). Les cartes en haut de page sont des estimations calculées à partir des ventes, achats et stocks.",
    entry: "écriture", entryReversed: "écriture contre-passée",
    budgetsTitle: "Budgets", accountsTitle: "Comptes bancaires", noBudgets: "Aucun budget défini pour cette année.", noAccounts: "Aucun compte bancaire enregistré.",
    confirmDeleteBudget: "Supprimer ce budget ?", confirmDeleteAccount: "Supprimer ce compte bancaire ?", budgetDeleted: "Budget supprimé", accountDeleted: "Compte supprimé",
    migrated: "Vos budgets et comptes enregistrés dans ce navigateur ont été transférés vers votre compte.",
    chooseCategory: "Catégorie", mandatory: "obligatoire", balanceLabel: "Solde", typeLabel: "Type de compte",
  },
  en: {
    categories: { salary: "Salaries", rent: "Rent", utilities: "Utilities", supplies: "Supplies", marketing: "Marketing", transport: "Transport", maintenance: "Maintenance", taxes: "Taxes and duties", insurance: "Insurance", software: "Software", training: "Training", legal: "Legal fees", accounting: "Accounting", interest: "Interest", bankFees: "Bank fees" } as Record<string, string>,
    realFigures: "Actual figures", realFiguresSuffix: "validated documents (invoices, till, expenses)",
    invoicedRevenue: "Invoiced revenue (excl. tax)", invoices: "invoice(s)", posSales: "Till sales (Z)", closedSessions: "closed session(s)",
    supplierPurchases: "Supplier purchases (excl. tax)", recordedExpenses: "Recorded expenses", inclTax: "incl. tax, entries generated",
    receivables: "Outstanding receivables", toCollect: "left to collect", payables: "Supplier payables", toPay: "left to pay",
    ledgerNote: "The figures above come from the accounts (validated documents, Z reports, expenses). The cards at the top of the page are estimates calculated from sales, purchases and stock.",
    entry: "entry", entryReversed: "entry reversed",
    budgetsTitle: "Budgets", accountsTitle: "Bank accounts", noBudgets: "No budget set for this year.", noAccounts: "No bank account recorded.",
    confirmDeleteBudget: "Delete this budget?", confirmDeleteAccount: "Delete this bank account?", budgetDeleted: "Budget deleted", accountDeleted: "Account deleted",
    migrated: "Budgets and accounts saved in this browser have been moved to your account.",
    chooseCategory: "Category", mandatory: "required", balanceLabel: "Balance", typeLabel: "Account type",
  },
  es: {
    categories: { salary: "Salarios", rent: "Alquiler", utilities: "Suministros", supplies: "Material de oficina", marketing: "Marketing", transport: "Transporte", maintenance: "Mantenimiento", taxes: "Impuestos y tasas", insurance: "Seguros", software: "Software", training: "Formación", legal: "Gastos legales", accounting: "Contabilidad", interest: "Intereses", bankFees: "Comisiones bancarias" } as Record<string, string>,
    realFigures: "Cifras reales", realFiguresSuffix: "documentos validados (facturas, caja, gastos)",
    invoicedRevenue: "Ventas facturadas sin IVA", invoices: "factura(s)", posSales: "Ventas de caja (Z)", closedSessions: "sesión(es) cerrada(s)",
    supplierPurchases: "Compras a proveedores sin IVA", recordedExpenses: "Gastos registrados", inclTax: "IVA incl., asientos generados",
    receivables: "Cobros pendientes", toCollect: "pendiente de cobrar", payables: "Deudas con proveedores", toPay: "pendiente de pagar",
    ledgerNote: "Los indicadores anteriores proceden de la contabilidad (documentos validados, informes Z, gastos). Las tarjetas de arriba son estimaciones calculadas a partir de ventas, compras y stock.",
    entry: "asiento", entryReversed: "asiento revertido",
    budgetsTitle: "Presupuestos", accountsTitle: "Cuentas bancarias", noBudgets: "Ningún presupuesto definido para este año.", noAccounts: "Ninguna cuenta bancaria registrada.",
    confirmDeleteBudget: "¿Eliminar este presupuesto?", confirmDeleteAccount: "¿Eliminar esta cuenta bancaria?", budgetDeleted: "Presupuesto eliminado", accountDeleted: "Cuenta eliminada",
    migrated: "Los presupuestos y cuentas guardados en este navegador se han transferido a su cuenta.",
    chooseCategory: "Categoría", mandatory: "obligatorio", balanceLabel: "Saldo", typeLabel: "Tipo de cuenta",
  },
};

