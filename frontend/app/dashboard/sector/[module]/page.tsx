"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Badge, Btn, Card, Empty, ErrorBox, Field, Loading, Modal, Page, Row, Tabs, TableWrap, fmtDate, inputStyle, money, qty, td, th, todayISO, useLoad, useNotice, useRequireAuth,
} from "@/components/erp/kit";
import { AvailabilityDialog, BomEditor, BudgetDialog, FinishDialog, NeedsDialog, ServeDialog, TraceDialog } from "@/components/erp/SectorManufacturing";
import { SectorLinkPicker, PickOption } from "@/components/erp/SectorLinkPicker";
import { FieldDef, LINK_COLUMN, LinkKind, ModuleDef, RecordEvent, RecordHistory, RecordList, SectorPackInfo, SectorRecord, pick, sectorApi } from "@/lib/sectorModules";

const TX: Record<string, Record<string, string>> = {
  fr: {
    add: "Nouveau", search: "Rechercher…", allStatuses: "Tous les statuts", overdueOnly: "En retard seulement", reference: "Référence", status: "Statut", actions: "Actions",
    edit: "Modifier", del: "Archiver", save: "Enregistrer", cancel: "Annuler", confirmDel: "Archiver cet enregistrement ? Il quitte les listes et les totaux, mais reste restaurable.", saved: "Enregistré", deleted: "Archivé",
    comps: "Composants", finish: "Terminer la fabrication", finProduced: "Quantité produite", finScrap: "Rebuts (facultatif)", saveComps: "Enregistrer les composants", addComp: "Ajouter un composant", bomCost: "Coût estimé par lot", finHelp: "Terminer = sortir les matières du stock et entrer le produit fini. Action unique.", finished: "Fabrication terminée : {n} composant(s) sortis, coût de revient unitaire {c}.", compsSaved: "Composants enregistrés.", searchProd: "Chercher un produit…", confirm: "Valider", h_stock: "Stock",
    pdfBtn: "PDF", schedule: "Générer les loyers", askMonths: "Combien de mois de loyers générer (1 à 24) ?", scheduled: "{n} loyer(s) créé(s).",
    stockIn: "Entrer en stock", stockOut: "Sortir du stock", confirmStock: "Mouvementer le stock : {dir} {qty} × {product} ? Action unique.", stockDone: "Stock mouvementé : {dir} {qty} × {product}.", dirIn: "entrée de", dirOut: "sortie de",
    availability: "Disponibilités", availFrom: "Du", availTo: "Au", availCheck: "Vérifier", availSummary: "{free} chambre(s) libre(s) sur {total} pour {nights} nuit(s).", availFree: "Libre", availBlocked: "En travaux", availBusy: "Occupée", serve: "Servir des plats", portions: "Portions servies", serveHelp: "Sortir du stock les ingrédients de la fiche, au prorata des portions servies.", served: "{n} portion(s) servie(s) : {k} ingrédient(s) sortis du stock.", serveBtn: "Servir",
    trace: "Traçabilité", traceLot: "Numéro de lot", traceIntakes: "Apports (récoltes)", traceBatches: "Lots de transformation", traceExports: "Expéditions (export)", traceNone: "Aucun enregistrement.", budgetSummary: "Synthèse budgétaire", site: "Chantier", budgetCol: "Budget", executedCol: "Exécuté", remainingCol: "Reste", claimedCol: "Situations", overrun: "Dépassement", unbudgeted: "Hors budget", needs: "Besoins matières", totalCost: "Coût total", stockCol: "Stock", shortage: "Manque",
    invoice: "Facturer", invoiced: "Brouillon de facture créé (n° interne {id}). Validez-le dans Documents.", confirmInvoice: "Créer un BROUILLON de facture client de {amount} HT ? Il ne sera ni numéroté ni comptabilisé tant que vous ne l'aurez pas validé dans Documents.", invoicedBadge: "Facturé", exportXlsx: "Export Excel", h_invoice: "Facturation",
    restore: "Restaurer", restored: "Restauré", history: "Historique", archivedView: "Archives", archivedBadge: "Archivé", activeView: "Actifs", noHistory: "Aucun changement enregistré.", close: "Fermer",
    h_create: "Création", h_update: "Modification", h_status: "Changement de statut", h_archive: "Archivage", h_restore: "Restauration", by: "par", forbidden: "Ce module n'existe pas pour votre secteur ou vous n'y avez pas accès.",
    pSearch: "Rechercher…", pNone: "Aucun résultat", pRemove: "Retirer", k_client: "Client", k_supplier: "Fournisseur", k_product: "Produit", k_employee: "Employé", k_parent: "Rattaché à", nextOnly: "Statuts suivants possibles uniquement (workflow).",
    empty: "Rien ici pour le moment.", emptyHint: "Créez le premier enregistrement avec le bouton « Nouveau ».", notes: "Notes", yes: "Oui", no: "Non", choose: "— Choisir —",
    prev: "Précédent", next: "Suivant", of: "sur", late: "en retard", back: "Tableau de bord", unknown: "Ce module n'existe pas pour votre secteur d'activité.", total: "au total",
  },
  en: {
    add: "New", search: "Search…", allStatuses: "All statuses", overdueOnly: "Overdue only", reference: "Reference", status: "Status", actions: "Actions",
    edit: "Edit", del: "Archive", save: "Save", cancel: "Cancel", confirmDel: "Archive this record? It leaves the lists and totals but can be restored.", saved: "Saved", deleted: "Archived",
    comps: "Components", finish: "Finish production", finProduced: "Quantity produced", finScrap: "Scrap (optional)", saveComps: "Save components", addComp: "Add a component", bomCost: "Estimated cost per batch", finHelp: "Finishing takes the materials out of stock and brings the finished product in. One-time action.", finished: "Production finished: {n} component(s) issued, unit cost {c}.", compsSaved: "Components saved.", searchProd: "Search a product…", confirm: "Confirm", h_stock: "Stock",
    pdfBtn: "PDF", schedule: "Generate rent", askMonths: "How many months of rent to generate (1 to 24)?", scheduled: "{n} rent record(s) created.",
    stockIn: "Add to stock", stockOut: "Remove from stock", confirmStock: "Move stock: {dir} {qty} × {product}? One-time action.", stockDone: "Stock moved: {dir} {qty} × {product}.", dirIn: "add", dirOut: "remove",
    availability: "Availability", availFrom: "From", availTo: "To", availCheck: "Check", availSummary: "{free} of {total} room(s) free for {nights} night(s).", availFree: "Free", availBlocked: "Out of order", availBusy: "Booked", serve: "Serve dishes", portions: "Portions served", serveHelp: "Takes the recipe ingredients out of stock, in proportion to the portions served.", served: "{n} portion(s) served: {k} ingredient(s) issued from stock.", serveBtn: "Serve",
    trace: "Traceability", traceLot: "Lot number", traceIntakes: "Intakes (harvests)", traceBatches: "Processing batches", traceExports: "Shipments (export)", traceNone: "No record.", budgetSummary: "Budget summary", site: "Site", budgetCol: "Budget", executedCol: "Executed", remainingCol: "Remaining", claimedCol: "Claims", overrun: "Overrun", unbudgeted: "Unbudgeted", needs: "Material needs", totalCost: "Total cost", stockCol: "Stock", shortage: "Short",
    invoice: "Invoice", invoiced: "Draft invoice created (internal no. {id}). Validate it in Documents.", confirmInvoice: "Create a DRAFT customer invoice for {amount} excl. VAT? It will not be numbered or booked until you validate it in Documents.", invoicedBadge: "Invoiced", exportXlsx: "Excel export", h_invoice: "Invoicing",
    restore: "Restore", restored: "Restored", history: "History", archivedView: "Archived", archivedBadge: "Archived", activeView: "Active", noHistory: "No change recorded.", close: "Close",
    h_create: "Created", h_update: "Edited", h_status: "Status change", h_archive: "Archived", h_restore: "Restored", by: "by", forbidden: "This module does not exist for your sector, or you do not have access to it.",
    pSearch: "Search…", pNone: "No result", pRemove: "Remove", k_client: "Customer", k_supplier: "Supplier", k_product: "Product", k_employee: "Employee", k_parent: "Attached to", nextOnly: "Only the next statuses of the workflow are offered.",
    empty: "Nothing here yet.", emptyHint: "Create the first record with the “New” button.", notes: "Notes", yes: "Yes", no: "No", choose: "— Choose —",
    prev: "Previous", next: "Next", of: "of", late: "overdue", back: "Dashboard", unknown: "This module does not exist for your business sector.", total: "in total",
  },
  es: {
    add: "Nuevo", search: "Buscar…", allStatuses: "Todos los estados", overdueOnly: "Solo vencidos", reference: "Referencia", status: "Estado", actions: "Acciones",
    edit: "Editar", del: "Archivar", save: "Guardar", cancel: "Cancelar", confirmDel: "¿Archivar este registro? Sale de las listas y los totales, pero se puede restaurar.", saved: "Guardado", deleted: "Archivado",
    comps: "Componentes", finish: "Terminar la fabricación", finProduced: "Cantidad producida", finScrap: "Desechos (opcional)", saveComps: "Guardar componentes", addComp: "Añadir un componente", bomCost: "Coste estimado por lote", finHelp: "Terminar saca los materiales del stock y da entrada al producto terminado. Acción única.", finished: "Fabricación terminada: {n} componente(s) retirados, coste unitario {c}.", compsSaved: "Componentes guardados.", searchProd: "Buscar un producto…", confirm: "Confirmar", h_stock: "Stock",
    pdfBtn: "PDF", schedule: "Generar alquileres", askMonths: "¿Cuántos meses de alquiler generar (1 a 24)?", scheduled: "{n} alquiler(es) creado(s).",
    stockIn: "Entrar en stock", stockOut: "Sacar del stock", confirmStock: "¿Mover el stock: {dir} {qty} × {product}? Acción única.", stockDone: "Stock movido: {dir} {qty} × {product}.", dirIn: "entrada de", dirOut: "salida de",
    availability: "Disponibilidad", availFrom: "Del", availTo: "Al", availCheck: "Comprobar", availSummary: "{free} de {total} habitación(es) libre(s) para {nights} noche(s).", availFree: "Libre", availBlocked: "Fuera de servicio", availBusy: "Ocupada", serve: "Servir platos", portions: "Raciones servidas", serveHelp: "Saca del stock los ingredientes de la ficha, en proporción a las raciones servidas.", served: "{n} ración(es) servida(s): {k} ingrediente(s) retirados del stock.", serveBtn: "Servir",
    trace: "Trazabilidad", traceLot: "Número de lote", traceIntakes: "Recepciones (cosechas)", traceBatches: "Lotes de transformación", traceExports: "Envíos (exportación)", traceNone: "Sin registros.", budgetSummary: "Resumen presupuestario", site: "Obra", budgetCol: "Presupuesto", executedCol: "Ejecutado", remainingCol: "Resto", claimedCol: "Certificaciones", overrun: "Exceso", unbudgeted: "Sin presupuesto", needs: "Necesidades de material", totalCost: "Coste total", stockCol: "Stock", shortage: "Falta",
    invoice: "Facturar", invoiced: "Borrador de factura creado (n.º interno {id}). Valídelo en Documentos.", confirmInvoice: "¿Crear un BORRADOR de factura de cliente de {amount} sin IVA? No se numerará ni contabilizará hasta que lo valide en Documentos.", invoicedBadge: "Facturado", exportXlsx: "Exportar a Excel", h_invoice: "Facturación",
    restore: "Restaurar", restored: "Restaurado", history: "Historial", archivedView: "Archivados", archivedBadge: "Archivado", activeView: "Activos", noHistory: "Ningún cambio registrado.", close: "Cerrar",
    h_create: "Creación", h_update: "Modificación", h_status: "Cambio de estado", h_archive: "Archivado", h_restore: "Restaurado", by: "por", forbidden: "Este módulo no existe para su sector o no tiene acceso.",
    pSearch: "Buscar…", pNone: "Sin resultados", pRemove: "Quitar", k_client: "Cliente", k_supplier: "Proveedor", k_product: "Producto", k_employee: "Empleado", k_parent: "Vinculado a", nextOnly: "Solo se ofrecen los estados siguientes del flujo.",
    empty: "Aún no hay nada aquí.", emptyHint: "Cree el primer registro con el botón «Nuevo».", notes: "Notas", yes: "Sí", no: "No", choose: "— Elegir —",
    prev: "Anterior", next: "Siguiente", of: "de", late: "vencido", back: "Panel", unknown: "Este módulo no existe para su sector de actividad.", total: "en total",
  },
};

const PAGE_SIZE = 25;
const TEXTAREA_STYLE: React.CSSProperties = { ...inputStyle, resize: "vertical" };

interface Form {
  id?: number; title: string; party: string; status: string; amount: string; quantity: string; recordDate: string; dueDate: string; data: Record<string, string | boolean>;
  /** Fiches liées : identifiant + nom affiché ; `parent` = enregistrement parent. */
  links: Partial<Record<LinkKind | "parent", { id: number; label: string } | null>>;
}

const emptyForm = (def: ModuleDef): Form => ({
  title: "", party: "", status: def.statuses[0].value, amount: "", quantity: "", recordDate: def.date ? todayISO() : "", dueDate: "", data: {}, links: {},
});

const fromRecord = (r: SectorRecord): Form => ({
  id: r.id, title: r.title, party: r.party ?? "", status: r.status, amount: r.amount ? String(r.amount) : "", quantity: r.quantity ? String(r.quantity) : "",
  recordDate: r.recordDate?.slice(0, 10) ?? "", dueDate: r.dueDate?.slice(0, 10) ?? "",
  data: Object.fromEntries(Object.entries(r.data || {}).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v ?? "")])),
  links: {
    ...Object.fromEntries((["client", "supplier", "product", "employee"] as LinkKind[]).filter((k) => r.links?.[k]).map((k) => [k, { id: r.links![k]!.id, label: r.links![k]!.name ?? `#${r.links![k]!.id}` }])),
    ...(r.links?.parent ? { parent: { id: r.links.parent.id, label: `${r.links.parent.reference} · ${r.links.parent.title}` } } : {}),
  },
});

/** Corps envoyé à l'API : seules les colonnes que le module utilise ; un champ vidé part à null pour être retiré. */
function toBody(def: ModuleDef, f: Form, fields: FieldDef[]) {
  const links: Record<string, number | null> = {};
  for (const k of def.links?.kinds ?? []) links[LINK_COLUMN[k]] = f.links[k]?.id ?? null;
  if (def.links?.parent) links.parentId = f.links.parent?.id ?? null;
  const data: Record<string, unknown> = {};
  for (const fd of fields) {
    const v = f.data[fd.key];
    if (fd.type === "bool") data[fd.key] = v === true;
    else data[fd.key] = v === undefined || v === "" ? null : v;
  }
  return {
    title: f.title, status: f.status, data, ...links,
    ...(def.party ? { party: f.party } : {}),
    ...(def.amount ? { amount: f.amount } : {}),
    ...(def.quantity ? { quantity: f.quantity } : {}),
    ...(def.date ? { recordDate: f.recordDate } : {}),
    ...(def.due ? { dueDate: f.dueDate } : {}),
  };
}

function FieldInput({ fd, value, onChange, lang, tx }: { fd: FieldDef; value: string | boolean | undefined; onChange: (v: string | boolean) => void; lang: string; tx: Record<string, string> }) {
  const label = pick(fd.label, lang) + (fd.required ? " *" : "");
  if (fd.type === "bool") {
    return (
      <label className="flex flex-[1_1_220px] items-center gap-2 text-sm">
        <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} /> {label}
      </label>
    );
  }
  const str = typeof value === "string" ? value : "";
  return (
    <Field label={label} grow>
      {fd.type === "longtext" ? (
        <textarea value={str} onChange={(e) => onChange(e.target.value)} rows={3} maxLength={4000} style={TEXTAREA_STYLE} />
      ) : fd.type === "select" ? (
        <select value={str} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
          <option value="">{tx.choose}</option>
          {fd.options?.map((o) => <option key={o.value} value={o.value}>{pick(o.label, lang)}</option>)}
        </select>
      ) : (
        <input
          value={str} onChange={(e) => onChange(e.target.value)} style={inputStyle} maxLength={200}
          type={fd.type === "date" ? "date" : fd.type === "number" || fd.type === "money" ? "number" : "text"} step={fd.type === "money" ? "0.01" : fd.type === "number" ? "any" : undefined}
        />
      )}
    </Field>
  );
}

/** Un module = un écran : changer de module remonte l'écran, filtres et formulaire repartent à zéro. */
export default function SectorModulePage() {
  const params = useParams<{ module: string }>();
  const moduleKey = String(params?.module ?? "");
  return <SectorModuleScreen key={moduleKey} moduleKey={moduleKey} />;
}

function SectorModuleScreen({ moduleKey }: { moduleKey: string }) {
  useRequireAuth();
  const router = useRouter();
  const { language } = useLanguage();
  const tx = TX[language] || TX.fr;
  const [notice, notify] = useNotice();

  const { data: pack, error: packError, loading: packLoading, reload: reloadPack } = useLoad<SectorPackInfo>(() => sectorApi.pack(), []);
  const def = useMemo(() => pack?.modules.find((m) => m.key === moduleKey) ?? null, [pack, moduleKey]);

  // Lien depuis le tableau de bord : ?q=référence.
  const [q, setQ] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("q") ?? ""));
  const [status, setStatus] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [bomFor, setBomFor] = useState<SectorRecord | null>(null);
  const [serveFor, setServeFor] = useState<SectorRecord | null>(null);
  const [showAvail, setShowAvail] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const [needsFor, setNeedsFor] = useState<SectorRecord | null>(null);
  const [finishFor, setFinishFor] = useState<SectorRecord | null>(null);
  const [history, setHistory] = useState<{ record: SectorRecord; data: RecordHistory | null; error: string | null } | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  // Recherche : on attend la fin de la frappe avant d'interroger le serveur.
  const [debouncedQ, setDebouncedQ] = useState(q);
  useEffect(() => { const t = window.setTimeout(() => { setDebouncedQ(q); setPage(1); }, 300); return () => window.clearTimeout(t); }, [q]);

  const load = useLoad<RecordList | null>(
    () => (def ? sectorApi.list(moduleKey, { q: debouncedQ || undefined, status: status || undefined, overdue: overdue ? "true" : undefined, archived: showArchived ? "true" : undefined, page, pageSize: PAGE_SIZE }) : Promise.resolve(null)),
    [def?.key, debouncedQ, status, overdue, showArchived, page],
  );

  const fields = useMemo<FieldDef[]>(() => (def ? [...def.fields, { key: "notes", type: "longtext", label: { fr: tx.notes, en: tx.notes, es: tx.notes } }] : []), [def, tx.notes]);
  const statusOf = useCallback((v: string) => def?.statuses.find((s) => s.value === v), [def]);
  const parentDef = useMemo(() => (def?.links?.parent ? pack?.modules.find((m) => m.key === def.links!.parent) ?? null : null), [def, pack]);
  const pickerTx = useMemo(() => ({ search: tx.pSearch, none: tx.pNone, remove: tx.pRemove }), [tx]);
  /** Un chercheur par type de fiche (référence stable : le sélecteur ne relance pas la recherche à chaque frappe ailleurs). */
  const searchers = useMemo(() => {
    const make = (kind: LinkKind) => (q: string): Promise<PickOption[]> => sectorApi.lookup(kind, q).then((rows) => rows.map((r) => ({ id: r.id, label: r.name })));
    return { client: make("client"), supplier: make("supplier"), product: make("product"), employee: make("employee") };
  }, []);
  const searchParent = useCallback(
    (q: string): Promise<PickOption[]> => (parentDef ? sectorApi.list(parentDef.key, { q: q || undefined, pageSize: 20 }).then((l) => l.items.map((i) => ({ id: i.id, label: `${i.reference} · ${i.title}` }))) : Promise.resolve([])),
    [parentDef],
  );
  /** Statuts proposés : avec un workflow, le statut actuel et ses suites possibles ; à la création, le premier seulement. */
  const statusChoices = (() => {
    if (!def) return [];
    const flow = def.workflow;
    if (!flow) return def.statuses;
    const allowed = form?.id ? [form.status, ...(flow[form.status] ?? [])] : [def.statuses[0].value];
    return def.statuses.filter((s) => allowed.includes(s.value));
  })();

  const save = async () => {
    if (!def || !form) return;
    if (!form.title.trim()) { notify(`${pick(def.titleLabel, language) || "Titre"} : ${language === "fr" ? "champ obligatoire" : language === "es" ? "campo obligatorio" : "required"}`, "err"); return; }
    setBusy(true);
    try {
      const body = toBody(def, form, fields);
      if (form.id) await sectorApi.update(def.key, form.id, body); else await sectorApi.create(def.key, body);
      setForm(null);
      notify(tx.saved);
      await load.reload();
    } catch (e: any) {
      notify(e?.message || "Erreur", "err");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: SectorRecord) => {
    if (!def || !window.confirm(tx.confirmDel)) return;
    try {
      await sectorApi.archive(def.key, r.id);
      notify(tx.deleted);
      await load.reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const invoice = async (r: SectorRecord) => {
    if (!def || !window.confirm(tx.confirmInvoice.replace("{amount}", Number(r.amount).toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })))) return;
    try {
      const out = await sectorApi.invoice(def.key, r.id);
      notify(tx.invoiced.replace("{id}", String(out.documentId)));
      await load.reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const postStock = async (r: SectorRecord) => {
    if (!def?.stockPosting) return;
    const dir = def.stockPosting === "in" ? tx.dirIn : tx.dirOut;
    if (!window.confirm(tx.confirmStock.replace("{dir}", dir).replace("{qty}", String(Number(r.quantity))).replace("{product}", r.links?.product?.name ?? "?"))) return;
    try {
      const out = await sectorApi.postStock(def.key, r.id);
      notify(tx.stockDone.replace("{dir}", dir).replace("{qty}", String(out.quantity)).replace("{product}", out.product));
      await load.reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const schedule = async (r: SectorRecord) => {
    if (!def) return;
    const answer = window.prompt(tx.askMonths, "12");
    if (answer === null) return;
    try {
      const out = await sectorApi.scheduleRent(def.key, r.id, Number(answer));
      notify(tx.scheduled.replace("{n}", String(out.created)));
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const exportXlsx = async () => {
    if (!def) return;
    try {
      await sectorApi.exportXlsx(def.key, { q: debouncedQ || undefined, status: status || undefined, overdue: overdue ? "true" : undefined, archived: showArchived ? "true" : undefined, lang: language });
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const restore = async (r: SectorRecord) => {
    if (!def) return;
    try {
      await sectorApi.restore(def.key, r.id);
      notify(tx.restored);
      await load.reload();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Erreur", "err");
    }
  };

  const openHistory = async (r: SectorRecord) => {
    if (!def) return;
    setHistory({ record: r, data: null, error: null });
    try {
      const data = await sectorApi.history(def.key, r.id);
      setHistory({ record: r, data, error: null });
    } catch (e) {
      setHistory({ record: r, data: null, error: e instanceof Error ? e.message : "Erreur" });
    }
  };

  /** Libellé d'un champ d'un évènement : « data.site » → libellé du champ du module ; sinon la colonne commune. */
  const fieldName = (key: string): string => {
    if (!def) return key;
    if (key.startsWith("data.")) { const f = fields.find((x) => x.key === key.slice(5)); return f ? pick(f.label, language) : key.slice(5); }
    const common: Record<string, string | undefined> = { title: pick(def.titleLabel, language) || undefined, party: pick(def.party, language) || undefined, status: tx.status, amount: pick(def.amount, language) || undefined, quantity: pick(def.quantity, language) || undefined, recordDate: pick(def.date, language) || undefined, dueDate: pick(def.due, language) || undefined };
    return common[key] || key;
  };
  const showValue = (key: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "—";
    if (key === "status") { const st = statusOf(String(v)); return st ? pick(st.label, language) : String(v); }
    if (typeof v === "boolean") return v ? tx.yes : tx.no;
    return String(v);
  };

  if (packLoading && !pack) return <Page title="…"><Loading /></Page>;
  if (packError && !pack) return <Page title="…"><ErrorBox message={packError} onRetry={reloadPack} /></Page>;
  if (!pack) return null;
  if (!def) {
    return (
      <Page title={pick(pack.edition, language)} actions={<Btn onClick={() => router.push("/dashboard/sector")}>{tx.back}</Btn>}>
        <ErrorBox message={tx.forbidden} />
      </Page>
    );
  }

  const list = load.data;
  const totalPages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <Page
      eyebrow={pick(pack.edition, language)}
      title={pick(def.label, language)}
      actions={<><Btn onClick={() => router.push("/dashboard/sector")}>{tx.back}</Btn><Btn variant="primary" onClick={() => setForm(emptyForm(def))}>+ {tx.add}</Btn></>}
    >
      {notice}
      <Tabs tabs={pack.modules.map((m) => [m.key, pick(m.label, language)] as [string, string])} value={def.key} onChange={(k) => router.push(`/dashboard/sector/${k}`)} />

      <Card pad={false}>
        <div className="border-b border-[var(--theme-border)] p-3.5">
          <Row>
            <Field label={tx.search.replace("…", "")} grow><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx.search} style={inputStyle} maxLength={100} /></Field>
            <Field label={tx.status}>
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={inputStyle}>
                <option value="">{tx.allStatuses}</option>
                {def.statuses.map((s) => {
                  const n = list?.byStatus.find((b) => b.status === s.value)?.count ?? 0;
                  return <option key={s.value} value={s.value}>{pick(s.label, language)} ({n})</option>;
                })}
              </select>
            </Field>
            <div className="pb-1"><Btn onClick={exportXlsx}>{tx.exportXlsx}</Btn></div>
            {def.code.startsWith("agrifood.") && <div className="pb-1"><Btn onClick={() => setShowTrace(true)}>{tx.trace}</Btn></div>}
            {def.code.startsWith("construction.") && (def.code === "construction.budgets" || def.code === "construction.quantities") && <div className="pb-1"><Btn onClick={() => setShowBudget(true)}>{tx.budgetSummary}</Btn></div>}
            {def.code === "hospitality.bookings" && <div className="pb-1"><Btn onClick={() => setShowAvail(true)}>{tx.availability}</Btn></div>}
            <label className="flex items-center gap-1.5 pb-2 text-sm">
              <input type="checkbox" checked={showArchived} onChange={(e) => { setShowArchived(e.target.checked); setPage(1); }} /> {tx.archivedView}{list && list.archivedCount > 0 ? ` (${list.archivedCount})` : ""}
            </label>
            {def.due && def.statuses.some((s) => s.done) && (
              <label className="flex items-center gap-1.5 pb-2 text-sm">
                <input type="checkbox" checked={overdue} onChange={(e) => { setOverdue(e.target.checked); setPage(1); }} /> {tx.overdueOnly}
              </label>
            )}
          </Row>
        </div>

        {load.error && <div className="p-3.5"><ErrorBox message={load.error} onRetry={load.reload} /></div>}
        {load.loading && !list ? <Loading /> : !list || list.items.length === 0 ? (
          <Empty>{debouncedQ || status || overdue ? tx.empty : <>{tx.empty}<br />{tx.emptyHint}</>}</Empty>
        ) : (
          <TableWrap min={640}>
            <thead>
              <tr>
                <th style={th}>{tx.reference}</th>
                <th style={th}>{pick(def.titleLabel, language) || "—"}</th>
                <th style={th}>{tx.status}</th>
                {def.quantity && <th style={th} className="text-right">{pick(def.quantity, language)}</th>}
                {def.amount && <th style={th} className="text-right">{pick(def.amount, language)}</th>}
                {def.due && <th style={th}>{pick(def.due, language)}</th>}
                <th style={th}>{tx.actions}</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((r) => {
                const s = statusOf(r.status);
                const isLate = !!def.due && !!r.dueDate && !s?.done && !r.archivedAt && r.dueDate.slice(0, 10) < todayISO();
                return (
                  <tr key={r.id}>
                    <td style={td} className="whitespace-nowrap tabular-nums">{r.reference}</td>
                    <td style={td}>
                      <div className="font-semibold">{r.title}</div>
                      {r.party && <div className="text-xs text-[var(--theme-text-secondary)]">{r.party}</div>}
                      {r.links && (
                        <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-[var(--theme-text-secondary)]">
                          {(["client", "supplier", "product", "employee"] as LinkKind[]).filter((k) => r.links?.[k]).map((k) => (
                            <span key={k} className="rounded bg-[var(--theme-surface-hover)] px-1.5 py-0.5">{tx[`k_${k}`]} : {r.links?.[k]?.name ?? "—"}</span>
                          ))}
                          {r.links.parent && <span className="rounded bg-[var(--theme-surface-hover)] px-1.5 py-0.5">↳ {r.links.parent.reference}</span>}
                        </div>
                      )}
                    </td>
                    <td style={td}><Badge tone={s?.tone ?? "gray"}>{s ? pick(s.label, language) : r.status}</Badge>{r.archivedAt && <> <Badge tone="gray">{tx.archivedBadge}</Badge></>}{r.documentId ? <> <Badge tone="blue">{tx.invoicedBadge}</Badge></> : null}</td>
                    {def.quantity && <td style={td} className="text-right tabular-nums whitespace-nowrap">{Number(r.quantity) ? qty(r.quantity) : "—"}</td>}
                    {def.amount && <td style={td} className="text-right tabular-nums whitespace-nowrap">{Number(r.amount) ? money(r.amount) : "—"}</td>}
                    {def.due && <td style={td}>{fmtDate(r.dueDate)} {isLate && <Badge tone="red">{tx.late}</Badge>}</td>}
                    <td style={td} className="whitespace-nowrap">
                      {r.archivedAt ? (
                        <Btn onClick={() => restore(r)}>{tx.restore}</Btn>
                      ) : (
                        <>
                          {def.code === "textile.production_orders" && <><Btn onClick={() => setNeedsFor(r)}>{tx.needs}</Btn>{" "}</>}
                          {def.code === "restaurant.recipes" && r.status === "active" && <><Btn onClick={() => setServeFor(r)}>{tx.serveBtn}</Btn>{" "}</>}
                          {def.stockPosting && !r.stockPostedAt && <><Btn onClick={() => postStock(r)}>{def.stockPosting === "in" ? tx.stockIn : tx.stockOut}</Btn>{" "}</>}
                          {def.schedulable && ["active", "to_renew"].includes(r.status) && <><Btn onClick={() => schedule(r)}>{tx.schedule}</Btn>{" "}</>}
                          {def.hasLines && <><Btn onClick={() => setBomFor(r)}>{tx.comps}</Btn>{" "}</>}
                          {def.completes && !r.stockPostedAt && ["released", "in_progress"].includes(r.status) && <><Btn onClick={() => setFinishFor(r)}>{tx.finish}</Btn>{" "}</>}
                          {def.billable && !r.documentId && <><Btn onClick={() => invoice(r)}>{tx.invoice}</Btn>{" "}</>}
                          <Btn onClick={() => setForm(fromRecord(r))}>{tx.edit}</Btn>{" "}
                          <Btn variant="danger" onClick={() => remove(r)}>{tx.del}</Btn>
                        </>
                      )}{" "}
                      <Btn onClick={() => sectorApi.pdf(def.key, r.id, language).catch((e) => notify(e instanceof Error ? e.message : "Erreur", "err"))}>{tx.pdfBtn}</Btn>{" "}
                      <Btn onClick={() => openHistory(r)}>{tx.history}</Btn>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}

        {list && list.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--theme-border)] px-3.5 py-2.5 text-[13px] text-[var(--theme-text-secondary)]">
            <span>{list.total} {tx.total}</span>
            <span className="flex items-center gap-2">
              <Btn disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>{tx.prev}</Btn>
              {page} {tx.of} {totalPages}
              <Btn disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>{tx.next}</Btn>
            </span>
          </div>
        )}
      </Card>

      {showTrace && <TraceDialog tx={tx} initialLot="" onClose={() => setShowTrace(false)} />}
      {showBudget && <BudgetDialog tx={tx} onClose={() => setShowBudget(false)} />}
      {needsFor && def && <NeedsDialog moduleKey={def.key} record={needsFor} tx={tx} onClose={() => setNeedsFor(null)} />}
      {showAvail && <AvailabilityDialog tx={tx} onClose={() => setShowAvail(false)} />}
      {serveFor && def && <ServeDialog moduleKey={def.key} record={serveFor} tx={tx} onClose={() => setServeFor(null)} onDone={(m) => { setServeFor(null); notify(m); }} />}
      {bomFor && def && <BomEditor moduleKey={def.key} record={bomFor} tx={tx} onClose={() => setBomFor(null)} onSaved={(m) => { notify(m); void load.reload(); }} />}
      {finishFor && def && (
        <FinishDialog moduleKey={def.key} record={finishFor} tx={tx} onClose={() => setFinishFor(null)}
          onDone={(r) => { setFinishFor(null); notify(tx.finished.replace("{n}", String(r.consumed)).replace("{c}", r.unitCost.toLocaleString(language, { maximumFractionDigits: 4 }))); void load.reload(); }} />
      )}
      {history && (
        <Modal
          title={`${tx.history} · ${history.record.reference}`}
          onClose={() => setHistory(null)}
          width={640}
          footer={<Btn onClick={() => setHistory(null)}>{tx.close}</Btn>}
        >
          {history.error ? <ErrorBox message={history.error} /> : !history.data ? <Loading /> : history.data.items.length === 0 ? <Empty>{tx.noHistory}</Empty> : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {history.data.items.map((ev: RecordEvent) => (
                <li key={ev.id} className="rounded-lg border border-[var(--theme-border)] p-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{tx[`h_${ev.action}`] || ev.action}</strong>
                    <span className="text-xs text-[var(--theme-text-secondary)]">{new Date(ev.createdAt).toLocaleString(language)}{ev.actorRole ? ` · ${tx.by} ${ev.actorRole}` : ""}</span>
                  </div>
                  {Object.entries(ev.changes || {}).length > 0 && (
                    <ul className="m-0 mt-1.5 list-none p-0 text-[13px] text-[var(--theme-text-secondary)]">
                      {Object.entries(ev.changes).map(([k, [from, to]]) => (
                        <li key={k}>{fieldName(k)} : {showValue(k, from)} → <span className="font-semibold text-[var(--theme-text)]">{showValue(k, to)}</span></li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {form && (
        <Modal
          title={`${form.id ? tx.edit : tx.add} · ${pick(def.one, language)}`}
          onClose={() => setForm(null)}
          width={640}
          footer={<><Btn onClick={() => setForm(null)}>{tx.cancel}</Btn><Btn variant="primary" busy={busy} onClick={save}>{tx.save}</Btn></>}
        >
          <Row>
            <Field label={`${pick(def.titleLabel, language) || "Titre"} *`} grow><input value={form.title} onChange={(e) => set("title", e.target.value)} style={inputStyle} maxLength={200} autoFocus /></Field>
            <Field label={tx.status}>
              <select value={form.status} onChange={(e) => set("status", e.target.value)} style={inputStyle}>
                {statusChoices.map((s) => <option key={s.value} value={s.value}>{pick(s.label, language)}</option>)}
              </select>
            </Field>
          </Row>
          {((def.links?.kinds.length ?? 0) > 0 || def.links?.parent) && (
            <Row>
              {def.links?.kinds.map((k) => (
                <SectorLinkPicker
                  key={k} label={tx[`k_${k}`]} valueId={form.links[k]?.id ?? null} valueLabel={form.links[k]?.label ?? null} tx={pickerTx}
                  onChange={(id, label) => setForm((f) => (f ? { ...f, links: { ...f.links, [k]: id ? { id, label: label ?? "" } : null } } : f))}
                  search={searchers[k]}
                />
              ))}
              {def.links?.parent && parentDef && (
                <SectorLinkPicker
                  label={`${tx.k_parent} · ${pick(parentDef.one, language)}`} valueId={form.links.parent?.id ?? null} valueLabel={form.links.parent?.label ?? null} tx={pickerTx}
                  onChange={(id, label) => setForm((f) => (f ? { ...f, links: { ...f.links, parent: id ? { id, label: label ?? "" } : null } } : f))}
                  search={searchParent}
                />
              )}
            </Row>
          )}
          <Row>
            {def.party && <Field label={pick(def.party, language)} grow><input value={form.party} onChange={(e) => set("party", e.target.value)} style={inputStyle} maxLength={160} /></Field>}
            {def.quantity && <Field label={pick(def.quantity, language)} grow><input type="number" step="any" value={form.quantity} onChange={(e) => set("quantity", e.target.value)} style={inputStyle} /></Field>}
            {def.amount && <Field label={pick(def.amount, language)} grow><input type="number" step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} style={inputStyle} /></Field>}
          </Row>
          {(def.date || def.due) && (
            <Row>
              {def.date && <Field label={pick(def.date, language)} grow><input type="date" value={form.recordDate} onChange={(e) => set("recordDate", e.target.value)} style={inputStyle} /></Field>}
              {def.due && <Field label={pick(def.due, language)} grow><input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} style={inputStyle} /></Field>}
            </Row>
          )}
          <Row>
            {fields.map((fd) => (
              <FieldInput key={fd.key} fd={fd} lang={language} tx={tx} value={form.data[fd.key]} onChange={(v) => setForm((f) => (f ? { ...f, data: { ...f.data, [fd.key]: v } } : f))} />
            ))}
          </Row>
        </Modal>
      )}
    </Page>
  );
}
