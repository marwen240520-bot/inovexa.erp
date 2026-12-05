"use client";
// components/account/AccountScreen.tsx
// Écran « Mon compte » : état du compte, « ERP gratuit · 100 % en ligne », secteur et modules, aide.
// Inovexa ERP est GRATUIT : aucun essai à durée limitée, aucune formule, aucun paiement, aucun reçu.
//
// Il sert deux pages :
//   • /account            — hors de l'ERP, quand l'accès est fermé (compte suspendu ou fermé par l'administrateur) ;
//   • /dashboard/modules  — dans l'ERP : modules et secteur, choisis par le client lui-même (tous gratuits).
// Le navigateur ne décide de rien : l'état vient de GET /account, relu régulièrement tant que l'accès est fermé.
import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/components/erp/kit";
import { VerifyEmailLink } from "@/components/account/AccountBar";
import ModulesCard from "@/components/account/ModulesCard";
import LanguageMenu from "@/components/ui/LanguageMenu";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import { invalidateApiCache } from "@/lib/apiCache";
import { FREE_INCLUDED, SECTORS, pick } from "@/lib/catalog";
import { useOnlineTexts } from "@/lib/onlineTexts";
import { formatPhone, type AccountView } from "@/lib/saas";
import { fill, useSaasTexts } from "@/lib/saasTexts";
import { ACCOUNT_PAGE, clearSession, getStoredUser, getToken, homeFor, isPlatformAdmin } from "@/lib/session";

/** Tant que l'accès est fermé, l'état est relu régulièrement : la réouverture apparaît seule. */
const POLL_MS = 45_000;

type Flash = { tone: "ok" | "err"; text: string } | null;

const normalize = (s: string) => s.replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

// ───────────── Icônes ─────────────

const ico = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const IconCheck = () => <svg {...ico} width={15} height={15} strokeWidth={2.6}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const IconAlert = () => <svg {...ico} width={20} height={20}><path d="M12 3.5l9.5 16.5h-19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>;
const IconLock = () => <svg {...ico} width={20} height={20}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const IconRefresh = () => <svg {...ico} width={15} height={15}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>;
const IconGift = () => <svg {...ico} width={22} height={22}><rect x="3" y="8" width="18" height="5" rx="1.2" /><path d="M5 13v7h14v-7M12 8v12" /><path d="M12 8S10.5 4 8 4a2 2 0 0 0 0 4h4zM12 8s1.5-4 4-4a2 2 0 0 1 0 4h-4z" /></svg>;

const STATUS_TONE: Record<string, string> = { ACTIVE: "green", SUSPENDED: "red", CANCELLED: "gray" };

// ───────────── Écran ─────────────

export default function AccountScreen({ standalone = false }: { standalone?: boolean }) {
  const tx = useSaasTexts();
  const o = useOnlineTexts();
  const t = tx.account;
  const { language } = useLanguage();

  const [view, setView] = useState<AccountView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);

  const alive = useRef(true);
  const wasBlocked = useRef<boolean | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setFlash({ tone, text });
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), tone === "err" ? 9000 : 5000);
  }, []);

  /** Message d'une erreur d'API dans la langue de l'écran (les messages du serveur sont en français). */
  const errorText = useCallback((error: unknown): string => {
    const raw = error instanceof Error ? error.message : "";
    const key = normalize(raw);
    const known = t.serverMessages[key] || o.messages[key];
    if (known) return known;
    if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) return tx.auth.serverError;
    return raw || tx.auth.serverError;
  }, [t, o, tx]);

  const load = useCallback(async (quiet = false) => {
    if (!getToken()) { window.location.replace("/auth/login"); return; }
    // Un administrateur de la plateforme ou un transporteur n'a pas de compte client.
    const user = getStoredUser();
    if (user && (isPlatformAdmin(user.role) || user.role === "transporteur")) { window.location.replace(homeFor(user)); return; }
    if (!quiet) setLoading(true);
    // Les lectures gardées 30 s en mémoire dateraient d'avant une réactivation : on repart du serveur.
    invalidateApiCache(false);
    try {
      const data = await api<AccountView>("/account");
      if (!alive.current) return;
      setView(data);
      setLoadError(null);
    } catch (e) {
      if (alive.current && !quiet) setLoadError(errorText(e));
    } finally {
      if (alive.current && !quiet) setLoading(false);
    }
  }, [errorText]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      window.clearTimeout(flashTimer.current);
    };
    // Chargement initial uniquement : un changement de langue ne relance pas l'appel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const account = view?.account ?? null;
  const blocked = !!account?.blocked;
  const canManage = !!view?.canManage;

  // Relecture automatique tant que l'accès est fermé : la réouverture s'affiche d'elle-même.
  useEffect(() => {
    if (!blocked) return;
    const tick = () => { if (document.visibilityState === "visible") void load(true); };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [blocked, load]);

  // L'accès vient d'être rouvert (réactivation par l'administrateur) : on le dit.
  useEffect(() => {
    if (!account) return;
    if (wasBlocked.current === true && !account.blocked) notify(t.activeNow);
    wasBlocked.current = account.blocked;
  }, [account, t.activeNow, notify]);

  // Adresse email pas encore vérifiée : écran de saisie du code. Dans l'ERP, un compte qui vient d'être fermé n'a plus
  // rien à y faire : on l'emmène sur la page hors ERP.
  useEffect(() => {
    if (account?.blocked && account.reason === "EMAIL_NOT_VERIFIED") window.location.replace("/auth/verify-email");
    else if (!standalone && blocked) window.location.replace(ACCOUNT_PAGE);
  }, [standalone, blocked, account]);

  const refresh = async () => {
    setRefreshing(true);
    await load(true);
    if (alive.current) { setRefreshing(false); notify(t.refreshed); }
  };

  const logout = () => {
    clearSession();
    // Rechargement complet voulu : rien de la session fermée ne doit rester en mémoire dans l'onglet.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/auth/login");
  };

  // ───────────── Rendu ─────────────

  const top = standalone ? (
    <header className="sub-top">
      <Link href="/" className="sub-brand" aria-label="Inovexa ERP">
        <img src="/images/logo.png" alt="" width={40} height={40} />
        <span lang="en" dir="ltr">INOVEXA <em>ERP</em></span>
      </Link>
      <div className="sub-top-right">
        <ThemeToggle size={38} />
        <LanguageMenu />
        <button type="button" className="sub-btn sub-btn-ghost" onClick={logout}>{t.logout}</button>
      </div>
    </header>
  ) : null;

  const shell = (children: React.ReactNode) => (
    <div className={"sub-root" + (standalone ? " sub-standalone" : "")}>
      {top}
      <div className="sub-wrap">{children}</div>
      <style dangerouslySetInnerHTML={{ __html: ACCOUNT_CSS }} />
    </div>
  );

  if (loading && !view) {
    return shell(<p className="sub-loading" role="status"><span className="sub-spinner" aria-hidden="true" />{`${t.title}…`}</p>);
  }
  if (!view || !account) {
    return shell(
      <div className="sub-alert sub-alert-red" role="alert">
        <IconAlert />
        <div>
          <strong>{t.loadError}</strong>
          {loadError ? <p>{loadError}</p> : null}
          <div className="sub-alert-actions">
            <button type="button" className="sub-btn sub-btn-primary" onClick={() => void load()}>{t.retry}</button>
            <button type="button" className="sub-btn sub-btn-ghost" onClick={logout}>{t.logout}</button>
          </div>
        </div>
      </div>,
    );
  }

  const sector = SECTORS.find((s) => s.code === account.sector);
  const showVerify = !account.emailVerified && canManage && view.emailEnabled !== false;
  const support = view.support;
  const whatsappDigits = (support.whatsapp || "").replace(/\D/g, "");
  const hasSupport = !!(support.email || support.phone || whatsappDigits);

  return shell(
    <>
      {flash ? (
        <div className={"sub-flash sub-flash-" + flash.tone} role={flash.tone === "err" ? "alert" : "status"} onClick={() => setFlash(null)}>{flash.text}</div>
      ) : null}

      <div className="sub-head">
        <div>
          <h1>{blocked ? t.blockedTitle : standalone ? t.title : t.modulesTitle}</h1>
          <p>{standalone ? t.subtitle : t.modulesHint}</p>
          <p className="sub-company">
            <strong>{view.company.name || "—"}</strong>
            <span aria-hidden="true"> · </span>
            <bdi>{view.company.email}</bdi>
          </p>
        </div>
        <div className="sub-head-actions">
          <button type="button" className="sub-btn sub-btn-ghost" onClick={refresh} disabled={refreshing} aria-busy={refreshing}>
            <IconRefresh />{t.refresh}
          </button>
          {standalone && !blocked ? <a href="/dashboard" className="sub-btn sub-btn-primary">{t.openErp}</a> : null}
        </div>
      </div>

      {blocked ? (
        <div className={"sub-alert " + (account.reason === "SUSPENDED" ? "sub-alert-red" : "sub-alert-amber")} role="alert">
          <IconLock />
          <div>
            {/* Le motif dit déjà que les données sont conservées ; la phrase générale ne sert que s'il manque. */}
            <strong>{account.reason ? tx.reason[account.reason] : t.dataSafe}</strong>
          </div>
        </div>
      ) : standalone ? (
        <div className="sub-alert sub-alert-green" role="status">
          <IconCheck />
          <div><strong>{t.activeNow}</strong></div>
        </div>
      ) : null}

      {/* ───── ERP gratuit · 100 % en ligne ───── */}
      <section className="sub-free" aria-label={t.freeTitle}>
        <span className="sub-free-ico"><IconGift /></span>
        <div>
          <h2>{t.freeTitle}</h2>
          <p>{t.freeText}</p>
          <ul className="sub-free-list">
            {FREE_INCLUDED.map((item) => <li key={item.fr}><IconCheck />{pick(item, language)}</li>)}
          </ul>
        </div>
      </section>

      {/* ───── État du compte ───── */}
      <section className="sub-facts" aria-label={t.state}>
        <div className="sub-fact">
          <span className="sub-fact-label">{t.state}</span>
          <span className={"sub-pill sub-tone-" + (STATUS_TONE[account.status] || "gray")}>{tx.status[account.status] ?? account.status}</span>
          {sector ? <span className="sub-fact-sub">{t.sectorLabel} : {pick(sector.name, language)}</span> : null}
        </div>
        <div className="sub-fact">
          <span className="sub-fact-label">{t.plan}</span>
          <span className="sub-fact-value">{t.planFree}</span>
        </div>
        <div className="sub-fact">
          <span className="sub-fact-label">{t.users}</span>
          <span className="sub-fact-value">{fill(t.usersUnlimited, { n: view.users.used })}</span>
        </div>
      </section>

      {showVerify ? (
        <div className="sub-note">
          <span>{tx.bar.verifyEmail}</span>
          <VerifyEmailLink />
        </div>
      ) : null}

      {/* ───── Secteur et modules : choisis par le client (dans l'ERP seulement) ───── */}
      {!standalone && !blocked ? <ModulesCard canManage={canManage} notify={notify} errorText={errorText} /> : null}

      {/* ───── Aide ───── */}
      <section className="sub-help" aria-label={t.helpTitle}>
        <strong>{t.helpTitle}</strong>
        {hasSupport ? (
          <>
            {support.email ? <a href={`mailto:${support.email}`}><bdi>{support.email}</bdi></a> : null}
            {support.phone ? <a href={`tel:${support.phone.replace(/\s/g, "")}`}><bdi dir="ltr">{formatPhone(support.phone)}</bdi></a> : null}
            {whatsappDigits ? <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer">{t.whatsapp} <bdi dir="ltr">{formatPhone(support.whatsapp)}</bdi></a> : null}
          </>
        ) : <span>{t.noSupport}</span>}
      </section>
    </>,
  );
}

const ACCOUNT_CSS = `
.sub-root { color: var(--theme-text); font-family: var(--font-poppins), system-ui, sans-serif; }
.sub-standalone { min-height: 100vh; background: var(--theme-background); }
.sub-wrap { max-width: 1120px; margin: 0 auto; padding: clamp(14px, 3vw, 28px); padding-bottom: 96px; }
.sub-standalone .sub-wrap { padding-top: clamp(18px, 3vw, 32px); }

.sub-top { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 62px; padding: 8px clamp(14px, 4vw, 40px); background: var(--theme-surface); border-bottom: 1px solid var(--theme-border); }
.sub-brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--theme-text); font-family: var(--font-orbitron), var(--font-poppins), sans-serif; font-weight: 800; letter-spacing: 1.5px; font-size: 16px; }
.sub-brand img { width: 46px; height: 39px; object-fit: contain; }
.sub-brand em { font-style: normal; color: var(--theme-primary, #6d4aff); font-size: .72em; letter-spacing: 3px; }
.sub-top-right { display: flex; align-items: center; gap: 8px; }

.sub-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
.sub-head h1 { margin: 0; font-size: clamp(21px, 3vw, 28px); font-weight: 800; letter-spacing: -.01em; }
.sub-head p { margin: 4px 0 0; color: var(--theme-text-secondary); font-size: 14px; }
.sub-head .sub-company { color: var(--theme-text); font-size: 13.5px; margin-top: 8px; }
.sub-head-actions { display: flex; flex-wrap: wrap; gap: 8px; }

.sub-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 8px 16px; border-radius: 10px; border: 1px solid transparent; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; text-decoration: none; white-space: nowrap; transition: filter .15s, background .15s, border-color .15s; }
.sub-btn:disabled { opacity: .55; cursor: not-allowed; }
.sub-btn-primary { background: var(--theme-primary, #4f46e5); color: #fff; }
.sub-btn-primary:hover:not(:disabled) { filter: brightness(1.08); }
.sub-btn-ghost { background: transparent; color: var(--theme-text); border-color: var(--theme-border); }
.sub-btn-ghost:hover:not(:disabled) { background: var(--theme-surface-hover); }

.sub-flash { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 3000; max-width: min(92vw, 640px); padding: 11px 18px; border-radius: 12px; color: #fff; font-size: 14px; font-weight: 600; box-shadow: 0 10px 30px rgba(0, 0, 0, .25); cursor: pointer; }
.sub-flash-ok { background: #059669; }
.sub-flash-err { background: #dc2626; }

.sub-alert { display: flex; gap: 14px; align-items: flex-start; padding: 16px 18px; margin-bottom: 16px; border-radius: 14px; border: 1px solid; font-size: 14px; line-height: 1.55; }
.sub-alert > svg { flex-shrink: 0; margin-top: 2px; }
.sub-alert strong { display: block; font-size: 15px; }
.sub-alert p { margin: 4px 0 0; }
.sub-alert-amber { background: rgba(245, 158, 11, .11); border-color: rgba(245, 158, 11, .5); }
.sub-alert-amber > svg { color: #b45309; }
.sub-alert-red { background: rgba(239, 68, 68, .09); border-color: rgba(239, 68, 68, .45); }
.sub-alert-red > svg { color: #dc2626; }
.sub-alert-green { background: rgba(16, 185, 129, .1); border-color: rgba(16, 185, 129, .45); align-items: center; }
.sub-alert-green > svg { color: #059669; margin-top: 0; }
.sub-alert-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.sub-muted { color: var(--theme-text-secondary); font-size: 13.5px; line-height: 1.55; margin: 0; }
.sub-small { font-size: 12.5px; }

/* Fond opaque sous la teinte : le dégradé ne se voit que sur le contour (texte toujours lisible). */
.sub-free { display: flex; gap: 16px; align-items: flex-start; margin-bottom: 16px; padding: clamp(16px, 2.4vw, 22px); border-radius: 16px; border: 1.5px solid transparent; background: linear-gradient(120deg, rgba(var(--theme-primary-rgb, 79, 70, 229), .07), rgba(16, 185, 129, .07)) padding-box, linear-gradient(var(--theme-surface), var(--theme-surface)) padding-box, linear-gradient(90deg, #6a54e7, #e659b0, #fdba69) border-box; }
.sub-free h2 { margin: 0; font-size: 18px; font-weight: 800; }
.sub-free p { margin: 4px 0 0; color: var(--theme-text-secondary); font-size: 14px; line-height: 1.55; }
.sub-free-ico { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 46px; height: 46px; border-radius: 13px; background: linear-gradient(140deg, #6D28D9, #A21CAF); color: #fff; }
.sub-free-list { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 6px 18px; font-size: 13.5px; font-weight: 600; }
.sub-free-list li { display: flex; gap: 8px; align-items: center; }
.sub-free-list svg { flex-shrink: 0; color: #059669; }

.sub-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
.sub-fact { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 14px 16px; background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 14px; min-width: 0; }
.sub-fact-label { font-size: 12px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; color: var(--theme-text-secondary); }
.sub-fact-value { font-size: 17px; font-weight: 800; overflow-wrap: anywhere; }
.sub-fact-sub { font-size: 12.5px; color: var(--theme-text-secondary); }

.sub-pill { display: inline-flex; align-items: center; padding: 3px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 800; white-space: nowrap; }
.sub-tone-green { background: rgba(16, 185, 129, .16); color: #047857; }
.sub-tone-red { background: rgba(239, 68, 68, .15); color: #dc2626; }
.sub-tone-gray { background: rgba(107, 114, 128, .18); color: var(--theme-text-secondary); }

.sub-note { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 10px 16px; margin-bottom: 16px; border-radius: 12px; background: var(--theme-surface); border: 1px dashed var(--theme-border); font-size: 13.5px; }

.sub-card { background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 16px; margin-bottom: 16px; padding: clamp(16px, 2.4vw, 24px); scroll-margin-top: 84px; }
.sub-card-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.sub-card-head h2 { margin: 0; font-size: 17px; font-weight: 800; }
.sub-empty { margin: 0; padding: 18px; text-align: center; color: var(--theme-text-secondary); font-size: 14px; background: var(--theme-surface-hover); border-radius: 12px; }
.sub-chip { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; background: rgba(16, 185, 129, .16); color: #047857; font-size: 11.5px; font-weight: 800; white-space: nowrap; }
.sub-tip { margin: 0; padding: 10px 14px; border-radius: 10px; background: rgba(var(--theme-primary-rgb, 79, 70, 229), .08); border: 1px solid rgba(var(--theme-primary-rgb, 79, 70, 229), .25); font-size: 13.5px; line-height: 1.5; }

.sub-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; margin-bottom: 4px; }
.sub-field label { font-size: 13px; font-weight: 700; }
.sub-field-hint { margin: 0; font-size: 12px; color: var(--theme-text-secondary); }
.sub-sector { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 16px; margin-bottom: 14px; }
.sub-sector .sub-field { flex: 1 1 260px; max-width: 420px; }
.sub-field select { width: 100%; min-height: 42px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--theme-border-hover, var(--theme-border)); background: var(--theme-surface); color: var(--theme-text); font: inherit; font-size: 14px; outline: none; }
.sub-field select:focus { border-color: var(--theme-primary, #4f46e5); box-shadow: 0 0 0 3px rgba(var(--theme-primary-rgb, 79, 70, 229), .16); }
.sub-sector-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; }
.sub-mod-group { border: none; margin: 0 0 14px; padding: 0; min-width: 0; }
.sub-mod-group legend { padding: 0; margin-bottom: 8px; font-size: 12px; font-weight: 800; letter-spacing: .03em; text-transform: uppercase; color: var(--theme-text-secondary); }
.sub-mod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; }
.sub-mod { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 11px; border: 1.5px solid var(--theme-border); background: var(--theme-surface); cursor: pointer; min-width: 0; }
.sub-mod input { width: 17px; height: 17px; margin-top: 2px; flex-shrink: 0; accent-color: var(--theme-primary, #4f46e5); cursor: pointer; }
.sub-mod.is-on { border-color: rgba(var(--theme-primary-rgb, 79, 70, 229), .55); background: rgba(var(--theme-primary-rgb, 79, 70, 229), .06); }
.sub-mod:has(input:focus-visible) { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.sub-mod-ico { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex-shrink: 0; border-radius: 9px; color: var(--theme-primary, #4f46e5); background: rgba(var(--theme-primary-rgb, 79, 70, 229), .09); }
.sub-mod-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sub-mod-name { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 14px; font-weight: 700; }
.sub-mod-desc { font-size: 12.5px; line-height: 1.45; color: var(--theme-text-secondary); }
.sub-mod-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 4px; }

.sub-help { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; margin-bottom: 16px; padding: 12px 18px; border-radius: 14px; border: 1px dashed var(--theme-border); background: var(--theme-surface); font-size: 13.5px; }
.sub-help a { color: var(--theme-primary, #4f46e5); font-weight: 700; text-decoration: none; overflow-wrap: anywhere; }
.sub-help a:hover { text-decoration: underline; }

.sub-loading { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 60px 0; color: var(--theme-text-secondary); font-size: 14px; }
.sub-spinner { width: 20px; height: 20px; border-radius: 50%; border: 2.5px solid var(--theme-border); border-top-color: var(--theme-primary, #4f46e5); animation: sub-spin .8s linear infinite; }
@keyframes sub-spin { to { transform: rotate(360deg); } }

@media (max-width: 520px) {
  .sub-top { flex-wrap: wrap; }
  .sub-head-actions { width: 100%; }
  .sub-head-actions .sub-btn { flex: 1; }
  .sub-free { flex-direction: column; }
}
@media (prefers-reduced-motion: reduce) {
  .sub-spinner { animation: none; }
}
`;
