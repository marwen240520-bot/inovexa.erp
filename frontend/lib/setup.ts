// lib/setup.ts
// Logique PURE de l'assistant « Configurez votre compte » (profil → société → secteur → modules) : valeurs de départ, contrôles de chaque
// étape, corps de la requête et brouillon gardé le temps de la saisie. Aucun accès au navigateur ni à React : testée par tests/setup.test.ts.
//
// Le serveur (POST /account/setup) refait tous ces contrôles et n'écrit rien tant que l'un d'eux échoue : ceux d'ici ne servent
// qu'à guider la saisie et à montrer l'erreur à côté du bon champ.
import { defaultCurrencyFor } from "@/lib/countries";
import { isValidPhone, isValidTaxId } from "@/lib/fieldChecks";
import { orderedSelection, recommendedSelection, selectableModules } from "@/lib/modulePicker";

export const SETUP_LANGS = ["fr", "en", "es"] as const;
export type SetupLang = (typeof SETUP_LANGS)[number];
export const isSetupLang = (value: unknown): value is SetupLang => typeof value === "string" && (SETUP_LANGS as readonly string[]).includes(value);

/** Les quatre étapes, dans l'ordre : 0 profil, 1 société, 2 secteur, 3 modules. */
export const SETUP_STEPS = ["profile", "company", "sector", "modules"] as const;
export type SetupStep = 0 | 1 | 2 | 3;
export const SECTOR_STEP: SetupStep = 2;
export const MODULES_STEP: SetupStep = 3;
export const LAST_STEP: SetupStep = 3;

export const LEGAL_FORMS = ["SARL", "SUARL", "SA", "SAS", "Personne physique", "Association", "Autre"] as const;

/** Réponse de GET /account/setup. */
export interface SetupView {
  required: boolean;
  completedAt: string | null;
  profile: { name: string; email: string; phone: string; language: string; avatarUrl: string | null; signupSource: string | null };
  company: { name: string; legalForm: string; taxId: string; address: string; city: string; countryCode: string; currency: string };
  sector: string | null;
}

/** Ce que la personne saisit pendant l'assistant. */
export interface SetupForm {
  name: string;
  phone: string;
  language: SetupLang;
  countryCode: string;
  currency: string;
  companyName: string;
  legalForm: string;
  taxId: string;
  address: string;
  city: string;
  sector: string;
  /**
   * Modules choisis à l'étape « Modules » (clés, sans les modules de base qui sont toujours ouverts). `null` = la personne n'est pas encore
   * passée par l'étape : on lui propose alors les modules conseillés pour son secteur (voir withDefaultModules).
   */
  enabledModules: string[] | null;
}

/** Clés des textes d'erreur (components/auth/AuthShell.tsx → AuthUi). */
export type SetupErrorKey =
  | "nameRequired" | "phoneInvalid" | "phoneInvalidAbroad" | "currencyRequired"
  | "companyRequired" | "taxIdInvalid" | "taxIdInvalidAbroad" | "sectorRequired";
export type SetupErrors = Partial<Record<keyof SetupForm, SetupErrorKey>>;

/** Champs de chaque étape (l'ordre sert à donner le curseur au premier champ en erreur). */
export const STEP_FIELDS: Record<SetupStep, ReadonlyArray<keyof SetupForm>> = {
  0: ["name", "phone", "language", "countryCode", "currency"],
  1: ["companyName", "legalForm", "taxId", "address", "city"],
  2: ["sector"],
  3: ["enabledModules"],
};

export const isAbroad = (countryCode: string) => countryCode !== "TN";

/** Devise proposée pour un pays : le dinar pour la Tunisie, sinon la devise usuelle du pays (à confirmer par la personne). */
export const currencyForCountry = (countryCode: string): string => (countryCode === "TN" ? "TND" : defaultCurrencyFor(countryCode) || "");

/**
 * Valeurs de départ : ce que le serveur sait déjà (nom provisoire tiré de l'email, nom Google, secteur d'un lien « Créer mon compte »…)
 * et la langue de l'écran — celle que la personne voit en ce moment, qui peut avoir changé depuis l'inscription.
 */
export function initialSetupForm(view: SetupView | null, uiLanguage: string): SetupForm {
  const country = (view?.company.countryCode || "TN").toUpperCase();
  const language: SetupLang = isSetupLang(uiLanguage) ? uiLanguage : isSetupLang(view?.profile.language) ? (view!.profile.language as SetupLang) : "fr";
  return {
    name: view?.profile.name ?? "",
    phone: view?.profile.phone ?? "",
    language,
    countryCode: country,
    currency: country === "TN" ? "TND" : view?.company.currency || currencyForCountry(country),
    companyName: view?.company.name ?? "",
    legalForm: view?.company.legalForm ?? "",
    taxId: view?.company.taxId ?? "",
    address: view?.company.address ?? "",
    city: view?.company.city ?? "",
    sector: view?.sector ?? "",
    enabledModules: null,
  };
}

/** Changement de pays : la devise suit (dinar pour la Tunisie ; ailleurs celle du pays, à confirmer). */
export function withCountry(form: SetupForm, countryCode: string): SetupForm {
  return { ...form, countryCode, currency: currencyForCountry(countryCode) };
}

/** Hors Tunisie, le numéro s'écrit avec son indicatif : 8 chiffres ne se lisent plus comme un numéro tunisien. */
export function phoneAccepted(value: string, countryCode: string): boolean {
  return isValidPhone(value) && (!isAbroad(countryCode) || /^(\+|00)/.test(value.trim()));
}

export function validateStep(step: SetupStep, form: SetupForm): SetupErrors {
  const found: SetupErrors = {};
  const abroad = isAbroad(form.countryCode);
  if (step === 0) {
    if (form.name.trim().length < 2) found.name = "nameRequired";
    if (!phoneAccepted(form.phone, form.countryCode)) found.phone = abroad ? "phoneInvalidAbroad" : "phoneInvalid";
    if (abroad && !form.currency) found.currency = "currencyRequired";
  } else if (step === 1) {
    if (form.companyName.trim().length < 2) found.companyName = "companyRequired";
    if (!isValidTaxId(form.taxId, form.countryCode)) found.taxId = abroad ? "taxIdInvalidAbroad" : "taxIdInvalid";
  } else if (step === 2) {
    if (!form.sector) found.sector = "sectorRequired";
  }
  // Étape 3 (modules) : aucune erreur possible — ne choisir aucun module est permis (seuls les modules de base restent ouverts).
  return found;
}

/** Première étape (dans l'ordre) qui comporte une erreur, avec ses erreurs — null si tout est valable. */
export function firstInvalidStep(form: SetupForm): { step: SetupStep; errors: SetupErrors } | null {
  for (const step of [0, 1, 2, 3] as const) {
    const errors = validateStep(step, form);
    if (Object.keys(errors).length) return { step, errors };
  }
  return null;
}

/** Choix d'un secteur : les modules déjà cochés ne valent que pour le secteur d'avant, on repart des modules conseillés du nouveau. */
export function withSector(form: SetupForm, sector: string): SetupForm {
  return sector === form.sector ? form : { ...form, sector, enabledModules: null };
}

/**
 * Arrivée sur l'étape « Modules » : si rien n'est encore choisi, les modules conseillés pour le secteur sont cochés d'avance (la personne
 * décoche ce dont elle n'a pas besoin). Un choix déjà fait n'est jamais écrasé. `sectorModules` = modules du secteur renvoyés par le serveur.
 */
export function withDefaultModules(form: SetupForm, sectorModules: readonly string[] | null | undefined): SetupForm {
  if (form.enabledModules) return form;
  return { ...form, enabledModules: recommendedSelection(sectorModules, selectableModules()) };
}

/** Premier champ (dans l'ordre de l'étape) en erreur. */
export function firstErrorField(step: SetupStep, errors: SetupErrors): keyof SetupForm | null {
  return STEP_FIELDS[step].find((key) => errors[key]) ?? null;
}

/** Identifiant HTML d'un champ de l'assistant (pour lui donner le curseur). */
export const fieldId = (key: keyof SetupForm) => `su-${key}`;

/** Corps de POST /account/setup : textes nettoyés, champs facultatifs omis quand ils sont vides. */
export function buildSetupPayload(form: SetupForm): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: form.name.trim(),
    phone: form.phone.trim(),
    language: form.language,
    countryCode: form.countryCode,
    currency: form.currency,
    companyName: form.companyName.trim(),
    sector: form.sector,
  };
  // Modules choisis (liste vide = le strict minimum). Sans choix, le serveur ouvre les modules conseillés du secteur (comportement d'avant l'étape).
  if (form.enabledModules) body.enabledModules = orderedSelection(form.enabledModules, selectableModules());
  for (const key of ["legalForm", "taxId", "address", "city"] as const) {
    const value = form[key].trim();
    if (value) body[key] = value;
  }
  return body;
}

/** Initiales pour la pastille de la photo : deux lettres au plus, en majuscules. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const letters = parts.length === 1 ? Array.from(parts[0]).slice(0, 2) : [Array.from(parts[0])[0], Array.from(parts[parts.length - 1])[0]];
  return letters.join("").toLocaleUpperCase();
}

// ───────────── Photo de profil ─────────────

export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

/** Le fichier choisi est-il utilisable ? (le serveur vérifie le contenu réel de l'image ; ici on évite un envoi voué à l'échec). */
export function avatarProblem(file: { type: string; size: number }): "badType" | "tooBig" | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) return "badType";
  if (file.size > AVATAR_MAX_BYTES) return "tooBig";
  return null;
}

// ───────────── Brouillon ─────────────

export const DRAFT_KEY = "inovexa_setup_draft";

interface Draft { email: string; step: SetupStep; form: SetupForm }

/** Sérialise le brouillon (gardé le temps de l'onglet, jamais plus : sessionStorage). */
export function serializeDraft(email: string, step: SetupStep, form: SetupForm): string {
  const draft: Draft = { email: email.toLowerCase(), step, form };
  return JSON.stringify(draft);
}

/**
 * Relit un brouillon, seulement s'il appartient bien à ce compte (même adresse) et que chaque champ a la bonne forme.
 * Toute valeur inattendue → null : on repart des valeurs du serveur.
 */
export function parseDraft(raw: string | null, email: string): { step: SetupStep; form: SetupForm } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Draft> | null;
    if (!value || typeof value !== "object" || typeof value.email !== "string" || value.email !== email.toLowerCase()) return null;
    const form = value.form as Partial<SetupForm> | undefined;
    if (!form || typeof form !== "object") return null;
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : null);
    const name = text(form.name, 120), phone = text(form.phone, 40), countryCode = text(form.countryCode, 2), currency = text(form.currency, 3);
    const companyName = text(form.companyName, 160), legalForm = text(form.legalForm, 60), taxId = text(form.taxId, 40);
    const address = text(form.address, 300), city = text(form.city, 80), sector = text(form.sector, 60);
    if ([name, phone, countryCode, currency, companyName, legalForm, taxId, address, city, sector].some((v) => v === null)) return null;
    if (!isSetupLang(form.language)) return null;
    // Brouillon d'avant l'étape « Modules » : pas de liste (on repart des modules conseillés) ; une liste de forme inattendue est ignorée.
    const modules = Array.isArray(form.enabledModules) && form.enabledModules.every((m) => typeof m === "string")
      ? orderedSelection(form.enabledModules, selectableModules())
      : null;
    const step = value.step === 1 || value.step === 2 || value.step === 3 ? value.step : 0;
    return {
      step,
      form: {
        name: name!, phone: phone!, language: form.language, countryCode: countryCode!.toUpperCase(), currency: currency!.toUpperCase(),
        companyName: companyName!, legalForm: legalForm!, taxId: taxId!, address: address!, city: city!, sector: sector!, enabledModules: modules,
      },
    };
  } catch {
    return null;
  }
}
