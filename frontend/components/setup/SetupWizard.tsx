"use client";
// components/setup/SetupWizard.tsx
// Assistant « Configurez votre compte », affiché une seule fois après l'inscription (email ou Google), AVANT d'ouvrir l'ERP :
//   1. Profil   — photo, nom et prénom, téléphone, langue, pays et devise ;
//   2. Société  — nom, forme juridique, identifiant fiscal, adresse, ville ;
//   3. Secteur  — l'édition d'Inovexa ERP (logo + nom) qui règle les modules proposés ;
//   4. Modules  — les modules de l'ERP que la personne ouvre (ceux du secteur sont cochés d'avance), en groupes repliés.
// L'inscription ne demande plus que l'email, le mot de passe et les conditions : tout le reste se renseigne ici, et le serveur
// (POST /account/setup) enregistre profil, société, secteur et modules ensemble — ou rien du tout si une valeur est refusée.
// Le serveur décide seul de ce qui reste à faire (account.setupRequired) : cet écran ne fait que le montrer.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthShell, {
  AuthField, AuthMessage, IconBuilding, IconChevronDown, IconFile, IconHash, IconHome, IconPhone, IconPin, IconUser, SubmitButton,
  failed, useAuthTexts, type AuthProblem, type AuthUi,
} from "@/components/auth/AuthShell";
import { EditionChip, EditionPicker } from "@/components/auth/EditionPicker";
import ModulePicker from "@/components/modules/ModulePicker";
import AvatarPicker from "@/components/setup/AvatarPicker";
import FlagSelect, { type FlagOption } from "@/components/setup/FlagSelect";
import { SETUP_STYLES } from "@/components/setup/setupStyles";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSectorOptions } from "@/hooks/useSectorOptions";
import { ApiError, api } from "@/lib/api";
import { refreshCompanyProfile, resetCompanyProfile } from "@/lib/company-profile";
import { countryOptions, currencyOptions } from "@/lib/countries";
import { flagCodeForLanguage } from "@/lib/flags";
import { resumeSession } from "@/lib/authFlow";
import { moduleBlurb, moduleName, orderedSelection, pickerLayout, recommendedSelection, selectableModules } from "@/lib/modulePicker";
import { modulePickerTextsFor } from "@/lib/modulePickerTexts";
import { fill } from "@/lib/saasTexts";
import { SETUP_PAGE, applyModulesChange, getStoredUser, getToken, homeFor, updateStoredUser } from "@/lib/session";
import {
  DRAFT_KEY, LAST_STEP, LEGAL_FORMS, MODULES_STEP, SECTOR_STEP, SETUP_LANGS, buildSetupPayload, fieldId, firstErrorField, firstInvalidStep, initialSetupForm,
  isAbroad, isSetupLang, parseDraft, serializeDraft, validateStep, withCountry, withDefaultModules, withSector, type SetupErrors, type SetupForm, type SetupStep,
  type SetupView,
} from "@/lib/setup";
import { setupTextsFor } from "@/lib/setupTexts";

/** Réponse de POST /account/setup. */
interface SetupResult {
  success: boolean;
  user: { id: number; name: string; companyName: string | null; sector: string | null; modules: Record<string, boolean> | null; language: string | null };
}

/** Noms des langues, écrits dans leur propre langue (on reconnaît la sienne quelle que soit la langue affichée). */
const LANGUAGE_NAMES: Record<string, string> = { fr: "Français", en: "English", es: "Español" };

/** Choix du champ « Langue » : drapeau + nom de la langue écrit dans cette langue (français → France, anglais → Royaume-Uni, espagnol → Espagne). */
const LANGUAGE_CHOICES: FlagOption[] = SETUP_LANGS.map((code) => ({ value: code, label: LANGUAGE_NAMES[code], flag: flagCodeForLanguage(code), lang: code }));

type Phase = "loading" | "ready" | "failed" | "done";

interface SelectFieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  disabled?: boolean;
  autoComplete?: string;
  required?: boolean;
  empty?: boolean;
}

/** Liste déroulante au même style que les champs de saisie des écrans d'accès. */
function SelectField({ id, label, icon, value, onChange, children, error, hint, disabled, autoComplete, required, empty }: SelectFieldProps) {
  const describedBy = [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="lg-field">
      <label htmlFor={id} className="lg-label">{label}</label>
      <div className="lg-input-wrap">
        <span className="lg-input-icon">{icon}</span>
        <select
          id={id}
          className="lg-input lg-select"
          value={value}
          data-empty={empty ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        >
          {children}
        </select>
        <span className="lg-select-arrow"><IconChevronDown /></span>
      </div>
      {error ? <p id={`${id}-err`} className="lg-field-error">{error}</p> : null}
      {hint ? <p id={`${id}-hint`} className="lg-hint">{hint}</p> : null}
    </div>
  );
}

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export default function SetupWizard() {
  const router = useRouter();
  const { language, changeLanguage } = useLanguage();
  const { tx, ui, explain } = useAuthTexts();
  const st = setupTextsFor(language);
  const sectors = useSectorOptions(language);

  const [phase, setPhase] = useState<Phase>("loading");
  const [view, setView] = useState<SetupView | null>(null);
  const [form, setForm] = useState<SetupForm>(() => initialSetupForm(null, language));
  const [avatar, setAvatar] = useState<string | null>(null);
  const [step, setStep] = useState<SetupStep>(0);
  const [errors, setErrors] = useState<SetupErrors>({});
  const [problem, setProblem] = useState<AuthProblem | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  // Langue de l'écran, relue à la fin du chargement asynchrone ci-dessous (la référence est mise à jour hors du rendu).
  const languageRef = useRef(language);
  useEffect(() => { languageRef.current = language; }, [language]);

  const set = <K extends keyof SetupForm>(key: K, value: SetupForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  // Chargement : la session doit exister, le compte doit réellement avoir une configuration à faire (sinon : sa page d'accueil).
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!getToken()) { router.replace("/auth/login"); return; }
      const destination = await resumeSession();
      if (!alive) return;
      if (destination && destination !== SETUP_PAGE) { router.replace(destination); return; }
      if (!destination) { setPhase("failed"); return; }
      try {
        const loaded = await api<SetupView>("/account/setup");
        if (!alive) return;
        if (!loaded.required) { router.replace(homeFor(getStoredUser(), null)); return; }
        let draft: ReturnType<typeof parseDraft> = null;
        try { draft = parseDraft(sessionStorage.getItem(DRAFT_KEY), loaded.profile.email); } catch { /* stockage indisponible */ }
        // Langue : celle de l'écran en ce moment, même si le brouillon ou le serveur en gardent une autre.
        const start = draft?.form ?? initialSetupForm(loaded, languageRef.current);
        setView(loaded);
        setForm({ ...start, language: isSetupLang(languageRef.current) ? languageRef.current : start.language });
        setStep(draft?.step ?? 0);
        setAvatar(loaded.profile.avatarUrl);
        setPhase("ready");
      } catch {
        if (alive) setPhase("failed");
      }
    })();
    return () => { alive = false; };
  }, [router, attempt]);

  // La langue choisie dans le menu du haut et celle du formulaire restent la même (ajustement pendant le rendu, sans effet).
  const [shownLanguage, setShownLanguage] = useState(language);
  if (shownLanguage !== language) {
    setShownLanguage(language);
    if (isSetupLang(language)) setForm((prev) => (prev.language === language ? prev : { ...prev, language }));
  }

  // Brouillon : une page rechargée ne fait pas perdre la saisie (gardé dans l'onglet seulement, effacé à la fin).
  useEffect(() => {
    if (phase !== "ready" || !view) return;
    try { sessionStorage.setItem(DRAFT_KEY, serializeDraft(view.profile.email, step, form)); } catch { /* stockage indisponible */ }
  }, [phase, view, step, form]);

  const countries = useMemo(() => countryOptions(language), [language]);
  const countryChoices = useMemo<FlagOption[]>(() => countries.map((c) => ({ value: c.code, label: c.name, flag: c.code })), [countries]);
  const currencies = useMemo(() => currencyOptions(language), [language]);
  const abroad = isAbroad(form.countryCode);
  const chosen = sectors.find((s) => s.code === form.sector) || null;
  // Étape « Modules » : tant que la personne n'a rien changé, la sélection EST la liste conseillée du secteur (elle suit donc un changement de secteur).
  const everyModule = useMemo(() => selectableModules(), []);
  const pickerTexts = modulePickerTextsFor(language);
  const modulesLayout = useMemo(() => pickerLayout(everyModule, language), [everyModule, language]);
  const recommendedModules = useMemo(() => recommendedSelection(chosen?.modules, everyModule), [chosen, everyModule]);
  const pickedModules = useMemo(() => new Set(form.enabledModules ?? recommendedModules), [form.enabledModules, recommendedModules]);
  const errorText = (key: keyof SetupForm) => (errors[key] ? ui[errors[key] as keyof AuthUi] : undefined);

  const showProblem = (value: AuthProblem) => {
    setProblem(value);
    window.requestAnimationFrame(() => messageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  /** Montre les erreurs d'une étape et donne le curseur au premier champ concerné. */
  const reveal = (target: SetupStep, found: SetupErrors) => {
    setErrors(found);
    setProblem({ kind: "ui", key: "fixFields" });
    const first = firstErrorField(target, found);
    // Étape « secteur » : pas de champ de saisie, le message d'erreur suffit.
    if (first) window.requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
  };

  const goTo = (target: SetupStep) => {
    setStep(target);
    setProblem(null);
    window.requestAnimationFrame(() => heading.current?.focus());
  };

  /** Choix (ou retrait) de l'édition : les modules déjà cochés ne valaient que pour l'ancien secteur (voir withSector). */
  const chooseSector = (code: string) => {
    setForm((prev) => withSector(prev, code));
    if (errors.sector) setErrors((prev) => ({ ...prev, sector: undefined }));
  };

  const onLanguage = (code: string) => {
    if (!isSetupLang(code)) return;
    set("language", code);
    void changeLanguage(code);
  };

  const finish = (result: SetupResult) => {
    // Ce que le navigateur garde de la session : nom affiché, société, secteur et modules ouverts (le serveur reste seul juge de l'accès).
    updateStoredUser({ name: result.user.name, companyName: result.user.companyName, sector: result.user.sector ?? null });
    applyModulesChange(result.user.modules ?? {}, result.user.sector ?? null);
    // Pays, devise et TVA viennent d'être réglés : le profil de la société est relu.
    resetCompanyProfile();
    void refreshCompanyProfile();
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignoré */ }
    router.replace("/dashboard");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || phase !== "ready") return;
    if (step < LAST_STEP) {
      const found = validateStep(step, form);
      if (Object.keys(found).length) { reveal(step, found); return; }
      goTo((step + 1) as SetupStep);
      return;
    }
    // Dernière étape : tout est revérifié, et l'on revient à la première étape en erreur.
    const bad = firstInvalidStep(form);
    if (bad) {
      setStep(bad.step);
      reveal(bad.step, bad.errors);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      // Ce qui s'affichait à l'étape « Modules » est exactement ce qui est envoyé (la liste conseillée si rien n'a été changé).
      const result = await api<SetupResult>("/account/setup", { method: "POST", body: buildSetupPayload(withDefaultModules(form, chosen?.modules)) });
      finish(result);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 409) { setPhase("done"); setSaving(false); return; }
      showProblem(failed({ status, message: err instanceof Error ? err.message : "" }));
      setSaving(false);
    }
  };

  const shellProps = { title: st.pageTitle, subtitle: st.pageSubtitle };

  if (phase === "loading") {
    return (
      <AuthShell {...shellProps} wide>
        <p className="lg-status" role="status"><span className="lg-spinner" aria-hidden="true" />{ui.loading}</p>
      </AuthShell>
    );
  }

  if (phase === "failed") {
    return (
      <AuthShell {...shellProps} wide>
        <AuthMessage tone="error" action={<button type="button" className="lg-linkbtn" onClick={() => { setPhase("loading"); setAttempt((n) => n + 1); }}>{ui.retry}</button>}>
          {st.loadFailed}
        </AuthMessage>
      </AuthShell>
    );
  }

  if (phase === "done") {
    return (
      <AuthShell {...shellProps} wide>
        <style>{SETUP_STYLES}</style>
        <AuthMessage tone="info">{st.alreadyDone}</AuthMessage>
        <button type="button" className="lg-btn" onClick={() => router.replace("/dashboard")}>{st.openErp}</button>
      </AuthShell>
    );
  }

  const phoneHint = abroad ? tx.phoneHintAbroad : tx.phoneHint;
  const taxHint = abroad ? undefined : "1234567X/A/M/000";

  return (
    <AuthShell {...shellProps} wide={step !== SECTOR_STEP} xwide={step === SECTOR_STEP}>
      <style>{SETUP_STYLES}</style>
      <form className="su-root" onSubmit={submit} noValidate aria-label={st.pageTitle}>
        <div className="su-progress">
          <p className="su-stepof" aria-live="polite">{fill(st.stepOf, { n: step + 1, total: LAST_STEP + 1 })}</p>
          <ol className="su-steps">
            {st.stepNames.map((label, index) => (
              <li key={label} aria-current={index === step ? "step" : undefined} data-done={index < step ? true : undefined}>
                <span className="su-dot">{index < step ? <IconCheck /> : index + 1}</span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </div>

        {problem ? <AuthMessage tone="error" boxRef={messageRef}>{explain(problem)}</AuthMessage> : null}

        {step === 0 ? (
          <>
            <div className="su-head">
              <h2 ref={heading} tabIndex={-1}>{st.profileTitle}</h2>
              <p>{st.profileLead}</p>
            </div>
            <AvatarPicker name={form.name} url={avatar} texts={st} disabled={saving} onChange={setAvatar} />
            <div className="lg-cols">
              <AuthField id={fieldId("name")} label={st.fullName} icon={<IconUser />} value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={120} error={errorText("name")} required />
              <AuthField id={fieldId("phone")} label={tx.phone} icon={<IconPhone />} type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" inputMode="tel" maxLength={30} hint={phoneHint} error={errorText("phone")} required />
            </div>
            <div className="lg-cols">
              <FlagSelect id={fieldId("language")} label={st.languageLabel} icon={<IconFile />} value={form.language} options={LANGUAGE_CHOICES} onChange={onLanguage} hint={st.languageHint} disabled={saving} />
              <FlagSelect id={fieldId("countryCode")} label={st.countryLabel} icon={<IconPin />} value={form.countryCode} options={countryChoices} onChange={(code) => { setForm((prev) => withCountry(prev, code)); setErrors((prev) => ({ ...prev, currency: undefined, phone: undefined, taxId: undefined })); }} hint={st.countryHint} disabled={saving} />
            </div>
            {abroad ? (
              <SelectField id={fieldId("currency")} label={tx.currency} icon={<IconHash />} value={form.currency} onChange={(code) => set("currency", code)} hint={tx.currencyHint} error={errorText("currency")} disabled={saving} required empty={form.currency === ""}>
                <option value="" disabled>{tx.chooseCurrency}</option>
                {currencies.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </SelectField>
            ) : (
              <div className="lg-field">
                <span className="lg-label" id="su-currency-label">{tx.currency}</span>
                <div className="lg-input-wrap">
                  <span className="lg-input-icon"><IconHash /></span>
                  <div className="su-fixed" role="note" aria-labelledby="su-currency-label su-currency-fixed" data-testid="setup-currency-fixed">
                    <span id="su-currency-fixed">{currencies.find((c) => c.code === "TND")?.name ?? "TND"}</span>
                  </div>
                </div>
                <p className="lg-hint">{st.currencyFixed}</p>
              </div>
            )}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <div className="su-head">
              <h2 ref={heading} tabIndex={-1}>{st.companyTitle}</h2>
              <p>{st.companyLead}</p>
            </div>
            <AuthField id={fieldId("companyName")} label={tx.company} icon={<IconBuilding />} value={form.companyName} onChange={(e) => set("companyName", e.target.value)} autoComplete="organization" maxLength={160} error={errorText("companyName")} required />
            <div className="lg-cols">
              <SelectField id={fieldId("legalForm")} label={tx.legalForm} icon={<IconFile />} value={form.legalForm} onChange={(value) => set("legalForm", value)} disabled={saving} empty={form.legalForm === ""}>
                <option value="">—</option>
                {LEGAL_FORMS.map((value) => <option key={value} value={value}>{value}</option>)}
              </SelectField>
              <AuthField id={fieldId("taxId")} label={abroad ? tx.taxIdAbroad : tx.taxId} icon={<IconHash />} value={form.taxId} onChange={(e) => set("taxId", e.target.value)} maxLength={40} placeholder={taxHint} error={errorText("taxId")} />
            </div>
            <div className="lg-cols">
              <AuthField id={fieldId("address")} label={tx.address} icon={<IconHome />} value={form.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" maxLength={300} />
              <AuthField id={fieldId("city")} label={tx.city} icon={<IconPin />} value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" maxLength={80} />
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div className="su-head">
              <h2 ref={heading} tabIndex={-1}>{st.sectorTitle}</h2>
              <p>{st.sectorLead}</p>
            </div>
            {form.sector ? (
              <EditionChip code={form.sector} label={chosen?.label ?? form.sector} language={language} coreModules={chosen?.modules ?? []} disabled={saving} onChange={() => chooseSector("")} />
            ) : (
              <EditionPicker options={sectors} language={language} onPick={(code) => { chooseSector(code); setProblem(null); }} />
            )}
          </>
        ) : null}

        {step === MODULES_STEP ? (
          <>
            <div className="su-head">
              <h2 ref={heading} tabIndex={-1}>{st.modulesTitle}</h2>
              <p>{st.modulesLead}</p>
            </div>
            <p className="su-core" data-testid="setup-core-modules"><strong>{st.coreLabel}</strong> {st.coreModules}</p>
            <div className="su-quick" role="group" aria-label={st.modulesTitle}>
              <button type="button" className="su-pill" data-testid="setup-pick-recommended" onClick={() => set("enabledModules", recommendedModules)} disabled={saving}>
                {fill(st.pickRecommended, { sector: chosen?.label ?? form.sector })}
              </button>
              <button type="button" className="su-pill" data-testid="setup-pick-all" onClick={() => set("enabledModules", everyModule)} disabled={saving}>{st.pickAll}</button>
              <button type="button" className="su-pill" data-testid="setup-pick-none" onClick={() => set("enabledModules", [])} disabled={saving}>{st.pickNone}</button>
            </div>
            <p className="su-count" role="status" aria-live="polite" data-testid="setup-modules-count">{fill(st.modulesCount, { n: pickedModules.size, total: everyModule.length })}</p>
            <ModulePicker
              idPrefix="su-mod"
              skin="auth"
              layout={modulesLayout}
              selected={pickedModules}
              recommended={new Set(recommendedModules)}
              disabled={saving}
              labelOf={(key) => moduleName(key, form.sector, language)}
              descOf={(key) => moduleBlurb(key, language)}
              texts={pickerTexts}
              onChange={(next) => set("enabledModules", orderedSelection(next, everyModule))}
            />
            {pickedModules.size === 0 ? <AuthMessage tone="info">{st.modulesNone}</AuthMessage> : null}
            <p className="lg-hint">{st.modulesLater}</p>
          </>
        ) : null}

        <div className="su-actions">
          {step > 0 ? (
            <button type="button" className="lg-btn-ghost" onClick={() => goTo((step - 1) as SetupStep)} disabled={saving}>{st.back}</button>
          ) : null}
          {step === LAST_STEP ? (
            <SubmitButton label={st.finish} loadingLabel={st.finishing} loading={saving} />
          ) : step === SECTOR_STEP && !form.sector ? null : (
            <SubmitButton label={st.next} loadingLabel={st.next} loading={false} />
          )}
        </div>
      </form>
    </AuthShell>
  );
}
