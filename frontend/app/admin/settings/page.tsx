"use client";
/**
 * Administration › Réglages de la plateforme : vérification de l'email à l'inscription, contacts de support, état des
 * connexions (Google, email), opérations de maintenance et sécurité du serveur.
 *
 * Inovexa ERP est GRATUIT et 100 % en ligne : le client s'inscrit, choisit son secteur et ses modules, et travaille,
 * sans essai à durée limitée, sans formule et sans paiement. Cette page ne sert qu'à régler la plateforme.
 */
import React, { FormEvent, useEffect, useState } from "react";
import { api, Badge, Btn, Card, ErrorBox, inputStyle, Loading, Notice, Page, Row, useLoad, useNotice } from "@/components/erp/kit";
import { AdminSettings, Check, FormField, InlineError, SecurityReport, errorText, helpStyle } from "@/components/admin/config/shared";
import TwoFactorCard from "@/components/account/TwoFactorCard";
import { useDeviceHint } from "@/contexts/DeviceContext";

interface Form { requireEmailVerification: boolean; supportEmail: string; supportPhone: string; supportWhatsapp: string }

const formOf = (s: AdminSettings): Form => ({
  requireEmailVerification: !!s.requireEmailVerification,
  supportEmail: s.supportEmail || "", supportPhone: s.supportPhone || "", supportWhatsapp: s.supportWhatsapp || "",
});

/** Lignes d'une liste de contrôle : pastille (en règle / à vérifier / à corriger) et explication. */
function CheckRows({ checks }: { checks: Array<{ key: string; ok: boolean; level: "error" | "warn"; message: string }> }) {
  return (
    <>
      {checks.map((c) => (
        <div key={c.key} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "4px 10px", padding: "7px 0", borderTop: "1px solid var(--theme-border)", fontSize: 13.5 }}>
          <Badge tone={c.ok ? "green" : c.level === "error" ? "red" : "amber"}>{c.ok ? "En règle" : c.level === "error" ? "À corriger" : "À vérifier"}</Badge>
          <span style={{ flex: "1 1 280px", minWidth: 0, overflowWrap: "anywhere" }}>{c.message}</span>
        </div>
      ))}
    </>
  );
}

/** Contrôles de sécurité de la configuration du serveur (clé de session, HTTPS, emails, double authentification des administrateurs…). */
function ServerSecurity({ report }: { report: ReturnType<typeof useLoad<SecurityReport>> }) {
  const { data, error, loading, reload } = report;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return loading ? <Loading /> : null;
  const headline = data.errors > 0
    ? { tone: "red" as const, text: `${data.errors} point${data.errors > 1 ? "s" : ""} à corriger` }
    : data.warnings > 0
      ? { tone: "amber" as const, text: `${data.warnings} point${data.warnings > 1 ? "s" : ""} à vérifier` }
      : { tone: "green" as const, text: "Configuration sûre" };
  return (
    <div>
      <div style={{ marginBottom: 6, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <Badge tone={headline.tone}>{headline.text}</Badge>
        <Btn type="button" onClick={reload} busy={loading} style={{ padding: "4px 10px", fontSize: 12 }}>Revérifier</Btn>
      </div>
      <CheckRows checks={data.checks} />
      {!data.production && (
        <p style={{ ...helpStyle, marginTop: 10 }}>Ce serveur ne tourne pas en mode production : une clé de session faible ou une adresse locale n’est alors qu’un avertissement. En production, ce sont des erreurs à corriger.</p>
      )}
      <p style={{ ...helpStyle, marginTop: 10 }}>Ces contrôles lisent la configuration du serveur de l’API sans jamais afficher un secret. Le même rapport est écrit dans les journaux au démarrage.</p>
    </div>
  );
}

function State({ ok, name, on, off }: { ok: boolean; name: string; on: string; off: string }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", padding: "9px 0", borderTop: "1px solid var(--theme-border)", fontSize: 14 }}>
      <Badge tone={ok ? "green" : "gray"}>{ok ? "Activé" : "Non configuré"}</Badge>
      <strong>{name}</strong>
      <span style={{ flex: "1 1 280px", color: "var(--theme-text-secondary)", fontSize: 13 }}>{ok ? on : off}</span>
    </div>
  );
}

/** Hauteur approximative du formulaire des réglages (réservée pendant le chargement pour éviter un décalage de la page). */
const FORM_MIN_HEIGHT = { desktop: 790, mobile: 1332 };

export default function AdminSettingsPage() {
  const isMobile = useDeviceHint();
  const { data, error, loading, reload, setData } = useLoad(() => api<AdminSettings>("/admin/settings"), []);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState<"catalog" | "mail-check" | "mail-test" | null>(null);
  const [notice, notify] = useNotice();
  const security = useLoad(() => api<SecurityReport>("/admin/security"), []);

  useEffect(() => { if (data && !form) setForm(formOf(data)); }, [data, form]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const saved = await api<AdminSettings>("/admin/settings", {
        method: "PUT",
        body: {
          requireEmailVerification: form.requireEmailVerification,
          supportEmail: form.supportEmail.trim(), supportPhone: form.supportPhone.trim(), supportWhatsapp: form.supportWhatsapp.trim(),
        },
      });
      const merged = { ...(data as AdminSettings), ...saved };
      setData(merged);
      setForm(formOf(merged));
      notify("Réglages enregistrés.");
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const run = async (kind: "catalog" | "mail-check" | "mail-test") => {
    if (maintenance) return;
    setMaintenance(kind);
    try {
      if (kind === "mail-check") {
        const res = await api<{ configured: boolean; host: string | null; port: number | null; from: string | null; reachable: boolean | null; error: string | null }>("/admin/maintenance/mail");
        if (!res.configured) notify("L’envoi d’emails n’est pas configuré : définissez SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et SMTP_FROM sur le serveur de l’API.", "err");
        else if (res.reachable) notify(`Serveur d’envoi joignable (${res.host}:${res.port}) — expéditeur : ${res.from}.`);
        else notify(`Le serveur d’envoi (${res.host}:${res.port}) ne répond pas correctement : ${res.error || "erreur inconnue"}`, "err");
      } else if (kind === "mail-test") {
        const res = await api<{ to: string }>("/admin/maintenance/test-email", { method: "POST", body: {} });
        notify(`Email de test envoyé à ${res.to}. Vérifiez votre boîte de réception (et les courriers indésirables).`);
      } else {
        const res = await api<{ upgraded: boolean; from?: number; to?: number }>("/admin/maintenance/upgrade-catalog", { method: "POST" });
        notify(res.upgraded ? `Contenu de départ mis à niveau (version ${res.from} → ${res.to}).` : "Le contenu de départ est déjà à jour.");
        reload();
      }
    } catch (err) {
      notify(errorText(err), "err");
    } finally {
      setMaintenance(null);
    }
  };

  return (
    <Page title="Réglages de la plateforme" subtitle="ERP gratuit · 100 % en ligne : inscription, contacts, connexions et sécurité.">
      {notice}
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {/* La place du formulaire est réservée pendant le chargement : les cartes du dessous (double authentification,
          sécurité du serveur) ne descendent plus quand les réglages arrivent. */}
      {!form || !data ? (error ? null : <div style={{ minHeight: isMobile ? FORM_MIN_HEIGHT.mobile : FORM_MIN_HEIGHT.desktop }}>{loading ? <Loading /> : null}</div>) : (
        <form onSubmit={save} noValidate>
          <Card title="Inscription">
            <Notice tone="blue">
              Inovexa ERP est gratuit : chaque inscription ouvre tout de suite l’ERP, avec tous ses modules, sans essai à durée limitée, sans formule et sans paiement.
            </Notice>
            <Check
              checked={form.requireEmailVerification}
              onChange={(v) => set("requireEmailVerification", v)}
              label="Demander le code de vérification reçu par email avant d’ouvrir l’ERP"
              hint={data.mailConfigured
                ? "À l’inscription par email, un code à 6 chiffres est envoyé : l’ERP s’ouvre une fois le code saisi (5 essais, valable 15 minutes). Les comptes Google sont déjà vérifiés."
                : "Sans effet pour l’instant : l’envoi d’emails n’est pas configuré sur le serveur (variables SMTP). Dès qu’il le sera, le code sera demandé — aucun compte n’est bloqué d’ici là."}
            />
          </Card>

          <Card title="Contacts de support">
            <Row>
              <FormField label="Email"><input type="email" value={form.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} style={inputStyle} dir="ltr" /></FormField>
              <FormField label="Téléphone"><input type="tel" value={form.supportPhone} onChange={(e) => set("supportPhone", e.target.value)} style={inputStyle} dir="ltr" /></FormField>
              <FormField label="WhatsApp"><input type="tel" value={form.supportWhatsapp} onChange={(e) => set("supportWhatsapp", e.target.value)} style={inputStyle} dir="ltr" /></FormField>
            </Row>
            <p style={{ ...helpStyle, marginTop: 14 }}>Affichés aux clients dans « Mon compte » (« Besoin d’aide ? »). Les nouvelles inscriptions vous sont aussi signalées à cet email.</p>
          </Card>

          {formError ? <div style={{ marginBottom: 16 }}><InlineError>{formError}</InlineError></div> : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 20 }}>
            <Btn type="button" onClick={() => { setForm(formOf(data)); setFormError(null); }} disabled={saving}>Annuler les changements</Btn>
            <Btn type="submit" variant="primary" busy={saving}>Enregistrer</Btn>
          </div>

          <Card title="Connexions du serveur">
            <div style={{ marginTop: -9 }}>
              <State ok={!!data.googleConfigured} name="Continuer avec Google" on="Le bouton est affiché sur les pages de connexion et d’inscription." off="Définissez GOOGLE_CLIENT_ID sur le serveur de l’API (identifiant client OAuth « Application Web » de Google Cloud)." />
              <State ok={!!data.mailConfigured} name="Envoi d’emails" on="Code de vérification, mot de passe oublié et avis de suspension partent par email." off="Définissez SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et SMTP_FROM sur le serveur de l’API : sans cela, le code de vérification n’est pas envoyé." />
            </div>
          </Card>

          <Card title="Maintenance">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Btn type="button" onClick={() => run("catalog")} busy={maintenance === "catalog"}>Mettre à niveau le contenu de départ</Btn>
              <Btn type="button" onClick={() => run("mail-check")} busy={maintenance === "mail-check"}>Vérifier le serveur d’emails</Btn>
              <Btn type="button" onClick={() => run("mail-test")} busy={maintenance === "mail-test"} disabled={!data.mailConfigured}>M’envoyer un email de test</Btn>
            </div>
            <p style={{ ...helpStyle, marginTop: 12 }}>Contenu de départ installé : version {data.catalogVersion ?? 1}. La mise à niveau ajoute les nouveaux secteurs et modules ; ce que vous avez modifié n’est jamais écrasé.</p>
          </Card>
        </form>
      )}

      {/* Montées tout de suite : /auth/me (2FA) et /admin/security partent en même temps que /admin/settings. */}
      <div style={{ marginBottom: 16 }}>
        <TwoFactorCard language="fr" tone="page" recommended onChange={() => security.reload()} />
      </div>
      <Card title="Sécurité du serveur">
        <ServerSecurity report={security} />
      </Card>
    </Page>
  );
}
