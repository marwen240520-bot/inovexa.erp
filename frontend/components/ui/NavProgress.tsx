"use client";
/**
 * Fine barre de progression en haut de l'écran pendant le passage d'une page à l'autre.
 *
 * Elle part au clic sur un lien interne vers une autre page et se termine dès que la nouvelle adresse est affichée
 * (redirection comprise). Elle n'apparaît qu'au-delà de SHOW_AFTER_MS : une page déjà préchargée s'ouvre sans
 * clignotement. Sans arrivée au bout de GIVE_UP_MS (réseau coupé…), elle disparaît d'elle-même.
 * Montée une seule fois dans app/layout.tsx : elle couvre le tableau de bord, l'administration, l'espace transporteur
 * et le site public.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const SHOW_AFTER_MS = 120;
const GIVE_UP_MS = 12000;

const CSS = `
.ix-navprogress { position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 3000; pointer-events: none; }
.ix-navprogress__bar {
  height: 100%; width: 100%; transform-origin: 0 50%;
  background: var(--theme-primary, #4f46e5);
  box-shadow: 0 0 8px rgba(var(--theme-primary-rgb, 79, 70, 229), 0.45);
  transform: scaleX(0.9);
  animation: ix-navprogress-grow 8s cubic-bezier(0.08, 0.6, 0.2, 1) both;
}
.ix-navprogress[data-state="done"] .ix-navprogress__bar {
  animation: none; transform: scaleX(1); opacity: 0;
  transition: transform 0.15s ease-out, opacity 0.2s ease 0.1s;
}
@keyframes ix-navprogress-grow { from { transform: scaleX(0.06); } to { transform: scaleX(0.9); } }
@media (prefers-reduced-motion: reduce) {
  .ix-navprogress__bar { animation: none; transform: scaleX(0.6); }
  .ix-navprogress[data-state="done"] .ix-navprogress__bar { transition: opacity 0.2s ease; }
}
`;

/** Navigation en cours : adresse de départ, et si la barre est déjà affichée. */
type Run = { from: string; visible: boolean };

export default function NavProgress() {
  const pathname = usePathname() || "";
  const [run, setRun] = useState<Run | null>(null);
  const timers = useRef<number[]>([]);

  // Départ : clic (souris, toucher ou Entrée) sur un lien interne vers une autre page.
  // Écouté à la capture : Next.js annule la navigation du navigateur pour la faire lui-même.
  useEffect(() => {
    const clearTimers = () => { timers.current.forEach((id) => window.clearTimeout(id)); timers.current = []; };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      let url: URL;
      try { url = new URL(link.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      clearTimers();
      const from = window.location.pathname;
      setRun({ from, visible: false });
      // Affichée seulement si la page n'est toujours pas arrivée (sinon : rien, pas d'éclair de barre).
      const show = () => setRun((r) => (r && r.from === from && window.location.pathname === from ? { ...r, visible: true } : r));
      timers.current.push(window.setTimeout(show, SHOW_AFTER_MS));
      timers.current.push(window.setTimeout(() => setRun(null), GIVE_UP_MS));
    };
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clearTimers(); };
  }, []);

  // Arrivée : l'adresse affichée n'est plus celle du départ. La barre se remplit, s'efface, puis disparaît.
  const done = !!run && run.from !== pathname;
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => setRun(null), 320);
    return () => window.clearTimeout(id);
  }, [done]);

  if (!run || !run.visible) return null;
  return (
    <div className="ix-navprogress" data-state={done ? "done" : "running"} aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="ix-navprogress__bar" />
    </div>
  );
}
