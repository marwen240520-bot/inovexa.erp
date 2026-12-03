"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { CLIENT_MODULES, getCachedModules, isModuleEnabled, navLabel } from "@/components/Sidebar";
import { formatMoney, useCompanyProfile } from "@/lib/company-profile";
import { moduleMenuById, pickLabel, visiblePages } from "@/lib/moduleNav";
import { useOnboardingTexts } from "@/lib/onboardingTexts";
import { GUIDE_ORDER, guideAvailable, guideHref } from "@/components/onboarding/shared";
import { getToken } from "@/lib/token";

type SearchType =
  | "pages" | "guides"
  | "clients" | "suppliers" | "products" | "categories" | "invoices"
  | "sales" | "purchases" | "orders" | "employees" | "shipments";

interface Hit {
  type: SearchType;
  id: number;
  title: string;
  href?: string;
  subtitle: string;
  path: string;
}

const API = process.env.NEXT_PUBLIC_API_URL;

/** Module (menu) correspondant à chaque type de résultat : on masque les modules non activés pour le client */
const MODULE_OF: Record<SearchType, string> = {
  pages: "dashboard",
  guides: "dashboard",
  clients: "clients", suppliers: "suppliers", products: "products", categories: "categories",
  invoices: "invoices", sales: "sales", purchases: "purchases", orders: "orders", employees: "hr", shipments: "logistics",
};

const TEXTS: Record<string, any> = {
  fr: {
    micNetwork: "Service de reconnaissance vocale injoignable : vérifiez la connexion internet", micNoSpeech: "Rien entendu : réessayez en parlant plus près du micro", micNoDevice: "Aucun micro détecté sur cet appareil", micOther: "Reconnaissance vocale indisponible sur ce navigateur",
    voice: "Recherche vocale", listening: "À l’écoute… parlez maintenant", micDenied: "Micro refusé : autorisez-le dans le navigateur",
    placeholder: "Rechercher dans votre espace…",
    hint: "Pages, guides, clients, produits, factures, ventes, employés…",
    searching: "Recherche en cours…",
    none: "Aucun résultat pour",
    tooShort: "Saisissez au moins 2 caractères",
    error: "La recherche a échoué. Réessayez.",
    errAuth: "Session expirée : reconnectez-vous pour rechercher.",
    errNetwork: "Impossible de joindre le serveur. Vérifiez votre connexion internet.",
    clear: "Effacer la recherche",
    groups: { pages: "Pages", guides: "Guides", clients: "Clients", suppliers: "Fournisseurs", products: "Produits", categories: "Catégories", invoices: "Factures", sales: "Ventes", purchases: "Achats", orders: "Commandes", employees: "Employés", shipments: "Expéditions" },
  },
  en: {
    micNetwork: "Speech service unreachable: check your internet connection", micNoSpeech: "Nothing heard: try again closer to the microphone", micNoDevice: "No microphone found on this device", micOther: "Voice recognition is unavailable in this browser",
    voice: "Voice search", listening: "Listening… speak now", micDenied: "Microphone blocked: allow it in your browser",
    placeholder: "Search your workspace…",
    hint: "Pages, guides, clients, products, invoices, sales, employees…",
    searching: "Searching…",
    none: "No results for",
    tooShort: "Type at least 2 characters",
    error: "Search failed. Please try again.",
    errAuth: "Session expired: please sign in again to search.",
    errNetwork: "Cannot reach the server. Check your internet connection.",
    clear: "Clear search",
    groups: { pages: "Pages", guides: "Guides", clients: "Clients", suppliers: "Suppliers", products: "Products", categories: "Categories", invoices: "Invoices", sales: "Sales", purchases: "Purchases", orders: "Orders", employees: "Employees", shipments: "Shipments" },
  },
  es: {
    micNetwork: "Servicio de voz no disponible: compruebe la conexión a internet", micNoSpeech: "No se oyó nada: inténtelo de nuevo más cerca del micrófono", micNoDevice: "No se detectó ningún micrófono", micOther: "El reconocimiento de voz no está disponible en este navegador",
    voice: "Búsqueda por voz", listening: "Escuchando… hable ahora", micDenied: "Micrófono bloqueado: permítalo en el navegador",
    placeholder: "Buscar en su espacio…",
    hint: "Páginas, guías, clientes, productos, facturas, ventas, empleados…",
    searching: "Buscando…",
    none: "Sin resultados para",
    tooShort: "Escriba al menos 2 caracteres",
    error: "La búsqueda falló. Inténtelo de nuevo.",
    errAuth: "Sesión caducada: vuelva a iniciar sesión para buscar.",
    errNetwork: "No se puede conectar con el servidor. Compruebe su conexión.",
    clear: "Borrar búsqueda",
    groups: { pages: "Páginas", guides: "Guías", clients: "Clientes", suppliers: "Proveedores", products: "Productos", categories: "Categorías", invoices: "Facturas", sales: "Ventas", purchases: "Compras", orders: "Pedidos", employees: "Empleados", shipments: "Envíos" },
  },
};

/** Recherche de secours : utilise les listes que les pages chargent déjà (clients, factures, produits…) */
const LOCAL_SOURCES: Record<SearchType, {
  url: string; path: string; fields: string[];
  title: (r: any) => string; subtitle: (r: any) => string;
  /** Lien direct vers la fiche (sinon la page de liste, filtrée sur le terme). */
  href?: (r: any) => string | null;
}> = (() => {
  // Montant dans la devise de la société (dinar, euro, dollar…), lue au moment de l'affichage.
  const money = (n: any) => formatMoney(n);
  const join = (...p: any[]) => p.filter((x) => x !== null && x !== undefined && String(x).trim() !== "").join(" · ");
  return {
    clients: { url: "clients", path: "/dashboard/clients", fields: ["name", "email", "phone", "address"], title: (r) => r.name, subtitle: (r) => join(r.email, r.phone) },
    suppliers: { url: "suppliers", path: "/dashboard/suppliers", fields: ["name", "contact", "email", "phone", "address"], title: (r) => r.name, subtitle: (r) => join(r.contact, r.email, r.phone) },
    products: { url: "products", path: "/dashboard/products", fields: ["name", "sku"], title: (r) => r.name, subtitle: (r) => join(r.sku && `SKU ${r.sku}`, money(r.price), `stock ${r.quantity ?? 0}`) },
    categories: { url: "categories", path: "/dashboard/categories", fields: ["name", "description"], title: (r) => r.name, subtitle: (r) => join(r.description) },
    invoices: { url: "invoices", path: "/dashboard/documents", href: (r) => (r.documentId ? `/dashboard/documents/${r.documentId}` : null), fields: ["reference", "operationNumber", "clientName", "supplierName", "description"], title: (r) => r.reference || r.operationNumber, subtitle: (r) => join(r.clientName || r.supplierName, money(r.amount), r.status) },
    sales: { url: "sales", path: "/dashboard/sales", fields: ["productName", "clientName"], title: (r) => r.productName || `Vente #${r.id}`, subtitle: (r) => join(r.clientName, money(r.total), r.status) },
    purchases: { url: "purchases", path: "/dashboard/purchases", fields: ["productName", "supplierName"], title: (r) => r.productName || `Achat #${r.id}`, subtitle: (r) => join(r.supplierName, money(r.total), r.status) },
    orders: { url: "orders", path: "/dashboard/orders", fields: ["productName", "clientName"], title: (r) => r.productName || `Commande #${r.id}`, subtitle: (r) => join(r.clientName, money(r.total), r.status) },
    employees: { url: "employees", path: "/dashboard/hr", fields: ["name", "email", "position", "department", "phone"], title: (r) => r.name, subtitle: (r) => join(r.position, r.department, r.email) },
    shipments: { url: "", path: "/dashboard/logistics", fields: [], title: () => "", subtitle: () => "" },
    // Les pages sont cherchées dans le menu (voir pageHits), pas dans les données.
    pages: { url: "", path: "/dashboard", fields: [], title: () => "", subtitle: () => "" },
    // Les guides pas à pas sont cherchés dans leurs textes (voir guideHits).
    guides: { url: "", path: "/dashboard/guides", fields: [], title: () => "", subtitle: () => "" },
  };
})();

const normalizeText = (v: any) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let localCache: { at: number; token: string | null; data: Partial<Record<SearchType, any[]>> } | null = null;

async function loadLocalLists(token: string | null, signal: AbortSignal): Promise<Partial<Record<SearchType, any[]>>> {
  if (localCache && localCache.token === token && Date.now() - localCache.at < 60_000) return localCache.data;
  const types = (Object.keys(LOCAL_SOURCES) as SearchType[]).filter((t) => LOCAL_SOURCES[t].url);
  const settled = await Promise.allSettled(
    types.map(async (t) => {
      const res = await fetch(`${API}/${LOCAL_SOURCES[t].url}`, { headers: { Authorization: `Bearer ${token}` }, signal });
      if (!res.ok) throw new Error(String(res.status));
      const json = await res.json();
      return [t, Array.isArray(json) ? json : []] as const;
    }),
  );
  const data: Partial<Record<SearchType, any[]>> = {};
  let ok = 0;
  settled.forEach((r) => { if (r.status === "fulfilled") { data[r.value[0]] = r.value[1]; ok++; } });
  if (ok === 0) throw new Error("local-unavailable");
  localCache = { at: Date.now(), token, data };
  return data;
}

function searchLocalLists(data: Partial<Record<SearchType, any[]>>, query: string, limit = 5): Hit[] {
  const q = normalizeText(query);
  const hits: Hit[] = [];
  (Object.keys(LOCAL_SOURCES) as SearchType[]).forEach((type) => {
    const src = LOCAL_SOURCES[type];
    (data[type] || [])
      .filter((r) => src.fields.some((f) => normalizeText(r?.[f]).includes(q)))
      .slice(0, limit)
      .forEach((r) => hits.push({ type, id: r.id, title: String(src.title(r) ?? ""), subtitle: String(src.subtitle(r) ?? ""), path: src.path, href: src.href?.(r) || undefined }));
  });
  return hits;
}

const GROUP_ORDER: SearchType[] = ["pages", "guides", "clients", "suppliers", "products", "invoices", "sales", "purchases", "orders", "employees", "shipments", "categories"];

const GROUP_COLOR: Record<SearchType, string> = {
  pages: "#4f46e5",
  guides: "#7c3aed",
  clients: "#6366f1", suppliers: "#0ea5e9", products: "#f59e0b", categories: "#a855f7", invoices: "#10b981",
  sales: "#22c55e", purchases: "#ef4444", orders: "#f97316", employees: "#ec4899", shipments: "#14b8a6",
};

const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
  </svg>
);

/** Met en évidence la partie recherchée */
function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark style={{ background: "rgba(250, 204, 21, 0.45)", color: "inherit", borderRadius: 3, padding: "0 1px" }}>{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

export default function GlobalSearch({ isMobile = false }: { isMobile?: boolean }) {
  const router = useRouter();
  const { language, locale, t: translate } = useLanguage();
  const t = TEXTS[language] || TEXTS.fr;
  const { features } = useCompanyProfile();
  const onboardingTexts = useOnboardingTexts();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hits, setHits] = useState<Hit[]>([]);
  const [searched, setSearched] = useState("");
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Recherche vocale (Web Speech API : Chrome, Edge, Safari ; absente de Firefox → bouton masqué)
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  useEffect(() => {
    const w = window as any;
    setVoiceSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { try { recognitionRef.current?.abort(); } catch { /* ignoré */ } };
  }, []);
  const toggleVoice = () => {
    if (listening) { try { recognitionRef.current?.stop(); } catch { /* ignoré */ } return; }
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) return;
    const rec = new Recognition();
    rec.lang = locale;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) text += e.results[i][0].transcript;
      const spoken = text.trim().replace(/[.!?]+$/, "");
      setQuery(spoken);
      setOpen(true);
    };
    rec.onerror = (e: any) => {
      setListening(false);
      const code = String(e?.error || "");
      const msg: Record<string, string | null> = {
        "not-allowed": t.micDenied, "service-not-allowed": t.micDenied, network: t.micNetwork, "no-speech": t.micNoSpeech,
        "audio-capture": t.micNoDevice, aborted: null,
      };
      setVoiceError(code in msg ? msg[code] : t.micOther);
    };
    rec.onend = () => { setListening(false); inputRef.current?.focus(); };
    recognitionRef.current = rec;
    setVoiceError(null);
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  const abortRef = useRef<AbortController | null>(null);

  const trimmed = query.trim();

  // Pages du menu (Ctrl K mène directement à une page) : modules du compte et pages de chaque module (lib/moduleNav.ts),
  // dans la langue de l'interface. Trouvées tout de suite, sans attendre la recherche dans les données.
  const pageHits = useMemo<Hit[]>(() => {
    if (trimmed.length < 2) return [];
    const q = normalizeText(trimmed);
    const modules = getCachedModules();
    let sector: string | null = null;
    try { sector = JSON.parse(localStorage.getItem("user") || "null")?.sector ?? null; } catch { /* hors navigateur */ }
    const entries: Array<{ title: string; subtitle: string; href: string }> = [];
    for (const item of CLIENT_MODULES) {
      if (!isModuleEnabled(modules, item.gate ?? item.id)) continue;
      const moduleName = navLabel(item.label, language, translate, sector);
      entries.push({ title: moduleName, subtitle: "", href: item.path });
      const menu = moduleMenuById(item.id);
      const pages = menu ? visiblePages(menu, features) : [];
      if (pages.length > 1) pages.forEach((p) => entries.push({ title: pickLabel(p.label, language), subtitle: moduleName, href: p.href }));
    }
    // Le titre qui commence par le texte d'abord, puis le titre qui le contient, puis le nom du module.
    const rank = (e: { title: string; subtitle: string }) => {
      const title = normalizeText(e.title);
      if (title.startsWith(q)) return 0;
      if (title.includes(q)) return 1;
      return normalizeText(e.subtitle).includes(q) ? 2 : -1;
    };
    const seen = new Set<string>();
    const found: Hit[] = [];
    entries
      .map((e) => ({ e, r: rank(e) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r)
      .forEach(({ e }) => {
        if (seen.has(e.href) || found.length >= 6) return;
        seen.add(e.href);
        found.push({ type: "pages", id: found.length, title: e.title, subtitle: e.subtitle, path: e.href, href: e.href });
      });
    return found;
  }, [trimmed, language, translate, features]);
  // Guides pas à pas (page « Guides et aide ») : ceux des modules du compte, le titre avant le résumé.
  const guideHits = useMemo<Hit[]>(() => {
    if (trimmed.length < 2) return [];
    const q = normalizeText(trimmed);
    const modules = getCachedModules();
    let owner = true;
    try { owner = JSON.parse(localStorage.getItem("user") || "null")?.isTeamMember !== true; } catch { /* hors navigateur */ }
    return GUIDE_ORDER
      .filter((key) => guideAvailable(key, modules, owner))
      .map((key) => {
        const g = onboardingTexts.guides.items[key];
        const rank = normalizeText(g.title).includes(q) ? 0 : normalizeText(g.summary).includes(q) ? 1 : -1;
        return { key, g, rank };
      })
      .filter((x) => x.rank >= 0)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 3)
      .map(({ key, g }, i) => ({ type: "guides" as const, id: i, title: g.title, subtitle: g.summary, path: "/dashboard/guides", href: guideHref(key) }));
  }, [trimmed, onboardingTexts]);
  // Pages d'abord, puis les guides, puis les données trouvées (clients, produits, factures…).
  const allHits = useMemo(() => [...pageHits, ...guideHits, ...hits], [pageHits, guideHits, hits]);

  // Recherche différée (250 ms) et annulation de la requête précédente
  useEffect(() => {
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setHits([]); setLoading(false); setError(null); setSearched("");
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const token = getToken();
        const modules = getCachedModules();
        const allowed = (type: SearchType) =>
          !modules || Object.keys(modules).length === 0 || modules[MODULE_OF[type]] === true;
        let list: Hit[] | null = null;
        let serverProblem: "auth" | "network" | "server" | null = null;

        // 1) Recherche côté serveur (une seule requête)
        try {
          const res = await fetch(`${API}/workspace-search?q=${encodeURIComponent(trimmed)}&limit=5`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          });
          if (res.ok) {
            const data = await res.json();
            list = Array.isArray(data?.results) ? data.results : [];
          } else {
            serverProblem = res.status === 401 || res.status === 403 ? "auth" : "server";
          }
        } catch (e: any) {
          if (e?.name === "AbortError") throw e;
          serverProblem = "network";
        }

        // 2) Secours : le serveur n'a pas la route de recherche (ancienne version) ou a un souci
        //    -> on cherche dans les listes que les pages chargent déjà
        if (list === null && serverProblem !== "auth") {
          try {
            const lists = await loadLocalLists(token, controller.signal);
            list = searchLocalLists(lists, trimmed);
          } catch (e: any) {
            if (e?.name === "AbortError") throw e;
          }
        }

        if (list === null) {
          setError(serverProblem === "auth" ? t.errAuth : serverProblem === "network" ? t.errNetwork : t.error);
          setHits([]); setSearched(trimmed);
          return;
        }
        const filtered = list.filter((h: Hit) => allowed(h.type));
        filtered.sort((a, b) => GROUP_ORDER.indexOf(a.type) - GROUP_ORDER.indexOf(b.type));
        setHits(filtered); setError(null); setSearched(trimmed); setActive(0);
      } catch (e: any) {
        if (e?.name === "AbortError") return;
        setError(t.error); setHits([]); setSearched(trimmed);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [trimmed]);

  // Fermeture au clic extérieur
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, []);

  // Raccourcis : « / » ou Ctrl/Cmd + K pour placer le curseur dans la recherche
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = useCallback((hit: Hit) => {
    setOpen(false);
    // La page de destination s'ouvre déjà filtrée sur le terme recherché
    router.push(hit.href || `${hit.path}?q=${encodeURIComponent(searched || trimmed)}`);
  }, [router, searched, trimmed]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); return; }
    if (!allHits.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % allHits.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + allHits.length) % allHits.length); }
    else if (e.key === "Enter") { e.preventDefault(); go(allHits[Math.min(active, allHits.length - 1)]); }
  };

  // Regroupement par type en conservant l'index global (navigation au clavier)
  const groups = useMemo(() => {
    const map = new Map<SearchType, Array<{ hit: Hit; index: number }>>();
    allHits.forEach((hit, index) => {
      if (!map.has(hit.type)) map.set(hit.type, []);
      map.get(hit.type)!.push({ hit, index });
    });
    return Array.from(map.entries());
  }, [allHits]);

  const showPanel = open && trimmed.length > 0;

  return (
    <div ref={boxRef} data-tour="search" style={{ position: "relative", width: "100%", maxWidth: isMobile ? "100%" : 560 }}>
      <div style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--theme-text-secondary)", display: "flex", pointerEvents: "none" }}>
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="global-search-results"
          aria-label={t.placeholder}
          autoComplete="off"
          value={query}
          placeholder={t.placeholder}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: isMobile ? (voiceSupported ? "14px 76px 14px 42px" : "14px 40px 14px 42px") : (voiceSupported ? "12px 104px 12px 42px" : "12px 70px 12px 42px"),
            fontSize: isMobile ? 16 : 14,
            color: "var(--theme-text)",
            background: "var(--theme-surface)",
            border: "1.5px solid var(--theme-border)",
            borderRadius: 14,
            outline: "none",
            boxShadow: "0 1px 4px rgba(17,24,39,0.05)",
            appearance: "none",
            WebkitAppearance: "none",
          }}
          onBlur={(e) => { e.currentTarget.style.borderColor = "var(--theme-border)"; }}
          onFocusCapture={(e) => { e.currentTarget.style.borderColor = "var(--theme-primary, #6366f1)"; }}
        />
        {voiceSupported && (
          <button
            type="button"
            aria-label={listening ? t.listening : t.voice}
            aria-pressed={listening}
            title={listening ? t.listening : t.voice}
            onClick={toggleVoice}
            style={{
              position: "absolute", right: query ? 42 : isMobile ? 8 : 70, top: "50%", transform: "translateY(-50%)", width: 30, height: 30, borderRadius: 8,
              border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              background: listening ? "rgba(239,68,68,.14)" : "transparent", color: listening ? "#ef4444" : "var(--theme-text-secondary)",
              animation: listening ? "ix-pulse 1.2s ease-in-out infinite" : undefined,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
            </svg>
            <style>{`@keyframes ix-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(239,68,68,.35); } 50% { box-shadow: 0 0 0 6px rgba(239,68,68,0); } }`}</style>
          </button>
        )}
        {(listening || voiceError) && !showPanel && (
          <div role="status" style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 6px)", fontSize: 12, padding: "6px 12px", borderRadius: 8, background: "var(--theme-surface)", border: "1px solid var(--theme-border)", color: voiceError ? "#ef4444" : "var(--theme-text-secondary)", zIndex: 2501 }}>
            {voiceError || t.listening}
          </div>
        )}
        {query ? (
          <button
            type="button"
            aria-label={t.clear}
            onClick={() => { setQuery(""); setHits([]); inputRef.current?.focus(); }}
            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 30, height: 30, borderRadius: 8, border: "none", background: "transparent", color: "var(--theme-text-secondary)", cursor: "pointer", fontSize: 18, lineHeight: 1 }}
          >
            ×
          </button>
        ) : (
          !isMobile && (
            <kbd style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 11, color: "var(--theme-text-secondary)", border: "1px solid var(--theme-border)", borderRadius: 6, padding: "1px 7px", background: "var(--theme-surface-hover)" }}>
              Ctrl K
            </kbd>
          )
        )}
      </div>

      {showPanel && (
        <div
          id="global-search-results"
          role="listbox"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            left: 0,
            right: 0,
            zIndex: 2500,
            maxHeight: isMobile ? "60vh" : 440,
            overflowY: "auto",
            background: "var(--theme-surface)",
            color: "var(--theme-text)",
            border: "1px solid var(--theme-border)",
            borderRadius: 14,
            boxShadow: "0 18px 40px rgba(17,24,39,0.22)",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {trimmed.length < 2 ? (
            <div style={{ padding: "14px 16px", fontSize: 13, color: "var(--theme-text-secondary)" }}>{t.tooShort}</div>
          ) : loading && allHits.length === 0 ? (
            <div style={{ padding: "14px 16px", fontSize: 13, color: "var(--theme-text-secondary)" }}>{t.searching}</div>
          ) : error && allHits.length === 0 ? (
            <div style={{ padding: "14px 16px", fontSize: 13, color: "#ef4444" }}>{error}</div>
          ) : allHits.length === 0 && searched === trimmed ? (
            <div style={{ padding: "16px", fontSize: 14 }}>
              {t.none} « <strong>{trimmed}</strong> »
              <div style={{ marginTop: 4, fontSize: 12, color: "var(--theme-text-secondary)" }}>{t.hint}</div>
            </div>
          ) : (
            groups.map(([type, items]) => (
              <div key={type}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px 4px", fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--theme-text-secondary)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: GROUP_COLOR[type] }} />
                  {t.groups[type]}
                  <span style={{ marginLeft: "auto", fontWeight: 500 }}>{items.length}</span>
                </div>
                {items.map(({ hit, index }) => (
                  <div
                    key={`${hit.type}-${hit.id}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseEnter={() => setActive(index)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => go(hit)}
                    style={{
                      padding: isMobile ? "12px 16px" : "9px 16px",
                      cursor: "pointer",
                      background: index === active ? "var(--theme-surface-hover)" : "transparent",
                      borderLeft: `3px solid ${index === active ? GROUP_COLOR[type] : "transparent"}`,
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--theme-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      <Highlight text={hit.title} query={hit.type === "pages" || hit.type === "guides" ? trimmed : searched} />
                    </div>
                    {hit.subtitle && (
                      <div style={{ fontSize: 12, color: "var(--theme-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <Highlight text={hit.subtitle} query={hit.type === "pages" || hit.type === "guides" ? trimmed : searched} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
          {error && allHits.length > 0 && trimmed.length >= 2 && (
            <div style={{ padding: "10px 16px 4px", fontSize: 12, color: "#ef4444" }}>{error}</div>
          )}
          <div style={{ height: 6 }} />
        </div>
      )}
    </div>
  );
}
