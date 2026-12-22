"use client";
import React from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { ICONS } from "@/components/Sidebar";

type Entry = { path: string; icon: string; label: Record<string, string>; hint: Record<string, string> };

const ADMIN: Entry[] = [
  { path: "/admin", icon: "dashboard", label: { fr: "Administration de la plateforme", en: "Platform administration", es: "Administración de la plataforma" }, hint: { fr: "Vue d'ensemble de la plateforme", en: "Platform overview", es: "Resumen de la plataforma" } },
  { path: "/admin/accounts", icon: "adminClients", label: { fr: "Comptes clients", en: "Customer accounts", es: "Cuentas de clientes" }, hint: { fr: "Sociétés inscrites et leurs modules", en: "Registered companies and their modules", es: "Empresas registradas y sus módulos" } },
  { path: "/admin/audit", icon: "reports", label: { fr: "Journal d'audit", en: "Audit log", es: "Registro de auditoría" }, hint: { fr: "Actions faites sur la plateforme", en: "Actions performed on the platform", es: "Acciones realizadas en la plataforma" } },
];
const CARRIER: Entry[] = [
  { path: "/transporteur/shipments", icon: "shipments", label: { fr: "Mes expéditions", en: "My shipments", es: "Mis envíos" }, hint: { fr: "Livraisons à effectuer et en cours", en: "Deliveries to make and in progress", es: "Entregas por hacer y en curso" } },
];
const COMMON: Entry[] = [
  { path: "/dashboard/profile", icon: "profile", label: { fr: "Mon profil", en: "My profile", es: "Mi perfil" }, hint: { fr: "Photo, nom et sécurité du compte", en: "Photo, name and account security", es: "Foto, nombre y seguridad de la cuenta" } },
  { path: "/dashboard/settings", icon: "settings", label: { fr: "Paramètres", en: "Settings", es: "Ajustes" }, hint: { fr: "Langue, thème et préférences", en: "Language, theme and preferences", es: "Idioma, tema y preferencias" } },
];

/**
 * Accueil de l'administrateur de la plateforme et du transporteur : ils n'ont pas de société (ni ventes, ni stock, ni indicateurs de modules),
 * donc pas de tableau de bord d'entreprise — seulement les pages qui sont les leurs.
 */
export default function RoleHome({ role }: { role?: string | null }) {
  const { language } = useLanguage();
  const entries = [...(role === "transporteur" ? CARRIER : ADMIN), ...COMMON];
  return (
    <section data-home="role" className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-3.5">
      {entries.map((e) => (
        <Link key={e.path} href={e.path} prefetch={false} className="flex items-center gap-3 rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-4 text-[var(--theme-text)] no-underline transition-colors hover:border-[var(--theme-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--theme-primary)_12%,transparent)] text-[var(--theme-primary)] [&_svg]:h-5 [&_svg]:w-5">{ICONS[e.icon] ?? ICONS.dashboard}</span>
          <span className="min-w-0">
            <span className="block text-sm font-bold">{e.label[language] || e.label.fr}</span>
            <span className="mt-0.5 block text-xs text-[var(--theme-text-secondary)]">{e.hint[language] || e.hint.fr}</span>
          </span>
        </Link>
      ))}
    </section>
  );
}
