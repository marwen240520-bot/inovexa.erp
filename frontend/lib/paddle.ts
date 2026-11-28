// lib/paddle.ts
// Fenêtre de paiement de Paddle (Paddle.js), chargée seulement quand le client paie.
//
// Sécurité :
//  - Paddle.js est chargé depuis https://cdn.paddle.com (exigé par Paddle : la saisie de la carte se fait dans sa fenêtre,
//    jamais dans nos pages) ;
//  - le navigateur ne reçoit que le jeton CÔTÉ CLIENT (public par nature, remis par l'API) et l'identifiant de la
//    transaction que le serveur a créée : ni la clé d'API, ni le prix, ni le client ne se décident ici ;
//  - seul un jeton du bac à sable (« test_… ») est accepté : cette version n'ouvre aucun paiement réel ;
//  - ce qui se passe dans la fenêtre n'active rien : l'abonnement ne s'ouvre qu'à la notification signée reçue par le serveur.

const PADDLE_JS = "https://cdn.paddle.com/paddle/v2/paddle.js";

export interface PaddleEvent {
  /** checkout.loaded, checkout.completed, checkout.closed, checkout.error, checkout.payment.failed… */
  name?: string;
  data?: { transaction_id?: string; status?: string } & Record<string, unknown>;
  error?: { detail?: string } & Record<string, unknown>;
}

interface PaddleInstance {
  Environment: { set: (env: "sandbox" | "production") => void };
  Initialize: (options: { token: string; eventCallback?: (event: PaddleEvent) => void; checkout?: { settings?: Record<string, unknown> } }) => void;
  Checkout: { open: (options: { transactionId: string; settings?: Record<string, unknown> }) => void; close: () => void };
}

declare global {
  interface Window { Paddle?: PaddleInstance }
}

let loading: Promise<PaddleInstance> | null = null;
let initializedWith: string | null = null;
let handler: ((event: PaddleEvent) => void) | null = null;

/** Ce que l'écran veut savoir de la fenêtre de paiement (paiement terminé, fenêtre fermée, erreur). Un seul écouteur à la fois. */
export function onPaddleEvent(listener: ((event: PaddleEvent) => void) | null): void {
  handler = listener;
}

function loadScript(): Promise<PaddleInstance> {
  if (typeof window === "undefined") return Promise.reject(new Error("Paddle.js ne se charge que dans le navigateur."));
  if (window.Paddle) return Promise.resolve(window.Paddle);
  if (loading) return loading;
  loading = new Promise<PaddleInstance>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PADDLE_JS;
    script.async = true;
    script.onload = () => (window.Paddle ? resolve(window.Paddle) : reject(new Error("Paddle.js chargé mais indisponible.")));
    script.onerror = () => { loading = null; script.remove(); reject(new Error("Paddle.js n’a pas pu être chargé.")); };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Charge et initialise Paddle.js (une seule fois par page). Si l'adresse de la page porte « ?_ptxn=txn_… » (lien de
 * paiement de Paddle), Paddle.js ouvre de lui-même la fenêtre pour cette transaction dès l'initialisation.
 */
export async function loadPaddle(config: { clientToken: string | null | undefined; environment?: string | null }, settings: Record<string, unknown> = {}): Promise<PaddleInstance> {
  const token = String(config.clientToken || "");
  // Garde-fou : un jeton de production ne doit jamais ouvrir de paiement depuis cette version.
  if (!/^test_[A-Za-z0-9]+$/.test(token) || (config.environment && config.environment !== "sandbox")) throw new Error("Paiement Paddle indisponible (bac à sable uniquement).");
  const paddle = await loadScript();
  if (initializedWith !== token) {
    paddle.Environment.set("sandbox");
    paddle.Initialize({ token, eventCallback: (event) => { try { handler?.(event); } catch { /* un écran fermé ne bloque pas Paddle */ } }, checkout: { settings: { displayMode: "overlay", allowLogout: false, ...settings } } });
    initializedWith = token;
  }
  return paddle;
}

/** Ouvre la fenêtre de paiement pour une transaction créée par le serveur. */
export async function openPaddleCheckout(config: { clientToken: string | null | undefined; environment?: string | null }, transactionId: string, settings: Record<string, unknown> = {}): Promise<void> {
  if (!/^txn_[a-z0-9]{10,60}$/.test(transactionId)) throw new Error("Transaction invalide.");
  const paddle = await loadPaddle(config, settings);
  paddle.Checkout.open({ transactionId, settings: { displayMode: "overlay", allowLogout: false, ...settings } });
}
