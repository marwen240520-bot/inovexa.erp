// lib/api.ts
// LE client de l'API pour tout nouvel écran : adresse de l'API, jeton (ou cookie de session), JSON, messages d'erreur.
//
//   const clients = await api<Client[]>("/clients");
//   await api("/categories", { method: "POST", body: { name } });     // lève ApiError avec le message du serveur
//   await fetchFile("/documents/12/pdf", { open: true });               // PDF, Excel… protégés par la session
//
// Les appels passent par window.fetch, enveloppé une fois au démarrage (lib/apiCache.ts) : cache des lectures, cookie de
// session HttpOnly (credentials), renouvellement de session, comptes bloqués. Les anciens écrans qui appellent encore fetch()
// directement sont remplacés au fil des modifications (compteur suivi par scripts/quality-ratchet.mjs).
import { fetchWithRetry } from "@/lib/saas";
import { authHeader } from "@/lib/token";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");

/** Adresse complète d'une route de l'API : apiUrl("/clients") → https://api…/clients */
export const apiUrl = (path: string): string => `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type Query = Record<string, string | number | boolean | null | undefined>;
export const toQuery = (q?: Query) => {
  if (!q) return "";
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** Message lisible d'une réponse d'erreur de l'API (tableaux de validation aplatis). */
export function apiErrorMessage(data: unknown, status: number): string {
  const m = (data as { message?: unknown } | null)?.message;
  return Array.isArray(m) ? m.join(" · ") : (typeof m === "string" && m) || `Erreur ${status}`;
}

/**
 * Appel JSON authentifié. Lève ApiError avec le message du serveur. Session expirée : retour à la connexion.
 * `fresh` : lecture envoyée au serveur même si la même vient d'être reçue (bouton « Actualiser » : sans cela, le cache de 30 s
 * de lib/apiCache.ts renverrait les chiffres déjà affichés).
 */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; query?: Query; fresh?: boolean } = {}): Promise<T> {
  const method = opts.method || "GET";
  // Serveur qui redémarre (502/503/504) : la requête est rejouée après quelques secondes ; une lecture l'est aussi
  // après une coupure réseau. Une écriture interrompue n'est jamais rejouée (elle a peut-être été traitée).
  const res = await fetchWithRetry(`${apiUrl(path)}${toQuery(opts.query)}`, {
    method,
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    ...(opts.fresh ? { cache: "no-store" as const } : {}),
  }, method === "GET");
  if (!res) throw new ApiError("Impossible de joindre le serveur.", 0);
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.href = "/auth/login";
    throw new ApiError("Session expirée : reconnectez-vous.", 401);
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new ApiError(apiErrorMessage(data, res.status), res.status);
  return data as T;
}

/**
 * Envoie un fichier (formulaire multipart : photo de profil, pièce jointe…) avec la session ouverte. Le navigateur pose lui-même
 * l'en-tête Content-Type (avec sa frontière) : on ne le fixe pas. Une écriture interrompue n'est jamais rejouée.
 */
export async function apiForm<T = any>(path: string, form: FormData, method: "POST" | "PUT" = "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { method, headers: authHeader(), body: form });
  } catch {
    throw new ApiError("Impossible de joindre le serveur.", 0);
  }
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.href = "/auth/login";
    throw new ApiError("Session expirée : reconnectez-vous.", 401);
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new ApiError(apiErrorMessage(data, res.status), res.status);
  return data as T;
}

/** Télécharge (ou ouvre) un fichier protégé par la session : PDF, Excel… */
export async function fetchFile(path: string, opts: { query?: Query; filename?: string; open?: boolean } = {}) {
  const res = await fetch(`${apiUrl(path)}${toQuery(opts.query)}`, { headers: authHeader() });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { msg = apiErrorMessage(await res.json(), res.status); } catch { /* corps non JSON */ }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (opts.open) {
    window.open(url, "_blank", "noopener");
  } else {
    const disposition = res.headers.get("content-disposition") || "";
    const name = opts.filename || /filename="?([^";]+)"?/.exec(disposition)?.[1] || "export";
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
