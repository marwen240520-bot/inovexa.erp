"use client";
// app/auth/register/page.tsx — création d'un compte en libre-service.
//
// L'inscription ne demande plus que l'essentiel : l'adresse email, un mot de passe et l'acceptation des conditions — ou le compte
// Google. Nom et prénom, téléphone, langue, photo, société et secteur d'activité se renseignent juste après, dans l'assistant
// « Configurez votre compte » (/setup), avant d'ouvrir l'ERP. Inovexa ERP est GRATUIT et 100 % en ligne : aucun essai à durée
// limitée, aucune formule, aucun paiement.
// Rôle, modules et dates ne viennent jamais de ce formulaire : le serveur refuse tout champ qu'il n'attend pas.
import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AuthShell, {
  AuthField, AuthMessage, IconMail, PasswordField, SubmitButton, failed, isEmail, passwordChecks, useAuthTexts, type AuthProblem, type AuthUi,
} from "@/components/auth/AuthShell";
import { EditionNote } from "@/components/auth/EditionNote";
import { useLocalizedHref } from "@/components/site/useLocalizedHref";
import SocialSignIn, { PROVIDER_NAMES, type SocialCredential } from "@/components/auth/SocialSignIn";
import {
  clearPendingSocial, finishSignIn, markCodeSent, readPendingSocial, resumeSession, socialBody, type PendingSocial, type SignInResponse,
} from "@/lib/authFlow";
import { useSectorOptions } from "@/hooks/useSectorOptions";
import { publicPost } from "@/lib/saas";
import { fill } from "@/lib/saasTexts";
import { setupTextsFor } from "@/lib/setupTexts";

interface Form { email: string; password: string; acceptTerms: boolean }
type FieldKey = "email" | "password" | "acceptTerms";
type FieldErrors = Partial<Record<FieldKey, keyof AuthUi>>;

const EMPTY: Form = { email: "", password: "", acceptTerms: false };
/** Ordre des champs : le premier en erreur reçoit le curseur. */
const FIELD_ORDER: FieldKey[] = ["email", "password", "acceptTerms"];

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { language, tx, ui, explain } = useAuthTexts();
  const st = setupTextsFor(language);
  const to = useLocalizedHref();

  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<AuthProblem | null>(null);
  const [existing, setExisting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState<PendingSocial | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  // Session déjà ouverte : inutile de créer un second compte.
  useEffect(() => {
    let alive = true;
    void resumeSession().then((path) => {
      if (!alive) return;
      if (path) router.replace(path);
      else setChecking(false);
    });
    return () => { alive = false; };
  }, [router]);

  // Identité Google reçue sur la page de connexion, pour laquelle aucun compte n'existait encore.
  useEffect(() => {
    const stashed = readPendingSocial();
    if (stashed) {
      setPending(stashed);
      setForm((prev) => ({ ...prev, email: prev.email || stashed.email || "" }));
    }
  }, []);

  // Édition choisie sur le site (« ?sector=textile » : page Produits, accueil) : rappelée ici, et reprise par l'assistant de configuration.
  // Seul un secteur connu est gardé ; il se change à l'étape « Secteur » de l'assistant.
  const sectors = useSectorOptions(language);
  const sectorParam = (params.get("sector") || "").trim().toLowerCase();
  const edition = sectorParam ? sectors.find((s) => s.code === sectorParam) ?? null : null;

  const providerName = pending ? PROVIDER_NAMES[pending.provider] : "";

  const validate = (): FieldErrors => {
    const found: FieldErrors = {};
    if (!form.acceptTerms) found.acceptTerms = "termsRequired";
    if (pending) return found;
    if (!isEmail(form.email.trim())) found.email = "emailInvalid";
    if (!passwordChecks(form.password).ok) found.password = "passwordWeak";
    return found;
  };

  const showProblem = (value: AuthProblem) => {
    setProblem(value);
    // Le message est au-dessus du formulaire : on y ramène la vue.
    window.requestAnimationFrame(() => messageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const found = validate();
    setErrors(found);
    setExisting(false);
    const first = FIELD_ORDER.find((key) => found[key]);
    if (first) {
      setProblem({ kind: "ui", key: "fixFields" });
      document.getElementById(first === "acceptTerms" ? "rg-terms" : `rg-${first}`)?.focus();
      return;
    }
    setLoading(true);
    setProblem(null);

    if (pending) {
      const extra: Record<string, unknown> = { intent: "register", acceptTerms: true, language };
      if (edition) extra.sector = edition.code;
      const res = await publicPost(`/auth/${pending.provider}`, socialBody(pending.token, extra));
      if (res.ok && res.data?.access_token) {
        clearPendingSocial();
        router.push(finishSignIn(res.data as SignInResponse));
        return;
      }
      if (res.status === 401) {
        // Le jeton d'identité a expiré : la personne repasse par le bouton, ses saisies sont gardées.
        clearPendingSocial();
        setPending(null);
        showProblem({ kind: "ui", key: "socialExpired" });
      } else showProblem(failed(res));
      setLoading(false);
      return;
    }

    const body: Record<string, unknown> = { email: form.email.trim().toLowerCase(), password: form.password, acceptTerms: true, language };
    if (edition) body.sector = edition.code;
    const res = await publicPost("/auth/register", body);
    if (res.ok && res.data?.access_token) {
      // Un code de vérification vient de partir par email : s'il est exigé, finishSignIn mène à l'écran de saisie ;
      // sinon, il mène à l'assistant de configuration (le compte est « à configurer »).
      if ((res.data as SignInResponse).verification?.sent) markCodeSent();
      router.push(finishSignIn(res.data as SignInResponse));
      return;
    }
    if (res.status === 409) setExisting(true);
    showProblem(failed(res));
    setLoading(false);
  };

  /** Bouton Google : connexion si le compte existe, sinon l'identité est gardée pour finir l'inscription (acceptation des conditions). */
  const onSocial = async (credential: SocialCredential) => {
    if (loading) return;
    setLoading(true);
    setProblem(null);
    setExisting(false);
    const res = await publicPost(`/auth/${credential.provider}`, socialBody(credential.token, { intent: "login" }));
    if (res.ok && res.data?.access_token) {
      router.push(finishSignIn(res.data as SignInResponse));
      return;
    }
    if (res.status === 404 && res.data?.code === "ACCOUNT_NOT_FOUND") {
      const next: PendingSocial = { provider: credential.provider, token: credential.token, email: res.data.email ?? null, name: res.data.name ?? null, at: Date.now() };
      setPending(next);
      setErrors({});
      setForm((prev) => ({ ...prev, email: next.email || prev.email }));
      window.requestAnimationFrame(() => document.getElementById("rg-terms")?.focus());
    } else if (res.status === 401 && res.data?.requires2fa) {
      // Compte existant protégé par la double authentification : le code se saisit sur la page de connexion.
      showProblem({ kind: "ui", key: "googleTwoFactor" });
    } else showProblem(failed(res));
    setLoading(false);
  };

  const dropPending = () => {
    clearPendingSocial();
    setPending(null);
    setProblem(null);
  };

  const errorText = (key: FieldKey) => (errors[key] ? ui[errors[key] as keyof AuthUi] : undefined);

  if (checking) {
    return (
      <AuthShell title={tx.registerTitle} subtitle={ui.freeNote}>
        <p className="lg-status" role="status"><span className="lg-spinner" aria-hidden="true" />{ui.checking}</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={tx.registerTitle} subtitle={ui.freeNote}>
      {problem ? (
        <AuthMessage
          tone="error"
          boxRef={messageRef}
          action={existing ? <Link href={`/auth/login?email=${encodeURIComponent(form.email.trim().toLowerCase())}`} className="lg-link">{tx.signIn}</Link> : undefined}
        >
          {problem.kind === "ui" && problem.key === "socialExpired" ? fill(ui.socialExpired, { provider: providerName || "Google" }) : explain(problem)}
        </AuthMessage>
      ) : null}

      {edition ? <EditionNote code={edition.code} label={edition.label} language={language} /> : null}

      {pending ? (
        <AuthMessage tone="success" action={<button type="button" className="lg-linkbtn" onClick={dropPending} disabled={loading}>{ui.otherMethod}</button>}>
          {pending.email ? fill(ui.socialReady, { provider: providerName, email: pending.email }) : fill(ui.socialReadyNoEmail, { provider: providerName })}
        </AuthMessage>
      ) : (
        <SocialSignIn mode="register" onCredential={onSocial} disabled={loading} dividerPosition="after" />
      )}

      <form onSubmit={submit} noValidate>
        {pending ? null : (
          <>
            <AuthField id="rg-email" label={tx.email} icon={<IconMail />} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" autoCapitalize="none" inputMode="email" spellCheck={false} maxLength={190} placeholder={ui.emailPlaceholder} error={errorText("email")} required />
            <PasswordField id="rg-password" label={tx.password} value={form.password} onChange={(value) => set("password", value)} autoComplete="new-password" error={errorText("password")} rules disabled={loading} />
          </>
        )}

        <div className="lg-check">
          <input id="rg-terms" type="checkbox" checked={form.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} aria-invalid={errors.acceptTerms ? true : undefined} />
          <div>
            <label htmlFor="rg-terms">
              {tx.terms} <Link href={to("/terms")} target="_blank">{tx.termsLink}</Link> {tx.and} <Link href={to("/privacy")} target="_blank">{tx.privacyLink}</Link>.
            </label>
            {errors.acceptTerms ? <p className="lg-field-error">{errorText("acceptTerms")}</p> : null}
          </div>
        </div>

        <p className="lg-hint lg-hint-block" data-testid="register-next">{st.registerNext}</p>

        <SubmitButton
          label={pending ? fill(ui.continueWith, { provider: providerName }) : tx.start}
          loadingLabel={tx.starting}
          loading={loading}
        />
      </form>

      <div className="lg-links">
        <p>
          {tx.haveAccount}{" "}
          <Link href="/auth/login" className="lg-link">{tx.signIn}</Link>
        </p>
      </div>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
