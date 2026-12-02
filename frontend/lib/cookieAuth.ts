// lib/cookieAuth.ts
// Session par cookie HttpOnly (voir backend/src/common/security/session-cookie.ts).
//
// Activée par NEXT_PUBLIC_AUTH_COOKIE=true (au moment du build) ET AUTH_COOKIE=true côté API. Quand elle est active :
//  • le vrai jeton vit dans un cookie que JavaScript ne peut pas lire (plus de copie volable dans localStorage si
//    AUTH_TOKEN_IN_BODY=false côté API) ;
//  • le navigateur garde seulement une valeur factice (COOKIE_SENTINEL) pour que les écrans sachent « une session existe » ;
//  • chaque appel vers l'API part avec credentials: "include" pour que le cookie soit envoyé.
// Désactivée (par défaut) : rien ne change, le jeton reste dans localStorage comme avant.

export const COOKIE_AUTH = process.env.NEXT_PUBLIC_AUTH_COOKIE === "true";
/** Renouvellement automatique de la session (cookie de rafraîchissement) : NEXT_PUBLIC_AUTH_REFRESH=true ET session par cookie. */
export const REFRESH_AUTH = COOKIE_AUTH && process.env.NEXT_PUBLIC_AUTH_REFRESH === "true";
/** Valeur sans valeur secrète mise à la place du jeton quand la vraie session est dans le cookie. */
export const COOKIE_SENTINEL = "cookie-session";
export const SESSION_COOKIE = "inovexa_session";

/** Options de requête vers l'API : envoie le cookie de session quand la session par cookie est active. */
export function withCredentials(init?: RequestInit): RequestInit | undefined {
  if (!COOKIE_AUTH) return init;
  return { ...(init || {}), credentials: "include" };
}

/** Valeur d'un cookie dans un en-tête « Cookie ». */
export function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()) || null; } catch { return null; }
    }
  }
  return null;
}

/**
 * En-tête « Authorization » à utiliser côté SERVEUR Next.js (route de l'assistant) : si le navigateur n'a envoyé que la valeur
 * factice, le vrai jeton est repris du cookie de session (envoyé au serveur Next quand AUTH_COOKIE_DOMAIN couvre le site).
 * Sans cookie, la valeur factice est écartée : la route répond « session manquante » plutôt que d'appeler l'API pour rien.
 */
export function effectiveAuthorization(authorization: string | null, cookieHeader: string | null): string | null {
  const m = authorization ? /^\s*Bearer\s+(\S+)\s*$/i.exec(authorization) : null;
  if (m && m[1] !== COOKIE_SENTINEL) return authorization;
  const fromCookie = readCookie(cookieHeader, SESSION_COOKIE);
  if (fromCookie) return `Bearer ${fromCookie}`;
  return m && m[1] === COOKIE_SENTINEL ? null : authorization;
}

/** Ferme la session côté serveur (efface le cookie HttpOnly, que JavaScript ne peut pas supprimer). Sans effet hors mode cookie. */
export function serverLogout(apiBase: string): void {
  if (!COOKIE_AUTH || typeof fetch === "undefined" || !apiBase) return;
  try {
    void fetch(apiBase.replace(/\/+$/, "") + "/auth/logout", { method: "POST", credentials: "include", keepalive: true }).catch(() => {});
  } catch { /* ignoré */ }
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * Enveloppe un fetch : sur 401, renouvelle la session UNE fois (POST /auth/refresh, partagé entre tous les appels simultanés)
 * puis rejoue la requête. Si le renouvellement échoue, la réponse 401 d'origine est rendue telle quelle (la page redirige vers la
 * connexion comme avant). Jamais pour /auth/login, /auth/refresh, /auth/logout ; jamais pour une requête dont le corps est un flux
 * (non rejouable). 409 « renouvellement en cours » (un autre onglet vient de le faire) : une nouvelle tentative après un court délai.
 */
export function createRefreshingFetch(raw: FetchLike, apiBase: string, enabled: boolean = REFRESH_AUTH): FetchLike {
  if (!enabled) return raw;
  const base = apiBase.replace(/\/+$/, "");
  let inflight: Promise<boolean> | null = null;

  const refresh = (): Promise<boolean> => {
    if (!inflight) {
      inflight = (async () => {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await raw(base + "/auth/refresh", { method: "POST", credentials: "include" });
            if (res.ok) return true;
            if (res.status !== 409) return false;
          } catch { return false; }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
        return false;
      })().finally(() => { inflight = null; });
    }
    return inflight;
  };

  return async function refreshingFetch(input, init) {
    const res = await raw(input, init);
    if (res.status !== 401) return res;
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
    if (/\/auth\/(login|refresh|logout|register|google)(\?|$)/.test(url)) return res;
    if (typeof Request !== "undefined" && input instanceof Request) return res;
    const body = init?.body;
    if (body && typeof ReadableStream !== "undefined" && body instanceof ReadableStream) return res;
    if (!(await refresh())) return res;
    return raw(input, init);
  };
}
