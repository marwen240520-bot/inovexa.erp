"use client";
/**
 * Kit commun des écrans « ERP » (documents, comptabilité, paie, rapports…) :
 * client d'API authentifié, formats, et quelques composants sobres basés sur les variables du thème.
 */
import React, { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { companyToday, currencyLabel, formatAmount, formatMoney, getCompanyProfile } from "@/lib/company-profile";
import { SkeletonRows } from "@/components/ui/PageSkeleton";
import { getToken } from "@/lib/token";
import { scrollShadowStyle } from "@/lib/scrollShadow";
import { useLanguageCode } from "@/contexts/LanguageContext";

// Client de l'API : déplacé dans lib/api.ts (utilisable par tous les écrans) ; réexporté ici pour les écrans existants.
export { API_URL, ApiError, api, fetchFile } from "@/lib/api";

// ───────────── Textes du kit (FR/EN/ES) ─────────────

type KitLang = "fr" | "en" | "es";
const kitLang = (code: string): KitLang => (code === "en" || code === "es" ? code : "fr");

/** Textes affichés par le kit lui-même ; les écrans passent leurs propres libellés (déjà traduits) en paramètre. */
const KIT_TEXT: Record<KitLang, { retry: string; close: string; loadError: string }> = {
  fr: { retry: "Réessayer", close: "Fermer", loadError: "Erreur de chargement" },
  en: { retry: "Retry", close: "Close", loadError: "Loading error" },
  es: { retry: "Reintentar", close: "Cerrar", loadError: "Error de carga" },
};

/** Libellés des statuts des pièces commerciales (devis, factures, bons…), affichés par <StatusBadge>. */
const STATUS_TEXT: Record<KitLang, Record<string, string>> = {
  fr: {
    draft: "Brouillon", sent: "Envoyé", accepted: "Accepté", rejected: "Refusé", expired: "Expiré", converted: "Converti", validated: "Validé",
    confirmed: "Confirmé", partially_received: "Reçu en partie", received: "Reçu", delivered: "Livré", invoiced: "Facturé", cancelled: "Annulé",
    credited: "Crédité", paid: "Payée", partial: "Partielle", unpaid: "Impayée",
  },
  en: {
    draft: "Draft", sent: "Sent", accepted: "Accepted", rejected: "Rejected", expired: "Expired", converted: "Converted", validated: "Validated",
    confirmed: "Confirmed", partially_received: "Partly received", received: "Received", delivered: "Delivered", invoiced: "Invoiced", cancelled: "Cancelled",
    credited: "Credited", paid: "Paid", partial: "Partly paid", unpaid: "Unpaid",
  },
  es: {
    draft: "Borrador", sent: "Enviado", accepted: "Aceptado", rejected: "Rechazado", expired: "Caducado", converted: "Convertido", validated: "Validado",
    confirmed: "Confirmado", partially_received: "Recibido en parte", received: "Recibido", delivered: "Entregado", invoiced: "Facturado", cancelled: "Anulado",
    credited: "Abonado", paid: "Pagada", partial: "Pago parcial", unpaid: "Impagada",
  },
};

/** Textes du kit dans la langue de l'écran. */
function useKitText() {
  const lang = kitLang(useLanguageCode());
  return { ...KIT_TEXT[lang], status: STATUS_TEXT[lang] };
}

// ───────────── Formats ─────────────

/** Montant sans unité, avec les décimales de la devise de la société (dinar : 3, euro et dollar : 2, yen : 0). */
export const money = (n: unknown) => formatAmount(n);
/** Montant avec l'unité de la devise de la société : « 120,000 DT », « 71,96 € ». Le nom historique est conservé. */
export const moneyDT = (n: unknown) => formatMoney(n);
/** Montant dans la devise d'une pièce (une pièce garde la devise dans laquelle elle a été émise). */
export const moneyIn = (n: unknown, currency?: string | null) => formatMoney(n, currency);
/** Unité de la devise de la société (« DT », « € »…), pour les libellés de champs : « Capital (DT) ». */
export const currencyUnit = () => currencyLabel(getCompanyProfile().currency);
export const pct = (n: unknown) => (n === null || n === undefined ? "—" : `${Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`);
export const qty = (n: unknown) => Number(n || 0).toLocaleString("fr-FR", { maximumFractionDigits: 3 });
export const fmtDate = (d?: string | null) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
/** Date du jour « AAAA-MM-JJ » à l'heure de la société (et non la date UTC : à Tunis, entre 00:00 et 01:00, UTC répond « hier »). */
export const todayISO = () => companyToday();
export const addDaysISO = (days: number, from = todayISO()) => {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// ───────────── Données ─────────────

/** Charge une ressource et la recharge quand `deps` change. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const { loadError } = useKitText();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const d = await loader();
      if (id === seq.current) { setData(d); setError(null); }
    } catch (e: any) {
      if (id === seq.current) setError(e?.message || loadError);
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

/** Redirige vers la connexion s'il n'y a pas de jeton. */
export function useRequireAuth() {
  const router = useRouter();
  useEffect(() => { if (!getToken()) router.push("/auth/login"); }, [router]);
}

/** Message de retour (succès / erreur) affiché en haut de page. */
export function useNotice(): [ReactNode, (msg: string, tone?: "ok" | "err") => void] {
  const [n, setN] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);
  const timer = useRef<number | null>(null);
  const notify = useCallback((msg: string, tone: "ok" | "err" = "ok") => {
    setN({ msg, tone });
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setN(null), tone === "err" ? 9000 : 4000);
  }, []);
  const node = n ? (
    <div
      role="status"
      onClick={() => setN(null)}
      style={{
        position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 3000, maxWidth: "min(92vw, 640px)",
        padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontSize: 14, fontWeight: 600, color: "#fff",
        background: n.tone === "ok" ? "var(--theme-success, #10b981)" : "var(--theme-danger, #ef4444)", boxShadow: "0 8px 24px rgba(0,0,0,.25)",
      }}
    >
      {n.msg}
    </div>
  ) : null;
  return [node, notify];
}

// ───────────── Composants ─────────────

export const inputStyle: CSSProperties = {
  width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--theme-border)", background: "var(--theme-surface)",
  color: "var(--theme-text)", fontSize: 14, outline: "none", minWidth: 0,
};

/**
 * Écran du tableau de bord. `eyebrow` : nom du module au-dessus du titre, pour les pages d'un module qui en a plusieurs
 * (le titre est alors celui de la page : « Comptabilité » au-dessus de « Balance »).
 */
export function Page({ title, eyebrow, subtitle, actions, children }: { title: string; eyebrow?: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ padding: "clamp(14px, 3vw, 28px)", paddingBottom: 96, maxWidth: 1280, margin: "0 auto", color: "var(--theme-text)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 18 }}>
        <div style={{ minWidth: 0 }}>
          {eyebrow && (
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--theme-primary-text, var(--theme-primary, #4f46e5))", marginBottom: 2 }}>{eyebrow}</div>
          )}
          <h1 style={{ margin: 0, fontSize: "clamp(20px, 3vw, 26px)", fontWeight: 700 }}>{title}</h1>
          {subtitle && <p style={{ margin: "4px 0 0", color: "var(--theme-text-secondary)", fontSize: 14 }}>{subtitle}</p>}
        </div>
        {actions && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** `fill` : la carte remplit la hauteur de sa case (cartes côte à côte de même hauteur) et son contenu s'étire (un message vide se centre au lieu de rester en haut). */
const FILL_ROOT: CSSProperties = { display: "flex", flexDirection: "column", height: "100%" };
const FILL_BODY: CSSProperties = { flex: 1, display: "flex", flexDirection: "column" };
const PADDED_BODY: CSSProperties = { padding: 16 };
const PADDED_FILL_BODY: CSSProperties = { ...FILL_BODY, padding: 16 };

export function Card({ title, right, children, pad = true, style, level = 2, fill = false }: { title?: ReactNode; right?: ReactNode; children: ReactNode; pad?: boolean; style?: CSSProperties; level?: 2 | 3; fill?: boolean }) {
  // Niveau du titre : 2 pour une carte posée directement sous le titre de la page, 3 pour une carte à l'intérieur d'une section qui a déjà son propre titre de niveau 2.
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section style={{ background: "var(--theme-surface)", border: "1px solid var(--theme-border)", borderRadius: 14, marginBottom: 16, overflow: "hidden", ...(fill ? FILL_ROOT : null), ...style }}>
      {(title || right) && (
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "12px 16px", borderBottom: "1px solid var(--theme-border)" }}>
          <Heading style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{title}</Heading>
          {right}
        </header>
      )}
      <div style={fill ? (pad ? PADDED_FILL_BODY : FILL_BODY) : pad ? PADDED_BODY : undefined}>{children}</div>
    </section>
  );
}

type Variant = "primary" | "ghost" | "danger" | "success";
export function Btn({ variant = "ghost", busy, children, style, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const colors: Record<Variant, CSSProperties> = {
    primary: { background: "var(--theme-primary, #4f46e5)", color: "#fff", border: "1px solid transparent" },
    success: { background: "var(--theme-success, #10b981)", color: "#fff", border: "1px solid transparent" },
    danger: { background: "transparent", color: "var(--theme-danger, #ef4444)", border: "1px solid var(--theme-danger, #ef4444)" },
    ghost: { background: "transparent", color: "var(--theme-text)", border: "1px solid var(--theme-border)" },
  };
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      style={{ padding: "8px 14px", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: rest.disabled || busy ? "not-allowed" : "pointer", opacity: rest.disabled || busy ? 0.6 : 1, whiteSpace: "nowrap", ...colors[variant], ...style }}
    >
      {busy ? "…" : children}
    </button>
  );
}

const TONES: Record<string, { bg: string; fg: string }> = {
  gray: { bg: "rgba(107,114,128,.16)", fg: "var(--theme-text-secondary)" },
  green: { bg: "rgba(16,185,129,.16)", fg: "#059669" },
  red: { bg: "rgba(239,68,68,.16)", fg: "#dc2626" },
  amber: { bg: "rgba(245,158,11,.18)", fg: "#b45309" },
  blue: { bg: "rgba(59,130,246,.16)", fg: "#2563eb" },
  violet: { bg: "rgba(124,58,237,.16)", fg: "#7c3aed" },
};
export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  const t = TONES[tone];
  return <span style={{ display: "inline-block", padding: "2px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: t.bg, color: t.fg, whiteSpace: "nowrap" }}>{children}</span>;
}

/** Couleur de chaque statut ; le libellé vient de STATUS_TEXT, dans la langue de l'écran. */
const STATUS_TONE: Record<string, keyof typeof TONES> = {
  draft: "gray", sent: "blue", accepted: "green", rejected: "red", expired: "amber", converted: "violet", validated: "blue", confirmed: "blue",
  partially_received: "amber", received: "green", delivered: "green", invoiced: "violet", cancelled: "red", credited: "violet",
  paid: "green", partial: "amber", unpaid: "red",
};
export function StatusBadge({ status }: { status?: string | null }) {
  const text = useKitText();
  if (!status || status === "none") return null;
  return <Badge tone={STATUS_TONE[status] ?? "gray"}>{text.status[status] ?? status}</Badge>;
}

export function Field({ label, children, hint, grow }: { label: string; children: ReactNode; hint?: string; grow?: boolean }) {
  // L'aide est posée sous le champ sans changer sa hauteur : les champs d'une même ligne restent alignés.
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: grow ? "1 1 220px" : "0 1 auto", minWidth: 0, position: "relative" }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--theme-text-secondary)" }}>{label}</span>
      {children}
      {hint && <span style={{ position: "absolute", top: "100%", left: 0, marginTop: 2, fontSize: 11, lineHeight: 1.2, whiteSpace: "nowrap", color: "var(--theme-text-secondary)" }}>{hint}</span>}
    </label>
  );
}

export function Row({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  return <div style={{ display: "flex", flexWrap: "wrap", columnGap: gap, rowGap: gap + 8, alignItems: "flex-end" }}>{children}</div>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<[T, string]>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 16, borderBottom: "1px solid var(--theme-border)" }}>
      {tabs.map(([k, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          style={{
            padding: "9px 14px", background: "transparent", border: "none", cursor: "pointer", fontSize: 14, fontWeight: value === k ? 700 : 500,
            color: value === k ? "var(--theme-primary, #4f46e5)" : "var(--theme-text-secondary)",
            borderBottom: value === k ? "2px solid var(--theme-primary, #4f46e5)" : "2px solid transparent", marginBottom: -1,
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, width = 520 }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  const { close } = useKitText();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 2500, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{ width: "100%", maxWidth: width, maxHeight: "90vh", overflow: "auto", background: "var(--theme-surface)", color: "var(--theme-text)", borderRadius: 14, border: "1px solid var(--theme-border)", boxShadow: "0 20px 60px rgba(0,0,0,.4)" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", borderBottom: "1px solid var(--theme-border)" }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>
          <button aria-label={close} onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "var(--theme-text-secondary)", lineHeight: 1 }}>×</button>
        </header>
        <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>
        {footer && <footer style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 18px", borderTop: "1px solid var(--theme-border)" }}>{footer}</footer>}
      </div>
    </div>
  );
}

export const th: CSSProperties = { textAlign: "left", padding: "9px 12px", fontSize: 12, fontWeight: 700, color: "var(--theme-text-secondary)", background: "var(--theme-surface-hover)", whiteSpace: "nowrap" };
export const td: CSSProperties = { padding: "9px 12px", fontSize: 14, borderTop: "1px solid var(--theme-border)", verticalAlign: "top" };
export const num: CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

/** Tableau défilant horizontalement, avec des ombres de défilement (voir lib/scrollShadow.ts) qui signalent les colonnes cachées. */
const TABLE_WRAP_STYLE = scrollShadowStyle("var(--theme-surface)");
export function TableWrap({ children, min = 560 }: { children: ReactNode; min?: number }) {
  return <div style={TABLE_WRAP_STYLE}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: min }}>{children}</table></div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div style={{ padding: 28, textAlign: "center", color: "var(--theme-text-secondary)", fontSize: 14 }}>{children}</div>;
}

export function Stat({ label, value, tone, sub }: { label: string; value: ReactNode; tone?: "good" | "bad"; sub?: ReactNode }) {
  return (
    <div style={{ flex: "1 1 170px", background: "var(--theme-surface)", border: "1px solid var(--theme-border)", borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ fontSize: 12, color: "var(--theme-text-secondary)", fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2, color: tone === "good" ? "var(--theme-success, #10b981)" : tone === "bad" ? "var(--theme-danger, #ef4444)" : "var(--theme-text)", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: "var(--theme-text-secondary)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

/** Chargement d'une liste ou d'un écran : lignes squelette à la place du texte « Chargement… ». */
export function Loading() {
  return <SkeletonRows />;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { retry } = useKitText();
  return (
    <div role="alert" style={{ padding: 14, borderRadius: 10, border: "1px solid var(--theme-danger, #ef4444)", color: "var(--theme-danger, #ef4444)", display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
      <span style={{ fontSize: 14 }}>{message}</span>
      {onRetry && <Btn onClick={onRetry}>{retry}</Btn>}
    </div>
  );
}

/** Message d'avertissement non bloquant (ex. paramètres non validés). */
export function Notice({ children, tone = "amber" }: { children: ReactNode; tone?: "amber" | "blue" }) {
  const c = tone === "amber" ? { bg: "rgba(245,158,11,.12)", border: "rgba(245,158,11,.5)" } : { bg: "rgba(59,130,246,.1)", border: "rgba(59,130,246,.4)" };
  return <div style={{ padding: "10px 14px", borderRadius: 10, background: c.bg, border: `1px solid ${c.border}`, fontSize: 13, marginBottom: 16 }}>{children}</div>;
}
