"use client";
import React, { useEffect, useRef, useState } from "react";
import { type NavSection, type SectionTop, pickActiveSection } from "@/lib/homeLayout";
import { FOCUS_RING_INSET } from "@/components/dashboard/styles";

/** Écart (px) sous la barre à partir duquel le haut d'un bloc compte comme « franchi » : un peu plus que la marge de défilement des blocs. */
const READ_LINE_GAP = 28;
/** Une pastille cliquée fait défiler la page : la pastille active est celle qu'on a cliquée jusqu'à la fin du défilement (au plus 1,2 s). */
const SCROLL_LOCK_MS = 1200;

const CHIP = `inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[13px] no-underline transition-colors ${FOCUS_RING_INSET}`;
const CHIP_IDLE = "font-semibold text-[var(--theme-text-secondary)] hover:bg-[var(--theme-surface-hover)] hover:text-[var(--theme-text)]";
const CHIP_ACTIVE = "bg-[color-mix(in_srgb,var(--theme-primary)_14%,transparent)] font-bold text-[var(--theme-primary-text,var(--theme-primary))]";

/**
 * Barre du haut du tableau de bord : une pastille par bloc de la page (chiffres clés, métier, activité, une par rubrique de modules), qui
 * mène au bloc et dit où l'on est, puis l'heure de la dernière lecture et « Actualiser ». Elle reste collée en haut de l'écran quand on
 * descend : la page peut compter beaucoup de modules, on n'a plus à la remonter pour changer de bloc ni pour actualiser.
 *
 * Collée : `position: sticky` ne marche que si aucun ancêtre ne coupe le débordement en `hidden` (qui en ferait une zone de défilement).
 * La page coupe donc en `clip` (classe `ix-home-shell` et `body.ix-sticky-ok`, voir app/globals.css) ; la classe du <body> n'existe que
 * pendant que ce tableau de bord est affiché, les autres pages gardent leur règle d'avant.
 */
export default function PageToolbar({ sections, navLabel, updated, refreshLabel, busy, onRefresh }: {
  sections: NavSection[];
  navLabel: string;
  /** « Mis à jour à 10:42 », ou rien tant que les indicateurs ne sont pas arrivés. */
  updated?: string;
  refreshLabel: string;
  busy: boolean;
  onRefresh: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const lockRef = useRef(false);
  const lockTimer = useRef<number | undefined>(undefined);
  const [active, setActive] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  // Les pastilles forment une nouvelle liste à chaque rendu : on ne remesure que si l'ensemble des blocs a changé.
  const ids = sections.map((s) => s.id).join("|");

  useEffect(() => {
    document.body.classList.add("ix-sticky-ok");
    return () => {
      document.body.classList.remove("ix-sticky-ok");
      window.clearTimeout(lockTimer.current);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const root = rootRef.current;
      if (!root) return;
      const bar = root.getBoundingClientRect();
      setStuck(bar.top <= 0.5);
      if (lockRef.current) return;
      const tops: SectionTop[] = [];
      for (const id of ids ? ids.split("|") : []) {
        const el = document.getElementById(id);
        if (el) tops.push({ id, top: el.getBoundingClientRect().top });
      }
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight > window.innerHeight + 8;
      const atBottom = scrollable && window.scrollY > 0 && window.innerHeight + window.scrollY >= doc.scrollHeight - 4;
      setActive(pickActiveSection(tops, bar.bottom + READ_LINE_GAP, atBottom));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // La page grandit ou rétrécit sans que l'on défile (les graphiques arrivent, un bloc se déplie) : les hauteurs changent, on remesure.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (observer && rootRef.current?.parentElement) observer.observe(rootRef.current.parentElement);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ids]);

  // Sur téléphone, la liste des pastilles défile de côté : la pastille active reste visible.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth + 1) return;
    const chip = Array.from(nav.querySelectorAll<HTMLElement>("[data-nav-chip]")).find((el) => el.dataset.navChip === active);
    if (!chip) return;
    nav.scrollTo({ left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  const go = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    lockRef.current = true;
    setActive(id);
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => { lockRef.current = false; window.dispatchEvent(new Event("scroll")); }, SCROLL_LOCK_MS);
  };

  return (
    <div
      ref={rootRef}
      data-toolbar
      data-stuck={stuck ? "true" : "false"}
      className={`sticky top-0 z-30 -mx-2.5 flex items-center gap-3 border-x border-b px-2.5 py-1.5 transition-[background-color,box-shadow,border-color] sm:-mx-3 sm:px-3 ${
        stuck
          ? "rounded-b-xl border-[var(--theme-border)] bg-[color-mix(in_srgb,var(--theme-background)_92%,transparent)] shadow-[0_8px_20px_-14px_rgba(16,24,40,.45)] backdrop-blur-md"
          : "border-transparent"
      }`}
    >
      {sections.length > 1 && (
        <nav
          ref={navRef}
          aria-label={navLabel}
          data-page-nav
          className="relative flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              data-nav-chip={s.id}
              aria-current={active === s.id ? "location" : undefined}
              onClick={(event) => go(event, s.id)}
              className={`${CHIP} ${active === s.id ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {s.label}
            </a>
          ))}
        </nav>
      )}
      <div className="ms-auto flex shrink-0 items-center gap-2.5">
        {updated && <span data-updated className="hidden whitespace-nowrap text-xs text-[var(--theme-text-secondary)] sm:inline">{updated}</span>}
        <button
          type="button"
          data-action="refresh"
          disabled={busy}
          onClick={onRefresh}
          aria-label={refreshLabel}
          title={updated ? `${refreshLabel} — ${updated}` : refreshLabel}
          className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--theme-border)] bg-[var(--theme-surface)] px-2.5 text-xs font-semibold text-[var(--theme-text-secondary)] transition-colors hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] disabled:cursor-default disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]"
        >
          <svg aria-hidden="true" focusable="false" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={busy ? "animate-spin" : ""}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          <span className="hidden sm:inline">{refreshLabel}</span>
        </button>
      </div>
    </div>
  );
}
