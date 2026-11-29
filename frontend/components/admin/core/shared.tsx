"use client";
/**
 * Pièces communes de l'espace administrateur (tableau de bord, comptes clients) :
 * formes des réponses de l'API, libellés français des états, formats de date.
 * Ces écrans sont en français uniquement (voir docs/SAAS-API.md).
 *
 * Inovexa ERP est GRATUIT : un compte est ouvert, suspendu ou fermé — il n'y a ni essai, ni formule, ni paiement.
 */
import React, { ReactNode } from "react";
import { Badge } from "@/components/erp/kit";
import type { AccountState } from "@/lib/session";
import { CORE_MODULES, formatDateTime } from "@/lib/saas";

export type AccountStatus = AccountState["status"];
type Tone = "gray" | "green" | "red" | "amber" | "blue" | "violet";

// ───────────── Réponses de l'API ─────────────

/** Une ligne de GET /admin/accounts. */
export interface AdminAccountRow {
  id: number;
  email: string;
  name: string;
  companyName: string | null;
  phone: string | null;
  sector: string | null;
  signupSource: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  isActive: boolean;
  modules: Record<string, boolean>;
  account: AccountState;
  users: number;
}

export interface AccountsResponse { total: number; limit: number; offset: number; items: AdminAccountRow[] }

export interface AccountCompany {
  legalName: string | null; tradeName: string | null; legalForm: string | null; taxId: string | null;
  address: string | null; city: string | null; postalCode: string | null; country: string | null;
  phone: string | null; email: string | null; website: string | null;
}

export interface TeamMember { id: number; email: string; name: string; role: string; isActive: boolean; lastLoginAt: string | null; createdAt: string }

export interface ActivityEntry {
  id: number; actorEmail: string | null; action: string; entity: string | null; entityId: string | null;
  method: string | null; path: string | null; status: number | null; createdAt: string;
}

/** GET /admin/accounts/:id. */
export interface AdminAccountDetail {
  id: number;
  email: string;
  name: string;
  companyName: string | null;
  phone: string | null;
  sector: string | null;
  signupSource: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  isActive: boolean;
  /** Motif de la dernière suspension ou fermeture (renseigné par l'administrateur), et date du changement d'état. */
  statusReason: string | null;
  statusChangedAt: string | null;
  twoFactorEnabled: boolean;
  googleLinked: boolean;
  appleLinked?: boolean;
  modules: Record<string, boolean>;
  account: AccountState;
  company: AccountCompany | null;
  team: TeamMember[];
  activity: ActivityEntry[];
  usage: Record<string, number>;
}

/** Ce dont les fenêtres d'action ont besoin pour agir sur un compte (liste comme fiche). */
export interface ActionTarget { id: number; label: string; account: AccountState }

// ───────────── États ─────────────

/** Ordre d'affichage des états dans les filtres et les légendes. */
export const STATUS_ORDER: AccountStatus[] = ["ACTIVE", "SUSPENDED", "CANCELLED"];

export const STATUS_META: Record<AccountStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Actif", tone: "green" },
  SUSPENDED: { label: "Suspendu", tone: "red" },
  CANCELLED: { label: "Fermé", tone: "gray" },
};

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const meta = STATUS_META[status] || { label: status, tone: "gray" as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/**
 * La liste des comptes présente comme « Suspendu » un compte dont la connexion a été désactivée depuis l'ancien écran
 * (isActive = false). La fiche renvoie l'état brut : on applique ici la même lecture pour que les deux écrans concordent.
 */
export function effectiveStatus(status: AccountStatus, isActive: boolean): AccountStatus {
  return isActive === false && status !== "CANCELLED" ? "SUSPENDED" : status;
}

export const SOURCE_LABELS: Record<string, string> = {
  self: "Inscription en ligne",
  google: "Inscription avec Google",
  apple: "Inscription avec Apple",
  admin: "Créé par l’administrateur",
};
export const sourceLabel = (source: string | null | undefined) => (source ? SOURCE_LABELS[source] || source : "—");

export const TEAM_ROLE_LABELS: Record<string, string> = {
  manager: "Gestionnaire", sales: "Commercial", accountant: "Comptable", storekeeper: "Magasinier", viewer: "Lecture seule",
  employee: "Employé", transporteur: "Transporteur", client: "Propriétaire",
};

// ───────────── Formats ─────────────

/** Date et heure à Tunis, en français. */
export const dateTimeFr = (value: string | Date | null | undefined) => formatDateTime(value, "fr");
/** Date seule à Tunis, en français. */
export const dateFr = (value: string | Date | null | undefined) => formatDateTime(value, "fr", false);

/**
 * Fin de journée à Tunis pour un jour AAAA-MM-JJ. La Tunisie est à UTC+1 toute l'année (pas d'heure d'été) :
 * un filtre « jusqu'au 30 juin » couvre ainsi tout le 30 juin, au lieu de s'arrêter à 1 h du matin.
 */
export const endOfDayTunisISO = (day: string) => new Date(`${day}T23:59:59+01:00`).toISOString();

// ───────────── Modules ─────────────

/**
 * Un module est-il ouvert pour ce compte ? Même règle que le serveur (backend/src/modules/auth/access.guard.ts) :
 * configuration vide = tout est ouvert ; objectifs ouverts sauf refus explicite ; caisse = ventes ou achats si non précisée.
 */
export function isModuleOn(modules: Record<string, boolean> | null | undefined, key: string): boolean {
  if (CORE_MODULES.includes(key)) return true;
  if (!modules || Object.keys(modules).length === 0) return true;
  if (key === "objectives") return modules.objectives !== false;
  if (key === "pos" && modules.pos === undefined) return modules.sales === true || modules.purchases === true;
  return modules[key] === true;
}

// ───────────── Petits composants ─────────────

/** Paire « libellé : valeur » des fiches. */
export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <dt style={{ fontSize: 12, fontWeight: 600, color: "var(--theme-text-secondary)" }}>{label}</dt>
      <dd style={{ margin: "2px 0 0", fontSize: 14, color: "var(--theme-text)", overflowWrap: "anywhere" }}>{children}</dd>
    </div>
  );
}

/** Grille de paires « libellé : valeur » qui se replie d'elle-même sur téléphone. */
export function InfoGrid({ children, min = 200 }: { children: ReactNode; min?: number }) {
  return <dl style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`, gap: "14px 20px", margin: 0 }}>{children}</dl>;
}

/** Lien discret aux couleurs du thème. */
export const linkStyle: React.CSSProperties = { color: "var(--theme-primary-text, var(--theme-primary))", textDecoration: "none", fontWeight: 600 };
