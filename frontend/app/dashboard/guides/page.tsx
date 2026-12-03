"use client";
// app/dashboard/guides/page.tsx — Guides et aide. À gauche, la liste des guides (seulement ceux des modules ouverts par la
// société) avec sa recherche ; à droite, le guide choisi, étape par étape. Sur un écran étroit, la liste devient un menu
// déroulant. En dessous : questions fréquentes, réglages de l'aide à l'écran (astuces, guide de démarrage) et contacts du
// support. Une adresse comme /dashboard/guides#sales ouvre directement le guide voulu.
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Page, api, useRequireAuth } from "@/components/erp/kit";
import { openWelcomeTour, updateOnboarding, useAccountModules, useIsTeamMember, useOnboarding } from "@/lib/onboarding";
import { fillText, useOnboardingTexts, type GuideKey } from "@/lib/onboardingTexts";
import type { AccountView } from "@/lib/saas";
import { NeroBadge } from "@/components/ui/Nero";
import { GUIDES, GUIDE_GROUPS, GUIDE_ORDER, HEADING_FONT, OIcon, RICH_CSS, Rich, guideAvailable } from "@/components/onboarding/shared";

/** Texte sans accents ni majuscules, pour la recherche (« facture » trouve « Factures »). */
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u00a0\u202f]/g, " ").toLowerCase();

export default function GuidesPage() {
  useRequireAuth();
  const tx = useOnboardingTexts();
  const view = useOnboarding();
  const modules = useAccountModules();
  const teamMember = useIsTeamMember();
  // Le serveur dit qui est propriétaire ; en attendant sa réponse, le profil gardé par le navigateur.
  const isOwner = view ? view.isOwner : !teamMember;
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GuideKey | null>(null);
  // Guide ouvert pendant une recherche (sinon le guide affiché est le meilleur résultat).
  const [searchPick, setSearchPick] = useState<GuideKey | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [support, setSupport] = useState<AccountView["support"] | null>(null);
  const nav = useRef<HTMLElement>(null);
  const article = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const statusTimer = useRef<number | undefined>(undefined);

  // Contacts du support (affichés seulement s'ils sont renseignés par la plateforme).
  useEffect(() => {
    let alive = true;
    api<AccountView>("/account").then((a) => { if (alive && a?.support) setSupport(a.support); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  // #cle dans l'adresse : ouvre le guide (au chargement et quand l'adresse change) ; il est amené à l'écran plus bas.
  const [target, setTarget] = useState<{ key: GuideKey; at: number } | null>(null);
  useEffect(() => {
    const fromHash = () => {
      const key = decodeURIComponent(window.location.hash.replace(/^#/, "")) as GuideKey;
      if (!key || !(key in GUIDES)) return;
      setQuery("");
      setSearchPick(null);
      setSelected(key);
      setTarget({ key, at: Date.now() });
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const available = useMemo(() => GUIDE_ORDER.filter((key) => guideAvailable(key, modules, isOwner)), [modules, isOwner]);
  // Résultats de la recherche, dans l'ordre de la liste ; `best` : le plus pertinent (titre, puis résumé, puis étapes).
  const { shown, best } = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return { shown: available, best: null as GuideKey | null };
    const list: GuideKey[] = [];
    let top: GuideKey | null = null;
    let topScore = 0;
    for (const key of available) {
      const g = tx.guides.items[key];
      const score = fold(g.title).includes(q) ? 3 : fold(g.summary).includes(q) ? 2 : fold([...g.steps, g.tip || ""].join(" ")).includes(q) ? 1 : 0;
      if (!score) continue;
      list.push(key);
      if (score > topScore) { top = key; topScore = score; }
    }
    return { shown: list, best: top };
  }, [available, query, tx]);

  // Guide affiché : pendant une recherche, celui ouvert parmi les résultats, sinon le meilleur résultat ; sans recherche
  // (ou sans résultat), le guide choisi.
  const current: GuideKey | null = best
    ? (searchPick && shown.includes(searchPick) ? searchPick : best)
    : selected && available.includes(selected) ? selected : available[0] ?? null;

  // La page se met encore en place juste après l'ouverture (modules du compte, profil de la société) : le guide demandé
  // est ramené à l'écran plusieurs fois pendant une seconde, puis on laisse la personne faire défiler.
  useEffect(() => {
    if (!target) return;
    const go = () => {
      const el = article.current;
      if (!el) return;
      // Liste à côté (écran large) : le guide est déjà en haut de la page, on ne fait défiler que s'il n'est pas visible.
      const listBeside = !!nav.current && window.getComputedStyle(nav.current).display !== "none";
      const top = el.getBoundingClientRect().top;
      if (!listBeside || top < 0 || top > window.innerHeight * 0.5) el.scrollIntoView({ behavior: "instant", block: "start" });
      heading.current?.focus({ preventScroll: true });
    };
    const frame = window.requestAnimationFrame(go);
    const timers = [300, 700].map((ms) => window.setTimeout(go, Math.max(0, target.at + ms - Date.now())));
    const done = window.setTimeout(() => setTarget(null), Math.max(0, target.at + 1000 - Date.now()));
    return () => { window.cancelAnimationFrame(frame); timers.forEach((t) => window.clearTimeout(t)); window.clearTimeout(done); };
  }, [target, available]);

  /** Ouvre un guide ; l'adresse suit (#cle), pour la partager ou y revenir. */
  const choose = (key: GuideKey, from: "list" | "pager" = "list") => {
    setSelected(key);
    if (query.trim()) setSearchPick(key);
    try { window.history.replaceState(window.history.state, "", `#${key}`); } catch { /* adresse inchangée */ }
    const el = article.current;
    if (!el) return;
    if (from === "pager" || el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    if (from === "pager") heading.current?.focus({ preventScroll: true });
  };

  const say = (message: string) => {
    setStatus(message);
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(null), 5000);
  };

  const meta = current ? GUIDES[current] : null;
  const g = current ? tx.guides.items[current] : null;
  const tipsEnabled = view ? view.tips.enabled : true;
  const checklist = view?.enabled && view.isOwner ? view.checklist : null;
  const index = current ? available.indexOf(current) : -1;
  const previous = index > 0 ? available[index - 1] : null;
  const next = index >= 0 && index < available.length - 1 ? available[index + 1] : null;

  const search = (id: string) => (
    <div className="ix-gd-search">
      <label htmlFor={id} className="ix-sr">{tx.guides.search}</label>
      <span className="ix-gd-search-icon" aria-hidden="true"><OIcon name="search" size={16} /></span>
      <input id={id} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setSearchPick(null); }} placeholder={tx.guides.searchPlaceholder} autoComplete="off" />
    </div>
  );

  const empty = (
    <div className="ix-gd-empty">
      <NeroBadge pose="alert" size={52} style={{ margin: "0 0 6px" }} />
      <p>{fillText(tx.guides.empty, { q: query.trim() })}</p>
      <button type="button" className="ix-gd-link" onClick={() => { setQuery(""); setSearchPick(null); }}>{tx.guides.clear}</button>
    </div>
  );

  return (
    <Page
      title={tx.guides.title}
      subtitle={tx.guides.subtitle}
      actions={
        <button type="button" className="ix-gd-btn ix-gd-btn-ghost" onClick={openWelcomeTour}>
          <OIcon name="play" size={16} />{tx.guides.replay}
        </button>
      }
    >
      <style dangerouslySetInnerHTML={{ __html: GUIDES_CSS + RICH_CSS }} />
      <div className="ix-gd">
        <div className="ix-gd-layout">
          {/* Liste des guides (écran large) */}
          <nav ref={nav} className="ix-gd-nav" aria-label={tx.guides.navLabel}>
            {search("ix-gd-search-wide")}
            {!shown.length && empty}
            {GUIDE_GROUPS.map((group) => {
              const keys = shown.filter((k) => GUIDES[k].group === group);
              if (!keys.length) return null;
              return (
                <div key={group} className="ix-gd-group">
                  <p className="ix-gd-group-title" id={`ix-gd-group-${group}`}>{tx.guides.groups[group]}</p>
                  <ul role="list" aria-labelledby={`ix-gd-group-${group}`}>
                    {keys.map((key) => (
                      <li key={key}>
                        <button type="button" className="ix-gd-item" aria-current={key === current ? "true" : undefined} onClick={() => choose(key)}>
                          <OIcon name={GUIDES[key].icon} size={17} />
                          <span>{tx.guides.items[key].title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>

          {/* Choix du guide (écran étroit) */}
          <div className="ix-gd-picker">
            {search("ix-gd-search-narrow")}
            {shown.length ? (
              <div className="ix-gd-select">
                <label htmlFor="ix-gd-select" className="ix-sr">{tx.guides.choose}</label>
                <select id="ix-gd-select" value={current ?? ""} onChange={(e) => choose(e.target.value as GuideKey)}>
                  {GUIDE_GROUPS.map((group) => {
                    const keys = shown.filter((k) => GUIDES[k].group === group);
                    if (!keys.length) return null;
                    return (
                      <optgroup key={group} label={tx.guides.groups[group]}>
                        {keys.map((key) => <option key={key} value={key}>{tx.guides.items[key].title}</option>)}
                      </optgroup>
                    );
                  })}
                </select>
                <span className="ix-gd-select-icon" aria-hidden="true"><OIcon name="chevronDown" size={18} /></span>
              </div>
            ) : empty}
          </div>

          {/* Guide choisi */}
          {meta && g && (
            <article ref={article} className="ix-gd-article" aria-labelledby="ix-gd-title">
              <NeroBadge pose="idle" size={84} className="ix-gd-nero" />
              <div className="ix-gd-kicker">
                <span className="ix-gd-tile" aria-hidden="true"><OIcon name={meta.icon} size={18} /></span>
                <span>{tx.guides.groups[meta.group]}</span>
              </div>
              <h2 id="ix-gd-title" ref={heading} tabIndex={-1}>{g.title}</h2>
              <p className="ix-gd-summary">{g.summary}</p>
              <div className="ix-gd-meta-row">
                <span className="ix-gd-meta">{fillText(tx.guides.meta, { steps: g.steps.length, minutes: meta.minutes })}</span>
                <Link href={meta.link} className="ix-gd-btn ix-gd-btn-primary">{g.linkLabel}</Link>
              </div>

              <ol role="list" className="ix-gd-steps">
                {g.steps.map((text, i) => (
                  <li key={i} className="ix-gd-step">
                    <span className="ix-gd-num" aria-hidden="true">{i + 1}</span>
                    <p><Rich text={text} /></p>
                  </li>
                ))}
              </ol>

              {g.tip && (
                <div className="ix-gd-note">
                  <OIcon name="bulb" size={18} />
                  <div>
                    <p className="ix-gd-note-title">{tx.guides.tipTitle}</p>
                    <p className="ix-gd-note-text"><Rich text={g.tip} /></p>
                  </div>
                </div>
              )}

              {(previous || next) && (
                <div className="ix-gd-pager">
                  {previous && (
                    <button type="button" className="ix-gd-page" onClick={() => choose(previous, "pager")}>
                      <OIcon name="chevronLeft" size={18} />
                      <span><small>{tx.guides.previous}</small><strong>{tx.guides.items[previous].title}</strong></span>
                    </button>
                  )}
                  {next && (
                    <button type="button" className="ix-gd-page ix-gd-page-next" onClick={() => choose(next, "pager")}>
                      <span><small>{tx.guides.next}</small><strong>{tx.guides.items[next].title}</strong></span>
                      <OIcon name="chevronRight" size={18} />
                    </button>
                  )}
                </div>
              )}
            </article>
          )}
        </div>

        <div className="ix-gd-lower">
          <section aria-labelledby="ix-gd-faq-title">
            <h2 className="ix-gd-h2" id="ix-gd-faq-title">{tx.guides.faqTitle}</h2>
            <div className="ix-gd-faq">
              {tx.guides.faq.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}<OIcon name="chevronDown" size={18} /></summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>

          <div className="ix-gd-side">
            {view?.enabled && (
              <section className="ix-gd-card" aria-labelledby="ix-gd-prefs-title">
                <h2 className="ix-gd-h3" id="ix-gd-prefs-title">{tx.guides.prefsTitle}</h2>
                <div className="ix-gd-pref">
                  <div>
                    <p className="ix-gd-pref-title" id="ix-gd-tips-label">{tx.guides.tipsLabel}</p>
                    <p className="ix-gd-pref-help" id="ix-gd-tips-help">{tx.guides.tipsHelp}</p>
                    {tipsEnabled && view.tips.seen.length > 0 && (
                      <button type="button" className="ix-gd-link" onClick={() => { void updateOnboarding({ tipsReset: true }); say(tx.guides.tipsResetDone); }}>
                        {tx.guides.tipsReset}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    className="ix-gd-switch"
                    aria-checked={tipsEnabled}
                    aria-labelledby="ix-gd-tips-label"
                    aria-describedby="ix-gd-tips-help"
                    onClick={() => void updateOnboarding({ tipsOff: tipsEnabled })}
                  >
                    <span />
                  </button>
                </div>
                {checklist && (
                  <div className="ix-gd-pref">
                    <div>
                      <p className="ix-gd-pref-title" id="ix-gd-checklist-label">{tx.guides.checklistLabel}</p>
                      <p className="ix-gd-pref-help" id="ix-gd-checklist-help">{tx.guides.checklistHelp}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      className="ix-gd-switch"
                      aria-checked={!checklist.hidden}
                      aria-labelledby="ix-gd-checklist-label"
                      aria-describedby="ix-gd-checklist-help"
                      onClick={() => {
                        const show = checklist.hidden;
                        void updateOnboarding({ checklistHidden: !show });
                        if (show) say(tx.guides.checklistShown);
                      }}
                    >
                      <span />
                    </button>
                  </div>
                )}
                <p className="ix-gd-status" role="status">
                  {status && <><OIcon name="check" size={15} strokeWidth={2.5} />{status}</>}
                </p>
              </section>
            )}

            {support && (support.email || support.phone || support.whatsapp) && (
              <section className="ix-gd-card" aria-labelledby="ix-gd-support-title">
                <h2 className="ix-gd-h3" id="ix-gd-support-title">{tx.guides.supportTitle}</h2>
                <p className="ix-gd-pref-help">{tx.guides.supportText}</p>
                <ul role="list" className="ix-gd-contacts">
                  {support.email && (
                    <li><a className="ix-gd-contact" href={`mailto:${support.email}`}><OIcon name="mail" size={17} /><span>{support.email}</span></a></li>
                  )}
                  {support.phone && (
                    <li><a className="ix-gd-contact" href={`tel:${support.phone.replace(/[^\d+]/g, "")}`}><OIcon name="phone" size={17} /><span>{support.phone}</span></a></li>
                  )}
                  {support.whatsapp && (
                    <li>
                      <a className="ix-gd-contact" href={`https://wa.me/${support.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">
                        <OIcon name="chat" size={17} /><span>{tx.guides.whatsapp}</span>
                      </a>
                    </li>
                  )}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}

const GUIDES_CSS = `
.ix-gd { container-type: inline-size; }
.ix-gd :focus-visible { outline: 2px solid var(--theme-primary, #4f46e5); outline-offset: 2px; }
.ix-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.ix-gd-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 9px 16px; border-radius: 10px;
  font: inherit; font-size: 14px; font-weight: 600; line-height: 1.2; white-space: nowrap; text-decoration: none; cursor: pointer;
}
.ix-gd-btn-primary { border: 1px solid transparent; background: var(--theme-primary, #4f46e5); color: #fff; }
.ix-gd-btn-primary:hover { filter: brightness(1.07); color: #fff; }
.ix-gd-btn-ghost { border: 1px solid var(--theme-border); background: var(--theme-surface); color: var(--theme-text); }
.ix-gd-btn-ghost:hover { background: var(--theme-surface-hover); }
.ix-gd-link {
  padding: 4px 0; border: 0; background: none; font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; text-decoration: none;
  color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-gd-link:hover { text-decoration: underline; text-underline-offset: 3px; }

/* Liste et guide */
.ix-gd-layout { display: grid; grid-template-columns: 272px minmax(0, 1fr); gap: 24px; align-items: start; }
.ix-gd-nav {
  position: sticky; top: 16px; max-height: calc(100dvh - 32px); overflow-y: auto; padding: 12px 10px 14px;
  background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 16px;
}
.ix-gd-search { position: relative; }
.ix-gd-nav .ix-gd-search { margin: 0 2px 6px; }
.ix-gd-search-icon { position: absolute; top: 50%; inset-inline-start: 12px; transform: translateY(-50%); display: inline-flex; color: var(--theme-text-secondary); pointer-events: none; }
.ix-gd-search input:focus-visible, .ix-gd-select select:focus-visible { outline: none; }
.ix-gd-search input { height: 40px; padding: 0 12px; padding-inline-start: 36px; border-radius: 10px; font: inherit; font-size: 14px; }
.ix-gd-group { margin-top: 14px; }
.ix-gd-group-title { margin: 0 0 4px; padding: 0 10px; font-size: 12.5px; font-weight: 600; color: var(--theme-text-secondary); }
.ix-gd-group ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
.ix-gd-item {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent;
  font: inherit; font-size: 14px; line-height: 1.35; color: var(--theme-text); text-align: start; cursor: pointer;
}
.ix-gd-item svg { color: var(--theme-text-secondary); }
.ix-gd-item:hover { background: var(--theme-surface-hover); }
.ix-gd-item[aria-current="true"] { background: rgba(var(--theme-primary-rgb, 79, 70, 229), .1); color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); font-weight: 600; }
.ix-gd-item[aria-current="true"] svg { color: currentColor; }
.ix-gd-empty { padding: 14px 10px 4px; }
.ix-gd-empty p { margin: 0 0 4px; font-size: 13.5px; line-height: 1.5; color: var(--theme-text-secondary); }
.ix-gd-picker { display: none; }

.ix-gd-article { min-width: 0; padding: 28px 32px 26px; background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 16px; scroll-margin-top: 16px; }
.ix-gd-nero { float: inline-end; margin: -2px 0 6px 18px; }
.ix-gd-kicker { display: flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 500; color: var(--theme-text-secondary); }
.ix-gd-tile {
  width: 36px; height: 36px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center;
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .12); color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-gd-article h2 {
  margin: 14px 0 8px; font-family: ${HEADING_FONT}; font-size: clamp(21px, 2.4vw, 26px); font-weight: 600; line-height: 1.25;
  letter-spacing: -.01em; color: var(--theme-text); text-wrap: balance;
}
.ix-gd-article h2:focus { outline: none; }
.ix-gd-summary { margin: 0; max-width: 62ch; font-size: 15px; line-height: 1.6; color: var(--theme-text-secondary); }
.ix-gd-meta-row {
  clear: both; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px;
  margin-top: 18px; padding-bottom: 22px; border-bottom: 1px solid var(--theme-border);
}
.ix-gd-meta { font-size: 13px; color: var(--theme-text-secondary); }
.ix-gd-steps { list-style: none; margin: 24px 0 0; padding: 0; }
.ix-gd-step { position: relative; display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 16px; padding-bottom: 20px; }
.ix-gd-step:last-child { padding-bottom: 0; }
.ix-gd-step::before {
  content: ""; position: absolute; inset-inline-start: 13px; top: 34px; bottom: 6px; width: 2px; border-radius: 2px;
  background: var(--theme-border);
}
.ix-gd-step:last-child::before { display: none; }
.ix-gd-num {
  width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums;
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .12); color: var(--theme-primary-text, var(--theme-primary, #4f46e5));
}
.ix-gd-step p { margin: 0; padding-top: 3px; max-width: 68ch; font-size: 14.5px; line-height: 1.65; color: var(--theme-text); }
.ix-gd-note {
  display: flex; align-items: flex-start; gap: 12px; margin-top: 26px; padding: 14px 16px; border-radius: 12px;
  background: rgba(var(--theme-primary-rgb, 79, 70, 229), .06); border: 1px solid rgba(var(--theme-primary-rgb, 79, 70, 229), .16);
}
.ix-gd-note > svg { margin-top: 1px; color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-gd-note-title { margin: 0 0 2px; font-size: 13.5px; font-weight: 600; color: var(--theme-text); }
.ix-gd-note-text { margin: 0; max-width: 68ch; font-size: 14px; line-height: 1.55; color: var(--theme-text); }
.ix-gd-pager { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--theme-border); }
.ix-gd-page {
  display: flex; align-items: center; gap: 10px; min-width: 0; padding: 12px 14px; border: 1px solid var(--theme-border); border-radius: 12px;
  background: transparent; font: inherit; color: var(--theme-text); text-align: start; cursor: pointer;
}
.ix-gd-page:hover { background: var(--theme-surface-hover); border-color: rgba(var(--theme-primary-rgb, 79, 70, 229), .4); }
.ix-gd-page > svg { color: var(--theme-text-secondary); }
.ix-gd-page > span { min-width: 0; }
.ix-gd-page small { display: block; font-size: 12.5px; color: var(--theme-text-secondary); }
.ix-gd-page strong { display: block; overflow: hidden; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.ix-gd-page-next { grid-column: 2; justify-content: flex-end; text-align: end; }

/* Questions fréquentes, réglages, support */
.ix-gd-lower { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 24px; align-items: start; margin-top: 36px; }
.ix-gd-h2 { margin: 0 0 12px; font-family: ${HEADING_FONT}; font-size: 18px; font-weight: 600; line-height: 1.3; color: var(--theme-text); }
.ix-gd-h3 { margin: 0 0 14px; font-family: ${HEADING_FONT}; font-size: 16px; font-weight: 600; line-height: 1.3; color: var(--theme-text); }
.ix-gd-faq { background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 16px; }
.ix-gd-faq details + details { border-top: 1px solid var(--theme-border); }
.ix-gd-faq summary {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 15px 18px; list-style: none; cursor: pointer;
  font-size: 14.5px; font-weight: 600; line-height: 1.4; color: var(--theme-text); border-radius: 16px;
}
.ix-gd-faq summary::-webkit-details-marker { display: none; }
.ix-gd-faq summary svg { color: var(--theme-text-secondary); transition: transform .2s ease; }
.ix-gd-faq details[open] summary svg { transform: rotate(180deg); }
.ix-gd-faq summary:hover { color: var(--theme-primary-text, var(--theme-primary, #4f46e5)); }
.ix-gd-faq details p { margin: 0; padding: 0 18px 16px; max-width: 72ch; font-size: 14px; line-height: 1.6; color: var(--theme-text-secondary); }
.ix-gd-side { display: grid; gap: 16px; padding-top: 36px; }
.ix-gd-card { padding: 18px; background: var(--theme-surface); border: 1px solid var(--theme-border); border-radius: 16px; }
.ix-gd-pref { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.ix-gd-pref + .ix-gd-pref { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--theme-border); }
.ix-gd-pref-title { margin: 0; font-size: 14px; font-weight: 600; color: var(--theme-text); }
.ix-gd-pref-help { margin: 2px 0 0; font-size: 13px; line-height: 1.5; color: var(--theme-text-secondary); }
.ix-gd-pref .ix-gd-link { margin-top: 6px; font-size: 13px; }
.ix-gd-switch {
  position: relative; width: 40px; height: 22px; margin-top: 1px; padding: 0; border: 0; border-radius: 999px; flex-shrink: 0; cursor: pointer;
  background: rgba(107, 114, 128, .38); transition: background .2s ease;
}
.ix-gd-switch[aria-checked="true"] { background: var(--theme-primary, #4f46e5); }
.ix-gd-switch span {
  position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .3); transition: transform .2s ease;
}
.ix-gd-switch[aria-checked="true"] span { transform: translateX(18px); }
.ix-gd-status { display: flex; align-items: flex-start; gap: 6px; margin: 0; font-size: 13px; line-height: 1.45; color: var(--theme-success, #059669); }
.ix-gd-status:not(:empty) { margin-top: 14px; }
.ix-gd-status svg { margin-top: 1px; }
.ix-gd-contacts { list-style: none; margin: 10px 0 0; padding: 0; }
.ix-gd-contact { display: flex; align-items: center; gap: 10px; padding: 8px 0; font-size: 14px; color: var(--theme-text); text-decoration: none; overflow-wrap: anywhere; }
.ix-gd-contact svg { color: var(--theme-text-secondary); }
.ix-gd-contact:hover span { text-decoration: underline; text-underline-offset: 3px; }

@container (max-width: 860px) {
  .ix-gd-layout { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .ix-gd-nav { display: none; }
  .ix-gd-picker { display: grid; gap: 10px; }
  .ix-gd-picker .ix-gd-empty { padding: 4px 2px; }
  .ix-gd-select { position: relative; }
  .ix-gd-select select { height: 46px; padding: 0 40px 0 14px; padding-inline-end: 40px; border-radius: 12px; font: inherit; font-size: 15px; font-weight: 600; appearance: none; -webkit-appearance: none; cursor: pointer; }
  .ix-gd-select-icon { position: absolute; top: 50%; inset-inline-end: 14px; transform: translateY(-50%); display: inline-flex; color: var(--theme-text-secondary); pointer-events: none; }
  .ix-gd-article { padding: 22px 20px 20px; }
  .ix-gd-lower { grid-template-columns: minmax(0, 1fr); gap: 16px; margin-top: 28px; }
  .ix-gd-side { padding-top: 0; }
}
@container (max-width: 480px) {
  .ix-gd-article { padding: 20px 16px 18px; border-radius: 14px; }
  .ix-gd-step { gap: 12px; }
  .ix-gd-meta-row .ix-gd-btn { width: 100%; }
  .ix-gd-pager { grid-template-columns: minmax(0, 1fr); }
  .ix-gd-page-next { grid-column: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .ix-gd-switch, .ix-gd-switch span, .ix-gd-faq summary svg { transition: none; }
}
`;
