import { describe, expect, it } from "vitest";
import { COOKIE_SENTINEL, effectiveAuthorization, readCookie } from "../lib/cookieAuth";

const jwt = "aaa.bbb.ccc";
const cookie = `theme=dark; inovexa_session=${encodeURIComponent(jwt)}; other=1`;

describe("readCookie", () => {
  it("lit un cookie parmi d'autres, et renvoie null s'il manque", () => {
    expect(readCookie(cookie, "inovexa_session")).toBe(jwt);
    expect(readCookie(cookie, "absent")).toBeNull();
    expect(readCookie(null, "x")).toBeNull();
  });
  it("ne plante pas sur une valeur mal encodée", () => {
    expect(readCookie("inovexa_session=%E0%A4%A", "inovexa_session")).toBeNull();
  });
});

describe("effectiveAuthorization (route de l'assistant)", () => {
  it("un vrai jeton Bearer est conservé tel quel", () => {
    expect(effectiveAuthorization("Bearer real.jwt.token", cookie)).toBe("Bearer real.jwt.token");
  });
  it("la valeur factice est remplacée par le jeton du cookie", () => {
    expect(effectiveAuthorization(`Bearer ${COOKIE_SENTINEL}`, cookie)).toBe(`Bearer ${jwt}`);
  });
  it("valeur factice sans cookie : aucune autorisation (la route répond « session manquante »)", () => {
    expect(effectiveAuthorization(`Bearer ${COOKIE_SENTINEL}`, null)).toBeNull();
    expect(effectiveAuthorization(`Bearer ${COOKIE_SENTINEL}`, "theme=dark")).toBeNull();
  });
  it("pas d'en-tête : le cookie sert quand même", () => {
    expect(effectiveAuthorization(null, cookie)).toBe(`Bearer ${jwt}`);
    expect(effectiveAuthorization(null, null)).toBeNull();
  });
});

import { createRefreshingFetch } from "../lib/cookieAuth";

describe("createRefreshingFetch", () => {
  const API = "https://api.exemple.tn";
  const json = (status: number) => new Response("{}", { status });
  const make = (script: Record<string, number[]>) => {
    const calls: string[] = [];
    const raw = async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      const queue = script[url.replace(API, "")] || [200];
      const status = queue.length > 1 ? queue.shift()! : queue[0];
      return json(status);
    };
    return { raw: raw as typeof fetch, calls };
  };

  it("désactivé : renvoie le fetch d'origine", () => {
    const { raw } = make({});
    expect(createRefreshingFetch(raw, API, false)).toBe(raw);
  });
  it("401 puis renouvellement réussi : la requête est rejouée et réussit", async () => {
    const { raw, calls } = make({ "/clients": [401, 200], "/auth/refresh": [200] });
    const res = await createRefreshingFetch(raw, API, true)(API + "/clients");
    expect(res.status).toBe(200);
    expect(calls).toEqual([API + "/clients", API + "/auth/refresh", API + "/clients"]);
  });
  it("renouvellement refusé : la réponse 401 d'origine est rendue, sans boucle", async () => {
    const { raw, calls } = make({ "/clients": [401], "/auth/refresh": [401] });
    const res = await createRefreshingFetch(raw, API, true)(API + "/clients");
    expect(res.status).toBe(401);
    expect(calls.filter((c) => c.endsWith("/auth/refresh"))).toHaveLength(1);
    expect(calls.filter((c) => c.endsWith("/clients"))).toHaveLength(1);
  });
  it("10 requêtes simultanées en 401 : un seul renouvellement", async () => {
    const { raw, calls } = make({ "/a": [401, 200], "/auth/refresh": [200] });
    const f = createRefreshingFetch(raw, API, true);
    const out = await Promise.all(Array.from({ length: 10 }, () => f(API + "/a")));
    expect(calls.filter((c) => c.endsWith("/auth/refresh"))).toHaveLength(1);
    expect(out.every((r) => r.status === 200 || r.status === 401)).toBe(true);
  });
  it("jamais pour la connexion ni le renouvellement lui-même", async () => {
    const { raw, calls } = make({ "/auth/login": [401], "/auth/refresh": [401] });
    const f = createRefreshingFetch(raw, API, true);
    expect((await f(API + "/auth/login")).status).toBe(401);
    expect(calls).toEqual([API + "/auth/login"]);
  });
  it("409 (autre onglet) : nouvelle tentative, puis succès", async () => {
    const { raw, calls } = make({ "/x": [401, 200], "/auth/refresh": [409, 200] });
    const res = await createRefreshingFetch(raw, API, true)(API + "/x");
    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.endsWith("/auth/refresh"))).toHaveLength(2);
  });
});

import { COOKIE_AUTH, SESSION_COOKIE_HEADER, adoptCookieSession, withCredentials } from "../lib/cookieAuth";

describe("session par cookie : active par défaut, passage automatique au cookie seul", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  };

  it("active sans réglage : chaque appel de l'API envoie le cookie", () => {
    expect(COOKIE_AUTH).toBe(true);
    expect(withCredentials({ method: "GET" })).toEqual({ method: "GET", credentials: "include" });
  });

  it("l'API confirme le cookie : la copie lisible du jeton est remplacée par la valeur factice", () => {
    const store = memory();
    (globalThis as unknown as { localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> }).localStorage = store;
    store.setItem("token", "aaa.bbb.ccc");
    expect(SESSION_COOKIE_HEADER).toBe("x-session-cookie");
    expect(adoptCookieSession("active")).toBe(true);
    expect(store.getItem("token")).toBe(COOKIE_SENTINEL);
    expect(adoptCookieSession("active")).toBe(false); // déjà fait
  });

  it("sans confirmation (API sur un autre site), le jeton reste : la session continue de fonctionner", () => {
    const store = memory();
    (globalThis as unknown as { localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> }).localStorage = store;
    store.setItem("token", "aaa.bbb.ccc");
    expect(adoptCookieSession(null)).toBe(false);
    expect(adoptCookieSession("autre")).toBe(false);
    expect(store.getItem("token")).toBe("aaa.bbb.ccc");
    store.removeItem("token");
    expect(adoptCookieSession("active")).toBe(false); // personne de connecté : rien à remplacer
    expect(store.getItem("token")).toBeNull();
  });
});
